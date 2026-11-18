import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { ExecutionPlan, PolicySnapshot, ProofReceipt, RollbackSummary, StepProof } from '../../src/types/execution';
import { recordAuditLog } from '../domainServices';
import { createId } from '../db';
import { verifyPolicySnapshot } from '../evidence/aiAccountability';
import { canonicalJson, hashState, sha256Hex } from './canonical';
import { generateStateDiff } from './diff';

type SealedReceipt = ProofReceipt & { receiptHash: string; planHash: string };
const developmentKey = crypto.randomBytes(32).toString('hex');

function sealKey(explicit?: string): string {
  const key = explicit || process.env.AI_SEAL_SECRET;
  if (key && key.length >= 32) return key;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AI_SEAL_SECRET must contain at least 32 characters for production execution.');
  }
  // Development-only process key; receipts cannot authenticate across restarts without configuration.
  return developmentKey;
}

export function receiptDigest(receipt: ProofReceipt): string {
  const { verificationSeal: _seal, receiptHash: _hash, ...body } = receipt as SealedReceipt;
  return sha256Hex(canonicalJson(body));
}

/**
 * Computes deterministic Merkle state root across all step proofs.
 */
export function computeMerkleRoot(stepProofs: StepProof[]): string {
  if (stepProofs.length === 0) {
    return sha256Hex('EMPTY_EXECUTION_STATE');
  }
  let level = stepProofs.map((proof) => sha256Hex(canonicalJson(proof)));
  while (level.length > 1) {
    const parents: string[] = [];
    for (let index = 0; index < level.length; index += 2) {
      parents.push(sha256Hex(`${level[index]}:${level[index + 1] ?? level[index]}`));
    }
    level = parents;
  }
  return level[0];
}

/**
 * Legacy component-seal helper; new receipts authenticate the full receipt digest.
 * @deprecated Use createAndSealReceipt for complete authenticated receipts.
 * Formula: HMAC-SHA256(K_server, receiptId || planHash || MerkleRoot || timestamp)
 */
export function computeVerificationSeal(
  receiptId: string,
  planHash: string,
  merkleRoot: string,
  timestamp: string,
  secret?: string
): string {
  const serverKey = sealKey(secret);
  const payload = `${receiptId}:${planHash}:${merkleRoot}:${timestamp}`;
  return crypto.createHmac('sha256', serverKey).update(payload, 'utf8').digest('hex');
}

/**
 * Validates cryptographic seal and Merkle root of a proof receipt.
 */
export function verifyProofReceipt(
  receipt: ProofReceipt,
  planHash: string,
  secret?: string
): boolean {
  try {
    const sealedReceipt = receipt as SealedReceipt;
    const digestPattern = /^[a-f0-9]{64}$/;
    if (![receipt.verificationSeal, sealedReceipt.receiptHash, sealedReceipt.planHash, planHash]
      .every((value) => typeof value === 'string' && digestPattern.test(value))) return false;
    const computedMerkle = computeMerkleRoot(receipt.stepProofs);
    if (computedMerkle !== receipt.merkleStateRoot) {
      return false;
    }

    if (!sealedReceipt.receiptHash || sealedReceipt.planHash !== planHash) return false;
    if (receipt.policySnapshot) {
      if (
        receipt.policySnapshot.companyId !== receipt.companyId ||
        receipt.policySnapshot.userId !== receipt.actorUserId
      ) {
        return false;
      }
      if (
        !verifyPolicySnapshot(
          receipt.policySnapshot,
          receipt.signingPublicKeyPem
            ? { expectedPublicKeyPem: receipt.signingPublicKeyPem }
            : undefined
        )
      ) {
        return false;
      }
      const snapshotIssuedMs = Date.parse(receipt.policySnapshot.issuedAt);
      for (const step of receipt.stepProofs) {
        if (
          step.policySnapshotHash &&
          step.policySnapshotHash !== receipt.policySnapshot.snapshotHash
        ) {
          return false;
        }
        if (step.timestamp && Number.isFinite(snapshotIssuedMs)) {
          const stepMs = Date.parse(step.timestamp);
          if (Number.isFinite(stepMs) && snapshotIssuedMs > stepMs) {
            return false;
          }
        }
      }
    }
    const digest = receiptDigest(receipt);
    if (digest !== sealedReceipt.receiptHash) return false;
    const expectedSeal = crypto.createHmac('sha256', sealKey(secret)).update(digest).digest('hex');

    const expectedBuf = Buffer.from(expectedSeal, 'hex');
    const sealBuf = Buffer.from(receipt.verificationSeal, 'hex');
    if (expectedBuf.length !== sealBuf.length) {
      return false;
    }

    return crypto.timingSafeEqual(sealBuf, expectedBuf);
  } catch {
    return false;
  }
}

/**
 * Generates an individual step proof with pre/post hashes and RFC 6902-style diff.
 */
export function generateStepProof(params: {
  stepId: string;
  moduleKey: StepProof['moduleKey'];
  entityKey: string;
  action: string;
  targetId: string;
  targetTable: string;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  durationMs: number;
  externalProof?: StepProof['externalProof'];
  timestamp?: string;
  policySnapshotHash?: string;
}): StepProof {
  const beforeHash = hashState(params.beforeState);
  const afterHash = hashState(params.afterState);
  const diff = generateStateDiff(params.beforeState, params.afterState);

  return {
    stepId: params.stepId,
    moduleKey: params.moduleKey,
    entityKey: params.entityKey,
    action: params.action,
    targetId: params.targetId,
    targetTable: params.targetTable,
    beforeHash,
    afterHash,
    diff,
    externalProof: params.externalProof,
    durationMs: Math.max(0, Math.trunc(params.durationMs)),
    timestamp: params.timestamp ?? new Date().toISOString(),
    ...(params.policySnapshotHash ? { policySnapshotHash: params.policySnapshotHash } : {}),
  };
}

/**
 * Constructs, seals, and records an immutable ProofReceipt.
 */
export function createAndSealReceipt(params: {
  executionId: string;
  idempotencyKey: string;
  status: 'COMPLETED' | 'ROLLED_BACK' | 'FAILED';
  prompt: string;
  companyId: string;
  actorUserId: string;
  actorName: string;
  planHash: string;
  totalDurationMs: number;
  stepProofs: StepProof[];
  rollbackSummary?: RollbackSummary;
  context?: ExecutionPlan['context'];
  policySnapshot?: PolicySnapshot;
  proofEventIds?: string[];
  checkpointId?: string;
  checkpointMerkleRoot?: string;
  signingPublicKeyPem?: string;
}): ProofReceipt {
  const receiptId = createId('rcpt');
  const timestamp = new Date().toISOString();
  const merkleStateRoot = computeMerkleRoot(params.stepProofs);

  const receipt: SealedReceipt = {
    receiptId,
    executionId: params.executionId,
    idempotencyKey: params.idempotencyKey,
    status: params.status,
    prompt: params.prompt,
    companyId: params.companyId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    ...(params.context ? { businessType: params.context.businessType, department: params.context.activeDepartment } : {}),
    timestamp,
    totalDurationMs: Math.max(0, Math.trunc(params.totalDurationMs)),
    stepProofs: params.stepProofs,
    merkleStateRoot,
    verificationSeal: '',
    planHash: params.planHash,
    receiptHash: '',
    rollbackSummary: params.rollbackSummary,
    ...(params.policySnapshot ? { policySnapshot: params.policySnapshot } : {}),
    ...(params.proofEventIds ? { proofEventIds: params.proofEventIds } : {}),
    ...(params.checkpointId ? { checkpointId: params.checkpointId } : {}),
    ...(params.checkpointMerkleRoot ? { checkpointMerkleRoot: params.checkpointMerkleRoot } : {}),
    ...(params.signingPublicKeyPem ? { signingPublicKeyPem: params.signingPublicKeyPem } : {}),
  };
  receipt.receiptHash = receiptDigest(receipt);
  receipt.verificationSeal = crypto.createHmac('sha256', sealKey()).update(receipt.receiptHash).digest('hex');
  return receipt;
}

/**
 * Links a newly generated ProofReceipt into CipherSuite's central audit_logs table.
 */
export function linkReceiptToAuditLog(
  db: DatabaseSync,
  receipt: ProofReceipt,
  actorRole: string,
  ipAddress?: string
): void {
  const actionName =
    receipt.status === 'COMPLETED'
      ? 'ai_execution_completed'
      : receipt.status === 'ROLLED_BACK'
        ? 'ai_execution_rollback'
        : 'ai_execution_failed';

  recordAuditLog(db, {
    companyId: receipt.companyId,
    actorUserId: receipt.actorUserId,
    actorName: receipt.actorName,
    actorRole,
    action: actionName,
    moduleKey: 'assistant',
    entityKey: 'executions',
    targetId: receipt.receiptId,
    summary: `Autonomous AI Execution [${receipt.status}]: "${receipt.prompt}" (Merkle: ${receipt.merkleStateRoot.slice(0, 8)}..., Seal: ${receipt.verificationSeal.slice(0, 8)}...)`,
    ipAddress: ipAddress ?? '',
  });
}
