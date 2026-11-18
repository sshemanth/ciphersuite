import { ModuleKey } from './bizsuite';
import type { SessionContext } from './dialogue';

export type StepAction = 'create' | 'update' | 'delete' | 'stock_movement' | 'notify';

export interface ExecutionStep {
  stepId: string;
  moduleKey: ModuleKey;
  entityKey: string;
  action: StepAction;
  targetId?: string;
  payload: Record<string, unknown>;
  dependsOn?: string[];
  description: string;
}

export interface ExecutionPlan {
  id: string;
  idempotencyKey: string;
  prompt: string;
  steps: ExecutionStep[];
  context?: SessionContext;
  metadata: {
    requestedByUserId: string;
    requestedAt: string;
    totalSteps: number;
  };
}

export interface StateDiff {
  op: 'add' | 'replace' | 'remove';
  path: string;
  oldValue?: unknown;
  newValue?: unknown;
}

export interface StepProof {
  stepId: string;
  moduleKey: ModuleKey;
  entityKey: string;
  action: string;
  targetId: string;
  targetTable: string;
  beforeHash: string;
  afterHash: string;
  diff: StateDiff[];
  externalProof?: {
    type: 'notification' | 'webhook';
    id: string;
    recipient?: string;
    summary?: string;
  };
  durationMs: number;
  timestamp?: string;
  policySnapshotHash?: string;
}

export interface RollbackSummary {
  failedAtStepId: string;
  revertedStepsCount: number;
  reason: string;
}

export interface PolicySnapshot {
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
  snapshotHash: string;
  keyId: string;
  publicKeyPem: string;
  keyFingerprint: string;
  signature: string;
}

export interface ProofReceipt {
  receiptId: string;
  executionId: string;
  idempotencyKey: string;
  status: 'COMPLETED' | 'ROLLED_BACK' | 'FAILED';
  prompt: string;
  companyId: string;
  actorUserId: string;
  actorName: string;
  timestamp: string;
  totalDurationMs: number;
  stepProofs: StepProof[];
  merkleStateRoot: string;
  verificationSeal: string;
  receiptHash?: string;
  planHash?: string;
  businessType?: string;
  department?: ModuleKey;
  keyId?: string;
  rollbackSummary?: RollbackSummary;
  policySnapshot?: PolicySnapshot;
  proofEventIds?: string[];
  checkpointId?: string;
  checkpointMerkleRoot?: string;
  signingPublicKeyPem?: string;
}

export interface ExecutionResponse {
  receipt: ProofReceipt;
  cached?: boolean;
}
