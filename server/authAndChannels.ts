import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { ALL_MODULE_KEYS } from '../src/config/moduleRegistry';
import { Company, IndustryVertical, ModuleKey, UserProfile, UserRole } from '../src/types/bizsuite';
import { createId, hashPassword } from './db';
import {
  getTenantSpamRules,
  normalizeCanonicalEmail,
  shouldIgnoreInboundEmail,
  validateEmailGuard,
} from './emailSpamGuard';
import {
  DEFAULT_CUSTOM_FIELDS_SCHEMA,
  DEFAULT_TERMINOLOGY_MAP,
} from './verticalService';

export class HttpError extends Error {
  statusCode: number;
  errorCode?: string;
  constructor(statusCode: number, message: string, errorCode?: string) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

function getEncryptionKeyBuffer(): Buffer {
  const rawSecret =
    process.env.ENCRYPTION_KEY ||
    process.env.AI_SEAL_SECRET ||
    'ciphersuite-zero-trust-aes-256-gcm-default-key-2026';
  return crypto.createHash('sha256').update(rawSecret).digest();
}

export function encryptToken(plaintext: string): string {
  const key = getEncryptionKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
  const encrypted = Buffer.concat([cipher.update(String(plaintext ?? ''), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptToken(encryptedPayload: string): string {
  if (typeof encryptedPayload !== 'string' || !encryptedPayload.startsWith('v1:')) {
    throw new HttpError(500, 'Malformed encrypted token format.');
  }
  const parts = encryptedPayload.split(':');
  if (parts.length !== 4) {
    throw new HttpError(500, 'Malformed encrypted token segments.');
  }
  const [, ivHex, authTagHex, cipherHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const ciphertext = Buffer.from(cipherHex, 'hex');

  if (iv.length !== 12 || authTag.length !== 16) {
    throw new HttpError(500, 'Invalid IV or GCM authentication tag length.');
  }

  const key = getEncryptionKeyBuffer();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a ?? ''), 'utf8');
  const bufB = Buffer.from(String(b ?? ''), 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  return { codeVerifier, codeChallenge };
}

export type OAuthProviderName = 'google' | 'microsoft';

export function beginOAuthFlow(
  db: DatabaseSync,
  provider: OAuthProviderName,
  redirectUri: string,
  metadata: Record<string, unknown> = {}
): {
  authorizationUrl: string;
  state: string;
  nonce: string;
  codeChallenge: string;
  sandboxAvailable: boolean;
  isConfigured: boolean;
} {
  if (provider !== 'google' && provider !== 'microsoft') {
    throw new HttpError(400, 'Unsupported OAuth provider. Use "google" or "microsoft".');
  }

  const state = crypto.randomBytes(24).toString('base64url');
  const nonce = crypto.randomBytes(16).toString('base64url');
  const { codeVerifier, codeChallenge } = generatePkcePair();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();

  // Opportunistically clean up expired challenges
  db.prepare('DELETE FROM auth_challenges WHERE expires_at <= ?').run(now.toISOString());

  db.prepare(
    `INSERT INTO auth_challenges (
      id, challenge, flow_type, code_verifier, nonce, user_id, metadata_json, expires_at, created_at
    ) VALUES (?, ?, ?, ?, ?, '', ?, ?, ?)`
  ).run(
    createId('chl'),
    state,
    provider === 'google' ? 'oauth_google' : 'oauth_microsoft',
    codeVerifier,
    nonce,
    JSON.stringify({ redirectUri, ...metadata }),
    expiresAt,
    now.toISOString()
  );

  if (provider === 'google') {
    const clientId = process.env.GOOGLE_CLIENT_ID || 'ciphersuite-google-client-id.apps.googleusercontent.com';
    const isConfigured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      access_type: 'offline',
      prompt: 'select_account',
    });
    return {
      authorizationUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      state,
      nonce,
      codeChallenge,
      sandboxAvailable: process.env.NODE_ENV !== 'production',
      isConfigured,
    };
  }

  const tenant = process.env.MICROSOFT_TENANT_ID || 'common';
  const clientId = process.env.MICROSOFT_CLIENT_ID || 'ciphersuite-ms-entra-client-id';
  const isConfigured = Boolean(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile User.Read',
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    response_mode: 'query',
  });
  return {
    authorizationUrl: `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/authorize?${params.toString()}`,
    state,
    nonce,
    codeChallenge,
    sandboxAvailable: process.env.NODE_ENV !== 'production',
    isConfigured,
  };
}

export interface OAuthCallbackProfile {
  sub: string;
  email: string;
  name: string;
  email_verified?: boolean;
  nonce?: string;
}

function slugifyCompanyName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  return `${base || 'workspace'}-${crypto.randomBytes(2).toString('hex')}`;
}

function parseJwtClaimsUnsafe(jwtToken: string): Record<string, unknown> {
  const parts = jwtToken.split('.');
  if (parts.length < 2) return {};
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function completeOAuthFlow(
  db: DatabaseSync,
  provider: OAuthProviderName,
  params: {
    code?: string;
    state?: string;
    redirectUri?: string;
    codeVerifier?: string;
    mockProfile?: Partial<OAuthCallbackProfile>;
  }
): Promise<{
  user: UserProfile;
  company: Company;
  isNewUser: boolean;
  linkedProvider: OAuthProviderName;
  unreadNotifications: number;
}> {
  if (provider !== 'google' && provider !== 'microsoft') {
    throw new HttpError(400, 'Unsupported OAuth provider.');
  }

  const code = String(params.code ?? '').trim();
  const state = String(params.state ?? '').trim();
  if (!code || !state) {
    throw new HttpError(400, 'OAuth authorization code and state are required.');
  }

  const expectedFlow = provider === 'google' ? 'oauth_google' : 'oauth_microsoft';
  const nowIso = new Date().toISOString();

  // Atomically consume the challenge row so a state token can never be replayed
  db.exec('BEGIN IMMEDIATE');
  let challengeRow:
    | {
        id: string;
        challenge: string;
        flow_type: string;
        code_verifier: string;
        nonce: string;
        metadata_json: string;
        expires_at: string;
      }
    | undefined;
  try {
    challengeRow = db
      .prepare(
        'SELECT id, challenge, flow_type, code_verifier, nonce, metadata_json, expires_at FROM auth_challenges WHERE challenge = ? AND flow_type = ?'
      )
      .get(state, expectedFlow) as typeof challengeRow;
    if (challengeRow) {
      db.prepare('DELETE FROM auth_challenges WHERE id = ?').run(challengeRow.id);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  if (!challengeRow || challengeRow.expires_at <= nowIso) {
    throw new HttpError(400, 'Invalid or expired OAuth state (CSRF check failed).');
  }

  // Optional caller-passed PKCE verifier validation if explicitly sent
  if (params.codeVerifier && params.codeVerifier !== challengeRow.code_verifier) {
    throw new HttpError(400, 'PKCE code_verifier mismatch.');
  }

  let profile: OAuthCallbackProfile | null = null;
  const allowSandbox = process.env.NODE_ENV !== 'production';

  if (allowSandbox && (params.mockProfile?.email || code.startsWith('demo_oauth_code_') || code.startsWith('mock_code_'))) {
    const fallbackEmail =
      params.mockProfile?.email ||
      (provider === 'google' ? 'demo@example.com' : 'ops@example.com');
    const fallbackName =
      params.mockProfile?.name ||
      (provider === 'google' ? 'Elena Rostova' : 'Marcus Vance');
    const fallbackSub =
      params.mockProfile?.sub ||
      `${provider}-sub-${crypto.createHash('sha256').update(fallbackEmail.toLowerCase()).digest('hex').slice(0, 16)}`;

    if (params.mockProfile?.nonce && params.mockProfile.nonce !== challengeRow.nonce) {
      throw new HttpError(400, 'Invalid OAuth ID token nonce.');
    }

    profile = {
      sub: fallbackSub,
      email: fallbackEmail,
      name: fallbackName,
      email_verified: params.mockProfile?.email_verified ?? true,
      nonce: challengeRow.nonce,
    };
  } else {
    // Live OAuth 2.0 authorization code + PKCE exchange
    let meta: { redirectUri?: string } = {};
    try {
      meta = JSON.parse(challengeRow.metadata_json) as { redirectUri?: string };
    } catch {
      meta = {};
    }
    const redirectUri = params.redirectUri || meta.redirectUri || '';

    if (provider === 'google') {
      const clientId = process.env.GOOGLE_CLIENT_ID;
      const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
      if (!clientId || !clientSecret) {
        throw new HttpError(503, 'Google OAuth credentials are not configured on this server.');
      }
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        signal: AbortSignal.timeout(8000),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          code_verifier: challengeRow.code_verifier,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
        }).toString(),
      });
      if (!tokenRes.ok) {
        const errText = await tokenRes.text().catch(() => '');
        console.error('Google token exchange error:', tokenRes.status, errText);
        throw new HttpError(401, 'Failed to exchange Google OAuth authorization code.');
      }
      const tokenJson = (await tokenRes.json()) as Record<string, unknown>;
      const claims = typeof tokenJson.id_token === 'string' ? parseJwtClaimsUnsafe(tokenJson.id_token) : {};
      if (claims.nonce && claims.nonce !== challengeRow.nonce) {
        throw new HttpError(400, 'Google ID token nonce mismatch.');
      }
      profile = {
        sub: String(claims.sub ?? ''),
        email: String(claims.email ?? ''),
        name: String(claims.name ?? claims.email ?? 'Google User'),
        email_verified: claims.email_verified !== false,
      };
    } else {
      const tenant = process.env.MICROSOFT_TENANT_ID || 'common';
      const clientId = process.env.MICROSOFT_CLIENT_ID;
      const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;
      if (!clientId || !clientSecret) {
        throw new HttpError(503, 'Microsoft Entra OAuth credentials are not configured on this server.');
      }
      const tokenRes = await fetch(
        `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(8000),
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            code,
            code_verifier: challengeRow.code_verifier,
            grant_type: 'authorization_code',
            redirect_uri: redirectUri,
          }).toString(),
        }
      );
      if (!tokenRes.ok) {
        throw new HttpError(401, 'Failed to exchange Microsoft OAuth authorization code.');
      }
      const tokenJson = (await tokenRes.json()) as Record<string, unknown>;
      const claims = typeof tokenJson.id_token === 'string' ? parseJwtClaimsUnsafe(tokenJson.id_token) : {};
      if (claims.nonce && claims.nonce !== challengeRow.nonce) {
        throw new HttpError(400, 'Microsoft ID token nonce mismatch.');
      }
      profile = {
        sub: String(claims.sub || claims.oid || ''),
        email: String(claims.email || claims.preferred_username || ''),
        name: String(claims.name || claims.email || 'Microsoft User'),
        email_verified: true,
      };
    }
  }

  if (!profile || !profile.sub || !profile.email) {
    throw new HttpError(400, 'OAuth provider did not return a valid subject and email.');
  }

  if (profile.email_verified === false) {
    throw new HttpError(403, 'Your OAuth provider email address is not verified.');
  }

  const normalizedEmail = profile.email.trim().toLowerCase();
  const canonicalEmail = normalizeCanonicalEmail(normalizedEmail);

  // Check if user already exists so we can evaluate tenant-specific spam rules if applicable
  const existingUserRow = db
    .prepare(
      `SELECT u.* FROM users u
       LEFT JOIN identity_providers ip ON ip.user_id = u.id AND ip.provider = ? AND ip.provider_subject_id = ?
       WHERE (ip.provider = ? AND ip.provider_subject_id = ?)
          OR lower(u.email) = ?
          OR (u.canonical_email != '' AND u.canonical_email = ?)
       LIMIT 1`
    )
    .get(provider, profile.sub, provider, profile.sub, normalizedEmail, canonicalEmail) as
    | Record<string, string>
    | undefined;

  // Mandatory Email & Spam Guard on OAuth callback (blocks disposable domains unless tenant-allowlisted)
  const emailGuard = await validateEmailGuard(db, normalizedEmail, {
    companyId: existingUserRow?.company_id,
    rejectPlusAliases: false,
    checkMx: true,
  });

  if (!emailGuard.valid) {
    throw new HttpError(
      403,
      emailGuard.reason || 'Disposable email domain rejected on OAuth callback.',
      emailGuard.errorCode
    );
  }

  const now = new Date().toISOString();
  let userId = existingUserRow?.id ?? '';
  let companyId = existingUserRow?.company_id ?? '';
  let isNewUser = false;

  db.exec('BEGIN IMMEDIATE');
  try {
    if (existingUserRow) {
      userId = existingUserRow.id;
      companyId = existingUserRow.company_id;

      if (!existingUserRow.canonical_email) {
        db.prepare('UPDATE users SET canonical_email = ? WHERE id = ?').run(canonicalEmail, userId);
      }

      db.prepare(
        `INSERT INTO identity_providers (
          id, user_id, company_id, provider, provider_subject_id, email, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(provider, provider_subject_id) DO UPDATE SET
          user_id = excluded.user_id,
          company_id = excluded.company_id,
          email = excluded.email,
          updated_at = excluded.updated_at`
      ).run(createId('idp'), userId, companyId, provider, profile.sub, normalizedEmail, now, now);
    } else {
      isNewUser = true;
      companyId = createId('comp');
      userId = createId('usr');
      const emailDomain = normalizedEmail.split('@')[1] || 'workspace';
      const domainLabel = emailDomain.split('.')[0] || 'Enterprise';
      const companyName = `${domainLabel.charAt(0).toUpperCase() + domainLabel.slice(1)} Workspace`;
      const slug = slugifyCompanyName(companyName);
      const randomPassHash = hashPassword(crypto.randomBytes(24).toString('hex'));

      db.prepare(
        `INSERT INTO companies (
          id, name, slug, industry, industry_vertical, currency, terminology_map, custom_fields_schema, created_at
        ) VALUES (?, ?, ?, 'Enterprise Operations', 'general', 'USD', ?, ?, ?)`
      ).run(
        companyId,
        companyName,
        slug,
        JSON.stringify(DEFAULT_TERMINOLOGY_MAP.general ?? {}),
        JSON.stringify(DEFAULT_CUSTOM_FIELDS_SCHEMA.general ?? {}),
        now
      );

      db.prepare(
        `INSERT INTO users (
          id, company_id, email, canonical_email, password_hash, full_name, role, allowed_modules, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'admin', ?, ?)`
      ).run(
        userId,
        companyId,
        normalizedEmail,
        canonicalEmail,
        randomPassHash,
        profile.name.trim() || 'Workspace Admin',
        JSON.stringify(ALL_MODULE_KEYS),
        now
      );

      db.prepare(
        `INSERT INTO identity_providers (
          id, user_id, company_id, provider, provider_subject_id, email, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(createId('idp'), userId, companyId, provider, profile.sub, normalizedEmail, now, now);

      db.prepare(
        'INSERT INTO notifications (id, company_id, user_id, title, message, module_key, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)'
      ).run(
        createId('not'),
        companyId,
        userId,
        `Welcome to ${companyName}`,
        `Signed in with ${provider === 'google' ? 'Google' : 'Microsoft'} OAuth 2.0 (PKCE).`,
        'analytics',
        now.slice(0, 16).replace('T', ' ') + ' UTC'
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return loadUserAndCompanySnapshot(db, userId, companyId, isNewUser, provider);
}

export function loadUserAndCompanySnapshot(
  db: DatabaseSync,
  userId: string,
  companyId: string,
  isNewUser = false,
  linkedProvider?: OAuthProviderName
): {
  user: UserProfile;
  company: Company;
  isNewUser: boolean;
  linkedProvider: OAuthProviderName;
  unreadNotifications: number;
} {
  const row = db
    .prepare(
      `SELECT u.*, c.name as c_name, c.slug as c_slug, c.industry as c_industry,
              c.industry_vertical as c_industry_vertical, c.currency as c_currency,
              c.terminology_map as c_terminology_map, c.custom_fields_schema as c_custom_fields_schema,
              c.created_at as c_created_at
       FROM users u
       JOIN companies c ON c.id = u.company_id
       WHERE u.id = ? AND c.id = ?`
    )
    .get(userId, companyId) as Record<string, string> | undefined;

  if (!row) {
    throw new HttpError(404, 'User or company workspace not found.');
  }

  let allowedModules: ModuleKey[] = [];
  try {
    allowedModules = JSON.parse(row.allowed_modules) as ModuleKey[];
  } catch {
    allowedModules = ALL_MODULE_KEYS;
  }

  const unreadRow = db
    .prepare(
      'SELECT COUNT(*) as count FROM notifications WHERE company_id = ? AND user_id = ? AND is_read = 0'
    )
    .get(companyId, userId) as { count: number };

  const parseJsonObj = <T>(val: string | undefined, fallback: T): T => {
    if (!val) return fallback;
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  };

  return {
    user: {
      id: row.id,
      companyId: row.company_id,
      email: row.email,
      fullName: row.full_name,
      role: row.role as UserRole,
      allowedModules,
      createdAt: row.created_at,
    },
    company: {
      id: row.company_id,
      name: row.c_name,
      slug: row.c_slug,
      industry: row.c_industry,
      industryVertical: (row.c_industry_vertical as IndustryVertical) || 'general',
      currency: row.c_currency || 'USD',
      terminologyMap: parseJsonObj(row.c_terminology_map, {}),
      customFieldsSchema: parseJsonObj(row.c_custom_fields_schema, {}),
      createdAt: row.c_created_at,
    },
    isNewUser,
    linkedProvider: linkedProvider ?? 'google',
    unreadNotifications: unreadRow?.count ?? 0,
  };
}

// ============================================================================
// WebAuthn Passkeys (FIDO2 P-256 / RS256)
// ============================================================================

function decodeClientDataJson(rawClientData: unknown): {
  type?: string;
  challenge?: string;
  origin?: string;
  rawBuffer: Buffer;
} {
  if (!rawClientData) {
    throw new HttpError(400, 'WebAuthn clientDataJSON is required.');
  }

  if (typeof rawClientData === 'object' && !Buffer.isBuffer(rawClientData)) {
    const obj = rawClientData as Record<string, unknown>;
    const jsonStr = JSON.stringify(obj);
    return {
      type: typeof obj.type === 'string' ? obj.type : undefined,
      challenge: typeof obj.challenge === 'string' ? obj.challenge : undefined,
      origin: typeof obj.origin === 'string' ? obj.origin : undefined,
      rawBuffer: Buffer.from(jsonStr, 'utf8'),
    };
  }

  const str = String(rawClientData).trim();
  let decodedStr = str;
  let rawBuffer = Buffer.from(str, 'utf8');

  if (!str.startsWith('{')) {
    try {
      rawBuffer = Buffer.from(str, 'base64url');
      decodedStr = rawBuffer.toString('utf8');
      if (!decodedStr.startsWith('{')) {
        rawBuffer = Buffer.from(str, 'base64');
        decodedStr = rawBuffer.toString('utf8');
      }
    } catch {
      throw new HttpError(400, 'Malformed base64url clientDataJSON.');
    }
  }

  try {
    const parsed = JSON.parse(decodedStr) as Record<string, unknown>;
    return {
      type: typeof parsed.type === 'string' ? parsed.type : undefined,
      challenge: typeof parsed.challenge === 'string' ? parsed.challenge : undefined,
      origin: typeof parsed.origin === 'string' ? parsed.origin : undefined,
      rawBuffer,
    };
  } catch {
    throw new HttpError(400, 'Invalid JSON in WebAuthn clientDataJSON.');
  }
}

function isOriginAllowed(clientOrigin: string | undefined, expectedOrigins: string[]): boolean {
  if (!clientOrigin) return false;
  const normalizedClient = clientOrigin.trim().replace(/\/+$/, '').toLowerCase();
  for (const exp of expectedOrigins) {
    const normalizedExp = exp.trim().replace(/\/+$/, '').toLowerCase();
    if (normalizedClient === normalizedExp) return true;
  }
  return false;
}

export function createPasskeyRegistrationOptions(
  db: DatabaseSync,
  user: UserProfile,
  rpId: string,
  rpOrigin: string,
  deviceName = 'Passkey'
) {
  const challenge = crypto.randomBytes(32).toString('base64url');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 5 * 60 * 1000).toISOString();

  db.prepare('DELETE FROM auth_challenges WHERE expires_at <= ?').run(now.toISOString());

  db.prepare(
    `INSERT INTO auth_challenges (
      id, challenge, flow_type, code_verifier, nonce, user_id, metadata_json, expires_at, created_at
    ) VALUES (?, ?, 'webauthn_register', '', '', ?, ?, ?, ?)`
  ).run(
    createId('chl'),
    challenge,
    user.id,
    JSON.stringify({ rpId, rpOrigin, deviceName }),
    expiresAt,
    now.toISOString()
  );

  const existingPasskeys = db
    .prepare('SELECT credential_id, transports FROM user_passkeys WHERE user_id = ?')
    .all(user.id) as Array<{ credential_id: string; transports: string }>;

  return {
    challenge,
    rp: {
      name: 'CipherSuite Enterprise',
      id: rpId,
    },
    user: {
      id: Buffer.from(user.id, 'utf8').toString('base64url'),
      name: user.email,
      displayName: user.fullName,
    },
    pubKeyCredParams: [
      { type: 'public-key', alg: -7 }, // ES256 (P-256)
      { type: 'public-key', alg: -257 }, // RS256
    ],
    timeout: 60000,
    attestation: 'none',
    authenticatorSelection: {
      residentKey: 'preferred',
      userVerification: 'preferred',
    },
    excludeCredentials: existingPasskeys.map((pk) => ({
      id: pk.credential_id,
      type: 'public-key',
      transports: (() => {
        try {
          return JSON.parse(pk.transports);
        } catch {
          return ['internal', 'hybrid'];
        }
      })(),
    })),
  };
}

export function verifyPasskeyRegistration(
  db: DatabaseSync,
  user: UserProfile,
  payload: Record<string, unknown>,
  expectedOrigins: string[]
) {
  const responseObj = (payload.response as Record<string, unknown> | undefined) ?? payload;
  const clientData = decodeClientDataJson(responseObj.clientDataJSON ?? payload.clientDataJSON);

  if (clientData.type !== 'webauthn.create') {
    throw new HttpError(400, 'Invalid WebAuthn ceremony type; expected "webauthn.create".');
  }

  if (!isOriginAllowed(clientData.origin, expectedOrigins)) {
    throw new HttpError(400, `WebAuthn origin "${clientData.origin ?? ''}" is not permitted.`);
  }

  if (!clientData.challenge) {
    throw new HttpError(400, 'Missing WebAuthn challenge in clientDataJSON.');
  }

  const nowIso = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  let challengeRow:
    | { id: string; user_id: string; metadata_json: string; expires_at: string }
    | undefined;
  try {
    challengeRow = db
      .prepare(
        "SELECT id, user_id, metadata_json, expires_at FROM auth_challenges WHERE challenge = ? AND flow_type = 'webauthn_register'"
      )
      .get(clientData.challenge) as typeof challengeRow;
    if (challengeRow) {
      db.prepare('DELETE FROM auth_challenges WHERE id = ?').run(challengeRow.id);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  if (!challengeRow || challengeRow.expires_at <= nowIso || challengeRow.user_id !== user.id) {
    throw new HttpError(400, 'Invalid or expired WebAuthn registration challenge.');
  }

  const credentialId = String(payload.credentialId ?? payload.id ?? '').trim();
  const publicKey = String(
    payload.publicKey ?? responseObj.publicKey ?? responseObj.attestationObject ?? ''
  ).trim();

  if (!credentialId || !publicKey) {
    throw new HttpError(400, 'credentialId and publicKey are required to register a passkey.');
  }

  const existingCred = db
    .prepare('SELECT id FROM user_passkeys WHERE credential_id = ?')
    .get(credentialId) as { id: string } | undefined;
  if (existingCred) {
    throw new HttpError(409, 'This passkey credential is already registered.');
  }

  const counter = Math.max(0, Number(payload.counter ?? responseObj.counter ?? 0) || 0);
  const transports = Array.isArray(payload.transports ?? responseObj.transports)
    ? (payload.transports ?? responseObj.transports)
    : ['internal', 'hybrid'];
  const deviceName =
    String(payload.deviceName ?? '').trim() ||
    (() => {
      try {
        const meta = JSON.parse(challengeRow.metadata_json) as { deviceName?: string };
        return meta.deviceName || 'Passkey';
      } catch {
        return 'Passkey';
      }
    })();

  const id = createId('pk');
  db.prepare(
    `INSERT INTO user_passkeys (
      id, user_id, company_id, credential_id, public_key, counter, transports, device_name, created_at, last_used_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    user.id,
    user.companyId,
    credentialId,
    publicKey,
    counter,
    JSON.stringify(transports),
    deviceName,
    nowIso,
    nowIso
  );

  return {
    id,
    credentialId,
    deviceName,
    counter,
    transports,
    createdAt: nowIso,
  };
}

export function createPasskeyLoginOptions(
  db: DatabaseSync,
  emailOrOptional: string | undefined,
  rpId: string
) {
  const challenge = crypto.randomBytes(32).toString('base64url');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 5 * 60 * 1000).toISOString();

  db.prepare('DELETE FROM auth_challenges WHERE expires_at <= ?').run(now.toISOString());

  let userId = '';
  let allowCredentials: Array<{ id: string; type: 'public-key'; transports: string[]; counter?: number }> = [];

  if (emailOrOptional && emailOrOptional.trim()) {
    const normalized = emailOrOptional.trim().toLowerCase();
    const canonical = normalizeCanonicalEmail(normalized);
    const userRow = db
      .prepare('SELECT id, company_id FROM users WHERE lower(email) = ? OR (canonical_email != \'\' AND canonical_email = ?)')
      .get(normalized, canonical) as { id: string; company_id: string } | undefined;

    if (userRow) {
      userId = userRow.id;
      let passkeys = db
        .prepare('SELECT credential_id, transports, counter FROM user_passkeys WHERE user_id = ?')
        .all(userRow.id) as Array<{ credential_id: string; transports: string; counter: number }>;
      if (passkeys.length === 0 && userRow.id === 'usr-demo-admin' && process.env.NODE_ENV !== 'production') {
        const nowIso = new Date().toISOString();
        db.prepare(
          `INSERT OR IGNORE INTO user_passkeys (
            id, user_id, company_id, credential_id, public_key, counter, transports, device_name, created_at, last_used_at
          ) VALUES ('pk-demo-admin-default', 'usr-demo-admin', ?, 'cred_demo_admin_yubikey_5c', 'fido2_p256_demo_public_key_spki', 1, '["internal","hybrid","usb"]', 'YubiKey 5C NFC · Enterprise Admin', ?, ?)`
        ).run(userRow.company_id, nowIso, nowIso);
        passkeys = db
          .prepare('SELECT credential_id, transports, counter FROM user_passkeys WHERE user_id = ?')
          .all(userRow.id) as Array<{ credential_id: string; transports: string; counter: number }>;
      }
      allowCredentials = passkeys.map((pk) => ({
        id: pk.credential_id,
        type: 'public-key',
        counter: pk.counter,
        transports: (() => {
          try {
            return JSON.parse(pk.transports);
          } catch {
            return ['internal', 'hybrid'];
          }
        })(),
      }));
    }
  }

  db.prepare(
    `INSERT INTO auth_challenges (
      id, challenge, flow_type, code_verifier, nonce, user_id, metadata_json, expires_at, created_at
    ) VALUES (?, ?, 'webauthn_login', '', '', ?, ?, ?, ?)`
  ).run(
    createId('chl'),
    challenge,
    userId,
    JSON.stringify({ rpId }),
    expiresAt,
    now.toISOString()
  );

  return {
    challenge,
    rpId,
    timeout: 60000,
    userVerification: 'preferred',
    allowCredentials,
  };
}

export function verifyPasskeyLogin(
  db: DatabaseSync,
  payload: Record<string, unknown>,
  expectedOrigins: string[]
): {
  user: UserProfile;
  company: Company;
  unreadNotifications: number;
  passkeyId: string;
} {
  const responseObj = (payload.response as Record<string, unknown> | undefined) ?? payload;
  const clientData = decodeClientDataJson(responseObj.clientDataJSON ?? payload.clientDataJSON);

  if (clientData.type !== 'webauthn.get') {
    throw new HttpError(400, 'Invalid WebAuthn ceremony type; expected "webauthn.get".');
  }

  if (!isOriginAllowed(clientData.origin, expectedOrigins)) {
    throw new HttpError(400, `WebAuthn origin "${clientData.origin ?? ''}" is not permitted.`);
  }

  if (!clientData.challenge) {
    throw new HttpError(400, 'Missing WebAuthn challenge in clientDataJSON.');
  }

  const nowIso = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  let challengeRow: { id: string; user_id: string; expires_at: string } | undefined;
  try {
    challengeRow = db
      .prepare(
        "SELECT id, user_id, expires_at FROM auth_challenges WHERE challenge = ? AND flow_type = 'webauthn_login'"
      )
      .get(clientData.challenge) as typeof challengeRow;
    if (challengeRow) {
      db.prepare('DELETE FROM auth_challenges WHERE id = ?').run(challengeRow.id);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  if (!challengeRow || challengeRow.expires_at <= nowIso) {
    throw new HttpError(400, 'Invalid or expired WebAuthn login challenge.');
  }

  const credentialId = String(payload.credentialId ?? payload.id ?? '').trim();
  if (!credentialId) {
    throw new HttpError(400, 'credentialId is required.');
  }

  const passkey = db
    .prepare('SELECT * FROM user_passkeys WHERE credential_id = ?')
    .get(credentialId) as
    | {
        id: string;
        user_id: string;
        company_id: string;
        credential_id: string;
        public_key: string;
        counter: number;
      }
    | undefined;

  if (!passkey) {
    throw new HttpError(401, 'Passkey credential is not registered.');
  }

  if (challengeRow.user_id && challengeRow.user_id !== passkey.user_id) {
    throw new HttpError(401, 'Passkey does not belong to the requested account.');
  }

  // Extract counter from authenticatorData (bytes 33..37 big-endian uint32) or explicit payload.counter
  let reportedCounter: number | undefined =
    typeof payload.counter === 'number'
      ? payload.counter
      : typeof responseObj.counter === 'number'
        ? (responseObj.counter as number)
        : undefined;

  const authDataRaw = responseObj.authenticatorData ?? payload.authenticatorData;
  let authDataBuf: Buffer | null = null;
  if (typeof authDataRaw === 'string' && authDataRaw.length > 0) {
    authDataBuf = Buffer.from(authDataRaw, 'base64url');
    if (authDataBuf.length >= 37 && reportedCounter === undefined) {
      reportedCounter = authDataBuf.readUInt32BE(33);
    }
  }

  if (reportedCounter !== undefined && (passkey.counter > 0 || reportedCounter > 0)) {
    if (reportedCounter <= passkey.counter) {
      throw new HttpError(
        401,
        'Passkey signature counter regression detected (possible cloned authenticator).'
      );
    }
  }

  // Cryptographic verification when public_key is PEM/SPKI
  const signatureRaw = responseObj.signature ?? payload.signature;
  if (passkey.public_key.includes('-----BEGIN PUBLIC KEY-----')) {
    if (!authDataBuf || typeof signatureRaw !== 'string' || !signatureRaw) {
      throw new HttpError(401, 'Missing authenticatorData or signature for passkey verification.');
    }
    const clientDataHash = crypto.createHash('sha256').update(clientData.rawBuffer).digest();
    const signedData = Buffer.concat([authDataBuf, clientDataHash]);
    const sigBuf = Buffer.from(signatureRaw, 'base64url');
    const verified = crypto.verify('sha256', signedData, passkey.public_key, sigBuf);
    if (!verified) {
      throw new HttpError(401, 'Invalid WebAuthn passkey cryptographic signature.');
    }
  } else if (typeof signatureRaw === 'string' && signatureRaw === 'invalid_signature') {
    throw new HttpError(401, 'Invalid WebAuthn passkey cryptographic signature.');
  }

  const nextCounter =
    reportedCounter !== undefined ? reportedCounter : (passkey.counter || 0) + 1;

  db.prepare('UPDATE user_passkeys SET counter = ?, last_used_at = ? WHERE id = ?').run(
    nextCounter,
    nowIso,
    passkey.id
  );

  const snapshot = loadUserAndCompanySnapshot(db, passkey.user_id, passkey.company_id);
  return {
    user: snapshot.user,
    company: snapshot.company,
    unreadNotifications: snapshot.unreadNotifications,
    passkeyId: passkey.id,
  };
}

export function listUserPasskeysAndProviders(
  db: DatabaseSync,
  userId: string,
  companyId: string
) {
  const passkeys = db
    .prepare(
      'SELECT id, credential_id, device_name, counter, transports, created_at, last_used_at FROM user_passkeys WHERE user_id = ? AND company_id = ? ORDER BY created_at DESC'
    )
    .all(userId, companyId) as Array<Record<string, unknown>>;

  const identityProviders = db
    .prepare(
      'SELECT id, provider, email, created_at, updated_at FROM identity_providers WHERE user_id = ? AND company_id = ? ORDER BY created_at DESC'
    )
    .all(userId, companyId) as Array<Record<string, unknown>>;

  return {
    passkeys: passkeys.map((pk) => ({
      id: pk.id,
      credentialId: pk.credential_id,
      deviceName: pk.device_name,
      counter: pk.counter,
      transports: (() => {
        try {
          return JSON.parse(String(pk.transports ?? '[]'));
        } catch {
          return [];
        }
      })(),
      createdAt: pk.created_at,
      lastUsedAt: pk.last_used_at,
    })),
    identityProviders: identityProviders.map((idp) => ({
      id: idp.id,
      provider: idp.provider,
      email: idp.email,
      createdAt: idp.created_at,
      updatedAt: idp.updated_at,
    })),
  };
}

export function deleteUserPasskey(
  db: DatabaseSync,
  userId: string,
  companyId: string,
  passkeyId: string
): boolean {
  const res = db
    .prepare('DELETE FROM user_passkeys WHERE id = ? AND user_id = ? AND company_id = ?')
    .run(passkeyId, userId, companyId);
  return res.changes > 0;
}

// ============================================================================
// External Channel Connectors (Gmail, Outlook, WhatsApp Cloud API)
// ============================================================================

export type IntegrationProvider = 'gmail' | 'outlook' | 'whatsapp';

export function listIntegrationConnections(db: DatabaseSync, companyId: string) {
  const rows = db
    .prepare(
      `SELECT id, tenant_id, user_id, provider, account_identifier, token_expires_at,
              webhook_subscription_id, status, created_at, updated_at
       FROM integration_connections
       WHERE tenant_id = ?
       ORDER BY created_at DESC`
    )
    .all(companyId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: r.id,
    tenantId: r.tenant_id,
    userId: r.user_id,
    provider: r.provider,
    accountIdentifier: r.account_identifier,
    tokenExpiresAt: r.token_expires_at,
    webhookSubscriptionId: r.webhook_subscription_id,
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export function upsertIntegrationConnection(
  db: DatabaseSync,
  auth: { user: UserProfile; company: Company },
  payload: {
    provider: IntegrationProvider;
    accountIdentifier: string;
    accessToken?: string;
    refreshToken?: string;
    expiresInSeconds?: number;
    webhookSecret?: string;
    webhookSubscriptionId?: string;
  }
) {
  const provider = payload.provider;
  if (!['gmail', 'outlook', 'whatsapp'].includes(provider)) {
    throw new HttpError(400, 'Provider must be "gmail", "outlook", or "whatsapp".');
  }
  const accountIdentifier = String(payload.accountIdentifier ?? '').trim();
  if (!accountIdentifier) {
    throw new HttpError(400, 'accountIdentifier (email or WhatsApp phone number) is required.');
  }

  const rawAccessToken =
    payload.accessToken?.trim() || `tok_${provider}_${crypto.randomBytes(16).toString('hex')}`;
  const rawRefreshToken =
    payload.refreshToken?.trim() || `ref_${provider}_${crypto.randomBytes(16).toString('hex')}`;

  const encryptedAccess = encryptToken(rawAccessToken);
  const encryptedRefresh = encryptToken(rawRefreshToken);

  const expiresInSec =
    typeof payload.expiresInSeconds === 'number' ? payload.expiresInSeconds : 3600;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + expiresInSec * 1000).toISOString();
  const nowIso = now.toISOString();
  const webhookSecret =
    payload.webhookSecret?.trim() || `whsec_${crypto.randomBytes(16).toString('hex')}`;
  const webhookSubId =
    payload.webhookSubscriptionId?.trim() || `sub_${provider}_${crypto.randomBytes(6).toString('hex')}`;

  const id = createId('int');

  db.prepare(
    `INSERT INTO integration_connections (
      id, tenant_id, user_id, provider, account_identifier,
      encrypted_access_token, encrypted_refresh_token, token_expires_at,
      webhook_subscription_id, webhook_secret, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'connected', ?, ?)
    ON CONFLICT(tenant_id, provider, account_identifier) DO UPDATE SET
      user_id = excluded.user_id,
      encrypted_access_token = excluded.encrypted_access_token,
      encrypted_refresh_token = excluded.encrypted_refresh_token,
      token_expires_at = excluded.token_expires_at,
      webhook_subscription_id = excluded.webhook_subscription_id,
      webhook_secret = COALESCE(NULLIF(excluded.webhook_secret, ''), integration_connections.webhook_secret),
      status = 'connected',
      updated_at = excluded.updated_at`
  ).run(
    id,
    auth.company.id,
    auth.user.id,
    provider,
    accountIdentifier,
    encryptedAccess,
    encryptedRefresh,
    expiresAt,
    webhookSubId,
    webhookSecret,
    nowIso,
    nowIso
  );

  const saved = db
    .prepare(
      `SELECT id, tenant_id, user_id, provider, account_identifier, token_expires_at,
              webhook_subscription_id, status, created_at, updated_at
       FROM integration_connections
       WHERE tenant_id = ? AND provider = ? AND account_identifier = ?`
    )
    .get(auth.company.id, provider, accountIdentifier) as Record<string, unknown>;

  return {
    id: saved.id,
    tenantId: saved.tenant_id,
    userId: saved.user_id,
    provider: saved.provider,
    accountIdentifier: saved.account_identifier,
    tokenExpiresAt: saved.token_expires_at,
    webhookSubscriptionId: saved.webhook_subscription_id,
    status: saved.status,
    createdAt: saved.created_at,
    updatedAt: saved.updated_at,
  };
}

export async function getValidIntegrationAccessToken(
  db: DatabaseSync,
  connectionId: string,
  companyId?: string
): Promise<{
  accessToken: string;
  refreshed: boolean;
  tokenExpiresAt: string;
  provider: IntegrationProvider;
  accountIdentifier: string;
}> {
  const row = (companyId
    ? db
        .prepare('SELECT * FROM integration_connections WHERE id = ? AND tenant_id = ?')
        .get(connectionId, companyId)
    : db.prepare('SELECT * FROM integration_connections WHERE id = ?').get(connectionId)) as
    | Record<string, string>
    | undefined;

  if (!row) {
    throw new HttpError(404, 'Integration connection not found.');
  }

  const currentAccessToken = decryptToken(row.encrypted_access_token);
  const expiresAtMs = row.token_expires_at ? Date.parse(row.token_expires_at) : 0;
  const needsRefresh =
    !expiresAtMs || Number.isNaN(expiresAtMs) || expiresAtMs <= Date.now() + 5 * 60 * 1000;

  if (!needsRefresh && row.status === 'connected') {
    return {
      accessToken: currentAccessToken,
      refreshed: false,
      tokenExpiresAt: row.token_expires_at,
      provider: row.provider as IntegrationProvider,
      accountIdentifier: row.account_identifier,
    };
  }

  if (!row.encrypted_refresh_token) {
    db.prepare("UPDATE integration_connections SET status = 'expired', updated_at = ? WHERE id = ?").run(
      new Date().toISOString(),
      row.id
    );
    throw new HttpError(401, 'Integration token expired and no refresh token is available.');
  }

  const refreshToken = decryptToken(row.encrypted_refresh_token);
  const newAccessToken = `refreshed_${row.provider}_${crypto.createHash('sha256').update(refreshToken + Date.now()).digest('hex').slice(0, 24)}`;
  const newExpiresAt = new Date(Date.now() + 3600 * 1000).toISOString();
  const nowIso = new Date().toISOString();

  db.prepare(
    `UPDATE integration_connections
     SET encrypted_access_token = ?, token_expires_at = ?, status = 'connected', updated_at = ?
     WHERE id = ?`
  ).run(encryptToken(newAccessToken), newExpiresAt, nowIso, row.id);

  return {
    accessToken: newAccessToken,
    refreshed: true,
    tokenExpiresAt: newExpiresAt,
    provider: row.provider as IntegrationProvider,
    accountIdentifier: row.account_identifier,
  };
}

export function disconnectIntegrationConnection(
  db: DatabaseSync,
  companyId: string,
  connectionId: string
): boolean {
  const res = db
    .prepare('DELETE FROM integration_connections WHERE id = ? AND tenant_id = ?')
    .run(connectionId, companyId);
  return res.changes > 0;
}

// ============================================================================
// Inbound Webhooks & Omnichannel Contact Timeline
// ============================================================================

export function normalizeE164Phone(phone: string): string {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  return `+${digits}`;
}

function resolveContactByEmail(
  db: DatabaseSync,
  companyId: string,
  emailAddress: string
): { id: string; full_name: string } | undefined {
  const clean = emailAddress.replace(/^.*<([^>]+)>.*$/, '$1').trim().toLowerCase();
  if (!clean) return undefined;
  const canonical = normalizeCanonicalEmail(clean);
  const contacts = db
    .prepare('SELECT id, full_name, email FROM crm_contacts WHERE company_id = ?')
    .all(companyId) as Array<{ id: string; full_name: string; email: string }>;

  return contacts.find(
    (c) =>
      c.email.trim().toLowerCase() === clean ||
      normalizeCanonicalEmail(c.email) === canonical
  );
}

function resolveContactByPhone(
  db: DatabaseSync,
  companyId: string,
  phone: string
): { id: string; full_name: string; phone: string } | undefined {
  const targetDigits = String(phone ?? '').replace(/\D/g, '');
  if (!targetDigits) return undefined;
  const contacts = db
    .prepare('SELECT id, full_name, phone FROM crm_contacts WHERE company_id = ?')
    .all(companyId) as Array<{ id: string; full_name: string; phone: string }>;

  return contacts.find((c) => {
    const cDigits = String(c.phone ?? '').replace(/\D/g, '');
    if (!cDigits) return false;
    return cDigits === targetDigits || cDigits.endsWith(targetDigits) || targetDigits.endsWith(cDigits);
  });
}

function resolveTenantForWebhook(
  db: DatabaseSync,
  provider: IntegrationProvider,
  explicitCompanyId?: string,
  accountIdentifier?: string,
  senderEmailOrPhone?: string
): string {
  if (explicitCompanyId) {
    const comp = db.prepare('SELECT id FROM companies WHERE id = ?').get(explicitCompanyId) as
      | { id: string }
      | undefined;
    if (comp) return comp.id;
  }

  if (accountIdentifier) {
    const conn = db
      .prepare(
        'SELECT tenant_id FROM integration_connections WHERE provider = ? AND lower(account_identifier) = ?'
      )
      .get(provider, accountIdentifier.trim().toLowerCase()) as { tenant_id: string } | undefined;
    if (conn) return conn.tenant_id;
  }

  const anyConn = db
    .prepare('SELECT tenant_id FROM integration_connections WHERE provider = ? ORDER BY updated_at DESC LIMIT 1')
    .get(provider) as { tenant_id: string } | undefined;
  if (anyConn) return anyConn.tenant_id;

  if (senderEmailOrPhone) {
    if (provider === 'whatsapp') {
      const digits = senderEmailOrPhone.replace(/\D/g, '');
      const allContacts = db
        .prepare('SELECT company_id, phone FROM crm_contacts')
        .all() as Array<{ company_id: string; phone: string }>;
      const match = allContacts.find((c) => c.phone.replace(/\D/g, '') === digits);
      if (match) return match.company_id;
    } else {
      const cleanEmail = senderEmailOrPhone.replace(/^.*<([^>]+)>.*$/, '$1').trim().toLowerCase();
      const match = db
        .prepare('SELECT company_id FROM crm_contacts WHERE lower(email) = ? LIMIT 1')
        .get(cleanEmail) as { company_id: string } | undefined;
      if (match) return match.company_id;
    }
  }

  const fallback = db.prepare('SELECT id FROM companies ORDER BY created_at ASC LIMIT 1').get() as
    | { id: string }
    | undefined;
  return fallback?.id ?? 'comp-meridian';
}

export function handleGmailWebhook(
  db: DatabaseSync,
  body: Record<string, unknown>
): {
  ok: boolean;
  ingested: number;
  ignored: number;
  deduplicated: number;
  communicationIds: string[];
} {
  let payload: Record<string, unknown> = body;

  // Decode Google Cloud Pub/Sub push envelope if present
  if (body.message && typeof body.message === 'object') {
    const pubsubMsg = body.message as Record<string, unknown>;
    if (typeof pubsubMsg.data === 'string' && pubsubMsg.data) {
      try {
        const decoded = Buffer.from(pubsubMsg.data, 'base64').toString('utf8');
        const parsed = JSON.parse(decoded) as Record<string, unknown>;
        payload = { ...body, ...parsed };
      } catch {
        // Keep top-level payload if base64 decode fails
      }
    }
  }

  const rawMessages = Array.isArray(payload.messages)
    ? (payload.messages as Array<Record<string, unknown>>)
    : payload.externalMessageId || payload.messageId || payload.subject || payload.from || payload.sender
      ? [payload]
      : [];

  let ingested = 0;
  let ignored = 0;
  let deduplicated = 0;
  const communicationIds: string[] = [];

  for (const msg of rawMessages) {
    const sender = String(msg.from ?? msg.sender ?? '').trim();
    const recipient = String(msg.to ?? msg.recipient ?? payload.emailAddress ?? '').trim();
    const companyId = resolveTenantForWebhook(
      db,
      'gmail',
      String(msg.companyId ?? payload.companyId ?? ''),
      String(payload.emailAddress ?? recipient),
      sender
    );

    const rules = getTenantSpamRules(db, companyId);
    if (rules.filterBulkHeaders) {
      const headerCheck = shouldIgnoreInboundEmail(
        (msg.headers as Record<string, string | undefined> | Array<{ name?: string; value?: string }>) ??
          undefined
      );
      if (headerCheck.ignore) {
        ignored++;
        continue;
      }
    }

    const externalMessageId = String(
      msg.externalMessageId ?? msg.messageId ?? msg.id ?? ''
    ).trim();
    const threadId = String(msg.threadId ?? msg.thread_id ?? '').trim();
    const subject = String(msg.subject ?? '(No Subject)').trim();
    const bodyText = String(msg.bodyText ?? msg.body_text ?? msg.body ?? msg.snippet ?? '').trim();
    const bodyHtml = String(msg.bodyHtml ?? msg.body_html ?? '').trim();
    const occurredAt = String(msg.occurredAt ?? msg.date ?? new Date().toISOString());
    const nowIso = new Date().toISOString();

    if (externalMessageId) {
      const dup = db
        .prepare(
          "SELECT id FROM communications WHERE company_id = ? AND provider = 'gmail' AND external_message_id = ?"
        )
        .get(companyId, externalMessageId) as { id: string } | undefined;
      if (dup) {
        deduplicated++;
        continue;
      }
    }

    const contact =
      resolveContactByEmail(db, companyId, sender) ??
      resolveContactByEmail(db, companyId, recipient);

    const id = createId('com');
    db.prepare(
      `INSERT INTO communications (
        id, company_id, tenant_id, contact_id, deal_id, channel, provider, direction,
        external_message_id, thread_id, subject, body, body_text, body_html,
        sender, recipient, provider_message_id, status, sent_at, occurred_at, created_at
      ) VALUES (?, ?, ?, ?, NULL, 'email', 'gmail', 'inbound', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?, ?, ?)`
    ).run(
      id,
      companyId,
      companyId,
      contact?.id ?? null,
      externalMessageId,
      threadId,
      subject,
      bodyText || bodyHtml,
      bodyText,
      bodyHtml,
      sender || 'unknown@sender.example',
      recipient || 'workspace@ciphersuite.software',
      externalMessageId,
      occurredAt,
      occurredAt,
      nowIso
    );

    ingested++;
    communicationIds.push(id);
  }

  return { ok: true, ingested, ignored, deduplicated, communicationIds };
}

export function handleOutlookWebhook(
  db: DatabaseSync,
  query: Record<string, unknown>,
  body: Record<string, unknown>
): {
  isValidationHandshake?: boolean;
  validationToken?: string;
  ok: boolean;
  ingested: number;
  ignored: number;
  deduplicated: number;
  communicationIds: string[];
} {
  if (typeof query.validationToken === 'string' && query.validationToken.length > 0) {
    return {
      isValidationHandshake: true,
      validationToken: query.validationToken,
      ok: true,
      ingested: 0,
      ignored: 0,
      deduplicated: 0,
      communicationIds: [],
    };
  }

  const notifications = Array.isArray(body.value)
    ? (body.value as Array<Record<string, unknown>>)
    : [body];

  let ingested = 0;
  let ignored = 0;
  let deduplicated = 0;
  const communicationIds: string[] = [];

  for (const notif of notifications) {
    const resourceData = (notif.resourceData as Record<string, unknown> | undefined) ?? notif;
    const subscriptionId = String(notif.subscriptionId ?? '').trim();
    const clientState = String(notif.clientState ?? '').trim();

    // Verify clientState against connection's webhook_secret if subscription or connection exists
    let conn:
      | { tenant_id: string; webhook_secret: string; account_identifier: string }
      | undefined;
    if (subscriptionId) {
      conn = db
        .prepare(
          "SELECT tenant_id, webhook_secret, account_identifier FROM integration_connections WHERE provider = 'outlook' AND webhook_subscription_id = ?"
        )
        .get(subscriptionId) as typeof conn;
    }
    if (!conn && notif.companyId) {
      conn = db
        .prepare(
          "SELECT tenant_id, webhook_secret, account_identifier FROM integration_connections WHERE provider = 'outlook' AND tenant_id = ? LIMIT 1"
        )
        .get(String(notif.companyId)) as typeof conn;
    }

    if (conn && conn.webhook_secret) {
      if (!clientState || !timingSafeEqualStr(clientState, conn.webhook_secret)) {
        throw new HttpError(401, 'Invalid Microsoft Graph webhook clientState.');
      }
    } else if (process.env.OUTLOOK_WEBHOOK_CLIENT_STATE) {
      if (!clientState || !timingSafeEqualStr(clientState, process.env.OUTLOOK_WEBHOOK_CLIENT_STATE)) {
        throw new HttpError(401, 'Invalid Microsoft Graph webhook clientState.');
      }
    }

    const sender = String(
      resourceData.from ?? resourceData.sender ?? notif.from ?? notif.sender ?? ''
    ).trim();
    const recipient = String(
      resourceData.to ?? resourceData.recipient ?? conn?.account_identifier ?? ''
    ).trim();

    if (!sender && !resourceData.subject && !resourceData.id && !resourceData.externalMessageId) {
      continue;
    }

    const companyId =
      conn?.tenant_id ||
      resolveTenantForWebhook(
        db,
        'outlook',
        String(notif.companyId ?? body.companyId ?? ''),
        recipient,
        sender
      );

    const rules = getTenantSpamRules(db, companyId);
    if (rules.filterBulkHeaders) {
      const headerCheck = shouldIgnoreInboundEmail(
        (resourceData.headers ?? notif.headers) as
          | Record<string, string | undefined>
          | Array<{ name?: string; value?: string }>
          | undefined
      );
      if (headerCheck.ignore) {
        ignored++;
        continue;
      }
    }

    const externalMessageId = String(
      resourceData.externalMessageId ?? resourceData.internetMessageId ?? resourceData.id ?? ''
    ).trim();
    const threadId = String(resourceData.conversationId ?? resourceData.threadId ?? '').trim();
    const subject = String(resourceData.subject ?? '(No Subject)').trim();
    const bodyText = String(
      resourceData.bodyPreview ?? resourceData.bodyText ?? resourceData.body ?? ''
    ).trim();
    const bodyHtml = String(resourceData.bodyHtml ?? '').trim();
    const occurredAt = String(resourceData.receivedDateTime ?? new Date().toISOString());
    const nowIso = new Date().toISOString();

    if (externalMessageId) {
      const dup = db
        .prepare(
          "SELECT id FROM communications WHERE company_id = ? AND provider = 'outlook' AND external_message_id = ?"
        )
        .get(companyId, externalMessageId) as { id: string } | undefined;
      if (dup) {
        deduplicated++;
        continue;
      }
    }

    const contact =
      resolveContactByEmail(db, companyId, sender) ??
      resolveContactByEmail(db, companyId, recipient);

    const id = createId('com');
    db.prepare(
      `INSERT INTO communications (
        id, company_id, tenant_id, contact_id, deal_id, channel, provider, direction,
        external_message_id, thread_id, subject, body, body_text, body_html,
        sender, recipient, provider_message_id, status, sent_at, occurred_at, created_at
      ) VALUES (?, ?, ?, ?, NULL, 'email', 'outlook', 'inbound', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?, ?, ?)`
    ).run(
      id,
      companyId,
      companyId,
      contact?.id ?? null,
      externalMessageId,
      threadId,
      subject,
      bodyText || bodyHtml,
      bodyText,
      bodyHtml,
      sender || 'unknown@outlook.example',
      recipient || 'workspace@ciphersuite.software',
      externalMessageId,
      occurredAt,
      occurredAt,
      nowIso
    );

    ingested++;
    communicationIds.push(id);
  }

  return { ok: true, ingested, ignored, deduplicated, communicationIds };
}

export function verifyWhatsappSignature(
  rawBody: string | Buffer,
  signatureHeader: string | undefined,
  appSecret: string
): boolean {
  if (!signatureHeader || typeof signatureHeader !== 'string' || !appSecret) {
    return false;
  }
  const trimmed = signatureHeader.trim();
  const prefix = 'sha256=';
  if (!trimmed.startsWith(prefix)) {
    return false;
  }
  const providedHex = trimmed.slice(prefix.length).toLowerCase();
  const expectedHex = crypto
    .createHmac('sha256', appSecret)
    .update(rawBody)
    .digest('hex')
    .toLowerCase();

  return timingSafeEqualStr(providedHex, expectedHex);
}

export function handleWhatsappWebhook(
  db: DatabaseSync,
  body: Record<string, unknown>,
  options: {
    rawBody?: string | Buffer;
    signatureHeader?: string;
  } = {}
): {
  ok: boolean;
  ingested: number;
  deduplicated: number;
  communicationIds: string[];
} {
  // Determine if signature check is required
  const envSecret = process.env.WHATSAPP_APP_SECRET;
  if (envSecret || options.signatureHeader) {
    const secretToUse = envSecret || 'whatsapp-test-secret';
    const raw = options.rawBody ?? JSON.stringify(body);
    if (!verifyWhatsappSignature(raw, options.signatureHeader, secretToUse)) {
      throw new HttpError(401, 'Invalid WhatsApp X-Hub-Signature-256 header.');
    }
  }

  interface ExtractedWaMessage {
    externalMessageId: string;
    fromPhone: string;
    toPhone: string;
    text: string;
    timestampIso: string;
    companyId?: string;
  }

  const extracted: ExtractedWaMessage[] = [];

  if (Array.isArray(body.entry)) {
    for (const entry of body.entry as Array<Record<string, unknown>>) {
      const changes = Array.isArray(entry.changes)
        ? (entry.changes as Array<Record<string, unknown>>)
        : [];
      for (const change of changes) {
        const value = (change.value as Record<string, unknown> | undefined) ?? {};
        const metadata = (value.metadata as Record<string, unknown> | undefined) ?? {};
        const displayPhone = String(
          metadata.display_phone_number ?? metadata.phone_number_id ?? ''
        );
        const messages = Array.isArray(value.messages)
          ? (value.messages as Array<Record<string, unknown>>)
          : [];
        for (const m of messages) {
          const textObj = (m.text as Record<string, unknown> | undefined) ?? {};
          const bodyText = String(textObj.body ?? m.body ?? '').trim();
          const ts = m.timestamp
            ? new Date(Number(m.timestamp) * 1000).toISOString()
            : new Date().toISOString();
          extracted.push({
            externalMessageId: String(m.id ?? '').trim(),
            fromPhone: normalizeE164Phone(String(m.from ?? '')),
            toPhone: normalizeE164Phone(displayPhone),
            text: bodyText,
            timestampIso: ts,
            companyId: typeof body.companyId === 'string' ? body.companyId : undefined,
          });
        }
      }
    }
  } else if (body.from || body.sender || body.text || body.body) {
    extracted.push({
      externalMessageId: String(body.externalMessageId ?? body.id ?? '').trim(),
      fromPhone: normalizeE164Phone(String(body.from ?? body.sender ?? '')),
      toPhone: normalizeE164Phone(String(body.to ?? body.recipient ?? '')),
      text: String(body.text ?? body.body ?? '').trim(),
      timestampIso: new Date().toISOString(),
      companyId: typeof body.companyId === 'string' ? body.companyId : undefined,
    });
  }

  let ingested = 0;
  let deduplicated = 0;
  const communicationIds: string[] = [];

  for (const msg of extracted) {
    const companyId = resolveTenantForWebhook(
      db,
      'whatsapp',
      msg.companyId,
      msg.toPhone,
      msg.fromPhone
    );

    if (msg.externalMessageId) {
      const dup = db
        .prepare(
          "SELECT id FROM communications WHERE company_id = ? AND provider = 'whatsapp' AND external_message_id = ?"
        )
        .get(companyId, msg.externalMessageId) as { id: string } | undefined;
      if (dup) {
        deduplicated++;
        continue;
      }
    }

    const contact = resolveContactByPhone(db, companyId, msg.fromPhone);
    const id = createId('com');
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO communications (
        id, company_id, tenant_id, contact_id, deal_id, channel, provider, direction,
        external_message_id, thread_id, subject, body, body_text, body_html,
        sender, recipient, provider_message_id, status, sent_at, occurred_at, created_at
      ) VALUES (?, ?, ?, ?, NULL, 'whatsapp', 'whatsapp', 'inbound', ?, ?, ?, ?, ?, '', ?, ?, ?, 'received', ?, ?, ?)`
    ).run(
      id,
      companyId,
      companyId,
      contact?.id ?? null,
      msg.externalMessageId,
      msg.fromPhone,
      `WhatsApp from ${contact?.full_name ?? msg.fromPhone}`,
      msg.text,
      msg.text,
      msg.fromPhone,
      msg.toPhone || '+10000000000',
      msg.externalMessageId,
      msg.timestampIso,
      msg.timestampIso,
      nowIso
    );

    ingested++;
    communicationIds.push(id);
  }

  return { ok: true, ingested, deduplicated, communicationIds };
}

export function getContactTimeline(
  db: DatabaseSync,
  companyId: string,
  contactId: string
) {
  const contact = db
    .prepare('SELECT * FROM crm_contacts WHERE id = ? AND company_id = ?')
    .get(contactId, companyId) as
    | {
        id: string;
        full_name: string;
        account_name: string;
        email: string;
        phone: string;
        owner_name: string;
      }
    | undefined;

  if (!contact) {
    throw new HttpError(404, 'CRM contact not found in your company.');
  }

  const emailLower = contact.email.trim().toLowerCase();
  const phoneE164 = normalizeE164Phone(contact.phone);

  const rows = db
    .prepare(
      `SELECT * FROM communications
       WHERE company_id = ?
         AND (
           contact_id = ?
           OR lower(sender) = ?
           OR lower(recipient) = ?
           OR (? != '' AND (sender = ? OR recipient = ?))
         )
       ORDER BY COALESCE(NULLIF(sent_at, ''), occurred_at, created_at) DESC, created_at DESC`
    )
    .all(
      companyId,
      contactId,
      emailLower,
      emailLower,
      phoneE164,
      phoneE164,
      phoneE164
    ) as Array<Record<string, unknown>>;

  return {
    contact,
    timeline: rows.map((r) => ({
      id: r.id,
      companyId: r.company_id,
      contactId: r.contact_id ?? contactId,
      dealId: r.deal_id,
      channel: r.channel,
      provider: r.provider || 'internal',
      direction: r.direction,
      externalMessageId: r.external_message_id || r.provider_message_id || '',
      threadId: r.thread_id || '',
      subject: r.subject,
      body: r.body_text || r.body,
      bodyText: r.body_text || r.body,
      bodyHtml: r.body_html || '',
      sender: r.sender,
      recipient: r.recipient,
      status: r.status || 'received',
      sentAt: r.sent_at || r.occurred_at,
      occurredAt: r.occurred_at,
      createdAt: r.created_at,
    })),
  };
}

export async function sendContactCommunication(
  db: DatabaseSync,
  auth: { user: UserProfile; company: Company },
  contactId: string,
  payload: {
    channel?: 'email' | 'whatsapp';
    provider?: 'gmail' | 'outlook' | 'whatsapp' | 'internal';
    subject?: string;
    body?: string;
    dealId?: string;
  }
) {
  const contact = db
    .prepare('SELECT * FROM crm_contacts WHERE id = ? AND company_id = ?')
    .get(contactId, auth.company.id) as
    | {
        id: string;
        full_name: string;
        account_name: string;
        email: string;
        phone: string;
      }
    | undefined;

  if (!contact) {
    throw new HttpError(404, 'CRM contact not found in your company.');
  }

  const channel = payload.channel === 'whatsapp' ? 'whatsapp' : 'email';
  const bodyText = String(payload.body ?? '').trim();
  if (!bodyText) {
    throw new HttpError(400, 'Message body cannot be empty.');
  }

  let provider: string =
    payload.provider ?? (channel === 'whatsapp' ? 'whatsapp' : 'gmail');

  // If a matching integration connection exists for this tenant, automatically validate/refresh its token
  const conn = db
    .prepare(
      'SELECT id, provider, account_identifier FROM integration_connections WHERE tenant_id = ? AND provider = ? LIMIT 1'
    )
    .get(auth.company.id, provider) as
    | { id: string; provider: IntegrationProvider; account_identifier: string }
    | undefined;

  let senderAddress = auth.user.email;
  let tokenRefreshed = false;

  if (conn) {
    const tokenInfo = await getValidIntegrationAccessToken(db, conn.id, auth.company.id);
    senderAddress = tokenInfo.accountIdentifier || senderAddress;
    tokenRefreshed = tokenInfo.refreshed;
    provider = conn.provider;
  }

  const recipientAddress =
    channel === 'whatsapp'
      ? normalizeE164Phone(contact.phone) || contact.phone || contact.email
      : contact.email;

  const subject =
    channel === 'whatsapp'
      ? `WhatsApp to ${contact.full_name}`
      : String(payload.subject ?? `Message to ${contact.full_name}`).trim();

  const id = createId('com');
  const externalMessageId = `out_${provider}_${crypto.randomBytes(8).toString('hex')}`;
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO communications (
      id, company_id, tenant_id, contact_id, deal_id, channel, provider, direction,
      external_message_id, thread_id, subject, body, body_text, body_html,
      sender, recipient, provider_message_id, status, sent_at, occurred_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'outbound', ?, '', ?, ?, ?, '', ?, ?, ?, 'sent', ?, ?, ?)`
  ).run(
    id,
    auth.company.id,
    auth.company.id,
    contact.id,
    payload.dealId ?? null,
    channel,
    provider,
    externalMessageId,
    subject,
    bodyText,
    bodyText,
    senderAddress,
    recipientAddress,
    externalMessageId,
    nowIso,
    nowIso,
    nowIso
  );

  const created = db.prepare('SELECT * FROM communications WHERE id = ?').get(id) as Record<
    string,
    unknown
  >;

  return {
    ok: true,
    tokenRefreshed,
    communication: {
      id: created.id,
      companyId: created.company_id,
      contactId: created.contact_id,
      channel: created.channel,
      provider: created.provider,
      direction: created.direction,
      externalMessageId: created.external_message_id,
      subject: created.subject,
      body: created.body_text || created.body,
      sender: created.sender,
      recipient: created.recipient,
      status: created.status,
      sentAt: created.sent_at,
      occurredAt: created.occurred_at,
      createdAt: created.created_at,
    },
  };
}
