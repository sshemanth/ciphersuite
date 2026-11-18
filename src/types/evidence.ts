export type CommitmentStatus =
  | 'promised'
  | 'in_progress'
  | 'kept'
  | 'late'
  | 'broken'
  | 'waived'
  | 'disputed';

export type CommitmentEvidenceType =
  | 'document'
  | 'message'
  | 'approval'
  | 'delivery_note'
  | 'payment';

export interface CommitmentRecord {
  id: string;
  company_id: string;
  title: string;
  promise_statement: string;
  promised_by_user_id: string;
  promised_by_name: string;
  promised_to_name: string;
  promised_to_email: string;
  owner_user_id: string;
  owner_name: string;
  due_date: string;
  status: CommitmentStatus;
  account_name: string;
  contact_id: string | null;
  deal_id: string | null;
  project_id: string | null;
  task_id: string | null;
  invoice_id: string | null;
  ticket_id: string | null;
  ai_execution_id: string | null;
  waived_reason: string;
  disputed_reason: string;
  latest_event_id: string;
  latest_event_hash: string;
  encrypted_payload: string;
  updated_at: string;
  created_at: string;
  evidence_count?: number;
  event_count?: number;
}

export interface CommitmentEvidenceItem {
  id: string;
  company_id: string;
  commitment_id: string;
  evidence_type: CommitmentEvidenceType;
  title: string;
  summary: string;
  source_table: string;
  source_record_id: string;
  content_hash: string;
  recorded_by_user_id: string;
  recorded_by_name: string;
  proof_event_id: string;
  created_at: string;
}

export interface ProofEventItem {
  id: string;
  company_id: string;
  sequence_num: number;
  event_type: string;
  subject_type: string;
  subject_id: string;
  actor_user_id: string;
  actor_name: string;
  actor_role: string;
  canonical_payload: string;
  payload_hash: string;
  prev_hash: string;
  event_hash: string;
  checkpoint_id: string;
  created_at: string;
}

export interface ProofCheckpointItem {
  id: string;
  company_id: string;
  checkpoint_date: string;
  start_sequence: number;
  end_sequence: number;
  event_count: number;
  first_event_hash: string;
  last_event_hash: string;
  merkle_root: string;
  key_id: string;
  public_key_pem: string;
  signature: string;
  created_at: string;
}

export interface MerkleInclusionStep {
  position: 'left' | 'right';
  siblingHash: string;
}

export interface MerkleInclusionProof {
  eventId: string;
  checkpointId: string;
  leafHash: string;
  leafIndex: number;
  totalLeaves: number;
  merkleRoot: string;
  steps: MerkleInclusionStep[];
}

export interface TraceStage {
  stage:
    | 'sales_promise'
    | 'project_task'
    | 'approval'
    | 'invoice'
    | 'payment'
    | 'support_outcome';
  label: string;
  present: boolean;
  status: string;
  summary: string;
  recordId: string | null;
  recordRef: string | null;
  hash: string | null;
  details: Record<string, unknown> | null;
}

export interface ProofBundle {
  bundleVersion: 'ciphersuite-proof-bundle-v1';
  scope: 'company' | 'commitment';
  exportedAt: string;
  company: {
    id: string;
    name: string;
  };
  signingKey: {
    keyId: string;
    algorithm: 'Ed25519';
    publicKeyPem: string;
    keyFingerprint: string;
  };
  commitments: CommitmentRecord[];
  evidence: CommitmentEvidenceItem[];
  events: ProofEventItem[];
  checkpoints: ProofCheckpointItem[];
  merkleProofs: Record<string, MerkleInclusionProof>;
}

export interface ProofVerificationError {
  layer: string;
  code: string;
  message: string;
  recordId?: string;
}

export interface ChainVerificationResult {
  verified: boolean;
  companyId: string;
  eventCount: number;
  commitmentCount: number;
  evidenceCount: number;
  checkpointCount: number;
  latestEventHash: string;
  latestMerkleRoot: string;
  publicKeyPem: string;
  keyFingerprint: string;
  errors: ProofVerificationError[];
}

export interface BundleVerificationResult {
  verified: boolean;
  errors: ProofVerificationError[];
  summary: {
    scope: string;
    companyId: string;
    commitmentsChecked: number;
    evidenceChecked: number;
    eventsChecked: number;
    checkpointsChecked: number;
    merkleProofsChecked: number;
  };
}

export interface CommitmentDetailResponse {
  commitment: CommitmentRecord;
  evidence: CommitmentEvidenceItem[];
  events: Array<{
    event: ProofEventItem;
    payload: Record<string, unknown> | null;
    checkpointId: string;
    merkleRoot: string | null;
    merkleProof: MerkleInclusionProof | null;
  }>;
  trace: TraceStage[];
  proofBundle: ProofBundle;
}

export interface CommitmentLinkOptions {
  deals: Array<{ id: string; title: string; account_name: string; stage: string }>;
  contacts: Array<{ id: string; full_name: string; account_name: string; email: string }>;
  projects: Array<{ id: string; code: string; name: string }>;
  tasks: Array<{ id: string; project_name: string; title: string; status: string }>;
  invoices: Array<{ id: string; invoice_number: string; client_name: string; status: string }>;
  tickets: Array<{ id: string; ticket_code: string; subject: string; customer_name: string; status: string }>;
}

export interface CommitmentListResponse {
  commitments: CommitmentRecord[];
  verification: ChainVerificationResult;
  linkOptions: CommitmentLinkOptions;
}

export type AuditorScopeType = 'company' | 'account' | 'commitment' | 'date_range';

export interface AuditorScope {
  type: AuditorScopeType;
  accountName?: string;
  commitmentId?: string;
  startDate?: string;
  endDate?: string;
}

export interface AuditorGrantRecord {
  id: string;
  companyId: string;
  auditorEmail: string;
  scope: AuditorScope;
  grantedByUserId: string;
  expiresAt: string;
  revokedAt: string;
  createdAt: string;
  status: 'active' | 'expired' | 'revoked';
}

export interface AuditorPortalView {
  grant: Omit<AuditorGrantRecord, 'status'>;
  company: {
    id: string;
    name: string;
    industry: string;
    currency: string;
  };
  commitments: CommitmentRecord[];
  evidence: CommitmentEvidenceItem[];
  proofEvents: ProofEventItem[];
  checkpoints: ProofCheckpointItem[];
  verification: ChainVerificationResult;
  proofBundle: ProofBundle | null;
}

export interface TenantByokKeyRecord {
  id: string;
  companyId: string;
  keyPurpose: 'byok_encryption_rsa' | 'byok_encryption_x25519';
  algorithm: 'RSA-OAEP-256' | 'X25519';
  publicKeyPem: string;
  wrappedDek: string;
  keyFingerprint: string;
  status: 'active' | 'rotated' | 'revoked';
  rotatedAt: string;
  createdAt: string;
}

export interface TenantByokStatus {
  enabled: boolean;
  activeKey: TenantByokKeyRecord | null;
  keyHistory: TenantByokKeyRecord[];
  encryptedFields: string[];
  unencryptedFields: string[];
  unencryptedCommitmentCount?: number;
  unencryptedEvidenceCount?: number;
}
