import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { createId } from '../db';
import { recordAuditLog } from '../domainServices';
import { CommitmentError } from './commitmentEngine';
import {
  appendProofEvent,
  buildMerkleInclusionProof,
  getOrCreateCompanySigningKey,
  PROOF_GENESIS_HASH,
  sha256Hex,
  verifyCompanyProofChain,
  verifyProofBundle,
  type ChainVerificationResult,
  type CommitmentEvidenceRecord,
  type CommitmentStateRecord,
  type MerkleInclusionProof,
  type ProofActor,
  type ProofBundle,
  type ProofCheckpointRow,
  type ProofEventRow,
  type ProofVerificationError,
  type VerifyProofBundleOptions,
} from './proofEngine';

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
  commitments: CommitmentStateRecord[];
  evidence: CommitmentEvidenceRecord[];
  proofEvents: ProofEventRow[];
  checkpoints: ProofCheckpointRow[];
  verification: ChainVerificationResult;
  proofBundle: ProofBundle | null;
}

function validateAndNormalizeScope(
  db: DatabaseSync,
  companyId: string,
  rawScope: AuditorScope | undefined
): AuditorScope {
  if (!rawScope || typeof rawScope !== 'object') {
    throw new CommitmentError(400, 'Auditor scope is required.');
  }

  const scopeType = rawScope.type;
  if (!['company', 'account', 'commitment', 'date_range'].includes(scopeType)) {
    throw new CommitmentError(
      400,
      'scope.type must be company, account, commitment, or date_range.'
    );
  }

  if (scopeType === 'company') {
    return { type: 'company' };
  }

  if (scopeType === 'account') {
    const accountName = String(rawScope.accountName ?? '').trim();
    if (!accountName) {
      throw new CommitmentError(400, 'scope.accountName is required for account scope.');
    }
    return { type: 'account', accountName };
  }

  if (scopeType === 'commitment') {
    const commitmentId = String(rawScope.commitmentId ?? '').trim();
    if (!commitmentId) {
      throw new CommitmentError(400, 'scope.commitmentId is required for commitment scope.');
    }
    const found = db
      .prepare('SELECT id FROM commitments WHERE id = ? AND company_id = ?')
      .get(commitmentId, companyId);
    if (!found) {
      throw new CommitmentError(404, 'Target commitment not found in your company.');
    }
    return { type: 'commitment', commitmentId };
  }

  const startDate = String(rawScope.startDate ?? '').trim();
  const endDate = String(rawScope.endDate ?? '').trim();
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRe.test(startDate) || !dateRe.test(endDate) || startDate > endDate) {
    throw new CommitmentError(
      400,
      'Valid startDate and endDate (YYYY-MM-DD, startDate <= endDate) are required for date_range scope.'
    );
  }
  return { type: 'date_range', startDate, endDate };
}

function mapGrantRow(row: {
  id: string;
  company_id: string;
  auditor_email: string;
  scope_json: string;
  granted_by_user_id: string;
  expires_at: string;
  revoked_at: string;
  created_at: string;
}): AuditorGrantRecord {
  let scope: AuditorScope = { type: 'company' };
  try {
    scope = JSON.parse(row.scope_json) as AuditorScope;
  } catch {
    // Fallback to company label if malformed
  }
  const nowIso = new Date().toISOString();
  const status: 'active' | 'expired' | 'revoked' = row.revoked_at
    ? 'revoked'
    : row.expires_at <= nowIso
      ? 'expired'
      : 'active';

  return {
    id: row.id,
    companyId: row.company_id,
    auditorEmail: row.auditor_email,
    scope,
    grantedByUserId: row.granted_by_user_id,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
    status,
  };
}

export function createAuditorGrant(
  db: DatabaseSync,
  companyId: string,
  actor: ProofActor,
  input: {
    auditorEmail: string;
    scope: AuditorScope;
    expiresInHours?: number;
  },
  options: { ipAddress?: string } = {}
): {
  grant: AuditorGrantRecord;
  rawToken: string;
  portalUrl: string;
  signingKeyFingerprint: string;
} {
  const auditorEmail = String(input.auditorEmail ?? '').trim().toLowerCase();
  if (!auditorEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(auditorEmail)) {
    throw new CommitmentError(400, 'A valid auditor email address is required.');
  }

  const scope = validateAndNormalizeScope(db, companyId, input.scope);
  const hours = input.expiresInHours !== undefined ? Number(input.expiresInHours) : 72;
  if (!Number.isFinite(hours) || hours < 1 || hours > 720) {
    throw new CommitmentError(400, 'expiresInHours must be between 1 and 720.');
  }

  const grantId = createId('aud');
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(rawToken);
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + hours * 3600_000).toISOString();

  db.exec('SAVEPOINT sp_auditor_grant');
  try {
    db.prepare(
      `INSERT INTO auditor_grants (
        id, company_id, auditor_email, scope_json, token_hash,
        granted_by_user_id, expires_at, revoked_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?)`
    ).run(
      grantId,
      companyId,
      auditorEmail,
      JSON.stringify(scope),
      tokenHash,
      actor.userId,
      expiresAt,
      nowIso
    );

    appendProofEvent(db, {
      companyId,
      eventType: 'auditor.grant_created',
      subjectType: 'auditor_grant',
      subjectId: grantId,
      actor,
      createdAt: nowIso,
      payload: {
        action: 'grant_created',
        auditor_email: auditorEmail,
        expires_at: expiresAt,
        grant_id: grantId,
        scope,
        token_hash: tokenHash,
      },
    });

    recordAuditLog(db, {
      companyId,
      actorUserId: actor.userId,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'auditor_grant_created',
      moduleKey: 'crm',
      entityKey: 'auditor_grants',
      targetId: grantId,
      summary: `Issued read-only auditor grant for ${auditorEmail} (scope: ${scope.type}, expires ${expiresAt})`,
      ipAddress: options.ipAddress ?? '',
    });

    db.exec('RELEASE sp_auditor_grant');
  } catch (err) {
    db.exec('ROLLBACK TO sp_auditor_grant');
    db.exec('RELEASE sp_auditor_grant');
    throw err;
  }

  const row = db
    .prepare(
      `SELECT id, company_id, auditor_email, scope_json, granted_by_user_id,
              expires_at, revoked_at, created_at
       FROM auditor_grants WHERE id = ? AND company_id = ?`
    )
    .get(grantId, companyId) as {
    id: string;
    company_id: string;
    auditor_email: string;
    scope_json: string;
    granted_by_user_id: string;
    expires_at: string;
    revoked_at: string;
    created_at: string;
  };

  const signingKey = getOrCreateCompanySigningKey(db, companyId);

  return {
    grant: mapGrantRow(row),
    rawToken,
    portalUrl: `/auditor#token=${rawToken}`,
    signingKeyFingerprint: signingKey.keyFingerprint,
  };
}

export function listAuditorGrants(db: DatabaseSync, companyId: string): AuditorGrantRecord[] {
  const rows = db
    .prepare(
      `SELECT id, company_id, auditor_email, scope_json, granted_by_user_id,
              expires_at, revoked_at, created_at
       FROM auditor_grants
       WHERE company_id = ?
       ORDER BY created_at DESC`
    )
    .all(companyId) as Array<{
    id: string;
    company_id: string;
    auditor_email: string;
    scope_json: string;
    granted_by_user_id: string;
    expires_at: string;
    revoked_at: string;
    created_at: string;
  }>;

  return rows.map(mapGrantRow);
}

export function revokeAuditorGrant(
  db: DatabaseSync,
  companyId: string,
  actor: ProofActor,
  grantId: string,
  options: { ipAddress?: string } = {}
): AuditorGrantRecord {
  const existing = db
    .prepare(
      `SELECT id, company_id, auditor_email, scope_json, granted_by_user_id,
              expires_at, revoked_at, created_at
       FROM auditor_grants WHERE id = ? AND company_id = ?`
    )
    .get(grantId, companyId) as
    | {
        id: string;
        company_id: string;
        auditor_email: string;
        scope_json: string;
        granted_by_user_id: string;
        expires_at: string;
        revoked_at: string;
        created_at: string;
      }
    | undefined;

  if (!existing) {
    throw new CommitmentError(404, 'Auditor grant not found in your company.');
  }

  const nowIso = existing.revoked_at || new Date().toISOString();
  if (!existing.revoked_at) {
    db.exec('SAVEPOINT sp_auditor_revoke');
    try {
      db.prepare(
        'UPDATE auditor_grants SET revoked_at = ? WHERE id = ? AND company_id = ?'
      ).run(nowIso, grantId, companyId);

      appendProofEvent(db, {
        companyId,
        eventType: 'auditor.grant_revoked',
        subjectType: 'auditor_grant',
        subjectId: grantId,
        actor,
        createdAt: nowIso,
        payload: {
          action: 'grant_revoked',
          auditor_email: existing.auditor_email,
          grant_id: grantId,
          revoked_at: nowIso,
        },
      });

      recordAuditLog(db, {
        companyId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'auditor_grant_revoked',
        moduleKey: 'crm',
        entityKey: 'auditor_grants',
        targetId: grantId,
        summary: `Revoked read-only auditor grant ${grantId} (${existing.auditor_email})`,
        ipAddress: options.ipAddress ?? '',
      });

      db.exec('RELEASE sp_auditor_revoke');
    } catch (err) {
      db.exec('ROLLBACK TO sp_auditor_revoke');
      db.exec('RELEASE sp_auditor_revoke');
      throw err;
    }
  }

  const updated = db
    .prepare(
      `SELECT id, company_id, auditor_email, scope_json, granted_by_user_id,
              expires_at, revoked_at, created_at
       FROM auditor_grants WHERE id = ? AND company_id = ?`
    )
    .get(grantId, companyId) as typeof existing;

  return mapGrantRow(updated);
}

export function checkAuditorTokenStatus(
  db: DatabaseSync,
  rawToken: string
): { active: boolean; companyId?: string; reason?: string } {
  const cleanToken = String(rawToken ?? '').trim();
  if (!cleanToken) {
    return { active: false, reason: 'Invalid, expired, or revoked auditor token.' };
  }
  const tokenHash = sha256Hex(cleanToken);
  const row = db
    .prepare('SELECT company_id, expires_at, revoked_at FROM auditor_grants WHERE token_hash = ?')
    .get(tokenHash) as { company_id: string; expires_at: string; revoked_at: string } | undefined;

  if (!row) {
    return { active: false, reason: 'Invalid, expired, or revoked auditor token.' };
  }
  const nowIso = new Date().toISOString();
  if (row.revoked_at !== '' || row.expires_at <= nowIso) {
    return { active: false, reason: 'Auditor token has expired or been revoked.' };
  }
  return { active: true, companyId: row.company_id };
}

export function resolveAuditorPortalView(
  db: DatabaseSync,
  rawToken: string,
  ipAddress = '127.0.0.1',
  auditorPin?: VerifyProofBundleOptions
): AuditorPortalView {
  const cleanToken = String(rawToken ?? '').trim();
  if (!cleanToken) {
    throw new CommitmentError(403, 'Invalid, expired, or revoked auditor token.');
  }

  const tokenHash = sha256Hex(cleanToken);
  const row = db
    .prepare(
      `SELECT id, company_id, auditor_email, scope_json, granted_by_user_id,
              expires_at, revoked_at, created_at
       FROM auditor_grants WHERE token_hash = ?`
    )
    .get(tokenHash) as
    | {
        id: string;
        company_id: string;
        auditor_email: string;
        scope_json: string;
        granted_by_user_id: string;
        expires_at: string;
        revoked_at: string;
        created_at: string;
      }
    | undefined;

  const nowIso = new Date().toISOString();
  if (!row) {
    throw new CommitmentError(403, 'Invalid, expired, or revoked auditor token.');
  }
  if (row.revoked_at !== '' || row.expires_at <= nowIso) {
    throw new CommitmentError(403, 'Auditor token has expired or been revoked.');
  }

  let scope: AuditorScope = { type: 'company' };
  try {
    scope = JSON.parse(row.scope_json) as AuditorScope;
  } catch {
    throw new CommitmentError(500, 'Stored auditor grant scope is invalid.');
  }

  const company = db
    .prepare('SELECT id, name, industry, currency FROM companies WHERE id = ?')
    .get(row.company_id) as
    | { id: string; name: string; industry: string; currency: string }
    | undefined;

  if (!company) {
    throw new CommitmentError(404, 'Granted company record was not found.');
  }

  let commitments: CommitmentStateRecord[] = [];
  if (scope.type === 'company') {
    commitments = db
      .prepare('SELECT * FROM commitments WHERE company_id = ? ORDER BY created_at DESC')
      .all(row.company_id) as unknown as CommitmentStateRecord[];
  } else if (scope.type === 'account' && scope.accountName) {
    commitments = db
      .prepare(
        'SELECT * FROM commitments WHERE company_id = ? AND lower(account_name) = lower(?) ORDER BY created_at DESC'
      )
      .all(row.company_id, scope.accountName) as unknown as CommitmentStateRecord[];
  } else if (scope.type === 'commitment' && scope.commitmentId) {
    commitments = db
      .prepare('SELECT * FROM commitments WHERE company_id = ? AND id = ?')
      .all(row.company_id, scope.commitmentId) as unknown as CommitmentStateRecord[];
  } else if (scope.type === 'date_range' && scope.startDate && scope.endDate) {
    commitments = db
      .prepare(
        `SELECT * FROM commitments
         WHERE company_id = ?
           AND (
             (due_date >= ? AND due_date <= ?)
             OR (substr(created_at, 1, 10) >= ? AND substr(created_at, 1, 10) <= ?)
           )
         ORDER BY created_at DESC`
      )
      .all(
        row.company_id,
        scope.startDate,
        scope.endDate,
        scope.startDate,
        scope.endDate
      ) as unknown as CommitmentStateRecord[];
  }

  const commitmentIds = commitments.map((c) => c.id);
  const allCompanyEvents = db
    .prepare('SELECT * FROM proof_events WHERE company_id = ? ORDER BY sequence_num ASC')
    .all(row.company_id) as unknown as ProofEventRow[];
  const allCompanyCheckpoints = db
    .prepare('SELECT * FROM proof_checkpoints WHERE company_id = ? ORDER BY start_sequence ASC')
    .all(row.company_id) as unknown as ProofCheckpointRow[];

  let evidence: CommitmentEvidenceRecord[] = [];
  let scopedEvents: ProofEventRow[] = [];
  let scopedCheckpoints: ProofCheckpointRow[] = [];

  if (scope.type === 'company') {
    evidence = db
      .prepare('SELECT * FROM commitment_evidence WHERE company_id = ? ORDER BY created_at ASC')
      .all(row.company_id) as unknown as CommitmentEvidenceRecord[];
    scopedEvents = allCompanyEvents;
    scopedCheckpoints = allCompanyCheckpoints;
  } else if (commitmentIds.length > 0) {
    const placeholders = commitmentIds.map(() => '?').join(', ');
    evidence = db
      .prepare(
        `SELECT * FROM commitment_evidence
         WHERE company_id = ? AND commitment_id IN (${placeholders})
         ORDER BY created_at ASC`
      )
      .all(row.company_id, ...commitmentIds) as unknown as CommitmentEvidenceRecord[];
    const idSet = new Set(commitmentIds);
    scopedEvents = allCompanyEvents.filter(
      (ev) => ev.subject_type === 'commitment' && idSet.has(ev.subject_id)
    );
    const cpIds = new Set(scopedEvents.map((ev) => ev.checkpoint_id).filter(Boolean));
    scopedCheckpoints = allCompanyCheckpoints.filter((cp) => cpIds.has(cp.id));
  }

  const signingKey = getOrCreateCompanySigningKey(db, row.company_id);

  let proofBundle: ProofBundle | null = null;
  if (scope.type === 'company' || commitments.length > 0) {
    const merkleProofs: Record<string, MerkleInclusionProof> = {};
    for (const cp of scopedCheckpoints) {
      const slice = allCompanyEvents.filter(
        (ev) => ev.sequence_num >= cp.start_sequence && ev.sequence_num <= cp.end_sequence
      );
      const hashes = slice.map((ev) => ev.event_hash);
      for (const ev of scopedEvents) {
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

    proofBundle = {
      bundleVersion: 'ciphersuite-proof-bundle-v1',
      scope: scope.type === 'company' ? 'company' : 'commitment',
      exportedAt: nowIso,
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
      events: scopedEvents,
      checkpoints: scopedCheckpoints,
      merkleProofs,
    };
  }

  const pinOptions: VerifyProofBundleOptions = {
    pinnedKeyFingerprint: auditorPin?.pinnedKeyFingerprint,
    pinnedPublicKeyPem: auditorPin?.pinnedPublicKeyPem,
  };

  let verification: ChainVerificationResult;
  if (scope.type === 'company') {
    verification = verifyCompanyProofChain(db, row.company_id, pinOptions);
  } else {
    const scopedRecordIds = new Set<string>([
      ...commitments.map((c) => c.id),
      ...evidence.map((e) => e.id),
      ...scopedEvents.map((ev) => ev.id),
      ...scopedCheckpoints.map((cp) => cp.id),
    ]);
    const fullChainCheck = verifyCompanyProofChain(db, row.company_id, pinOptions);
    const scopedChainErrors = fullChainCheck.errors.filter(
      (err) =>
        (err.recordId && scopedRecordIds.has(err.recordId)) ||
        (!err.recordId && err.layer === 'key_binding')
    );
    const bundleCheck = proofBundle ? verifyProofBundle(proofBundle, pinOptions) : null;

    const mergedMap = new Map<string, ProofVerificationError>();
    for (const err of [...(bundleCheck?.errors ?? []), ...scopedChainErrors]) {
      mergedMap.set(`${err.layer}:${err.code}:${err.recordId ?? ''}`, err);
    }
    const mergedErrors = Array.from(mergedMap.values());
    const latestScopedEvent = scopedEvents[scopedEvents.length - 1];
    const latestScopedCheckpoint = scopedCheckpoints[scopedCheckpoints.length - 1];

    verification = {
      verified: (bundleCheck ? bundleCheck.verified : true) && mergedErrors.length === 0,
      companyId: row.company_id,
      eventCount: scopedEvents.length,
      commitmentCount: commitments.length,
      evidenceCount: evidence.length,
      checkpointCount: scopedCheckpoints.length,
      latestEventHash: latestScopedEvent?.event_hash ?? PROOF_GENESIS_HASH,
      latestMerkleRoot: latestScopedCheckpoint?.merkle_root ?? sha256Hex('EMPTY_PROOF_CHECKPOINT'),
      publicKeyPem: signingKey.publicKeyPem,
      keyFingerprint: signingKey.keyFingerprint,
      errors: mergedErrors,
    };
  }

  recordAuditLog(db, {
    companyId: row.company_id,
    actorUserId: `auditor:${row.id}`,
    actorName: row.auditor_email,
    actorRole: 'auditor',
    action: 'auditor_portal_accessed',
    moduleKey: 'crm',
    entityKey: 'auditor_grants',
    targetId: row.id,
    summary: `External auditor ${row.auditor_email} accessed read-only portal (scope: ${scope.type}, records: ${commitments.length})`,
    ipAddress,
  });

  return {
    grant: {
      id: row.id,
      companyId: row.company_id,
      auditorEmail: row.auditor_email,
      scope,
      grantedByUserId: row.granted_by_user_id,
      expiresAt: row.expires_at,
      revokedAt: row.revoked_at,
      createdAt: row.created_at,
    },
    company: {
      id: company.id,
      name: company.name,
      industry: company.industry,
      currency: company.currency,
    },
    commitments,
    evidence,
    proofEvents: scopedEvents,
    checkpoints: scopedCheckpoints,
    verification,
    proofBundle,
  };
}
