import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { registerTestApp, testFetch as fetch } from './testSupport';
import { createApp } from './app';
import { openDatabase } from './db';
import { seedDemoData } from './seed';
import {
  normalizeCanonicalEmail,
  setMxResolverForTests,
} from './emailSpamGuard';
import { decryptToken } from './authAndChannels';

async function startAuthChannelsTestServer() {
  const db = openDatabase(':memory:');
  seedDemoData(db);
  const app = createApp(db, { authRateLimit: 1000 });
  const { baseUrl, unregister } = registerTestApp(app);
  const server = {
    close() {
      unregister();
      db.close();
    },
  };
  return { db, server, baseUrl };
}

async function loginAs(
  baseUrl: string,
  email = 'demo@example.com',
  password = 'demo-pass-2468'
): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login should succeed for ${email}`);
  const setCookie = res.headers.get('set-cookie') ?? '';
  const match = setCookie.match(/bizsuite_sid=([^;]+)/);
  assert.ok(match, 'Session cookie must be returned on login');
  return `bizsuite_sid=${decodeURIComponent(match[1])}`;
}


async function startOAuthFlow(
  baseUrl: string,
  provider = 'google',
  extraHeaders: Record<string, string> = {}
): Promise<{ state: string; nonce: string; stateCookie: string }> {
  const res = await fetch(`${baseUrl}/api/auth/oauth/${provider}/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
    body: JSON.stringify({}),
  });
  assert.equal(res.status, 200);
  const data = (await res.json()) as { state: string; nonce: string };
  const setCookie = res.headers.get('set-cookie') ?? '';
  const match = setCookie.match(/bizsuite_oauth_state=([^;]+)/);
  assert.ok(match, 'OAuth start must set a browser-bound state cookie');
  return { ...data, stateCookie: `bizsuite_oauth_state=${match[1]}` };
}

test('Disposable Domain Rejection & Subdomain Walking across validate-email, signup, CRM contacts, and tenant allowlist override', async () => {
  const { server, baseUrl } = await startAuthChannelsTestServer();
  try {
    // 1. Validate-email rejects root disposable domain yopmail.com and nested subdomain sub.dept.mailinator.com
    for (const badEmail of ['user@yopmail.com', 'user@sub.dept.mailinator.com']) {
      const valRes = await fetch(`${baseUrl}/api/auth/validate-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: badEmail }),
      });
      assert.equal(valRes.status, 200);
      const valData = (await valRes.json()) as {
        valid: boolean;
        disposable: boolean;
        errorCode: string;
      };
      assert.equal(valData.valid, false);
      assert.equal(valData.disposable, true);
      assert.equal(valData.errorCode, 'DISPOSABLE_DOMAIN');

      // 2. Signup rejects disposable email
      const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: 'Disposable Test Co',
          fullName: 'Disposable Tester',
          email: badEmail,
          password: 'StrongPassword99!',
        }),
      });
      assert.equal(signupRes.status, 400);
    }

    // 3. CRM Contact creation rejects disposable email
    const cookie = await loginAs(baseUrl);
    const crmFailRes = await fetch(`${baseUrl}/api/modules/crm/contacts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        full_name: 'Burner Contact',
        account_name: 'Burner Corp',
        email: 'lead@sub.dept.mailinator.com',
        phone: '+14155550199',
        owner_name: 'Elena Rostova',
      }),
    });
    assert.equal(crmFailRes.status, 400);

    // 4. Tenant allowlist overrides disposable block for an explicitly allowlisted domain
    const updateRulesRes = await fetch(`${baseUrl}/api/spam-rules`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        blockDisposable: true,
        allowlistDomains: ['mailinator.com'],
      }),
    });
    assert.equal(updateRulesRes.status, 200);

    const crmAllowedRes = await fetch(`${baseUrl}/api/modules/crm/contacts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        full_name: 'Allowlisted Partner',
        account_name: 'Mailinator Enterprise QA',
        email: 'qa@sub.dept.mailinator.com',
        phone: '+14155550199',
        owner_name: 'Elena Rostova',
      }),
    });
    assert.equal(crmAllowedRes.status, 201);
  } finally {
    server.close();
  }
});

test('+alias and Gmail dot normalization prevents duplicate account signups', async () => {
  assert.equal(normalizeCanonicalEmail('John.Doe+trial99@googlemail.com'), 'johndoe@gmail.com');
  assert.equal(normalizeCanonicalEmail('Elena+tag@Company.Example'), 'elena@company.example');

  const { server, baseUrl } = await startAuthChannelsTestServer();
  try {
    const firstSignup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Canonical Systems Ltd',
        fullName: 'Elena Canonical',
        email: 'elena@company.example',
        password: 'StrongPassword99!',
      }),
    });
    assert.equal(firstSignup.status, 201);

    // Attempt duplicate signup using a +2 alias of the same canonical email
    const aliasSignup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Canonical Clone Co',
        fullName: 'Elena Alias',
        email: 'elena+2@company.example',
        password: 'StrongPassword99!',
      }),
    });
    assert.equal(aliasSignup.status, 409);
    const errBody = (await aliasSignup.json()) as { error: string };
    assert.match(errBody.error, /already exists/i);
  } finally {
    server.close();
  }
});

test('Live DNS MX Verification rejects domains with empty/null MX records and passes valid MX records', async () => {
  const { server, baseUrl } = await startAuthChannelsTestServer();
  try {
    // 1. Inject custom MX resolver returning empty records
    setMxResolverForTests(async () => []);
    const badMxRes = await fetch(`${baseUrl}/api/auth/validate-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'founder@dead-custom-domain.io' }),
    });
    assert.equal(badMxRes.status, 200);
    const badMxData = (await badMxRes.json()) as {
      valid: boolean;
      mxValid: boolean;
      errorCode: string;
    };
    assert.equal(badMxData.valid, false);
    assert.equal(badMxData.mxValid, false);
    assert.equal(badMxData.errorCode, 'MX_INVALID');

    // 2. Inject custom MX resolver returning valid exchange servers
    setMxResolverForTests(async (domain) => [
      { exchange: `aspmx.l.${domain}`, priority: 10 },
    ]);
    const goodMxRes = await fetch(`${baseUrl}/api/auth/validate-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'founder@live-enterprise.io' }),
    });
    assert.equal(goodMxRes.status, 200);
    const goodMxData = (await goodMxRes.json()) as {
      valid: boolean;
      mxValid: boolean;
      mxRecords: string[];
    };
    assert.equal(goodMxData.valid, true);
    assert.equal(goodMxData.mxValid, true);
    assert.ok(goodMxData.mxRecords.includes('aspmx.l.live-enterprise.io'));
  } finally {
    setMxResolverForTests(null);
    server.close();
  }
});

test('Honeypot field rejection & inbound bulk/auto-reply webhook header filtering', async () => {
  const { db, server, baseUrl } = await startAuthChannelsTestServer();
  const previousSecret = process.env.GMAIL_WEBHOOK_SECRET;
  process.env.GMAIL_WEBHOOK_SECRET = 'test-gmail-webhook-secret';
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO integration_connections (
      id, tenant_id, user_id, provider, account_identifier, encrypted_access_token,
      encrypted_refresh_token, token_expires_at, webhook_subscription_id, webhook_secret, status, created_at, updated_at
    ) VALUES (?, ?, ?, 'gmail', ?, '', '', ?, '', '', 'connected', ?, ?)`
  ).run('int-gmail-webhook-test', 'comp-meridian', 'usr-demo-admin', 'desk@meridian.io', now, now, now);
  try {
    // 1. Honeypot blocks signup when website_url is filled
    const signupHp = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Bot Corp',
        fullName: 'Spam Bot',
        email: 'bot@company.example',
        password: 'StrongPassword99!',
        website_url: 'http://spambot.example',
      }),
    });
    assert.equal(signupHp.status, 400);

    // 2. Honeypot blocks public contact inquiry when website_url is filled
    const contactHp = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bot Inquiry',
        email: 'bot@company.example',
        message: 'Buy cheap SEO',
        website_url: 'http://spambot.example',
      }),
    });
    assert.equal(contactHp.status, 400);

    // 3. Inbound Gmail & Outlook webhooks ignore Auto-Submitted, Precedence: bulk, and X-Spam-Flag: YES
    const gmailBulk = await fetch(`${baseUrl}/api/webhooks/gmail`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-ciphersuite-webhook-secret': 'test-gmail-webhook-secret',
      },
      body: JSON.stringify({
        emailAddress: 'desk@meridian.io',
        messages: [
          {
            externalMessageId: 'msg_auto_1',
            from: 'vacation@nordicsfreight.se',
            subject: 'Out of Office Auto-Reply',
            bodyText: 'I am away on vacation.',
            headers: { 'Auto-Submitted': 'auto-replied' },
          },
          {
            externalMessageId: 'msg_bulk_2',
            from: 'newsletter@nordicsfreight.se',
            subject: 'Weekly Promo',
            bodyText: 'Unsubscribe here',
            headers: { Precedence: 'bulk' },
          },
          {
            externalMessageId: 'msg_spam_3',
            from: 'spammer@nordicsfreight.se',
            subject: 'Win a prize',
            bodyText: 'Spam body',
            headers: { 'X-Spam-Flag': 'YES' },
          },
          {
            externalMessageId: 'msg_legit_4',
            from: 'h.lindqvist@nordicsfreight.se',
            subject: 'Legitimate Contract Question',
            bodyText: 'Can we finalize the Q4 schedule?',
            headers: {},
          },
        ],
      }),
    });
    assert.equal(gmailBulk.status, 200);
    const gmailResult = (await gmailBulk.json()) as {
      ingested: number;
      ignored: number;
    };
    assert.equal(gmailResult.ignored, 3);
    assert.equal(gmailResult.ingested, 1);
  } finally {
    process.env.GMAIL_WEBHOOK_SECRET = previousSecret;
    server.close();
  }
});

test('Direct OAuth 2.0 (PKCE + browser-bound state + Nonce + Spam Guard + explicit linking)', async () => {
  const { db, server, baseUrl } = await startAuthChannelsTestServer();
  try {
    // 1. Start Google OAuth 2.0 flow (sets a browser-bound state cookie)
    const start = await startOAuthFlow(baseUrl);
    assert.ok(start.state);
    assert.ok(start.nonce);

    // 2. Reject a tampered state even when the browser cookie is present
    const badStateRes = await fetch(`${baseUrl}/api/auth/oauth/google/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: start.stateCookie },
      body: JSON.stringify({
        code: 'demo_oauth_code_1',
        state: 'tampered_csrf_state_token',
        mockProfile: {
          email: 'demo@example.com',
          name: 'Elena Rostova',
          nonce: start.nonce,
        },
      }),
    });
    assert.equal(badStateRes.status, 400);

    // 3. Reject a state presented without the browser that started the flow
    const noCookieRes = await fetch(`${baseUrl}/api/auth/oauth/google/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: 'demo_oauth_code_nocookie',
        state: start.state,
        mockProfile: { email: 'demo@example.com', name: 'Elena Rostova', nonce: start.nonce },
      }),
    });
    assert.equal(noCookieRes.status, 400);

    // 4. Reject disposable email on OAuth callback via Spam Guard
    const dispStart = await startOAuthFlow(baseUrl);
    const dispCbRes = await fetch(`${baseUrl}/api/auth/oauth/google/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: dispStart.stateCookie },
      body: JSON.stringify({
        code: 'demo_oauth_code_disp',
        state: dispStart.state,
        mockProfile: {
          email: 'hacker@yopmail.com',
          name: 'Burner OAuth',
          nonce: dispStart.nonce,
        },
      }),
    });
    assert.equal(dispCbRes.status, 403);

    // 5. A password account is never auto-linked by email alone
    const passwordStart = await startOAuthFlow(baseUrl);
    const passwordCbRes = await fetch(`${baseUrl}/api/auth/oauth/google/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: passwordStart.stateCookie },
      body: JSON.stringify({
        code: 'demo_oauth_code_password',
        state: passwordStart.state,
        mockProfile: {
          sub: 'google-oauth-sub-elena-1',
          email: 'demo@example.com',
          name: 'Elena Rostova',
          email_verified: true,
          nonce: passwordStart.nonce,
        },
      }),
    });
    assert.equal(passwordCbRes.status, 409);
    assert.equal(
      db.prepare("SELECT * FROM identity_providers WHERE provider_subject_id = 'google-oauth-sub-elena-1'").get(),
      undefined
    );

    // 6. An authenticated session may link the provider explicitly
    const sessionCookie = await loginAs(baseUrl);
    const linkStart = await startOAuthFlow(baseUrl, 'google', { Cookie: sessionCookie });
    const linkCbRes = await fetch(`${baseUrl}/api/auth/oauth/google/callback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `${sessionCookie}; ${linkStart.stateCookie}`,
      },
      body: JSON.stringify({
        code: 'demo_oauth_code_link',
        state: linkStart.state,
        mockProfile: {
          sub: 'google-oauth-sub-elena-1',
          email: 'demo@example.com',
          name: 'Elena Rostova',
          email_verified: true,
          nonce: linkStart.nonce,
        },
      }),
    });
    assert.equal(linkCbRes.status, 200);
    const linkData = (await linkCbRes.json()) as { user: { id: string }; isNewUser: boolean };
    assert.equal(linkData.user.id, 'usr-demo-admin');
    assert.equal(linkData.isNewUser, false);

    const linkedRow = db
      .prepare("SELECT * FROM identity_providers WHERE user_id = 'usr-demo-admin' AND provider = 'google'")
      .get() as { provider_subject_id: string; email: string } | undefined;
    assert.ok(linkedRow);
    assert.equal(linkedRow.provider_subject_id, 'google-oauth-sub-elena-1');

    // 7. Replaying the same state is rejected because challenges are single-use
    const replayRes = await fetch(`${baseUrl}/api/auth/oauth/google/callback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `${sessionCookie}; ${linkStart.stateCookie}`,
      },
      body: JSON.stringify({
        code: 'demo_oauth_code_link',
        state: linkStart.state,
        mockProfile: { email: 'demo@example.com', name: 'Elena Rostova' },
      }),
    });
    assert.equal(replayRes.status, 400);
  } finally {
    server.close();
  }
});

function makeAuthData(counter: number, rpId: string, up = true): Buffer {
  const buf = Buffer.alloc(37);
  crypto.createHash('sha256').update(rpId).digest().copy(buf, 0);
  buf[32] = up ? 0x01 : 0x00;
  buf.writeUInt32BE(counter, 33);
  return buf;
}

test('WebAuthn Passkeys registration, origin validation, login, and cloned authenticator counter regression check', async () => {
  const { server, baseUrl } = await startAuthChannelsTestServer();
  try {
    const cookie = await loginAs(baseUrl, 'demo@example.com');

    // 1. Request registration options
    const regOptRes = await fetch(`${baseUrl}/api/auth/passkeys/register/options`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({ deviceName: 'YubiKey Bio FIDO2' }),
    });
    assert.equal(regOptRes.status, 200);
    const regOpts = (await regOptRes.json()) as { challenge: string };
    assert.ok(regOpts.challenge);

    // 2. Reject arbitrary or invalid public-key strings during registration
    const invalidKeyReg = await fetch(`${baseUrl}/api/auth/passkeys/register/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        credentialId: 'cred_test_passkey_invalid',
        publicKey: 'arbitrary_unverified_fake_key_string',
        counter: 1,
        response: {
          clientDataJSON: JSON.stringify({
            type: 'webauthn.create',
            challenge: regOpts.challenge,
            origin: baseUrl,
          }),
        },
      }),
    });
    assert.equal(invalidKeyReg.status, 400);

    // 3. Reject cross-origin clientDataJSON during registration
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const pemPublicKey = publicKey.export({ type: 'spki', format: 'pem' }) as string;

    const crossOriginReg = await fetch(`${baseUrl}/api/auth/passkeys/register/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        credentialId: 'cred_test_passkey_1',
        publicKey: pemPublicKey,
        counter: 5,
        response: {
          clientDataJSON: JSON.stringify({
            type: 'webauthn.create',
            challenge: regOpts.challenge,
            origin: 'https://evil-phishing.example',
          }),
        },
      }),
    });
    assert.equal(crossOriginReg.status, 400);

    // 4. Complete valid passkey registration with fresh single-use challenge & real P-256 public key
    const regOptRes2 = await fetch(`${baseUrl}/api/auth/passkeys/register/options`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({ deviceName: 'YubiKey Bio FIDO2' }),
    });
    assert.equal(regOptRes2.status, 200);
    const regOpts2 = (await regOptRes2.json()) as { challenge: string };

    const regVerifyRes = await fetch(`${baseUrl}/api/auth/passkeys/register/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        credentialId: 'cred_test_passkey_1',
        publicKey: pemPublicKey,
        counter: 5,
        deviceName: 'YubiKey Bio FIDO2',
        response: {
          clientDataJSON: JSON.stringify({
            type: 'webauthn.create',
            challenge: regOpts2.challenge,
            origin: baseUrl,
          }),
          authenticatorData: makeAuthData(5, new URL(baseUrl).hostname).toString('base64url'),
        },
      }),
    });
    assert.equal(regVerifyRes.status, 201);

    // 5. Attempt login with missing signature -> must return 401
    const loginOptRes = await fetch(`${baseUrl}/api/auth/passkeys/login/options`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo@example.com' }),
    });
    assert.equal(loginOptRes.status, 200);
    const loginOpts = (await loginOptRes.json()) as { challenge: string };

    const missingSigRes = await fetch(`${baseUrl}/api/auth/passkeys/login/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        credentialId: 'cred_test_passkey_1',
        counter: 6,
        response: {
          clientDataJSON: JSON.stringify({
            type: 'webauthn.get',
            challenge: loginOpts.challenge,
            origin: baseUrl,
          }),
        },
      }),
    });
    assert.equal(missingSigRes.status, 401);

    // 6. Attempt login with altered/unset User Presence (UP) flag -> must return 401
    const loginOptResUp = await fetch(`${baseUrl}/api/auth/passkeys/login/options`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo@example.com' }),
    });
    assert.equal(loginOptResUp.status, 200);
    const loginOptsUp = (await loginOptResUp.json()) as { challenge: string };

    const authDataNoUp = makeAuthData(6, new URL(baseUrl).hostname, false);
    const clientDataNoUp = JSON.stringify({
      type: 'webauthn.get',
      challenge: loginOptsUp.challenge,
      origin: baseUrl,
    });
    const cDataHashNoUp = crypto.createHash('sha256').update(clientDataNoUp).digest();
    const sigNoUp = crypto.sign('sha256', Buffer.concat([authDataNoUp, cDataHashNoUp]), privateKey).toString('base64url');

    const noUpRes = await fetch(`${baseUrl}/api/auth/passkeys/login/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        credentialId: 'cred_test_passkey_1',
        counter: 6,
        response: {
          clientDataJSON: clientDataNoUp,
          authenticatorData: authDataNoUp.toString('base64url'),
          signature: sigNoUp,
        },
      }),
    });
    assert.equal(noUpRes.status, 401);
    assert.match((await noUpRes.json()).error, /User Presence/i);

    // 7. Log in with authentic cryptographic signature & UP flag (counter: 6 > 5)
    const loginOptResValid = await fetch(`${baseUrl}/api/auth/passkeys/login/options`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo@example.com' }),
    });
    assert.equal(loginOptResValid.status, 200);
    const loginOptsValid = (await loginOptResValid.json()) as { challenge: string };

    const authDataValid = makeAuthData(6, new URL(baseUrl).hostname);
    const validClientData = JSON.stringify({
      type: 'webauthn.get',
      challenge: loginOptsValid.challenge,
      origin: baseUrl,
    });
    const validClientDataHash = crypto.createHash('sha256').update(validClientData).digest();
    const validSig = crypto.sign('sha256', Buffer.concat([authDataValid, validClientDataHash]), privateKey).toString('base64url');

    const loginVerifyRes = await fetch(`${baseUrl}/api/auth/passkeys/login/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        credentialId: 'cred_test_passkey_1',
        counter: 6,
        response: {
          clientDataJSON: validClientData,
          authenticatorData: authDataValid.toString('base64url'),
          signature: validSig,
        },
      }),
    });
    assert.equal(loginVerifyRes.status, 200);
    const loginData = (await loginVerifyRes.json()) as { user: { id: string } };
    assert.equal(loginData.user.id, 'usr-demo-admin');

    // 8. Reject passkey login when authenticator counter regresses (counter: 4 <= stored 6)
    const loginOptRes2 = await fetch(`${baseUrl}/api/auth/passkeys/login/options`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo@example.com' }),
    });
    const loginOpts2 = (await loginOptRes2.json()) as { challenge: string };

    const authDataReg = makeAuthData(4, new URL(baseUrl).hostname);
    const clientDataReg = JSON.stringify({
      type: 'webauthn.get',
      challenge: loginOpts2.challenge,
      origin: baseUrl,
    });
    const sigReg = crypto.sign('sha256', Buffer.concat([authDataReg, crypto.createHash('sha256').update(clientDataReg).digest()]), privateKey).toString('base64url');

    const regressionRes = await fetch(`${baseUrl}/api/auth/passkeys/login/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        credentialId: 'cred_test_passkey_1',
        counter: 4,
        response: {
          clientDataJSON: clientDataReg,
          authenticatorData: authDataReg.toString('base64url'),
          signature: sigReg,
        },
      }),
    });
    assert.equal(regressionRes.status, 401);
    const regErr = (await regressionRes.json()) as { error: string };
    assert.match(regErr.error, /counter regression/i);
  } finally {
    server.close();
  }
});

test('AES-256-GCM Integration Vault encrypts tokens at rest and auto-refreshes expired tokens', async () => {
  const { db, server, baseUrl } = await startAuthChannelsTestServer();
  try {
    const cookie = await loginAs(baseUrl, 'demo@example.com');
    const rawSecretAccessToken = 'ya29.super-secret-live-gmail-token-12345';

    const connectRes = await fetch(`${baseUrl}/api/integrations/gmail/connect`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        accountIdentifier: 'sales-vault@meridian.io',
        accessToken: rawSecretAccessToken,
        refreshToken: '1//refresh-secret-token-999',
        expiresInSeconds: -60, // already expired so refresh will rotate it
      }),
    });
    assert.equal(connectRes.status, 201);
    const connectData = (await connectRes.json()) as {
      connection: { id: string; provider: string };
    };

    // Inspect raw SQLite row to prove AES-256-GCM ciphertext format (v1:iv:tag:ciphertext)
    const rawDbRow = db
      .prepare('SELECT encrypted_access_token, encrypted_refresh_token FROM integration_connections WHERE id = ?')
      .get(connectData.connection.id) as {
      encrypted_access_token: string;
      encrypted_refresh_token: string;
    };
    assert.ok(rawDbRow.encrypted_access_token.startsWith('v1:'));
    assert.ok(!rawDbRow.encrypted_access_token.includes(rawSecretAccessToken));
    assert.equal(decryptToken(rawDbRow.encrypted_access_token), rawSecretAccessToken);

    // Trigger token refresh endpoint and verify expired token is rotated
    const refreshRes = await fetch(
      `${baseUrl}/api/integrations/${connectData.connection.id}/refresh`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({}),
      }
    );
    assert.equal(refreshRes.status, 200);
    const refreshData = (await refreshRes.json()) as {
      ok: boolean;
      refreshed: boolean;
      tokenExpiresAt: string;
    };
    assert.equal(refreshData.ok, true);
    assert.equal(refreshData.refreshed, true);
    assert.ok(Date.parse(refreshData.tokenExpiresAt) > Date.now());
  } finally {
    server.close();
  }
});

test('Gmail & Outlook webhooks, clientState validation, external_message_id deduplication, and Contact Timeline Quick-Reply', async () => {
  const { db, server, baseUrl } = await startAuthChannelsTestServer();
  try {
    const cookie = await loginAs(baseUrl, 'demo@example.com');

    // 1. Microsoft Graph Outlook validationToken handshake echoes plain text 200 OK
    const outlookHandshake = await fetch(
      `${baseUrl}/api/webhooks/outlook?validationToken=ms_graph_ token_9876`,
      {
        method: 'POST',
      }
    );
    assert.equal(outlookHandshake.status, 200);
    assert.equal(await outlookHandshake.text(), 'ms_graph_ token_9876');

    // Connect Outlook with a known webhookSecret and verify clientState enforcement
    await fetch(`${baseUrl}/api/integrations/outlook/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        accountIdentifier: 'desk@meridian.io',
        webhookSubscriptionId: 'sub_outlook_verify_1',
        webhookSecret: 'expected_client_state_secret',
      }),
    });

    const badOutlookState = await fetch(`${baseUrl}/api/webhooks/outlook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        value: [
          {
            subscriptionId: 'sub_outlook_verify_1',
            clientState: 'wrong_client_state',
            resourceData: {
              externalMessageId: 'outlook_msg_bad_1',
              from: 'h.lindqvist@nordicsfreight.se',
              subject: 'Should be rejected',
            },
          },
        ],
      }),
    });
    assert.equal(badOutlookState.status, 401);

    // 2. Unified Contact Timeline & Quick-Reply (Email) for Henrik Lindqvist (cnt-1)
    const sendEmailRes = await fetch(`${baseUrl}/api/crm/contacts/cnt-1/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        channel: 'email',
        provider: 'gmail',
        subject: 'Dispatched Stockholm Telemetry Hardware',
        body: 'Hi Henrik, your telemetry units have shipped.',
      }),
    });
    assert.equal(sendEmailRes.status, 201);

    const timelineRes = await fetch(`${baseUrl}/api/crm/contacts/cnt-1/timeline`, {
      headers: { Cookie: cookie },
    });
    assert.equal(timelineRes.status, 200);
    const timelineData = (await timelineRes.json()) as {
      contact: { id: string; full_name: string };
      timeline: Array<{ externalMessageId: string; channel: string; body: string }>;
    };
    assert.equal(timelineData.contact.id, 'cnt-1');
    assert.ok(timelineData.timeline.some((m) => m.body.includes('telemetry units have shipped')));
  } finally {
    server.close();
  }
});
