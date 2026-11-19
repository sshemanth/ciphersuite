import { registerTeamChat } from './teamChat';
import { livePlatformUser, verifyPlatformGateway, ensurePlatformSchema, gateLegacyModules, platformSession, platformConfiguration, configurePlatform, platformRecords, verifyPlatformBearer, runPlatformActivity } from './platform/bridge';
import { ContractError, parseDepartment } from '../packages/contracts/src/index.js';
import { ensureWorkbenchSchema, runWorkbenchTurn } from './execution/assistantWorkbench';
import crypto from 'node:crypto';
import { trustedSsoSubject } from './sso';
import { DatabaseSync } from 'node:sqlite';
import compression from 'compression';
import express, { NextFunction, Request, Response, RequestHandler } from 'express';
import { ALL_MODULE_KEYS, getModuleDefinition } from '../src/config/moduleRegistry';
import { Company, CustomFieldDef, IndustryVertical, ModuleKey, UserProfile, UserRole } from '../src/types/bizsuite';
import {
  calculateGST,
  type GSTCompanyProfile,
  type GSTInvoiceDetails,
  type GSTInvoiceItem,
  type GSTPartyDetails,
  validateGSTInvoice,
  validateGSTProfile,
} from '../src/utils/gstInvoice';
import {
  DEFAULT_CUSTOM_FIELDS_SCHEMA,
  DEFAULT_TEMPLATES,
  DEFAULT_TERMINOLOGY_MAP,
  seedVerticalWorkspace,
} from './verticalService';
import { getEntityTableName } from './entityTableMap';
import { answerExecutiveQuestion } from './assistant';
import { processZeroHallucinationQuery } from './cipherAi';
import { buildCompanyObsidianVault } from './vaultExporter';
import { createId, hashPassword, verifyPassword } from './db';
import {
  candidateHireAuthorizationError,
  computeInvoiceAmounts,
  executeStockMovement,
  generateAccountingExport,
  getCompanyAnalytics,
  getCompanyAuditLogs,
  getGstBasSummary,
  hireCandidateToHr,
  recordAuditLog,
  searchCompanyRecords,
  triggerAutomation,
} from './domainServices';
import {
  buildCsvDocument,
  buildContentSecurityPolicy,
  hashSessionToken,
  isLoopbackHost,
  isLoopbackOrigin,
  isSafeSameOrigin,
  SlidingWindowRateLimiter,
  validatePasswordStrength,
} from './security';
import { ProofReceipt, ExecutionPlan, StepProof } from '../src/types/execution';
import { renderMessagePage, renderResetPasswordPage, renderSecurityPage, renderVerifyEmailPage } from './authPages';
import {
  renderCompanyPage,
  renderDpaPage,
  renderPrivacyPage,
  renderRetentionPage,
  renderSecurityDisclosurePage,
  renderStatusPage,
  renderSubprocessorsPage,
  renderTermsPage,
} from './legalPages';
import {
  isEmailConfigured,
  passwordResetEmail,
  publicOrigin,
  sendTransactionalEmail,
  verificationEmail,
} from './emailService';
import { calculatePlanHash, canonicalJson, sha256Hex } from './execution/canonical';
import { PolicyGateError } from './execution/policyGate';
import { verifyProofReceipt, createAndSealReceipt, linkReceiptToAuditLog } from './execution/proofGenerator';
import { IdempotencyError } from './execution/engine';
import { processDialogue } from './execution/dialogueManager';
import { ensureDialogueSchema } from './execution/dialogueSchema';
import { executeReadyDialogue } from './execution/rufloExecutor';
import { processStatelessChat, getFilteredToolRegistry, ChatMessage } from '../ai/orchestrator';
import { runDeterministicPipeline, generateLangGraphPythonScript, generateN8nWorkflowJson } from '../ai/deterministicPipeline';
import { getBusinessBrief, formatBusinessBrief } from '../ai/businessBrief';
import { seedCompanyDemoData } from './seed';
import { ensureTrajectorySchema, rankRememberedHints } from './execution/trajectoryMemory';
import { integrationStatus, scanWithSkillSpector } from './execution/runtimeIntegrations';
import type { DialogueRequest } from '../src/types/dialogue';
import { readBusinessConfiguration, writeBusinessConfiguration } from './execution/businessConfiguration';
import { extractGroundedSlots } from './execution/modelRouter';
import { generatePortalToken, onDealClosedWon } from './invoicing/invoicingEngine';
import { registerInvoicingRoutes } from './invoicing/invoicingRoutes';
import { registerDekaeMilRoutes } from './dekaeMil/dekaeRoutes';
import { registerEvidenceRoutes, resolveEvidenceFeatureFlags } from './evidence/evidenceRoutes';
import {
  createSignedPolicySnapshot,
  recordAiPlanExecutionProofs,
  verifyPolicySnapshot,
} from './evidence/aiAccountability';
import {
  appendProofEvent,
  getCompanyPublicSigningKey,
  getOrCreateCompanySigningKey,
} from './evidence/proofEngine';
import {
  buildOtpAuthUri,
  decryptTotpSecret,
  encryptTotpSecret,
  generateTotpSecret,
  verifyAndConsumeTotpStep,
} from './auth/totp';
import { routeConversation } from './execution/conversationRouter';
import { parseDocumentWithMinerU, ParseDocumentPayload } from './mineruService';
import {
  VERTICAL_MCP_TOOLS,
  ensureDefaultAgentes,
  invokeAgentesMcpTool,
  decideAgentesApproval,
} from './agentesMcpService';
import {
  FILEE_FORMAT_CATALOG,
  findFileeConversionRoute,
  convertWithFileeEngine,
  parseAndAutoMapMessyData,
  executeBulkEntityImport,
  SAMPLE_MESSY_DOCUMENTS,
  TARGET_SCHEMAS,
  CleaningReport,
} from './fileeImportService';
import {
  getTenantSpamRules,
  isDisposableEmailDomain,
  normalizeCanonicalEmail,
  syncDisposableEmailDomains,
  updateTenantSpamRules,
  validateEmailGuard,
  validateHoneypot,
} from './emailSpamGuard';
import {
  HttpError,
  IntegrationProvider,
  OAuthProviderName,
  beginOAuthFlow,
  completeOAuthFlow,
  createPasskeyLoginOptions,
  createPasskeyRegistrationOptions,
  deleteUserPasskey,
  disconnectIntegrationConnection,
  getContactTimeline,
  getValidIntegrationAccessToken,
  handleGmailWebhook,
  handleOutlookWebhook,
  listIntegrationConnections,
  listUserPasskeysAndProviders,
  sendContactCommunication,
  timingSafeEqualStr,
  upsertIntegrationConnection,
  verifyPasskeyLogin,
  verifyPasskeyRegistration,
} from './authAndChannels';

export interface AuthenticatedContext {
  user: UserProfile;
  company: Company;
  tokenHash: string;
}

export interface CreateAppOptions {
  authRateLimit?: number;
  aiRateLimit?: number;
  paymentsEnabled?: boolean;
  evidenceCrmEnabled?: boolean;
  auditorPortalEnabled?: boolean;
  byokEnabled?: boolean;
  aiReceiptsEnabled?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseGstProfile(value: unknown): GSTCompanyProfile | null {
  if (!isRecord(value)) return null;
  const keys: Array<keyof GSTCompanyProfile> = [
    'legalName',
    'gstin',
    'address',
    'city',
    'pinCode',
    'stateCode',
    'logoDataUrl',
    'bankName',
    'accountNumber',
    'ifsc',
    'branch',
    'terms',
    'signatoryNote',
  ];
  if (!keys.every((key) => typeof value[key] === 'string')) return null;
  return {
    legalName: value.legalName as string,
    gstin: value.gstin as string,
    address: value.address as string,
    city: value.city as string,
    pinCode: value.pinCode as string,
    stateCode: value.stateCode as string,
    logoDataUrl: value.logoDataUrl as string,
    bankName: value.bankName as string,
    accountNumber: value.accountNumber as string,
    ifsc: value.ifsc as string,
    branch: value.branch as string,
    terms: value.terms as string,
    signatoryNote: value.signatoryNote as string,
  };
}

function parseGstParty(value: unknown): GSTPartyDetails | null {
  if (!isRecord(value)) return null;
  if (!['legalName', 'address', 'city', 'pinCode', 'stateCode', 'gstin'].every((key) => typeof value[key] === 'string')) {
    return null;
  }
  return {
    legalName: value.legalName as string,
    address: value.address as string,
    city: value.city as string,
    pinCode: value.pinCode as string,
    stateCode: value.stateCode as string,
    gstin: value.gstin as string,
  };
}

function parseGstItem(value: unknown): GSTInvoiceItem | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.description !== 'string' ||
    typeof value.hsnSac !== 'string' ||
    typeof value.uom !== 'string' ||
    typeof value.quantity !== 'number' ||
    typeof value.unitRate !== 'number' ||
    typeof value.discount !== 'number' ||
    typeof value.gstRate !== 'number' ||
    typeof value.isService !== 'boolean'
  ) {
    return null;
  }
  return {
    description: value.description,
    hsnSac: value.hsnSac,
    uom: value.uom,
    quantity: value.quantity,
    unitRate: value.unitRate,
    discount: value.discount,
    gstRate: value.gstRate,
    isService: value.isService,
  };
}

function parseGstDetails(value: unknown): GSTInvoiceDetails | null {
  if (!isRecord(value) || !Array.isArray(value.items)) return null;
  const billTo = parseGstParty(value.billTo);
  const shipTo = parseGstParty(value.shipTo);
  const irp = value.irp;
  if (
    typeof value.documentType !== 'string' ||
    typeof value.invoiceDate !== 'string' ||
    typeof value.placeOfSupplyCode !== 'string' ||
    typeof value.reverseCharge !== 'boolean' ||
    !billTo ||
    !shipTo ||
    !isRecord(irp) ||
    !['irn', 'ackNo', 'ackDt', 'signedQRCode'].every((key) => typeof irp[key] === 'string')
  ) {
    return null;
  }
  const items = value.items.map(parseGstItem);
  if (items.some((item) => item === null)) return null;
  return {
    documentType: value.documentType as GSTInvoiceDetails['documentType'],
    invoiceDate: value.invoiceDate,
    placeOfSupplyCode: value.placeOfSupplyCode,
    reverseCharge: value.reverseCharge,
    billTo,
    shipTo,
    items: items.filter((item): item is GSTInvoiceItem => item !== null),
    irp: {
      irn: irp.irn as string,
      ackNo: irp.ackNo as string,
      ackDt: irp.ackDt as string,
      signedQRCode: irp.signedQRCode as string,
    },
  };
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedContext;
      rawBody?: Buffer;
    }
  }
}

const COOKIE_NAME = 'bizsuite_sid';

// Express 4 does not forward rejected handler promises to error middleware.
export const asyncRoute = (handler: RequestHandler): RequestHandler => (req, res, next) => {
  Promise.resolve().then(() => handler(req, res, next)).catch(next);
};

export const isInternalRole = (role: UserRole): boolean => {
  return role === 'admin' || role === 'manager' || role === 'staff';
};

function parseJsonSafe<T>(val: unknown, fallback: T): T {
  if (typeof val !== 'string' || !val) return fallback;
  try {
    return JSON.parse(val) as T;
  } catch {
    return fallback;
  }
}


function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    try {
      out[key] = decodeURIComponent(part.slice(idx + 1).trim());
    } catch {
      // A stray '%' from another app's cookie must not lock the user out.
    }
  }
  return out;
}

// req.ip only reads X-Forwarded-For when 'trust proxy' is on (see createApp),
// so a client cannot fake its address to dodge the rate limits.
function getClientIp(req: Request): string {
  return req.ip ?? 'unknown';
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const secureFlag = req.secure || process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800${secureFlag}`
  );
}

const OAUTH_STATE_COOKIE = 'bizsuite_oauth_state';

function setOAuthStateCookie(req: Request, res: Response, state: string): void {
  const secureFlag = req.secure || process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.append(
    'Set-Cookie',
    `${OAUTH_STATE_COOKIE}=${encodeURIComponent(state)}; HttpOnly; Path=/api/auth/oauth; SameSite=Lax; Max-Age=600${secureFlag}`
  );
}

function clearOAuthStateCookie(req: Request, res: Response): void {
  const secureFlag = req.secure || process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.append(
    'Set-Cookie',
    `${OAUTH_STATE_COOKIE}=; HttpOnly; Path=/api/auth/oauth; SameSite=Lax; Max-Age=0${secureFlag}`
  );
}



function clearSessionCookie(req: Request, res: Response): void {
  const secureFlag = req.secure || process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secureFlag}`
  );
}

function slugifyCompany(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  return `${base || 'company'}-${crypto.randomBytes(2).toString('hex')}`;
}

export function createApp(db: DatabaseSync, options: CreateAppOptions = {}): express.Express {
  ensureDialogueSchema(db);
  ensureWorkbenchSchema(db);
  ensurePlatformSchema(db);
  ensureTrajectorySchema(db);
  const app = express();
  const rateLimiter = new SlidingWindowRateLimiter();
  const authRateLimit = options.authRateLimit ?? 30;
  const aiRateLimit = options.aiRateLimit ?? 25;
  const paymentsEnabled = options.paymentsEnabled ?? process.env.PAYMENTS_ENABLED === '1';
  const evidenceFlags = resolveEvidenceFeatureFlags(options);

  app.disable('x-powered-by');
  app.use(compression());

  // Structured security/availability signals for Cloud Logging alerts (no PII, no query strings).
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.on('finish', () => {
      const status = res.statusCode;
      const isServerError = status >= 500;
      const isAuthFailure = status === 401 && req.path.startsWith('/api/auth/');
      if (!isServerError && !isAuthFailure) return;
      const safePath = req.path
        .replace(/\/api\/auditor\/portal\/[^/]+/g, '/api/auditor/portal/[REDACTED]')
        .replace(/\/auditor\/[^/]+/g, '/auditor/[REDACTED]');
      console.log(
        JSON.stringify({
          severity: 'ERROR',
          event: isServerError ? 'http_5xx' : 'auth_failure',
          status,
          method: req.method,
          path: safePath,
        })
      );
    });
    next();
  });
  // Only behind a reverse proxy (nginx, a load balancer) should its X-Forwarded-For be believed.
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
  app.use(express.urlencoded({ extended: false, limit: '16kb' }));
  app.use(
    express.json({
      limit: '1mb',
      verify: (req: Request, _res, buf) => {
        if (req.originalUrl?.startsWith('/api/webhooks/')) {
          req.rawBody = Buffer.from(buf);
        }
      },
    })
  );

  // Baseline security headers for every response
  app.use((req, res, next) => {
    // Begin with a short host-only policy; do not assume subdomains are HTTPS-ready.
    if (req.secure) res.setHeader('Strict-Transport-Security', 'max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    const production = process.env.NODE_ENV === 'production';
    const strictCsp = production && process.env.CSP_STRICT === '1';
    res.setHeader('Content-Security-Policy', buildContentSecurityPolicy(strictCsp, production));
    // Browser compatibility must be demonstrated before strict enforcement is activated.
    if (production && !strictCsp) {
      res.setHeader('Content-Security-Policy-Report-Only', buildContentSecurityPolicy(true));
    }
    next();
  });

  // Origin CSRF defense on mutating API calls
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      // Server-to-server channel webhooks use cryptographic HMAC / subscription secrets rather than browser Origin headers
      if (
        req.path === '/webhooks/gmail' ||
        req.path === '/webhooks/outlook'
      ) {
        next();
        return;
      }
      const origin = req.headers.origin;
      const isLoopback = origin ? isLoopbackOrigin(origin) && isLoopbackHost(req.headers.host) : false;
      // Never derive the expected origin from a caller-controlled forwarded host.
      const host = process.env.PUBLIC_ORIGIN && !isLoopback
        ? new URL(process.env.PUBLIC_ORIGIN).host
        : req.headers.host;
      if (process.env.PUBLIC_ORIGIN && origin && origin !== process.env.PUBLIC_ORIGIN && !isLoopback) {
        res.status(403).json({ error: 'Cross-origin mutation rejected.' });
        return;
      }
      if (!isLoopback && !isSafeSameOrigin(origin, host)) {
        res.status(403).json({ error: 'Cross-origin mutation rejected by CSRF policy.' });
        return;
      }
    }
    next();
  });

  app.use('/api', (req, res, next) => {
    const publicWrite = ['/contact', '/payments/hyperswitch/create-intent',
      '/payments/hyperswitch/confirm', '/payments/hyperswitch/webhook'].includes(req.path);
    if (req.method === 'POST' && publicWrite) {
      const ipBudget = rateLimiter.consume(`public:${getClientIp(req)}`, 20, 60_000);
      const globalBudget = rateLimiter.consume('public:global', 200, 60_000);
      if (!ipBudget.allowed || !globalBudget.allowed) {
        res.setHeader('Retry-After', '60');
        res.status(429).json({ error: 'Too many requests. Try again later.' });
        return;
      }
    }
    if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
      if (req.path === '/webhooks/outlook' && req.query.validationToken) {
        next();
        return;
      }
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        res.status(400).json({ error: 'A JSON object is required.' });
        return;
      }
      const fields: Record<string, number> = req.path.startsWith('/auth/')
        ? { email: 254, password: 128, companyName: 200, industry: 200, fullName: 200, industryVertical: 50, currency: 10 }
        : req.path.startsWith('/payments/') || req.path === '/contact'
          ? { name: 200, email: 254, companyName: 200, phone: 50, inquiryType: 200,
              message: 5000, inquiryId: 200, paymentId: 200, paymentMethod: 50, currency: 3 }
          : req.path === '/assistant/ask' ? { question: 4000 } : {};
      for (const [field, max] of Object.entries(fields)) {
        const value = req.body[field];
        if (value !== undefined && (typeof value !== 'string' || value.length > max)) {
          res.status(400).json({ error: `Invalid ${field}.` });
          return;
        }
      }
    }
    next();
  });

  app.get('/.well-known/security.txt', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('text/plain').send([
      'Contact: mailto:contact@ciphersuite.software',
      'Expires: 2027-02-15T00:00:00Z',
      'Preferred-Languages: en',
      'Canonical: https://dealx.ciphersuite.software/.well-known/security.txt',
      'Policy: https://dealx.ciphersuite.software/security-disclosure',
      '',
    ].join('\n'));
  });

  app.get('/robots.txt', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.type('text/plain').send('User-agent: *\nAllow: /\n');
  });

  app.get('/sitemap.xml', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://dealx.ciphersuite.software/</loc></url><url><loc>https://dealx.ciphersuite.software/security</loc></url><url><loc>https://dealx.ciphersuite.software/verify</loc></url><url><loc>https://dealx.ciphersuite.software/status</loc></url><url><loc>https://dealx.ciphersuite.software/security-disclosure</loc></url><url><loc>https://dealx.ciphersuite.software/company</loc></url></urlset>');
  });

  app.get('/security', (req, res, next) => {
    if (req.app.locals.spaFrontend) return next();
    res.type('html').send(renderSecurityPage());
  });
  app.get('/status', (_req, res) => {
    const timestamp = new Date().toISOString();
    try {
      db.prepare('SELECT 1 as ok').get();
      res.type('html').send(renderStatusPage({ ok: true, db: 'Connected', timestamp }));
    } catch (err) {
      res.status(503).type('html').send(
        renderStatusPage({
          ok: false,
          db: 'Unavailable',
          timestamp,
          error: (err as Error).message,
        })
      );
    }
  });
  app.get('/security-disclosure', (_req, res) => res.type('html').send(renderSecurityDisclosurePage()));
  app.get('/company', (_req, res) => res.type('html').send(renderCompanyPage()));
  app.get('/terms', (_req, res) => res.type('html').send(renderTermsPage()));
  app.get('/privacy', (_req, res) => res.type('html').send(renderPrivacyPage()));
  app.get('/dpa', (_req, res) => res.type('html').send(renderDpaPage()));
  app.get('/subprocessors', (_req, res) => res.type('html').send(renderSubprocessorsPage()));
  app.get('/data-retention', (_req, res) => res.type('html').send(renderRetentionPage()));

  // Health Check (/healthz)
  app.get('/healthz', (_req, res) => {
    try {
      db.prepare('SELECT 1 as ok').get();
      res.json({ ok: true, db: 'connected', timestamp: new Date().toISOString() });
    } catch (err) {
      res.status(500).json({ ok: false, error: (err as Error).message });
    }
  });

  // Customer collection is off by default, even when provider credentials exist.
  app.use('/api/payments', (req, res, next) => {
    if (!paymentsEnabled && req.method !== 'GET' && req.method !== 'HEAD') {
      res.status(503).json({ error: 'Payments are not available while CipherSuite is under development. Please submit an enquiry.' });
      return;
    }
    next();
  });

  // Hyperswitch Payment & Contact Inquiries API
  app.get('/api/payments/hyperswitch/config', (_req, res) => {
    const hasApiKey = Boolean(process.env.HYPERSWITCH_API_KEY);
    const publishableKey = process.env.HYPERSWITCH_PUBLISHABLE_KEY || null;
    const environment = process.env.HYPERSWITCH_ENV || 'sandbox';
    res.json({
      enabled: paymentsEnabled,
      isConfigured: paymentsEnabled && hasApiKey,
      publishableKey: paymentsEnabled ? publishableKey : null,
      environment,
      supportedCurrencies: ['USD', 'AUD', 'EUR', 'GBP'],
    });
  });

  app.post('/api/contact', (req, res) => {
    const hp = validateHoneypot(req.body);
    if (!hp.ok) {
      res.status(400).json({ error: hp.error });
      return;
    }
    const { name, email, companyName, phone, inquiryType, message } = req.body || {};
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Please enter your full name (minimum 2 characters).' });
      return;
    }
    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Please enter a valid business email address.' });
      return;
    }
    const dispCheck = isDisposableEmailDomain(email.trim());
    if (dispCheck.blocked) {
      res.status(400).json({ error: dispCheck.reason });
      return;
    }
    if (phone && typeof phone === 'string' && phone.trim()) {
      const digits = phone.replace(/\D/g, '');
      if (digits.length < 7 || digits.length > 16 || /^(.)\1+$/.test(digits)) {
        res.status(400).json({ error: 'Please enter a valid phone number with country/area code (at least 7 digits).' });
        return;
      }
    }

    const inquiryId = `inq_${crypto.randomBytes(8).toString('hex')}`;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO contact_inquiries (id, name, email, company_name, phone, inquiry_type, message, amount_cents, currency, payment_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'USD', 'free_inquiry', ?)`
    ).run(
      inquiryId,
      name.trim(),
      email.trim(),
      (companyName || '').trim(),
      (phone || '').trim(),
      inquiryType || 'General Sales Inquiry',
      (message || '').trim(),
      nowIso
    );

    // Notify company administrator
    try {
      const admin = db.prepare(`SELECT id, company_id FROM users WHERE id = ? AND role = 'admin' AND id NOT LIKE 'usr-demo-%' AND company_id NOT IN ('comp-meridian', 'comp-nordic')`).get(process.env.PLATFORM_SALES_USER_ID || '') as
        | { id: string; company_id: string }
        | undefined;
      if (admin) {
        db.prepare(
          `INSERT INTO notifications (id, company_id, user_id, title, message, module_key, is_read, created_at)
           VALUES (?, ?, ?, ?, ?, 'crm', 0, ?)`
        ).run(
          `notif_${crypto.randomBytes(8).toString('hex')}`,
          admin.company_id,
          admin.id,
          `New Enterprise Inquiry: ${name.trim()}`,
          `${companyName ? companyName + ' · ' : ''}${inquiryType || 'Inquiry'}: ${(message || '').slice(0, 80)}`,
          nowIso
        );
      }
    } catch {
      // Non-fatal notification error
    }

    res.status(201).json({
      ok: true,
      inquiryId,
      message: 'Thank you! Your enterprise consultation request has been received.',
    });
  });

  app.post('/api/payments/hyperswitch/create-intent', asyncRoute(async (req, res) => {
    const {
      name,
      email,
      companyName,
      phone,
      inquiryType,
      message,
      amountCents = 4900,
      currency = 'USD',
    } = req.body || {};

    if (!name || !email) {
      res.status(400).json({ error: 'Name and email are required to initiate payment.' });
      return;
    }

    const validatedAmount = Math.max(100, Math.min(1000000, Number(amountCents) || 4900));
    const validatedCurrency = ['USD', 'AUD', 'EUR', 'GBP'].includes(currency) ? currency : 'USD';
    const inquiryId = `inq_${crypto.randomBytes(8).toString('hex')}`;
    const nowIso = new Date().toISOString();

    const apiKey = process.env.HYPERSWITCH_API_KEY;
    const isMock = !apiKey;
    if (!apiKey && process.env.NODE_ENV === 'production') {
      res.status(503).json({ error: 'Payments are not configured.' });
      return;
    }

    let clientSecret = '';
    let paymentId = '';

    if (apiKey) {
      try {
        const hsBaseUrl =
          process.env.HYPERSWITCH_API_URL ||
          (process.env.HYPERSWITCH_ENV === 'production'
            ? 'https://api.hyperswitch.io'
            : 'https://sandbox.hyperswitch.io');

        const customerId = `cust_${email.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 32)}`;
        const hsRes = await fetch(`${hsBaseUrl}/payments`, {
          method: 'POST',
          signal: AbortSignal.timeout(10_000),
          headers: {
            'api-key': apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: validatedAmount,
            currency: validatedCurrency,
            customer_id: customerId,
            email: email.trim(),
            name: name.trim(),
            description: `CipherSuite Enterprise: ${inquiryType || 'License Deposit'}`,
            capture_method: 'automatic',
            metadata: {
              inquiry_id: inquiryId,
              company_name: companyName || '',
            },
          }),
        });

        const hsData = (await hsRes.json()) as Record<string, unknown>;
        if (!hsRes.ok) {
          throw new Error(String(hsData.error || hsData.message || 'Hyperswitch API error'));
        }

        if (typeof hsData.payment_id !== 'string' || typeof hsData.client_secret !== 'string') {
          throw new Error('Incomplete payment provider response');
        }
        paymentId = hsData.payment_id;
        clientSecret = hsData.client_secret;
      } catch (err) {
        console.error('Hyperswitch payment creation failed.');
        res.status(502).json({ error: 'Payment provider unavailable.' });
        return;
      }
    } else {
      paymentId = `hs_sandbox_${crypto.randomBytes(8).toString('hex')}`;
      clientSecret = `hs_secret_${crypto.randomBytes(12).toString('hex')}`;
    }

    db.prepare(
      `INSERT INTO contact_inquiries (id, name, email, company_name, phone, inquiry_type, message, amount_cents, currency, payment_status, payment_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
    ).run(
      inquiryId,
      name.trim(),
      email.trim(),
      (companyName || '').trim(),
      (phone || '').trim(),
      inquiryType || 'Priority Enterprise Pilot Deposit',
      (message || '').trim(),
      validatedAmount,
      validatedCurrency,
      paymentId,
      nowIso
    );

    res.json({
      ok: true,
      inquiryId,
      paymentId,
      clientSecret,
      amountCents: validatedAmount,
      currency: validatedCurrency,
      isMock,
      publishableKey: process.env.HYPERSWITCH_PUBLISHABLE_KEY || null,
    });
  }));

  app.post('/api/payments/hyperswitch/confirm', asyncRoute(async (req, res) => {
    const { inquiryId, paymentId } = req.body || {};
    if (typeof inquiryId !== 'string' || typeof paymentId !== 'string') {
      res.status(400).json({ error: 'inquiryId and paymentId are required.' });
      return;
    }
    const inquiry = db.prepare('SELECT * FROM contact_inquiries WHERE id = ? AND payment_id = ?')
      .get(inquiryId, paymentId) as Record<string, any> | undefined;
    if (!inquiry) { res.status(404).json({ error: 'Payment not found.' }); return; }
    const apiKey = process.env.HYPERSWITCH_API_KEY;
    if (!apiKey || paymentId.startsWith('hs_sandbox_')) {
      res.status(503).json({ error: 'Verified payment provider required.' });
      return;
    }
    const base = process.env.HYPERSWITCH_API_URL || (process.env.HYPERSWITCH_ENV === 'production'
      ? 'https://api.hyperswitch.io' : 'https://sandbox.hyperswitch.io');
    const provider = await fetch(`${base}/payments/${encodeURIComponent(paymentId)}`, {
      headers: { 'api-key': apiKey }, signal: AbortSignal.timeout(10_000),
    });
    if (!provider.ok) { res.status(502).json({ error: 'Payment verification unavailable.' }); return; }
    const verified = await provider.json() as Record<string, any>;
    if (verified.payment_id !== paymentId || verified.status !== 'succeeded' ||
        verified.amount !== inquiry.amount_cents || verified.currency !== inquiry.currency ||
        verified.metadata?.inquiry_id !== inquiryId) {
      res.status(409).json({ error: 'Payment has not been verified.' });
      return;
    }
    // No await inside this transaction: replay/concurrent callbacks settle once.
    db.exec('BEGIN IMMEDIATE');
    let transaction: Record<string, any> | undefined;
    try {
      transaction = db.prepare('SELECT * FROM payment_transactions WHERE inquiry_id = ? AND psp_reference = ? AND status = ?')
        .get(inquiryId, paymentId, 'succeeded') as Record<string, any> | undefined;
      if (!transaction) {
        transaction = { id: createId('tx') };
        db.prepare(`INSERT INTO payment_transactions
          (id, inquiry_id, amount_cents, currency, status, payment_method, psp_reference, created_at)
          VALUES (?, ?, ?, ?, 'succeeded', 'provider_verified', ?, ?)`)
          .run(transaction.id, inquiryId, inquiry.amount_cents, inquiry.currency, paymentId, new Date().toISOString());
        db.prepare("UPDATE contact_inquiries SET payment_status = 'succeeded' WHERE id = ?").run(inquiryId);
      }
      db.exec('COMMIT');
    } catch (err) { db.exec('ROLLBACK'); throw err; }
    res.json({ ok: true, receiptNumber: `CS-HYPER-${inquiryId.slice(4, 10).toUpperCase()}`,
      transactionId: transaction.id, amountCents: inquiry.amount_cents, currency: inquiry.currency });
  }));

  // Provider-specific signature verification is not configured: never trust event JSON.
  // Browser confirmation above retrieves authoritative state directly from the provider.
  app.post('/api/payments/hyperswitch/webhook', (_req, res) => {
    res.status(503).json({ error: 'Webhook verification is not configured.' });
  });

  // Session loader middleware (enforces SHA-256 token lookup + strict expiration)
  const loadSession = (req: Request): AuthenticatedContext | null => {
    const cookies = parseCookies(req.headers.cookie);
    const headerToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : undefined;
    const rawToken = cookies[COOKIE_NAME] || headerToken;
    if (!rawToken) return null;

    const tokenHash = hashSessionToken(rawToken);
    const nowIso = new Date().toISOString();

    const row = db
      .prepare(
        `SELECT s.token_hash, s.expires_at,
                u.id as u_id, u.company_id as u_company_id, u.email, u.full_name, u.role, u.allowed_modules, u.created_at as u_created_at,
                c.id as c_id, c.name as c_name, c.slug as c_slug, c.industry as c_industry,
                c.industry_vertical as c_industry_vertical, c.currency as c_currency, c.terminology_map as c_terminology_map,
                c.custom_fields_schema as c_custom_fields_schema, c.created_at as c_created_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         JOIN companies c ON c.id = s.company_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash) as Record<string, string> | undefined;

    if (!row) return null;
    if (process.env.NODE_ENV === 'production' &&
        ['comp-meridian', 'comp-nordic'].includes(row.c_id)) return null;

    if (row.expires_at <= nowIso) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
      return null;
    }

    let allowedModules: ModuleKey[] = [];
    try {
      allowedModules = JSON.parse(row.allowed_modules) as ModuleKey[];
    } catch {
      allowedModules = [];
    }

    return {
      tokenHash: row.token_hash,
      user: {
        id: row.u_id,
        companyId: row.u_company_id,
        email: row.email,
        fullName: row.full_name,
        role: row.role as UserRole,
        allowedModules: gateLegacyModules(db,row.u_company_id,allowedModules),
        createdAt: row.u_created_at,
      },
      company: {
        id: row.c_id,
        name: row.c_name,
        slug: row.c_slug,
        industry: row.c_industry,
        industryVertical: (row.c_industry_vertical as IndustryVertical) || 'general',
        currency: row.c_currency || 'USD',
        terminologyMap: parseJsonSafe(row.c_terminology_map, {}),
        customFieldsSchema: parseJsonSafe(row.c_custom_fields_schema, {}),
        createdAt: row.c_created_at,
      },
    };
  };

  const requireAuth = (req: Request, res: Response, next: NextFunction) => {
    const ctx = loadSession(req);
    if (!ctx) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    req.auth = ctx;
    next();
  };

  const requireModule = (moduleKey: ModuleKey) => {
    return (req: Request, res: Response, next: NextFunction) => {
      if (!req.auth) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      if (!isInternalRole(req.auth.user.role)) {
        res.status(403).json({
          error: 'Access denied: external roles cannot access internal modules.',
        });
        return;
      }
      if (!req.auth.user.allowedModules.includes(moduleKey)) {
        res.status(403).json({
          error: `Access denied: your account does not have permission for the ${moduleKey} module.`,
        });
        return;
      }
      next();
    };
  };

  const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.auth.user.role !== 'admin') {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }
    next();
  };

  const requireManagerOrAdmin = (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.auth.user.role !== 'admin' && req.auth.user.role !== 'manager') {
      res.status(403).json({
        error: 'Manager or Administrator role is required.',
      });
      return;
    }
    next();
  };

  // Credential changes require a recent first-factor proof, not just any live session.
  const requireFreshSession = (
    maxAgeMs: number,
    message = 'Please sign in again before changing passkeys.'
  ): RequestHandler => (req, res, next) => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const row = db
      .prepare('SELECT created_at FROM sessions WHERE token_hash = ?')
      .get(req.auth.tokenHash) as { created_at?: string } | undefined;
    const created = row?.created_at ? Date.parse(row.created_at) : NaN;
    if (!Number.isFinite(created) || Date.now() - created > maxAgeMs) {
      res.status(403).json({ error: message });
      return;
    }
    next();
  };

  const issueSession = (req: Request, res: Response, userId: string, companyId: string) => {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(rawToken);
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + (process.env.OIDC_ISSUER ? 3600_000 : 7 * 86400_000)).toISOString();
    const ip = getClientIp(req);

    // Opportunistically prune expired sessions for this user
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?').run(userId, nowIso);

    db.prepare(
      'INSERT INTO sessions (token_hash, user_id, company_id, expires_at, created_at, ip_address) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(tokenHash, userId, companyId, expiresAt, nowIso, ip);

    setSessionCookie(req, res, rawToken);
  };

  const emailVerificationRequired = () => process.env.REQUIRE_EMAIL_VERIFICATION === '1';

  const buildPublicLink = (req: Request, path: string) =>
    `${publicOrigin(req.get('host') ?? 'localhost', req.secure)}${path}`;

  const createVerificationToken = (userId: string, companyId: string) => {
    const nowIso = new Date().toISOString();
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 24 * 3600_000).toISOString();
    db.prepare('DELETE FROM email_verification_tokens WHERE user_id = ? AND consumed_at = \'\'').run(userId);
    db.prepare(
      'INSERT INTO email_verification_tokens (id, user_id, company_id, token_hash, expires_at, consumed_at, created_at) VALUES (?, ?, ?, ?, ?, \'\', ?)'
    ).run(createId('evt'), userId, companyId, tokenHash, expiresAt, nowIso);
    return { rawToken, expiresAt };
  };

  const sendVerificationEmail = async (
    req: Request,
    user: { id: string; companyId?: string; company_id?: string; email: string; fullName?: string; full_name?: string }
  ) => {
    const companyId = user.companyId ?? user.company_id ?? '';
    const fullName = user.fullName ?? user.full_name ?? 'there';
    const { rawToken } = createVerificationToken(user.id, companyId);
    const link = buildPublicLink(req, `/verify-email?token=${rawToken}`);
    await sendTransactionalEmail({ to: user.email, ...verificationEmail(link, fullName) });
    return rawToken;
  };

  const consumeVerificationToken = (rawToken: string) => {
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const nowIso = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      const row = db
        .prepare(
          `SELECT t.id, t.user_id, t.company_id, t.expires_at,
                  u.email, u.full_name, u.email_verified_at
           FROM email_verification_tokens t
           JOIN users u ON u.id = t.user_id
           WHERE t.token_hash = ? AND t.consumed_at = '' AND t.expires_at > ?`
        )
        .get(tokenHash, nowIso) as
        | { id: string; user_id: string; company_id: string; expires_at: string; email: string; full_name: string; email_verified_at: string }
        | undefined;
      if (row) {
        db.prepare('UPDATE email_verification_tokens SET consumed_at = ? WHERE id = ?').run(nowIso, row.id);
        db.prepare("UPDATE users SET email_verified_at = ? WHERE id = ? AND email_verified_at = ''").run(nowIso, row.user_id);
        db.prepare("DELETE FROM email_verification_tokens WHERE user_id = ? AND consumed_at = ''").run(row.user_id);
      }
      db.exec('COMMIT');
      return row;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  };

  // --- Auth Routes ---
  app.get('/verify-email', (req, res) => {
    const token = String(req.query.token ?? '').trim();
    if (!token) {
      res.status(400).type('html').send(renderMessagePage('Verification link missing', 'Open the link from your verification email.'));
      return;
    }
    res.type('html').send(renderVerifyEmailPage(token));
  });

  app.post('/api/auth/verify-email', (req, res) => {
    const token = String(req.body?.token ?? '').trim();
    const wantsHtml = Boolean(req.is('application/x-www-form-urlencoded'));
    if (!token) {
      res.status(400).json({ error: 'Verification token is required.' });
      return;
    }
    const row = consumeVerificationToken(token);
    if (!row) {
      if (wantsHtml) {
        res.status(400).type('html').send(renderMessagePage('Link expired', 'This verification link is invalid or has expired. Sign in to request a new one.'));
        return;
      }
      res.status(400).json({ error: 'This verification link is invalid or has expired.' });
      return;
    }
    issueSession(req, res, row.user_id, row.company_id);
    if (wantsHtml) {
      res.redirect(303, '/?verified=1');
      return;
    }
    res.json({ ok: true, verified: true });
  });

  app.post('/api/auth/resend-verification', asyncRoute(async (req, res) => {
    const ip = getClientIp(req);
    const rl = rateLimiter.consume(`resend-verify:${ip}`, 5, 60_000);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: 'Too many requests. Please wait a minute.' });
      return;
    }
    if (!isEmailConfigured()) {
      res.status(503).json({ error: 'Email delivery is not configured.' });
      return;
    }
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'A valid email address is required.' });
      return;
    }
    const user = db
      .prepare('SELECT id, company_id, email, full_name, email_verified_at FROM users WHERE lower(email) = ?')
      .get(email) as
      | { id: string; company_id: string; email: string; full_name: string; email_verified_at: string }
      | undefined;
    if (user && !user.email_verified_at) {
      await sendVerificationEmail(req, user);
    }
    res.json({ ok: true, message: 'If this address needs verification, a new email has been sent.' });
  }));

  app.get('/reset-password', (req, res) => {
    const token = String(req.query.token ?? '').trim();
    if (!token) {
      res.status(400).type('html').send(renderMessagePage('Reset link missing', 'Open the link from your password reset email.'));
      return;
    }
    res.type('html').send(renderResetPasswordPage(token));
  });

  app.get('/api/auth/config', (_req, res) => {
    res.json({
      sso: Boolean(process.env.OIDC_ISSUER && process.env.SSO_GATEWAY_SECRET),
      passwordLogin: process.env.DISABLE_PASSWORD_LOGIN !== '1',
      demo: process.env.NODE_ENV !== 'production',
      googleOAuth: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
      microsoftOAuth: Boolean(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET),
      passkeys: true,
      signupInviteRequired: Boolean(process.env.SIGNUP_INVITE_CODE),
      features: evidenceFlags,
    });
  });

  app.get('/api/auth/sso', (req, res) => {
    const subject = trustedSsoSubject(req);
    if (!subject || !process.env.OIDC_ISSUER) {
      res.status(401).json({ error: 'Verified identity gateway required.' }); return;
    }
    // Explicit issuer+subject mapping: never auto-link by email or token tenant claims.
    const user = db.prepare(`SELECT u.id, u.company_id FROM external_identities e
      JOIN users u ON u.id = e.user_id WHERE e.issuer = ? AND e.subject = ?`)
      .get(process.env.OIDC_ISSUER, subject) as { id: string; company_id: string } | undefined;
    if (!user || (process.env.NODE_ENV === 'production' &&
        ['comp-meridian', 'comp-nordic'].includes(user.company_id))) {
      res.status(403).json({ error: 'Ask your administrator to provision your company membership.' }); return;
    }
    db.prepare(
      "UPDATE users SET email_verified_at = CASE WHEN email_verified_at = '' THEN ? ELSE email_verified_at END WHERE id = ?"
    ).run(new Date().toISOString(), user.id);
    issueSession(req, res, user.id, user.company_id);
    res.redirect('/?view=login');
  });

  const requirePlatformSecurity: RequestHandler = (req,res,next) => {
    if(!platformConfiguration(db,req.auth!.user).effectiveDepartments.includes('security')) {res.status(403).json({error:'Security department is disabled.'});return;}
    next();
  };
  const platformError = (res: Response,error: unknown) => {
    if(error instanceof PolicyGateError) {res.status(error.statusCode).json({error:error.message});return;}
    if(error instanceof ContractError) {res.status(400).json({error:'Invalid platform request.'});return;}
    res.status(503).json({error:'The autonomous platform is not available.'});
  };
  app.get('/api/platform/session', requireAuth, (req,res) => {
    try {verifyPlatformGateway(req.headers.cookie,req.headers['x-platform-gateway-time'],req.headers['x-platform-gateway-proof']);res.json(platformSession(db,req.auth!.user));} catch(error) {platformError(res,error);}
  });
  app.get('/api/platform/config', requireAuth, (req,res) => {
    if (!isInternalRole(req.auth!.user.role)) { res.status(403).json({ error: 'Internal role required.' }); return; }
    try {res.json(platformConfiguration(db,req.auth!.user));} catch(error) {platformError(res,error);}
  });
  app.put('/api/platform/config', requireAuth, requireAdmin, (req,res) => {
    try {res.json(configurePlatform(db,req.auth!.user,req.body));} catch(error) {platformError(res,error);}
  });
  app.get('/api/platform/records', requireAuth, (req,res) => {
    if (!isInternalRole(req.auth!.user.role)) { res.status(403).json({ error: 'Internal role required.' }); return; }
    try {res.json(platformRecords(db,req.auth!.user,parseDepartment(req.query.department)));} catch(error) {platformError(res,error);}
  });
  app.get('/api/platform/service-records', (req,res) => {
    try {const principal=verifyPlatformBearer(req.headers.authorization);res.json(platformRecords(db,livePlatformUser(db,principal),parseDepartment(req.query.department)));}
    catch(error) {platformError(res,error);}
  });
  app.post('/api/platform/activity', (req,res) => {
    const quota=rateLimiter.consume(`platform:activity:${getClientIp(req)}`,300,60_000);
    if(!quota.allowed) {res.status(429).json({error:'Activity quota exceeded.'});return;}
    try {res.json(runPlatformActivity(db,verifyPlatformBearer(req.headers.authorization),req.body));} catch(error) {platformError(res,error);}
  });

  app.get('/api/auth/me', (req, res) => {
    const ctx = loadSession(req);
    if (!ctx) {
      res.json({ authenticated: false });
      return;
    }
    const unreadRow = db
      .prepare(
        'SELECT COUNT(*) as count FROM notifications WHERE company_id = ? AND user_id = ? AND is_read = 0 AND (module_key IN (SELECT value FROM json_each(?)) OR (module_key = \'chat\' AND EXISTS (SELECT 1 FROM users chat_user WHERE chat_user.id = notifications.user_id AND chat_user.company_id = notifications.company_id AND chat_user.role IN (\'admin\',\'manager\',\'staff\'))))'
      )
      .get(ctx.company.id, ctx.user.id, JSON.stringify(ctx.user.allowedModules)) as { count: number };

    res.json({
      authenticated: true,
      user: ctx.user,
      company: ctx.company,
      unreadNotifications: unreadRow.count,
    });
  });

  app.post('/api/auth/signup', asyncRoute(async (req, res) => {
    if (process.env.DISABLE_PASSWORD_LOGIN === '1') {
      res.status(403).json({ error: 'Use your company identity provider.' }); return;
    }
    const ip = getClientIp(req);
    const rl = rateLimiter.consume(`signup:${ip}`, authRateLimit, 60_000);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: 'Too many signup attempts. Please wait a minute and retry.' });
      return;
    }

    const hp = validateHoneypot(req.body);
    if (!hp.ok) {
      res.status(400).json({ error: hp.error });
      return;
    }

    const requiredInvite = process.env.SIGNUP_INVITE_CODE?.trim();
    if (requiredInvite) {
      const suppliedInvite = String(req.body?.inviteCode ?? '');
      if (!suppliedInvite || !timingSafeEqualStr(suppliedInvite, requiredInvite)) {
        res.status(403).json({ error: 'A valid invite code is required to create a workspace.' });
        return;
      }
    }

    const { companyName, industry, fullName, email, password, industryVertical, currency } = req.body as {
      companyName?: string;
      industry?: string;
      fullName?: string;
      email?: string;
      password?: string;
      industryVertical?: IndustryVertical;
      currency?: string;
    };

    if (!companyName?.trim() || companyName.trim().length < 2 || /^(.)\1+$/.test(companyName.trim())) {
      res.status(400).json({ error: 'Company name is required (min 2 characters, valid company name).' });
      return;
    }
    if (!fullName?.trim() || fullName.trim().length < 2 || !/[a-zA-Z]/.test(fullName.trim()) || /^(.)\1+$/.test(fullName.trim())) {
      res.status(400).json({ error: 'Your full name is required (valid characters).' });
      return;
    }
    if (!email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Enter a valid work email address.' });
      return;
    }
    const emailGuard = await validateEmailGuard(db, email.trim(), {
      rejectPlusAliases: false,
      checkMx: true,
    });
    if (!emailGuard.valid) {
      res.status(400).json({ error: emailGuard.reason || 'Enter a valid work email address.' });
      return;
    }
    const normalizedEmail = emailGuard.normalizedEmail;
    const canonicalEmail = emailGuard.canonicalEmail;

    const pwErr = validatePasswordStrength(password ?? '');
    if (pwErr) {
      res.status(400).json({ error: pwErr });
      return;
    }
    const verificationRequired = emailVerificationRequired();
    if (verificationRequired && !isEmailConfigured()) {
      res.status(503).json({ error: 'Email verification is required but email delivery is not configured.' });
      return;
    }
    const existing = db
      .prepare('SELECT id FROM users WHERE lower(email) = ? OR (canonical_email != \'\' AND canonical_email = ?)')
      .get(normalizedEmail, canonicalEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const now = new Date().toISOString();
    const companyId = createId('comp');
    const userId = createId('usr');
    const slug = slugifyCompany(companyName.trim());
    const validVertical: IndustryVertical =
      industryVertical === 'real_estate' || industryVertical === 'construction'
        ? industryVertical
        : 'general';
    const validCurrency =
      typeof currency === 'string' && /^[A-Z]{3,4}$/.test(currency.trim().toUpperCase())
        ? currency.trim().toUpperCase()
        : 'USD';
    const terminology = DEFAULT_TERMINOLOGY_MAP[validVertical] ?? {};
    const customFields = DEFAULT_CUSTOM_FIELDS_SCHEMA[validVertical] ?? {};

    // All-or-nothing: a failure halfway must not leave a company without its admin.
    db.exec('BEGIN');
    try {
      db.prepare(
        'INSERT INTO companies (id, name, slug, industry, industry_vertical, currency, terminology_map, custom_fields_schema, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        companyId,
        companyName.trim(),
        slug,
        industry?.trim() || 'Enterprise Operations',
        validVertical,
        validCurrency,
        JSON.stringify(terminology),
        JSON.stringify(customFields),
        now
      );

      db.prepare(
        'INSERT INTO users (id, company_id, email, canonical_email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        userId,
        companyId,
        normalizedEmail,
        canonicalEmail,
        hashPassword(password!),
        fullName.trim(),
        'admin',
        JSON.stringify(ALL_MODULE_KEYS),
        now
      );

      db.prepare(
        'INSERT INTO auto_rules (id, company_id, name, trigger_event, action_type, target_label, enabled) VALUES (?, ?, ?, ?, ?, ?, 1)'
      ).run(
        createId('rule'),
        companyId,
        'Notify executive lead when deal is won',
        'deal_won',
        'notify_user',
        fullName.trim()
      );

      db.prepare(
        'INSERT INTO notifications (id, company_id, user_id, title, message, module_key, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)'
      ).run(
        createId('not'),
        companyId,
        userId,
        `Welcome to ${companyName.trim()}`,
        'Your isolated multi-tenant workspace is provisioned across all 10 business modules.',
        'analytics',
        now.slice(0, 16).replace('T', ' ') + ' UTC'
      );

      recordAuditLog(db, {
        companyId,
        actorUserId: userId,
        actorName: fullName.trim(),
        actorRole: 'admin',
        action: 'tenant_provisioned',
        moduleKey: 'team',
        targetId: companyId,
        summary: `Provisioned isolated company workspace "${companyName.trim()}" and primary administrator`,
        ipAddress: ip,
      });

      if (validVertical !== 'general') {
        seedVerticalWorkspace(db, companyId, companyName.trim(), validVertical, process.env.NODE_ENV !== 'production');
      }

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    let devVerificationToken: string | undefined;
    try {
      devVerificationToken = await sendVerificationEmail(req, {
        id: userId,
        companyId,
        email: normalizedEmail,
        fullName: fullName.trim(),
      });
    } catch (err) {
      console.error(`[auth] verification email could not be queued: ${(err as Error).message}`);
    }

    if (!verificationRequired) {
      issueSession(req, res, userId, companyId);
    }

    let proofKey: ReturnType<typeof getOrCreateCompanySigningKey> | null = null;
    if (evidenceFlags.evidenceCrmEnabled) {
      try {
        proofKey = getOrCreateCompanySigningKey(db, companyId);
      } catch (err) {
        if (
          process.env.NODE_ENV === 'production' &&
          !process.env.PROOF_SIGNING_MASTER_KEY &&
          !process.env.ENCRYPTION_KEY &&
          !process.env.AI_SEAL_SECRET
        ) {
          console.warn(
            `[evidence] skipping eager proof signing key creation during signup: ${(err as Error).message}`
          );
        } else {
          throw err;
        }
      }
    }

    res.status(201).json({
      verificationRequired,
      ...(process.env.NODE_ENV !== 'production' ? { devVerificationToken } : {}),
      ...(proofKey
        ? {
            proofSigningKey: {
              keyId: proofKey.id,
              algorithm: 'Ed25519',
              publicKeyPem: proofKey.publicKeyPem,
              keyFingerprint: proofKey.keyFingerprint,
            },
          }
        : {}),
      user: {
        id: userId,
        companyId,
        email: normalizedEmail,
        fullName: fullName.trim(),
        role: 'admin',
        allowedModules: ALL_MODULE_KEYS,
        createdAt: now,
      },
      company: {
        id: companyId,
        name: companyName.trim(),
        slug,
        industry: industry?.trim() || 'Enterprise Operations',
        industryVertical: validVertical,
        currency: validCurrency,
        terminologyMap: terminology,
        customFieldsSchema: customFields,
        createdAt: now,
      },
      unreadNotifications: 1,
    });
  }));

  app.post('/api/auth/login', (req, res) => {
    if (process.env.DISABLE_PASSWORD_LOGIN === '1') {
      res.status(403).json({ error: 'Use your company identity provider.' }); return;
    }
    const ip = getClientIp(req);
    const { email, password } = req.body as { email?: string; password?: string };
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const budgets = [rateLimiter.consume(`login-ip:${ip}`, authRateLimit * 3, 60_000),
      rateLimiter.consume(`login-account:${normalizedEmail}`, authRateLimit, 60_000)];
    if (budgets.some((budget) => !budget.allowed)) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({ error: 'Too many sign-in attempts.' });
      return;
    }

    const rl = rateLimiter.consume(`login:${ip}:${normalizedEmail}`, authRateLimit, 60_000);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait and try again.' });
      return;
    }

    if (!normalizedEmail || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT u.*, c.name as c_name, c.slug as c_slug, c.industry as c_industry,
                c.industry_vertical as c_industry_vertical, c.currency as c_currency, c.terminology_map as c_terminology_map,
                c.custom_fields_schema as c_custom_fields_schema, c.created_at as c_created_at
         FROM users u
         JOIN companies c ON c.id = u.company_id
         WHERE lower(u.email) = ? AND (? = 0 OR u.company_id NOT IN ('comp-meridian', 'comp-nordic'))`
      )
      .get(normalizedEmail, process.env.NODE_ENV === 'production' ? 1 : 0) as Record<string, string> | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      if (row) {
        recordAuditLog(db, {
          companyId: row.company_id,
          actorUserId: row.id,
          actorName: row.full_name,
          actorRole: row.role,
          action: 'login_failed',
          moduleKey: 'security',
          targetId: row.id,
          summary: `Failed sign-in attempt for ${normalizedEmail}`,
          ipAddress: ip,
        });
      }
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (emailVerificationRequired() && !row.email_verified_at) {
      res.status(403).json({
        error: 'Verify your email address before signing in. Check your inbox or request a new verification email.',
        code: 'email_unverified',
      });
      return;
    }

    if (Number(row.totp_enabled) === 1 && row.totp_secret_encrypted) {
      const totpCode = String(
        (req.body as { totpCode?: unknown; totp_code?: unknown })?.totpCode ??
          (req.body as { totp_code?: unknown })?.totp_code ??
          ''
      ).trim();
      let totpValid = false;
      let matchedStep = 0;
      try {
        const secret = decryptTotpSecret(row.totp_secret_encrypted);
        const resStep = verifyAndConsumeTotpStep(
          secret,
          totpCode,
          Number(row.totp_last_used_step || 0)
        );
        totpValid = resStep.valid;
        matchedStep = resStep.matchedStep;
      } catch {
        totpValid = false;
      }
      if (!totpValid) {
        recordAuditLog(db, {
          companyId: row.company_id,
          actorUserId: row.id,
          actorName: row.full_name,
          actorRole: row.role,
          action: 'login_totp_failed',
          moduleKey: 'security',
          targetId: row.id,
          summary: `Rejected login for ${normalizedEmail}: missing, invalid, or replayed TOTP code`,
          ipAddress: ip,
        });
        res.status(401).json({
          error: 'Valid authenticator TOTP code is required.',
          totpRequired: true,
        });
        return;
      }
      db.prepare('UPDATE users SET totp_last_used_step = ? WHERE id = ? AND company_id = ?').run(
        matchedStep,
        row.id,
        row.company_id
      );
    }

    issueSession(req, res, row.id, row.company_id);

    recordAuditLog(db, {
      companyId: row.company_id,
      actorUserId: row.id,
      actorName: row.full_name,
      actorRole: row.role,
      action: 'login',
      moduleKey: 'security',
      targetId: row.id,
      summary: `${row.full_name} (${row.role}) signed in`,
      ipAddress: ip,
    });

    const unreadRow = db
      .prepare(
        'SELECT COUNT(*) as count FROM notifications WHERE company_id = ? AND user_id = ? AND is_read = 0 AND (module_key IN (SELECT value FROM json_each(?)) OR (module_key = \'chat\' AND EXISTS (SELECT 1 FROM users chat_user WHERE chat_user.id = notifications.user_id AND chat_user.company_id = notifications.company_id AND chat_user.role IN (\'admin\',\'manager\',\'staff\'))))'
      )
      .get(row.company_id, row.id, row.allowed_modules) as { count: number };

    res.json({
      user: {
        id: row.id,
        companyId: row.company_id,
        email: row.email,
        fullName: row.full_name,
        role: row.role,
        allowedModules: gateLegacyModules(db,row.company_id,JSON.parse(row.allowed_modules) as ModuleKey[]),
        createdAt: row.created_at,
      },
      company: {
        id: row.company_id,
        name: row.c_name,
        slug: row.c_slug,
        industry: row.c_industry,
        industryVertical: (row.c_industry_vertical as IndustryVertical) || 'general',
        currency: row.c_currency || 'USD',
        terminologyMap: parseJsonSafe(row.c_terminology_map, {}),
        customFieldsSchema: parseJsonSafe(row.c_custom_fields_schema, {}),
        createdAt: row.c_created_at,
      },
      unreadNotifications: unreadRow.count,
    });
  });

  // --- Password Reset: Request Challenge (Rate-Limited, Single-Use, No User Enumeration) ---
  app.post('/api/auth/forgot-password', (req, res) => {
    const ip = getClientIp(req);
    const rl = rateLimiter.consume(`forgot-pwd:${ip}`, 5, 60_000);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: 'Too many password reset requests. Please wait a moment.' });
      return;
    }

    const email = String(req.body?.email ?? '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid email address is required.' });
      return;
    }
    if (process.env.NODE_ENV === 'production' && !isEmailConfigured()) {
      res.status(503).json({ error: 'Password recovery is not configured. Contact your administrator.' });
      return;
    }

    const normalizedEmail = normalizeCanonicalEmail(email);
    const user = db
      .prepare('SELECT id, company_id, email, full_name, role FROM users WHERE lower(email) = ?')
      .get(normalizedEmail) as
      | { id: string; company_id: string; email: string; full_name: string; role: string }
      | undefined;

    if (!user) {
      // Prevent user enumeration by returning identical generic response
      res.json({
        ok: true,
        message: 'If this email is registered, password reset instructions have been sent.',
      });
      return;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
    const challengeId = createId('chl');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15-minute validity
    const nowIso = new Date().toISOString();

    db.prepare(`
      INSERT INTO auth_challenges (id, challenge, flow_type, user_id, metadata_json, expires_at, created_at)
      VALUES (?, ?, 'password_reset', ?, ?, ?, ?)
    `).run(
      challengeId,
      hashedToken,
      user.id,
      JSON.stringify({ email: user.email, companyId: user.company_id }),
      expiresAt,
      nowIso
    );

    recordAuditLog(db, {
      companyId: user.company_id,
      actorUserId: user.id,
      actorName: user.full_name,
      actorRole: user.role,
      action: 'password_reset_requested',
      moduleKey: 'security',
      targetId: user.id,
      summary: `Password reset challenge generated for ${user.email} (expires in 15m)`,
      ipAddress: ip,
    });

    const resetLink = buildPublicLink(req, `/reset-password?token=${rawToken}`);
    void sendTransactionalEmail({ to: user.email, ...passwordResetEmail(resetLink, user.full_name) });

    res.json({
      ok: true,
      message: 'If this email is registered, password reset instructions have been sent.',
      // Expose reset token in non-production for automated testing / CLI verification
      resetToken: process.env.NODE_ENV !== 'production' ? rawToken : undefined,
    });
  });

  // --- Password Reset: Execute (Atomic Challenge Consumption & Global Session Invalidation) ---
  app.post('/api/auth/reset-password', (req, res) => {
    const ip = getClientIp(req);
    const rl = rateLimiter.consume(`reset-pwd:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: 'Too many password reset attempts. Please wait.' });
      return;
    }

    const token = String(req.body?.token ?? '').trim();
    const newPassword = String(req.body?.newPassword ?? '');

    if (!token) {
      res.status(400).json({ error: 'Password reset token is required.' });
      return;
    }

    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters long.' });
      return;
    }

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
    const nowIso = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE');
    let challengeRow:
      | { id: string; user_id: string; expires_at: string; metadata_json: string }
      | undefined;
    try {
      challengeRow = db
        .prepare(
          "SELECT id, user_id, expires_at, metadata_json FROM auth_challenges WHERE challenge = ? AND flow_type = 'password_reset'"
        )
        .get(hashedToken) as typeof challengeRow;

      if (challengeRow) {
        // Atomic single-use deletion: cannot be replayed
        db.prepare('DELETE FROM auth_challenges WHERE id = ?').run(challengeRow.id);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    if (!challengeRow || challengeRow.expires_at <= nowIso) {
      res.status(400).json({ error: 'Invalid or expired password reset link. Please request a new one.' });
      return;
    }

    const user = db
      .prepare('SELECT id, company_id, email, full_name, role FROM users WHERE id = ?')
      .get(challengeRow.user_id) as
      | { id: string; company_id: string; email: string; full_name: string; role: string }
      | undefined;

    if (!user) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    const newHash = hashPassword(newPassword);
    // Successful recovery proves control of the address, so it also verifies the email.
    db.prepare(
      "UPDATE users SET password_hash = ?, email_verified_at = CASE WHEN email_verified_at = '' THEN ? ELSE email_verified_at END WHERE id = ?"
    ).run(newHash, new Date().toISOString(), user.id);

    // Invalidate all active sessions for this user across all browsers/devices
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);

    recordAuditLog(db, {
      companyId: user.company_id,
      actorUserId: user.id,
      actorName: user.full_name,
      actorRole: user.role,
      action: 'password_reset_completed',
      moduleKey: 'security',
      targetId: user.id,
      summary: `${user.full_name} successfully reset their password and invalidated all active sessions`,
      ipAddress: ip,
    });

    if (req.is('application/x-www-form-urlencoded')) {
      res.redirect(303, '/?reset=1');
      return;
    }
    res.json({
      ok: true,
      message: 'Password has been successfully updated. Please log in with your new password.',
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const ctx = loadSession(req);
    if (ctx) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(ctx.tokenHash);
      recordAuditLog(db, {
        companyId: ctx.company.id,
        actorUserId: ctx.user.id,
        actorName: ctx.user.fullName,
        actorRole: ctx.user.role,
        action: 'logout',
        moduleKey: 'security',
        targetId: ctx.user.id,
        summary: `${ctx.user.fullName} signed out`,
        ipAddress: getClientIp(req),
      });
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/auth/logout-all', requireAuth, (req, res) => {
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND company_id = ?').run(
      req.auth!.user.id,
      req.auth!.company.id
    );
    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'sessions_revoked',
      moduleKey: 'security',
      targetId: req.auth!.user.id,
      summary: `Revoked all active sessions for ${req.auth!.user.email}`,
      ipAddress: getClientIp(req),
    });
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // --- Admin TOTP Multi-Factor Authentication (RFC 6238 HMAC-SHA1) ---
  app.get('/api/auth/totp/status', requireAuth, (req, res) => {
    const row = db
      .prepare('SELECT totp_enabled FROM users WHERE id = ? AND company_id = ?')
      .get(req.auth!.user.id, req.auth!.company.id) as { totp_enabled?: number } | undefined;
    res.json({
      enabled: Number(row?.totp_enabled ?? 0) === 1,
      role: req.auth!.user.role,
    });
  });

  app.post(
    '/api/auth/totp/setup',
    requireAuth,
    requireAdmin,
    requireFreshSession(10 * 60_000, 'Please sign in again before modifying authenticator settings.'),
    (req, res) => {
      const row = db
        .prepare(
          'SELECT password_hash, totp_secret_encrypted, totp_enabled, totp_last_used_step FROM users WHERE id = ? AND company_id = ?'
        )
        .get(req.auth!.user.id, req.auth!.company.id) as
        | {
            password_hash: string;
            totp_secret_encrypted?: string;
            totp_enabled?: number;
            totp_last_used_step?: number;
          }
        | undefined;

      if (!row) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      const body = (req.body ?? {}) as {
        code?: unknown;
        currentTotpCode?: unknown;
        password?: unknown;
      };
      const providedCode = String(body.code ?? body.currentTotpCode ?? '').trim();
      const providedPassword = typeof body.password === 'string' ? body.password : '';
      let verified = false;
      let nextUsedStep = Number(row.totp_last_used_step ?? 0);

      if (Number(row.totp_enabled ?? 0) === 1 && row.totp_secret_encrypted && providedCode) {
        try {
          const currentSecret = decryptTotpSecret(row.totp_secret_encrypted);
          const stepCheck = verifyAndConsumeTotpStep(
            currentSecret,
            providedCode,
            nextUsedStep
          );
          if (stepCheck.valid) {
            verified = true;
            nextUsedStep = stepCheck.matchedStep;
          }
        } catch {
          verified = false;
        }
      }
      if (!verified && providedPassword && row.password_hash) {
        verified = verifyPassword(providedPassword, row.password_hash);
      }
      if (!verified) {
        res.status(403).json({
          error: 'Account password or current authenticator code is required to enroll MFA.',
        });
        return;
      }
      if (nextUsedStep > Number(row.totp_last_used_step ?? 0)) {
        db.prepare('UPDATE users SET totp_last_used_step = ? WHERE id = ? AND company_id = ?').run(
          nextUsedStep,
          req.auth!.user.id,
          req.auth!.company.id
        );
      }

      const secret = generateTotpSecret();
      const encrypted = encryptTotpSecret(secret);
      db.prepare(
        'UPDATE users SET totp_pending_secret_encrypted = ? WHERE id = ? AND company_id = ?'
      ).run(encrypted, req.auth!.user.id, req.auth!.company.id);

      recordAuditLog(db, {
        companyId: req.auth!.company.id,
        actorUserId: req.auth!.user.id,
        actorName: req.auth!.user.fullName,
        actorRole: req.auth!.user.role,
        action: 'totp_setup_initiated',
        moduleKey: 'security',
        targetId: req.auth!.user.id,
        summary: `Generated pending TOTP authenticator secret for ${req.auth!.user.email}`,
        ipAddress: getClientIp(req),
      });

      res.json({
        secret,
        otpauthUri: buildOtpAuthUri({
          secret,
          email: req.auth!.user.email,
          issuer: 'CipherSuite',
        }),
      });
    }
  );

  app.post(
    '/api/auth/totp/verify',
    requireAuth,
    requireAdmin,
    requireFreshSession(10 * 60_000, 'Please sign in again before verifying authenticator settings.'),
    (req, res) => {
      const code = String(req.body?.code ?? '').trim();
      const row = db
        .prepare(
          'SELECT totp_pending_secret_encrypted, totp_secret_encrypted, totp_last_used_step FROM users WHERE id = ? AND company_id = ?'
        )
        .get(req.auth!.user.id, req.auth!.company.id) as
        | {
            totp_pending_secret_encrypted?: string;
            totp_secret_encrypted?: string;
            totp_last_used_step?: number;
          }
        | undefined;
      const encryptedSecret = row?.totp_pending_secret_encrypted || row?.totp_secret_encrypted;
      if (!encryptedSecret) {
        res.status(400).json({ error: 'Run TOTP setup before verifying a code.' });
        return;
      }
      const secret = decryptTotpSecret(encryptedSecret);
      const stepCheck = verifyAndConsumeTotpStep(
        secret,
        code,
        Number(row?.totp_last_used_step ?? 0)
      );
      if (!stepCheck.valid) {
        res.status(400).json({ error: 'Invalid or already used 6-digit authenticator code.' });
        return;
      }
      db.prepare(
        `UPDATE users
         SET totp_secret_encrypted = ?, totp_pending_secret_encrypted = '', totp_enabled = 1, totp_last_used_step = ?
         WHERE id = ? AND company_id = ?`
      ).run(encryptedSecret, stepCheck.matchedStep, req.auth!.user.id, req.auth!.company.id);

      recordAuditLog(db, {
        companyId: req.auth!.company.id,
        actorUserId: req.auth!.user.id,
        actorName: req.auth!.user.fullName,
        actorRole: req.auth!.user.role,
        action: 'totp_enabled',
        moduleKey: 'security',
        targetId: req.auth!.user.id,
        summary: `Enabled authenticator TOTP MFA for ${req.auth!.user.email}`,
        ipAddress: getClientIp(req),
      });

      res.json({ ok: true, enabled: true });
    }
  );

  app.post(
    '/api/auth/totp/disable',
    requireAuth,
    requireAdmin,
    requireFreshSession(10 * 60_000, 'Please sign in again before disabling authenticator settings.'),
    (req, res) => {
      const code = String(req.body?.code ?? '').trim();
      const row = db
        .prepare(
          'SELECT totp_secret_encrypted, totp_enabled, totp_last_used_step FROM users WHERE id = ? AND company_id = ?'
        )
        .get(req.auth!.user.id, req.auth!.company.id) as
        | { totp_secret_encrypted?: string; totp_enabled?: number; totp_last_used_step?: number }
        | undefined;
      if (!row || Number(row.totp_enabled ?? 0) !== 1 || !row.totp_secret_encrypted) {
        res.status(400).json({ error: 'TOTP is not currently enabled.' });
        return;
      }
      const secret = decryptTotpSecret(row.totp_secret_encrypted);
      const stepCheck = verifyAndConsumeTotpStep(
        secret,
        code,
        Number(row.totp_last_used_step ?? 0)
      );
      if (!stepCheck.valid) {
        res.status(403).json({ error: 'Valid, unused current TOTP code is required to disable TOTP.' });
        return;
      }
      db.prepare(
        `UPDATE users
         SET totp_enabled = 0, totp_secret_encrypted = '', totp_pending_secret_encrypted = '', totp_last_used_step = ?
         WHERE id = ? AND company_id = ?`
      ).run(stepCheck.matchedStep, req.auth!.user.id, req.auth!.company.id);

      recordAuditLog(db, {
        companyId: req.auth!.company.id,
        actorUserId: req.auth!.user.id,
        actorName: req.auth!.user.fullName,
        actorRole: req.auth!.user.role,
        action: 'totp_disabled',
        moduleKey: 'security',
        targetId: req.auth!.user.id,
        summary: `Disabled authenticator TOTP MFA for ${req.auth!.user.email}`,
        ipAddress: getClientIp(req),
      });

      res.json({ ok: true, enabled: false });
    }
  );

  // =========================================================================
  // --- $0-Middleware OAuth 2.0 (PKCE), WebAuthn Passkeys, & Spam Guard ---
  // =========================================================================

  const getExpectedWebAuthnOrigins = (req: Request): string[] => {
    const origins = new Set<string>([
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'https://ciphersuite.software',
    ]);
    if (process.env.PUBLIC_ORIGIN) {
      origins.add(process.env.PUBLIC_ORIGIN.replace(/\/+$/, ''));
    }
    const host = req.headers.host;
    if (host) {
      origins.add(`http://${host}`);
      origins.add(`https://${host}`);
    }
    if (req.headers.origin) {
      const orig = req.headers.origin;
      if (isLoopbackOrigin(orig) || (host && isSafeSameOrigin(orig, host))) {
        origins.add(orig.replace(/\/+$/, ''));
      }
    }
    return Array.from(origins);
  };

  const getRpIdFromRequest = (req: Request): string => {
    if (process.env.PUBLIC_ORIGIN) {
      try {
        return new URL(process.env.PUBLIC_ORIGIN).hostname;
      } catch {
        // fallback below
      }
    }
    const host = (req.headers.host ?? 'localhost').split(':')[0] || 'localhost';
    return host;
  };

  app.post('/api/auth/validate-email', asyncRoute(async (req, res) => {
    const ip = getClientIp(req);
    const rl = rateLimiter.consume(`validate-email:${ip}`, authRateLimit * 2, 60_000);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: 'Too many validation requests. Please wait.' });
      return;
    }

    const ctx = loadSession(req);
    const email = String(req.body?.email ?? '').trim();
    const result = await validateEmailGuard(db, email, {
      companyId: ctx?.company.id,
      rejectPlusAliases: Boolean(req.body?.rejectPlusAliases),
      checkMx: req.body?.checkMx !== false,
    });
    res.json(result);
  }));

  const handleOAuthStart: RequestHandler = (req, res) => {
    const ip = getClientIp(req);
    const rl = rateLimiter.consume(`oauth-start:${ip}`, authRateLimit * 2, 60_000);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: 'Too many OAuth requests.' });
      return;
    }

    const provider = String(req.params.provider).toLowerCase() as OAuthProviderName;
    const host = req.headers.host || 'localhost:3000';
    const proto = req.secure || process.env.NODE_ENV === 'production' ? 'https' : 'http';
    const defaultRedirect = `${proto}://${host}/api/auth/oauth/${provider}/callback`;
    const redirectUri = String(
      req.body?.redirectUri ?? req.query?.redirectUri ?? defaultRedirect
    );

    const metadata: Record<string, unknown> = {
      redirectUri,
      companyName: typeof req.body?.companyName === 'string' && req.body.companyName.trim() ? req.body.companyName.trim() : undefined,
      category: typeof req.body?.category === 'string' && req.body.category.trim() ? req.body.category.trim() : undefined,
      currency: typeof req.body?.currency === 'string' && req.body.currency.trim() ? req.body.currency.trim().toUpperCase() : undefined,
      intent: typeof req.body?.intent === 'string' ? req.body.intent.trim() : undefined,
    };

    try {
      const session = loadSession(req);
      const flow = beginOAuthFlow(db, provider, redirectUri, metadata, session?.user.id ?? '');
      setOAuthStateCookie(req, res, flow.state);
      res.json(flow);
    } catch (err) {
      const status = err instanceof HttpError ? err.statusCode : 400;
      res.status(status).json({ error: (err as Error).message });
    }
  };

  app.get('/api/auth/oauth/:provider/start', handleOAuthStart);
  app.post('/api/auth/oauth/:provider/start', handleOAuthStart);

  const handleOAuthCallback: RequestHandler = asyncRoute(async (req, res) => {
    const ip = getClientIp(req);
    const rl = rateLimiter.consume(`oauth-cb:${ip}`, authRateLimit * 2, 60_000);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: 'Too many OAuth callback attempts.' });
      return;
    }

    const provider = String(req.params.provider).toLowerCase() as OAuthProviderName;
    const code = String(req.body?.code ?? req.query?.code ?? '');
    const state = String(req.body?.state ?? req.query?.state ?? '');
    const redirectUri = String(req.body?.redirectUri ?? req.query?.redirectUri ?? '');
    const codeVerifier = typeof req.body?.codeVerifier === 'string' ? req.body.codeVerifier : undefined;
    const mockProfile =
      req.body?.mockProfile && typeof req.body.mockProfile === 'object'
        ? req.body.mockProfile
        : req.query?.email
          ? {
              email: String(req.query.email),
              name: String(req.query.name ?? ''),
              sub: req.query.sub ? String(req.query.sub) : undefined,
            }
          : undefined;

    try {
      const stateCookie = parseCookies(req.headers.cookie)[OAUTH_STATE_COOKIE] ?? '';
      if (!state || !stateCookie || !timingSafeEqualStr(stateCookie, state)) {
        throw new HttpError(400, 'OAuth state does not match the browser that started the flow.');
      }

      const session = loadSession(req);
      const result = await completeOAuthFlow(db, provider, {
        code,
        state,
        redirectUri,
        codeVerifier,
        currentUserId: session?.user.id,
        mockProfile,
      });

      issueSession(req, res, result.user.id, result.company.id);
      clearOAuthStateCookie(req, res);

      recordAuditLog(db, {
        companyId: result.company.id,
        actorUserId: result.user.id,
        actorName: result.user.fullName,
        actorRole: result.user.role,
        action: 'oauth_login',
        moduleKey: 'security',
        targetId: result.user.id,
        summary: `${result.user.fullName} signed in via ${provider} OAuth 2.0 (PKCE)`,
        ipAddress: ip,
      });

      if (req.method === 'GET') {
        res.redirect('/');
        return;
      }

      res.json({
        user: {
          ...result.user,
          allowedModules: gateLegacyModules(db, result.company.id, result.user.allowedModules),
        },
        company: result.company,
        isNewUser: result.isNewUser,
        linkedProvider: result.linkedProvider,
        unreadNotifications: result.unreadNotifications,
      });
    } catch (err) {
      clearOAuthStateCookie(req, res);
      if (req.method === 'GET') {
        const msg = (err as Error).message || 'OAuth authentication failed.';
        res.redirect(`/?view=login&error=${encodeURIComponent(msg)}`);
        return;
      }
      const status = err instanceof HttpError ? err.statusCode : 400;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.get('/api/auth/oauth/:provider/callback', handleOAuthCallback);
  app.post('/api/auth/oauth/:provider/callback', handleOAuthCallback);

  app.post('/api/auth/passkeys/register/options', requireAuth, requireFreshSession(10 * 60_000), (req, res) => {
    try {
      const rpId = getRpIdFromRequest(req);
      const origins = getExpectedWebAuthnOrigins(req);
      const deviceName = String(req.body?.deviceName ?? 'Passkey').trim() || 'Passkey';
      const options = createPasskeyRegistrationOptions(
        db,
        req.auth!.user,
        rpId,
        origins[0],
        deviceName
      );
      res.json(options);
    } catch (err) {
      const status = err instanceof HttpError ? err.statusCode : 400;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/auth/passkeys/register/verify', requireAuth, requireFreshSession(10 * 60_000), (req, res) => {
    try {
      const expectedOrigins = getExpectedWebAuthnOrigins(req);
      const passkey = verifyPasskeyRegistration(
        db,
        req.auth!.user,
        req.body ?? {},
        expectedOrigins
      );
      recordAuditLog(db, {
        companyId: req.auth!.company.id,
        actorUserId: req.auth!.user.id,
        actorName: req.auth!.user.fullName,
        actorRole: req.auth!.user.role,
        action: 'passkey_registered',
        moduleKey: 'security',
        targetId: passkey.id,
        summary: `Registered WebAuthn passkey "${passkey.deviceName}"`,
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ ok: true, passkey });
    } catch (err) {
      const status = err instanceof HttpError ? err.statusCode : 400;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/auth/passkeys/login/options', (req, res) => {
    const ip = getClientIp(req);
    const rl = rateLimiter.consume(`passkey-opt:${ip}`, authRateLimit * 2, 60_000);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: 'Too many passkey requests.' });
      return;
    }

    try {
      const rpId = getRpIdFromRequest(req);
      const email = typeof req.body?.email === 'string' ? req.body.email : undefined;
      const options = createPasskeyLoginOptions(db, email, rpId);
      res.json(options);
    } catch (err) {
      const status = err instanceof HttpError ? err.statusCode : 400;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/auth/passkeys/login/verify', (req, res) => {
    const ip = getClientIp(req);
    const rl = rateLimiter.consume(`passkey-verify:${ip}`, authRateLimit * 2, 60_000);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: 'Too many passkey sign-in attempts.' });
      return;
    }

    try {
      const expectedOrigins = getExpectedWebAuthnOrigins(req);
      const result = verifyPasskeyLogin(db, req.body ?? {}, expectedOrigins);
      if (emailVerificationRequired()) {
        const verified = db
          .prepare('SELECT email_verified_at FROM users WHERE id = ?')
          .get(result.user.id) as { email_verified_at?: string } | undefined;
        if (!verified?.email_verified_at) {
          res.status(403).json({
            error: 'Verify your email address before signing in. Check your inbox or request a new verification email.',
            code: 'email_unverified',
          });
          return;
        }
      }

      issueSession(req, res, result.user.id, result.company.id);

      recordAuditLog(db, {
        companyId: result.company.id,
        actorUserId: result.user.id,
        actorName: result.user.fullName,
        actorRole: result.user.role,
        action: 'passkey_login',
        moduleKey: 'security',
        targetId: result.passkeyId,
        summary: `${result.user.fullName} signed in with WebAuthn passkey`,
        ipAddress: ip,
      });

      res.json({
        user: {
          ...result.user,
          allowedModules: gateLegacyModules(db, result.company.id, result.user.allowedModules),
        },
        company: result.company,
        unreadNotifications: result.unreadNotifications,
      });
    } catch (err) {
      const status = err instanceof HttpError ? err.statusCode : 400;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.get('/api/auth/passkeys', requireAuth, (req, res) => {
    const data = listUserPasskeysAndProviders(db, req.auth!.user.id, req.auth!.company.id);
    res.json(data);
  });

  app.delete('/api/auth/passkeys/:id', requireAuth, requireFreshSession(10 * 60_000), (req, res) => {
    const passkeyId = String(req.params.id);
    const deleted = deleteUserPasskey(db, req.auth!.user.id, req.auth!.company.id, passkeyId);
    if (!deleted) {
      res.status(404).json({ error: 'Passkey not found.' });
      return;
    }
    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'passkey_revoked',
      moduleKey: 'security',
      targetId: passkeyId,
      summary: `Revoked passkey ${passkeyId}`,
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true });
  });

  // --- External Channel Connectors & Spam Guard Rules ---
  app.get('/api/integrations', requireAuth, (req, res) => {
    const connections = listIntegrationConnections(db, req.auth!.company.id);
    const spamRules = getTenantSpamRules(db, req.auth!.company.id);
    res.json({ connections, spamRules });
  });

  app.post('/api/integrations/:provider/connect', requireAuth, (req, res) => {
    if (!isInternalRole(req.auth!.user.role)) {
      res.status(403).json({ error: 'Internal role required to connect workspace channels.' });
      return;
    }
    try {
      const provider = String(req.params.provider).toLowerCase() as IntegrationProvider;
      const connection = upsertIntegrationConnection(db, req.auth!, {
        provider,
        accountIdentifier: String(req.body?.accountIdentifier ?? req.body?.email ?? req.body?.phone ?? ''),
        accessToken: typeof req.body?.accessToken === 'string' ? req.body.accessToken : undefined,
        refreshToken: typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined,
        expiresInSeconds:
          typeof req.body?.expiresInSeconds === 'number' ? req.body.expiresInSeconds : undefined,
        webhookSecret: typeof req.body?.webhookSecret === 'string' ? req.body.webhookSecret : undefined,
        webhookSubscriptionId:
          typeof req.body?.webhookSubscriptionId === 'string'
            ? req.body.webhookSubscriptionId
            : undefined,
      });

      recordAuditLog(db, {
        companyId: req.auth!.company.id,
        actorUserId: req.auth!.user.id,
        actorName: req.auth!.user.fullName,
        actorRole: req.auth!.user.role,
        action: 'integration_connected',
        moduleKey: 'crm',
        targetId: String(connection.id),
        summary: `Connected ${provider} channel (${connection.accountIdentifier})`,
        ipAddress: getClientIp(req),
      });

      res.status(201).json({ ok: true, connection });
    } catch (err) {
      const status = err instanceof HttpError ? err.statusCode : 400;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/integrations/:id/refresh', requireAuth, asyncRoute(async (req, res) => {
    if (!isInternalRole(req.auth!.user.role)) {
      res.status(403).json({ error: 'Internal role required.' });
      return;
    }
    try {
      const result = await getValidIntegrationAccessToken(
        db,
        String(req.params.id),
        req.auth!.company.id
      );
      res.json({
        ok: true,
        refreshed: result.refreshed,
        tokenExpiresAt: result.tokenExpiresAt,
        provider: result.provider,
        accountIdentifier: result.accountIdentifier,
      });
    } catch (err) {
      const status = err instanceof HttpError ? err.statusCode : 400;
      res.status(status).json({ error: (err as Error).message });
    }
  }));

  app.delete('/api/integrations/:id', requireAuth, (req, res) => {
    if (!isInternalRole(req.auth!.user.role)) {
      res.status(403).json({ error: 'Internal role required.' });
      return;
    }
    const id = String(req.params.id);
    const removed = disconnectIntegrationConnection(db, req.auth!.company.id, id);
    if (!removed) {
      res.status(404).json({ error: 'Integration connection not found.' });
      return;
    }
    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'integration_disconnected',
      moduleKey: 'crm',
      targetId: id,
      summary: `Disconnected external channel integration ${id}`,
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true });
  });

  app.get('/api/spam-rules', requireAuth, (req, res) => {
    const rules = getTenantSpamRules(db, req.auth!.company.id);
    res.json({ rules });
  });

  app.put('/api/spam-rules', requireAuth, requireManagerOrAdmin, (req, res) => {
    const updated = updateTenantSpamRules(db, req.auth!.company.id, {
      blockDisposable:
        typeof req.body?.blockDisposable === 'boolean' ? req.body.blockDisposable : undefined,
      blockPlusAliases:
        typeof req.body?.blockPlusAliases === 'boolean' ? req.body.blockPlusAliases : undefined,
      requireMxRecords:
        typeof req.body?.requireMxRecords === 'boolean' ? req.body.requireMxRecords : undefined,
      filterBulkHeaders:
        typeof req.body?.filterBulkHeaders === 'boolean' ? req.body.filterBulkHeaders : undefined,
      allowlistDomains: Array.isArray(req.body?.allowlistDomains)
        ? req.body.allowlistDomains
        : undefined,
      blocklistDomains: Array.isArray(req.body?.blocklistDomains)
        ? req.body.blocklistDomains
        : undefined,
    });
    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'spam_rules_updated',
      moduleKey: 'security',
      targetId: req.auth!.company.id,
      summary: `Updated tenant email & spam guard rules (allowlist: ${updated.allowlistDomains.length}, blocklist: ${updated.blocklistDomains.length})`,
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, rules: updated });
  });

  app.post('/api/spam-rules/sync-disposable', requireAuth, requireAdmin, asyncRoute(async (_req, res) => {
    const syncInfo = await syncDisposableEmailDomains();
    res.json({ ok: true, ...syncInfo });
  }));

  // --- Inbound Webhooks (Gmail Pub/Sub, Microsoft Graph Outlook) ---
  // Authenticated in-app simulation: no producer secret, tenant pinned to the session.
  app.post('/api/integrations/gmail/simulate', requireAuth, (req, res) => {
    if (!isInternalRole(req.auth!.user.role)) {
      res.status(403).json({ error: 'Internal role required to simulate inbound mail.' });
      return;
    }
    try {
      const result = handleGmailWebhook(db, req.body ?? {}, req.auth!.company.id);
      res.json(result);
    } catch (err) {
      const status = err instanceof HttpError ? err.statusCode : 400;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/webhooks/gmail', (req, res) => {
    const rl = rateLimiter.consume(`wh:gmail:${getClientIp(req)}`, 120, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Webhook rate limit exceeded.' });
      return;
    }

    // Producer authentication: Pub/Sub push must present the configured secret,
    // supplied in the push URL (?token=) or an explicit header.
    const producerSecret = process.env.GMAIL_WEBHOOK_SECRET?.trim();
    if (!producerSecret) {
      res.status(503).json({ error: 'Gmail webhook producer secret is not configured.' });
      return;
    }
    const suppliedSecret = String(
      req.query?.token ?? req.headers['x-ciphersuite-webhook-secret'] ?? ''
    );
    if (!suppliedSecret || !timingSafeEqualStr(suppliedSecret, producerSecret)) {
      res.status(401).json({ error: 'Invalid Gmail webhook producer credential.' });
      return;
    }

    try {
      const result = handleGmailWebhook(db, req.body ?? {});
      res.json(result);
    } catch (err) {
      const status = err instanceof HttpError ? err.statusCode : 400;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/webhooks/outlook', (req, res) => {
    const rl = rateLimiter.consume(`wh:outlook:${getClientIp(req)}`, 120, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Webhook rate limit exceeded.' });
      return;
    }
    try {
      const result = handleOutlookWebhook(
        db,
        (req.query ?? {}) as Record<string, unknown>,
        (req.body ?? {}) as Record<string, unknown>
      );
      if (result.isValidationHandshake && result.validationToken !== undefined) {
        res.status(200).type('text/plain').send(result.validationToken);
        return;
      }
      res.status(202).json(result);
    } catch (err) {
      const status = err instanceof HttpError ? err.statusCode : 400;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  // --- Omnichannel CRM Contact Timeline & Quick Reply ---
  app.get('/api/crm/contacts/:id/timeline', requireAuth, requireModule('crm'), (req, res) => {
    try {
      const data = getContactTimeline(db, req.auth!.company.id, String(req.params.id));
      res.json(data);
    } catch (err) {
      const status = err instanceof HttpError ? err.statusCode : 400;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post(
    '/api/crm/contacts/:id/send',
    requireAuth,
    requireModule('crm'),
    asyncRoute(async (req, res) => {
      try {
        const result = await sendContactCommunication(
          db,
          req.auth!,
          String(req.params.id),
          req.body ?? {}
        );
        recordAuditLog(db, {
          companyId: req.auth!.company.id,
          actorUserId: req.auth!.user.id,
          actorName: req.auth!.user.fullName,
          actorRole: req.auth!.user.role,
          action: 'communication_sent',
          moduleKey: 'crm',
          entityKey: 'communications',
          targetId: String(result.communication.id),
          summary: `Sent ${result.communication.channel} message via ${result.communication.provider} to ${result.communication.recipient}`,
          ipAddress: getClientIp(req),
        });
        res.status(201).json(result);
      } catch (err) {
        const status = err instanceof HttpError ? err.statusCode : 400;
        res.status(status).json({ error: (err as Error).message });
      }
    })
  );

  // --- Analytics, Search & Assistant ---
  app.get('/api/analytics', requireAuth, requireModule('analytics'), (req, res) => {
    const summary = getCompanyAnalytics(
      db,
      req.auth!.company.id,
      req.auth!.user.allowedModules
    );
    res.json(summary);
  });

  app.get('/api/search', requireAuth, (req, res) => {
    if (!isInternalRole(req.auth!.user.role)) {
      res.json({ results: [] });
      return;
    }
    const q = String(req.query.q ?? '');
    const results = searchCompanyRecords(
      db,
      req.auth!.company.id,
      req.auth!.user.allowedModules,
      q
    );
    res.json({ results });
  });

  app.post('/api/assistant/ask', requireAuth, requireModule('assistant'), asyncRoute(async (req, res) => {
    const rl = rateLimiter.consume(`ai:${req.auth!.user.id}`, aiRateLimit, 60_000);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: 'Assistant query rate limit reached. Wait briefly before retrying.' });
      return;
    }

    const { question } = req.body as { question?: string };
    if (!question?.trim()) {
      res.status(400).json({ error: 'Enter a question for the business assistant.' });
      return;
    }

    // Express 4 does not catch errors thrown in async routes; an uncaught one would stop the server.
    try {
      const summary = getCompanyAnalytics(
        db,
        req.auth!.company.id,
        req.auth!.user.allowedModules
      );
      const result = await answerExecutiveQuestion(question.trim(), summary);
      res.json({
        answer: result.answer,
        source: result.source,
        permittedModules: summary.permittedModules,
      });
    } catch (err) {
      console.error('Assistant request failed:', err);
      res.status(500).json({ error: 'The assistant could not answer right now. Try again.' });
    }
  }));

  registerTeamChat(app, db, requireAuth);

  // --- Notifications ---
  app.get('/api/notifications', requireAuth, (req, res) => {
    const rows = db
      .prepare(
        'SELECT * FROM notifications WHERE company_id = ? AND user_id = ? AND (module_key IN (SELECT value FROM json_each(?)) OR (module_key = \'chat\' AND EXISTS (SELECT 1 FROM users chat_user WHERE chat_user.id = notifications.user_id AND chat_user.company_id = notifications.company_id AND chat_user.role IN (\'admin\',\'manager\',\'staff\')))) ORDER BY created_at DESC LIMIT 30'
      )
      .all(req.auth!.company.id, req.auth!.user.id, JSON.stringify(req.auth!.user.allowedModules)) as Array<Record<string, unknown>>;
    const unread = db.prepare(`SELECT COUNT(*) as count FROM notifications WHERE company_id = ? AND user_id = ? AND is_read = 0 AND (module_key IN (SELECT value FROM json_each(?)) OR (module_key = 'chat' AND EXISTS (SELECT 1 FROM users chat_user WHERE chat_user.id = notifications.user_id AND chat_user.company_id = notifications.company_id AND chat_user.role IN ('admin','manager','staff'))))`).get(req.auth!.company.id, req.auth!.user.id, JSON.stringify(req.auth!.user.allowedModules)) as {count:number};
    res.json({
      unreadCount: unread.count,
      notifications: rows.map((r) => ({
        id: r.id,
        companyId: r.company_id,
        userId: r.user_id,
        title: r.title,
        message: r.message,
        moduleKey: r.module_key,
        isRead: Boolean(r.is_read),
        createdAt: r.created_at,
        chatRoomId: r.chat_room_id,
        chatMessageId: r.chat_message_id,
      })),
    });
  });

  app.post('/api/notifications/:id/read', requireAuth, (req, res) => {
    db.prepare(
      'UPDATE notifications SET is_read = 1 WHERE id = ? AND company_id = ? AND user_id = ?'
    ).run(String(req.params.id), req.auth!.company.id, req.auth!.user.id);
    res.json({ ok: true });
  });

  app.post('/api/notifications/read-all', requireAuth, (req, res) => {
    db.prepare(
      'UPDATE notifications SET is_read = 1 WHERE company_id = ? AND user_id = ?'
    ).run(req.auth!.company.id, req.auth!.user.id);
    res.json({ ok: true });
  });

  // --- Security Audit Log (Admin only, company-scoped) ---
  app.get('/api/audit-logs', requireAuth, requireAdmin, requirePlatformSecurity, (req, res) => {
    const moduleFilter = String(req.query.module ?? 'all');
    const logs = getCompanyAuditLogs(db, req.auth!.company.id, 100, moduleFilter);
    res.json({ logs });
  });

  // --- Export Cryptographic Audit Ledger (CSV) ---
  app.get('/api/audit-logs/export', requireAuth, requireAdmin, (req, res) => {
    const moduleFilter = String(req.query.module ?? 'all');
    const logs = getCompanyAuditLogs(db, req.auth!.company.id, 500, moduleFilter);

    const headers = [
      'Log ID',
      'Timestamp (UTC)',
      'Actor Name',
      'Actor Role',
      'Module',
      'Action',
      'Target ID',
      'Summary',
      'IP Address',
      'Cryptographic HMAC Seal',
    ];

    const secret = process.env.AI_SEAL_SECRET || 'ciphersuite-audit-seal-key-default-256';

    const escapeCsv = (val: unknown): string => {
      let str = String(val ?? '');
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      return `"${str.replace(/"/g, '""')}"`;
    };

    const rows = logs.map((log) => {
      const payloadDigest = sha256Hex(`${log.id}|${log.createdAt}|${log.actorUserId}|${log.action}|${log.moduleKey}|${log.targetId}`);
      const seal = crypto.createHmac('sha256', secret).update(payloadDigest).digest('hex');

      return [
        escapeCsv(log.id),
        escapeCsv(log.createdAt),
        escapeCsv(log.actorName),
        escapeCsv(log.actorRole),
        escapeCsv(log.moduleKey),
        escapeCsv(log.action),
        escapeCsv(log.targetId),
        escapeCsv(log.summary),
        escapeCsv(log.ipAddress),
        escapeCsv(`hmac-sha256:${seal}`),
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\r\n');
    const filename = `ciphersuite-audit-ledger-${req.auth!.company.slug}-${new Date().toISOString().slice(0, 10)}.csv`;

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'export_audit_ledger',
      moduleKey: 'assistant',
      summary: `Exported ${logs.length} cryptographically sealed audit ledger records as CSV`,
      ipAddress: getClientIp(req),
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csvContent);
  });

  // --- Team Management (Admin only) ---
  app.get('/api/team', requireAuth, requireAdmin, requirePlatformSecurity, (req, res) => {
    const rows = db
      .prepare(
        'SELECT id, company_id, email, full_name, role, allowed_modules, created_at FROM users WHERE company_id = ? ORDER BY created_at ASC'
      )
      .all(req.auth!.company.id) as Array<Record<string, string>>;

    res.json({
      members: rows.map((r) => ({
        id: r.id,
        companyId: r.company_id,
        email: r.email,
        fullName: r.full_name,
        role: r.role,
        allowedModules: JSON.parse(r.allowed_modules) as ModuleKey[],
        createdAt: r.created_at,
      })),
    });
  });

  app.post('/api/team', requireAuth, requireAdmin, requirePlatformSecurity, (req, res) => {
    const { fullName, email, password, role, allowedModules } = req.body as {
      fullName?: string;
      email?: string;
      password?: string;
      role?: UserRole;
      allowedModules?: ModuleKey[];
    };

    if (!fullName?.trim() || !email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Valid full name and email are required.' });
      return;
    }
    const pwErr = validatePasswordStrength(password ?? '');
    if (pwErr) {
      res.status(400).json({ error: pwErr });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = db
      .prepare('SELECT id FROM users WHERE lower(email) = ?')
      .get(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'Email is already registered.' });
      return;
    }

    const ALL_ROLES: UserRole[] = [
      'admin',
      'manager',
      'staff',
      'broker',
      'buyer',
      'site_engineer',
      'vendor_subcontractor',
      'architect_consultant',
    ];
    const validRole: UserRole =
      role && ALL_ROLES.includes(role) ? role : 'staff';
    const validModules = Array.isArray(allowedModules)
      ? allowedModules.filter((m) => ALL_MODULE_KEYS.includes(m))
      : (['analytics', 'assistant'] as ModuleKey[]);

    const id = createId('usr');
    const now = new Date().toISOString();

    db.prepare(
      'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      id,
      req.auth!.company.id,
      normalizedEmail,
      hashPassword(password!),
      fullName.trim(),
      validRole,
      JSON.stringify(validModules),
      now
    );

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'team_member_created',
      moduleKey: 'team',
      targetId: id,
      summary: `Provisioned ${fullName.trim()} (${validRole}) with ${validModules.length} modules`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      member: {
        id,
        companyId: req.auth!.company.id,
        email: normalizedEmail,
        fullName: fullName.trim(),
        role: validRole,
        allowedModules: validModules,
        createdAt: now,
      },
    });
  });

  app.put('/api/team/:id', requireAuth, requireAdmin, requirePlatformSecurity, (req, res) => {
    const targetId = String(req.params.id);
    const existing = db
      .prepare('SELECT id, full_name, role FROM users WHERE id = ? AND company_id = ?')
      .get(targetId, req.auth!.company.id) as
      | { id: string; full_name: string; role: UserRole }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Team member not found in your company.' });
      return;
    }

    const { role, allowedModules } = req.body as {
      role?: UserRole;
      allowedModules?: ModuleKey[];
    };
    const ALL_ROLES: UserRole[] = [
      'admin',
      'manager',
      'staff',
      'broker',
      'buyer',
      'site_engineer',
      'vendor_subcontractor',
      'architect_consultant',
    ];
    const validRole: UserRole =
      role && ALL_ROLES.includes(role) ? role : 'staff';

    // Prevent removing the last admin in a company
    if (existing.role === 'admin' && validRole !== 'admin') {
      const adminCount = db
        .prepare("SELECT COUNT(*) as c FROM users WHERE company_id = ? AND role = 'admin'")
        .get(req.auth!.company.id) as { c: number };
      if (adminCount.c <= 1) {
        res.status(400).json({ error: 'Cannot demote the last remaining company administrator.' });
        return;
      }
    }

    const validModules = Array.isArray(allowedModules)
      ? allowedModules.filter((m) => ALL_MODULE_KEYS.includes(m))
      : [];

    db.prepare(
      'UPDATE users SET role = ?, allowed_modules = ? WHERE id = ? AND company_id = ?'
    ).run(validRole, JSON.stringify(validModules), targetId, req.auth!.company.id);

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'team_access_updated',
      moduleKey: 'team',
      targetId,
      summary: `Updated ${existing.full_name} to ${validRole} (${validModules.length} modules)`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  });

  app.delete('/api/team/:id', requireAuth, requireAdmin, requirePlatformSecurity, (req, res) => {
    const targetId = String(req.params.id);
    if (targetId === req.auth!.user.id) {
      res.status(400).json({ error: 'You cannot remove your own active admin account.' });
      return;
    }
    const existing = db
      .prepare('SELECT id, full_name, role FROM users WHERE id = ? AND company_id = ?')
      .get(targetId, req.auth!.company.id) as
      | { id: string; full_name: string; role: UserRole }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Team member not found.' });
      return;
    }
    if (existing.role === 'admin') {
      const adminCount = db
        .prepare("SELECT COUNT(*) as c FROM users WHERE company_id = ? AND role = 'admin'")
        .get(req.auth!.company.id) as { c: number };
      if (adminCount.c <= 1) {
        res.status(400).json({ error: 'Cannot remove the last remaining company administrator.' });
        return;
      }
    }

    db.prepare('DELETE FROM users WHERE id = ? AND company_id = ?').run(
      targetId,
      req.auth!.company.id
    );

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'team_member_removed',
      moduleKey: 'team',
      targetId,
      summary: `Removed team member ${existing.full_name}`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  });

  // --- Workflow Automation Rules ---
  app.get('/api/automation/rules', requireAuth, requireModule('automation'), (req, res) => {
    const rules = db
      .prepare('SELECT * FROM auto_rules WHERE company_id = ? ORDER BY name ASC')
      .all(req.auth!.company.id);
    res.json({ rules });
  });

  app.post('/api/automation/rules', requireAuth, requireModule('automation'), (req, res) => {
    const { name, trigger_event, action_type, target_label } = req.body as {
      name?: string;
      trigger_event?: string;
      action_type?: string;
      target_label?: string;
    };
    if (!name?.trim() || !trigger_event || !action_type || !target_label?.trim()) {
      res.status(400).json({ error: 'All automation rule fields are required.' });
      return;
    }
    const id = createId('rule');
    db.prepare(
      'INSERT INTO auto_rules (id, company_id, name, trigger_event, action_type, target_label, enabled) VALUES (?, ?, ?, ?, ?, ?, 1)'
    ).run(id, req.auth!.company.id, name.trim(), trigger_event, action_type, target_label.trim());

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'automation_rule_created',
      moduleKey: 'automation',
      targetId: id,
      summary: `Created automation rule "${name.trim()}" (${trigger_event})`,
      ipAddress: getClientIp(req),
    });

    const rule = db
      .prepare('SELECT * FROM auto_rules WHERE id = ? AND company_id = ?')
      .get(id, req.auth!.company.id);
    res.status(201).json({ rule });
  });

  app.put('/api/automation/rules/:id', requireAuth, requireModule('automation'), (req, res) => {
    const { enabled } = req.body as { enabled?: boolean };
    const result = db
      .prepare('UPDATE auto_rules SET enabled = ? WHERE id = ? AND company_id = ?')
      .run(enabled ? 1 : 0, String(req.params.id), req.auth!.company.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Rule not found.' });
      return;
    }
    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'automation_rule_toggled',
      moduleKey: 'automation',
      targetId: String(req.params.id),
      summary: `${enabled ? 'Enabled' : 'Paused'} automation rule ${String(req.params.id)}`,
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true });
  });

  app.delete(
    '/api/automation/rules/:id',
    requireAuth,
    requireModule('automation'),
    requireManagerOrAdmin,
    (req, res) => {
      const result = db
        .prepare('DELETE FROM auto_rules WHERE id = ? AND company_id = ?')
        .run(String(req.params.id), req.auth!.company.id);
      if (result.changes === 0) {
        res.status(404).json({ error: 'Rule not found.' });
        return;
      }
      recordAuditLog(db, {
        companyId: req.auth!.company.id,
        actorUserId: req.auth!.user.id,
        actorName: req.auth!.user.fullName,
        actorRole: req.auth!.user.role,
        action: 'automation_rule_deleted',
        moduleKey: 'automation',
        targetId: String(req.params.id),
        summary: `Deleted automation rule ${String(req.params.id)}`,
        ipAddress: getClientIp(req),
      });
      res.json({ ok: true });
    }
  );

  // --- Special Domain Endpoints ---
  app.post(
    '/api/recruitment/candidates/:id/hire',
    requireAuth,
    requireModule('recruitment'),
    (req, res) => {
      try {
        const hireError = candidateHireAuthorizationError(db, req.auth!.user, req.auth!.company.id);
        if (hireError) {
          res.status(403).json({ error: hireError });
          return;
        }
        const result = hireCandidateToHr(
          db,
          req.auth!.company.id,
          String(req.params.id)
        );
        recordAuditLog(db, {
          companyId: req.auth!.company.id,
          actorUserId: req.auth!.user.id,
          actorName: req.auth!.user.fullName,
          actorRole: req.auth!.user.role,
          action: 'candidate_hired',
          moduleKey: 'recruitment',
          entityKey: 'candidates',
          targetId: String(req.params.id),
          summary: `Marked candidate ${String(result.candidate.full_name ?? req.params.id)} Hired (HR created: ${result.employeeCreated})`,
          ipAddress: getClientIp(req),
        });
        res.json(result);
      } catch (err) {
        res.status(404).json({ error: (err as Error).message });
      }
    }
  );

  app.get(
    '/api/support/tickets/:id/replies',
    requireAuth,
    requireModule('support'),
    (req, res) => {
      const ticket = db
        .prepare('SELECT id FROM sup_tickets WHERE id = ? AND company_id = ?')
        .get(String(req.params.id), req.auth!.company.id);
      if (!ticket) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }
      const replies = db
        .prepare(
          'SELECT * FROM sup_replies WHERE ticket_id = ? AND company_id = ? ORDER BY created_at ASC'
        )
        .all(String(req.params.id), req.auth!.company.id);
      res.json({ replies });
    }
  );

  app.post(
    '/api/support/tickets/:id/replies',
    requireAuth,
    requireModule('support'),
    (req, res) => {
      const { body } = req.body as { body?: string };
      if (!body?.trim()) {
        res.status(400).json({ error: 'Reply body cannot be empty.' });
        return;
      }
      const ticket = db
        .prepare('SELECT * FROM sup_tickets WHERE id = ? AND company_id = ?')
        .get(String(req.params.id), req.auth!.company.id) as
        | { id: string; ticket_code: string }
        | undefined;
      if (!ticket) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }

      const id = createId('rep');
      const now = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
      db.prepare(
        'INSERT INTO sup_replies (id, company_id, ticket_id, author_name, body, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(id, req.auth!.company.id, ticket.id, req.auth!.user.fullName, body.trim(), now);

      recordAuditLog(db, {
        companyId: req.auth!.company.id,
        actorUserId: req.auth!.user.id,
        actorName: req.auth!.user.fullName,
        actorRole: req.auth!.user.role,
        action: 'ticket_replied',
        moduleKey: 'support',
        entityKey: 'tickets',
        targetId: ticket.id,
        summary: `Posted reply on support ticket ${ticket.ticket_code}`,
        ipAddress: getClientIp(req),
      });

      const reply = db
        .prepare('SELECT * FROM sup_replies WHERE id = ? AND company_id = ?')
        .get(id, req.auth!.company.id);
      res.status(201).json({ reply });
    }
  );

  // --- Australian Accounting Bridge (GST / BAS Summary) ---
  app.get('/api/finance/accounting/gst-summary', requireAuth, (req, res) => {
    if (!req.auth!.user.allowedModules.includes('finance')) {
      res.status(403).json({ error: 'Access denied for finance module.' });
      return;
    }
    const summary = getGstBasSummary(db, req.auth!.company.id);
    res.json(summary);
  });

  // --- Australian Accounting Bridge (Xero CSV / MYOB JSON Export) ---
  app.get('/api/finance/accounting/export', requireAuth, (req, res) => {
    if (!req.auth!.user.allowedModules.includes('finance')) {
      res.status(403).json({ error: 'Access denied for finance module.' });
      return;
    }
    const format = req.query.format === 'myob' ? 'myob' : 'xero';
    const exported = generateAccountingExport(db, req.auth!.company.id, format);

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'export_accounting_ledger',
      moduleKey: 'finance',
      entityKey: 'invoices',
      summary: `Exported ${format.toUpperCase()} accounting ledger format`,
      ipAddress: getClientIp(req),
    });

    res.setHeader('Content-Type', exported.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
    res.send(exported.content);
  });

  // --- Magic-Link Client Portal Token Generation (Requires Auth) ---
  app.post('/api/portal/generate-token', requireAuth, (req, res) => {
    const { resourceType, resourceId, clientEmail, expiresInHours = 72 } = (req.body ?? {}) as {
      resourceType?: string;
      resourceId?: string;
      clientEmail?: string;
      expiresInHours?: number;
    };
    if (!resourceType || !resourceId || !clientEmail) {
      res.status(400).json({ error: 'resourceType, resourceId, and clientEmail are required.' });
      return;
    }
    if (!isInternalRole(req.auth!.user.role)) {
      res.status(403).json({ error: 'Internal role required to issue client portal links.' });
      return;
    }

    const portalResources: Record<string, { module: 'finance' | 'projects' | 'support'; table: string }> = {
      invoice: { module: 'finance', table: 'fin_invoices' },
      project: { module: 'projects', table: 'proj_projects' },
      ticket: { module: 'support', table: 'sup_tickets' },
    };
    const target = portalResources[String(resourceType)];
    if (!target) {
      res.status(400).json({ error: 'resourceType must be invoice, project, or ticket.' });
      return;
    }
    if (!req.auth!.user.allowedModules.includes(target.module)) {
      res.status(403).json({ error: `Access denied for module ${target.module}.` });
      return;
    }
    const resourceExists = db
      .prepare(`SELECT 1 FROM ${target.table} WHERE id = ? AND company_id = ?`)
      .get(String(resourceId), req.auth!.company.id);
    if (!resourceExists) {
      res.status(404).json({ error: 'Linked resource not found in your company.' });
      return;
    }

    const hours = Number(expiresInHours);
    if (!Number.isFinite(hours) || hours < 1 || hours > 720) {
      res.status(400).json({ error: 'expiresInHours must be between 1 and 720.' });
      return;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const id = createId('tok');
    const expiresAt = new Date(Date.now() + hours * 3600_000).toISOString();

    db.prepare(`
      INSERT INTO client_portal_tokens (id, company_id, token_hash, resource_type, resource_id, client_email, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.auth!.company.id, tokenHash, resourceType, String(resourceId), String(clientEmail), expiresAt, new Date().toISOString());

    res.status(201).json({
      portalUrl: `/portal/${rawToken}`,
      token: rawToken,
      expiresAt,
    });
  });

  // --- Public Magic-Link Client Portal Access (No Seat Required) ---
  app.get('/api/portal/view/:token', (req, res) => {
    const rawToken = String(req.params.token);
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const nowIso = new Date().toISOString();
    const tokenRecord = db
      .prepare('SELECT * FROM client_portal_tokens WHERE token_hash = ? AND expires_at > ?')
      .get(tokenHash, nowIso) as { company_id: string; resource_type: string; resource_id: string; client_email: string } | undefined;

    if (!tokenRecord) {
      res.status(404).json({ error: 'Invalid or expired client portal link.' });
      return;
    }

    const company = db
      .prepare('SELECT id, name, slug FROM companies WHERE id = ?')
      .get(tokenRecord.company_id) as { id: string; name: string; slug: string };

    let resourceData: unknown = null;
    if (tokenRecord.resource_type === 'invoice') {
      resourceData = db
        .prepare('SELECT id, invoice_number, client_name, net_amount, tax_amount, total_amount, due_date, status FROM fin_invoices WHERE id = ? AND company_id = ?')
        .get(tokenRecord.resource_id, tokenRecord.company_id);
    } else if (tokenRecord.resource_type === 'project') {
      resourceData = db
        .prepare('SELECT id, code, name, lead_name, due_date, status FROM proj_projects WHERE id = ? AND company_id = ?')
        .get(tokenRecord.resource_id, tokenRecord.company_id);
    } else if (tokenRecord.resource_type === 'ticket') {
      resourceData = db
        .prepare('SELECT id, ticket_code, subject, customer_name, priority, status FROM sup_tickets WHERE id = ? AND company_id = ?')
        .get(tokenRecord.resource_id, tokenRecord.company_id);
    }

    if (!resourceData) {
      res.status(404).json({ error: 'Linked resource not found or access revoked.' });
      return;
    }

    res.json({
      company: { name: company.name },
      resourceType: tokenRecord.resource_type,
      resource: resourceData,
      clientEmail: tokenRecord.client_email,
    });
  });

  // --- Zero-Hallucination AI Citation Engine ---
  app.post('/api/ai/query', requireAuth, async (req, res) => {
    const { prompt, allowCloudAi = false } = (req.body ?? {}) as { prompt?: string; allowCloudAi?: boolean };
    if (!prompt || String(prompt).trim() === '') {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    // Zero-Trust Guard: Cloud AI reasoning is restricted to administrator roles
    const canUseCloudAi = Boolean(allowCloudAi) && req.auth!.user.role === 'admin';

    const aiResult = await processZeroHallucinationQuery(
      db,
      req.auth!.user,
      req.auth!.company.id,
      String(prompt).trim(),
      { allowCloudAi: canUseCloudAi }
    );

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'ai_query',
      moduleKey: 'assistant',
      summary: `AI Query evaluated via ${aiResult.route} route (${aiResult.model_used})`,
      ipAddress: getClientIp(req),
    });

    res.json(aiResult);
  });

  // --- Autonomous AI Execution Engine ---
  app.post('/api/ai/assist', requireAuth, asyncRoute(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rl = rateLimiter.consume(`ai:assist:${req.auth!.user.id}`, aiRateLimit, 60_000);
    if (!rl.allowed) { res.setHeader('Retry-After','60'); res.status(429).json({error:'Assistant rate limit exceeded. Please wait.'}); return; }
    const key=req.headers['x-idempotency-key'];
    if(typeof key!=='string' || !req.body || typeof req.body!=='object' || Array.isArray(req.body)) {
      res.status(400).json({error:'Provide a prompt and X-Idempotency-Key.'}); return;
    }
    try { res.json(await runWorkbenchTurn(db,req.auth!.user,req.body,key)); }
    catch(error) {
      if(error instanceof PolicyGateError || error instanceof IdempotencyError) {res.status(error.statusCode).json({error:error.message});return;}
      res.status(500).json({error:'The assistant request could not be completed. Retry with the same request key to check its status.'});
    }
  }));
  app.post('/api/ai/route', requireAuth, (req, res) => {
    try { res.json(routeConversation(db,req.auth!.user,req.body?.prompt)); }
    catch(error) {
      if(error instanceof PolicyGateError) {res.status(error.statusCode).json({error:error.message});return;}
      res.status(500).json({error:'Could not route this request.'});
    }
  });
  app.get('/api/ai/context', requireAuth, (req, res) => {
    res.json(readBusinessConfiguration(db, req.auth!.user));
  });
  app.put('/api/ai/context', requireAuth, requireAdmin, (req, res) => {
    try {
      res.json(writeBusinessConfiguration(db, req.auth!.user, req.body));
    } catch (error) {
      if (error instanceof PolicyGateError) { res.status(error.statusCode).json({ error: error.message }); return; }
      throw error;
    }
  });
  const canReadAiArtifact = (user: UserProfile, plan: ExecutionPlan): boolean => {
    if (plan.metadata.requestedByUserId !== user.id || plan.steps.some(step => !user.allowedModules.includes(step.moduleKey))) return false;
    if (plan.context) {
      const configuration = readBusinessConfiguration(db,user);
      if (!configuration.settings || plan.steps.some(step => !configuration.settings!.unlockedDepartments.includes(step.moduleKey))) return false;
    }
    return true;
  };
  app.post('/api/ai/execute', requireAuth, asyncRoute(async (req, res) => {
    const rl = rateLimiter.consume(`ai:exec:${req.auth!.user.id}`, aiRateLimit, 60_000);
    if (!rl.allowed) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({ error: 'AI execution rate limit exceeded. Please wait.' });
      return;
    }

    const body = req.body ?? {};
    if (typeof body !== 'object' || Array.isArray(body) || typeof body.prompt !== 'string' || body.prompt.length > 4000 ||
      typeof body.activeDepartment !== 'string' || ('dryRun' in body && typeof body.dryRun !== 'boolean')) {
      res.status(400).json({ error: 'Provide a prompt and an active department.' });
      return;
    }
    if (Object.keys(body).some(key => !['prompt','activeDepartment','dialogueId','revision','answers','dryRun'].includes(key))) {
      res.status(400).json({ error: 'Unknown execution request field. Tenant, role and business scope are resolved from your session.' });
      return;
    }

    const headerKey = req.headers['x-idempotency-key'];
    if (typeof headerKey !== 'string' || !/^[A-Za-z0-9_.:-]{8,160}$/.test(headerKey)) {
      res.status(400).json({ error: 'A valid X-Idempotency-Key header is required.' });
      return;
    }
    try {
      // Scan all request-controlled material before even persisting dialogue turns.
      await scanWithSkillSpector({ prompt: body.prompt, answers: body.answers ?? {} });
      const groundedAnswers = await extractGroundedSlots(db, req.auth!.user, { ...body, idempotencyKey: headerKey } as DialogueRequest);
      const response = processDialogue(db, req.auth!.user, {
        ...body, answers: { ...groundedAnswers, ...(body.answers ?? {}) }, idempotencyKey: headerKey,
      } as DialogueRequest);
      response.dialogue.hints = rankRememberedHints(db, response.dialogue);
      if (response.dialogue.status !== 'READY' || !response.plan) {
        res.json({ dialogue: response.dialogue });
        return;
      }
      const result = await executeReadyDialogue(db, req.auth!.user, response.dialogue, response.plan, {
        dryRun: body.dryRun === true, ipAddress: getClientIp(req),
      });

      if (result.cached) {
        res.setHeader('X-Idempotency-Cache', 'HIT');
      }

      if (!result.success) {
        res.status(500).json({
          error: result.error || 'Execution failed and was rolled back.',
          receipt: result.receipt,
        });
        return;
      }

      res.json({ dialogue: response.dialogue, receipt: result.receipt, cached: result.cached ?? false });
    } catch (err) {
      if (err instanceof PolicyGateError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      if (err instanceof IdempotencyError) {
        if (err.statusCode === 409) {
          res.setHeader('Retry-After', '3');
        }
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: (err as Error).message });
    }
  }));

  app.get('/api/ai/proofs/:receiptId', requireAuth, (req, res) => {
    const receiptId = String(req.params.receiptId);
    const companyId = req.auth!.company.id;

    const row = db
      .prepare('SELECT receipt_json FROM ai_proof_receipts WHERE id = ? AND company_id = ?')
      .get(receiptId, companyId) as { receipt_json: string } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Proof receipt not found in your company.' });
      return;
    }

    const receipt = JSON.parse(row.receipt_json) as ProofReceipt;
    if (receipt.actorUserId !== req.auth!.user.id || receipt.stepProofs.some(step => !req.auth!.user.allowedModules.includes(step.moduleKey))) {
      res.status(404).json({ error: 'Proof receipt not found in your account.' });
      return;
    }
    const planRow = db
      .prepare('SELECT plan_json FROM ai_execution_plans WHERE id = ? AND company_id = ?')
      .get(receipt.executionId, companyId) as { plan_json: string } | undefined;

    const planHash = planRow ? calculatePlanHash(JSON.parse(planRow.plan_json)) : '';
    if (!planRow || !canReadAiArtifact(req.auth!.user, JSON.parse(planRow.plan_json))) {
      res.status(404).json({ error: 'Proof receipt not found in your account.' });
      return;
    }
    const companySigningKey = getCompanyPublicSigningKey(db, companyId);
    const verified =
      verifyProofReceipt(receipt, planHash) &&
      (!receipt.policySnapshot ||
        verifyPolicySnapshot(receipt.policySnapshot, {
          db,
          expectedPublicKeyPem: companySigningKey?.publicKeyPem,
        }));

    res.json({ receipt, verified });
  });

  app.get('/api/ai/executions/:executionId', requireAuth, (req, res) => {
    const executionId = String(req.params.executionId);
    const companyId = req.auth!.company.id;

    const execRow = db
      .prepare('SELECT * FROM ai_execution_plans WHERE id = ? AND company_id = ?')
      .get(executionId, companyId) as
      | {
          id: string;
          company_id: string;
          user_id: string;
          idempotency_key: string;
          prompt: string;
          status: string;
          plan_json: string;
          error_message: string | null;
          created_at: string;
          completed_at: string | null;
        }
      | undefined;

    if (!execRow || execRow.user_id !== req.auth!.user.id || !canReadAiArtifact(req.auth!.user, JSON.parse(execRow.plan_json))) {
      res.status(404).json({ error: 'Execution record not found in your company.' });
      return;
    }

    const receiptRow = db
      .prepare(
        'SELECT receipt_json FROM ai_proof_receipts WHERE execution_id = ? AND company_id = ?'
      )
      .get(executionId, companyId) as { receipt_json: string } | undefined;

    res.json({
      execution: {
        id: execRow.id,
        companyId: execRow.company_id,
        userId: execRow.user_id,
        idempotencyKey: execRow.idempotency_key,
        prompt: execRow.prompt,
        status: execRow.status,
        errorMessage: execRow.error_message,
        createdAt: execRow.created_at,
        completedAt: execRow.completed_at,
        plan: JSON.parse(execRow.plan_json),
      },
      receipt: receiptRow ? JSON.parse(receiptRow.receipt_json) : null,
    });
  });

  // --- Stateless, Zero-Data-Retention AI Orchestrator Endpoints ---
  app.get('/api/ai/tools', requireAuth, (req, res) => {
    res.setHeader('X-Conversation-History', 'tool-outputs-and-assistant-text-stripped');
    res.setHeader('X-Ephemeral-Context', 'true');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');

    const tools = getFilteredToolRegistry(req.auth!.user);
    res.json({
      role: req.auth!.user.role,
      allowedModules: req.auth!.user.allowedModules,
      toolsCount: tools.length,
      tools,
    });
  });

  app.post('/api/ai/chat', requireAuth, asyncRoute(async (req, res) => {
    res.setHeader('X-Conversation-History', 'tool-outputs-and-assistant-text-stripped');
    res.setHeader('X-Ephemeral-Context', 'true');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');

    const body = req.body || {};
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : typeof body.message === 'string' ? body.message.trim() : '';
    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const rawHistory = Array.isArray(body.messages) ? (body.messages as ChatMessage[]) : [];
    const confirmed = Boolean(body.confirmed);
    const hitlMode = evidenceFlags.aiReceiptsEnabled ? 'strict' : (req.body?.hitlMode ?? 'strict');
    const preferredEngine = req.body?.preferredEngine ?? 'auto';

    const result = await runDeterministicPipeline(
      db,
      req.auth!.user,
      req.auth!.company,
      rawHistory,
      prompt,
      { confirmed, hitlMode, preferredEngine }
    );

    let receipt: ProofReceipt | undefined;
    const successfulMutations = result.tool_calls_executed.filter(
      (c) =>
        c.result.success &&
        !c.name.includes('_list_') &&
        !c.name.includes('_get_') &&
        !c.name.startsWith('analytics_') &&
        !c.name.startsWith('audit_') &&
        !c.name.startsWith('business_')
    );

    if (successfulMutations.length > 0) {
      const existingSnapshot = successfulMutations
        .map((m) => m.result.policySnapshot)
        .find((s): s is NonNullable<typeof s> => Boolean(s));
      const executionId = createId('exec');
      const planHash = sha256Hex(prompt);
      const chatPolicySnapshot = evidenceFlags.aiReceiptsEnabled
        ? existingSnapshot ??
          createSignedPolicySnapshot(db, {
            companyId: req.auth!.company.id,
            user: req.auth!.user,
            allowedTools: successfulMutations.map((m) => m.name),
            maxSteps: Math.max(1, successfulMutations.length),
            requiresHumanApproval: true,
          })
        : undefined;

      const stepTimestamp = new Date().toISOString();
      const stepProofs: StepProof[] = successfulMutations.map((call, idx) => {
        const parts = call.name.split('_');
        const modKey = (parts[0] || 'assistant') as ModuleKey;
        const action = parts[1] || 'create';
        const entityKey = parts.slice(2).join('_') || parts[1] || 'record';
        const targetId = String(
          (call.result.data as Record<string, unknown>)?.id ||
          (call.result.data as Record<string, unknown>)?.sku ||
          (call.result.data as Record<string, unknown>)?.invoice_number ||
          (call.arguments as Record<string, unknown>)?.id ||
          (call.arguments as Record<string, unknown>)?.sku ||
          createId('rec')
        );

        return {
          stepId: `step-${idx + 1}`,
          moduleKey: modKey,
          entityKey,
          action,
          targetId,
          targetTable: getEntityTableName(modKey, entityKey) || `tbl_${modKey}`,
          beforeHash: sha256Hex(canonicalJson({ state: 'uncommitted' })),
          afterHash: sha256Hex(canonicalJson(call.result.data ?? call.arguments)),
          diff: [{ op: 'add', path: `/${entityKey}/${targetId}`, newValue: call.result.data ?? call.arguments }],
          durationMs: 45,
          timestamp: stepTimestamp,
          ...(chatPolicySnapshot ? { policySnapshotHash: chatPolicySnapshot.snapshotHash } : {}),
        };
      });

      db.exec('SAVEPOINT sp_ai_chat_receipt');
      try {
        const chatPolicyExtras = chatPolicySnapshot
          ? (() => {
              const proofLinks = recordAiPlanExecutionProofs(db, {
                companyId: req.auth!.company.id,
                user: req.auth!.user,
                planId: executionId,
                prompt,
                planHash,
                status: 'COMPLETED',
                stepProofs,
                policySnapshot: chatPolicySnapshot,
                executionEngine: result.engineUsed,
              });
              return { policySnapshot: chatPolicySnapshot, ...proofLinks };
            })()
          : {};

        receipt = createAndSealReceipt({
          executionId,
          idempotencyKey: createId('idmp'),
          status: 'COMPLETED',
          prompt,
          companyId: req.auth!.company.id,
          actorUserId: req.auth!.user.id,
          actorName: req.auth!.user.fullName,
          planHash,
          totalDurationMs: 85,
          stepProofs,
          ...chatPolicyExtras,
        });

        linkReceiptToAuditLog(db, receipt, req.auth!.user.role, getClientIp(req));
        db.exec('RELEASE sp_ai_chat_receipt');
      } catch (err) {
        db.exec('ROLLBACK TO sp_ai_chat_receipt');
        db.exec('RELEASE sp_ai_chat_receipt');
        throw err;
      }
    }

    res.json({
      answer: result.answer,
      toolCallsExecuted: result.tool_calls_executed,
      tool_calls_executed: result.tool_calls_executed,
      availableToolsCount: result.available_tools_count,
      ephemeralContextEnforced: result.ephemeral_context_enforced,
      receipt,
      pipelineTrace: result.pipelineTrace,
      hitlCheckpoint: result.hitlCheckpoint,
      engineUsed: result.engineUsed,
      costUsd: 0,
      latencyMs: result.latencyMs,
    });
  }));

  // --- $0 Deterministic AI Orchestration Pipeline Status & Export ---
  app.get('/api/ai/pipeline/status', requireAuth, (_req, res) => {
    res.json({
      costPerQueryUsd: 0,
      maxLoopDepth: 1,
      runawayLoopsPossible: false,
      hitlDefaultMode: 'strict',
      engines: {
        deterministicGraph: {
          status: 'active',
          avgLatencyMs: 5,
        },
        ollamaLocal: {
          url: process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
          model: process.env.OLLAMA_MODEL || 'qwen2.5-coder:7b',
        },
        geminiFreeTier: {
          configured: Boolean(process.env.GEMINI_API_KEY),
          model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
        },
      },
    });
  });

  app.get('/api/ai/pipeline/export', requireAuth, (req, res) => {
    const format = String(req.query.format || '').toLowerCase();
    const company = req.auth!.company;
    const vertical = company.industryVertical || (company as any).industry_vertical || 'general';
    const currency = (company.currency as string) || 'USD';

    if (format === 'langgraph') {
      const script = generateLangGraphPythonScript(company.name, vertical, currency);
      res.setHeader('Content-Type', 'text/x-python');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="ciphersuite_langgraph_${company.slug || 'export'}.py"`
      );
      res.send(script);
      return;
    }

    if (format === 'n8n') {
      const workflow = generateN8nWorkflowJson(company.name, vertical, currency);
      res.setHeader('Content-Type', 'application/json');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="ciphersuite_n8n_${company.slug || 'export'}.json"`
      );
      res.send(JSON.stringify(workflow, null, 2));
      return;
    }

    res.status(400).json({ error: 'Invalid format query. Must be "langgraph" or "n8n".' });
  });

  // --- Automated Executive Briefing Engine ---
  app.get('/api/analytics/executive-brief', requireAuth, (req, res) => {
    if (!isInternalRole(req.auth!.user.role)) {
      res.status(403).json({ error: 'Access denied: external roles cannot view executive briefs.' });
      return;
    }
    const brief = getBusinessBrief(db, req.auth!.user, req.auth!.company.id);
    const analytics = getCompanyAnalytics(db, req.auth!.company.id, req.auth!.user.allowedModules);
    const formattedText = formatBusinessBrief(brief);

    res.json({
      companyName: req.auth!.company.name,
      asOf: brief.asOf,
      kpis: analytics.kpis,
      sections: brief.sections,
      briefingSummary: formattedText,
    });
  });

  // --- One-Click Sandbox Demo Data Seeder ---
  app.post('/api/company/seed-demo-data', requireAuth, requireAdmin, (req, res) => {
    const counts = seedCompanyDemoData(db, req.auth!.company.id, req.auth!.company.name);

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'seed_demo_data',
      moduleKey: 'assistant',
      summary: `Seeded ${Object.values(counts).reduce((a, b) => a + b, 0)} sandbox records across CRM, Finance, Inventory, HR, and Support`,
      ipAddress: getClientIp(req),
    });

    res.json({
      success: true,
      message: 'Sandbox demo data loaded successfully.',
      seededCounts: counts,
    });
  });

  // --- Obsidian + Graphify Tenant Brain Vault Export ---
  app.get('/api/automation/export-vault', requireAuth, (req, res) => {
    if (!req.auth!.user.allowedModules.includes('automation')) {
      res.status(403).json({ error: 'Access denied for automation module.' });
      return;
    }

    const isAdmin = req.auth!.user.role === 'admin';
    const vault = buildCompanyObsidianVault(
      db,
      req.auth!.company.id,
      req.auth!.user.allowedModules,
      isAdmin
    );

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'export_vault',
      moduleKey: 'automation',
      summary: 'Exported complete company brain as Obsidian Vault archive',
      ipAddress: getClientIp(req),
    });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${vault.filename}"`);
    res.send(vault.zipBuffer);
  });

  // =========================================================================
  // --- MULTI-VERTICAL EVOLUTION SUITE API (Real Estate & Construction) ---
  // =========================================================================

  // --- 1. Vertical Provisioning & Customisation Endpoints ---

  app.get('/api/verticals/config', requireAuth, (req, res) => {
    const company = db
      .prepare('SELECT industry_vertical, currency, terminology_map, custom_fields_schema FROM companies WHERE id = ?')
      .get(req.auth!.company.id) as {
        industry_vertical?: string;
        currency?: string;
        terminology_map?: string;
        custom_fields_schema?: string;
      } | undefined;

    const templates = db
      .prepare('SELECT id, template_type, name, html_template, updated_at FROM doc_templates WHERE company_id = ?')
      .all(req.auth!.company.id);

    res.json({
      industryVertical: company?.industry_vertical || 'general',
      currency: company?.currency || 'USD',
      terminologyMap: parseJsonSafe(company?.terminology_map, {}),
      customFieldsSchema: parseJsonSafe(company?.custom_fields_schema, {}),
      templates,
    });
  });

  app.put('/api/verticals/config', requireAuth, requireAdmin, (req, res) => {
    const { companyName, industryVertical, currency, terminologyMap, customFieldsSchema, seedVerticalData } = req.body as {
      companyName?: string;
      industryVertical?: IndustryVertical;
      currency?: string;
      terminologyMap?: Record<string, string>;
      customFieldsSchema?: Record<string, CustomFieldDef[]>;
      seedVerticalData?: boolean;
    };

    const current = db
      .prepare('SELECT name, industry_vertical, currency, terminology_map, custom_fields_schema FROM companies WHERE id = ?')
      .get(req.auth!.company.id) as {
        name: string;
        industry_vertical: string;
        currency?: string;
        terminology_map: string;
        custom_fields_schema: string;
      };

    const nextCompanyName =
      typeof companyName === 'string' && companyName.trim()
        ? companyName.trim()
        : current.name;

    const nextVertical: IndustryVertical =
      industryVertical === 'real_estate' || industryVertical === 'construction' || industryVertical === 'general'
        ? industryVertical
        : (current.industry_vertical as IndustryVertical) || 'general';

    const nextCurrency =
      typeof currency === 'string' && /^[A-Z]{3,4}$/.test(currency.trim().toUpperCase())
        ? currency.trim().toUpperCase()
        : current.currency || 'USD';

    const nextTerminology =
      terminologyMap ?? parseJsonSafe(current.terminology_map, DEFAULT_TERMINOLOGY_MAP[nextVertical] ?? {});
    const nextCustomFields =
      customFieldsSchema ?? parseJsonSafe(current.custom_fields_schema, DEFAULT_CUSTOM_FIELDS_SCHEMA[nextVertical] ?? {});

    db.prepare(
      'UPDATE companies SET name = ?, industry_vertical = ?, currency = ?, terminology_map = ?, custom_fields_schema = ? WHERE id = ?'
    ).run(nextCompanyName, nextVertical, nextCurrency, JSON.stringify(nextTerminology), JSON.stringify(nextCustomFields), req.auth!.company.id);

    req.auth!.company.name = nextCompanyName;
    req.auth!.company.industryVertical = nextVertical;
    req.auth!.company.currency = nextCurrency;

    if (
      seedVerticalData ||
      (industryVertical && industryVertical !== 'general' && industryVertical !== current.industry_vertical)
    ) {
      seedVerticalWorkspace(db, req.auth!.company.id, req.auth!.company.name, nextVertical, process.env.NODE_ENV !== 'production');
    }

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'vertical_config_updated',
      moduleKey: 'verticals',
      summary: `Updated workspace industry solution to ${nextVertical} (${nextCurrency})`,
      ipAddress: getClientIp(req),
    });

    const templates = db
      .prepare('SELECT id, template_type, name, html_template, updated_at FROM doc_templates WHERE company_id = ?')
      .all(req.auth!.company.id);

    res.json({
      ok: true,
      name: nextCompanyName,
      industryVertical: nextVertical,
      currency: nextCurrency,
      terminologyMap: nextTerminology,
      customFieldsSchema: nextCustomFields,
      templates,
    });
  });

  app.put('/api/verticals/templates/:id', requireAuth, requireAdmin, (req, res) => {
    const targetId = String(req.params.id);
    const existing = db
      .prepare('SELECT id, template_type FROM doc_templates WHERE id = ? AND company_id = ?')
      .get(targetId, req.auth!.company.id) as { id: string; template_type: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Document template not found in your company workspace.' });
      return;
    }

    const { name, htmlTemplate } = req.body as { name?: string; htmlTemplate?: string };
    if (!htmlTemplate || typeof htmlTemplate !== 'string' || !htmlTemplate.trim()) {
      res.status(400).json({ error: 'HTML template content is required.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      'UPDATE doc_templates SET name = COALESCE(?, name), html_template = ?, updated_at = ? WHERE id = ? AND company_id = ?'
    ).run(name?.trim() || null, htmlTemplate, now, targetId, req.auth!.company.id);

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'doc_template_updated',
      moduleKey: 'verticals',
      targetId,
      summary: `Updated document template (${existing.template_type})`,
      ipAddress: getClientIp(req),
    });

    const updated = db.prepare('SELECT * FROM doc_templates WHERE id = ?').get(targetId);
    res.json({ ok: true, template: updated });
  });

  app.post('/api/verticals/render-document', requireAuth, (req, res) => {
    const { templateType, recordId } = req.body as {
      templateType?: 'cost_sheet' | 'demand_letter' | 'purchase_order' | 'ra_bill';
      recordId?: string;
    };

    if (!templateType || !recordId) {
      res.status(400).json({ error: 'templateType and recordId are required.' });
      return;
    }

    const allowedTypes = ['cost_sheet', 'demand_letter', 'purchase_order', 'ra_bill'];
    if (!allowedTypes.includes(templateType)) {
      res.status(400).json({ error: 'Invalid templateType.' });
      return;
    }

    const templateRow = db
      .prepare('SELECT html_template, name FROM doc_templates WHERE company_id = ? AND template_type = ?')
      .get(req.auth!.company.id, templateType) as { html_template: string; name: string } | undefined;

    const templateHtml = templateRow?.html_template || DEFAULT_TEMPLATES[templateType]?.html;
    if (!templateHtml) {
      res.status(404).json({ error: 'Template not available.' });
      return;
    }

    const companyCurrency = req.auth!.company.currency || 'USD';
    const currencySymbols: Record<string, string> = {
      USD: '$',
      EUR: '€',
      GBP: '£',
      INR: '₹',
      AED: 'AED ',
      AUD: 'A$',
      SGD: 'S$',
      CAD: 'C$',
      JPY: '¥',
      CHF: 'CHF ',
      SAR: 'SAR ',
      CNY: '¥',
      ZAR: 'R',
      BRL: 'R$',
      MXN: 'Mex$',
      NZD: 'NZ$',
      HKD: 'HK$',
    };
    const currencySymbol = currencySymbols[companyCurrency] || '$';

    const now = new Date().toISOString().slice(0, 10);
    const vars: Record<string, string> = {
      companyName: req.auth!.company.name,
      currency: companyCurrency,
      currencySymbol,
      date: now,
    };

    if (templateType === 'cost_sheet') {
      const role = req.auth!.user.role;
      if (!isInternalRole(role) && role !== 'buyer' && role !== 'broker') {
        res.status(403).json({ error: 'Access denied for cost sheet.' });
        return;
      }
      const unit = db
        .prepare('SELECT * FROM re_units WHERE id = ? AND company_id = ?')
        .get(recordId, req.auth!.company.id) as Record<string, unknown> | undefined;
      if (!unit) {
        res.status(404).json({ error: 'Unit record not found.' });
        return;
      }
      if (role === 'buyer' && unit.booked_by_buyer_id !== req.auth!.user.id) {
        res.status(403).json({ error: 'Access denied: not your unit.' });
        return;
      }
      const custom = parseJsonSafe<Record<string, string>>(unit.custom_fields, {});
      vars.projectName = String(unit.project_name || '');
      vars.towerName = String(unit.tower_name || '');
      vars.unitNumber = String(unit.unit_number || '');
      vars.unitType = String(unit.unit_type || '');
      vars.carpetAreaSqft = String(unit.carpet_area_sqft || 0);
      vars.basePrice = Number(unit.base_price || 0).toLocaleString();
      vars.status = String(unit.status || '');
      vars.buyerName = role === 'broker' ? 'Prospective Buyer' : String(unit.booked_by_buyer_name || 'Prospective Buyer');
      vars.facing = custom.facing || 'East';
      vars.reraId = custom.rera_id || 'Pending RERA Approval';
    } else if (templateType === 'demand_letter') {
      const role = req.auth!.user.role;
      if (!isInternalRole(role) && role !== 'buyer') {
        res.status(403).json({ error: 'Access denied for demand letter.' });
        return;
      }
      const sched = db
        .prepare('SELECT * FROM re_payment_schedules WHERE id = ? AND company_id = ?')
        .get(recordId, req.auth!.company.id) as Record<string, unknown> | undefined;
      if (!sched) {
        res.status(404).json({ error: 'Payment schedule record not found.' });
        return;
      }
      if (role === 'buyer' && sched.buyer_user_id !== req.auth!.user.id) {
        res.status(403).json({ error: 'Access denied: not your payment schedule.' });
        return;
      }
      vars.milestoneName = String(sched.milestone_name || '');
      vars.unitNumber = String(sched.unit_number || '');
      vars.buyerName = String(sched.buyer_name || '');
      vars.amount = Number(sched.amount || 0).toLocaleString();
      vars.percentage = String(sched.percentage || 10);
      vars.dueDate = String(sched.due_date || '');
      vars.status = String(sched.status || '');
      vars.receiptNumber = String(sched.receipt_number || 'N/A');
    } else if (templateType === 'purchase_order') {
      const role = req.auth!.user.role;
      if (!isInternalRole(role) && role !== 'vendor_subcontractor') {
        res.status(403).json({ error: 'Access denied for purchase order.' });
        return;
      }
      const po = db
        .prepare('SELECT * FROM inv_purchase_orders WHERE id = ? AND company_id = ?')
        .get(recordId, req.auth!.company.id) as Record<string, unknown> | undefined;
      if (!po) {
        res.status(404).json({ error: 'Purchase order record not found.' });
        return;
      }
      if (role === 'vendor_subcontractor' && po.supplier_name !== req.auth!.user.fullName) {
        res.status(403).json({ error: 'Access denied: not your purchase order.' });
        return;
      }
      vars.poNumber = String(po.po_number || '');
      vars.supplierName = String(po.supplier_name || '');
      vars.projectName = 'Site Store / Main Project Site';
      vars.totalAmount = Number(po.total_amount || 0).toLocaleString();
      vars.expectedDate = String(po.expected_date || '');
      vars.status = String(po.status || '');
    } else if (templateType === 'ra_bill') {
      const role = req.auth!.user.role;
      if (!isInternalRole(role) && role !== 'vendor_subcontractor') {
        res.status(403).json({ error: 'Access denied for RA bill.' });
        return;
      }
      const bill = db
        .prepare('SELECT * FROM const_ra_bills WHERE id = ? AND company_id = ?')
        .get(recordId, req.auth!.company.id) as Record<string, unknown> | undefined;
      if (!bill) {
        res.status(404).json({ error: 'RA bill record not found.' });
        return;
      }
      if (role === 'vendor_subcontractor' && bill.vendor_user_id !== req.auth!.user.id) {
        res.status(403).json({ error: 'Access denied: not your RA bill.' });
        return;
      }
      const gross = Number(bill.gross_amount || 0);
      const retentionPct = Number(bill.retention_pct || 5.0);
      const retentionAmt = gross * (retentionPct / 100);
      vars.billNumber = String(bill.bill_number || '');
      vars.vendorName = String(bill.vendor_name || '');
      vars.poNumber = String(bill.po_number || '');
      vars.projectName = String(bill.project_name || '');
      vars.workDescription = String(bill.work_description || '');
      vars.measuredQty = String(bill.measured_qty || 0);
      vars.uom = String(bill.uom || 'CUM');
      vars.grossAmount = gross.toLocaleString();
      vars.retentionPct = String(retentionPct);
      vars.retentionAmount = retentionAmt.toLocaleString();
      vars.netPayable = Number(bill.net_payable || 0).toLocaleString();
      vars.status = String(bill.status || '');
    }

    const escapeHtml = (raw: string): string =>
      raw
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    let rendered = templateHtml
      .replace(/\\\$(?=\{\{)/g, '{{currencySymbol}}')
      .replace(/\\\$/g, '{{currencySymbol}}');
    for (const [k, v] of Object.entries(vars)) {
      rendered = rendered.split(`{{${k}}}`).join(escapeHtml(v));
    }

    res.json({
      html: rendered,
      title: `${templateRow?.name || templateType} - ${recordId}`,
      templateType,
    });
  });

  // --- 2. Real Estate Vertical Endpoints ---

  app.get('/api/verticals/real-estate/overview', requireAuth, (req, res) => {
    const role = req.auth!.user.role;
    const allowed = ['admin', 'manager', 'staff', 'broker', 'buyer'];
    if (!allowed.includes(role)) {
      res.status(403).json({ error: 'Access denied: role not permitted for Real Estate Suite.' });
      return;
    }

    const companyId = req.auth!.company.id;
    const userId = req.auth!.user.id;

    let units: Array<Record<string, unknown>> = [];
    let brokerLeads: Array<Record<string, unknown>> = [];
    let paymentSchedules: Array<Record<string, unknown>> = [];
    let snagTickets: Array<Record<string, unknown>> = [];

    if (isInternalRole(role)) {
      units = db
        .prepare('SELECT * FROM re_units WHERE company_id = ? ORDER BY tower_name, floor_number, unit_number')
        .all(companyId) as Array<Record<string, unknown>>;
      brokerLeads = db
        .prepare('SELECT * FROM re_broker_leads WHERE company_id = ? ORDER BY created_at DESC')
        .all(companyId) as Array<Record<string, unknown>>;
      paymentSchedules = db
        .prepare('SELECT * FROM re_payment_schedules WHERE company_id = ? ORDER BY due_date ASC')
        .all(companyId) as Array<Record<string, unknown>>;
      snagTickets = db
        .prepare('SELECT * FROM re_snag_tickets WHERE company_id = ? ORDER BY created_at DESC')
        .all(companyId) as Array<Record<string, unknown>>;
    } else if (role === 'broker') {
      const rawUnits = db
        .prepare('SELECT * FROM re_units WHERE company_id = ? ORDER BY tower_name, floor_number, unit_number')
        .all(companyId) as Array<Record<string, unknown>>;
      units = rawUnits.map((u) => ({
        ...u,
        booked_by_buyer_id: '',
        booked_by_buyer_name: u.status === 'Available' ? '' : 'Confidential Buyer',
      }));
      brokerLeads = db
        .prepare('SELECT * FROM re_broker_leads WHERE company_id = ? AND broker_user_id = ? ORDER BY created_at DESC')
        .all(companyId, userId) as Array<Record<string, unknown>>;
    } else if (role === 'buyer') {
      units = db
        .prepare('SELECT * FROM re_units WHERE company_id = ? AND booked_by_buyer_id = ? ORDER BY unit_number')
        .all(companyId, userId) as Array<Record<string, unknown>>;
      paymentSchedules = db
        .prepare('SELECT * FROM re_payment_schedules WHERE company_id = ? AND buyer_user_id = ? ORDER BY due_date ASC')
        .all(companyId, userId) as Array<Record<string, unknown>>;
      snagTickets = db
        .prepare('SELECT * FROM re_snag_tickets WHERE company_id = ? AND buyer_user_id = ? ORDER BY created_at DESC')
        .all(companyId, userId) as Array<Record<string, unknown>>;
    }

    res.json({
      units,
      brokerLeads,
      paymentSchedules,
      snagTickets,
    });
  });

  app.post('/api/verticals/real-estate/units', requireAuth, (req, res) => {
    if (!isInternalRole(req.auth!.user.role)) {
      res.status(403).json({ error: 'Administrator or Staff role required.' });
      return;
    }
    const {
      projectName,
      towerName,
      floorNumber,
      unitNumber,
      unitType,
      carpetAreaSqft,
      basePrice,
      status,
      customFields,
    } = req.body as {
      projectName?: string;
      towerName?: string;
      floorNumber?: number;
      unitNumber?: string;
      unitType?: string;
      carpetAreaSqft?: number;
      basePrice?: number;
      status?: string;
      customFields?: Record<string, unknown>;
    };

    if (!projectName?.trim() || !towerName?.trim() || !unitNumber?.trim()) {
      res.status(400).json({ error: 'projectName, towerName, and unitNumber are required.' });
      return;
    }

    const id = createId('unit');
    const now = new Date().toISOString();
    const validStatus = ['Available', 'Blocked', 'Booked', 'Sold'].includes(status || '')
      ? status!
      : 'Available';

    db.prepare(
      `INSERT INTO re_units (
        id, company_id, project_name, tower_name, floor_number, unit_number, unit_type,
        carpet_area_sqft, base_price, status, custom_fields, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.auth!.company.id,
      projectName.trim(),
      towerName.trim(),
      floorNumber || 1,
      unitNumber.trim(),
      unitType?.trim() || '3BHK',
      carpetAreaSqft || 0,
      basePrice || 0,
      validStatus,
      JSON.stringify(customFields || {}),
      now
    );

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'unit_created',
      moduleKey: 'verticals',
      targetId: id,
      summary: `Created unit ${unitNumber.trim()} in ${towerName.trim()} (${validStatus})`,
      ipAddress: getClientIp(req),
    });

    const unit = db.prepare('SELECT * FROM re_units WHERE id = ?').get(id);
    res.status(201).json({ ok: true, unit });
  });

  const updateUnitStatusHandler: RequestHandler = (req, res) => {
    if (!isInternalRole(req.auth!.user.role)) {
      res.status(403).json({ error: 'Administrator or Staff role required.' });
      return;
    }
    const targetId = String(req.params.id);
    const existing = db
      .prepare('SELECT * FROM re_units WHERE id = ? AND company_id = ?')
      .get(targetId, req.auth!.company.id) as Record<string, unknown> | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Unit not found.' });
      return;
    }

    const { status, bookedByBuyerId, bookedByBuyerName, brokerId } = req.body as {
      status?: 'Available' | 'Blocked' | 'Booked' | 'Sold';
      bookedByBuyerId?: string;
      bookedByBuyerName?: string;
      brokerId?: string;
    };

    const validStatuses = ['Available', 'Blocked', 'Booked', 'Sold'];
    if (!status || !validStatuses.includes(status)) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }

    db.prepare(
      `UPDATE re_units SET
        status = ?,
        booked_by_buyer_id = COALESCE(?, booked_by_buyer_id),
        booked_by_buyer_name = COALESCE(?, booked_by_buyer_name),
        broker_id = COALESCE(?, broker_id)
       WHERE id = ? AND company_id = ?`
    ).run(
      status,
      bookedByBuyerId !== undefined ? bookedByBuyerId : null,
      bookedByBuyerName !== undefined ? bookedByBuyerName : null,
      brokerId !== undefined ? brokerId : null,
      targetId,
      req.auth!.company.id
    );

    if (status === 'Booked') {
      const existingSched = db
        .prepare('SELECT COUNT(*) as c FROM re_payment_schedules WHERE unit_id = ? AND company_id = ?')
        .get(targetId, req.auth!.company.id) as { c: number };

      if (existingSched.c === 0) {
        const price = Number(existing.base_price || 0);
        const buyerId = bookedByBuyerId || String(existing.booked_by_buyer_id || '');
        const buyerName = bookedByBuyerName || String(existing.booked_by_buyer_name || 'Buyer');
        const unitNum = String(existing.unit_number);
        const now = new Date().toISOString();

        const milestones = [
          { name: 'Booking Advance (10%)', pct: 10, days: 0, status: 'Paid', receipt: 'REC-BK-' + createId('rc').slice(-5).toUpperCase() },
          { name: 'Foundation Completion (20%)', pct: 20, days: 30, status: 'Demand_Raised', receipt: '' },
          { name: '5th Slab Casting (20%)', pct: 20, days: 60, status: 'Pending', receipt: '' },
          { name: 'Flooring & MEP Services (25%)', pct: 25, days: 120, status: 'Pending', receipt: '' },
          { name: 'Possession & Handover (25%)', pct: 25, days: 180, status: 'Pending', receipt: '' },
        ];

        for (const m of milestones) {
          const dueDate = new Date(Date.now() + m.days * 86400_000).toISOString().slice(0, 10);
          const amount = price * (m.pct / 100);
          db.prepare(
            `INSERT INTO re_payment_schedules (
              id, company_id, unit_id, unit_number, buyer_user_id, buyer_name,
              milestone_name, percentage, amount, due_date, status, receipt_number, custom_fields, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?)`
          ).run(
            createId('sch'),
            req.auth!.company.id,
            targetId,
            unitNum,
            buyerId,
            buyerName,
            m.name,
            m.pct,
            amount,
            dueDate,
            m.status,
            m.receipt,
            now
          );
        }
      }
    }

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'unit_status_updated',
      moduleKey: 'verticals',
      targetId,
      summary: `Unit ${existing.unit_number} transitioned to ${status}`,
      ipAddress: getClientIp(req),
    });

    const updated = db.prepare('SELECT * FROM re_units WHERE id = ?').get(targetId);
    res.json({ ok: true, unit: updated });
  };

  app.patch('/api/verticals/real-estate/units/:id/status', requireAuth, updateUnitStatusHandler);
  app.put('/api/verticals/real-estate/units/:id/status', requireAuth, updateUnitStatusHandler);

  app.post('/api/verticals/real-estate/broker-leads', requireAuth, (req, res) => {
    const role = req.auth!.user.role;
    const allowed = ['broker', 'admin', 'manager', 'staff'];
    if (!allowed.includes(role)) {
      res.status(403).json({ error: 'Access denied: role not permitted to register leads.' });
      return;
    }

    const {
      leadName,
      leadEmail,
      leadPhone,
      interestedProject,
      unitId,
      dealValue,
      commissionPct,
      customFields,
    } = req.body as {
      leadName?: string;
      leadEmail?: string;
      leadPhone?: string;
      interestedProject?: string;
      unitId?: string;
      dealValue?: number;
      commissionPct?: number;
      customFields?: Record<string, unknown>;
    };

    if (!leadName?.trim() || !leadEmail?.trim() || !leadPhone?.trim()) {
      res.status(400).json({ error: 'leadName, leadEmail, and leadPhone are required.' });
      return;
    }

    const normalizedEmail = leadEmail.trim().toLowerCase();
    const digitsOnlyPhone = leadPhone.replace(/\D/g, '');

    if (digitsOnlyPhone.length < 7) {
      res.status(400).json({ error: 'Valid phone number with at least 7 digits is required.' });
      return;
    }

    const phoneParam = digitsOnlyPhone || '___invalid_phone___';
    const dupLead = db
      .prepare(
        `SELECT id FROM re_broker_leads
         WHERE company_id = ? AND (
           lower(lead_email) = ? OR
           (length(?) >= 7 AND (
             replace(replace(replace(replace(replace(lead_phone, ' ', ''), '-', ''), '(', ''), ')', ''), '+', '') = ? OR
             replace(replace(replace(replace(replace(lead_phone, ' ', ''), '-', ''), '(', ''), ')', ''), '+', '') LIKE '%' || ? OR
             ? LIKE '%' || replace(replace(replace(replace(replace(lead_phone, ' ', ''), '-', ''), '(', ''), ')', ''), '+', '')
           ))
         )`
      )
      .get(req.auth!.company.id, normalizedEmail, phoneParam, phoneParam, phoneParam, phoneParam);

    const dupContact = db
      .prepare(
        `SELECT id FROM crm_contacts
         WHERE company_id = ? AND (
           lower(email) = ? OR
           (length(?) >= 7 AND (
             replace(replace(replace(replace(replace(phone, ' ', ''), '-', ''), '(', ''), ')', ''), '+', '') = ? OR
             replace(replace(replace(replace(replace(phone, ' ', ''), '-', ''), '(', ''), ')', ''), '+', '') LIKE '%' || ? OR
             ? LIKE '%' || replace(replace(replace(replace(replace(phone, ' ', ''), '-', ''), '(', ''), ')', ''), '+', '')
           ))
         )`
      )
      .get(req.auth!.company.id, normalizedEmail, phoneParam, phoneParam, phoneParam, phoneParam);

    if (dupLead || dupContact) {
      res.status(409).json({
        error: 'Duplicate lead conflict: Phone or email is already registered in this workspace.',
      });
      return;
    }

    const id = createId('lead');
    const now = new Date().toISOString();
    const dVal = dealValue || 0;
    const cPct = commissionPct !== undefined ? commissionPct : 2.0;
    const cAmt = dVal * (cPct / 100);

    db.prepare(
      `INSERT INTO re_broker_leads (
        id, company_id, broker_user_id, broker_name, lead_name, lead_email, lead_phone,
        interested_project, unit_id, stage, deal_value, commission_pct, commission_amount,
        commission_status, custom_fields, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Registered', ?, ?, ?, 'Pending', ?, ?)`
    ).run(
      id,
      req.auth!.company.id,
      req.auth!.user.id,
      req.auth!.user.fullName,
      leadName.trim(),
      normalizedEmail,
      leadPhone.trim(),
      interestedProject?.trim() || '',
      unitId?.trim() || '',
      dVal,
      cPct,
      cAmt,
      JSON.stringify(customFields || {}),
      now
    );

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'broker_lead_registered',
      moduleKey: 'verticals',
      targetId: id,
      summary: `Registered broker lead ${leadName.trim()} (${leadPhone.trim()})`,
      ipAddress: getClientIp(req),
    });

    const lead = db.prepare('SELECT * FROM re_broker_leads WHERE id = ?').get(id);
    res.status(201).json({ ok: true, lead });
  });

  app.post('/api/verticals/real-estate/payment-schedules', requireAuth, (req, res) => {
    if (!isInternalRole(req.auth!.user.role)) {
      res.status(403).json({ error: 'Administrator or Staff role required.' });
      return;
    }
    const {
      unitId,
      unitNumber,
      buyerUserId,
      buyerName,
      milestoneName,
      percentage,
      amount,
      dueDate,
      status,
      customFields,
    } = req.body as {
      unitId?: string;
      unitNumber?: string;
      buyerUserId?: string;
      buyerName?: string;
      milestoneName?: string;
      percentage?: number;
      amount?: number;
      dueDate?: string;
      status?: string;
      customFields?: Record<string, unknown>;
    };

    if (!unitId || !unitNumber || !buyerUserId || !milestoneName || !dueDate) {
      res.status(400).json({ error: 'unitId, unitNumber, buyerUserId, milestoneName, and dueDate are required.' });
      return;
    }

    const id = createId('sch');
    const now = new Date().toISOString();
    const validStatus = ['Pending', 'Demand_Raised', 'Paid', 'Overdue'].includes(status || '')
      ? status!
      : 'Pending';

    db.prepare(
      `INSERT INTO re_payment_schedules (
        id, company_id, unit_id, unit_number, buyer_user_id, buyer_name, milestone_name,
        percentage, amount, due_date, status, receipt_number, custom_fields, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)`
    ).run(
      id,
      req.auth!.company.id,
      unitId,
      unitNumber,
      buyerUserId,
      buyerName || 'Buyer',
      milestoneName,
      percentage || 10,
      amount || 0,
      dueDate,
      validStatus,
      JSON.stringify(customFields || {}),
      now
    );

    const schedule = db.prepare('SELECT * FROM re_payment_schedules WHERE id = ?').get(id);
    res.status(201).json({ ok: true, schedule });
  });

  const updatePaymentScheduleHandler: RequestHandler = (req, res) => {
    if (!isInternalRole(req.auth!.user.role)) {
      res.status(403).json({ error: 'Administrator or Staff role required.' });
      return;
    }
    const targetId = String(req.params.id);
    const existing = db
      .prepare('SELECT * FROM re_payment_schedules WHERE id = ? AND company_id = ?')
      .get(targetId, req.auth!.company.id) as Record<string, unknown> | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Payment schedule not found.' });
      return;
    }

    const { status, amount, dueDate } = req.body as {
      status?: 'Pending' | 'Demand_Raised' | 'Paid' | 'Overdue';
      amount?: number;
      dueDate?: string;
    };

    const validStatuses = ['Pending', 'Demand_Raised', 'Paid', 'Overdue'];
    if (status && !validStatuses.includes(status)) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }

    let receiptNumber = existing.receipt_number as string;
    if (status === 'Paid' && !receiptNumber) {
      receiptNumber = 'REC-' + createId('rc').slice(-8).toUpperCase();
    }

    db.prepare(
      `UPDATE re_payment_schedules SET
        status = COALESCE(?, status),
        amount = COALESCE(?, amount),
        due_date = COALESCE(?, due_date),
        receipt_number = ?
       WHERE id = ? AND company_id = ?`
    ).run(
      status || null,
      amount !== undefined ? amount : null,
      dueDate || null,
      receiptNumber || '',
      targetId,
      req.auth!.company.id
    );

    const updated = db.prepare('SELECT * FROM re_payment_schedules WHERE id = ?').get(targetId);
    res.json({ ok: true, schedule: updated });
  };

  app.patch('/api/verticals/real-estate/payment-schedules/:id', requireAuth, updatePaymentScheduleHandler);
  app.put('/api/verticals/real-estate/payment-schedules/:id', requireAuth, updatePaymentScheduleHandler);

  app.post('/api/verticals/real-estate/snags', requireAuth, (req, res) => {
    const role = req.auth!.user.role;
    const allowed = ['buyer', 'admin', 'manager', 'staff'];
    if (!allowed.includes(role)) {
      res.status(403).json({ error: 'Access denied: role not permitted to submit snag tickets.' });
      return;
    }

    const { unitId, unitNumber, category, description, customFields } = req.body as {
      unitId?: string;
      unitNumber?: string;
      category?: string;
      description?: string;
      customFields?: Record<string, unknown>;
    };

    if (!unitId || !description?.trim()) {
      res.status(400).json({ error: 'unitId and description are required.' });
      return;
    }

    const unit = db
      .prepare('SELECT id, unit_number, booked_by_buyer_id FROM re_units WHERE id = ? AND company_id = ?')
      .get(unitId, req.auth!.company.id) as { id: string; unit_number: string; booked_by_buyer_id: string } | undefined;

    if (!unit) {
      res.status(404).json({ error: 'Unit not found in your company workspace.' });
      return;
    }

    if (role === 'buyer' && unit.booked_by_buyer_id !== req.auth!.user.id) {
      res.status(403).json({ error: 'You can only submit snag tickets for your own booked unit.' });
      return;
    }

    const id = createId('sng');
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO re_snag_tickets (
        id, company_id, unit_id, unit_number, buyer_user_id, buyer_name,
        category, description, status, custom_fields, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?, ?)`
    ).run(
      id,
      req.auth!.company.id,
      unit.id,
      unitNumber || unit.unit_number,
      req.auth!.user.id,
      req.auth!.user.fullName,
      category || 'Civil',
      description.trim(),
      JSON.stringify(customFields || {}),
      now
    );

    const snag = db.prepare('SELECT * FROM re_snag_tickets WHERE id = ?').get(id);
    res.status(201).json({ ok: true, snag });
  });

  // --- 3. Construction Vertical Endpoints ---

  app.get('/api/verticals/construction/overview', requireAuth, (req, res) => {
    const role = req.auth!.user.role;
    const allowed = [
      'admin',
      'manager',
      'staff',
      'site_engineer',
      'vendor_subcontractor',
      'architect_consultant',
    ];
    if (!allowed.includes(role)) {
      res.status(403).json({ error: 'Access denied: role not permitted for Construction Suite.' });
      return;
    }

    const companyId = req.auth!.company.id;
    const userId = req.auth!.user.id;
    const userName = req.auth!.user.fullName;

    let boqItems: Array<Record<string, unknown>> = [];
    let dprs: Array<Record<string, unknown>> = [];
    let raBills: Array<Record<string, unknown>> = [];
    let rfis: Array<Record<string, unknown>> = [];
    let purchaseOrders: Array<Record<string, unknown>> = [];

    if (isInternalRole(role)) {
      boqItems = db
        .prepare('SELECT * FROM const_boq_items WHERE company_id = ? ORDER BY item_code')
        .all(companyId) as Array<Record<string, unknown>>;
      dprs = db
        .prepare('SELECT * FROM const_dprs WHERE company_id = ? ORDER BY report_date DESC, created_at DESC')
        .all(companyId) as Array<Record<string, unknown>>;
      raBills = db
        .prepare('SELECT * FROM const_ra_bills WHERE company_id = ? ORDER BY created_at DESC')
        .all(companyId) as Array<Record<string, unknown>>;
      rfis = db
        .prepare('SELECT * FROM const_rfis WHERE company_id = ? ORDER BY created_at DESC')
        .all(companyId) as Array<Record<string, unknown>>;
      purchaseOrders = db
        .prepare('SELECT * FROM inv_purchase_orders WHERE company_id = ? ORDER BY expected_date DESC')
        .all(companyId) as Array<Record<string, unknown>>;
    } else if (role === 'site_engineer') {
      boqItems = db
        .prepare('SELECT * FROM const_boq_items WHERE company_id = ? ORDER BY item_code')
        .all(companyId) as Array<Record<string, unknown>>;
      dprs = db
        .prepare('SELECT * FROM const_dprs WHERE company_id = ? ORDER BY report_date DESC, created_at DESC')
        .all(companyId) as Array<Record<string, unknown>>;
      rfis = db
        .prepare('SELECT * FROM const_rfis WHERE company_id = ? ORDER BY created_at DESC')
        .all(companyId) as Array<Record<string, unknown>>;
    } else if (role === 'vendor_subcontractor') {
      purchaseOrders = db
        .prepare('SELECT * FROM inv_purchase_orders WHERE company_id = ? AND supplier_name = ? ORDER BY expected_date DESC')
        .all(companyId, userName) as Array<Record<string, unknown>>;
      raBills = db
        .prepare('SELECT * FROM const_ra_bills WHERE company_id = ? AND vendor_user_id = ? ORDER BY created_at DESC')
        .all(companyId, userId) as Array<Record<string, unknown>>;
    } else if (role === 'architect_consultant') {
      boqItems = db
        .prepare('SELECT * FROM const_boq_items WHERE company_id = ? ORDER BY item_code')
        .all(companyId) as Array<Record<string, unknown>>;
      rfis = db
        .prepare('SELECT * FROM const_rfis WHERE company_id = ? ORDER BY created_at DESC')
        .all(companyId) as Array<Record<string, unknown>>;
    }

    res.json({
      boqItems,
      dprs,
      raBills,
      rfis,
      purchaseOrders,
    });
  });

  app.post('/api/verticals/construction/boq', requireAuth, (req, res) => {
    if (!isInternalRole(req.auth!.user.role)) {
      res.status(403).json({ error: 'Administrator or Staff role required.' });
      return;
    }

    const {
      projectName,
      itemCode,
      description,
      uom,
      totalEstimatedQty,
      executedQty,
      unitRate,
      siteStoreStock,
      customFields,
    } = req.body as {
      projectName?: string;
      itemCode?: string;
      description?: string;
      uom?: string;
      totalEstimatedQty?: number;
      executedQty?: number;
      unitRate?: number;
      siteStoreStock?: number;
      customFields?: Record<string, unknown>;
    };

    if (!projectName?.trim() || !itemCode?.trim() || !description?.trim()) {
      res.status(400).json({ error: 'projectName, itemCode, and description are required.' });
      return;
    }

    const id = createId('boq');
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO const_boq_items (
        id, company_id, project_name, item_code, description, uom,
        total_estimated_qty, executed_qty, unit_rate, site_store_stock,
        custom_fields, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.auth!.company.id,
      projectName.trim(),
      itemCode.trim(),
      description.trim(),
      uom?.trim() || 'CUM',
      totalEstimatedQty || 0,
      executedQty || 0,
      unitRate || 0,
      siteStoreStock || 0,
      JSON.stringify(customFields || {}),
      now
    );

    const boqItem = db.prepare('SELECT * FROM const_boq_items WHERE id = ?').get(id);
    res.status(201).json({ ok: true, boqItem });
  });

  app.post('/api/verticals/construction/dprs', requireAuth, (req, res) => {
    const role = req.auth!.user.role;
    const allowed = ['site_engineer', 'admin', 'manager', 'staff'];
    if (!allowed.includes(role)) {
      res.status(403).json({ error: 'Access denied: role not permitted to submit DPRs.' });
      return;
    }

    const {
      projectName,
      reportDate,
      weather,
      workSummary,
      completedQty,
      boqItemId,
      skilledLabourCount,
      unskilledLabourCount,
      materialRequested,
      materialQty,
      photoUrls,
      customFields,
    } = req.body as {
      projectName?: string;
      reportDate?: string;
      weather?: string;
      workSummary?: string;
      completedQty?: number;
      boqItemId?: string;
      skilledLabourCount?: number;
      unskilledLabourCount?: number;
      materialRequested?: string;
      materialQty?: number;
      photoUrls?: string[];
      customFields?: Record<string, unknown>;
    };

    if (!projectName?.trim() || !workSummary?.trim()) {
      res.status(400).json({ error: 'projectName and workSummary are required.' });
      return;
    }

    const id = createId('dpr');
    const now = new Date().toISOString();
    const cQty = completedQty || 0;

    db.prepare(
      `INSERT INTO const_dprs (
        id, company_id, project_name, engineer_user_id, engineer_name, report_date,
        weather, work_summary, completed_qty, boq_item_id, skilled_labour_count,
        unskilled_labour_count, material_requested, material_qty, photo_urls,
        custom_fields, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.auth!.company.id,
      projectName.trim(),
      req.auth!.user.id,
      req.auth!.user.fullName,
      reportDate || now.slice(0, 10),
      weather || 'Clear',
      workSummary.trim(),
      cQty,
      boqItemId?.trim() || '',
      skilledLabourCount || 0,
      unskilledLabourCount || 0,
      materialRequested?.trim() || '',
      materialQty || 0,
      JSON.stringify(photoUrls || []),
      JSON.stringify(customFields || {}),
      now
    );

    if (boqItemId && cQty > 0) {
      db.prepare(
        'UPDATE const_boq_items SET executed_qty = executed_qty + ? WHERE id = ? AND company_id = ?'
      ).run(cQty, boqItemId, req.auth!.company.id);
    }

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'dpr_submitted',
      moduleKey: 'verticals',
      targetId: id,
      summary: `Logged Daily Progress Report for ${projectName.trim()} (${cQty} executed)`,
      ipAddress: getClientIp(req),
    });

    const dpr = db.prepare('SELECT * FROM const_dprs WHERE id = ?').get(id);
    res.status(201).json({ ok: true, dpr });
  });

  app.post('/api/verticals/construction/ra-bills', requireAuth, (req, res) => {
    const role = req.auth!.user.role;
    const allowed = ['vendor_subcontractor', 'admin', 'manager', 'staff'];
    if (!allowed.includes(role)) {
      res.status(403).json({ error: 'Access denied: role not permitted to submit RA bills.' });
      return;
    }

    const {
      poNumber,
      projectName,
      billNumber,
      workDescription,
      measuredQty,
      uom,
      grossAmount,
      retentionPct,
      customFields,
    } = req.body as {
      poNumber?: string;
      projectName?: string;
      billNumber?: string;
      workDescription?: string;
      measuredQty?: number;
      uom?: string;
      grossAmount?: number;
      retentionPct?: number;
      customFields?: Record<string, unknown>;
    };

    if (!poNumber?.trim() || !projectName?.trim() || !billNumber?.trim() || !workDescription?.trim()) {
      res.status(400).json({ error: 'poNumber, projectName, billNumber, and workDescription are required.' });
      return;
    }

    const id = createId('ra');
    const now = new Date().toISOString();
    const gross = grossAmount || 0;
    const retPct = retentionPct !== undefined ? retentionPct : 5.0;
    const net = gross * (1 - retPct / 100);

    db.prepare(
      `INSERT INTO const_ra_bills (
        id, company_id, vendor_user_id, vendor_name, po_number, project_name,
        bill_number, work_description, measured_qty, uom, gross_amount, retention_pct,
        net_payable, status, custom_fields, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', ?, ?)`
    ).run(
      id,
      req.auth!.company.id,
      req.auth!.user.id,
      req.auth!.user.fullName,
      poNumber.trim(),
      projectName.trim(),
      billNumber.trim(),
      workDescription.trim(),
      measuredQty || 0,
      uom?.trim() || 'CUM',
      gross,
      retPct,
      net,
      JSON.stringify(customFields || {}),
      now
    );

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'ra_bill_submitted',
      moduleKey: 'verticals',
      targetId: id,
      summary: `Submitted RA Bill ${billNumber.trim()} ($${net.toFixed(2)} net payable)`,
      ipAddress: getClientIp(req),
    });

    const raBill = db.prepare('SELECT * FROM const_ra_bills WHERE id = ?').get(id);
    res.status(201).json({ ok: true, raBill });
  });

  const updateRaBillStatusHandler: RequestHandler = (req, res) => {
    const targetId = String(req.params.id);
    const existing = db
      .prepare('SELECT * FROM const_ra_bills WHERE id = ? AND company_id = ?')
      .get(targetId, req.auth!.company.id) as Record<string, unknown> | undefined;

    if (!existing) {
      res.status(404).json({ error: 'RA bill not found.' });
      return;
    }

    const { status } = req.body as { status?: 'Submitted' | 'Verified' | 'Approved' | 'Paid' | 'Rejected' };
    const valid = ['Submitted', 'Verified', 'Approved', 'Paid', 'Rejected'];
    if (!status || !valid.includes(status)) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }

    db.prepare('UPDATE const_ra_bills SET status = ? WHERE id = ? AND company_id = ?').run(
      status,
      targetId,
      req.auth!.company.id
    );

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'ra_bill_status_updated',
      moduleKey: 'verticals',
      targetId,
      summary: `RA Bill ${existing.bill_number} marked as ${status}`,
      ipAddress: getClientIp(req),
    });

    const updated = db.prepare('SELECT * FROM const_ra_bills WHERE id = ?').get(targetId);
    res.json({ ok: true, raBill: updated });
  };

  app.patch('/api/verticals/construction/ra-bills/:id/status', requireAuth, requireManagerOrAdmin, updateRaBillStatusHandler);
  app.put('/api/verticals/construction/ra-bills/:id/status', requireAuth, requireManagerOrAdmin, updateRaBillStatusHandler);

  app.post('/api/verticals/construction/rfis', requireAuth, (req, res) => {
    const role = req.auth!.user.role;
    const allowed = ['architect_consultant', 'site_engineer', 'admin', 'manager', 'staff'];
    if (!allowed.includes(role)) {
      res.status(403).json({ error: 'Access denied: role not permitted to create RFIs.' });
      return;
    }

    const {
      projectName,
      rfiCode,
      drawingNumber,
      revisionCode,
      title,
      locationGrid,
      checklistJson,
      customFields,
    } = req.body as {
      projectName?: string;
      rfiCode?: string;
      drawingNumber?: string;
      revisionCode?: string;
      title?: string;
      locationGrid?: string;
      checklistJson?: unknown[];
      customFields?: Record<string, unknown>;
    };

    if (!projectName?.trim() || !rfiCode?.trim() || !title?.trim()) {
      res.status(400).json({ error: 'projectName, rfiCode, and title are required.' });
      return;
    }

    const id = createId('rfi');
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO const_rfis (
        id, company_id, project_name, rfi_code, drawing_number, revision_code,
        title, location_grid, checklist_json, architect_user_id, architect_name,
        status, signoff_notes, signed_off_at, custom_fields, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', 'Pending_Inspection', '', '', ?, ?)`
    ).run(
      id,
      req.auth!.company.id,
      projectName.trim(),
      rfiCode.trim(),
      drawingNumber?.trim() || '',
      revisionCode?.trim() || 'Rev-0',
      title.trim(),
      locationGrid?.trim() || '',
      JSON.stringify(checklistJson || []),
      JSON.stringify(customFields || {}),
      now
    );

    const rfi = db.prepare('SELECT * FROM const_rfis WHERE id = ?').get(id);
    res.status(201).json({ ok: true, rfi });
  });

  const signoffRfiHandler: RequestHandler = (req, res) => {
    const role = req.auth!.user.role;
    const allowed = ['architect_consultant', 'admin', 'manager'];
    if (!allowed.includes(role)) {
      res.status(403).json({ error: 'Access denied: Architect, Manager or Administrator role required.' });
      return;
    }

    const targetId = String(req.params.id);
    const existing = db
      .prepare('SELECT * FROM const_rfis WHERE id = ? AND company_id = ?')
      .get(targetId, req.auth!.company.id) as Record<string, unknown> | undefined;

    if (!existing) {
      res.status(404).json({ error: 'RFI not found.' });
      return;
    }

    const { status, signoffNotes } = req.body as {
      status?: 'Approved' | 'Corrections_Required' | 'Rejected';
      signoffNotes?: string;
    };

    const valid = ['Approved', 'Corrections_Required', 'Rejected'];
    if (!status || !valid.includes(status)) {
      res.status(400).json({ error: 'Invalid sign-off status.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE const_rfis SET
        status = ?,
        signoff_notes = ?,
        architect_user_id = ?,
        architect_name = ?,
        signed_off_at = ?
       WHERE id = ? AND company_id = ?`
    ).run(
      status,
      signoffNotes?.trim() || '',
      req.auth!.user.id,
      req.auth!.user.fullName,
      now,
      targetId,
      req.auth!.company.id
    );

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'rfi_signed_off',
      moduleKey: 'verticals',
      targetId,
      summary: `Architect signed off RFI ${existing.rfi_code} (${status})`,
      ipAddress: getClientIp(req),
    });

    const updated = db.prepare('SELECT * FROM const_rfis WHERE id = ?').get(targetId);
    res.json({ ok: true, rfi: updated });
  };

  app.put('/api/verticals/construction/rfis/:id/signoff', requireAuth, signoffRfiHandler);
  app.patch('/api/verticals/construction/rfis/:id/signoff', requireAuth, signoffRfiHandler);

  // ============================================================================
  // Autonomous MinerU Document Ingestion Pipeline
  // ============================================================================
  app.get('/api/documents', requireAuth, (req, res) => {
    const role = req.auth!.user.role;
    const isExternalRestricted = !isInternalRole(role);

    let rows: Array<Record<string, unknown>>;
    if (isExternalRestricted) {
      rows = db
        .prepare('SELECT * FROM parsed_documents WHERE company_id = ? AND uploaded_by_user_id = ? ORDER BY created_at DESC')
        .all(req.auth!.company.id, req.auth!.user.id) as Array<Record<string, unknown>>;
    } else {
      rows = db
        .prepare('SELECT * FROM parsed_documents WHERE company_id = ? ORDER BY created_at DESC')
        .all(req.auth!.company.id) as Array<Record<string, unknown>>;
    }

    const documents = rows.map((r) => ({
      ...r,
      extracted_tables: parseJsonSafe(r.extracted_tables_json, []),
      metadata: parseJsonSafe(r.metadata_json, {}),
    }));

    res.json({ ok: true, documents });
  });

  app.post('/api/documents/parse', requireAuth, asyncRoute(async (req, res) => {
    const role = req.auth!.user.role;
    if (!isInternalRole(role)) {
      res.status(403).json({ error: 'Access denied: external roles cannot parse internal documents.' });
      return;
    }

    try {
      const parsedDoc = await parseDocumentWithMinerU(db, req.auth!, req.body as ParseDocumentPayload);
      res.status(201).json({ ok: true, document: parsedDoc });
    } catch (err: any) {
      const status = err.statusCode || 400;
      res.status(status).json({ error: err.message || 'Failed to parse document with MinerU.' });
    }
  }));

  // ============================================================================
  // Scoped MCP Bridge for Agentes Chat Architecture
  // ============================================================================
  app.get('/api/mcp/verticals/tools', requireAuth, (_req, res) => {
    res.json({ ok: true, tools: VERTICAL_MCP_TOOLS });
  });

  app.post('/api/mcp/verticals/call', requireAuth, (req, res) => {
    if (!isInternalRole(req.auth!.user.role)) {
      res.status(403).json({ error: 'Access denied: internal role required for MCP tool execution.' });
      return;
    }

    const { agentId, toolName, args, channelScope } = req.body as {
      agentId?: string;
      toolName?: string;
      args?: Record<string, unknown>;
      channelScope?: string;
    };

    if (!agentId?.trim() || !toolName?.trim()) {
      res.status(400).json({ error: 'agentId and toolName are required.' });
      return;
    }

    try {
      const result = invokeAgentesMcpTool(db, req.auth!, {
        agentId: agentId.trim(),
        toolName: toolName.trim(),
        args,
        channelScope,
      });
      res.json({ ok: true, ...result });
    } catch (err: any) {
      const status = err.statusCode || 400;
      res.status(status).json({ error: err.message || 'Failed to invoke MCP tool.' });
    }
  });

  app.get('/api/agentes/overview', requireAuth, (req, res) => {
    if (!isInternalRole(req.auth!.user.role)) {
      res.status(403).json({ error: 'Access denied: internal role required for Agentes overview.' });
      return;
    }

    ensureDefaultAgentes(db, req.auth!.company.id, req.auth!.user.id, req.auth!.user.fullName);

    const agents = db
      .prepare('SELECT * FROM agentes_agents WHERE company_id = ? ORDER BY created_at ASC')
      .all(req.auth!.company.id);

    const approvals = db
      .prepare('SELECT * FROM agentes_approvals WHERE company_id = ? ORDER BY created_at DESC')
      .all(req.auth!.company.id);

    const messages = db
      .prepare('SELECT * FROM agentes_messages WHERE company_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(req.auth!.company.id);

    res.json({
      ok: true,
      agents,
      approvals,
      messages,
      tools: VERTICAL_MCP_TOOLS,
    });
  });

  app.post('/api/agentes/agents', requireAuth, requireAdmin, (req, res) => {
    const { name, agentRole, monthlyBudgetUsd, allowedMcpTools, requireHitlApproval } = req.body as {
      name?: string;
      agentRole?: string;
      monthlyBudgetUsd?: number;
      allowedMcpTools?: string[];
      requireHitlApproval?: boolean | number;
    };

    if (!name?.trim() || !agentRole?.trim()) {
      res.status(400).json({ error: 'name and agentRole are required.' });
      return;
    }

    const id = createId('agent');
    const now = new Date().toISOString();
    const hitl = requireHitlApproval === false || requireHitlApproval === 0 ? 0 : 1;

    db.prepare(
      `INSERT INTO agentes_agents (
        id, company_id, name, agent_role, owner_user_id, owner_name,
        monthly_budget_usd, spent_usd, allowed_mcp_tools, require_hitl_approval,
        status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'active', ?)`
    ).run(
      id,
      req.auth!.company.id,
      name.trim(),
      agentRole.trim(),
      req.auth!.user.id,
      req.auth!.user.fullName,
      Number(monthlyBudgetUsd) || 100,
      JSON.stringify(allowedMcpTools || []),
      hitl,
      now
    );

    const agent = db.prepare('SELECT * FROM agentes_agents WHERE id = ?').get(id);
    res.status(201).json({ ok: true, agent });
  });

  app.patch('/api/agentes/agents/:id', requireAuth, requireAdmin, (req, res) => {
    const targetId = String(req.params.id);
    const existing = db
      .prepare('SELECT * FROM agentes_agents WHERE id = ? AND company_id = ?')
      .get(targetId, req.auth!.company.id) as Record<string, unknown> | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Agent not found in company.' });
      return;
    }

    const { monthlyBudgetUsd, status, allowedMcpTools, name } = req.body as {
      monthlyBudgetUsd?: number;
      status?: 'active' | 'paused' | 'revoked';
      allowedMcpTools?: string[];
      name?: string;
    };

    if (status !== undefined && status !== 'active' && status !== 'paused' && status !== 'revoked') {
      res.status(400).json({ error: "status must be 'active', 'paused', or 'revoked'." });
      return;
    }

    db.prepare(
      `UPDATE agentes_agents SET
        monthly_budget_usd = COALESCE(?, monthly_budget_usd),
        status = COALESCE(?, status),
        allowed_mcp_tools = COALESCE(?, allowed_mcp_tools),
        name = COALESCE(?, name)
       WHERE id = ? AND company_id = ?`
    ).run(
      monthlyBudgetUsd !== undefined ? Number(monthlyBudgetUsd) : null,
      status || null,
      allowedMcpTools !== undefined ? JSON.stringify(allowedMcpTools) : null,
      name?.trim() || null,
      targetId,
      req.auth!.company.id
    );

    if (status !== undefined && status !== existing.status) {
      recordAuditLog(db, {
        companyId: req.auth!.company.id,
        actorUserId: req.auth!.user.id,
        actorName: req.auth!.user.fullName,
        actorRole: req.auth!.user.role,
        action: 'agentes_agent_status_changed',
        moduleKey: 'agentes',
        targetId,
        summary: `Changed agent ${String(existing.name)} status from ${String(existing.status)} to ${status}`,
        ipAddress: getClientIp(req),
      });

      if (evidenceFlags.aiReceiptsEnabled) {
        appendProofEvent(db, {
          companyId: req.auth!.company.id,
          eventType: 'ai.agent_status_changed',
          subjectType: 'ai_agent',
          subjectId: targetId,
          actor: {
            userId: req.auth!.user.id,
            name: req.auth!.user.fullName,
            role: req.auth!.user.role,
          },
          payload: {
            agent_id: targetId,
            agent_name: String(existing.name),
            next_status: status,
            previous_status: String(existing.status),
          },
        });
      }
    }

    const updated = db.prepare('SELECT * FROM agentes_agents WHERE id = ?').get(targetId);
    res.json({ ok: true, agent: updated });
  });

  app.post('/api/agentes/chat', requireAuth, (req, res) => {
    if (!isInternalRole(req.auth!.user.role)) {
      res.status(403).json({ error: 'Access denied: internal role required for Agentes chat.' });
      return;
    }

    const { content, channelScope, targetAgentId, toolName, toolArgs } = req.body as {
      content?: string;
      channelScope?: string;
      targetAgentId?: string;
      toolName?: string;
      toolArgs?: Record<string, unknown>;
    };

    if (!content?.trim()) {
      res.status(400).json({ error: 'content is required.' });
      return;
    }

    const msgId = createId('msg');
    const now = new Date().toISOString();
    const channel = channelScope?.trim() || 'general';

    db.prepare(
      `INSERT INTO agentes_messages (
        id, company_id, channel_scope, sender_type, sender_id, sender_name,
        content, mcp_tool_called, approval_id, created_at
      ) VALUES (?, ?, ?, 'human', ?, ?, ?, ?, '', ?)`
    ).run(
      msgId,
      req.auth!.company.id,
      channel,
      req.auth!.user.id,
      req.auth!.user.fullName,
      content.trim(),
      toolName || '',
      now
    );

    const humanMessage = db.prepare('SELECT * FROM agentes_messages WHERE id = ?').get(msgId);

    let toolExecution: unknown = null;
    if (targetAgentId && toolName) {
      try {
        toolExecution = invokeAgentesMcpTool(db, req.auth!, {
          agentId: targetAgentId,
          toolName,
          args: toolArgs,
          channelScope: channel,
        });
      } catch (err: any) {
        toolExecution = { error: err.message, statusCode: err.statusCode || 400 };
      }
    }

    res.json({
      ok: true,
      message: humanMessage,
      toolExecution,
    });
  });

  app.post('/api/agentes/approvals/:id/decide', requireAuth, requireManagerOrAdmin, (req, res) => {
    const { decision } = req.body as { decision?: 'APPROVED' | 'REJECTED' };
    if (decision !== 'APPROVED' && decision !== 'REJECTED') {
      res.status(400).json({ error: "decision must be 'APPROVED' or 'REJECTED'." });
      return;
    }

    try {
      const result = decideAgentesApproval(db, req.auth!, String(req.params.id), decision);
      res.json(result);
    } catch (err: any) {
      const status = err.statusCode || 400;
      res.status(status).json({ error: err.message || 'Failed to decide approval.' });
    }
  });

  // --- KnifeLemon/Filee Universal Multi-Hop Conversion & Auto-Field Mapper ---
  app.get('/api/filee/formats', requireAuth, (_req, res) => {
    res.json({
      ok: true,
      catalog: FILEE_FORMAT_CATALOG,
      supportedRoutes: [
        { source: 'pdf', target: 'erp_auto_fields', route: findFileeConversionRoute('pdf', 'erp_auto_fields') },
        { source: 'xlsx', target: 'json', route: findFileeConversionRoute('xlsx', 'json') },
        { source: 'csv', target: 'sql', route: findFileeConversionRoute('csv', 'sql') },
        { source: 'json', target: 'tally_xml', route: findFileeConversionRoute('json', 'tally_xml') },
        { source: 'csv', target: 'xero_csv', route: findFileeConversionRoute('csv', 'xero_csv') },
        { source: 'docx', target: 'pdf', route: findFileeConversionRoute('docx', 'pdf') },
        { source: 'heic', target: 'webp', route: findFileeConversionRoute('heic', 'webp') },
      ],
      sampleMessyDocuments: SAMPLE_MESSY_DOCUMENTS,
    });
  });

  app.post('/api/filee/convert', requireAuth, (req, res) => {
    try {
      const { fileName, sourceFormat, targetFormat, content } = req.body as {
        fileName?: string;
        sourceFormat?: string;
        targetFormat?: string;
        content?: string;
      };

      if (!targetFormat) {
        res.status(400).json({ error: 'targetFormat is required.' });
        return;
      }

      const result = convertWithFileeEngine({
        fileName: String(fileName || 'document.dat'),
        sourceFormat: sourceFormat ? String(sourceFormat) : undefined,
        targetFormat: String(targetFormat),
        content: content ? String(content) : '',
      });

      res.json({ ok: true, ...result });
    } catch (err: any) {
      const status = err.statusCode || 400;
      res.status(status).json({ error: err.message || 'Filee conversion failed.' });
    }
  });

  app.post('/api/filee/parse-messy', requireAuth, (req, res) => {
    try {
      const { moduleKey, entityKey, rawText, contentBase64, fileName } = req.body as {
        moduleKey?: string;
        entityKey?: string;
        rawText?: string;
        contentBase64?: string;
        fileName?: string;
      };

      if (!entityKey) {
        res.status(400).json({ error: 'entityKey is required.' });
        return;
      }

      const result = parseAndAutoMapMessyData({
        moduleKey,
        entityKey,
        rawText,
        contentBase64,
        fileName,
      });

      res.json({ ok: true, ...result });
    } catch (err: any) {
      const status = err.statusCode || 400;
      res.status(status).json({ error: err.message || 'Failed to parse messy document.' });
    }
  });

  app.post('/api/filee/import', requireAuth, (req, res) => {
    try {
      const {
        moduleKey,
        entityKey,
        rawText,
        contentBase64,
        fileName,
        rows,
        autoCommit,
      } = req.body as {
        moduleKey?: string;
        entityKey?: string;
        rawText?: string;
        contentBase64?: string;
        fileName?: string;
        rows?: Array<Record<string, unknown>>;
        autoCommit?: boolean;
      };

      if (!entityKey) {
        res.status(400).json({ error: 'entityKey is required.' });
        return;
      }

      let rowsToImport = rows;
      let cleaningReport: CleaningReport | undefined;

      if (!rowsToImport || rowsToImport.length === 0 || rawText || contentBase64) {
        const parsed = parseAndAutoMapMessyData({
          moduleKey,
          entityKey,
          rawText,
          contentBase64,
          fileName,
        });
        rowsToImport = parsed.mappedRows;
        cleaningReport = parsed.cleaningReport;
      }

      if (autoCommit === false && rows === undefined) {
        res.json({
          ok: true,
          previewOnly: true,
          entityKey,
          targetFields: TARGET_SCHEMAS[entityKey] || [],
          mappedRows: rowsToImport,
          cleaningReport,
        });
        return;
      }

      const result = executeBulkEntityImport(db, req.auth!, {
        moduleKey,
        entityKey,
        rows: rowsToImport || [],
      });

      res.status(201).json({
        ...result,
        cleaningReport,
      });
    } catch (err: any) {
      const status = err.statusCode || 400;
      res.status(status).json({ error: err.message || 'Bulk import failed.' });
    }
  });

  // Shared by every /api/modules route: the user must have the module, and the entity must exist.
  // Replies 403/404 itself and returns null when the request cannot go on.
  const resolveEntity = (req: Request, res: Response) => {
    if (!isInternalRole(req.auth!.user.role)) {
      res.status(403).json({ error: 'Access denied: external roles cannot access internal modules.' });
      return null;
    }
    const moduleKey = req.params.moduleKey as ModuleKey;
    const entityKey = String(req.params.entityKey);
    if (!req.auth!.user.allowedModules.includes(moduleKey)) {
      res.status(403).json({ error: `Access denied for module ${moduleKey}.` });
      return null;
    }
    const entityDef = getModuleDefinition(moduleKey)?.entities?.find((e) => e.key === entityKey);
    const tableName = getEntityTableName(moduleKey, entityKey);
    if (!entityDef || !tableName) {
      res.status(404).json({ error: 'Unknown module or entity.' });
      return null;
    }
    return { moduleKey, entityKey, entityDef, tableName };
  };

  // --- CSV Export (Company & Module Scoped, Formula-Injection Safe) ---
  app.get('/api/modules/:moduleKey/:entityKey/export', requireAuth, (req, res) => {
    const resolved = resolveEntity(req, res);
    if (!resolved) return;
    const { moduleKey, entityKey, entityDef, tableName } = resolved;

    const rows = db
      .prepare(`SELECT * FROM ${tableName} WHERE company_id = ?`)
      .all(req.auth!.company.id) as Array<Record<string, unknown>>;

    if (moduleKey === 'finance' && entityKey === 'invoices') {
      const companyId = req.auth!.company.id;
      for (const row of rows) {
        if (!row.public_token) {
          const { token, expiresAt } = generatePortalToken(String(row.id), companyId);
          db.prepare('UPDATE fin_invoices SET public_token = ?, token_expires_at = ? WHERE id = ?').run(
            token,
            expiresAt,
            String(row.id)
          );
          row.public_token = token;
          row.token_expires_at = expiresAt;
        }
        const lineCount = (
          db.prepare('SELECT COUNT(*) as c FROM fin_invoice_line_items WHERE invoice_id = ?').get(String(row.id)) as { c: number }
        )?.c || 0;
        if (lineCount === 0) {
          const lineId = createId('li');
          const net = Number(row.net_amount || 0);
          const taxPct = Number(row.tax_rate_pct || 0);
          const taxAmt = Number(row.tax_amount || 0);
          const total = Number(row.total_amount || net + taxAmt);
          db.prepare(`
            INSERT INTO fin_invoice_line_items (id, invoice_id, company_id, description, quantity, unit_price, tax_rate_pct, tax_amount, line_total, position)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
          `).run(lineId, String(row.id), companyId, `${String(row.client_name || 'Standard')} - Services & Supplies`, 1, net, taxPct, taxAmt, total);
        }
      }
    }

    const extraFields = entityDef.fields.filter(
      (field) => !entityDef.columns.some((column) => column.key === field.key)
    );
    const headers = ['ID', ...entityDef.columns.map((c) => c.label), ...extraFields.map((field) => field.key)];
    const matrix = rows.map((row) => [
      row.id,
      ...entityDef.columns.map((c) => row[c.key]),
      ...extraFields.map((field) => row[field.key]),
    ]);
    const csv = buildCsvDocument(headers, matrix);

    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'export_csv',
      moduleKey,
      entityKey,
      summary: `Exported ${rows.length} ${entityDef.label} rows to CSV`,
      ipAddress: getClientIp(req),
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${req.auth!.company.slug}-${moduleKey}-${entityKey}.csv"`
    );
    res.send(csv);
  });

  // --- Bulk Import (Module-Scoped via Filee Engine) ---
  app.post('/api/modules/:moduleKey/:entityKey/import', requireAuth, (req, res) => {
    const resolved = resolveEntity(req, res);
    if (!resolved) return;
    const { moduleKey, entityKey } = resolved;

    try {
      const body = (req.body ?? {}) as {
        rawText?: string;
        contentBase64?: string;
        fileName?: string;
        rows?: Array<Record<string, unknown>>;
        autoCommit?: boolean;
      };

      let rowsToImport = body.rows;
      let cleaningReport: CleaningReport | undefined;

      if (!rowsToImport || rowsToImport.length === 0 || body.rawText || body.contentBase64) {
        const parsed = parseAndAutoMapMessyData({
          moduleKey,
          entityKey,
          rawText: body.rawText,
          contentBase64: body.contentBase64,
          fileName: body.fileName,
        });
        rowsToImport = parsed.mappedRows;
        cleaningReport = parsed.cleaningReport;
      }

      if (body.autoCommit === false && body.rows === undefined) {
        res.json({
          ok: true,
          previewOnly: true,
          entityKey,
          targetFields: TARGET_SCHEMAS[entityKey] || [],
          mappedRows: rowsToImport,
          cleaningReport,
        });
        return;
      }

      const result = executeBulkEntityImport(db, req.auth!, {
        moduleKey,
        entityKey,
        rows: rowsToImport || [],
      });

      res.status(201).json({
        ...result,
        cleaningReport,
      });
    } catch (err: any) {
      const status = err.statusCode || 400;
      res.status(status).json({ error: err.message || 'Failed to import module data.' });
    }
  });

  app.get('/api/finance/gst-profile', requireAuth, requireModule('finance'), (req, res) => {
    const row = db
      .prepare('SELECT profile_json FROM fin_gst_profiles WHERE company_id = ?')
      .get(req.auth!.company.id) as { profile_json: string } | undefined;
    res.setHeader('Cache-Control', 'no-store');
    res.json({ profile: row ? parseJsonSafe<GSTCompanyProfile | null>(row.profile_json, null) : null });
  });

  app.put('/api/finance/gst-profile', requireAuth, requireModule('finance'), requireAdmin, (req, res) => {
    const profile = parseGstProfile(req.body?.profile);
    if (!profile) {
      res.status(400).json({ error: 'Provide all supplier profile fields as strings.' });
      return;
    }
    const errors = validateGSTProfile(profile);
    if (errors.length) {
      res.status(400).json({ error: errors.join(' ') });
      return;
    }

    db.prepare(
      `INSERT INTO fin_gst_profiles (company_id, profile_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(company_id) DO UPDATE SET profile_json = excluded.profile_json, updated_at = excluded.updated_at`
    ).run(req.auth!.company.id, JSON.stringify(profile), new Date().toISOString());
    recordAuditLog(db, {
      companyId: req.auth!.company.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'gst_profile_updated',
      moduleKey: 'finance',
      entityKey: 'invoices',
      targetId: req.auth!.company.id,
      summary: 'Updated company GST invoice profile',
      ipAddress: getClientIp(req),
    });
    res.json({ profile });
  });

  app.get('/api/finance/invoices/:id/gst-details', requireAuth, requireModule('finance'), (req, res) => {
    const invoiceId = String(req.params.id);
    const invoice = db
      .prepare('SELECT id FROM fin_invoices WHERE id = ? AND company_id = ?')
      .get(invoiceId, req.auth!.company.id);
    if (!invoice) {
      res.status(404).json({ error: 'Invoice not found in your company.' });
      return;
    }
    const row = db
      .prepare('SELECT details_json FROM fin_gst_invoice_details WHERE invoice_id = ? AND company_id = ?')
      .get(invoiceId, req.auth!.company.id) as { details_json: string } | undefined;
    res.setHeader('Cache-Control', 'no-store');
    res.json({ details: row ? parseJsonSafe<GSTInvoiceDetails | null>(row.details_json, null) : null });
  });

  app.put('/api/finance/invoices/:id/gst-details', requireAuth, requireModule('finance'), (req, res) => {
    const invoiceId = String(req.params.id);
    const companyId = req.auth!.company.id;
    const invoice = db
      .prepare('SELECT invoice_number FROM fin_invoices WHERE id = ? AND company_id = ?')
      .get(invoiceId, companyId) as { invoice_number: string } | undefined;
    if (!invoice) {
      res.status(404).json({ error: 'Invoice not found in your company.' });
      return;
    }

    const invoiceNumber =
      typeof req.body?.invoiceNumber === 'string' ? req.body.invoiceNumber.trim().toUpperCase() : '';
    const details = parseGstDetails(req.body?.details);
    if (!details) {
      res.status(400).json({ error: 'Provide a complete GST invoice document.' });
      return;
    }
    const profileRow = db
      .prepare('SELECT profile_json FROM fin_gst_profiles WHERE company_id = ?')
      .get(companyId) as { profile_json: string } | undefined;
    if (!profileRow) {
      res.status(400).json({ error: 'Save the company GST profile before creating a GST invoice.' });
      return;
    }
    const profile = parseJsonSafe<GSTCompanyProfile | null>(profileRow.profile_json, null);
    if (!profile) {
      res.status(500).json({ error: 'The saved company GST profile could not be read.' });
      return;
    }
    const profileErrors = validateGSTProfile(profile);
    const invoiceErrors = validateGSTInvoice(invoiceNumber, details);
    if (profileErrors.length || invoiceErrors.length) {
      res.status(400).json({ error: [...profileErrors, ...invoiceErrors].join(' ') });
      return;
    }

    const duplicate = db
      .prepare('SELECT id FROM fin_invoices WHERE company_id = ? AND invoice_number = ? AND id != ?')
      .get(companyId, invoiceNumber, invoiceId);
    if (duplicate) {
      res.status(409).json({ error: 'Another invoice in your company already uses this invoice number.' });
      return;
    }

    const existing = db
      .prepare('SELECT details_json FROM fin_gst_invoice_details WHERE invoice_id = ? AND company_id = ?')
      .get(invoiceId, companyId) as { details_json: string } | undefined;
    const previousDetails = existing
      ? parseJsonSafe<GSTInvoiceDetails | null>(existing.details_json, null)
      : null;
    if (previousDetails?.irp.irn) {
      res.status(409).json({ error: 'IRP-reported invoices are locked. Issue a credit or debit note for corrections.' });
      return;
    }

    const sealedInvoice = db.prepare('SELECT signature_digest FROM fin_invoices WHERE id=? AND company_id=?').get(invoiceId,companyId) as {signature_digest?:string};
    if (sealedInvoice.signature_digest) {
      res.status(409).json({error:'This invoice is digitally signed. Issue a corrected invoice before changing GST contents.'});
      return;
    }

    const totals = calculateGST(profile.stateCode, details.placeOfSupplyCode, details.items);
    const savedDetails: GSTInvoiceDetails = {
      ...details,
      supplierProfile: profile,
      billTo: { ...details.billTo, gstin: details.billTo.gstin.toUpperCase() },
      shipTo: { ...details.shipTo, gstin: details.shipTo.gstin.toUpperCase() },
    };
    const taxAmount = totals.cgst + totals.sgst + totals.igst;
    const effectiveTaxRate = totals.taxableValue ? (taxAmount / totals.taxableValue) * 100 : 0;
    const now = new Date().toISOString();
    const save = db.prepare(
      `INSERT INTO fin_gst_invoice_details (invoice_id, company_id, details_json, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(invoice_id) DO UPDATE SET
         company_id = excluded.company_id,
         details_json = excluded.details_json,
         updated_at = excluded.updated_at`
    );
    try {
      db.exec('BEGIN IMMEDIATE');
      save.run(invoiceId, companyId, JSON.stringify(savedDetails), now);
      db.prepare(
        `UPDATE fin_invoices SET invoice_number = ?, net_amount = ?, tax_rate_pct = ?, tax_amount = ?, total_amount = ?, updated_at = ?
         WHERE id = ? AND company_id = ?`
      ).run(invoiceNumber, totals.taxableValue, effectiveTaxRate, taxAmount, totals.grandTotal, now, invoiceId, companyId);

      const currentInv = db.prepare('SELECT public_token FROM fin_invoices WHERE id = ?').get(invoiceId) as { public_token?: string } | undefined;
      if (!currentInv?.public_token) {
        const generated = generatePortalToken(invoiceId, companyId);
        db.prepare('UPDATE fin_invoices SET public_token = ?, token_expires_at = ? WHERE id = ?').run(generated.token, generated.expiresAt, invoiceId);
      }

      // Sync fin_invoice_line_items with GST items so client portal view stays in perfect sync
      db.prepare('DELETE FROM fin_invoice_line_items WHERE invoice_id = ? AND company_id = ?').run(invoiceId, companyId);
      const insertLine = db.prepare(`
        INSERT INTO fin_invoice_line_items (id, invoice_id, company_id, description, quantity, unit_price, tax_rate_pct, tax_amount, line_total, position)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      totals.items.forEach((item, pos) => {
        const itemTax = totals.isInterstate ? item.igstAmount : (item.cgstAmount + item.sgstAmount);
        insertLine.run(createId('li'), invoiceId, companyId, item.description || `Item ${pos + 1}`, item.quantity, item.unitRate, item.gstRate, itemTax, item.total, pos);
      });

      recordAuditLog(db, {
        companyId,
        actorUserId: req.auth!.user.id,
        actorName: req.auth!.user.fullName,
        actorRole: req.auth!.user.role,
        action: 'gst_invoice_updated',
        moduleKey: 'finance',
        entityKey: 'invoices',
        targetId: invoiceId,
        summary: `Saved GST ${details.documentType} ${invoiceNumber}`,
        ipAddress: getClientIp(req),
      });
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    res.json({ details: savedDetails, totals });
  });

  // --- Generic Registry-Driven Multi-Tenant CRUD ---
  app.get('/api/modules/:moduleKey/:entityKey', requireAuth, (req, res) => {
    const resolved = resolveEntity(req, res);
    if (!resolved) return;
    const { moduleKey, entityKey, entityDef, tableName } = resolved;

    const q = String(req.query.q ?? '').trim().toLowerCase();
    const rows = db
      .prepare(`SELECT * FROM ${tableName} WHERE company_id = ?`)
      .all(req.auth!.company.id) as Array<Record<string, unknown>>;

    if (moduleKey === 'finance' && entityKey === 'invoices') {
      const companyId = req.auth!.company.id;
      for (const row of rows) {
        if (!row.public_token) {
          const { token, expiresAt } = generatePortalToken(String(row.id), companyId);
          db.prepare('UPDATE fin_invoices SET public_token = ?, token_expires_at = ? WHERE id = ?').run(
            token,
            expiresAt,
            String(row.id)
          );
          row.public_token = token;
          row.token_expires_at = expiresAt;
        }
        const lineCount = (
          db.prepare('SELECT COUNT(*) as c FROM fin_invoice_line_items WHERE invoice_id = ?').get(String(row.id)) as { c: number }
        )?.c || 0;
        if (lineCount === 0) {
          const lineId = createId('li');
          const net = Number(row.net_amount || 0);
          const taxPct = Number(row.tax_rate_pct || 0);
          const taxAmt = Number(row.tax_amount || 0);
          const total = Number(row.total_amount || net + taxAmt);
          db.prepare(`
            INSERT INTO fin_invoice_line_items (id, invoice_id, company_id, description, quantity, unit_price, tax_rate_pct, tax_amount, line_total, position)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
          `).run(lineId, String(row.id), companyId, `${String(row.client_name || 'Standard')} - Services & Supplies`, 1, net, taxPct, taxAmt, total);
        }
      }
    }

    const filtered = q
      ? rows.filter((row) =>
          entityDef.searchKeys.some((k) =>
            String(row[k] ?? '').toLowerCase().includes(q)
          )
        )
      : rows;

    const totalCount = filtered.length;
    let resultRows = [...filtered].reverse();

    let extraOptions: Record<string, Array<{ value: string; label: string }>> | undefined;
    if (moduleKey === 'inventory' && entityKey === 'movements') {
      const products = db
        .prepare('SELECT id, sku, name, stock_qty FROM inv_products WHERE company_id = ?')
        .all(req.auth!.company.id) as Array<{
        id: string;
        sku: string;
        name: string;
        stock_qty: number;
      }>;
      extraOptions = {
        product_id: products.map((p) => ({
          value: p.id,
          label: `${p.sku} — ${p.name} (In stock: ${p.stock_qty})`,
        })),
      };
    }

    if (req.query.limit !== undefined || req.query.offset !== undefined) {
      const limit = Math.min(250, Math.max(1, Number(req.query.limit) || 50));
      const offset = Math.max(0, Number(req.query.offset) || 0);
      resultRows = resultRows.slice(offset, offset + limit);
      res.json({
        rows: resultRows,
        total: totalCount,
        limit,
        offset,
        extraOptions,
      });
      return;
    }

    res.json({ rows: resultRows, total: totalCount, extraOptions });
  });

  app.post('/api/modules/:moduleKey/:entityKey', requireAuth, asyncRoute(async (req, res) => {
    const resolved = resolveEntity(req, res);
    if (!resolved) return;
    const { moduleKey, entityKey, entityDef, tableName } = resolved;

    // Invoice state transitions (including status=paid/void) are a finance
    // manager action; the dedicated invoice API enforces the same rule.
    if (
      moduleKey === 'finance' &&
      entityKey === 'invoices' &&
      req.auth!.user.role !== 'admin' &&
      req.auth!.user.role !== 'manager'
    ) {
      res.status(403).json({ error: 'Manager or Administrator role is required to create invoices.' });
      return;
    }

    const companyId = req.auth!.company.id;
    const payload = (req.body ?? {}) as Record<string, unknown>;

    const hp = validateHoneypot(payload);
    if (!hp.ok) {
      res.status(400).json({ error: hp.error });
      return;
    }

    for (const field of entityDef.fields) {
      if (field.required) {
        const val = payload[field.key];
        if (val === undefined || val === null || String(val).trim() === '') {
          res.status(400).json({ error: `${field.label} is required.` });
          return;
        }
      }
    }

    if (moduleKey === 'crm' && entityKey === 'contacts' && payload.email) {
      const emailGuard = await validateEmailGuard(db, String(payload.email), {
        companyId,
        rejectPlusAliases: false,
      });
      if (!emailGuard.valid) {
        res.status(400).json({ error: emailGuard.reason || 'Invalid contact email address.' });
        return;
      }
    }

    if (moduleKey === 'inventory' && entityKey === 'movements') {
      try {
        const result = executeStockMovement(db, companyId, {
          product_id: String(payload.product_id),
          delta_qty: Number(payload.delta_qty),
          reason: String(payload.reason),
        });
        recordAuditLog(db, {
          companyId,
          actorUserId: req.auth!.user.id,
          actorName: req.auth!.user.fullName,
          actorRole: req.auth!.user.role,
          action: 'stock_movement',
          moduleKey,
          entityKey,
          targetId: String(result.movement.id ?? ''),
          summary: `Stock movement ${Number(payload.delta_qty) > 0 ? '+' : ''}${payload.delta_qty} on ${String(result.updatedProduct.sku ?? payload.product_id)} (${String(payload.reason)})`,
          ipAddress: getClientIp(req),
        });
        res.status(201).json({ row: result.movement, lowStockTriggered: result.lowStockTriggered });
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
      }
      return;
    }

    const id = createId(entityKey.slice(0, 3));
    const record: Record<string, unknown> = {
      id,
      company_id: companyId,
    };

    for (const field of entityDef.fields) {
      const raw = payload[field.key];
      if (field.type === 'number') {
        const num = Number(raw ?? field.defaultValue ?? 0);
        if (!Number.isFinite(num)) {
          res.status(400).json({ error: `${field.label} must be a valid number.` });
          return;
        }
        record[field.key] = num;
      } else {
        record[field.key] = String(raw ?? field.defaultValue ?? '').trim();
      }
    }

    if (moduleKey === 'finance' && entityKey === 'invoices') {
      const computed = computeInvoiceAmounts(
        Number(record.net_amount),
        Number(record.tax_rate_pct),
        String(record.due_date),
        String(record.status)
      );
      Object.assign(record, computed);
      const { token, expiresAt } = generatePortalToken(id, companyId);
      record.public_token = token;
      record.token_expires_at = expiresAt;
      record.created_at = new Date().toISOString();
      record.updated_at = new Date().toISOString();
    }

    if (moduleKey === 'recruitment' && entityKey === 'candidates' && record.stage === 'Hired') {
      const hireError = candidateHireAuthorizationError(db, req.auth!.user, companyId);
      if (hireError) {
        res.status(403).json({ error: hireError });
        return;
      }
    }

    if (moduleKey === 'support' && entityKey === 'tickets') {
      record.created_at = new Date().toISOString().slice(0, 10);
    }

    if (moduleKey === 'crm' && entityKey === 'communications') {
      record.tenant_id = companyId;
      record.body_text = String(record.body ?? '');
      record.sent_at = String(record.occurred_at ?? new Date().toISOString());
      record.created_at = new Date().toISOString();
    }

    const columns = Object.keys(record);
    const placeholders = columns.map(() => '?').join(', ');
    const values = columns.map((c) => record[c] as string | number | null);

    db.prepare(
      `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders})`
    ).run(...values);

    if (moduleKey === 'finance' && entityKey === 'invoices') {
      const lineId = createId('li');
      const net = Number(record.net_amount || 0);
      const taxPct = Number(record.tax_rate_pct || 0);
      const taxAmt = Number(record.tax_amount || 0);
      const total = Number(record.total_amount || net + taxAmt);
      db.prepare(`
        INSERT INTO fin_invoice_line_items (id, invoice_id, company_id, description, quantity, unit_price, tax_rate_pct, tax_amount, line_total, position)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      `).run(lineId, id, companyId, `${String(record.client_name || 'Standard')} - Services & Supplies`, 1, net, taxPct, taxAmt, total);
    }

    const labelVal = String(
      record.title ??
        record.full_name ??
        record.name ??
        record.invoice_number ??
        record.sku ??
        record.po_number ??
        record.ticket_code ??
        id
    );
    recordAuditLog(db, {
      companyId,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'record_created',
      moduleKey,
      entityKey,
      targetId: id,
      summary: `Created ${entityDef.singularLabel}: ${labelVal}`,
      ipAddress: getClientIp(req),
    });

    if (moduleKey === 'crm' && entityKey === 'deals' && (record.stage === 'Won' || record.stage === 'Closed-Won')) {
      triggerAutomation(db, companyId, 'deal_won', {
        title: `Deal Won: ${record.title}`,
        message: `${record.account_name} ($${Number(record.value).toLocaleString()}) closed Won.`,
        moduleKey: 'crm',
        taskTitle: `Kickoff onboarding for ${record.account_name}`,
        projectName: 'Customer Onboarding',
      });
      try {
        onDealClosedWon(db, id, companyId, req.auth!.user.id);
      } catch (err) {
        console.error('Auto-invoicing error on deal won:', err);
      }
    }

    if (moduleKey === 'support' && entityKey === 'tickets') {
      triggerAutomation(db, companyId, 'ticket_created', {
        title: `New Support Ticket: ${record.ticket_code}`,
        message: `${record.subject} (${record.customer_name}) assigned to ${record.assignee_name}.`,
        moduleKey: 'support',
      });
    }

    if (moduleKey === 'recruitment' && entityKey === 'candidates' && record.stage === 'Hired') {
      hireCandidateToHr(db, companyId, id);
    }

    const created = db
      .prepare(`SELECT * FROM ${tableName} WHERE id = ? AND company_id = ?`)
      .get(id, companyId);
    res.status(201).json({ row: created });
  }));

  app.put('/api/modules/:moduleKey/:entityKey/:id', requireAuth, (req, res) => {
    const resolved = resolveEntity(req, res);
    if (!resolved) return;
    const { moduleKey, entityKey, entityDef, tableName } = resolved;
    const recordId = String(req.params.id);

    if (
      moduleKey === 'finance' &&
      entityKey === 'invoices' &&
      req.auth!.user.role !== 'admin' &&
      req.auth!.user.role !== 'manager'
    ) {
      res.status(403).json({ error: 'Manager or Administrator role is required to change invoices.' });
      return;
    }
    if (entityDef.allowEdit === false) {
      res.status(404).json({ error: 'Entity cannot be edited.' });
      return;
    }

    const companyId = req.auth!.company.id;
    const existing = db
      .prepare(`SELECT * FROM ${tableName} WHERE id = ? AND company_id = ?`)
      .get(recordId, companyId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Record not found in your company.' });
      return;
    }
    if (
      moduleKey === 'finance' &&
      entityKey === 'invoices' &&
      db
        .prepare('SELECT 1 FROM fin_gst_invoice_details WHERE invoice_id = ? AND company_id = ?')
        .get(recordId, companyId)
    ) {
      res.status(409).json({ error: 'Use the GST invoice editor to keep the invoice totals and line items in sync.' });
      return;
    }

    const payload = (req.body ?? {}) as Record<string, unknown>;
    for (const field of entityDef.fields) {
      if (field.required) {
        const val = payload[field.key];
        if (val === undefined || val === null || String(val).trim() === '') {
          res.status(400).json({ error: `${field.label} is required.` });
          return;
        }
      }
    }

    const updates: Record<string, unknown> = {};
    for (const field of entityDef.fields) {
      const raw = payload[field.key];
      if (field.type === 'number') {
        const num = Number(raw ?? 0);
        if (!Number.isFinite(num)) {
          res.status(400).json({ error: `${field.label} must be a valid number.` });
          return;
        }
        updates[field.key] = num;
      } else {
        updates[field.key] = String(raw ?? '').trim();
      }
    }

    if (moduleKey === 'finance' && entityKey === 'invoices' && existing.signature_digest) {
      const sealedFields = ['invoice_number','client_name','net_amount','tax_rate_pct','due_date','po_number','currency'];
      if (sealedFields.some(key => key in updates && String(updates[key] ?? '') !== String(existing[key] ?? ''))) {
        res.status(409).json({error:'This invoice is digitally signed. Issue a corrected invoice instead of changing its sealed contents.'});
        return;
      }
    }

    if (moduleKey === 'recruitment' && entityKey === 'candidates' && String(updates.stage ?? '') === 'Hired') {
      const hireError = candidateHireAuthorizationError(db, req.auth!.user, companyId);
      if (hireError) {
        res.status(403).json({ error: hireError });
        return;
      }
    }

    if (moduleKey === 'finance' && entityKey === 'invoices') {
      const computed = computeInvoiceAmounts(
        Number(updates.net_amount),
        Number(updates.tax_rate_pct),
        String(updates.due_date),
        String(updates.status)
      );
      if (existing.signature_digest) updates.status = computed.status;
      else Object.assign(updates, computed);
      if (!existing.public_token) {
        const { token, expiresAt } = generatePortalToken(recordId, companyId);
        updates.public_token = token;
        updates.token_expires_at = expiresAt;
      }
      updates.updated_at = new Date().toISOString();
    }

    const setClauses = Object.keys(updates).map((k) => `${k} = ?`);
    const values = Object.keys(updates).map((k) => updates[k] as string | number | null);

    db.prepare(
      `UPDATE ${tableName} SET ${setClauses.join(', ')} WHERE id = ? AND company_id = ?`
    ).run(...values, recordId, companyId);

    if (moduleKey === 'finance' && entityKey === 'invoices' && !existing.signature_digest) {
      const lineCount = (
        db.prepare('SELECT COUNT(*) as c FROM fin_invoice_line_items WHERE invoice_id = ?').get(recordId) as { c: number }
      )?.c || 0;
      const net = Number(updates.net_amount !== undefined ? updates.net_amount : (existing.net_amount ?? 0));
      const taxPct = Number(updates.tax_rate_pct !== undefined ? updates.tax_rate_pct : (existing.tax_rate_pct ?? 0));
      const taxAmt = Number(updates.tax_amount !== undefined ? updates.tax_amount : (existing.tax_amount ?? 0));
      const total = Number(updates.total_amount !== undefined ? updates.total_amount : (existing.total_amount ?? (net + taxAmt)));
      if (lineCount === 0) {
        const lineId = createId('li');
        db.prepare(`
          INSERT INTO fin_invoice_line_items (id, invoice_id, company_id, description, quantity, unit_price, tax_rate_pct, tax_amount, line_total, position)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
        `).run(lineId, recordId, companyId, `${String(updates.client_name || existing.client_name || 'Standard')} - Services & Supplies`, 1, net, taxPct, taxAmt, total);
      } else {
        db.prepare(`
          UPDATE fin_invoice_line_items SET unit_price = ?, tax_rate_pct = ?, tax_amount = ?, line_total = ?
          WHERE invoice_id = ? AND position = 0
        `).run(net, taxPct, taxAmt, total, recordId);
      }
    }

    const labelVal = String(
      updates.title ??
        updates.full_name ??
        updates.name ??
        updates.invoice_number ??
        updates.sku ??
        updates.po_number ??
        recordId
    );
    recordAuditLog(db, {
      companyId,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      actorRole: req.auth!.user.role,
      action: 'record_updated',
      moduleKey,
      entityKey,
      targetId: recordId,
      summary: `Updated ${entityDef.singularLabel}: ${labelVal}`,
      ipAddress: getClientIp(req),
    });

    if (
      moduleKey === 'crm' &&
      entityKey === 'deals' &&
      (updates.stage === 'Won' || updates.stage === 'Closed-Won') &&
      existing.stage !== 'Won' &&
      existing.stage !== 'Closed-Won'
    ) {
      triggerAutomation(db, companyId, 'deal_won', {
        title: `Deal Won: ${updates.title}`,
        message: `${updates.account_name} ($${Number(updates.value).toLocaleString()}) transitioned to Won.`,
        moduleKey: 'crm',
        taskTitle: `Kickoff onboarding for ${updates.account_name}`,
        projectName: 'Customer Onboarding',
      });
      try {
        onDealClosedWon(db, recordId, companyId, req.auth!.user.id);
      } catch (err) {
        console.error('Auto-invoicing error on deal update won:', err);
      }
    }

    if (
      moduleKey === 'recruitment' &&
      entityKey === 'candidates' &&
      updates.stage === 'Hired' &&
      existing.stage !== 'Hired'
    ) {
      hireCandidateToHr(db, companyId, recordId);
    }

    const updated = db
      .prepare(`SELECT * FROM ${tableName} WHERE id = ? AND company_id = ?`)
      .get(recordId, companyId);
    res.json({ row: updated });
  });

  app.delete(
    '/api/modules/:moduleKey/:entityKey/:id',
    requireAuth,
    requireManagerOrAdmin,
    (req, res) => {
      const resolved = resolveEntity(req, res);
      if (!resolved) return;
      const { moduleKey, entityKey, entityDef, tableName } = resolved;
      const recordId = String(req.params.id);
      if (entityDef.allowDelete === false) {
        res.status(404).json({ error: 'Entity cannot be deleted.' });
        return;
      }

      const result = db
        .prepare(`DELETE FROM ${tableName} WHERE id = ? AND company_id = ?`)
        .run(recordId, req.auth!.company.id);

      if (result.changes === 0) {
        res.status(404).json({ error: 'Record not found in your company.' });
        return;
      }

      recordAuditLog(db, {
        companyId: req.auth!.company.id,
        actorUserId: req.auth!.user.id,
        actorName: req.auth!.user.fullName,
        actorRole: req.auth!.user.role,
        action: 'record_deleted',
        moduleKey,
        entityKey,
        targetId: recordId,
        summary: `Deleted ${entityDef.singularLabel} (${recordId})`,
        ipAddress: getClientIp(req),
      });

      res.json({ ok: true });
    }
  );

  registerInvoicingRoutes(app, db, requireAuth, requireManagerOrAdmin, requireModule('finance'));
  registerDekaeMilRoutes(app, db, requireAuth);
  registerEvidenceRoutes(app, db, {
    requireAuth,
    requireManagerOrAdmin,
    requireCrm: requireModule('crm'),
    flags: evidenceFlags,
    consumeRateLimit: (key, maxRequests, windowMs) =>
      rateLimiter.consume(key, maxRequests, windowMs),
  });

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) { next(err); return; }
    const status = err?.type === 'entity.too.large' ? 413 : err instanceof SyntaxError ? 400 : 500;
    res.status(status).json({ error: status === 500 ? 'Request could not be completed.' : 'Invalid request body.' });
  });
  return app;
}
