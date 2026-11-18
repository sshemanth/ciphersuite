import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { registerTestApp, testFetch as fetch } from './testSupport';
import { createApp } from './app';
import { openDatabase } from './db';
import { seedDemoData } from './seed';
import { createInvoice, createPaymentIntent } from './invoicing/invoicingEngine';

async function startSecTestServer() {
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

async function loginUser(baseUrl: string, email: string, password = 'demo-pass-2468') {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200);
  const setCookie = res.headers.get('set-cookie') ?? '';
  const match = setCookie.match(/bizsuite_sid=([^;]+)/);
  assert.ok(match);
  return `bizsuite_sid=${decodeURIComponent(match[1])}`;
}

test('Security Remediation 32: Invoicing RBAC gates CRM-only users (Issue 4)', async () => {
  const { db, server, baseUrl } = await startSecTestServer();
  try {
    // usr-demo-sales only has 'crm', 'analytics', 'assistant' in allowedModules (no finance)
    const cookie = await loginUser(baseUrl, 'sales@example.com');

    // 1. Sales user attempts to access /api/invoicing/invoices -> 403
    const invList = await fetch(`${baseUrl}/api/invoicing/invoices`, {
      headers: { Cookie: cookie },
    });
    assert.equal(invList.status, 403);

    // 2. Sales user attempts to sign an invoice -> 403
    const invSign = await fetch(`${baseUrl}/api/invoicing/invoices/inv-test/sign`, {
      method: 'POST',
      headers: { Cookie: cookie },
    });
    assert.equal(invSign.status, 403);
  } finally {
    server.close();
  }
});

test('Security Remediation 32: Payment Replay Protection and Atomic Settlement (Issue 1 & 2)', async () => {
  const { db, server, baseUrl } = await startSecTestServer();
  try {
    const adminCookie = await loginUser(baseUrl, 'demo@example.com');
    const inv = createInvoice(db, {
      companyId: 'comp-meridian',
      clientName: 'Replay Security Corp',
      dueDate: '2026-12-31',
      lineItems: [{ description: 'Security Hardening', quantity: 1, unitPrice: 2500 }],
    });

    // 1. Reject empty payment payload
    const emptyPay = await fetch(`${baseUrl}/api/portal/invoices/${encodeURIComponent(inv.publicToken)}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(emptyPay.status, 400);

    // 2. Successful settlement of a server-created intent
    const intent = createPaymentIntent(db, inv.id, 'comp-meridian', 'hyperswitch');
    const firstPay = await fetch(`${baseUrl}/api/invoicing/invoices/${inv.id}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        paymentIntentId: intent.paymentIntentId,
        paymentProvider: 'hyperswitch',
      }),
    });
    assert.equal(firstPay.status, 200);
    const pay1Json = (await firstPay.json()) as any;
    assert.equal(pay1Json.success, true);
    assert.equal(pay1Json.replay, false);

    // 3. Repeated replay of exact same transaction -> returns existing record with replay: true
    const replayPay = await fetch(`${baseUrl}/api/invoicing/invoices/${inv.id}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        paymentIntentId: intent.paymentIntentId,
        paymentProvider: 'hyperswitch',
      }),
    });
    assert.equal(replayPay.status, 200);
    const replayJson = (await replayPay.json()) as any;
    assert.equal(replayJson.success, true);
    assert.equal(replayJson.replay, true);

    // 4. Verify exactly ONE successful transaction row exists in database
    const txRows = db
      .prepare('SELECT COUNT(*) as count FROM fin_payment_transactions WHERE invoice_id = ? AND payment_intent_id = ?')
      .get(inv.id, intent.paymentIntentId) as { count: number };
    assert.equal(txRows.count, 1);
  } finally {
    server.close();
  }
});

test('Security Remediation 32: Single-Use Password Reset & Session Invalidation (Issue 27)', async () => {
  const { db, server, baseUrl } = await startSecTestServer();
  try {
    // 1. Establish an active session for demo user
    const originalCookie = await loginUser(baseUrl, 'demo@example.com');
    const meBefore = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: originalCookie },
    });
    assert.equal(meBefore.status, 200);

    // 2. Request password reset
    const forgotRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo@example.com' }),
    });
    assert.equal(forgotRes.status, 200);
    const forgotData = (await forgotRes.json()) as { ok: boolean; resetToken: string };
    assert.ok(forgotData.resetToken, 'Reset token returned in non-prod test mode');

    // 3. Execute password reset with strong password
    const resetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: forgotData.resetToken,
        newPassword: 'BrandNewSecurePassword2026!',
      }),
    });
    assert.equal(resetRes.status, 200);

    // 4. Replay attempt with same token -> must fail 400 (single-use)
    const replayReset = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: forgotData.resetToken,
        newPassword: 'AnotherPassword123!',
      }),
    });
    assert.equal(replayReset.status, 400);

    // 5. Verify old active session was completely invalidated
    const meAfter = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: originalCookie },
    });
    const meAfterData = (await meAfter.json()) as { authenticated: boolean };
    assert.equal(meAfterData.authenticated, false);

    // 6. Old password no longer works
    const oldLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo@example.com', password: 'demo-pass-2468' }),
    });
    assert.equal(oldLogin.status, 401);

    // 7. New password logs in successfully
    const newLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo@example.com', password: 'BrandNewSecurePassword2026!' }),
    });
    assert.equal(newLogin.status, 200);
  } finally {
    server.close();
  }
});

test('Security Remediation 32: DEKAE Authentication & CSV Formula Injection Neutralization (Issue 9 & 29)', async () => {
  const { db, server, baseUrl } = await startSecTestServer();
  try {
    // 1. Anonymous request to /api/dekae/command -> 401
    const unauthCmd = await fetch(`${baseUrl}/api/dekae/command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ directive: 'SELECT ALL' }),
    });
    assert.equal(unauthCmd.status, 401);

    // 2. Anonymous request to /api/dekae/export -> 401
    const unauthExp = await fetch(`${baseUrl}/api/dekae/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records: [] }),
    });
    assert.equal(unauthExp.status, 401);

    // 3. Authenticated CSV export sanitizes spreadsheet formula injection (=, +, -, @, \t, \r)
    const cookie = await loginUser(baseUrl, 'demo@example.com');
    const formulaPayload = [
      {
        id: '1',
        title: '=1+2',
        risk_calc: '+2+5*cmd',
        macro: '-100',
        at_prefix: '@SUM(A1:A10)',
        clean_name: 'Safe Name',
      },
    ];

    const exportRes = await fetch(`${baseUrl}/api/dekae/export`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({ records: formulaPayload, format: 'csv' }),
    });
    assert.equal(exportRes.status, 200);
    const csvContent = await exportRes.text();

    // Verify each formula cell was prefixed with single-quote '
    assert.match(csvContent, /"'=1\+2"/);
    assert.match(csvContent, /"'\+2\+5\*cmd"/);
    assert.match(csvContent, /"'-100"/);
    assert.match(csvContent, /"'@SUM\(A1:A10\)"/);
    assert.match(csvContent, /"Safe Name"/);
  } finally {
    server.close();
  }
});

test('Security Remediation 32: Bounded Entity Pagination (Issue 28)', async () => {
  const { db, server, baseUrl } = await startSecTestServer();
  try {
    const cookie = await loginUser(baseUrl, 'demo@example.com');

    // Fetch with limit=2 and offset=0
    const pageRes = await fetch(`${baseUrl}/api/modules/crm/contacts?limit=2&offset=0`, {
      headers: { Cookie: cookie },
    });
    assert.equal(pageRes.status, 200);
    const pageData = (await pageRes.json()) as { rows: any[]; total: number; limit: number; offset: number };
    assert.equal(pageData.rows.length, 2);
    assert.equal(pageData.limit, 2);
    assert.equal(pageData.offset, 0);
    assert.ok(pageData.total >= 3);
  } finally {
    server.close();
  }
});
