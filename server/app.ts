import crypto from 'node:crypto';
import { trustedSsoSubject } from './sso';
import { DatabaseSync } from 'node:sqlite';
import compression from 'compression';
import express, { NextFunction, Request, Response, RequestHandler } from 'express';
import { ALL_MODULE_KEYS, getModuleDefinition } from '../src/config/moduleRegistry';
import { Company, ModuleKey, UserProfile, UserRole } from '../src/types/bizsuite';
import { getEntityTableName } from './entityTableMap';
import { answerExecutiveQuestion } from './assistant';
import { processZeroHallucinationQuery } from './cipherAi';
import { buildCompanyObsidianVault } from './vaultExporter';
import { createId, hashPassword, verifyPassword } from './db';
import {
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
  isSafeSameOrigin,
  SlidingWindowRateLimiter,
  validatePasswordStrength,
} from './security';

interface AuthenticatedContext {
  user: UserProfile;
  company: Company;
  tokenHash: string;
}

export interface CreateAppOptions {
  authRateLimit?: number;
  aiRateLimit?: number;
  paymentsEnabled?: boolean;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedContext;
    }
  }
}

const COOKIE_NAME = 'bizsuite_sid';

// Express 4 does not forward rejected handler promises to error middleware.
export const asyncRoute = (handler: RequestHandler): RequestHandler => (req, res, next) => {
  Promise.resolve().then(() => handler(req, res, next)).catch(next);
};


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
  const app = express();
  const rateLimiter = new SlidingWindowRateLimiter();
  const authRateLimit = options.authRateLimit ?? 30;
  const aiRateLimit = options.aiRateLimit ?? 25;
  const paymentsEnabled = options.paymentsEnabled ?? process.env.PAYMENTS_ENABLED === '1';

  app.disable('x-powered-by');
  app.use(compression());
  // Only behind a reverse proxy (nginx, a load balancer) should its X-Forwarded-For be believed.
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Baseline security headers for every response
  app.use((req, res, next) => {
    // Begin with a short host-only policy; do not assume subdomains are HTTPS-ready.
    if (req.secure) res.setHeader('Strict-Transport-Security', 'max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    const production = process.env.NODE_ENV === 'production';
    const strictCsp = production && process.env.CSP_STRICT === '1';
    res.setHeader('Content-Security-Policy', buildContentSecurityPolicy(strictCsp));
    // Browser compatibility must be demonstrated before strict enforcement is activated.
    if (production && !strictCsp) {
      res.setHeader('Content-Security-Policy-Report-Only', buildContentSecurityPolicy(true));
    }
    next();
  });

  // Origin CSRF defense on mutating API calls
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const origin = req.headers.origin;
      // Never derive the expected origin from a caller-controlled forwarded host.
      const host = process.env.PUBLIC_ORIGIN
        ? new URL(process.env.PUBLIC_ORIGIN).host
        : req.headers.host;
      if (process.env.PUBLIC_ORIGIN && origin && origin !== process.env.PUBLIC_ORIGIN) {
        res.status(403).json({ error: 'Cross-origin mutation rejected.' });
        return;
      }
      if (!isSafeSameOrigin(origin, host)) {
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
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        res.status(400).json({ error: 'A JSON object is required.' });
        return;
      }
      const fields: Record<string, number> = req.path.startsWith('/auth/')
        ? { email: 254, password: 128, companyName: 200, industry: 200, fullName: 200 }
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
      'Canonical: https://ciphersuite.software/.well-known/security.txt',
      'Policy: https://ciphersuite.software/security',
      '',
    ].join('\n'));
  });

  app.get('/robots.txt', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.type('text/plain').send('User-agent: *\nAllow: /\n');
  });

  app.get('/sitemap.xml', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://ciphersuite.software/</loc></url><url><loc>https://ciphersuite.software/security</loc></url></urlset>');
  });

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
    const { name, email, companyName, phone, inquiryType, message } = req.body || {};
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Please enter your full name (minimum 2 characters).' });
      return;
    }
    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Please enter a valid business email address.' });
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
                c.id as c_id, c.name as c_name, c.slug as c_slug, c.industry as c_industry, c.created_at as c_created_at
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
        allowedModules,
        createdAt: row.u_created_at,
      },
      company: {
        id: row.c_id,
        name: row.c_name,
        slug: row.c_slug,
        industry: row.c_industry,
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
    if (req.auth.user.role === 'staff') {
      res.status(403).json({
        error: 'Manager or Administrator role is required to delete records.',
      });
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

  // --- Auth Routes ---
  app.get('/api/auth/config', (_req, res) => {
    res.json({ sso: Boolean(process.env.OIDC_ISSUER && process.env.SSO_GATEWAY_SECRET),
      passwordLogin: process.env.DISABLE_PASSWORD_LOGIN !== '1',
      demo: process.env.NODE_ENV !== 'production' });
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
    issueSession(req, res, user.id, user.company_id);
    res.redirect('/?view=login');
  });

  app.get('/api/auth/me', (req, res) => {
    const ctx = loadSession(req);
    if (!ctx) {
      res.json({ authenticated: false });
      return;
    }
    const unreadRow = db
      .prepare(
        'SELECT COUNT(*) as count FROM notifications WHERE company_id = ? AND user_id = ? AND is_read = 0 AND module_key IN (SELECT value FROM json_each(?))'
      )
      .get(ctx.company.id, ctx.user.id, JSON.stringify(ctx.user.allowedModules)) as { count: number };

    res.json({
      authenticated: true,
      user: ctx.user,
      company: ctx.company,
      unreadNotifications: unreadRow.count,
    });
  });

  app.post('/api/auth/signup', (req, res) => {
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

    const { companyName, industry, fullName, email, password } = req.body as {
      companyName?: string;
      industry?: string;
      fullName?: string;
      email?: string;
      password?: string;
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
    const normalizedEmail = email.trim().toLowerCase();
    if (['test@test.com', 'admin@admin.com', 'asdf@asdf.com', 'fake@fake.com'].includes(normalizedEmail)) {
      res.status(400).json({ error: 'Please enter an active business work email.' });
      return;
    }
    const pwErr = validatePasswordStrength(password ?? '');
    if (pwErr) {
      res.status(400).json({ error: pwErr });
      return;
    }
    const existing = db
      .prepare('SELECT id FROM users WHERE lower(email) = ?')
      .get(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const now = new Date().toISOString();
    const companyId = createId('comp');
    const userId = createId('usr');
    const slug = slugifyCompany(companyName.trim());

    // All-or-nothing: a failure halfway must not leave a company without its admin.
    db.exec('BEGIN');
    try {
      db.prepare(
        'INSERT INTO companies (id, name, slug, industry, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(
        companyId,
        companyName.trim(),
        slug,
        industry?.trim() || 'Enterprise Operations',
        now
      );

      db.prepare(
        'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        userId,
        companyId,
        normalizedEmail,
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
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    issueSession(req, res, userId, companyId);

    res.status(201).json({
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
        createdAt: now,
      },
      unreadNotifications: 1,
    });
  });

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
        `SELECT u.*, c.name as c_name, c.slug as c_slug, c.industry as c_industry, c.created_at as c_created_at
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
        'SELECT COUNT(*) as count FROM notifications WHERE company_id = ? AND user_id = ? AND is_read = 0 AND module_key IN (SELECT value FROM json_each(?))'
      )
      .get(row.company_id, row.id, row.allowed_modules) as { count: number };

    res.json({
      user: {
        id: row.id,
        companyId: row.company_id,
        email: row.email,
        fullName: row.full_name,
        role: row.role,
        allowedModules: JSON.parse(row.allowed_modules) as ModuleKey[],
        createdAt: row.created_at,
      },
      company: {
        id: row.company_id,
        name: row.c_name,
        slug: row.c_slug,
        industry: row.c_industry,
        createdAt: row.c_created_at,
      },
      unreadNotifications: unreadRow.count,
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

  // --- Notifications ---
  app.get('/api/notifications', requireAuth, (req, res) => {
    const rows = db
      .prepare(
        'SELECT * FROM notifications WHERE company_id = ? AND user_id = ? AND module_key IN (SELECT value FROM json_each(?)) ORDER BY created_at DESC LIMIT 30'
      )
      .all(req.auth!.company.id, req.auth!.user.id, JSON.stringify(req.auth!.user.allowedModules)) as Array<Record<string, unknown>>;
    res.json({
      notifications: rows.map((r) => ({
        id: r.id,
        companyId: r.company_id,
        userId: r.user_id,
        title: r.title,
        message: r.message,
        moduleKey: r.module_key,
        isRead: Boolean(r.is_read),
        createdAt: r.created_at,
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
  app.get('/api/audit-logs', requireAuth, requireAdmin, (req, res) => {
    const moduleFilter = String(req.query.module ?? 'all');
    const logs = getCompanyAuditLogs(db, req.auth!.company.id, 100, moduleFilter);
    res.json({ logs });
  });

  // --- Team Management (Admin only) ---
  app.get('/api/team', requireAuth, requireAdmin, (req, res) => {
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

  app.post('/api/team', requireAuth, requireAdmin, (req, res) => {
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

    const validRole: UserRole =
      role === 'admin' || role === 'manager' || role === 'staff' ? role : 'staff';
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

  app.put('/api/team/:id', requireAuth, requireAdmin, (req, res) => {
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
    const validRole: UserRole =
      role === 'admin' || role === 'manager' || role === 'staff' ? role : 'staff';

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

  app.delete('/api/team/:id', requireAuth, requireAdmin, (req, res) => {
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

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const id = createId('tok');
    const expiresAt = new Date(Date.now() + Number(expiresInHours) * 3600_000).toISOString();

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

    const aiResult = await processZeroHallucinationQuery(
      db,
      req.auth!.user,
      req.auth!.company.id,
      String(prompt).trim(),
      { allowCloudAi: Boolean(allowCloudAi) }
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

  // --- Obsidian + Graphify Tenant Brain Vault Export ---
  app.get('/api/automation/export-vault', requireAuth, (req, res) => {
    if (!req.auth!.user.allowedModules.includes('automation')) {
      res.status(403).json({ error: 'Access denied for automation module.' });
      return;
    }

    const vault = buildCompanyObsidianVault(db, req.auth!.company.id);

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

  // Shared by every /api/modules route: the user must have the module, and the entity must exist.
  // Replies 403/404 itself and returns null when the request cannot go on.
  const resolveEntity = (req: Request, res: Response) => {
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

    const headers = ['ID', ...entityDef.columns.map((c) => c.label)];
    const matrix = rows.map((row) => [
      row.id,
      ...entityDef.columns.map((c) => row[c.key]),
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

  // --- Generic Registry-Driven Multi-Tenant CRUD ---
  app.get('/api/modules/:moduleKey/:entityKey', requireAuth, (req, res) => {
    const resolved = resolveEntity(req, res);
    if (!resolved) return;
    const { moduleKey, entityKey, entityDef, tableName } = resolved;

    const q = String(req.query.q ?? '').trim().toLowerCase();
    const rows = db
      .prepare(`SELECT * FROM ${tableName} WHERE company_id = ?`)
      .all(req.auth!.company.id) as Array<Record<string, unknown>>;

    const filtered = q
      ? rows.filter((row) =>
          entityDef.searchKeys.some((k) =>
            String(row[k] ?? '').toLowerCase().includes(q)
          )
        )
      : rows;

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

    res.json({ rows: filtered.reverse(), extraOptions });
  });

  app.post('/api/modules/:moduleKey/:entityKey', requireAuth, (req, res) => {
    const resolved = resolveEntity(req, res);
    if (!resolved) return;
    const { moduleKey, entityKey, entityDef, tableName } = resolved;

    const companyId = req.auth!.company.id;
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
    }

    if (moduleKey === 'support' && entityKey === 'tickets') {
      record.created_at = new Date().toISOString().slice(0, 10);
    }

    const columns = Object.keys(record);
    const placeholders = columns.map(() => '?').join(', ');
    const values = columns.map((c) => record[c] as string | number | null);

    db.prepare(
      `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders})`
    ).run(...values);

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

    if (moduleKey === 'crm' && entityKey === 'deals' && record.stage === 'Won') {
      triggerAutomation(db, companyId, 'deal_won', {
        title: `Deal Won: ${record.title}`,
        message: `${record.account_name} ($${Number(record.value).toLocaleString()}) closed Won.`,
        moduleKey: 'crm',
        taskTitle: `Kickoff onboarding for ${record.account_name}`,
        projectName: 'Customer Onboarding',
      });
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
  });

  app.put('/api/modules/:moduleKey/:entityKey/:id', requireAuth, (req, res) => {
    const resolved = resolveEntity(req, res);
    if (!resolved) return;
    const { moduleKey, entityKey, entityDef, tableName } = resolved;
    const recordId = String(req.params.id);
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

    if (moduleKey === 'finance' && entityKey === 'invoices') {
      const computed = computeInvoiceAmounts(
        Number(updates.net_amount),
        Number(updates.tax_rate_pct),
        String(updates.due_date),
        String(updates.status)
      );
      Object.assign(updates, computed);
    }

    const setClauses = Object.keys(updates).map((k) => `${k} = ?`);
    const values = Object.keys(updates).map((k) => updates[k] as string | number | null);

    db.prepare(
      `UPDATE ${tableName} SET ${setClauses.join(', ')} WHERE id = ? AND company_id = ?`
    ).run(...values, recordId, companyId);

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
      updates.stage === 'Won' &&
      existing.stage !== 'Won'
    ) {
      triggerAutomation(db, companyId, 'deal_won', {
        title: `Deal Won: ${updates.title}`,
        message: `${updates.account_name} ($${Number(updates.value).toLocaleString()}) transitioned to Won.`,
        moduleKey: 'crm',
        taskTitle: `Kickoff onboarding for ${updates.account_name}`,
        projectName: 'Customer Onboarding',
      });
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

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) { next(err); return; }
    const status = err?.type === 'entity.too.large' ? 413 : err instanceof SyntaxError ? 400 : 500;
    res.status(status).json({ error: status === 500 ? 'Request could not be completed.' : 'Invalid request body.' });
  });
  return app;
}
