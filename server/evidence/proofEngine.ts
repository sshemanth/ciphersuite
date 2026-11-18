import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { canonicalJson, sha256Hex } from '../execution/canonical';

export { canonicalJson, sha256Hex };

export const PROOF_GENESIS_HASH = '0'.repeat(64);
const EMPTY_MERKLE_ROOT = sha256Hex('EMPTY_PROOF_CHECKPOINT');

export const MAX_BUNDLE_EVENTS = 5000;
export const MAX_BUNDLE_CHECKPOINTS = 366;
export const MAX_BUNDLE_COMMITMENTS = 1000;
export const MAX_BUNDLE_EVIDENCE = 5000;
export const MAX_MERKLE_DEPTH = 16;
export const MAX_MERKLE_LEAVES = 65536;

export interface VerifyProofBundleOptions {
  pinnedKeyFingerprint?: string;
  pinnedPublicKeyPem?: string;
}

function normalizeVerifyOptions(
  options?: VerifyProofBundleOptions | string
): VerifyProofBundleOptions {
  if (typeof options === 'string') {
    return { pinnedKeyFingerprint: options };
  }
  return options ?? {};
}

export function getPinnedKeyForCompanyFromEnv(companyId: string): string | undefined {
  const raw = String(process.env.PINNED_TENANT_KEYS_JSON ?? '').trim();
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const val = parsed?.[companyId];
    return typeof val === 'string' && val.trim() ? val.trim() : undefined;
  } catch {
    return undefined;
  }
}

export interface ProofActor {
  userId: string;
  name: string;
  role: string;
}

export interface ProofEventRow {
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

export interface ProofCheckpointRow {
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

export interface CommitmentStateRecord {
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
  status: string;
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
  encrypted_payload: string;
  updated_at: string;
  created_at: string;
  latest_event_id?: string;
  latest_event_hash?: string;
}

export interface CommitmentEvidenceRecord {
  id: string;
  company_id: string;
  commitment_id: string;
  evidence_type: string;
  title: string;
  summary: string;
  source_table: string;
  source_record_id: string;
  content_hash: string;
  recorded_by_user_id: string;
  recorded_by_name: string;
  proof_event_id?: string;
  created_at: string;
}

export interface ProofVerificationError {
  layer: 'event_chain' | 'commitment_state' | 'evidence_state' | 'merkle_proof' | 'checkpoint_signature' | 'key_binding';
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
  commitments: CommitmentStateRecord[];
  evidence: CommitmentEvidenceRecord[];
  events: ProofEventRow[];
  checkpoints: ProofCheckpointRow[];
  merkleProofs: Record<string, MerkleInclusionProof>;
}

const derivedKeyCache = new Map<string, Buffer>();

function getTenantKeyEncryptionKey(): Buffer {
  const raw =
    process.env.PROOF_SIGNING_MASTER_KEY ||
    process.env.ENCRYPTION_KEY ||
    process.env.AI_SEAL_SECRET ||
    '';
  let secret = raw;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('PROOF_SIGNING_MASTER_KEY or ENCRYPTION_KEY is required in production.');
    }
    secret = 'ciphersuite-dev-proof-key-material';
  }
  const cached = derivedKeyCache.get(secret);
  if (cached) return cached;
  const key = crypto.scryptSync(secret, 'ciphersuite-tenant-proof-key-v1', 32);
  derivedKeyCache.set(secret, key);
  return key;
}

function encryptPrivateKeyPem(pem: string): string {
  const key = getTenantKeyEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(pem, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${ciphertext.toString('hex')}`;
}

function decryptPrivateKeyPem(encrypted: string): string {
  const parts = encrypted.split(':');
  if (parts.length !== 3) {
    throw new Error('Encrypted signing key format is invalid.');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getTenantKeyEncryptionKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]).toString('utf8');
}

function newProofId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export function getOrCreateCompanySigningKey(
  db: DatabaseSync,
  companyId: string
): {
  id: string;
  publicKeyPem: string;
  privateKeyPem: string;
  keyFingerprint: string;
} {
  const existing = db
    .prepare(
      `SELECT id, public_key_pem, encrypted_private_key, key_fingerprint
       FROM tenant_keys
       WHERE company_id = ? AND key_purpose = 'proof_signing_ed25519' AND status = 'active'
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(companyId) as
    | {
        id: string;
        public_key_pem: string;
        encrypted_private_key: string;
        key_fingerprint: string;
      }
    | undefined;

  if (existing) {
    return {
      id: existing.id,
      publicKeyPem: existing.public_key_pem,
      privateKeyPem: decryptPrivateKeyPem(existing.encrypted_private_key),
      keyFingerprint: existing.key_fingerprint,
    };
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const keyId = newProofId('tkey');
  const keyFingerprint = sha256Hex(publicKey.trim());
  const encryptedPrivateKey = encryptPrivateKeyPem(privateKey);
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO tenant_keys (
      id, company_id, key_purpose, algorithm, public_key_pem, encrypted_private_key,
      wrapped_dek, key_fingerprint, status, rotated_at, created_at
    ) VALUES (?, ?, 'proof_signing_ed25519', 'Ed25519', ?, ?, '', ?, 'active', '', ?)`
  ).run(keyId, companyId, publicKey, encryptedPrivateKey, keyFingerprint, now);

  return {
    id: keyId,
    publicKeyPem: publicKey,
    privateKeyPem: privateKey,
    keyFingerprint,
  };
}

export function getCompanyPublicSigningKey(
  db: DatabaseSync,
  companyId: string
): {
  id: string;
  publicKeyPem: string;
  keyFingerprint: string;
} | null {
  const row = db
    .prepare(
      `SELECT id, public_key_pem, key_fingerprint
       FROM tenant_keys
       WHERE company_id = ? AND key_purpose = 'proof_signing_ed25519' AND status = 'active'
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(companyId) as
    | { id: string; public_key_pem: string; key_fingerprint: string }
    | undefined;
  if (!row) return null;
  return {
    id: row.id,
    publicKeyPem: row.public_key_pem,
    keyFingerprint: row.key_fingerprint,
  };
}

export function commitmentStateSnapshot(row: CommitmentStateRecord): Record<string, unknown> {
  return {
    id: row.id,
    company_id: row.company_id,
    title: row.title,
    promise_statement: row.promise_statement,
    promised_by_user_id: row.promised_by_user_id,
    promised_by_name: row.promised_by_name,
    promised_to_name: row.promised_to_name,
    promised_to_email: row.promised_to_email,
    owner_user_id: row.owner_user_id,
    owner_name: row.owner_name,
    due_date: row.due_date,
    status: row.status,
    account_name: row.account_name,
    contact_id: row.contact_id ?? null,
    deal_id: row.deal_id ?? null,
    project_id: row.project_id ?? null,
    task_id: row.task_id ?? null,
    invoice_id: row.invoice_id ?? null,
    ticket_id: row.ticket_id ?? null,
    ai_execution_id: row.ai_execution_id ?? null,
    waived_reason: row.waived_reason,
    disputed_reason: row.disputed_reason,
    encrypted_payload: row.encrypted_payload,
    updated_at: row.updated_at,
    created_at: row.created_at,
  };
}

export function evidenceStateSnapshot(row: CommitmentEvidenceRecord): Record<string, unknown> {
  return {
    id: row.id,
    company_id: row.company_id,
    commitment_id: row.commitment_id,
    evidence_type: row.evidence_type,
    title: row.title,
    summary: row.summary,
    source_table: row.source_table,
    source_record_id: row.source_record_id,
    content_hash: row.content_hash,
    recorded_by_user_id: row.recorded_by_user_id,
    recorded_by_name: row.recorded_by_name,
    created_at: row.created_at,
  };
}

export function computeCommitmentStateHash(row: CommitmentStateRecord): string {
  return sha256Hex(canonicalJson(commitmentStateSnapshot(row)));
}

export function computeEvidenceStateHash(row: CommitmentEvidenceRecord): string {
  return sha256Hex(canonicalJson(evidenceStateSnapshot(row)));
}

export function computeProofEventHash(input: {
  company_id: string;
  sequence_num: number;
  event_type: string;
  subject_type: string;
  subject_id: string;
  actor_user_id: string;
  actor_name: string;
  actor_role: string;
  payload_hash: string;
  prev_hash: string;
  created_at: string;
}): string {
  return sha256Hex(
    canonicalJson({
      actor_name: input.actor_name,
      actor_role: input.actor_role,
      actor_user_id: input.actor_user_id,
      company_id: input.company_id,
      created_at: input.created_at,
      event_type: input.event_type,
      payload_hash: input.payload_hash,
      prev_hash: input.prev_hash,
      sequence_num: input.sequence_num,
      subject_id: input.subject_id,
      subject_type: input.subject_type,
    })
  );
}

export function computeMerkleRootFromHashes(hashes: string[]): string {
  if (hashes.length === 0) return EMPTY_MERKLE_ROOT;
  let level = [...hashes];
  while (level.length > 1) {
    const parents: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] ?? left;
      parents.push(sha256Hex(`${left}:${right}`));
    }
    level = parents;
  }
  return level[0];
}

export function buildMerkleInclusionProof(
  hashes: string[],
  targetIndex: number,
  meta: { eventId: string; checkpointId: string }
): MerkleInclusionProof {
  if (targetIndex < 0 || targetIndex >= hashes.length) {
    throw new Error('Target index is out of bounds for Merkle inclusion proof.');
  }
  const leafHash = hashes[targetIndex];
  const steps: MerkleInclusionStep[] = [];
  let idx = targetIndex;
  let level = [...hashes];
  while (level.length > 1) {
    const parents: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] ?? left;
      if (i === idx) {
        steps.push({ position: 'right', siblingHash: right });
      } else if (i + 1 === idx) {
        steps.push({ position: 'left', siblingHash: left });
      }
      parents.push(sha256Hex(`${left}:${right}`));
    }
    idx = Math.floor(idx / 2);
    level = parents;
  }
  return {
    eventId: meta.eventId,
    checkpointId: meta.checkpointId,
    leafHash,
    leafIndex: targetIndex,
    totalLeaves: hashes.length,
    merkleRoot: level[0],
    steps,
  };
}

export function verifyMerkleInclusionProof(
  proof: MerkleInclusionProof,
  expectedMerkleRoot: string
): boolean {
  if (!proof || !Array.isArray(proof.steps)) return false;
  if (
    !Number.isInteger(proof.totalLeaves) ||
    proof.totalLeaves < 1 ||
    proof.totalLeaves > MAX_MERKLE_LEAVES
  ) {
    return false;
  }
  const expectedDepth = proof.totalLeaves === 1 ? 0 : Math.ceil(Math.log2(proof.totalLeaves));
  if (proof.steps.length > MAX_MERKLE_DEPTH || proof.steps.length !== expectedDepth) return false;
  if (!/^[a-f0-9]{64}$/.test(proof.leafHash) || !/^[a-f0-9]{64}$/.test(expectedMerkleRoot)) {
    return false;
  }
  let current = proof.leafHash;
  for (const step of proof.steps) {
    if (!/^[a-f0-9]{64}$/.test(step.siblingHash)) return false;
    current =
      step.position === 'left'
        ? sha256Hex(`${step.siblingHash}:${current}`)
        : sha256Hex(`${current}:${step.siblingHash}`);
  }
  return current === expectedMerkleRoot && current === proof.merkleRoot;
}

export function canonicalCheckpointMessage(cp: {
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
}): string {
  return canonicalJson({
    checkpoint_date: cp.checkpoint_date,
    company_id: cp.company_id,
    end_sequence: cp.end_sequence,
    event_count: cp.event_count,
    first_event_hash: cp.first_event_hash,
    id: cp.id,
    key_id: cp.key_id,
    last_event_hash: cp.last_event_hash,
    merkle_root: cp.merkle_root,
    start_sequence: cp.start_sequence,
  });
}

export function verifySignatureEd25519(
  publicKeyPem: string,
  message: string,
  signatureBase64: string
): boolean {
  try {
    const msg = Buffer.from(message, 'utf8');
    const sig = Buffer.from(signatureBase64, 'base64');
    return crypto.verify(null, msg, publicKeyPem, sig);
  } catch {
    return false;
  }
}

export function signDigestEd25519(
  db: DatabaseSync,
  companyId: string,
  message: string
): {
  keyId: string;
  publicKeyPem: string;
  keyFingerprint: string;
  signature: string;
} {
  const signingKey = getOrCreateCompanySigningKey(db, companyId);
  const signature = crypto
    .sign(null, Buffer.from(message, 'utf8'), signingKey.privateKeyPem)
    .toString('base64');
  return {
    keyId: signingKey.id,
    publicKeyPem: signingKey.publicKeyPem,
    keyFingerprint: signingKey.keyFingerprint,
    signature,
  };
}

export function verifyCheckpointSignature(checkpoint: ProofCheckpointRow): boolean {
  return verifySignatureEd25519(
    checkpoint.public_key_pem,
    canonicalCheckpointMessage(checkpoint),
    checkpoint.signature
  );
}

export function ensureDailyCheckpoint(
  db: DatabaseSync,
  companyId: string,
  checkpointDate?: string
): ProofCheckpointRow | null {
  const latestEvent = db
    .prepare(
      'SELECT sequence_num, event_hash, created_at FROM proof_events WHERE company_id = ? ORDER BY sequence_num DESC LIMIT 1'
    )
    .get(companyId) as { sequence_num: number; event_hash: string; created_at: string } | undefined;

  if (!latestEvent) return null;

  const rawTargetDate = checkpointDate || latestEvent.created_at.slice(0, 10);
  const lastCheckpoint = db
    .prepare(
      'SELECT * FROM proof_checkpoints WHERE company_id = ? ORDER BY end_sequence DESC LIMIT 1'
    )
    .get(companyId) as unknown as ProofCheckpointRow | undefined;

  const targetDate =
    lastCheckpoint && rawTargetDate < lastCheckpoint.checkpoint_date
      ? lastCheckpoint.checkpoint_date
      : rawTargetDate;

  const existingDateCheckpoint = db
    .prepare(
      'SELECT * FROM proof_checkpoints WHERE company_id = ? AND checkpoint_date = ? LIMIT 1'
    )
    .get(companyId, targetDate) as unknown as ProofCheckpointRow | undefined;

  const signingKey = getOrCreateCompanySigningKey(db, companyId);
  const now = new Date().toISOString();

  let checkpointId: string;
  let startSeq: number;
  const endSeq = latestEvent.sequence_num;

  const updatingCheckpoint =
    existingDateCheckpoint ??
    (lastCheckpoint && lastCheckpoint.checkpoint_date === targetDate ? lastCheckpoint : undefined);

  if (updatingCheckpoint) {
    checkpointId = updatingCheckpoint.id;
    startSeq = updatingCheckpoint.start_sequence;
  } else {
    checkpointId = newProofId('chk');
    startSeq = lastCheckpoint ? lastCheckpoint.end_sequence + 1 : 1;
  }

  if (startSeq > endSeq) {
    return updatingCheckpoint ?? lastCheckpoint ?? null;
  }

  const events = db
    .prepare(
      `SELECT id, sequence_num, event_hash
       FROM proof_events
       WHERE company_id = ? AND sequence_num >= ? AND sequence_num <= ?
       ORDER BY sequence_num ASC`
    )
    .all(companyId, startSeq, endSeq) as Array<{
    id: string;
    sequence_num: number;
    event_hash: string;
  }>;

  if (events.length === 0) return null;

  const merkleRoot = computeMerkleRootFromHashes(events.map((e) => e.event_hash));
  const firstHash = events[0].event_hash;
  const lastHash = events[events.length - 1].event_hash;
  const message = canonicalCheckpointMessage({
    id: checkpointId,
    company_id: companyId,
    checkpoint_date: targetDate,
    start_sequence: startSeq,
    end_sequence: endSeq,
    event_count: events.length,
    first_event_hash: firstHash,
    last_event_hash: lastHash,
    merkle_root: merkleRoot,
    key_id: signingKey.id,
  });
  const signature = crypto
    .sign(null, Buffer.from(message, 'utf8'), signingKey.privateKeyPem)
    .toString('base64');

  if (updatingCheckpoint) {
    db.prepare(
      `UPDATE proof_checkpoints
       SET end_sequence = ?, event_count = ?, first_event_hash = ?, last_event_hash = ?,
           merkle_root = ?, key_id = ?, public_key_pem = ?, signature = ?, created_at = ?
       WHERE id = ? AND company_id = ?`
    ).run(
      endSeq,
      events.length,
      firstHash,
      lastHash,
      merkleRoot,
      signingKey.id,
      signingKey.publicKeyPem,
      signature,
      now,
      checkpointId,
      companyId
    );
  } else {
    db.prepare(
      `INSERT INTO proof_checkpoints (
        id, company_id, checkpoint_date, start_sequence, end_sequence, event_count,
        first_event_hash, last_event_hash, merkle_root, key_id, public_key_pem, signature, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      checkpointId,
      companyId,
      targetDate,
      startSeq,
      endSeq,
      events.length,
      firstHash,
      lastHash,
      merkleRoot,
      signingKey.id,
      signingKey.publicKeyPem,
      signature,
      now
    );
  }

  db.prepare(
    `UPDATE proof_events
     SET checkpoint_id = ?
     WHERE company_id = ? AND sequence_num >= ? AND sequence_num <= ?`
  ).run(checkpointId, companyId, startSeq, endSeq);

  return db
    .prepare('SELECT * FROM proof_checkpoints WHERE id = ? AND company_id = ?')
    .get(checkpointId, companyId) as unknown as ProofCheckpointRow;
}

export function appendProofEvent(
  db: DatabaseSync,
  params: {
    companyId: string;
    eventType: string;
    subjectType: string;
    subjectId: string;
    actor: ProofActor;
    payload: Record<string, unknown>;
    createdAt?: string;
  }
): { event: ProofEventRow; checkpoint: ProofCheckpointRow } {
  const latest = db
    .prepare(
      'SELECT sequence_num, event_hash FROM proof_events WHERE company_id = ? ORDER BY sequence_num DESC LIMIT 1'
    )
    .get(params.companyId) as { sequence_num: number; event_hash: string } | undefined;

  const sequenceNum = (latest?.sequence_num ?? 0) + 1;
  const prevHash = latest?.event_hash ?? PROOF_GENESIS_HASH;
  const createdAt = params.createdAt ?? new Date().toISOString();
  const canonicalPayload = canonicalJson(params.payload);
  const payloadHash = sha256Hex(canonicalPayload);
  const eventId = newProofId('pevt');
  const eventHash = computeProofEventHash({
    company_id: params.companyId,
    sequence_num: sequenceNum,
    event_type: params.eventType,
    subject_type: params.subjectType,
    subject_id: params.subjectId,
    actor_user_id: params.actor.userId,
    actor_name: params.actor.name,
    actor_role: params.actor.role,
    payload_hash: payloadHash,
    prev_hash: prevHash,
    created_at: createdAt,
  });

  db.prepare(
    `INSERT INTO proof_events (
      id, company_id, sequence_num, event_type, subject_type, subject_id,
      actor_user_id, actor_name, actor_role, canonical_payload, payload_hash,
      prev_hash, event_hash, checkpoint_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?)`
  ).run(
    eventId,
    params.companyId,
    sequenceNum,
    params.eventType,
    params.subjectType,
    params.subjectId,
    params.actor.userId,
    params.actor.name,
    params.actor.role,
    canonicalPayload,
    payloadHash,
    prevHash,
    eventHash,
    createdAt
  );

  const checkpoint = ensureDailyCheckpoint(db, params.companyId, createdAt.slice(0, 10));
  if (!checkpoint) {
    throw new Error('Failed to create proof checkpoint for appended proof event.');
  }

  const event = db
    .prepare('SELECT * FROM proof_events WHERE id = ? AND company_id = ?')
    .get(eventId, params.companyId) as unknown as ProofEventRow;

  return { event, checkpoint };
}

function parseEventPayload(raw: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export function verifyCompanyProofChain(
  db: DatabaseSync,
  companyId: string,
  options?: VerifyProofBundleOptions | string
): ChainVerificationResult {
  const errors: ProofVerificationError[] = [];
  const opts = normalizeVerifyOptions(options);
  const pinnedFp = (opts.pinnedKeyFingerprint || '').trim().toLowerCase();
  const pinnedPem = (opts.pinnedPublicKeyPem || '').trim();
  if (!pinnedFp && !pinnedPem) {
    errors.push({
      layer: 'key_binding',
      code: 'missing_pinned_key',
      message: 'A customer-supplied pinned tenant key is required.',
    });
  }

  const events = db
    .prepare('SELECT * FROM proof_events WHERE company_id = ? ORDER BY sequence_num ASC')
    .all(companyId) as unknown as ProofEventRow[];
  const checkpoints = db
    .prepare('SELECT * FROM proof_checkpoints WHERE company_id = ? ORDER BY start_sequence ASC')
    .all(companyId) as unknown as ProofCheckpointRow[];
  const commitments = db
    .prepare('SELECT * FROM commitments WHERE company_id = ? ORDER BY created_at ASC')
    .all(companyId) as unknown as CommitmentStateRecord[];
  const evidence = db
    .prepare('SELECT * FROM commitment_evidence WHERE company_id = ? ORDER BY created_at ASC')
    .all(companyId) as unknown as CommitmentEvidenceRecord[];

  const tenantSigningKeys = db
    .prepare(
      `SELECT id, public_key_pem, key_fingerprint
       FROM tenant_keys
       WHERE company_id = ? AND key_purpose = 'proof_signing_ed25519'`
    )
    .all(companyId) as Array<{
    id: string;
    public_key_pem: string;
    key_fingerprint: string;
  }>;
  const keyMap = new Map(tenantSigningKeys.map((k) => [k.id, k]));
  const activeKey = getCompanyPublicSigningKey(db, companyId);
  if ((pinnedFp || pinnedPem) && !activeKey) {
    errors.push({
      layer: 'key_binding',
      code: 'untrusted_signing_key',
      message: 'No active tenant signing key found to match the customer-pinned key.',
    });
  }
  if (pinnedFp && activeKey && activeKey.keyFingerprint.toLowerCase() !== pinnedFp) {
    errors.push({
      layer: 'key_binding',
      code: 'untrusted_signing_key',
      message: 'Active tenant signing key does not match the externally pinned key fingerprint.',
    });
  }
  if (pinnedPem && activeKey && activeKey.publicKeyPem.trim() !== pinnedPem) {
    errors.push({
      layer: 'key_binding',
      code: 'untrusted_signing_key',
      message: 'Active tenant signing key does not match the externally pinned public key.',
    });
  }

  // 1. Verify hash chain across proof_events
  let expectedPrevHash = PROOF_GENESIS_HASH;
  const eventById = new Map<string, ProofEventRow>();
  const latestCommitmentEvent = new Map<string, ProofEventRow>();
  const commitmentEventsBySubject = new Map<string, ProofEventRow[]>();
  const seenCommitmentSubjects = new Set<string>();
  const evidenceEvents = new Map<string, { event: ProofEventRow; payload: Record<string, unknown> }>();

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    eventById.set(ev.id, ev);

    if (ev.sequence_num !== i + 1) {
      errors.push({
        layer: 'event_chain',
        code: 'sequence_gap',
        recordId: ev.id,
        message: `Expected sequence_num ${i + 1}, found ${ev.sequence_num}.`,
      });
    }
    if (ev.prev_hash !== expectedPrevHash) {
      errors.push({
        layer: 'event_chain',
        code: 'prev_hash_mismatch',
        recordId: ev.id,
        message: `Event ${ev.id} prev_hash does not match preceding event hash.`,
      });
    }

    const parsedPayload = parseEventPayload(ev.canonical_payload);
    if (!parsedPayload) {
      errors.push({
        layer: 'event_chain',
        code: 'invalid_payload_json',
        recordId: ev.id,
        message: `Event ${ev.id} canonical_payload is not valid JSON.`,
      });
    } else {
      const recomputedCanonical = canonicalJson(parsedPayload);
      const recomputedPayloadHash = sha256Hex(recomputedCanonical);
      if (recomputedCanonical !== ev.canonical_payload || recomputedPayloadHash !== ev.payload_hash) {
        errors.push({
          layer: 'event_chain',
          code: 'payload_hash_mismatch',
          recordId: ev.id,
          message: `Event ${ev.id} payload_hash or canonical encoding was tampered.`,
        });
      }
      if (ev.event_type === 'commitment.evidence_attached' && typeof parsedPayload.evidence_id === 'string') {
        evidenceEvents.set(parsedPayload.evidence_id, { event: ev, payload: parsedPayload });
      }
    }

    const recomputedEventHash = computeProofEventHash(ev);
    if (recomputedEventHash !== ev.event_hash) {
      errors.push({
        layer: 'event_chain',
        code: 'event_hash_mismatch',
        recordId: ev.id,
        message: `Event ${ev.id} event_hash does not match canonical event fields.`,
      });
    }

    if (ev.subject_type === 'commitment') {
      seenCommitmentSubjects.add(ev.subject_id);
      latestCommitmentEvent.set(ev.subject_id, ev);
      const list = commitmentEventsBySubject.get(ev.subject_id) ?? [];
      list.push(ev);
      commitmentEventsBySubject.set(ev.subject_id, list);
    }

    expectedPrevHash = ev.event_hash;
  }

  for (const [subjectId, list] of commitmentEventsBySubject) {
    let prevSubjectHash = PROOF_GENESIS_HASH;
    for (let j = 0; j < list.length; j++) {
      const ev = list[j];
      const payload = parseEventPayload(ev.canonical_payload);
      if (
        payload &&
        payload.commitment_event_count !== undefined &&
        (payload.commitment_event_count !== j + 1 ||
          payload.commitment_prev_event_hash !== prevSubjectHash)
      ) {
        errors.push({
          layer: 'event_chain',
          code: 'commitment_event_omitted',
          recordId: subjectId,
          message: `Commitment ${subjectId} event ${ev.id} failed per-commitment sequence continuity.`,
        });
      }
      prevSubjectHash = ev.event_hash;
    }
  }

  // 2. Verify every commitment row against its latest proof event
  const commitmentById = new Map<string, CommitmentStateRecord>();
  for (const row of commitments) {
    commitmentById.set(row.id, row);
    const latestEv = latestCommitmentEvent.get(row.id);
    if (!latestEv) {
      errors.push({
        layer: 'commitment_state',
        code: 'missing_proof_event',
        recordId: row.id,
        message: `Commitment ${row.id} has no corresponding proof event.`,
      });
      continue;
    }
    if (row.latest_event_id !== latestEv.id || row.latest_event_hash !== latestEv.event_hash) {
      errors.push({
        layer: 'commitment_state',
        code: 'latest_event_pointer_mismatch',
        recordId: row.id,
        message: `Commitment ${row.id} latest_event pointer does not match proof chain head.`,
      });
    }
    const payload = parseEventPayload(latestEv.canonical_payload);
    const expectedStateHash = computeCommitmentStateHash(row);
    if (!payload || payload.state_hash !== expectedStateHash) {
      errors.push({
        layer: 'commitment_state',
        code: 'commitment_state_mismatch',
        recordId: row.id,
        message: `Commitment ${row.id} row contents were altered outside the proof ledger.`,
      });
    }
  }

  for (const subjectId of seenCommitmentSubjects) {
    if (!commitmentById.has(subjectId)) {
      errors.push({
        layer: 'commitment_state',
        code: 'missing_commitment_row',
        recordId: subjectId,
        message: `Commitment ${subjectId} referenced in proof_events is missing from commitments table.`,
      });
    }
  }

  // 3. Verify every evidence row against its proof event
  const evidenceById = new Map<string, CommitmentEvidenceRecord>();
  for (const row of evidence) {
    evidenceById.set(row.id, row);
    const ev = row.proof_event_id ? eventById.get(row.proof_event_id) : undefined;
    if (!ev) {
      errors.push({
        layer: 'evidence_state',
        code: 'missing_evidence_event',
        recordId: row.id,
        message: `Evidence ${row.id} has no corresponding proof event.`,
      });
      continue;
    }
    const payload = parseEventPayload(ev.canonical_payload);
    const expectedEvidenceHash = computeEvidenceStateHash(row);
    if (!payload || payload.evidence_id !== row.id || payload.evidence_state_hash !== expectedEvidenceHash) {
      errors.push({
        layer: 'evidence_state',
        code: 'evidence_state_mismatch',
        recordId: row.id,
        message: `Evidence ${row.id} row contents were altered outside the proof ledger.`,
      });
    }
  }

  for (const [evidenceId] of evidenceEvents) {
    if (!evidenceById.has(evidenceId)) {
      errors.push({
        layer: 'evidence_state',
        code: 'missing_evidence_row',
        recordId: evidenceId,
        message: `Evidence ${evidenceId} recorded in proof_events is missing from commitment_evidence table.`,
      });
    }
  }

  // 4. Verify checkpoints, Merkle roots, key binding, and Ed25519 signatures
  if (events.length > 0 && checkpoints.length === 0) {
    errors.push({
      layer: 'checkpoint_signature',
      code: 'missing_checkpoints',
      message: 'Events exist without signed daily Merkle checkpoints.',
    });
  }

  let expectedStartSeq = 1;
  for (const cp of checkpoints) {
    if (cp.start_sequence !== expectedStartSeq) {
      errors.push({
        layer: 'checkpoint_signature',
        code: 'checkpoint_sequence_gap',
        recordId: cp.id,
        message: `Checkpoint ${cp.id} expected start_sequence ${expectedStartSeq}, got ${cp.start_sequence}.`,
      });
    }
    const slice = events.filter(
      (ev) => ev.sequence_num >= cp.start_sequence && ev.sequence_num <= cp.end_sequence
    );
    if (slice.length !== cp.event_count || slice.length === 0) {
      errors.push({
        layer: 'checkpoint_signature',
        code: 'checkpoint_count_mismatch',
        recordId: cp.id,
        message: `Checkpoint ${cp.id} event_count (${cp.event_count}) does not match slice (${slice.length}).`,
      });
    } else {
      if (slice[0].event_hash !== cp.first_event_hash) {
        errors.push({
          layer: 'checkpoint_signature',
          code: 'checkpoint_first_hash_mismatch',
          recordId: cp.id,
          message: `Checkpoint ${cp.id} first_event_hash mismatch.`,
        });
      }
      if (slice[slice.length - 1].event_hash !== cp.last_event_hash) {
        errors.push({
          layer: 'checkpoint_signature',
          code: 'checkpoint_last_hash_mismatch',
          recordId: cp.id,
          message: `Checkpoint ${cp.id} last_event_hash mismatch.`,
        });
      }
      const recomputedRoot = computeMerkleRootFromHashes(slice.map((ev) => ev.event_hash));
      if (recomputedRoot !== cp.merkle_root) {
        errors.push({
          layer: 'merkle_proof',
          code: 'checkpoint_merkle_mismatch',
          recordId: cp.id,
          message: `Checkpoint ${cp.id} Merkle root does not match contained events.`,
        });
      }
      for (const ev of slice) {
        if (ev.checkpoint_id !== cp.id) {
          errors.push({
            layer: 'merkle_proof',
            code: 'event_checkpoint_link_mismatch',
            recordId: ev.id,
            message: `Event ${ev.id} checkpoint_id does not point to covering checkpoint ${cp.id}.`,
          });
        }
      }
    }

    const storedKey = keyMap.get(cp.key_id);
    if (!storedKey || storedKey.public_key_pem.trim() !== cp.public_key_pem.trim()) {
      errors.push({
        layer: 'key_binding',
        code: 'checkpoint_key_mismatch',
        recordId: cp.id,
        message: `Checkpoint ${cp.id} public_key_pem does not match tenant key ${cp.key_id}.`,
      });
    }
    if (pinnedFp && sha256Hex(cp.public_key_pem.trim()).toLowerCase() !== pinnedFp) {
      errors.push({
        layer: 'key_binding',
        code: 'untrusted_signing_key',
        recordId: cp.id,
        message: `Checkpoint ${cp.id} public key fingerprint does not match the pinned tenant key.`,
      });
    }
    if (pinnedPem && cp.public_key_pem.trim() !== pinnedPem) {
      errors.push({
        layer: 'key_binding',
        code: 'untrusted_signing_key',
        recordId: cp.id,
        message: `Checkpoint ${cp.id} public key does not match the pinned tenant public key.`,
      });
    }

    if (!verifyCheckpointSignature(cp)) {
      errors.push({
        layer: 'checkpoint_signature',
        code: 'invalid_ed25519_signature',
        recordId: cp.id,
        message: `Checkpoint ${cp.id} Ed25519 signature verification failed.`,
      });
    }

    expectedStartSeq = cp.end_sequence + 1;
  }

  if (events.length > 0 && checkpoints.length > 0 && expectedStartSeq - 1 !== events[events.length - 1].sequence_num) {
    errors.push({
      layer: 'checkpoint_signature',
      code: 'uncovered_tail_events',
      message: 'One or more proof events are not covered by a signed checkpoint.',
    });
  }

  const latestEvent = events[events.length - 1];
  const latestCheckpoint = checkpoints[checkpoints.length - 1];

  return {
    verified: errors.length === 0,
    companyId,
    eventCount: events.length,
    commitmentCount: commitments.length,
    evidenceCount: evidence.length,
    checkpointCount: checkpoints.length,
    latestEventHash: latestEvent?.event_hash ?? PROOF_GENESIS_HASH,
    latestMerkleRoot: latestCheckpoint?.merkle_root ?? EMPTY_MERKLE_ROOT,
    publicKeyPem: activeKey?.publicKeyPem ?? '',
    keyFingerprint: activeKey?.keyFingerprint ?? '',
    errors,
  };
}

export function getEventWithMerkleProof(
  db: DatabaseSync,
  companyId: string,
  eventId: string
): {
  event: ProofEventRow;
  payload: Record<string, unknown> | null;
  checkpoint: ProofCheckpointRow | null;
  merkleProof: MerkleInclusionProof | null;
} | null {
  const event = db
    .prepare('SELECT * FROM proof_events WHERE id = ? AND company_id = ?')
    .get(eventId, companyId) as unknown as ProofEventRow | undefined;
  if (!event) return null;

  const checkpoint = event.checkpoint_id
    ? (db
        .prepare('SELECT * FROM proof_checkpoints WHERE id = ? AND company_id = ?')
        .get(event.checkpoint_id, companyId) as unknown as ProofCheckpointRow | undefined) ?? null
    : null;

  let merkleProof: MerkleInclusionProof | null = null;
  if (checkpoint) {
    const slice = db
      .prepare(
        `SELECT id, event_hash
         FROM proof_events
         WHERE company_id = ? AND sequence_num >= ? AND sequence_num <= ?
         ORDER BY sequence_num ASC`
      )
      .all(companyId, checkpoint.start_sequence, checkpoint.end_sequence) as Array<{
      id: string;
      event_hash: string;
    }>;
    const index = slice.findIndex((item) => item.id === event.id);
    if (index >= 0) {
      merkleProof = buildMerkleInclusionProof(
        slice.map((item) => item.event_hash),
        index,
        { eventId: event.id, checkpointId: checkpoint.id }
      );
    }
  }

  return {
    event,
    payload: parseEventPayload(event.canonical_payload),
    checkpoint,
    merkleProof,
  };
}

export function exportProofBundle(
  db: DatabaseSync,
  companyId: string,
  commitmentId?: string
): ProofBundle {
  const company = db
    .prepare('SELECT id, name FROM companies WHERE id = ?')
    .get(companyId) as { id: string; name: string } | undefined;
  if (!company) {
    throw new Error('Company not found.');
  }

  const signingKey = getOrCreateCompanySigningKey(db, companyId);
  const allEvents = db
    .prepare('SELECT * FROM proof_events WHERE company_id = ? ORDER BY sequence_num ASC')
    .all(companyId) as unknown as ProofEventRow[];
  const allCheckpoints = db
    .prepare('SELECT * FROM proof_checkpoints WHERE company_id = ? ORDER BY start_sequence ASC')
    .all(companyId) as unknown as ProofCheckpointRow[];

  let commitments: CommitmentStateRecord[];
  let evidence: CommitmentEvidenceRecord[];
  let events: ProofEventRow[];
  let checkpoints: ProofCheckpointRow[];
  const scope: 'company' | 'commitment' = commitmentId ? 'commitment' : 'company';

  if (commitmentId) {
    const row = db
      .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
      .get(commitmentId, companyId) as unknown as CommitmentStateRecord | undefined;
    if (!row) {
      throw new Error('Commitment not found in your company.');
    }
    commitments = [row];
    evidence = db
      .prepare(
        'SELECT * FROM commitment_evidence WHERE company_id = ? AND commitment_id = ? ORDER BY created_at ASC'
      )
      .all(companyId, commitmentId) as unknown as CommitmentEvidenceRecord[];
    events = allEvents.filter(
      (ev) => ev.subject_type === 'commitment' && ev.subject_id === commitmentId
    );
    const checkpointIds = new Set(events.map((ev) => ev.checkpoint_id).filter(Boolean));
    checkpoints = allCheckpoints.filter((cp) => checkpointIds.has(cp.id));
  } else {
    commitments = db
      .prepare('SELECT * FROM commitments WHERE company_id = ? ORDER BY created_at ASC')
      .all(companyId) as unknown as CommitmentStateRecord[];
    evidence = db
      .prepare('SELECT * FROM commitment_evidence WHERE company_id = ? ORDER BY created_at ASC')
      .all(companyId) as unknown as CommitmentEvidenceRecord[];
    events = allEvents;
    checkpoints = allCheckpoints;
  }

  const merkleProofs: Record<string, MerkleInclusionProof> = {};
  for (const cp of checkpoints) {
    const slice = allEvents.filter(
      (ev) => ev.sequence_num >= cp.start_sequence && ev.sequence_num <= cp.end_sequence
    );
    const hashes = slice.map((ev) => ev.event_hash);
    for (const ev of events) {
      if (ev.checkpoint_id === cp.id) {
        const idx = slice.findIndex((item) => item.id === ev.id);
        if (idx >= 0) {
          merkleProofs[ev.id] = buildMerkleInclusionProof(hashes, idx, {
            eventId: ev.id,
            checkpointId: cp.id,
          });
        }
      }
    }
  }

  return {
    bundleVersion: 'ciphersuite-proof-bundle-v1',
    scope,
    exportedAt: new Date().toISOString(),
    company: {
      id: company.id,
      name: company.name,
    },
    signingKey: {
      keyId: signingKey.id,
      algorithm: 'Ed25519',
      publicKeyPem: signingKey.publicKeyPem,
      keyFingerprint: signingKey.keyFingerprint,
    },
    commitments,
    evidence,
    events,
    checkpoints,
    merkleProofs,
  };
}

export function verifyProofBundle(
  bundle: ProofBundle,
  options?: VerifyProofBundleOptions | string
): {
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
} {
  const errors: ProofVerificationError[] = [];
  if (!bundle || bundle.bundleVersion !== 'ciphersuite-proof-bundle-v1') {
    return {
      verified: false,
      errors: [
        {
          layer: 'event_chain',
          code: 'invalid_bundle_version',
          message: 'Unsupported or missing CipherSuite proof bundle version.',
        },
      ],
      summary: {
        scope: 'unknown',
        companyId: '',
        commitmentsChecked: 0,
        evidenceChecked: 0,
        eventsChecked: 0,
        checkpointsChecked: 0,
        merkleProofsChecked: 0,
      },
    };
  }

  if (bundle.scope !== 'company' && bundle.scope !== 'commitment') {
    return {
      verified: false,
      errors: [
        {
          layer: 'event_chain',
          code: 'invalid_bundle_scope',
          message: 'Proof bundle scope must be "company" or "commitment".',
        },
      ],
      summary: {
        scope: String(bundle.scope ?? 'unknown'),
        companyId: bundle.company?.id ?? '',
        commitmentsChecked: 0,
        evidenceChecked: 0,
        eventsChecked: 0,
        checkpointsChecked: 0,
        merkleProofsChecked: 0,
      },
    };
  }

  const events = Array.isArray(bundle.events) ? bundle.events : [];
  const checkpoints = Array.isArray(bundle.checkpoints) ? bundle.checkpoints : [];
  const commitments = Array.isArray(bundle.commitments) ? bundle.commitments : [];
  const evidence = Array.isArray(bundle.evidence) ? bundle.evidence : [];
  const merkleProofs =
    bundle.merkleProofs && typeof bundle.merkleProofs === 'object' && !Array.isArray(bundle.merkleProofs)
      ? bundle.merkleProofs
      : {};
  const merkleProofKeys = Object.keys(merkleProofs);

  if (
    events.length > MAX_BUNDLE_EVENTS ||
    checkpoints.length > MAX_BUNDLE_CHECKPOINTS ||
    commitments.length > MAX_BUNDLE_COMMITMENTS ||
    evidence.length > MAX_BUNDLE_EVIDENCE ||
    merkleProofKeys.length > MAX_BUNDLE_EVENTS
  ) {
    return {
      verified: false,
      errors: [
        {
          layer: 'event_chain',
          code: 'bundle_limits_exceeded',
          message: 'Proof bundle exceeds maximum structural limits.',
        },
      ],
      summary: {
        scope: bundle.scope,
        companyId: bundle.company?.id ?? '',
        commitmentsChecked: 0,
        evidenceChecked: 0,
        eventsChecked: 0,
        checkpointsChecked: 0,
        merkleProofsChecked: 0,
      },
    };
  }

  const opts = normalizeVerifyOptions(options);
  const pinnedFp = (opts.pinnedKeyFingerprint || '').trim().toLowerCase();
  const pinnedPem = (opts.pinnedPublicKeyPem || '').trim();
  if (!pinnedFp && !pinnedPem) {
    errors.push({
      layer: 'key_binding',
      code: 'missing_pinned_key',
      message:
        'Out-of-band pinned tenant key fingerprint or public key PEM is required to verify bundle authenticity.',
    });
  }

  const actualPubPem = String(bundle.signingKey?.publicKeyPem || '').trim();
  const keyFp = sha256Hex(actualPubPem);
  if (!actualPubPem || keyFp !== String(bundle.signingKey?.keyFingerprint || '').trim().toLowerCase()) {
    errors.push({
      layer: 'key_binding',
      code: 'key_fingerprint_mismatch',
      message: 'Signing key fingerprint does not match publicKeyPem.',
    });
  }
  if (pinnedFp && keyFp.toLowerCase() !== pinnedFp) {
    errors.push({
      layer: 'key_binding',
      code: 'untrusted_signing_key',
      message: 'Bundle signing key fingerprint does not match the pinned tenant key fingerprint.',
    });
  }
  if (pinnedPem && (actualPubPem !== pinnedPem || keyFp !== sha256Hex(pinnedPem))) {
    errors.push({
      layer: 'key_binding',
      code: 'untrusted_signing_key',
      message: 'Bundle signing key does not match the pinned tenant public key.',
    });
  }

  if (bundle.scope === 'commitment' && (commitments.length === 0 || events.length === 0)) {
    errors.push({
      layer: 'commitment_state',
      code: 'missing_commitments',
      message: 'Commitment proof bundle must include at least one commitment and its proof events.',
    });
  }

  const eventById = new Map<string, ProofEventRow>();
  const latestCommitmentEvent = new Map<string, ProofEventRow>();
  const commitmentEventsBySubject = new Map<string, ProofEventRow[]>();
  const commitmentIdSet = new Set(commitments.map((c) => c.id));
  const checkpointById = new Map(checkpoints.map((cp) => [cp.id, cp]));

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    eventById.set(ev.id, ev);

    if (ev.company_id !== bundle.company?.id) {
      errors.push({
        layer: 'event_chain',
        code: 'company_mismatch',
        recordId: ev.id,
        message: `Event ${ev.id} company_id does not match bundle company.`,
      });
    }

    if (
      bundle.scope === 'commitment' &&
      (ev.subject_type !== 'commitment' || !commitmentIdSet.has(ev.subject_id))
    ) {
      errors.push({
        layer: 'event_chain',
        code: 'unexpected_bundle_event',
        recordId: ev.id,
        message: `Commitment bundle contains event ${ev.id} outside the granted commitment scope.`,
      });
    }

    if (ev.sequence_num === 1 && ev.prev_hash !== PROOF_GENESIS_HASH) {
      errors.push({
        layer: 'event_chain',
        code: 'genesis_prev_hash_mismatch',
        recordId: ev.id,
        message: `Genesis event ${ev.id} prev_hash must be 64 zeroes.`,
      });
    }

    if (bundle.scope === 'company') {
      if (ev.sequence_num !== i + 1) {
        errors.push({
          layer: 'event_chain',
          code: 'sequence_gap',
          recordId: ev.id,
          message: `Expected sequence_num ${i + 1}, got ${ev.sequence_num}.`,
        });
      }
      if (i > 0 && ev.prev_hash !== events[i - 1].event_hash) {
        errors.push({
          layer: 'event_chain',
          code: 'prev_hash_mismatch',
          recordId: ev.id,
          message: `Event ${ev.id} prev_hash link is broken.`,
        });
      }
    } else if (i > 0 && ev.sequence_num === events[i - 1].sequence_num + 1 && ev.prev_hash !== events[i - 1].event_hash) {
      errors.push({
        layer: 'event_chain',
        code: 'prev_hash_mismatch',
        recordId: ev.id,
        message: `Adjacent event ${ev.id} prev_hash link is broken.`,
      });
    }

    const parsedPayload = parseEventPayload(ev.canonical_payload);
    if (!parsedPayload) {
      errors.push({
        layer: 'event_chain',
        code: 'invalid_payload_json',
        recordId: ev.id,
        message: `Event ${ev.id} payload is invalid JSON.`,
      });
    } else {
      const recomputedCanonical = canonicalJson(parsedPayload);
      if (recomputedCanonical !== ev.canonical_payload || sha256Hex(recomputedCanonical) !== ev.payload_hash) {
        errors.push({
          layer: 'event_chain',
          code: 'payload_hash_mismatch',
          recordId: ev.id,
          message: `Event ${ev.id} payload_hash mismatch.`,
        });
      }
    }

    if (computeProofEventHash(ev) !== ev.event_hash) {
      errors.push({
        layer: 'event_chain',
        code: 'event_hash_mismatch',
        recordId: ev.id,
        message: `Event ${ev.id} event_hash mismatch.`,
      });
    }

    const merkleProof = merkleProofs[ev.id];
    const cp = checkpointById.get(ev.checkpoint_id);
    if (!cp) {
      errors.push({
        layer: 'checkpoint_signature',
        code: 'missing_event_checkpoint',
        recordId: ev.id,
        message: `Event ${ev.id} is missing checkpoint ${ev.checkpoint_id}.`,
      });
    } else if (!merkleProof) {
      errors.push({
        layer: 'merkle_proof',
        code: 'missing_merkle_proof',
        recordId: ev.id,
        message: `Event ${ev.id} is missing its Merkle inclusion proof.`,
      });
    } else if (
      merkleProof.eventId !== ev.id ||
      merkleProof.checkpointId !== cp.id ||
      merkleProof.leafHash !== ev.event_hash ||
      !verifyMerkleInclusionProof(merkleProof, cp.merkle_root)
    ) {
      errors.push({
        layer: 'merkle_proof',
        code: 'invalid_merkle_proof',
        recordId: ev.id,
        message: `Merkle inclusion proof failed for event ${ev.id}.`,
      });
    }

    if (ev.subject_type === 'commitment') {
      const list = commitmentEventsBySubject.get(ev.subject_id) ?? [];
      list.push(ev);
      commitmentEventsBySubject.set(ev.subject_id, list);
      const currentLatest = latestCommitmentEvent.get(ev.subject_id);
      if (!currentLatest || ev.sequence_num > currentLatest.sequence_num) {
        latestCommitmentEvent.set(ev.subject_id, ev);
      }
    }
  }

  for (const cp of checkpoints) {
    if (cp.company_id !== bundle.company?.id) {
      errors.push({
        layer: 'checkpoint_signature',
        code: 'checkpoint_company_mismatch',
        recordId: cp.id,
        message: `Checkpoint ${cp.id} company_id mismatch.`,
      });
    }
    if (!actualPubPem || cp.public_key_pem.trim() !== actualPubPem) {
      errors.push({
        layer: 'key_binding',
        code: 'checkpoint_key_mismatch',
        recordId: cp.id,
        message: `Checkpoint ${cp.id} public key does not match bundle signingKey.`,
      });
    }
    if (
      !actualPubPem ||
      !verifySignatureEd25519(actualPubPem, canonicalCheckpointMessage(cp), cp.signature)
    ) {
      errors.push({
        layer: 'checkpoint_signature',
        code: 'invalid_ed25519_signature',
        recordId: cp.id,
        message: `Checkpoint ${cp.id} Ed25519 signature verification failed.`,
      });
    }
    if (bundle.scope === 'company') {
      const slice = events.filter(
        (ev) => ev.sequence_num >= cp.start_sequence && ev.sequence_num <= cp.end_sequence
      );
      if (slice.length !== cp.event_count || computeMerkleRootFromHashes(slice.map((e) => e.event_hash)) !== cp.merkle_root) {
        errors.push({
          layer: 'merkle_proof',
          code: 'checkpoint_merkle_mismatch',
          recordId: cp.id,
          message: `Checkpoint ${cp.id} Merkle root does not match bundle events.`,
        });
      }
    }
  }

  for (const row of commitments) {
    const cmtEvents = (commitmentEventsBySubject.get(row.id) ?? []).sort(
      (a, b) => a.sequence_num - b.sequence_num
    );
    const latestEv = latestCommitmentEvent.get(row.id);
    if (!latestEv || cmtEvents.length === 0) {
      errors.push({
        layer: 'commitment_state',
        code: 'missing_proof_event',
        recordId: row.id,
        message: `Commitment ${row.id} has no proof events in bundle.`,
      });
      continue;
    }

    if (bundle.scope === 'commitment') {
      let prevSubjHash = PROOF_GENESIS_HASH;
      for (let j = 0; j < cmtEvents.length; j++) {
        const subEv = cmtEvents[j];
        const subPayload = parseEventPayload(subEv.canonical_payload);
        if (
          !subPayload ||
          subPayload.commitment_event_count !== j + 1 ||
          subPayload.commitment_prev_event_hash !== prevSubjHash
        ) {
          errors.push({
            layer: 'event_chain',
            code: 'commitment_event_omitted',
            recordId: row.id,
            message: `Commitment ${row.id} proof bundle is missing one or more commitment events.`,
          });
          break;
        }
        prevSubjHash = subEv.event_hash;
      }
      const headPayload = parseEventPayload(latestEv.canonical_payload);
      if (!headPayload || headPayload.commitment_event_count !== cmtEvents.length) {
        errors.push({
          layer: 'event_chain',
          code: 'commitment_event_omitted',
          recordId: row.id,
          message: `Commitment ${row.id} bundle event count does not match signed head event count.`,
        });
      }
    }

    if (row.latest_event_id !== latestEv.id || row.latest_event_hash !== latestEv.event_hash) {
      errors.push({
        layer: 'commitment_state',
        code: 'latest_event_pointer_mismatch',
        recordId: row.id,
        message: `Commitment ${row.id} latest_event pointer mismatch.`,
      });
    }
    const payload = parseEventPayload(latestEv.canonical_payload);
    if (!payload || payload.state_hash !== computeCommitmentStateHash(row)) {
      errors.push({
        layer: 'commitment_state',
        code: 'commitment_state_mismatch',
        recordId: row.id,
        message: `Commitment ${row.id} contents were tampered.`,
      });
    }
  }

  for (const evRow of evidence) {
    const ev = evRow.proof_event_id ? eventById.get(evRow.proof_event_id) : undefined;
    if (!ev) {
      errors.push({
        layer: 'evidence_state',
        code: 'missing_evidence_event',
        recordId: evRow.id,
        message: `Evidence ${evRow.id} proof event missing from bundle.`,
      });
      continue;
    }
    const payload = parseEventPayload(ev.canonical_payload);
    if (!payload || payload.evidence_id !== evRow.id || payload.evidence_state_hash !== computeEvidenceStateHash(evRow)) {
      errors.push({
        layer: 'evidence_state',
        code: 'evidence_state_mismatch',
        recordId: evRow.id,
        message: `Evidence ${evRow.id} contents were tampered.`,
      });
    }
  }

  return {
    verified: errors.length === 0,
    errors,
    summary: {
      scope: bundle.scope,
      companyId: bundle.company?.id ?? '',
      commitmentsChecked: commitments.length,
      evidenceChecked: evidence.length,
      eventsChecked: events.length,
      checkpointsChecked: checkpoints.length,
      merkleProofsChecked: Object.keys(merkleProofs).length,
    },
  };
}
