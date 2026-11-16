import test from 'node:test';
import assert from 'node:assert/strict';
import { registerTestApp, testFetch as fetch } from './testSupport';
import { createApp, CreateAppOptions } from './app';
import { openDatabase } from './db';
import { seedDemoData } from './seed';
import { computeInvoiceAmounts } from './domainServices';
import { escapeCsvCell, hashSessionToken, isLoopbackHost, isLoopbackOrigin, isSafeSameOrigin } from './security';

async function startTestServer(options?: CreateAppOptions) {
  const db = openDatabase(':memory:');
  seedDemoData(db);
  const app = createApp(db, options);
  const { baseUrl, unregister } = registerTestApp(app);
  const server = { close() { unregister(); db.close(); } };
  return { db, server, baseUrl };
}

async function loginAs(baseUrl: string, email: string, password: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200);
  const setCookie = res.headers.get('set-cookie') ?? '';
  const match = setCookie.match(/bizsuite_sid=([^;]+)/);
  assert.ok(match, 'Session cookie must be returned on login');
  return `bizsuite_sid=${decodeURIComponent(match[1])}`;
}

test('computeInvoiceAmounts computes tax, total, and overdue flag', () => {
  const past = computeInvoiceAmounts(10000, 10, '2020-01-01', 'sent');
  assert.equal(past.tax_amount, 1000);
  assert.equal(past.total_amount, 11000);
  assert.equal(past.status, 'overdue');

  const paid = computeInvoiceAmounts(5000, 8, '2020-01-01', 'paid');
  assert.equal(paid.total_amount, 5400);
  assert.equal(paid.status, 'paid');
});

test('security helpers neutralize CSV formula injection and validate Origin CSRF', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+cmd|calc'), "'+cmd|calc");
  assert.equal(escapeCsvCell('Meridian, "Corp"'), '"Meridian, ""Corp"""');

  assert.equal(isSafeSameOrigin('http://localhost:3000', 'localhost:3000'), true);
  assert.equal(isSafeSameOrigin('https://evil.example', 'localhost:3000'), false);
  assert.equal(isSafeSameOrigin(undefined, 'localhost:3000'), true);

  assert.equal(isLoopbackOrigin('http://localhost:3000'), true);
  assert.equal(isLoopbackOrigin('http://127.0.0.1:3100'), true);
  assert.equal(isLoopbackOrigin('https://evil.example'), false);
  assert.equal(isLoopbackOrigin(undefined), false);

  assert.equal(isLoopbackHost('localhost:3000'), true);
  assert.equal(isLoopbackHost('ciphersuite:3000'), true);
  assert.equal(isLoopbackHost('evil.example'), false);
});

test('healthz endpoint reports connected database and sets security headers', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/healthz`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    const body = (await res.json()) as { ok: boolean; db: string };
    assert.equal(body.ok, true);
    assert.equal(body.db, 'connected');
  } finally {
    server.close();
  }
});

test('sessions store SHA-256 token hashes and enforce expiration', async () => {
  const { db, server, baseUrl } = await startTestServer();
  try {
    const cookie = await loginAs(baseUrl, 'demo@example.com', 'demo-pass-2468');
    const rawToken = cookie.replace('bizsuite_sid=', '');
    const expectedHash = hashSessionToken(rawToken);

    const row = db
      .prepare('SELECT token_hash, expires_at FROM sessions WHERE token_hash = ?')
      .get(expectedHash) as { token_hash: string; expires_at: string } | undefined;
    assert.ok(row, 'Session should be stored by SHA-256 hash');
    assert.notEqual(row.token_hash, rawToken);

    // Expire the session in DB and verify access is rejected
    db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').run(
      '2020-01-01T00:00:00.000Z',
      expectedHash
    );
    const meRes = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } });
    const meBody = (await meRes.json()) as { authenticated: boolean };
    assert.equal(meBody.authenticated, false);
  } finally {
    server.close();
  }
});

test('strict tenant isolation prevents cross-company reads, edits, deletes, and audit leaks', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const meridianCookie = await loginAs(baseUrl, 'demo@example.com', 'demo-pass-2468');
    const nordicCookie = await loginAs(baseUrl, 'admin@nordiccryo.example', 'demo-pass-2468');

    const meridianDealsRes = await fetch(`${baseUrl}/api/modules/crm/deals`, {
      headers: { Cookie: meridianCookie },
    });
    const meridianDeals = (await meridianDealsRes.json()) as { rows: Array<{ id: string }> };
    assert.ok(!meridianDeals.rows.some((d) => d.id === 'deal-nordic-1'));

    const deleteAttempt = await fetch(`${baseUrl}/api/modules/crm/deals/deal-nordic-1`, {
      method: 'DELETE',
      headers: { Cookie: meridianCookie },
    });
    assert.equal(deleteAttempt.status, 404);

    // Meridian audit logs do not contain Nordic login events
    const auditRes = await fetch(`${baseUrl}/api/audit-logs`, {
      headers: { Cookie: meridianCookie },
    });
    assert.equal(auditRes.status, 200);
    const auditBody = (await auditRes.json()) as { logs: Array<{ summary: string }> };
    assert.ok(!auditBody.logs.some((l) => l.summary.includes('nordiccryo')));

    const nordicDealsRes = await fetch(`${baseUrl}/api/modules/crm/deals`, {
      headers: { Cookie: nordicCookie },
    });
    const nordicDeals = (await nordicDealsRes.json()) as { rows: Array<{ id: string }> };
    assert.equal(nordicDeals.rows.length, 1);
    assert.equal(nordicDeals.rows[0].id, 'deal-nordic-1');
  } finally {
    server.close();
  }
});

test('module permissions & RBAC block restricted sales staff from finance, team, audit, and deletes', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const salesCookie = await loginAs(baseUrl, 'sales@example.com', 'demo-pass-2468');

    const crmRes = await fetch(`${baseUrl}/api/modules/crm/deals`, {
      headers: { Cookie: salesCookie },
    });
    assert.equal(crmRes.status, 200);

    // Staff cannot delete CRM records (manager or admin required)
    const deleteRes = await fetch(`${baseUrl}/api/modules/crm/deals/deal-1`, {
      method: 'DELETE',
      headers: { Cookie: salesCookie },
    });
    assert.equal(deleteRes.status, 403);

    // Sales CANNOT access Finance or Finance CSV export
    const finRes = await fetch(`${baseUrl}/api/modules/finance/invoices`, {
      headers: { Cookie: salesCookie },
    });
    assert.equal(finRes.status, 403);

    const csvForbidden = await fetch(`${baseUrl}/api/modules/finance/invoices/export`, {
      headers: { Cookie: salesCookie },
    });
    assert.equal(csvForbidden.status, 403);

    // Sales CANNOT access Team admin or Audit logs
    const teamRes = await fetch(`${baseUrl}/api/team`, {
      headers: { Cookie: salesCookie },
    });
    assert.equal(teamRes.status, 403);

    const auditRes = await fetch(`${baseUrl}/api/audit-logs`, {
      headers: { Cookie: salesCookie },
    });
    assert.equal(auditRes.status, 403);
  } finally {
    server.close();
  }
});

test('CSRF Origin enforcement and auth rate limiting return 403 and 429', async () => {
  const { server, baseUrl } = await startTestServer({ authRateLimit: 3 });
  try {
    // Mismatched Origin rejected on POST
    const csrfRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://attacker.example',
      },
      body: JSON.stringify({ email: 'demo@example.com', password: 'wrong' }),
    });
    assert.equal(csrfRes.status, 403);

    // Exceeding authRateLimit (3) triggers 429, even when each try fakes a new X-Forwarded-For
    for (let i = 0; i < 3; i++) {
      await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `203.0.113.${i}` },
        body: JSON.stringify({ email: 'demo@example.com', password: 'wrong-password' }),
      });
    }
    const rateLimited = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.99' },
      body: JSON.stringify({ email: 'demo@example.com', password: 'wrong-password' }),
    });
    assert.equal(rateLimited.status, 429);
  } finally {
    server.close();
  }
});

test('hiring a recruitment candidate automatically creates an HR employee and audit entry', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const cookie = await loginAs(baseUrl, 'demo@example.com', 'demo-pass-2468');

    const hireRes = await fetch(`${baseUrl}/api/recruitment/candidates/cand-1/hire`, {
      method: 'POST',
      headers: { Cookie: cookie },
    });
    assert.equal(hireRes.status, 200);
    const hireBody = (await hireRes.json()) as {
      candidate: { stage: string };
      employeeCreated: boolean;
    };
    assert.equal(hireBody.candidate.stage, 'Hired');
    assert.equal(hireBody.employeeCreated, true);

    const empRes = await fetch(`${baseUrl}/api/modules/hr/employees`, {
      headers: { Cookie: cookie },
    });
    const empBody = (await empRes.json()) as { rows: Array<{ email: string }> };
    assert.ok(empBody.rows.some((e) => e.email === 'lukas.lindholm@example.org'));

    const auditRes = await fetch(`${baseUrl}/api/audit-logs`, { headers: { Cookie: cookie } });
    const auditBody = (await auditRes.json()) as { logs: Array<{ action: string }> };
    assert.ok(auditBody.logs.some((l) => l.action === 'candidate_hired'));
  } finally {
    server.close();
  }
});

test('inventory stock movement updates stock, fires low-stock alert, and blocks negative stock', async () => {
  const { db, server, baseUrl } = await startTestServer();
  try {
    const cookie = await loginAs(baseUrl, 'demo@example.com', 'demo-pass-2468');

    // Outbound exceeding available stock (28) is rejected
    const badMov = await fetch(`${baseUrl}/api/modules/inventory/movements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        product_id: 'prod-1',
        delta_qty: -999,
        reason: 'Invalid over-allocation',
      }),
    });
    assert.equal(badMov.status, 400);

    const movRes = await fetch(`${baseUrl}/api/modules/inventory/movements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        product_id: 'prod-1',
        delta_qty: -20,
        reason: 'Emergency Zurich rack buildout',
      }),
    });
    assert.equal(movRes.status, 201);
    const movBody = (await movRes.json()) as { lowStockTriggered: boolean };
    assert.equal(movBody.lowStockTriggered, true);

    const prodRes = await fetch(`${baseUrl}/api/modules/inventory/products`, {
      headers: { Cookie: cookie },
    });
    const prodBody = (await prodRes.json()) as { rows: Array<{ id: string; stock_qty: number }> };
    const prod1 = prodBody.rows.find((p) => p.id === 'prod-1');
    assert.equal(prod1?.stock_qty, 8);

    // The low-stock rule names Marcus Vance, so only he gets the new alert (not-1 is a seeded one)
    const lowStockFor = (userId: string) =>
      (db
        .prepare("SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND title LIKE 'Low Stock%' AND id != 'not-1'")
        .get(userId) as { c: number }).c;
    assert.equal(lowStockFor('usr-demo-ops'), 1);
    assert.equal(lowStockFor('usr-demo-admin'), 0);
  } finally {
    server.close();
  }
});

test('company signup provisions isolated company workspace, CSV export, and assistant context', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Helvetia Rail Ops',
        industry: 'Transportation',
        fullName: 'Lukas Weber',
        email: 'lukas@helvetiarail.example',
        password: 'secure-password-123',
      }),
    });
    assert.equal(signupRes.status, 201);
    const setCookie = signupRes.headers.get('set-cookie') ?? '';
    const match = setCookie.match(/bizsuite_sid=([^;]+)/);
    assert.ok(match);
    const cookie = `bizsuite_sid=${decodeURIComponent(match[1])}`;

    const dealsRes = await fetch(`${baseUrl}/api/modules/crm/deals`, {
      headers: { Cookie: cookie },
    });
    const deals = (await dealsRes.json()) as { rows: unknown[] };
    assert.equal(deals.rows.length, 0);

    const csvRes = await fetch(`${baseUrl}/api/modules/crm/deals/export`, {
      headers: { Cookie: cookie },
    });
    assert.equal(csvRes.status, 200);
    assert.ok((csvRes.headers.get('content-type') ?? '').includes('text/csv'));
    const communicationCsv = await fetch(`${baseUrl}/api/modules/crm/communications/export`, {
      headers: { Cookie: cookie },
    });
    assert.equal(communicationCsv.status, 200);
    assert.ok((await communicationCsv.text()).split('\r\n', 1)[0].includes('body'));

    const invalidGstProfile = await fetch(`${baseUrl}/api/finance/gst-profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        profile: {
          legalName: 'Helvetia Rail Ops',
          gstin: 'invalid',
          address: 'Mumbai',
          city: 'Mumbai',
          pinCode: '400001',
          stateCode: '27',
          logoDataUrl: '',
          bankName: '',
          accountNumber: '',
          ifsc: '',
          branch: '',
          terms: '',
          signatoryNote: '',
        },
      }),
    });
    assert.equal(invalidGstProfile.status, 400);

    const profile = {
      legalName: 'Helvetia Rail Ops Private Limited',
      gstin: '27ABCDE1234F1Z5',
      address: '1 Rail Way',
      city: 'Mumbai',
      pinCode: '400001',
      stateCode: '27',
      logoDataUrl: '',
      bankName: 'Example Bank',
      accountNumber: '1234567890',
      ifsc: 'HDFC0001234',
      branch: 'Mumbai',
      terms: 'Payment due within 30 days.',
      signatoryNote: '',
    };
    const saveProfile = await fetch(`${baseUrl}/api/finance/gst-profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ profile }),
    });
    assert.equal(saveProfile.status, 200);

    const invoiceCreate = await fetch(`${baseUrl}/api/modules/finance/invoices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        invoice_number: 'GST20261117',
        client_name: 'Buyer Private Limited',
        net_amount: 200000,
        tax_rate_pct: 18,
        due_date: '2026-12-17',
        status: 'sent',
      }),
    });
    assert.equal(invoiceCreate.status, 201);
    const createdInvoice = (await invoiceCreate.json()) as { row: { id: string } };
    const gstDetails = {
      documentType: 'INV',
      invoiceDate: '2026-11-17',
      placeOfSupplyCode: '27',
      reverseCharge: false,
      billTo: {
        legalName: 'Buyer Private Limited',
        address: '2 Buyer Road',
        city: 'Mumbai',
        pinCode: '400002',
        stateCode: '27',
        gstin: '',
      },
      shipTo: { legalName: '', address: '', city: '', pinCode: '', stateCode: '', gstin: '' },
      items: [{
        description: 'Consulting services',
        hsnSac: '998314',
        quantity: 1,
        uom: 'NOS',
        unitRate: 200000,
        discount: 0,
        gstRate: 18,
        isService: true,
      }],
      irp: { irn: '', ackNo: '', ackDt: '', signedQRCode: '' },
    };
    const invalidGstInvoice = await fetch(
      `${baseUrl}/api/finance/invoices/${createdInvoice.row.id}/gst-details`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          invoiceNumber: 'GST20261117',
          details: { ...gstDetails, items: [{ ...gstDetails.items[0], hsnSac: '123' }] },
        }),
      },
    );
    assert.equal(invalidGstInvoice.status, 400);

    const saveGstInvoice = await fetch(
      `${baseUrl}/api/finance/invoices/${createdInvoice.row.id}/gst-details`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ invoiceNumber: 'GST20261117', details: gstDetails }),
      },
    );
    assert.equal(saveGstInvoice.status, 200);
    const savedInvoice = (await saveGstInvoice.json()) as {
      totals: { cgst: number; sgst: number; igst: number; grandTotal: number };
    };
    assert.equal(savedInvoice.totals.cgst, 18000);
    assert.equal(savedInvoice.totals.sgst, 18000);
    assert.equal(savedInvoice.totals.igst, 0);
    assert.equal(savedInvoice.totals.grandTotal, 236000);

    const reloadedGstInvoice = await fetch(
      `${baseUrl}/api/finance/invoices/${createdInvoice.row.id}/gst-details`,
      { headers: { Cookie: cookie } },
    );
    assert.equal(reloadedGstInvoice.status, 200);
    const genericUpdate = await fetch(
      `${baseUrl}/api/modules/finance/invoices/${createdInvoice.row.id}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          invoice_number: 'GST20261117',
          client_name: 'Buyer Private Limited',
          net_amount: 1,
          tax_rate_pct: 8,
          due_date: '2026-12-17',
          status: 'sent',
        }),
      },
    );
    assert.equal(genericUpdate.status, 409);

    const secondSignup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Other Rail Ops',
        industry: 'Transportation',
        fullName: 'Mina Weber',
        email: 'mina@otherrail.example',
        password: 'secure-password-123',
      }),
    });
    assert.equal(secondSignup.status, 201);
    const secondCookieHeader = secondSignup.headers.get('set-cookie') ?? '';
    const secondMatch = secondCookieHeader.match(/bizsuite_sid=([^;]+)/);
    assert.ok(secondMatch);
    const secondCookie = `bizsuite_sid=${decodeURIComponent(secondMatch[1])}`;
    const otherProfile = await fetch(`${baseUrl}/api/finance/gst-profile`, {
      headers: { Cookie: secondCookie },
    });
    assert.equal((await otherProfile.json()).profile, null);
    const crossTenantInvoice = await fetch(
      `${baseUrl}/api/finance/invoices/${createdInvoice.row.id}/gst-details`,
      { headers: { Cookie: secondCookie } },
    );
    assert.equal(crossTenantInvoice.status, 404);

    const aiRes = await fetch(`${baseUrl}/api/assistant/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ question: 'Give me a company summary' }),
    });
    assert.equal(aiRes.status, 200);
    const aiBody = (await aiRes.json()) as { answer: string };
    assert.ok(aiBody.answer.includes('Helvetia Rail Ops'));
  } finally {
    server.close();
  }
});

test('signup is all-or-nothing: a failed write leaves no half-made company', async () => {
  const { db, server, baseUrl } = await startTestServer();
  try {
    // Make the last signup write (the audit entry) fail
    db.exec(`CREATE TEMP TRIGGER fail_audit BEFORE INSERT ON audit_logs
             WHEN NEW.action = 'tenant_provisioned' BEGIN SELECT RAISE(ABORT, 'forced failure'); END`);
    const countCompanies = () => (db.prepare('SELECT COUNT(*) as c FROM companies').get() as { c: number }).c;
    const before = countCompanies();

    const res = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Rollback Test Co',
        fullName: 'Ada Rollback',
        email: 'ada@rollback.example',
        password: 'strong-pass-123',
      }),
    });
    assert.equal(res.status, 500);
    assert.equal(countCompanies(), before);
    assert.equal(db.prepare('SELECT id FROM users WHERE email = ?').get('ada@rollback.example'), undefined);
  } finally {
    server.close();
  }
});

test('contact form submissions and Hyperswitch payment intents process safely', async () => {
  const { db, server, baseUrl } = await startTestServer({ paymentsEnabled: true });
  try {
    // 1. Submit free contact inquiry
    const contactRes = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Sarah Connor',
        email: 'sarah@skynet-defense.com',
        companyName: 'Cyberdyne Systems',
        message: 'Looking for a unified ERP deployment.',
      }),
    });
    assert.equal(contactRes.status, 201);
    const contactData = (await contactRes.json()) as { ok: boolean; inquiryId: string };
    assert.equal(contactData.ok, true);

    const inquiry = db
      .prepare('SELECT * FROM contact_inquiries WHERE id = ?')
      .get(contactData.inquiryId) as { email: string; payment_status: string };
    assert.equal(inquiry.email, 'sarah@skynet-defense.com');
    assert.equal(inquiry.payment_status, 'free_inquiry');

    // 2. Create Hyperswitch payment intent
    const intentRes = await fetch(`${baseUrl}/api/payments/hyperswitch/create-intent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'John Connor',
        email: 'john@resistance.org',
        companyName: 'Resistance Tech',
        amountCents: 4900,
        currency: 'USD',
        inquiryType: 'Priority Enterprise Pilot Deposit',
      }),
    });
    assert.equal(intentRes.status, 200);
    const intentData = (await intentRes.json()) as {
      ok: boolean;
      inquiryId: string;
      paymentId: string;
      clientSecret: string;
    };
    assert.equal(intentData.ok, true);
    assert.ok(intentData.clientSecret);

    // 3. Confirm Hyperswitch payment
    const confirmRes = await fetch(`${baseUrl}/api/payments/hyperswitch/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inquiryId: intentData.inquiryId,
        paymentId: intentData.paymentId,
        paymentMethod: 'card',
      }),
    });
    assert.equal(confirmRes.status, 503);
    // Development mock intents must never settle real financial records.
    const updatedInquiry = db.prepare('SELECT payment_status FROM contact_inquiries WHERE id = ?')
      .get(intentData.inquiryId) as { payment_status: string };
    assert.equal(updatedInquiry.payment_status, 'pending');
    const transactions = db.prepare('SELECT COUNT(*) AS n FROM payment_transactions WHERE inquiry_id = ?')
      .get(intentData.inquiryId) as { n: number };
    assert.equal(transactions.n, 0);
  } finally {
    server.close();
  }
});

test('Australian accounting bridge and client portal magic links work correctly', async () => {
  const { server, baseUrl } = await startTestServer();

  try {
    // 1. Authenticate as admin
    const cookie = await loginAs(baseUrl, 'demo@example.com', 'demo-pass-2468');

    // 2. Australian Accounting Bridge: GST / BAS Summary
    const gstRes = await fetch(`${baseUrl}/api/finance/accounting/gst-summary`, {
      headers: { Cookie: cookie },
    });
    assert.equal(gstRes.status, 200);
    const gstData = (await gstRes.json()) as { totalSales: number; gstCollected: number; netGstPayable: number };
    assert.ok(gstData.totalSales > 0);
    assert.ok(gstData.gstCollected > 0);

    // 3. Accounting Export: Xero CSV
    const xeroRes = await fetch(`${baseUrl}/api/finance/accounting/export?format=xero`, {
      headers: { Cookie: cookie },
    });
    assert.equal(xeroRes.status, 200);
    assert.ok(xeroRes.headers.get('content-type')?.includes('text/csv'));
    const xeroText = await xeroRes.text();
    assert.ok(xeroText.includes('*ContactName'));
    assert.ok(xeroText.includes('*InvoiceNumber'));

    // 4. Generate Magic-Link for Client Portal
    const tokenRes = await fetch(`${baseUrl}/api/portal/generate-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        resourceType: 'invoice',
        resourceId: 'inv-1',
        clientEmail: 'billing@heliosclearing.com',
      }),
    });
    assert.equal(tokenRes.status, 201);
    const tokenData = (await tokenRes.json()) as { portalUrl: string; token: string };
    assert.ok(tokenData.token);
    assert.ok(tokenData.portalUrl);

    // 5. Public access via token (unauthenticated client seat)
    const portalViewRes = await fetch(`${baseUrl}/api/portal/view/${tokenData.token}`);
    assert.equal(portalViewRes.status, 200);
    const portalData = (await portalViewRes.json()) as {
      resourceType: string;
      company: { name: string };
      resource: { invoice_number: string };
    };
    assert.equal(portalData.resourceType, 'invoice');
    assert.equal(portalData.company.name, 'Meridian Dynamics Corp');
    assert.equal(portalData.resource.invoice_number, 'INV-2026-104');

    // 6. Invalid token fails closed
    const badTokenRes = await fetch(`${baseUrl}/api/portal/view/invalid-nonexistent-token`);
    assert.equal(badTokenRes.status, 404);
  } finally {
    server.close();
  }
});

test('Zero-hallucination AI query engine and Obsidian brain vault export operate seamlessly', async () => {
  const { server, baseUrl, db } = await startTestServer();

  try {
    const cookie = await loginAs(baseUrl, 'demo@example.com', 'demo-pass-2468');

    // 1. AI Zero-Hallucination Query
    const aiRes = await fetch(`${baseUrl}/api/ai/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        prompt: 'What enterprise deals and active policies are recorded?',
        allowCloudAi: false,
      }),
    });
    assert.equal(aiRes.status, 200);
    const aiData = (await aiRes.json()) as {
      answer: string;
      verification_passed: boolean;
      route: string;
      model_used: string;
    };
    assert.ok(aiData.answer);
    assert.equal(aiData.verification_passed, true);
    assert.ok(['local', 'deterministic'].includes(aiData.route));

    // 2. Obsidian Brain Vault Export (.zip)
    const vaultRes = await fetch(`${baseUrl}/api/automation/export-vault`, {
      headers: { Cookie: cookie },
    });
    assert.equal(vaultRes.status, 200);
    assert.equal(vaultRes.headers.get('content-type'), 'application/zip');
    assert.ok(vaultRes.headers.get('content-disposition')?.includes('brain-vault'));

    const arrayBuf = await vaultRes.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    assert.ok(buf.length > 100);
    // Verify standard ZIP header signature 0x04034b50 (PK\x03\x04)
    assert.equal(buf.readUInt32LE(0), 0x04034b50);

    // 3. Verify audit log was recorded for vault export
    const audit = db
      .prepare('SELECT action, summary FROM audit_logs WHERE action = ? AND company_id = ?')
      .get('export_vault', 'comp-meridian') as { action: string; summary: string };
    assert.ok(audit);
    assert.equal(audit.action, 'export_vault');
  } finally {
    server.close();
  }
});
