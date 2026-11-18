import type { DatabaseSync } from 'node:sqlite';
import type { ModuleKey, UserProfile } from '../../src/types/bizsuite';
import type { PolicySnapshot, StepProof } from '../../src/types/execution';
import { createId } from '../db';
import {
  appendProofEvent,
  canonicalJson,
  sha256Hex,
  signDigestEd25519,
  verifySignatureEd25519,
  type ProofActor,
} from './proofEngine';

export function isAiReceiptsEnabled(explicit?: boolean): boolean {
  if (explicit !== undefined) return explicit;
  const val = String(process.env.AI_RECEIPTS_ENABLED ?? '').trim().toLowerCase();
  return val !== '0' && val !== 'false';
}

function canonicalSnapshotPayload(input: {
  snapshotId: string;
  companyId: string;
  userId: string;
  userEmail: string;
  userRole: string;
  allowedModules: ModuleKey[];
  allowedTools: string[];
  maxSteps: number;
  requiresHumanApproval: boolean;
  issuedAt: string;
}): string {
  return canonicalJson({
    allowedModules: [...input.allowedModules].sort(),
    allowedTools: [...input.allowedTools].sort(),
    companyId: input.companyId,
    issuedAt: input.issuedAt,
    maxSteps: input.maxSteps,
    requiresHumanApproval: input.requiresHumanApproval,
    snapshotId: input.snapshotId,
    userEmail: input.userEmail,
    userId: input.userId,
    userRole: input.userRole,
  });
}

export function createSignedPolicySnapshot(
  db: DatabaseSync,
  params: {
    companyId: string;
    user: UserProfile;
    allowedTools: string[];
    maxSteps?: number;
    requiresHumanApproval?: boolean;
    issuedAt?: string;
  }
): PolicySnapshot {
  const snapshotId = createId('pol');
  const issuedAt = params.issuedAt ?? new Date().toISOString();
  const maxSteps = Math.max(1, Math.trunc(params.maxSteps ?? 10));
  const requiresHumanApproval = params.requiresHumanApproval ?? true;
  const allowedModules = [...params.user.allowedModules].sort() as ModuleKey[];
  const allowedTools = [...new Set(params.allowedTools)].sort();

  const snapshotHash = sha256Hex(
    canonicalSnapshotPayload({
      snapshotId,
      companyId: params.companyId,
      userId: params.user.id,
      userEmail: params.user.email,
      userRole: params.user.role,
      allowedModules,
      allowedTools,
      maxSteps,
      requiresHumanApproval,
      issuedAt,
    })
  );

  const signed = signDigestEd25519(db, params.companyId, snapshotHash);

  return {
    snapshotId,
    companyId: params.companyId,
    userId: params.user.id,
    userEmail: params.user.email,
    userRole: params.user.role,
    allowedModules,
    allowedTools,
    maxSteps,
    requiresHumanApproval,
    issuedAt,
    snapshotHash,
    keyId: signed.keyId,
    publicKeyPem: signed.publicKeyPem,
    keyFingerprint: signed.keyFingerprint,
    signature: signed.signature,
  };
}

export interface VerifyPolicySnapshotOptions {
  expectedKeyFingerprint?: string;
  expectedPublicKeyPem?: string;
  db?: DatabaseSync;
}

export function verifyPolicySnapshot(
  snapshot: PolicySnapshot,
  options?: VerifyPolicySnapshotOptions
): boolean {
  try {
    if (!snapshot || typeof snapshot !== 'object') return false;
    const expectedHash = sha256Hex(
      canonicalSnapshotPayload({
        snapshotId: snapshot.snapshotId,
        companyId: snapshot.companyId,
        userId: snapshot.userId,
        userEmail: snapshot.userEmail,
        userRole: snapshot.userRole,
        allowedModules: snapshot.allowedModules,
        allowedTools: snapshot.allowedTools,
        maxSteps: snapshot.maxSteps,
        requiresHumanApproval: snapshot.requiresHumanApproval,
        issuedAt: snapshot.issuedAt,
      })
    );
    if (expectedHash !== snapshot.snapshotHash) return false;
    const actualPem = String(snapshot.publicKeyPem ?? '').trim();
    if (!actualPem || sha256Hex(actualPem) !== snapshot.keyFingerprint) {
      return false;
    }
    if (
      options?.expectedKeyFingerprint &&
      snapshot.keyFingerprint.toLowerCase() !== options.expectedKeyFingerprint.trim().toLowerCase()
    ) {
      return false;
    }
    if (options?.expectedPublicKeyPem && actualPem !== options.expectedPublicKeyPem.trim()) {
      return false;
    }
    if (options?.db) {
      const storedKey = options.db
        .prepare(
          `SELECT public_key_pem, key_fingerprint
           FROM tenant_keys
           WHERE id = ? AND company_id = ? AND key_purpose = 'proof_signing_ed25519'
           LIMIT 1`
        )
        .get(snapshot.keyId, snapshot.companyId) as
        | { public_key_pem: string; key_fingerprint: string }
        | undefined;
      if (
        !storedKey ||
        storedKey.public_key_pem.trim() !== actualPem ||
        storedKey.key_fingerprint.toLowerCase() !== snapshot.keyFingerprint.toLowerCase()
      ) {
        return false;
      }
    }
    return verifySignatureEd25519(
      actualPem,
      snapshot.snapshotHash,
      snapshot.signature
    );
  } catch {
    return false;
  }
}

export function recordAiPlanExecutionProofs(
  db: DatabaseSync,
  params: {
    companyId: string;
    user: UserProfile;
    planId: string;
    prompt: string;
    planHash: string;
    status: string;
    stepProofs: StepProof[];
    policySnapshot: PolicySnapshot;
    executionEngine?: string;
    approvedByUserId?: string;
  }
): {
  proofEventIds: string[];
  checkpointId: string;
  checkpointMerkleRoot: string;
  signingPublicKeyPem: string;
} {
  const actor: ProofActor = {
    userId: params.user.id,
    name: params.user.fullName,
    role: params.user.role,
  };
  const proofEventIds: string[] = [];

  const planEvt = appendProofEvent(db, {
    companyId: params.companyId,
    eventType: 'ai.plan_executed',
    subjectType: 'ai_execution',
    subjectId: params.planId,
    actor,
    payload: {
      approved_by_user_id: params.approvedByUserId ?? params.user.id,
      engine: params.executionEngine ?? 'deterministic-state-machine',
      plan_hash: params.planHash,
      plan_id: params.planId,
      policy_snapshot_hash: params.policySnapshot.snapshotHash,
      policy_snapshot_id: params.policySnapshot.snapshotId,
      prompt_hash: sha256Hex(params.prompt),
      status: params.status,
      step_count: params.stepProofs.length,
    },
  });
  proofEventIds.push(planEvt.event.id);
  let lastCheckpoint = planEvt.checkpoint;

  for (const step of params.stepProofs) {
    const stepEvt = appendProofEvent(db, {
      companyId: params.companyId,
      eventType: 'ai.step_mutated',
      subjectType: 'ai_execution',
      subjectId: params.planId,
      actor,
      payload: {
        action: step.action,
        after_hash: step.afterHash,
        before_hash: step.beforeHash,
        entity_key: step.entityKey,
        module_key: step.moduleKey,
        plan_id: params.planId,
        policy_snapshot_hash: params.policySnapshot.snapshotHash,
        policy_snapshot_id: params.policySnapshot.snapshotId,
        step_id: step.stepId,
        target_id: step.targetId,
        target_table: step.targetTable,
      },
    });
    proofEventIds.push(stepEvt.event.id);
    lastCheckpoint = stepEvt.checkpoint;
  }

  return {
    proofEventIds,
    checkpointId: lastCheckpoint.id,
    checkpointMerkleRoot: lastCheckpoint.merkle_root,
    signingPublicKeyPem: lastCheckpoint.public_key_pem,
  };
}
