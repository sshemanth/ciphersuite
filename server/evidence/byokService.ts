import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { createId } from '../db';
import { recordAuditLog } from '../domainServices';
import { CommitmentError, getNextCommitmentChainLink } from './commitmentEngine';
import {
  appendProofEvent,
  canonicalJson,
  computeCommitmentStateHash,
  computeEvidenceStateHash,
  sha256Hex,
  type CommitmentEvidenceRecord,
  type CommitmentStateRecord,
  type ProofActor,
} from './proofEngine';

export const BYOK_ENCRYPTED_FIELDS = [
  'commitments.promise_statement (via commitments.encrypted_payload)',
  'commitment_evidence.summary (via v1:byok ciphertext envelope)',
] as const;

export const BYOK_UNENCRYPTED_METADATA_FIELDS = [
  'commitments.title',
  'commitments.status',
  'commitments.due_date',
  'commitments.account_name',
  'commitments.promised_to_name',
  'commitments.owner_name',
  'commitments.deal_id',
  'commitments.invoice_id',
  'commitments.project_id',
  'commitments.ticket_id',
  'company_id',
  'proof_events.event_hash',
  'proof_checkpoints.merkle_root',
] as const;

export type ByokAlgorithm = 'RSA-OAEP-256' | 'X25519';

export interface TenantByokKeyRecord {
  id: string;
  companyId: string;
  keyPurpose: 'byok_encryption_rsa' | 'byok_encryption_x25519';
  algorithm: ByokAlgorithm;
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
  encryptedFields: readonly string[];
  unencryptedFields: readonly string[];
  unencryptedCommitmentCount: number;
  unencryptedEvidenceCount: number;
}

export function assertNoPrivateKeyMaterial(rawInput: unknown): void {
  const serialized = JSON.stringify(rawInput ?? {});
  if (
    /BEGIN[^-]*PRIVATE KEY/i.test(serialized) ||
    /["']privateKey(?:Pem)?["']/i.test(serialized) ||
    /["']private_key(?:_pem)?["']/i.test(serialized)
  ) {
    throw new CommitmentError(
      400,
      'Operator-blind violation: customer private keys must never be sent to the server.'
    );
  }
}

function mapKeyRow(row: {
  id: string;
  company_id: string;
  key_purpose: string;
  algorithm: string;
  public_key_pem: string;
  wrapped_dek: string;
  key_fingerprint: string;
  status: string;
  rotated_at: string;
  created_at: string;
}): TenantByokKeyRecord {
  return {
    id: row.id,
    companyId: row.company_id,
    keyPurpose:
      row.key_purpose === 'byok_encryption_x25519'
        ? 'byok_encryption_x25519'
        : 'byok_encryption_rsa',
    algorithm: row.algorithm === 'X25519' ? 'X25519' : 'RSA-OAEP-256',
    publicKeyPem: row.public_key_pem,
    wrappedDek: row.wrapped_dek,
    keyFingerprint: row.key_fingerprint,
    status: row.status as TenantByokKeyRecord['status'],
    rotatedAt: row.rotated_at,
    createdAt: row.created_at,
  };
}

export function getTenantByokStatus(
  db: DatabaseSync,
  companyId: string
): TenantByokStatus {
  const rows = db
    .prepare(
      `SELECT id, company_id, key_purpose, algorithm, public_key_pem,
              wrapped_dek, key_fingerprint, status, rotated_at, created_at
       FROM tenant_keys
       WHERE company_id = ?
         AND key_purpose IN ('byok_encryption_rsa', 'byok_encryption_x25519')
       ORDER BY created_at DESC, rowid DESC`
    )
    .all(companyId) as Array<{
    id: string;
    company_id: string;
    key_purpose: string;
    algorithm: string;
    public_key_pem: string;
    wrapped_dek: string;
    key_fingerprint: string;
    status: string;
    rotated_at: string;
    created_at: string;
  }>;

  const mapped = rows.map(mapKeyRow);
  const activeKey = mapped.find((k) => k.status === 'active') ?? null;
  const unencCommitRow = db
    .prepare(
      `SELECT COUNT(*) AS c FROM commitments
       WHERE company_id = ?
         AND promise_statement != ''
         AND promise_statement != '[BYOK_ENCRYPTED]'`
    )
    .get(companyId) as { c: number } | undefined;
  const unencEvidenceRow = db
    .prepare(
      `SELECT COUNT(*) AS c FROM commitment_evidence
       WHERE company_id = ?
         AND summary != ''
         AND summary != '[BYOK_ENCRYPTED]'
         AND summary NOT LIKE 'v1:byok:%'`
    )
    .get(companyId) as { c: number } | undefined;

  return {
    enabled: Boolean(activeKey),
    activeKey,
    keyHistory: mapped,
    encryptedFields: BYOK_ENCRYPTED_FIELDS,
    unencryptedFields: BYOK_UNENCRYPTED_METADATA_FIELDS,
    unencryptedCommitmentCount: Number(unencCommitRow?.c ?? 0),
    unencryptedEvidenceCount: Number(unencEvidenceRow?.c ?? 0),
  };
}

function upsertByokKey(
  db: DatabaseSync,
  companyId: string,
  actor: ProofActor,
  input: {
    algorithm?: string;
    publicKeyPem: string;
    wrappedDek: string;
  },
  mode: 'register' | 'rotate',
  options: { ipAddress?: string } = {}
): TenantByokKeyRecord {
  assertNoPrivateKeyMaterial(input);

  const algorithm: ByokAlgorithm = input.algorithm === 'X25519' ? 'X25519' : 'RSA-OAEP-256';
  const publicKeyPem = String(input.publicKeyPem ?? '').trim();
  const wrappedDek = String(input.wrappedDek ?? '').trim();

  if (!publicKeyPem) {
    throw new CommitmentError(400, 'Customer SPKI publicKeyPem is required.');
  }
  if (!wrappedDek) {
    throw new CommitmentError(400, 'Customer wrappedDek is required.');
  }

  let parsedKey: crypto.KeyObject;
  try {
    parsedKey = crypto.createPublicKey(publicKeyPem);
  } catch {
    throw new CommitmentError(400, 'Invalid publicKeyPem: unable to parse SPKI public key.');
  }

  if (algorithm === 'X25519' && parsedKey.asymmetricKeyType !== 'x25519') {
    throw new CommitmentError(400, 'Public key does not match declared X25519 algorithm.');
  }
  if (algorithm === 'RSA-OAEP-256' && parsedKey.asymmetricKeyType !== 'rsa') {
    throw new CommitmentError(400, 'Public key does not match declared RSA-OAEP-256 algorithm.');
  }

  const keyId = createId('byok');
  const keyPurpose =
    algorithm === 'X25519' ? 'byok_encryption_x25519' : 'byok_encryption_rsa';
  const keyFingerprint = sha256Hex(publicKeyPem).slice(0, 32);
  const nowIso = new Date().toISOString();

  db.exec('SAVEPOINT sp_byok_key');
  try {
    db.prepare(
      `UPDATE tenant_keys
       SET status = 'rotated', rotated_at = ?
       WHERE company_id = ?
         AND key_purpose IN ('byok_encryption_rsa', 'byok_encryption_x25519')
         AND status = 'active'`
    ).run(nowIso, companyId);

    db.prepare(
      `INSERT INTO tenant_keys (
        id, company_id, key_purpose, algorithm, public_key_pem, encrypted_private_key,
        wrapped_dek, key_fingerprint, status, rotated_at, created_at
      ) VALUES (?, ?, ?, ?, ?, '', ?, ?, 'active', '', ?)`
    ).run(
      keyId,
      companyId,
      keyPurpose,
      algorithm,
      publicKeyPem,
      wrappedDek,
      keyFingerprint,
      nowIso
    );

    const eventType = mode === 'rotate' ? 'byok.key_rotated' : 'byok.key_registered';
    appendProofEvent(db, {
      companyId,
      eventType,
      subjectType: 'byok_key',
      subjectId: keyId,
      actor,
      createdAt: nowIso,
      payload: {
        action: mode,
        algorithm,
        key_fingerprint: keyFingerprint,
        key_id: keyId,
        key_purpose: keyPurpose,
      },
    });

    recordAuditLog(db, {
      companyId,
      actorUserId: actor.userId,
      actorName: actor.name,
      actorRole: actor.role,
      action: mode === 'rotate' ? 'byok_key_rotated' : 'byok_key_registered',
      moduleKey: 'crm',
      entityKey: 'tenant_keys',
      targetId: keyId,
      summary: `${mode === 'rotate' ? 'Rotated' : 'Registered'} BYOK ${algorithm} key (${keyFingerprint}) without storing private key`,
      ipAddress: options.ipAddress ?? '',
    });

    db.exec('RELEASE sp_byok_key');
  } catch (err) {
    db.exec('ROLLBACK TO sp_byok_key');
    db.exec('RELEASE sp_byok_key');
    throw err;
  }

  const row = db
    .prepare(
      `SELECT id, company_id, key_purpose, algorithm, public_key_pem,
              wrapped_dek, key_fingerprint, status, rotated_at, created_at
       FROM tenant_keys WHERE id = ? AND company_id = ?`
    )
    .get(keyId, companyId) as {
    id: string;
    company_id: string;
    key_purpose: string;
    algorithm: string;
    public_key_pem: string;
    wrapped_dek: string;
    key_fingerprint: string;
    status: string;
    rotated_at: string;
    created_at: string;
  };

  return mapKeyRow(row);
}

export function registerTenantByokKey(
  db: DatabaseSync,
  companyId: string,
  actor: ProofActor,
  input: { algorithm?: string; publicKeyPem: string; wrappedDek: string },
  options: { ipAddress?: string } = {}
): TenantByokKeyRecord {
  return upsertByokKey(db, companyId, actor, input, 'register', options);
}

export function rotateTenantByokKey(
  db: DatabaseSync,
  companyId: string,
  actor: ProofActor,
  input: { algorithm?: string; publicKeyPem: string; wrappedDek: string },
  options: { ipAddress?: string } = {}
): TenantByokKeyRecord {
  return upsertByokKey(db, companyId, actor, input, 'rotate', options);
}

export function revokeTenantByokKey(
  db: DatabaseSync,
  companyId: string,
  actor: ProofActor,
  keyId: string,
  options: { ipAddress?: string } = {}
): TenantByokKeyRecord {
  const existing = db
    .prepare(
      `SELECT id, company_id, key_purpose, algorithm, public_key_pem,
              wrapped_dek, key_fingerprint, status, rotated_at, created_at
       FROM tenant_keys
       WHERE id = ? AND company_id = ?
         AND key_purpose IN ('byok_encryption_rsa', 'byok_encryption_x25519')`
    )
    .get(keyId, companyId) as
    | {
        id: string;
        company_id: string;
        key_purpose: string;
        algorithm: string;
        public_key_pem: string;
        wrapped_dek: string;
        key_fingerprint: string;
        status: string;
        rotated_at: string;
        created_at: string;
      }
    | undefined;

  if (!existing) {
    throw new CommitmentError(404, 'BYOK key not found in your company.');
  }

  const nowIso = existing.rotated_at || new Date().toISOString();
  db.exec('SAVEPOINT sp_byok_revoke');
  try {
    db.prepare(
      `UPDATE tenant_keys
       SET status = 'revoked', rotated_at = ?
       WHERE id = ? AND company_id = ?`
    ).run(nowIso, keyId, companyId);

    appendProofEvent(db, {
      companyId,
      eventType: 'byok.key_revoked',
      subjectType: 'byok_key',
      subjectId: keyId,
      actor,
      createdAt: nowIso,
      payload: {
        action: 'revoked',
        key_fingerprint: existing.key_fingerprint,
        key_id: keyId,
      },
    });

    recordAuditLog(db, {
      companyId,
      actorUserId: actor.userId,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'byok_key_revoked',
      moduleKey: 'crm',
      entityKey: 'tenant_keys',
      targetId: keyId,
      summary: `Revoked BYOK key ${keyId} (${existing.key_fingerprint})`,
      ipAddress: options.ipAddress ?? '',
    });

    db.exec('RELEASE sp_byok_revoke');
  } catch (err) {
    db.exec('ROLLBACK TO sp_byok_revoke');
    db.exec('RELEASE sp_byok_revoke');
    throw err;
  }

  const updated = db
    .prepare(
      `SELECT id, company_id, key_purpose, algorithm, public_key_pem,
              wrapped_dek, key_fingerprint, status, rotated_at, created_at
       FROM tenant_keys WHERE id = ? AND company_id = ?`
    )
    .get(keyId, companyId) as typeof existing;

  return mapKeyRow(updated);
}

export function backfillTenantByokData(
  db: DatabaseSync,
  companyId: string,
  actor: ProofActor,
  input: {
    commitments?: Array<{ id: string; encryptedPayload: string }>;
    evidence?: Array<{ id: string; encryptedSummary: string }>;
  },
  options: { ipAddress?: string } = {}
): { commitmentsUpdated: number; evidenceUpdated: number } {
  const status = getTenantByokStatus(db, companyId);
  if (!status.enabled || !status.activeKey) {
    throw new CommitmentError(400, 'An active BYOK key is required before backfilling records.');
  }

  const commitmentItems = Array.isArray(input.commitments) ? input.commitments : [];
  const evidenceItems = Array.isArray(input.evidence) ? input.evidence : [];
  if (commitmentItems.length > 500 || evidenceItems.length > 500) {
    throw new CommitmentError(400, 'Backfill batch size cannot exceed 500 records per request.');
  }

  let commitmentsUpdated = 0;
  let evidenceUpdated = 0;
  const nowIso = new Date().toISOString();

  db.exec('SAVEPOINT sp_byok_backfill');
  try {
    for (const item of commitmentItems) {
      const id = String(item?.id ?? '').trim();
      const encryptedPayload = String(item?.encryptedPayload ?? '').trim();
      const envelope = encryptedPayload.split(':');
      if (
        !id ||
        envelope.length !== 5 ||
        envelope[0] !== 'v1' ||
        envelope[1] !== 'byok' ||
        !envelope[2] ||
        !envelope[3] ||
        !envelope[4]
      ) {
        throw new CommitmentError(400, 'Invalid BYOK envelope.');
      }
      const envelopeFingerprint = envelope[2];
      if (envelopeFingerprint !== status.activeKey.keyFingerprint) {
        throw new CommitmentError(
          400,
          'Backfill ciphertext must be encrypted with the active BYOK key.'
        );
      }
      const existing = db
        .prepare('SELECT id FROM commitments WHERE id = ? AND company_id = ?')
        .get(id, companyId);
      if (!existing) {
        throw new CommitmentError(404, `Commitment ${id} not found in your company.`);
      }

      db.prepare(
        `UPDATE commitments
         SET promise_statement = '[BYOK_ENCRYPTED]', encrypted_payload = ?, updated_at = ?
         WHERE id = ? AND company_id = ?`
      ).run(encryptedPayload, nowIso, id, companyId);

      const updatedRow = db
        .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
        .get(id, companyId) as unknown as CommitmentStateRecord;
      const { commitmentEventCount, commitmentPrevEventHash } = getNextCommitmentChainLink(
        db,
        companyId,
        id
      );
      const { event } = appendProofEvent(db, {
        companyId,
        eventType: 'commitment.byok_encrypted',
        subjectType: 'commitment',
        subjectId: id,
        actor,
        createdAt: nowIso,
        payload: {
          action: 'byok_encrypted',
          commitment_event_count: commitmentEventCount,
          commitment_id: id,
          commitment_prev_event_hash: commitmentPrevEventHash,
          key_fingerprint: status.activeKey.keyFingerprint,
          state_hash: computeCommitmentStateHash(updatedRow),
        },
      });
      db.prepare(
        'UPDATE commitments SET latest_event_id = ?, latest_event_hash = ? WHERE id = ? AND company_id = ?'
      ).run(event.id, event.event_hash, id, companyId);
      commitmentsUpdated++;
    }

    for (const item of evidenceItems) {
      const id = String(item?.id ?? '').trim();
      const encryptedSummary = String(item?.encryptedSummary ?? '').trim();
      const envelope = encryptedSummary.split(':');
      if (
        !id ||
        envelope.length !== 5 ||
        envelope[0] !== 'v1' ||
        envelope[1] !== 'byok' ||
        !envelope[2] ||
        !envelope[3] ||
        !envelope[4]
      ) {
        throw new CommitmentError(400, 'Invalid BYOK envelope.');
      }
      if (envelope[2] !== status.activeKey.keyFingerprint) {
        throw new CommitmentError(
          400,
          'Backfill ciphertext must be encrypted with the active BYOK key.'
        );
      }
      const existing = db
        .prepare('SELECT * FROM commitment_evidence WHERE id = ? AND company_id = ?')
        .get(id, companyId) as unknown as CommitmentEvidenceRecord | undefined;
      if (!existing) {
        throw new CommitmentError(404, `Evidence ${id} not found in your company.`);
      }

      const nextContentHash = sha256Hex(
        canonicalJson({
          commitment_id: existing.commitment_id,
          evidence_type: existing.evidence_type,
          source_record_id: existing.source_record_id,
          source_table: existing.source_table,
          summary: encryptedSummary,
          title: existing.title,
        })
      );

      db.prepare(
        `UPDATE commitment_evidence
         SET summary = ?, content_hash = ?
         WHERE id = ? AND company_id = ?`
      ).run(encryptedSummary, nextContentHash, id, companyId);
      db.prepare(
        'UPDATE commitments SET updated_at = ? WHERE id = ? AND company_id = ?'
      ).run(nowIso, existing.commitment_id, companyId);

      const updatedCommitment = db
        .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
        .get(existing.commitment_id, companyId) as unknown as CommitmentStateRecord;
      const updatedEvidence = db
        .prepare('SELECT * FROM commitment_evidence WHERE id = ? AND company_id = ?')
        .get(id, companyId) as unknown as CommitmentEvidenceRecord;

      const { commitmentEventCount, commitmentPrevEventHash } = getNextCommitmentChainLink(
        db,
        companyId,
        existing.commitment_id
      );
      const { event } = appendProofEvent(db, {
        companyId,
        eventType: 'commitment.evidence_byok_encrypted',
        subjectType: 'commitment',
        subjectId: existing.commitment_id,
        actor,
        createdAt: nowIso,
        payload: {
          action: 'evidence_byok_encrypted',
          commitment_event_count: commitmentEventCount,
          commitment_id: existing.commitment_id,
          commitment_prev_event_hash: commitmentPrevEventHash,
          evidence_id: id,
          evidence_state_hash: computeEvidenceStateHash(updatedEvidence),
          state_hash: computeCommitmentStateHash(updatedCommitment),
        },
      });
      db.prepare(
        'UPDATE commitment_evidence SET proof_event_id = ? WHERE id = ? AND company_id = ?'
      ).run(event.id, id, companyId);
      db.prepare(
        'UPDATE commitments SET latest_event_id = ?, latest_event_hash = ? WHERE id = ? AND company_id = ?'
      ).run(event.id, event.event_hash, existing.commitment_id, companyId);
      evidenceUpdated++;
    }

    if (commitmentsUpdated > 0 || evidenceUpdated > 0) {
      recordAuditLog(db, {
        companyId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'byok_backfill_completed',
        moduleKey: 'crm',
        entityKey: 'commitments',
        targetId: status.activeKey.id,
        summary: `Encrypted ${commitmentsUpdated} commitment(s) and ${evidenceUpdated} evidence record(s) under BYOK key ${status.activeKey.keyFingerprint}`,
        ipAddress: options.ipAddress ?? '',
      });
    }

    db.exec('RELEASE sp_byok_backfill');
  } catch (err) {
    db.exec('ROLLBACK TO sp_byok_backfill');
    db.exec('RELEASE sp_byok_backfill');
    throw err;
  }

  return { commitmentsUpdated, evidenceUpdated };
}
