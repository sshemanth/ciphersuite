import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './app';
import { openDatabase } from './db';
import { seedDemoData } from './seed';
import { executeStockMovement } from './domainServices';
import { buildContentSecurityPolicy } from './security';
import { registerTestApp, testFetch as fetch } from './testSupport';

function fixture(options = {}) {
  const db = openDatabase(':memory:');
  seedDemoData(db);
  const { baseUrl, unregister } = registerTestApp(createApp(db, { paymentsEnabled: true, ...options }));
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${baseUrl}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  return { db, baseUrl, post, close() { unregister(); db.close(); } };
}

test('production CSP allows locally generated QR images without remote image sources', () => {
  const policy = buildContentSecurityPolicy(true);
  assert.ok(policy.includes("img-src 'self' data:"));
  assert.ok(!policy.includes('https:'));
});

test('malformed public input and assistant input are rejected without terminating the process', async () => {
  const f = fixture();
  try {
    assert.equal((await f.post('/api/payments/hyperswitch/create-intent', {name:123,email:123})).status, 400);
    assert.equal((await f.post('/api/contact', {name:'Test',email:'test@example.invalid',message:[]})).status, 400);
    assert.equal((await f.post('/api/auth/login', {email:123,password:[]})).status, 400);
    assert.equal((await f.post('/api/assistant/ask', {question:123})).status, 400);
    assert.equal((await fetch(`${f.baseUrl}/healthz`)).status, 200);
  } finally { f.close(); }
});

test('public inquiry stays outside demo notifications, forged payments and webhooks do not settle', async () => {
  const f = fixture();
  try {
    const inquiry = await (await f.post('/api/contact', {name:'Private Prospect',email:'test@example.invalid',message:'Confidential'})).json();
    const notices = f.db.prepare("SELECT * FROM notifications WHERE title LIKE '%Private Prospect%'").all();
    assert.equal(notices.length, 0);
    assert.equal((await f.post('/api/payments/hyperswitch/confirm', {inquiryId:inquiry.inquiryId,paymentId:'fabricated'})).status, 404);
    assert.equal((await f.post('/api/payments/hyperswitch/webhook', {payment_id:'fabricated',status:'succeeded'})).status, 503);
    assert.equal(f.db.prepare('SELECT payment_status FROM contact_inquiries WHERE id = ?').get(inquiry.inquiryId)?.payment_status, 'free_inquiry');
    assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM payment_transactions').get()?.n, 0);
  } finally { f.close(); }
});

test('payment success requires provider amount/currency/metadata match and settles once', async () => {
  const f = fixture();
  const previousKey = process.env.HYPERSWITCH_API_KEY;
  const originalFetch = globalThis.fetch;
  process.env.HYPERSWITCH_API_KEY = 'test-only-key';
  try {
    const id = 'inq_verified';
    f.db.prepare(`INSERT INTO contact_inquiries (id,name,email,inquiry_type,amount_cents,currency,payment_status,payment_id,created_at)
      VALUES (?, 'Test', 'test@example.invalid', 'Deposit', 4900, 'USD', 'pending', 'pay_verified', ?)`)
      .run(id, new Date().toISOString());
    let amount = 1;
    globalThis.fetch = (async () => new Response(JSON.stringify({payment_id:'pay_verified',status:'succeeded',amount,currency:'USD',metadata:{inquiry_id:id}}))) as typeof globalThis.fetch;
    assert.equal((await f.post('/api/payments/hyperswitch/confirm', {inquiryId:id,paymentId:'pay_verified'})).status, 409);
    amount = 4900;
    const first = await f.post('/api/payments/hyperswitch/confirm', {inquiryId:id,paymentId:'pay_verified'});
    const replay = await f.post('/api/payments/hyperswitch/confirm', {inquiryId:id,paymentId:'pay_verified'});
    assert.equal(first.status, 200);
    assert.equal(replay.status, 200);
    assert.equal((await first.json()).transactionId, (await replay.json()).transactionId);
    assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM payment_transactions').get()?.n, 1);
  } finally {
    globalThis.fetch = originalFetch;
    if (previousKey === undefined) delete process.env.HYPERSWITCH_API_KEY; else process.env.HYPERSWITCH_API_KEY = previousKey;
    f.close();
  }
});

test('contact quotas and field limits prevent additional persistent writes', async () => {
  const f = fixture();
  try {
    assert.equal((await f.post('/api/contact', {name:'Test',email:'test@example.invalid',message:'x'.repeat(5001)})).status, 400);
    for (let n=0;n<19;n++) assert.equal((await f.post('/api/contact', {name:'Test',email:'test@example.invalid'})).status, 201);
    assert.equal((await f.post('/api/contact', {name:'Test',email:'test@example.invalid'})).status, 429);
    assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM contact_inquiries').get()?.n, 19);
  } finally { f.close(); }
});

test('revoked module prevents both new and historic notification disclosure', async () => {
  const f = fixture();
  try {
    f.db.prepare('UPDATE users SET allowed_modules = ? WHERE id = ?').run('["projects"]','usr-demo-ops');
    executeStockMovement(f.db, 'comp-meridian', {product_id:'prod-1', delta_qty:-1, reason:'proof'});
    const login = await f.post('/api/auth/login', {email:'ops@example.com',password:'demo-pass-2468'});
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie')!.split(';')[0];
    const response = await fetch(`${f.baseUrl}/api/notifications`, {headers:{Cookie:cookie}});
    const data = await response.json();
    assert.ok(data.notifications.every((n: any) => n.moduleKey === 'projects'));
  } finally { f.close(); }
});

test('account limit spans IP identities and forwarded host cannot bypass origin checks', async () => {
  const f = fixture({authRateLimit:1});
  try {
    assert.equal((await f.post('/api/auth/login', {email:'sales@example.com',password:'wrong'})).status, 401);
    assert.equal((await f.post('/api/auth/login', {email:'sales@example.com',password:'wrong'}, {'X-Forwarded-For':'another'})).status, 429);
    assert.equal((await f.post('/api/contact', {name:'Test',email:'test@example.invalid'}, {Origin:'https://evil.example','X-Forwarded-Host':'evil.example'})).status, 403);
  } finally { f.close(); }
});

test('SSO header forgery fails and password mode can be disabled', async () => {
  const previous = process.env.DISABLE_PASSWORD_LOGIN;
  const f = fixture();
  try {
    assert.equal((await fetch(`${f.baseUrl}/api/auth/sso`, {headers:{'X-CipherSuite-Subject':'admin','X-CipherSuite-Gateway':'fabricated'}})).status, 401);
    process.env.DISABLE_PASSWORD_LOGIN='1';
    assert.equal((await f.post('/api/auth/login', {email:'demo@example.com',password:'demo-pass-2468'})).status,403);
    assert.equal((await f.post('/api/auth/signup', {})).status,403);
  } finally {
    if (previous === undefined) delete process.env.DISABLE_PASSWORD_LOGIN; else process.env.DISABLE_PASSWORD_LOGIN=previous;
    f.close();
  }
});

test('SSO requires an explicit issuer/subject mapping and production rejects old demo sessions', async () => {
  const prior = {issuer:process.env.OIDC_ISSUER, secret:process.env.SSO_GATEWAY_SECRET, mode:process.env.NODE_ENV};
  const f = fixture();
  try {
    process.env.OIDC_ISSUER='https://identity.example.invalid/realms/test';
    process.env.SSO_GATEWAY_SECRET='test-only-gateway-secret-32-bytes-long';
    f.db.prepare('INSERT INTO external_identities (issuer,subject,user_id) VALUES (?,?,?)')
      .run(process.env.OIDC_ISSUER,'mapped-subject','usr-demo-admin');
    const headers = {'X-CipherSuite-Subject':'mapped-subject','X-CipherSuite-Gateway':process.env.SSO_GATEWAY_SECRET};
    const sso = await fetch(`${f.baseUrl}/api/auth/sso`, {headers});
    assert.equal(sso.status,302);
    const cookie = sso.headers.get('set-cookie')!.split(';')[0];
    assert.equal((await (await fetch(`${f.baseUrl}/api/auth/me`,{headers:{Cookie:cookie}})).json()).authenticated,true);
    assert.equal((await fetch(`${f.baseUrl}/api/auth/sso`, {headers:{...headers,'X-CipherSuite-Subject':'unmapped'}})).status,403);
    process.env.NODE_ENV='production';
    assert.equal((await (await fetch(`${f.baseUrl}/api/auth/me`,{headers:{Cookie:cookie}})).json()).authenticated,false);
    assert.equal((await fetch(`${f.baseUrl}/api/auth/sso`,{headers})).status,403);
    assert.equal((await f.post('/api/auth/login',{email:'demo@example.com',password:'demo-pass-2468'})).status,401);
  } finally {
    for (const [name,value] of Object.entries({OIDC_ISSUER:prior.issuer,SSO_GATEWAY_SECRET:prior.secret,NODE_ENV:prior.mode})) {
      if (value===undefined) delete process.env[name]; else process.env[name]=value;
    }
    f.close();
  }
});

test('payments default off even with credentials; enquiry remains available and no provider call occurs', async () => {
  const original = {enabled:process.env.PAYMENTS_ENABLED,key:process.env.HYPERSWITCH_API_KEY,publishable:process.env.HYPERSWITCH_PUBLISHABLE_KEY};
  const originalFetch = globalThis.fetch;
  delete process.env.PAYMENTS_ENABLED;
  process.env.HYPERSWITCH_API_KEY='test-only-configured-provider';
  process.env.HYPERSWITCH_PUBLISHABLE_KEY='test-only-publishable';
  const db = openDatabase(':memory:');
  const {baseUrl,unregister} = registerTestApp(createApp(db));
  let providerCalls=0;
  globalThis.fetch = (async () => {providerCalls++; throw new Error('Provider must not be called');}) as typeof globalThis.fetch;
  try {
    const config = await (await fetch(`${baseUrl}/api/payments/hyperswitch/config`)).json();
    assert.equal(config.enabled,false);
    assert.equal(config.isConfigured,false);
    assert.equal(config.publishableKey,null);
    for (const route of ['create-intent','confirm','webhook']) {
      const response = await fetch(`${baseUrl}/api/payments/hyperswitch/${route}`,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name:'Test',email:'test@example.invalid',inquiryId:'inq-test',paymentId:'pay-test'})
      });
      assert.equal(response.status,503);
    }
    assert.equal(providerCalls,0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM contact_inquiries').get()?.n,0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM payment_transactions').get()?.n,0);
    const enquiry = await fetch(`${baseUrl}/api/contact`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Test',email:'test@example.invalid'})});
    assert.equal(enquiry.status,201);
  } finally {
    globalThis.fetch=originalFetch;
    for (const [name,value] of Object.entries({PAYMENTS_ENABLED:original.enabled,HYPERSWITCH_API_KEY:original.key,HYPERSWITCH_PUBLISHABLE_KEY:original.publishable})) {
      if(value===undefined)delete process.env[name];else process.env[name]=value;
    }
    unregister();db.close();
  }
});

test('public security disclosure metadata is readable as text without authentication', async () => {
  const f = fixture();
  try {
    const response = await fetch(`${f.baseUrl}/.well-known/security.txt`);
    assert.equal(response.status,200);
    assert.match(response.headers.get('content-type') || '', /^text\/plain/);
    const body = await response.text();
    assert.match(body,/Contact: mailto:contact@ciphersuite\.software/);
    assert.match(body,/Policy: https:\/\/dealx\.ciphersuite\.software\/security/);
    assert.ok(new Date(body.match(/Expires: (.+)/)![1]).getTime()>new Date('2026-11-15').getTime());
  } finally { f.close(); }
});

test('HSTS is host-only and only sent for HTTPS through the configured trusted proxy',async()=>{
  const previous=process.env.TRUST_PROXY;
  process.env.TRUST_PROXY='1';
  const f=fixture();
  try{
    const secure=await fetch(`${f.baseUrl}/healthz`,{headers:{'X-Forwarded-Proto':'https'}});
    assert.equal(secure.headers.get('strict-transport-security'),'max-age=300');
    assert.ok(secure.headers.get('content-security-policy')?.includes("form-action 'self'"));
    const plain=await fetch(`${f.baseUrl}/healthz`);
    assert.equal(plain.headers.get('strict-transport-security'),null);
  }finally{f.close();if(previous===undefined)delete process.env.TRUST_PROXY;else process.env.TRUST_PROXY=previous;}
});

test('strict CSP candidate is report-only until enabled and has explicit restrictive resource defaults',async()=>{
  const previous={mode:process.env.NODE_ENV,strict:process.env.CSP_STRICT};
  process.env.NODE_ENV='production';delete process.env.CSP_STRICT;
  const f=fixture();
  try{
    const response=await fetch(`${f.baseUrl}/healthz`);
    const candidate=response.headers.get('content-security-policy-report-only');
    assert.ok(candidate?.includes("default-src 'self'"));
    assert.ok(candidate?.includes("script-src 'self'"));
    assert.ok(candidate?.includes("style-src 'self'"));
    assert.ok(candidate?.includes("connect-src 'self'"));
    assert.ok(!candidate?.includes('*'));
    assert.ok(!candidate?.includes("script-src 'unsafe-inline'"));
    assert.ok(!candidate?.includes('unsafe-eval'));
    process.env.CSP_STRICT='1';
    const enforced=await fetch(`${f.baseUrl}/healthz`);
    assert.equal(enforced.headers.get('content-security-policy'),candidate);
    assert.equal(enforced.headers.get('content-security-policy-report-only'),null);
  }finally{
    f.close();for(const [name,value]of Object.entries({NODE_ENV:previous.mode,CSP_STRICT:previous.strict})){if(value===undefined)delete process.env[name];else process.env[name]=value;}
  }
});
