import type { Express, Request, Response, RequestHandler } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  attachCommitmentEvidence,
  CommitmentError,
  createCommitment,
  disputeCommitment,
  getCommitmentDetail,
  listCommitments,
  updateCommitment,
  waiveCommitment,
} from './commitmentEngine';
import {
  checkAuditorTokenStatus,
  createAuditorGrant,
  listAuditorGrants,
  resolveAuditorPortalView,
  revokeAuditorGrant,
} from './auditorService';
import {
  assertNoPrivateKeyMaterial,
  backfillTenantByokData,
  getTenantByokStatus,
  registerTenantByokKey,
  revokeTenantByokKey,
  rotateTenantByokKey,
} from './byokService';
import {
  exportProofBundle,
  getCompanyPublicSigningKey,
  getEventWithMerkleProof,
  getOrCreateCompanySigningKey,
  verifyCompanyProofChain,
  verifyProofBundle,
  type ProofActor,
  type ProofBundle,
  type VerifyProofBundleOptions,
} from './proofEngine';
import {
  AUDITOR_PORTAL_SCRIPT_JS,
  PUBLIC_VERIFY_SCRIPT_JS,
  renderAuditorPortalPageHtml,
  renderPublicVerifyPageHtml,
} from './verifyPage';

export interface EvidenceFeatureFlags {
  evidenceCrmEnabled: boolean;
  auditorPortalEnabled: boolean;
  byokEnabled: boolean;
  aiReceiptsEnabled: boolean;
}

export function resolveEvidenceFeatureFlags(options: {
  evidenceCrmEnabled?: boolean;
  auditorPortalEnabled?: boolean;
  byokEnabled?: boolean;
  aiReceiptsEnabled?: boolean;
} = {}): EvidenceFeatureFlags {
  const isDefaultOn = (explicit: boolean | undefined, envKey: string): boolean => {
    if (explicit !== undefined) return explicit;
    const val = String(process.env[envKey] ?? '').trim().toLowerCase();
    return val !== '0' && val !== 'false';
  };

  return {
    evidenceCrmEnabled: isDefaultOn(options.evidenceCrmEnabled, 'EVIDENCE_CRM_ENABLED'),
    auditorPortalEnabled: isDefaultOn(options.auditorPortalEnabled, 'AUDITOR_PORTAL_ENABLED'),
    byokEnabled: isDefaultOn(options.byokEnabled, 'BYOK_ENABLED'),
    aiReceiptsEnabled: isDefaultOn(options.aiReceiptsEnabled, 'AI_RECEIPTS_ENABLED'),
  };
}

function getIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || '127.0.0.1';
}

function actorFromReq(req: Request): ProofActor {
  return {
    userId: req.auth!.user.id,
    name: req.auth!.user.fullName,
    role: req.auth!.user.role,
  };
}

function handleError(res: Response, err: unknown): void {
  if (err instanceof CommitmentError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  const msg = err instanceof Error ? err.message : 'Request failed.';
  const status = /not found/i.test(msg) ? 404 : 400;
  res.status(status).json({ error: msg });
}

function readCookieValue(req: Request, targetName: string): string {
  const header = req.headers.cookie ?? '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === targetName) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return '';
}

function setAuditorCookie(req: Request, res: Response, rawToken: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https' || process.env.NODE_ENV === 'production';
  res.setHeader(
    'Set-Cookie',
    `ciphersuite_auditor_token=${encodeURIComponent(rawToken)}; Path=/api/auditor; HttpOnly; SameSite=Strict${isHttps ? '; Secure' : ''}`
  );
}

function extractRequestPin(req: Request): VerifyProofBundleOptions {
  const qFp = typeof req.query.pinnedKeyFingerprint === 'string' ? req.query.pinnedKeyFingerprint : '';
  const hFpRaw = req.headers['x-pinned-key-fingerprint'];
  const hFp = typeof hFpRaw === 'string' ? hFpRaw : '';
  const qPem = typeof req.query.pinnedPublicKeyPem === 'string' ? req.query.pinnedPublicKeyPem : '';
  const hPemRaw = req.headers['x-pinned-public-key'];
  const hPem = typeof hPemRaw === 'string' ? hPemRaw : '';
  const pinnedKeyFingerprint = (qFp || hFp).trim() || undefined;
  const pinnedPublicKeyPem = (qPem || hPem).trim() || undefined;
  return { pinnedKeyFingerprint, pinnedPublicKeyPem };
}

export function registerEvidenceRoutes(
  app: Express,
  db: DatabaseSync,
  deps: {
    requireAuth: RequestHandler;
    requireManagerOrAdmin: RequestHandler;
    requireCrm: RequestHandler;
    flags: EvidenceFeatureFlags;
    consumeRateLimit?: (key: string, maxRequests: number, windowMs: number) => {
      allowed: boolean;
      retryAfterSec: number;
    };
  }
): void {
  const { requireAuth, requireManagerOrAdmin, requireCrm, flags, consumeRateLimit } = deps;

  const requireEvidenceEnabled: RequestHandler = (_req, res, next) => {
    if (!flags.evidenceCrmEnabled) {
      res.status(503).json({ error: 'Evidence CRM is disabled.' });
      return;
    }
    next();
  };

  const requireAuditorEnabled: RequestHandler = (_req, res, next) => {
    if (!flags.auditorPortalEnabled) {
      res.status(503).json({ error: 'Auditor portal is disabled.' });
      return;
    }
    next();
  };

  const requireByokEnabled: RequestHandler = (_req, res, next) => {
    if (!flags.byokEnabled) {
      res.status(503).json({ error: 'Operator-blind BYOK mode is disabled.' });
      return;
    }
    next();
  };

  const requireMatchingCompany: RequestHandler = (req, res, next) => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.params.companyId !== req.auth.company.id) {
      res.status(403).json({ error: 'Access denied: cross-tenant proof lookup is forbidden.' });
      return;
    }
    next();
  };

  app.get('/api/evidence/config', (_req, res) => {
    res.json(flags);
  });

  // Public standalone verifier routes (CSP-compliant, zero inline scripts)
  app.get('/verify', requireEvidenceEnabled, (req, res, next) => {
    if (req.app.locals.spaFrontend && req.query.standalone !== '1') {
      next();
      return;
    }
    res.type('html').send(renderPublicVerifyPageHtml());
  });

  app.get('/verify-proof.js', requireEvidenceEnabled, (_req, res) => {
    res.type('application/javascript; charset=utf-8').send(PUBLIC_VERIFY_SCRIPT_JS);
  });

  app.post('/api/proof/verify-bundle', requireEvidenceEnabled, (req, res) => {
    if (consumeRateLimit) {
      const ipBudget = consumeRateLimit(`verify:${getIp(req)}`, 30, 60_000);
      const globalBudget = consumeRateLimit('verify:global', 200, 60_000);
      if (!ipBudget.allowed || !globalBudget.allowed) {
        res.setHeader('Retry-After', String(ipBudget.retryAfterSec || 60));
        res.status(429).json({ error: 'Too many proof verification requests. Try again later.' });
        return;
      }
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const candidate = ('bundle' in body ? body.bundle : body) as ProofBundle;
    const pinnedKeyFingerprint =
      typeof body.pinnedKeyFingerprint === 'string'
        ? body.pinnedKeyFingerprint
        : typeof req.query.pinnedKeyFingerprint === 'string'
          ? req.query.pinnedKeyFingerprint
          : undefined;
    const pinnedPublicKeyPem =
      typeof body.pinnedPublicKeyPem === 'string' ? body.pinnedPublicKeyPem : undefined;
    const result = verifyProofBundle(candidate, {
      pinnedKeyFingerprint,
      pinnedPublicKeyPem,
    });
    res.json(result);
  });

  // Commitment Ledger CRUD & Lifecycle
  app.get('/api/commitments', requireEvidenceEnabled, requireAuth, requireCrm, (req, res) => {
    const companyId = req.auth!.company.id;
    const accountName = typeof req.query.accountName === 'string' ? req.query.accountName : undefined;
    const dealId = typeof req.query.dealId === 'string' ? req.query.dealId : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;

    const commitments = listCommitments(db, companyId, { accountName, dealId, status, q });
    const verification = verifyCompanyProofChain(db, companyId, extractRequestPin(req));
    const allowed = new Set(req.auth!.user.allowedModules);

    const linkOptions = {
      deals: db
        .prepare('SELECT id, title, account_name, stage FROM crm_deals WHERE company_id = ? ORDER BY title ASC')
        .all(companyId),
      contacts: db
        .prepare('SELECT id, full_name, account_name, email FROM crm_contacts WHERE company_id = ? ORDER BY full_name ASC')
        .all(companyId),
      projects: allowed.has('projects')
        ? db
            .prepare('SELECT id, code, name FROM proj_projects WHERE company_id = ? ORDER BY name ASC')
            .all(companyId)
        : [],
      tasks: allowed.has('projects')
        ? db
            .prepare('SELECT id, project_name, title, status FROM proj_tasks WHERE company_id = ? ORDER BY title ASC')
            .all(companyId)
        : [],
      invoices: allowed.has('finance')
        ? db
            .prepare('SELECT id, invoice_number, client_name, status FROM fin_invoices WHERE company_id = ? ORDER BY invoice_number DESC')
            .all(companyId)
        : [],
      tickets: allowed.has('support')
        ? db
            .prepare('SELECT id, ticket_code, subject, customer_name, status FROM sup_tickets WHERE company_id = ? ORDER BY created_at DESC')
            .all(companyId)
        : [],
    };

    res.json({
      commitments,
      verification,
      linkOptions,
    });
  });

  app.post('/api/commitments', requireEvidenceEnabled, requireAuth, requireCrm, (req, res) => {
    try {
      const body = req.body ?? {};
      const requestedStatus = body.status;
      if (
        (requestedStatus === 'waived' ||
          requestedStatus === 'broken' ||
          requestedStatus === 'kept' ||
          requestedStatus === 'disputed') &&
        req.auth!.user.role !== 'admin' &&
        req.auth!.user.role !== 'manager'
      ) {
        res.status(403).json({
          error:
            'Manager or Administrator role is required to create a commitment in waived, broken, kept, or disputed status.',
        });
        return;
      }
      const result = createCommitment(
        db,
        req.auth!.company.id,
        actorFromReq(req),
        {
          title: body.title,
          promiseStatement: body.promiseStatement ?? body.promise_statement,
          promisedByName: body.promisedByName ?? body.promised_by_name,
          promisedToName: body.promisedToName ?? body.promised_to_name,
          promisedToEmail: body.promisedToEmail ?? body.promised_to_email,
          ownerUserId: body.ownerUserId ?? body.owner_user_id,
          ownerName: body.ownerName ?? body.owner_name,
          dueDate: body.dueDate ?? body.due_date,
          status: body.status,
          accountName: body.accountName ?? body.account_name,
          contactId: body.contactId ?? body.contact_id,
          dealId: body.dealId ?? body.deal_id,
          projectId: body.projectId ?? body.project_id,
          taskId: body.taskId ?? body.task_id,
          invoiceId: body.invoiceId ?? body.invoice_id,
          ticketId: body.ticketId ?? body.ticket_id,
          aiExecutionId: body.aiExecutionId ?? body.ai_execution_id,
          encryptedPayload: body.encryptedPayload ?? body.encrypted_payload,
        },
        { ipAddress: getIp(req) }
      );
      const detail = getCommitmentDetail(db, req.auth!.company.id, result.commitment.id);
      res.status(201).json(detail);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.get('/api/commitments/:id', requireEvidenceEnabled, requireAuth, requireCrm, (req, res) => {
    const detail = getCommitmentDetail(db, req.auth!.company.id, req.params.id);
    if (!detail) {
      res.status(404).json({ error: 'Commitment not found in your company.' });
      return;
    }
    res.json(detail);
  });

  const handleUpdateCommitment = (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const nextStatus = body.status;
      if (
        (nextStatus === 'waived' || nextStatus === 'broken') &&
        req.auth!.user.role !== 'admin' &&
        req.auth!.user.role !== 'manager'
      ) {
        res.status(403).json({
          error: 'Manager or Administrator role is required to mark a commitment broken or waived.',
        });
        return;
      }

      const result = updateCommitment(
        db,
        req.auth!.company.id,
        actorFromReq(req),
        req.params.id,
        {
          title: body.title,
          promiseStatement: body.promiseStatement ?? body.promise_statement,
          promisedToName: body.promisedToName ?? body.promised_to_name,
          promisedToEmail: body.promisedToEmail ?? body.promised_to_email,
          ownerUserId: body.ownerUserId ?? body.owner_user_id,
          ownerName: body.ownerName ?? body.owner_name,
          dueDate: body.dueDate ?? body.due_date,
          status: nextStatus,
          accountName: body.accountName ?? body.account_name,
          contactId: body.contactId !== undefined ? body.contactId : body.contact_id,
          dealId: body.dealId !== undefined ? body.dealId : body.deal_id,
          projectId: body.projectId !== undefined ? body.projectId : body.project_id,
          taskId: body.taskId !== undefined ? body.taskId : body.task_id,
          invoiceId: body.invoiceId !== undefined ? body.invoiceId : body.invoice_id,
          ticketId: body.ticketId !== undefined ? body.ticketId : body.ticket_id,
          aiExecutionId:
            body.aiExecutionId !== undefined ? body.aiExecutionId : body.ai_execution_id,
          encryptedPayload: body.encryptedPayload ?? body.encrypted_payload,
          note: body.note,
        },
        { ipAddress: getIp(req) }
      );
      const detail = getCommitmentDetail(db, req.auth!.company.id, result.commitment.id);
      res.json(detail);
    } catch (err) {
      handleError(res, err);
    }
  };

  app.put('/api/commitments/:id', requireEvidenceEnabled, requireAuth, requireCrm, handleUpdateCommitment);
  app.patch(
    '/api/commitments/:id/status',
    requireEvidenceEnabled,
    requireAuth,
    requireCrm,
    handleUpdateCommitment
  );

  app.post(
    '/api/commitments/:id/evidence',
    requireEvidenceEnabled,
    requireAuth,
    requireCrm,
    (req, res) => {
      try {
        const body = req.body ?? {};
        attachCommitmentEvidence(
          db,
          req.auth!.company.id,
          actorFromReq(req),
          req.params.id,
          {
            evidenceType: body.evidenceType ?? body.evidence_type,
            title: body.title,
            summary: body.summary,
            sourceTable: body.sourceTable ?? body.source_table,
            sourceRecordId: body.sourceRecordId ?? body.source_record_id,
            contentHash: body.contentHash ?? body.content_hash,
            artifactContent: body.artifactContent ?? body.artifact_content,
          },
          { ipAddress: getIp(req) }
        );
        const detail = getCommitmentDetail(db, req.auth!.company.id, req.params.id);
        res.status(201).json(detail);
      } catch (err) {
        handleError(res, err);
      }
    }
  );

  app.post(
    '/api/commitments/:id/waive',
    requireEvidenceEnabled,
    requireAuth,
    requireCrm,
    requireManagerOrAdmin,
    (req, res) => {
      try {
        const reason = String(req.body?.reason ?? '');
        waiveCommitment(db, req.auth!.company.id, actorFromReq(req), req.params.id, reason, {
          ipAddress: getIp(req),
        });
        const detail = getCommitmentDetail(db, req.auth!.company.id, req.params.id);
        res.json(detail);
      } catch (err) {
        handleError(res, err);
      }
    }
  );

  app.post(
    '/api/commitments/:id/dispute',
    requireEvidenceEnabled,
    requireAuth,
    requireCrm,
    (req, res) => {
      try {
        const reason = String(req.body?.reason ?? '');
        disputeCommitment(db, req.auth!.company.id, actorFromReq(req), req.params.id, reason, {
          ipAddress: getIp(req),
        });
        const detail = getCommitmentDetail(db, req.auth!.company.id, req.params.id);
        res.json(detail);
      } catch (err) {
        handleError(res, err);
      }
    }
  );

  app.get(
    '/api/commitments/:id/bundle',
    requireEvidenceEnabled,
    requireAuth,
    requireCrm,
    (req, res) => {
      try {
        const bundle = exportProofBundle(db, req.auth!.company.id, req.params.id);
        res.json(bundle);
      } catch (err) {
        handleError(res, err);
      }
    }
  );

  // Proof & Verification Endpoints (Tenant-scoped)
  app.get(
    '/api/proof/:companyId/checkpoints',
    requireEvidenceEnabled,
    requireAuth,
    requireMatchingCompany,
    (req, res) => {
      const companyId = req.auth!.company.id;
      const checkpoints = db
        .prepare(
          'SELECT * FROM proof_checkpoints WHERE company_id = ? ORDER BY start_sequence DESC'
        )
        .all(companyId);
      const signingKey = getCompanyPublicSigningKey(db, companyId);
      res.json({
        companyId,
        signingKey: signingKey
          ? {
              keyId: signingKey.id,
              algorithm: 'Ed25519',
              publicKeyPem: signingKey.publicKeyPem,
              keyFingerprint: signingKey.keyFingerprint,
            }
          : null,
        checkpoints,
      });
    }
  );

  app.get(
    '/api/proof/:companyId/events/:eventId',
    requireEvidenceEnabled,
    requireAuth,
    requireMatchingCompany,
    (req, res) => {
      const companyId = req.auth!.company.id;
      const found = getEventWithMerkleProof(db, companyId, req.params.eventId);
      if (!found) {
        res.status(404).json({ error: 'Proof event not found in your company.' });
        return;
      }
      res.json(found);
    }
  );

  app.get(
    '/api/proof/:companyId/public-key',
    requireEvidenceEnabled,
    requireAuth,
    requireMatchingCompany,
    (req, res) => {
      const companyId = req.auth!.company.id;
      const signingKey = getOrCreateCompanySigningKey(db, companyId);
      res.json({
        companyId,
        keyId: signingKey.id,
        algorithm: 'Ed25519',
        publicKeyPem: signingKey.publicKeyPem,
        keyFingerprint: signingKey.keyFingerprint,
      });
    }
  );

  app.get(
    '/api/proof/:companyId/verify',
    requireEvidenceEnabled,
    requireAuth,
    requireMatchingCompany,
    (req, res) => {
      const companyId = req.auth!.company.id;
      const result = verifyCompanyProofChain(db, companyId, extractRequestPin(req));
      res.json(result);
    }
  );

  app.get(
    '/api/proof/:companyId/bundle',
    requireEvidenceEnabled,
    requireAuth,
    requireMatchingCompany,
    (req, res) => {
      try {
        const bundle = exportProofBundle(db, req.auth!.company.id);
        res.json(bundle);
      } catch (err) {
        handleError(res, err);
      }
    }
  );

  // ============================================================================
  // Phase 2: Scoped Read-Only Auditor Portal Endpoints
  // ============================================================================
  app.get(
    '/api/auditor/grants',
    requireEvidenceEnabled,
    requireAuditorEnabled,
    requireAuth,
    requireCrm,
    requireManagerOrAdmin,
    (req, res) => {
      const grants = listAuditorGrants(db, req.auth!.company.id);
      res.json({ grants });
    }
  );

  app.post(
    '/api/auditor/grants',
    requireEvidenceEnabled,
    requireAuditorEnabled,
    requireAuth,
    requireCrm,
    requireManagerOrAdmin,
    (req, res) => {
      try {
        const body = req.body ?? {};
        const created = createAuditorGrant(
          db,
          req.auth!.company.id,
          actorFromReq(req),
          {
            auditorEmail: body.auditorEmail ?? body.auditor_email,
            scope: body.scope,
            expiresInHours: body.expiresInHours ?? body.expires_in_hours,
          },
          { ipAddress: getIp(req) }
        );
        res.status(201).json(created);
      } catch (err) {
        handleError(res, err);
      }
    }
  );

  app.post(
    '/api/auditor/grants/:id/revoke',
    requireEvidenceEnabled,
    requireAuditorEnabled,
    requireAuth,
    requireCrm,
    requireManagerOrAdmin,
    (req, res) => {
      try {
        const grant = revokeAuditorGrant(
          db,
          req.auth!.company.id,
          actorFromReq(req),
          String(req.params.id),
          { ipAddress: getIp(req) }
        );
        res.json({ ok: true, grant });
      } catch (err) {
        handleError(res, err);
      }
    }
  );

  app.post(
    '/api/auditor/session',
    requireEvidenceEnabled,
    requireAuditorEnabled,
    (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const authHeader = req.headers.authorization ?? '';
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const rawToken = String((req.body as { token?: unknown })?.token ?? bearer).trim();
      const status = checkAuditorTokenStatus(db, rawToken);
      if (!status.active) {
        res.status(403).json({ error: status.reason || 'Invalid, expired, or revoked auditor token.' });
        return;
      }
      setAuditorCookie(req, res, rawToken);
      res.json({ ok: true, companyId: status.companyId });
    }
  );

  app.get(
    '/api/auditor/portal',
    requireEvidenceEnabled,
    requireAuditorEnabled,
    (req, res) => {
      try {
        res.setHeader('Cache-Control', 'no-store');
        const authHeader = req.headers.authorization ?? '';
        const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
        const cookieToken = readCookieValue(req, 'ciphersuite_auditor_token');
        const token = bearer || cookieToken;
        const portal = resolveAuditorPortalView(db, token, getIp(req), extractRequestPin(req));
        res.json(portal);
      } catch (err) {
        handleError(res, err);
      }
    }
  );

  app.get(
    '/auditor-portal.js',
    requireEvidenceEnabled,
    requireAuditorEnabled,
    (_req, res) => {
      res.type('application/javascript; charset=utf-8').send(AUDITOR_PORTAL_SCRIPT_JS);
    }
  );

  app.get(
    '/auditor',
    requireEvidenceEnabled,
    requireAuditorEnabled,
    (req, res, next) => {
      res.setHeader('Cache-Control', 'no-store');
      if (req.app.locals.spaFrontend && req.query.standalone !== '1') {
        next();
        return;
      }
      res.type('html').send(renderAuditorPortalPageHtml());
    }
  );

  // ============================================================================
  // Phase 4: Operator-Blind / BYOK Encryption Endpoints
  // ============================================================================
  app.get(
    '/api/byok/status',
    requireEvidenceEnabled,
    requireByokEnabled,
    requireAuth,
    requireCrm,
    (req, res) => {
      const status = getTenantByokStatus(db, req.auth!.company.id);
      res.json(status);
    }
  );

  app.post(
    '/api/byok/keys',
    requireEvidenceEnabled,
    requireByokEnabled,
    requireAuth,
    requireManagerOrAdmin,
    (req, res) => {
      try {
        const body = req.body ?? {};
        assertNoPrivateKeyMaterial(body);
        const key = registerTenantByokKey(
          db,
          req.auth!.company.id,
          actorFromReq(req),
          {
            algorithm: body.algorithm,
            publicKeyPem: body.publicKeyPem ?? body.public_key_pem,
            wrappedDek: body.wrappedDek ?? body.wrapped_dek,
          },
          { ipAddress: getIp(req) }
        );
        const status = getTenantByokStatus(db, req.auth!.company.id);
        res.status(201).json({ key, status });
      } catch (err) {
        handleError(res, err);
      }
    }
  );

  app.post(
    '/api/byok/rotate',
    requireEvidenceEnabled,
    requireByokEnabled,
    requireAuth,
    requireManagerOrAdmin,
    (req, res) => {
      try {
        const body = req.body ?? {};
        assertNoPrivateKeyMaterial(body);
        const key = rotateTenantByokKey(
          db,
          req.auth!.company.id,
          actorFromReq(req),
          {
            algorithm: body.algorithm,
            publicKeyPem: body.publicKeyPem ?? body.public_key_pem,
            wrappedDek: body.wrappedDek ?? body.wrapped_dek,
          },
          { ipAddress: getIp(req) }
        );
        const status = getTenantByokStatus(db, req.auth!.company.id);
        res.json({ key, status });
      } catch (err) {
        handleError(res, err);
      }
    }
  );

  app.post(
    '/api/byok/keys/:id/revoke',
    requireEvidenceEnabled,
    requireByokEnabled,
    requireAuth,
    requireManagerOrAdmin,
    (req, res) => {
      try {
        const key = revokeTenantByokKey(
          db,
          req.auth!.company.id,
          actorFromReq(req),
          String(req.params.id),
          { ipAddress: getIp(req) }
        );
        const status = getTenantByokStatus(db, req.auth!.company.id);
        res.json({ key, status });
      } catch (err) {
        handleError(res, err);
      }
    }
  );

  app.post(
    '/api/byok/backfill',
    requireEvidenceEnabled,
    requireByokEnabled,
    requireAuth,
    requireManagerOrAdmin,
    (req, res) => {
      try {
        const body = req.body ?? {};
        assertNoPrivateKeyMaterial(body);
        const result = backfillTenantByokData(
          db,
          req.auth!.company.id,
          actorFromReq(req),
          {
            commitments: body.commitments,
            evidence: body.evidence,
          },
          { ipAddress: getIp(req) }
        );
        const status = getTenantByokStatus(db, req.auth!.company.id);
        res.json({ ...result, status });
      } catch (err) {
        handleError(res, err);
      }
    }
  );
}
