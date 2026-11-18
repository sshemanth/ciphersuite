import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from './db';
import { seedDemoData } from './seed';
import { createApp } from './app';
import { registerTestApp, testFetch as fetch } from './testSupport';
import {
  createInvoice,
  onDealClosedWon,
  createPaymentIntent,
  recordPaymentSettlement,
  processDunningWorkflow,
  generatePortalToken,
  verifyPortalToken,
} from './invoicing/invoicingEngine';
import {
  signInvoiceDocument,
  verifyInvoiceDocumentSignature,
  canonicalizeInvoice,
} from './invoicing/cryptoSigner';
import {
  appendInvoiceAuditLog,
  verifyAuditChain,
  GENESIS_HASH,
} from './invoicing/auditTrail';
import {
  validateAbn,
  validateTaxId,
  validatePoNumber,
  generateGaplessInvoiceNumber,
  getDefaultTaxRateForCurrency,
} from './invoicing/validation';
import { generatePeppolUblXml } from './invoicing/peppolUblSerializer';

async function setupTestContext() {
  const db = openDatabase(':memory:');
  seedDemoData(db);
  const app = createApp(db);
  const { baseUrl, unregister } = registerTestApp(app);
  const close = () => {
    unregister();
    db.close();
  };
  return { db, app, baseUrl, close };
}

async function loginDemo(baseUrl: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'demo@example.com', password: 'demo-pass-2468' }),
  });
  assert.equal(res.status, 200);
  const match = (res.headers.get('set-cookie') ?? '').match(/bizsuite_sid=([^;]+)/);
  assert.ok(match);
  return `bizsuite_sid=${match[1]}`;
}

test('Invoicing Validation & Gapless Sequence Numbering', async () => {
  const db = openDatabase(':memory:');
  seedDemoData(db);

  // ABN Modulus-89 algorithm test
  assert.equal(validateAbn('51 824 753 556'), true); // Valid Australian Tax Office ABN
  assert.equal(validateAbn('51824753556'), true);
  assert.equal(validateAbn('51 824 753 557'), false); // Invalid checksum
  assert.equal(validateAbn('123'), false);

  // International Tax IDs
  assert.equal(validateTaxId('GB123456789', 'GB').valid, true);
  assert.equal(validateTaxId('DE123456789', 'DE').valid, true);
  assert.equal(validateTaxId('12-3456789', 'US').valid, true);
  assert.equal(validateTaxId('invalid@tax!').valid, false);

  // PO Numbers
  assert.equal(validatePoNumber('PO-2026-001'), true);
  assert.equal(validatePoNumber('ORD/9874'), true);
  assert.equal(validatePoNumber('PO<script>'), false);

  // Currency Tax defaults
  assert.equal(getDefaultTaxRateForCurrency('AUD'), 10);
  assert.equal(getDefaultTaxRateForCurrency('GBP'), 20);
  assert.equal(getDefaultTaxRateForCurrency('EUR'), 19);
  assert.equal(getDefaultTaxRateForCurrency('USD'), 8.25);

  // Contiguous Gapless Invoice Numbers
  const num1 = generateGaplessInvoiceNumber(db, 'comp-meridian', 2026);
  assert.match(num1, /^INV-2026-\d{4}$/);

  db.close();
});

test('Peppol BIS Billing 3.0 / OASIS UBL 2.1 XML Serialization', () => {
  const xml = generatePeppolUblXml({
    invoiceNumber: 'INV-2026-9001',
    issueDate: '2026-11-17',
    dueDate: '2026-12-01',
    currency: 'USD',
    poNumber: 'PO-ENTERPRISE-01',
    supplier: {
      name: 'CipherSuite Corp',
      taxId: 'US-998877',
      street: '100 Silicon Way',
      city: 'San Francisco',
      countryCode: 'US',
    },
    customer: {
      name: 'Acme Global Logistics',
      taxId: 'US-112233',
    },
    lineItems: [
      {
        id: 'li-1',
        description: 'Enterprise Cloud Migration Advisory',
        quantity: 2,
        unitPrice: 2500,
        taxRatePct: 10,
        lineTotal: 5500,
      },
    ],
    netAmount: 5000,
    taxAmount: 500,
    totalAmount: 5500,
  });

  // Verify OASIS UBL 2.1 namespaces & Peppol BIS 3.0 CustomizationID
  assert.match(xml, /<\?xml version="1.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"/);
  assert.match(xml, /<cbc:CustomizationID>urn:cen\.eu:en16931:2017#compliant#urn:fdc:peppol\.eu:2017:poacc:billing:3\.0<\/cbc:CustomizationID>/);
  assert.match(xml, /<cbc:ID>INV-2026-9001<\/cbc:ID>/);
  assert.match(xml, /<cac:OrderReference><cbc:ID>PO-ENTERPRISE-01<\/cbc:ID><\/cac:OrderReference>/);
  assert.match(xml, /<cac:TaxTotal>/);
  assert.match(xml, /<cbc:PayableAmount currencyID="USD">5500.00<\/cbc:PayableAmount>/);
});

test('PKI Cryptographic Digital Signing and Anti-Tamper Verification', () => {
  const invoicePayload = {
    invoiceNumber: 'INV-2026-4001',
    companyId: 'comp-meridian',
    clientName: 'Apex Financial Services',
    netAmount: 10000,
    taxAmount: 1000,
    totalAmount: 11000,
    currency: 'USD',
    dueDate: '2026-12-15',
    poNumber: 'PO-APEX-44',
    lineItems: [
      {
        description: 'High-Frequency Low Latency Gateway',
        quantity: 1,
        unitPrice: 10000,
        taxRatePct: 10,
        lineTotal: 11000,
      },
    ],
  };

  const { documentHash, signatureDigest, publicKey } = signInvoiceDocument(invoicePayload);
  assert.equal(typeof documentHash, 'string');
  assert.equal(documentHash.length, 64); // SHA-256 hex
  assert.equal(typeof signatureDigest, 'string');
  assert.equal(typeof publicKey, 'string');

  // Verify Authentic Document
  const verified = verifyInvoiceDocumentSignature(invoicePayload, signatureDigest);
  assert.equal(verified.verified, true);
  assert.equal(verified.documentHash, documentHash);

  // Tamper Test 1: Maliciously alteration of 1 cent ($11,000.00 -> $11,000.01)
  const tamperedCent = {
    ...invoicePayload,
    totalAmount: 11000.01,
  };
  const verifiedTamperedCent = verifyInvoiceDocumentSignature(tamperedCent, signatureDigest);
  assert.equal(verifiedTamperedCent.verified, false);
  assert.match(verifiedTamperedCent.message, /tamper/i);

  // Tamper Test 2: Alteration of line item description
  const tamperedDesc = {
    ...invoicePayload,
    lineItems: [
      {
        ...invoicePayload.lineItems[0],
        description: 'Modified Gateway Service',
      },
    ],
  };
  const verifiedTamperedDesc = verifyInvoiceDocumentSignature(tamperedDesc, signatureDigest);
  assert.equal(verifiedTamperedDesc.verified, false);
});

test('Append-Only SHA-256 Hash-Chained Audit Trail & Tamper Detection', () => {
  const db = openDatabase(':memory:');
  seedDemoData(db);

  const invoiceId = 'inv_test_chain_01';
  const companyId = 'comp-meridian';

  // Seed parent invoice record to satisfy foreign key
  db.prepare(`
    INSERT INTO fin_invoices (id, company_id, invoice_number, client_name, due_date)
    VALUES (?, ?, ?, ?, ?)
  `).run(invoiceId, companyId, 'INV-TEST-001', 'Test Client Corp', '2026-12-01');

  // 1. Genesis Record
  const log1 = appendInvoiceAuditLog(db, {
    invoiceId,
    companyId,
    actorUserId: 'usr-demo-admin',
    action: 'CREATED',
    payload: { total: 5000 },
  });
  assert.equal(log1.prev_hash, GENESIS_HASH);

  // 2. Sent Record
  const log2 = appendInvoiceAuditLog(db, {
    invoiceId,
    companyId,
    actorUserId: 'usr-demo-admin',
    action: 'SENT',
    payload: { method: 'EMAIL' },
  });
  assert.equal(log2.prev_hash, log1.current_hash);

  // 3. Viewed Record
  const log3 = appendInvoiceAuditLog(db, {
    invoiceId,
    companyId,
    actorUserId: 'CLIENT_PORTAL',
    action: 'VIEWED',
    payload: { ip: '203.0.113.1' },
  });
  assert.equal(log3.prev_hash, log2.current_hash);

  // Verify Intact Chain
  const check1 = verifyAuditChain(db, invoiceId, companyId);
  assert.equal(check1.valid, true);
  assert.equal(check1.length, 3);

  // Tamper Test: Direct database tampering of a historical payload
  db.prepare("UPDATE fin_invoice_audit_logs SET event_payload = '{\"total\":99999}' WHERE id = ?").run(log1.id);

  const checkCompromised = verifyAuditChain(db, invoiceId, companyId);
  assert.equal(checkCompromised.valid, false);
  assert.equal(checkCompromised.compromisedAt, 0); // pinpointed at index 0!

  db.close();
});

test('Quote-to-Cash Invoicing Engine & Public Client Portal Flow', async () => {
  const { db, baseUrl, close } = await setupTestContext();

  try {
    // 1. Create Invoice with itemized line items
    const invoice = createInvoice(db, {
      companyId: 'comp-meridian',
      clientName: 'Global Cyberdyne Inc',
      poNumber: 'PO-CYBER-99',
      taxIdNumber: '51 824 753 556',
      currency: 'AUD',
      dueDate: '2026-12-31',
      actorUserId: 'usr-demo-admin',
      lineItems: [
        {
          description: 'Autonomous Threat Intel Subscription',
          quantity: 1,
          unitPrice: 12000,
          taxRatePct: 10,
        },
        {
          description: 'Implementation Support Hours',
          quantity: 10,
          unitPrice: 300,
          taxRatePct: 10,
        },
      ],
    });

    assert.ok(invoice.id);
    assert.equal(invoice.netAmount, 15000); // 12000 + 3000
    assert.equal(invoice.taxAmount, 1500);  // 10%
    assert.equal(invoice.totalAmount, 16500);
    assert.ok(invoice.publicToken);

    // Verify token validity
    const tokenCheck = verifyPortalToken(invoice.publicToken);
    assert.equal(tokenCheck.valid, true);
    assert.equal(tokenCheck.invoiceId, invoice.id);
    assert.equal(tokenCheck.companyId, 'comp-meridian');

    // 2. Fetch via Public Client Portal Endpoint
    const portalRes = await fetch(`${baseUrl}/api/portal/invoices/${encodeURIComponent(invoice.publicToken)}`);
    assert.equal(portalRes.status, 200);
    const portalData = (await portalRes.json()) as any;
    assert.equal(portalData.invoice.invoice_number, invoice.invoiceNumber);
    assert.equal(portalData.invoice.total_amount, 16500);
    assert.equal(portalData.lineItems.length, 2);

    // 3. Verify Public Verification Endpoint
    const verifyRes = await fetch(`${baseUrl}/api/portal/invoices/${encodeURIComponent(invoice.publicToken)}/verify`);
    assert.equal(verifyRes.status, 200);
    const verifyData = (await verifyRes.json()) as any;
    assert.equal(verifyData.verified, true);
    assert.equal(verifyData.signature.verified, true);
    assert.equal(verifyData.auditChain.valid, true);

    // Status-only edits must preserve every signed line and total.
    const login = await fetch(`${baseUrl}/api/auth/login`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'demo@example.com',password:'demo-pass-2468'})});
    assert.equal(login.status,200);
    const cookie=(login.headers.get('set-cookie')||'').split(';')[0];
    const original = db.prepare('SELECT * FROM fin_invoices WHERE id=?').get(invoice.id) as any;
    const beforeLines=db.prepare('SELECT * FROM fin_invoice_line_items WHERE invoice_id=? ORDER BY position').all(invoice.id);
    const editPayload={invoice_number:original.invoice_number,client_name:original.client_name,net_amount:original.net_amount,tax_rate_pct:original.tax_rate_pct,due_date:original.due_date,status:'sent'};
    const statusEdit=await fetch(`${baseUrl}/api/modules/finance/invoices/${invoice.id}`,{method:'PUT',headers:{'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(editPayload)});
    assert.equal(statusEdit.status,200);
    assert.deepEqual(db.prepare('SELECT * FROM fin_invoice_line_items WHERE invoice_id=? ORDER BY position').all(invoice.id),beforeLines);
    assert.equal((await (await fetch(`${baseUrl}/api/portal/invoices/${encodeURIComponent(invoice.publicToken)}/verify`)).json() as any).verified,true);
    const sealedEdit=await fetch(`${baseUrl}/api/modules/finance/invoices/${invoice.id}`,{method:'PUT',headers:{'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify({...editPayload,net_amount:1})});
    assert.equal(sealedEdit.status,409);

    // 4. Download Peppol UBL 2.1 XML via Public Portal
    const ublRes = await fetch(`${baseUrl}/api/portal/invoices/${encodeURIComponent(invoice.publicToken)}/ubl`);
    assert.equal(ublRes.status, 200);
    assert.match(ublRes.headers.get('content-type') || '', /application\/xml/);
    const ublXml = await ublRes.text();
    assert.match(ublXml, /<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"/);

    // 5. Test PCI-DSS Protection: Reject Raw Card Data
    const badPciRes = await fetch(`${baseUrl}/api/portal/invoices/${encodeURIComponent(invoice.publicToken)}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cardNumber: '4111111111111111',
        cvv: '123',
      }),
    });
    assert.equal(badPciRes.status, 400);
    const badPciJson = (await badPciRes.json()) as any;
    assert.match(badPciJson.error, /PCI-DSS/);

    // 6. Settle Payment manually as an authorized finance user
    const financeCookie = await loginDemo(baseUrl);
    const intent = createPaymentIntent(db, invoice.id, 'comp-meridian', 'stripe');
    const settleRes = await fetch(`${baseUrl}/api/invoicing/invoices/${invoice.id}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: financeCookie },
      body: JSON.stringify({ paymentIntentId: intent.paymentIntentId }),
    });
    assert.equal(settleRes.status, 200);
    const settleJson = (await settleRes.json()) as any;
    assert.equal(settleJson.success, true);
    assert.equal(settleJson.status, 'paid');

    // 7. Verify status in database
    const refreshed = db.prepare('SELECT status, dunning_paused FROM fin_invoices WHERE id = ?').get(invoice.id) as any;
    assert.equal(refreshed.status, 'paid');
    assert.equal(refreshed.dunning_paused, 1);

  } finally {
    close();
  }
});

test('Event-Driven Deal Closed-Won to Invoice Conversion', () => {
  const db = openDatabase(':memory:');
  seedDemoData(db);

  // Create a CRM deal in database
  const dealId = 'deal_test_won_99';
  db.prepare(`
    INSERT INTO crm_deals (id, company_id, title, account_name, value, stage, owner_name, close_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    dealId,
    'comp-meridian',
    'Quantum Data Center Contract',
    'Acme Quantum Labs',
    75000,
    'Won',
    'Demo Sales',
    '2026-11-30'
  );

  // Trigger conversion
  const result1 = onDealClosedWon(db, dealId, 'comp-meridian', 'usr-demo-admin');
  assert.equal(result1.alreadyExists, false);
  assert.ok(result1.invoiceId);
  assert.ok(result1.invoiceNumber);

  // Check generated invoice
  const inv = db.prepare('SELECT * FROM fin_invoices WHERE id = ?').get(result1.invoiceId) as any;
  assert.equal(inv.deal_id, dealId);
  assert.equal(inv.net_amount, 75000);
  assert.equal(inv.total_amount, 81187.5);
  assert.equal(inv.client_name, 'Acme Quantum Labs');

  // Idempotency: Triggering again should return existing invoice without duplicate
  const result2 = onDealClosedWon(db, dealId, 'comp-meridian', 'usr-demo-admin');
  assert.equal(result2.alreadyExists, true);
  assert.equal(result2.invoiceId, result1.invoiceId);

  db.close();
});

test('Automated Dunning Escalation Workflow', () => {
  const db = openDatabase(':memory:');
  seedDemoData(db);

  // Insert an overdue invoice (Due 15 days ago)
  const pastDueDate = new Date(Date.now() - 15 * 86400000).toISOString().slice(0, 10);
  const overdueInv = createInvoice(db, {
    companyId: 'comp-meridian',
    clientName: 'Slow Payer Logistics',
    dueDate: pastDueDate,
    lineItems: [
      { description: 'Logistics SLA', quantity: 1, unitPrice: 5000 },
    ],
  });

  // Run dunning evaluation
  const dunningRun1 = processDunningWorkflow(db, 'comp-meridian');
  assert.ok(dunningRun1.escalated.length >= 1);
  assert.ok(dunningRun1.escalated.some((e) => e.invoiceId === overdueInv.id && e.stage === 4));

  // Verify dunning stage was escalated
  const invAfterDunning = db.prepare('SELECT dunning_stage, status FROM fin_invoices WHERE id = ?').get(overdueInv.id) as any;
  assert.equal(invAfterDunning.dunning_stage, 4); // Stage 4: +14 days overdue final notice
  assert.equal(invAfterDunning.status, 'overdue');

  // Check audit log recorded dunning escalation
  const auditLogs = db.prepare('SELECT action FROM fin_invoice_audit_logs WHERE invoice_id = ?').all(overdueInv.id) as any[];
  assert.ok(auditLogs.some((l) => l.action === 'DUNNING_TRIGGERED'));

  db.close();
});
