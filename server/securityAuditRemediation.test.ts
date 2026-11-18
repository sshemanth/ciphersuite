import crypto from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerTestApp, testFetch as fetch } from './testSupport';
import { createApp } from './app';
import { openDatabase, hashPassword, verifyPassword } from './db';
import { seedDemoData } from './seed';
import { seedVerticalWorkspace } from './verticalService';
import { decideAgentesApproval } from './agentesMcpService';
import { executeScopedTool } from '../ai/orchestrator';
import {
  createInvoice,
  createPaymentIntent,
  revokePortalToken,
} from './invoicing/invoicingEngine';
import { hashSessionToken } from './security';
import { verifyOAuthIdToken } from './authAndChannels';
import { generateAccountingExport } from './domainServices';
import { signInvoiceDocument } from './invoicing/cryptoSigner';

async function startServer() {
  const db = openDatabase(':memory:');
  seedDemoData(db);
  const app = createApp(db, { authRateLimit: 1000 });
  const { baseUrl, unregister } = registerTestApp(app);
  return { db, baseUrl, server: { close() { unregister(); db.close(); } } };
}

async function loginAs(baseUrl: string, email: string, password = 'demo-pass-2468') {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `login failed for ${email}`);
  const setCookie = res.headers.get('set-cookie') ?? '';
  const match = setCookie.match(/bizsuite_sid=([^;]+)/);
  assert.ok(match);
  return { cookie: `bizsuite_sid=${match[1]}`, rawToken: decodeURIComponent(match[1]) };
}

function authFor(db: ReturnType<typeof openDatabase>, userId: string) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(user.company_id) as any;
  return {
    tokenHash: 'test-token',
    user: {
      id: user.id,
      companyId: user.company_id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      allowedModules: JSON.parse(user.allowed_modules || '[]'),
      createdAt: user.created_at,
    },
    company: {
      id: company.id,
      name: company.name,
      slug: company.slug,
      industry: company.industry,
      industryVertical: company.industry_vertical,
      currency: company.currency,
      terminologyMap: {},
      customFieldsSchema: {},
      createdAt: company.created_at,
    },
  } as any;
}

test('Remediation: Gmail webhook requires producer auth and ignores body tenant selectors', async () => {
  process.env.GMAIL_WEBHOOK_SECRET = 'test-gmail-secret';
  const { db, baseUrl, server } = await startServer();
  try {
    const meridian = await loginAs(baseUrl, 'demo@example.com');
    const nordic = await loginAs(baseUrl, 'admin@nordiccryo.example');

    const connect = await fetch(`${baseUrl}/api/integrations/gmail/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: meridian.cookie },
      body: JSON.stringify({ accountIdentifier: 'desk@meridian.io' }),
    });
    assert.equal(connect.status, 201);

    // Another workspace cannot claim the same mailbox.
    const hijack = await fetch(`${baseUrl}/api/integrations/gmail/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: nordic.cookie },
      body: JSON.stringify({ accountIdentifier: 'desk@meridian.io' }),
    });
    assert.equal(hijack.status, 409);

    const unsigned = await fetch(`${baseUrl}/api/webhooks/gmail`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emailAddress: 'desk@meridian.io', messages: [] }),
    });
    assert.equal(unsigned.status, 401);

    const forged = await fetch(`${baseUrl}/api/webhooks/gmail?token=test-gmail-secret`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        emailAddress: 'desk@meridian.io',
        companyId: 'comp-nordic',
        messages: [{ externalMessageId: 'wh-probe-1', from: 'a@x.example', subject: 'probe' }],
      }),
    });
    assert.equal(forged.status, 200);
    const row = db
      .prepare("SELECT company_id FROM communications WHERE external_message_id = 'wh-probe-1'")
      .get() as { company_id: string };
    assert.equal(row.company_id, 'comp-meridian');

    const unknownMailbox = await fetch(`${baseUrl}/api/webhooks/gmail?token=test-gmail-secret`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        emailAddress: 'nobody@unknown.example',
        messages: [{ externalMessageId: 'wh-probe-2', from: 'a@x.example', subject: 'probe' }],
      }),
    });
    assert.equal(unknownMailbox.status, 401);
  } finally {
    delete process.env.GMAIL_WEBHOOK_SECRET;
    server.close();
  }
});

test('Remediation: import binds rows to the session tenant and the entity to its module', async () => {
  const { db, baseUrl, server } = await startServer();
  try {
    db.prepare(
      'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      'usr-audit-staff',
      'comp-meridian',
      'audit-staff@example.com',
      hashPassword('staff-pass-123'),
      'Audit Staff',
      'staff',
      JSON.stringify(['crm']),
      new Date().toISOString()
    );
    const staff = await loginAs(baseUrl, 'audit-staff@example.com', 'staff-pass-123');
    const admin = await loginAs(baseUrl, 'demo@example.com');

    const wrongModule = await fetch(`${baseUrl}/api/filee/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: staff.cookie },
      body: JSON.stringify({ moduleKey: 'hr', entityKey: 'employees', rows: [{ full_name: 'Probe' }] }),
    });
    assert.equal(wrongModule.status, 403);

    const unboundEntity = await fetch(`${baseUrl}/api/filee/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: staff.cookie },
      body: JSON.stringify({ moduleKey: 'crm', entityKey: 'employees', rows: [{ full_name: 'Probe' }] }),
    });
    assert.equal(unboundEntity.status, 400);

    const noModule = await fetch(`${baseUrl}/api/filee/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: staff.cookie },
      body: JSON.stringify({ entityKey: 'contacts', rows: [{ full_name: 'Probe' }] }),
    });
    assert.equal(noModule.status, 400);

    const crossTenant = await fetch(`${baseUrl}/api/filee/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        moduleKey: 'crm',
        entityKey: 'contacts',
        rows: [
          {
            full_name: 'Planted Contact',
            account_name: 'Planted Co',
            email: 'planted@example.test',
            owner_name: 'Attacker',
            company_id: 'comp-nordic',
          },
        ],
      }),
    });
    assert.equal(crossTenant.status, 201);
    const stored = db
      .prepare("SELECT company_id FROM crm_contacts WHERE full_name = 'Planted Contact'")
      .get() as { company_id: string };
    assert.equal(stored.company_id, 'comp-meridian');
  } finally {
    server.close();
  }
});

test('Remediation: portal tokens honour revocation/void and settlement needs a server-created intent', async () => {
  const { db, baseUrl, server } = await startServer();
  try {
    const revokable = createInvoice(db, {
      companyId: 'comp-meridian',
      clientName: 'Revoked Corp',
      dueDate: '2026-12-31',
      lineItems: [{ description: 'Work', quantity: 1, unitPrice: 100 }],
    });
    revokePortalToken(db, revokable.id, 'comp-meridian');
    const revoked = await fetch(`${baseUrl}/api/portal/invoices/${encodeURIComponent(revokable.publicToken)}`);
    assert.equal(revoked.status, 403);

    const voided = createInvoice(db, {
      companyId: 'comp-meridian',
      clientName: 'Void Corp',
      dueDate: '2026-12-31',
      lineItems: [{ description: 'Work', quantity: 1, unitPrice: 100 }],
    });
    db.prepare("UPDATE fin_invoices SET status = 'void' WHERE id = ?").run(voided.id);
    const voidView = await fetch(`${baseUrl}/api/portal/invoices/${encodeURIComponent(voided.publicToken)}`);
    assert.equal(voidView.status, 403);

    const payable = createInvoice(db, {
      companyId: 'comp-meridian',
      clientName: 'Payable Corp',
      dueDate: '2026-12-31',
      lineItems: [{ description: 'Work', quantity: 1, unitPrice: 100 }],
    });
    const fabricated = await fetch(
      `${baseUrl}/api/portal/invoices/${encodeURIComponent(payable.publicToken)}/pay`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentIntentId: 'made-up-intent' }),
      }
    );
    assert.equal(fabricated.status, 400);

    const intent = createPaymentIntent(db, payable.id, 'comp-meridian', 'stripe');
    const unsettled = await fetch(
      `${baseUrl}/api/portal/invoices/${encodeURIComponent(payable.publicToken)}/pay`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentIntentId: intent.paymentIntentId }),
      }
    );
    assert.equal(unsettled.status, 503);

    const admin = await loginAs(baseUrl, 'demo@example.com');
    const manual = await fetch(`${baseUrl}/api/invoicing/invoices/${payable.id}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ paymentIntentId: intent.paymentIntentId }),
    });
    assert.equal(manual.status, 200);
  } finally {
    server.close();
  }
});

test('Remediation: invoice settlement requires finance entitlement', async () => {
  const { db, baseUrl, server } = await startServer();
  try {
    db.prepare(
      'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      'usr-audit-sales',
      'comp-meridian',
      'audit-sales@example.com',
      hashPassword('sales-pass-123'),
      'Audit Sales',
      'staff',
      JSON.stringify(['crm']),
      new Date().toISOString()
    );
    const sales = await loginAs(baseUrl, 'audit-sales@example.com', 'sales-pass-123');
    const invoice = createInvoice(db, {
      companyId: 'comp-meridian',
      clientName: 'Gate Corp',
      dueDate: '2026-12-31',
      lineItems: [{ description: 'Work', quantity: 1, unitPrice: 100 }],
    });
    const intent = createPaymentIntent(db, invoice.id, 'comp-meridian', 'stripe');
    const denied = await fetch(`${baseUrl}/api/invoicing/invoices/${invoice.id}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sales.cookie },
      body: JSON.stringify({ paymentIntentId: intent.paymentIntentId }),
    });
    assert.equal(denied.status, 403);
  } finally {
    server.close();
  }
});

test('Remediation: queued MCP approval re-checks agent status and allowlist', async () => {
  const { db, server } = await startServer();
  try {
    const now = new Date().toISOString();
    const insertAgent = (status: string, tools: string) => {
      db.prepare(
        `INSERT INTO agentes_agents (id, company_id, name, agent_role, owner_user_id, owner_name,
          monthly_budget_usd, spent_usd, allowed_mcp_tools, require_hitl_approval, status, created_at)
         VALUES (?, 'comp-meridian', 'Probe Agent', 'ops', 'usr-demo-admin', 'Demo', 100, 0, ?, 1, ?, ?)`
      ).run('agt-audit', tools, status, now);
      db.prepare(
        `INSERT INTO agentes_approvals (id, company_id, agent_id, agent_name, tool_name,
          tool_arguments_json, impact_summary, status, requested_by_user_id, created_at)
         VALUES (?, 'comp-meridian', 'agt-audit', 'Probe Agent', 'const_create_purchase_order',
          '{}', 'probe', 'PENDING_APPROVAL', 'usr-demo-admin', ?)`
      ).run('apr-audit', now);
    };

    insertAgent('paused', '["const_create_purchase_order"]');
    assert.throws(
      () => decideAgentesApproval(db, authFor(db, 'usr-demo-admin'), 'apr-audit', 'APPROVED'),
      (err: any) => err.statusCode === 409
    );

    db.prepare("UPDATE agentes_agents SET status = 'active', allowed_mcp_tools = '[]' WHERE id = 'agt-audit'").run();
    assert.throws(
      () => decideAgentesApproval(db, authFor(db, 'usr-demo-admin'), 'apr-audit', 'APPROVED'),
      (err: any) => err.statusCode === 403
    );
  } finally {
    server.close();
  }
});

test('Remediation: passkey changes require a fresh session', async () => {
  const { db, baseUrl, server } = await startServer();
  try {
    const { cookie, rawToken } = await loginAs(baseUrl, 'demo@example.com');
    db.prepare('UPDATE sessions SET created_at = ? WHERE token_hash = ?').run(
      new Date(Date.now() - 60 * 60_000).toISOString(),
      hashSessionToken(rawToken)
    );
    const options = await fetch(`${baseUrl}/api/auth/passkeys/register/options`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({}),
    });
    assert.equal(options.status, 403);
  } finally {
    server.close();
  }
});

test('Remediation: production vertical personas do not accept the published demo password', () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  const db = openDatabase(':memory:');
  try {
    seedDemoData(db);
    seedVerticalWorkspace(db, 'comp-meridian', 'Meridian Dynamics Corp', 'real_estate');
    const persona = db
      .prepare("SELECT password_hash FROM users WHERE email = 'broker-dian@ciphersuite.software'")
      .get() as { password_hash: string } | undefined;
    assert.ok(persona);
    assert.equal(verifyPassword('demo-pass-2468', persona.password_hash), false);
  } finally {
    db.close();
    process.env.NODE_ENV = previous;
  }
});

async function startOAuth(
  baseUrl: string,
  provider = 'google',
  cookie?: string
): Promise<{ state: string; nonce: string; stateCookie: string }> {
  const res = await fetch(`${baseUrl}/api/auth/oauth/${provider}/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify({}),
  });
  assert.equal(res.status, 200);
  const data = (await res.json()) as { state: string; nonce: string };
  const match = (res.headers.get('set-cookie') ?? '').match(/bizsuite_oauth_state=([^;]+)/);
  assert.ok(match);
  return { ...data, stateCookie: `bizsuite_oauth_state=${match[1]}` };
}

test('Remediation: legacy provider-linked accounts can still sign in with OAuth', async () => {
  const { db, baseUrl, server } = await startServer();
  try {
    const now = new Date().toISOString();
    db.prepare(
      'INSERT INTO users (id, company_id, email, canonical_email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      'usr-legacy-oauth',
      'comp-meridian',
      'legacy@example.com',
      '',
      hashPassword('unknown-random-secret'),
      'Legacy OAuth User',
      'staff',
      JSON.stringify(['analytics']),
      now
    );
    db.prepare(
      'INSERT INTO identity_providers (id, user_id, company_id, provider, provider_subject_id, email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run('idp-legacy', 'usr-legacy-oauth', 'comp-meridian', 'google', 'legacy-google-sub', 'legacy@example.com', now, now);

    const start = await startOAuth(baseUrl);
    const cb = await fetch(`${baseUrl}/api/auth/oauth/google/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: start.stateCookie },
      body: JSON.stringify({
        code: 'demo_oauth_code_legacy',
        state: start.state,
        mockProfile: {
          sub: 'legacy-google-sub',
          email: 'legacy@example.com',
          name: 'Legacy OAuth User',
          email_verified: true,
          nonce: start.nonce,
        },
      }),
    });
    assert.equal(cb.status, 200);
    const body = (await cb.json()) as { user: { id: string } };
    assert.equal(body.user.id, 'usr-legacy-oauth');
  } finally {
    server.close();
  }
});

test('Remediation: an OAuth flow started for one account cannot complete as another', async () => {
  const { baseUrl, server } = await startServer();
  try {
    const owner = await loginAs(baseUrl, 'demo@example.com');
    const other = await loginAs(baseUrl, 'sales@example.com');
    const start = await startOAuth(baseUrl, 'google', owner.cookie);
    const cb = await fetch(`${baseUrl}/api/auth/oauth/google/callback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `${other.cookie}; ${start.stateCookie}`,
      },
      body: JSON.stringify({
        code: 'demo_oauth_code_wrong_session',
        state: start.state,
        mockProfile: {
          sub: 'wrong-session-sub',
          email: 'sales@example.com',
          name: 'Other User',
          email_verified: true,
          nonce: start.nonce,
        },
      }),
    });
    assert.equal(cb.status, 409);
  } finally {
    server.close();
  }
});

test('Remediation: invoice detail is finance-gated', async () => {
  const { db, baseUrl, server } = await startServer();
  try {
    db.prepare(
      'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      'usr-audit-nofin',
      'comp-meridian',
      'audit-nofin@example.com',
      hashPassword('nofin-pass-123'),
      'Audit No Finance',
      'staff',
      JSON.stringify(['crm']),
      new Date().toISOString()
    );
    const noFin = await loginAs(baseUrl, 'audit-nofin@example.com', 'nofin-pass-123');
    const invoice = createInvoice(db, {
      companyId: 'comp-meridian',
      clientName: 'Detail Gate Corp',
      dueDate: '2026-12-31',
      lineItems: [{ description: 'Work', quantity: 1, unitPrice: 10 }],
    });
    const detail = await fetch(`${baseUrl}/api/invoicing/invoices/${invoice.id}`, {
      headers: { Cookie: noFin.cookie },
    });
    assert.equal(detail.status, 403);
  } finally {
    server.close();
  }
});

test('Remediation: authenticated Gmail simulation writes to the caller tenant', async () => {
  const { db, baseUrl, server } = await startServer();
  try {
    const admin = await loginAs(baseUrl, 'demo@example.com');
    const sim = await fetch(`${baseUrl}/api/integrations/gmail/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        messages: [{ externalMessageId: 'sim-probe-1', from: 'a@x.example', subject: 'simulated' }],
      }),
    });
    assert.equal(sim.status, 200);
    const row = db
      .prepare("SELECT company_id FROM communications WHERE external_message_id = 'sim-probe-1'")
      .get() as { company_id: string };
    assert.equal(row.company_id, 'comp-meridian');
  } finally {
    server.close();
  }
});

test('Remediation: finance invoices cannot be created or changed by staff through generic CRUD', async () => {
  const { db, baseUrl, server } = await startServer();
  try {
    db.prepare(
      'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      'usr-fin-staff',
      'comp-meridian',
      'fin-staff@example.com',
      hashPassword('fin-pass-123'),
      'Finance Staff',
      'staff',
      JSON.stringify(['finance']),
      new Date().toISOString()
    );
    const staff = await loginAs(baseUrl, 'fin-staff@example.com', 'fin-pass-123');
    const body = {
      invoice_number: 'INV-GATE-1',
      client_name: 'Gate Corp',
      net_amount: 100,
      tax_rate_pct: 8,
      due_date: '2026-12-01',
      status: 'paid',
    };
    const create = await fetch(`${baseUrl}/api/modules/finance/invoices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: staff.cookie },
      body: JSON.stringify(body),
    });
    assert.equal(create.status, 403);

    const invoice = createInvoice(db, {
      companyId: 'comp-meridian',
      clientName: 'Gate Corp',
      dueDate: '2026-12-01',
      lineItems: [{ description: 'Work', quantity: 1, unitPrice: 100 }],
    });
    const update = await fetch(`${baseUrl}/api/modules/finance/invoices/${invoice.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: staff.cookie },
      body: JSON.stringify(body),
    });
    assert.equal(update.status, 403);
  } finally {
    server.close();
  }
});

test('Remediation: external roles cannot read platform records or configuration', async () => {
  const { db, baseUrl, server } = await startServer();
  try {
    db.prepare(
      'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      'usr-buyer-platform',
      'comp-meridian',
      'buyer-platform@example.com',
      hashPassword('buyer-pass-123'),
      'Buyer',
      'buyer',
      JSON.stringify(['analytics']),
      new Date().toISOString()
    );
    const buyer = await loginAs(baseUrl, 'buyer-platform@example.com', 'buyer-pass-123');
    for (const path of ['/api/platform/records?department=analytics', '/api/platform/config']) {
      const res = await fetch(`${baseUrl}${path}`, { headers: { Cookie: buyer.cookie } });
      assert.equal(res.status, 403, path);
    }
  } finally {
    server.close();
  }
});

test('Remediation: portal token issuance requires role, module, record and bounded expiry', async () => {
  const { db, baseUrl, server } = await startServer();
  try {
    const admin = await loginAs(baseUrl, 'demo@example.com');
    const otherInvoice = createInvoice(db, {
      companyId: 'comp-nordic',
      clientName: 'Other Corp',
      dueDate: '2026-12-31',
      lineItems: [{ description: 'Work', quantity: 1, unitPrice: 10 }],
    });
    const ownInvoice = createInvoice(db, {
      companyId: 'comp-meridian',
      clientName: 'Own Corp',
      dueDate: '2026-12-31',
      lineItems: [{ description: 'Work', quantity: 1, unitPrice: 10 }],
    });

    const foreign = await fetch(`${baseUrl}/api/portal/generate-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ resourceType: 'invoice', resourceId: otherInvoice.id, clientEmail: 'a@b.example' }),
    });
    assert.equal(foreign.status, 404);

    const badExpiry = await fetch(`${baseUrl}/api/portal/generate-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ resourceType: 'invoice', resourceId: ownInvoice.id, clientEmail: 'a@b.example', expiresInHours: 0 }),
    });
    assert.equal(badExpiry.status, 400);

    const ok = await fetch(`${baseUrl}/api/portal/generate-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ resourceType: 'invoice', resourceId: ownInvoice.id, clientEmail: 'a@b.example' }),
    });
    assert.equal(ok.status, 201);
  } finally {
    server.close();
  }
});

test('Remediation: construction external roles only list their own parsed documents', async () => {
  const { db, baseUrl, server } = await startServer();
  try {
    const now = new Date().toISOString();
    db.prepare(
      'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      'usr-eng-docs',
      'comp-meridian',
      'eng-docs@example.com',
      hashPassword('eng-pass-123'),
      'Site Engineer',
      'site_engineer',
      JSON.stringify(['analytics']),
      now
    );
    const insertDoc = db.prepare(
      `INSERT INTO parsed_documents (id, company_id, uploaded_by_user_id, uploaded_by_name, doc_category, file_name, mime_type, markdown_content, extracted_tables_json, metadata_json, created_at)
       VALUES (?, 'comp-meridian', ?, ?, 'construction_boq', ?, 'application/pdf', 'x', '[]', '{}', ?)`
    );
    insertDoc.run('doc-own', 'usr-eng-docs', 'Site Engineer', 'own.pdf', now);
    insertDoc.run('doc-other', 'usr-demo-admin', 'Admin', 'other.pdf', now);

    const eng = await loginAs(baseUrl, 'eng-docs@example.com', 'eng-pass-123');
    const res = await fetch(`${baseUrl}/api/documents`, { headers: { Cookie: eng.cookie } });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { documents: Array<{ id: string }> };
    assert.deepEqual(body.documents.map((d) => d.id), ['doc-own']);
  } finally {
    server.close();
  }
});

test('Remediation: accounting export neutralises spreadsheet formulas', () => {
  const db = openDatabase(':memory:');
  try {
    seedDemoData(db);
    createInvoice(db, {
      companyId: 'comp-meridian',
      clientName: "=HYPERLINK('http://evil.example')",
      dueDate: '2026-12-31',
      lineItems: [{ description: 'Work', quantity: 1, unitPrice: 10 }],
    });
    const csv = generateAccountingExport(db, 'comp-meridian', 'xero').content;
    assert.match(csv, /'=HYPERLINK/);
  } finally {
    db.close();
  }
});

test('Remediation: production invoice signing requires operator keys', () => {
  const previousEnv = process.env.NODE_ENV;
  const previousKey = process.env.INVOICE_SIGNING_KEY;
  const previousCert = process.env.INVOICE_SIGNING_CERT;
  process.env.NODE_ENV = 'production';
  delete process.env.INVOICE_SIGNING_KEY;
  delete process.env.INVOICE_SIGNING_CERT;
  try {
    assert.throws(
      () =>
        signInvoiceDocument({
          invoiceNumber: 'INV-KEY-1',
          companyId: 'comp-meridian',
          clientName: 'Key Corp',
          netAmount: 100,
          taxAmount: 8,
          totalAmount: 108,
          currency: 'USD',
          dueDate: '2026-12-31',
          lineItems: [{ description: 'Work', quantity: 1, unitPrice: 100, taxRatePct: 8, lineTotal: 108 }],
        }),
      /required in production/
    );
  } finally {
    process.env.NODE_ENV = previousEnv;
    if (previousKey !== undefined) process.env.INVOICE_SIGNING_KEY = previousKey;
    if (previousCert !== undefined) process.env.INVOICE_SIGNING_CERT = previousCert;
  }
});

test('Remediation: hiring requires HR and, when a task rule exists, Projects', async () => {
  const { db, server } = await startServer();
  try {
    const now = new Date().toISOString();
    db.prepare(
      'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      'usr-rec-only',
      'comp-meridian',
      'rec-only@example.com',
      hashPassword('rec-pass-123'),
      'Recruiter',
      'manager',
      JSON.stringify(['assistant', 'recruitment']),
      now
    );
    db.prepare(
      `INSERT INTO rec_candidates (id, company_id, full_name, email, opening_title, department_name, stage, applied_date)
       VALUES ('cand-gate', 'comp-meridian', 'Ada Gate', 'ada.gate@example.com', 'Engineer', 'Engineering', 'Screening', ?)`
    ).run(now);

    const user = authFor(db, 'usr-rec-only').user;
    const denied = executeScopedTool(db, user, 'comp-meridian', 'recruitment_hire_candidate', {
      candidate_id: 'cand-gate',
      confirmed: true,
    });
    assert.equal(denied.success, false);
    assert.match(denied.error ?? '', /HR access/);

    db.prepare("UPDATE users SET allowed_modules = ? WHERE id = 'usr-rec-only'").run(
      JSON.stringify(['assistant', 'recruitment', 'hr'])
    );
    db.prepare(
      "INSERT INTO auto_rules (id, company_id, name, trigger_event, action_type, target_label, enabled) VALUES ('rule-hire', 'comp-meridian', 'Onboard', 'candidate_hired', 'create_task', 'Ops', 1)"
    ).run();
    const projectDenied = executeScopedTool(
      db,
      authFor(db, 'usr-rec-only').user,
      'comp-meridian',
      'recruitment_hire_candidate',
      { candidate_id: 'cand-gate', confirmed: true }
    );
    assert.equal(projectDenied.success, false);
    assert.match(projectDenied.error ?? '', /Projects access/);
  } finally {
    server.close();
  }
});

test('Remediation: portal settlement accepts only a provider-confirmed payment', async () => {
  const { db, baseUrl, server } = await startServer();
  const previousKey = process.env.HYPERSWITCH_API_KEY;
  const originalFetch = globalThis.fetch;
  try {
    const invoice = createInvoice(db, {
      companyId: 'comp-meridian',
      clientName: 'Provider Corp',
      dueDate: '2026-12-31',
      lineItems: [{ description: 'Work', quantity: 1, unitPrice: 100 }],
    });
    const intent = createPaymentIntent(db, invoice.id, 'comp-meridian', 'hyperswitch');
    process.env.HYPERSWITCH_API_KEY = 'test-key';
    const amountRow = db
      .prepare('SELECT total_amount, currency FROM fin_invoices WHERE id = ?')
      .get(invoice.id) as { total_amount: number; currency: string };
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          payment_id: intent.paymentIntentId,
          status: 'succeeded',
          amount: Math.round(Number(amountRow.total_amount) * 100),
          currency: amountRow.currency,
          metadata: { invoice_id: invoice.id },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    const res = await fetch(`${baseUrl}/api/portal/invoices/${encodeURIComponent(invoice.publicToken)}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentIntentId: intent.paymentIntentId }),
    });
    assert.equal(res.status, 200);
    const row = db.prepare('SELECT status FROM fin_invoices WHERE id = ?').get(invoice.id) as { status: string };
    assert.equal(row.status, 'paid');
  } finally {
    globalThis.fetch = originalFetch;
    if (previousKey === undefined) delete process.env.HYPERSWITCH_API_KEY;
    else process.env.HYPERSWITCH_API_KEY = previousKey;
    server.close();
  }
});

test('Remediation: OAuth ID tokens are signature, audience, issuer and nonce verified', async () => {
  const originalFetch = globalThis.fetch;
  try {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const jwk = { ...(publicKey.export({ format: 'jwk' }) as Record<string, unknown>), kid: 'test-kid' };
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ keys: [jwk] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'test-kid' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({
        sub: 'subject-1',
        email: 'subject@example.com',
        email_verified: true,
        aud: 'client-1',
        iss: 'https://accounts.google.com',
        exp: Math.floor(Date.now() / 1000) + 300,
        nonce: 'nonce-1',
      })
    ).toString('base64url');
    const signature = crypto.sign('RSA-SHA256', Buffer.from(`${header}.${payload}`), privateKey).toString('base64url');
    const token = `${header}.${payload}.${signature}`;

    const claims = await verifyOAuthIdToken('google', token, { clientId: 'client-1', nonce: 'nonce-1' });
    assert.equal(claims.sub, 'subject-1');

    await assert.rejects(
      () => verifyOAuthIdToken('google', token, { clientId: 'client-1', nonce: 'wrong-nonce' }),
      /nonce/i
    );
    await assert.rejects(
      () => verifyOAuthIdToken('google', token, { clientId: 'other-client', nonce: 'nonce-1' }),
      /audience/i
    );
    const tampered = `${header}.${payload}.${Buffer.from('bad-signature').toString('base64url')}`;
    await assert.rejects(
      () => verifyOAuthIdToken('google', tampered, { clientId: 'client-1', nonce: 'nonce-1' }),
      /signature/i
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Remediation: email verification gates signup and login when required', async () => {
  const previousRequired = process.env.REQUIRE_EMAIL_VERIFICATION;
  const previousKey = process.env.RESEND_API_KEY;
  const previousFrom = process.env.EMAIL_FROM;
  const originalFetch = globalThis.fetch;
  process.env.REQUIRE_EMAIL_VERIFICATION = '1';
  process.env.RESEND_API_KEY = 'test-resend-key';
  process.env.EMAIL_FROM = 'CipherSuite <no-reply@example.test>';
  globalThis.fetch = (async () =>
    new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })) as typeof fetch;
  const { baseUrl, server } = await startServer();
  try {
    const signup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Verified Builders',
        fullName: 'Verified Admin',
        email: 'verify-admin@example.test',
        password: 'verify-pass-123',
        industryVertical: 'construction',
      }),
    });
    assert.equal(signup.status, 201);
    const signupBody = (await signup.json()) as { verificationRequired: boolean; devVerificationToken?: string };
    assert.equal(signupBody.verificationRequired, true);
    assert.ok(signupBody.devVerificationToken);
    assert.equal(signup.headers.get('set-cookie'), null);

    const blocked = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'verify-admin@example.test', password: 'verify-pass-123' }),
    });
    assert.equal(blocked.status, 403);
    const blockedBody = (await blocked.json()) as { code: string };
    assert.equal(blockedBody.code, 'email_unverified');

    const verified = await fetch(`${baseUrl}/api/auth/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: signupBody.devVerificationToken }),
    });
    assert.equal(verified.status, 200);
    assert.ok(verified.headers.get('set-cookie'));

    const login = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'verify-admin@example.test', password: 'verify-pass-123' }),
    });
    assert.equal(login.status, 200);
  } finally {
    globalThis.fetch = originalFetch;
    if (previousRequired === undefined) delete process.env.REQUIRE_EMAIL_VERIFICATION;
    else process.env.REQUIRE_EMAIL_VERIFICATION = previousRequired;
    if (previousKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousKey;
    if (previousFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = previousFrom;
    server.close();
  }
});

test('Remediation: production vertical provisioning skips demo rows and personas', () => {
  const db = openDatabase(':memory:');
  try {
    seedDemoData(db);
    seedVerticalWorkspace(db, 'comp-meridian', 'Meridian Dynamics Corp', 'real_estate', false);
    const templates = db
      .prepare("SELECT COUNT(*) AS c FROM doc_templates WHERE company_id = 'comp-meridian'")
      .get() as { c: number };
    const rules = db
      .prepare("SELECT COUNT(*) AS c FROM auto_rules WHERE company_id = 'comp-meridian'")
      .get() as { c: number };
    const personas = db
      .prepare("SELECT COUNT(*) AS c FROM users WHERE company_id = 'comp-meridian' AND role IN ('broker','buyer')")
      .get() as { c: number };
    const units = db
      .prepare("SELECT COUNT(*) AS c FROM re_units WHERE company_id = 'comp-meridian'")
      .get() as { c: number };
    assert.ok(templates.c > 0);
    assert.ok(rules.c > 0);
    assert.equal(personas.c, 0);
    assert.equal(units.c, 0);
  } finally {
    db.close();
  }
});

test('Remediation: optional invite code gates self-service signup', async () => {
  const previousInvite = process.env.SIGNUP_INVITE_CODE;
  const previousRequired = process.env.REQUIRE_EMAIL_VERIFICATION;
  process.env.SIGNUP_INVITE_CODE = 'invite-test-secret';
  process.env.REQUIRE_EMAIL_VERIFICATION = '0';
  const { baseUrl, server } = await startServer();
  const payload = {
    companyName: 'Invite Gate Builders',
    fullName: 'Invite Admin',
    email: 'invite-gate@example.test',
    password: 'invite-pass-123',
    industryVertical: 'general',
  };
  try {
    const missing = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    assert.equal(missing.status, 403);

    const wrong = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, inviteCode: 'wrong-code' }),
    });
    assert.equal(wrong.status, 403);

    const accepted = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, inviteCode: 'invite-test-secret' }),
    });
    assert.equal(accepted.status, 201);
  } finally {
    if (previousInvite === undefined) delete process.env.SIGNUP_INVITE_CODE;
    else process.env.SIGNUP_INVITE_CODE = previousInvite;
    if (previousRequired === undefined) delete process.env.REQUIRE_EMAIL_VERIFICATION;
    else process.env.REQUIRE_EMAIL_VERIFICATION = previousRequired;
    server.close();
  }
});
