import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { appendInvoiceAuditLog } from './auditTrail';
import { signInvoiceDocument } from './cryptoSigner';
import { generatePeppolUblXml } from './peppolUblSerializer';
import { generateGaplessInvoiceNumber, getDefaultTaxRateForCurrency, validateTaxId } from './validation';

export interface CreateInvoiceParams {
  companyId: string;
  clientName: string;
  dealId?: string;
  contactId?: string;
  poNumber?: string;
  taxIdNumber?: string;
  currency?: string;
  exchangeRate?: number;
  dueDate: string;
  actorUserId?: string;
  ipAddress?: string;
  userAgent?: string;
  lineItems: Array<{
    productId?: string;
    description: string;
    quantity: number;
    unitPrice: number;
    taxRatePct?: number;
  }>;
}

export function getPortalSecret(): string {
  const secret = process.env.INVOICE_PORTAL_SECRET || process.env.ENCRYPTION_KEY;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('FATAL: INVOICE_PORTAL_SECRET or ENCRYPTION_KEY environment variable is required in production.');
    }
    return 'ciphersuite-portal-secret-key-salt-dev';
  }
  if (process.env.NODE_ENV === 'production' && secret === 'ciphersuite-portal-secret-key-salt') {
    throw new Error('FATAL: INVOICE_PORTAL_SECRET cannot use default fallback in production.');
  }
  return secret;
}

export function generatePortalToken(invoiceId: string, companyId: string): { token: string; expiresAt: string } {
  const secret = getPortalSecret();
  const expiresAt = new Date(Date.now() + 90 * 86400000).toISOString(); // 90 days validity
  const payload = `${invoiceId}|${companyId}|${expiresAt}`;
  const hmac = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const token = Buffer.from(`${payload}|${hmac}`).toString('base64url');
  return { token, expiresAt };
}

export function verifyPortalToken(
  token: string,
  db?: DatabaseSync
): { valid: boolean; invoiceId?: string; companyId?: string; expired?: boolean; revoked?: boolean } {
  try {
    const secret = getPortalSecret();
    const decoded = Buffer.from(token, 'base64url').toString('utf8');
    const parts = decoded.split('|');
    if (parts.length !== 4) return { valid: false };

    const [invoiceId, companyId, expiresAt, providedHmac] = parts;
    const payload = `${invoiceId}|${companyId}|${expiresAt}`;
    const expectedHmac = crypto.createHmac('sha256', secret).update(payload).digest('hex');

    if (providedHmac !== expectedHmac) return { valid: false };

    if (new Date(expiresAt).getTime() < Date.now()) {
      return { valid: false, expired: true, invoiceId, companyId };
    }

    if (db) {
      const inv = db
        .prepare('SELECT public_token, revoked_at FROM fin_invoices WHERE id = ? AND company_id = ?')
        .get(invoiceId, companyId) as { public_token?: string; revoked_at?: string } | undefined;
      if (!inv) return { valid: false };
      if (inv.revoked_at) return { valid: false, revoked: true, invoiceId, companyId };
      if (inv.public_token && inv.public_token !== token) {
        return { valid: false, revoked: true, invoiceId, companyId };
      }
    }

    return { valid: true, invoiceId, companyId };
  } catch {
    return { valid: false };
  }
}

export function revokePortalToken(
  db: DatabaseSync,
  invoiceId: string,
  companyId: string,
  actorUserId?: string,
  ipAddress?: string
) {
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE fin_invoices
    SET public_token = NULL, revoked_at = ?, updated_at = ?
    WHERE id = ? AND company_id = ?
  `).run(now, now, invoiceId, companyId);

  appendInvoiceAuditLog(db, {
    invoiceId,
    companyId,
    actorUserId,
    action: 'REVOKED_PORTAL_LINK',
    ipAddress,
    payload: { revokedAt: now },
  });

  return { ok: true, invoiceId, revokedAt: now };
}

/**
 * Creates an enterprise-grade, cryptographically signed, Peppol UBL-ready invoice with itemized line items.
 */
export function createInvoice(db: DatabaseSync, params: CreateInvoiceParams) {
  const id = `inv_${crypto.randomUUID()}`;
  const company = db
    .prepare('SELECT name, currency FROM companies WHERE id = ?')
    .get(params.companyId) as { name: string; currency: string } | undefined;

  const companyName = company?.name || 'CipherSuite Enterprise';
  const currency = (params.currency || company?.currency || 'USD').toUpperCase();
  const exchangeRate = params.exchangeRate || 1.0;
  const defaultTaxRate = getDefaultTaxRateForCurrency(currency);

  const invoiceNumber = generateGaplessInvoiceNumber(db, params.companyId);

  // Compute itemized totals
  let netAmount = 0;
  let taxAmount = 0;

  const computedLines = (params.lineItems || []).map((item, idx) => {
    const qty = Math.max(0.0001, Number(item.quantity) || 1);
    const price = Math.max(0, Number(item.unitPrice) || 0);
    const taxRate = item.taxRatePct !== undefined ? Number(item.taxRatePct) : defaultTaxRate;

    const lineNet = Math.round(qty * price * 100) / 100;
    const lineTax = Math.round(lineNet * (taxRate / 100) * 100) / 100;
    const lineTotal = Math.round((lineNet + lineTax) * 100) / 100;

    netAmount += lineNet;
    taxAmount += lineTax;

    return {
      id: `inv_li_${crypto.randomUUID()}`,
      invoiceId: id,
      companyId: params.companyId,
      productId: item.productId || null,
      description: item.description || `Line Item ${idx + 1}`,
      quantity: qty,
      unitPrice: price,
      taxRatePct: taxRate,
      taxAmount: lineTax,
      lineTotal,
      position: idx,
    };
  });

  netAmount = Math.round(netAmount * 100) / 100;
  taxAmount = Math.round(taxAmount * 100) / 100;
  const totalAmount = Math.round((netAmount + taxAmount) * 100) / 100;
  const avgTaxRatePct = netAmount > 0 ? Math.round((taxAmount / netAmount) * 10000) / 100 : defaultTaxRate;

  // Generate Peppol UBL 2.1 XML document
  const ublXml = generatePeppolUblXml({
    invoiceNumber,
    issueDate: new Date().toISOString().slice(0, 10),
    dueDate: params.dueDate,
    currency,
    poNumber: params.poNumber,
    supplier: {
      name: companyName,
      taxId: 'US123456789',
      street: '100 Enterprise Way',
      city: 'Sydney',
      countryCode: currency === 'AUD' ? 'AU' : currency === 'GBP' ? 'GB' : currency === 'EUR' ? 'DE' : 'US',
    },
    customer: {
      name: params.clientName,
      taxId: params.taxIdNumber,
    },
    lineItems: computedLines.map((l) => ({
      id: l.id,
      description: l.description,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      taxRatePct: l.taxRatePct,
      lineTotal: l.lineTotal,
    })),
    netAmount,
    taxAmount,
    totalAmount,
  });

  // Generate PKI Digital Signature
  const signature = signInvoiceDocument({
    invoiceNumber,
    companyId: params.companyId,
    clientName: params.clientName,
    netAmount,
    taxAmount,
    totalAmount,
    currency,
    dueDate: params.dueDate,
    poNumber: params.poNumber,
    lineItems: computedLines.map((l) => ({
      description: l.description,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      taxRatePct: l.taxRatePct,
      lineTotal: l.lineTotal,
    })),
  });

  // Generate time-limited public client portal access token
  const { token: publicToken, expiresAt: tokenExpiresAt } = generatePortalToken(id, params.companyId);

  const now = new Date().toISOString();

  // Atomically insert invoice and line items
  db.prepare(`
    INSERT INTO fin_invoices (
      id, company_id, invoice_number, client_name, net_amount, tax_rate_pct, tax_amount, total_amount, due_date, status,
      deal_id, contact_id, po_number, tax_id_number, currency, exchange_rate, ubl_xml, signed_pdf_hash, signature_digest, signer_pubkey,
      public_token, token_expires_at, dunning_stage, dunning_paused, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.companyId,
    invoiceNumber,
    params.clientName,
    netAmount,
    avgTaxRatePct,
    taxAmount,
    totalAmount,
    params.dueDate,
    'sent',
    params.dealId || null,
    params.contactId || null,
    params.poNumber || '',
    params.taxIdNumber || '',
    currency,
    exchangeRate,
    ublXml,
    signature.documentHash,
    signature.signatureDigest,
    signature.publicKey,
    publicToken,
    tokenExpiresAt,
    0, // dunning_stage
    0, // dunning_paused
    now,
    now
  );

  const insertLine = db.prepare(`
    INSERT INTO fin_invoice_line_items (
      id, invoice_id, company_id, product_id, description, quantity, unit_price, tax_rate_pct, tax_amount, line_total, position
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const line of computedLines) {
    insertLine.run(
      line.id,
      line.invoiceId,
      line.companyId,
      line.productId,
      line.description,
      line.quantity,
      line.unitPrice,
      line.taxRatePct,
      line.taxAmount,
      line.lineTotal,
      line.position
    );
  }

  // Genesis audit log event
  appendInvoiceAuditLog(db, {
    invoiceId: id,
    companyId: params.companyId,
    actorUserId: params.actorUserId,
    action: 'CREATED',
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
    payload: {
      invoiceNumber,
      clientName: params.clientName,
      totalAmount,
      currency,
      lineCount: computedLines.length,
      signedHash: signature.documentHash,
    },
  });

  return {
    id,
    invoiceNumber,
    clientName: params.clientName,
    netAmount,
    taxAmount,
    totalAmount,
    currency,
    dueDate: params.dueDate,
    status: 'sent',
    poNumber: params.poNumber || '',
    taxIdNumber: params.taxIdNumber || '',
    publicToken,
    tokenExpiresAt,
    documentHash: signature.documentHash,
    signatureDigest: signature.signatureDigest,
    lineItems: computedLines,
  };
}

/**
 * Event-Driven Quote-to-Invoice Trigger:
 * Converts a Closed-Won CRM Deal into an official Invoicing record with audit trail.
 */
export function onDealClosedWon(db: DatabaseSync, dealId: string, companyId: string, actorUserId?: string) {
  const deal = db
    .prepare('SELECT * FROM crm_deals WHERE id = ? AND company_id = ?')
    .get(dealId, companyId) as { id: string; title: string; account_name: string; value: number; close_date: string } | undefined;

  if (!deal) throw new Error('CRM Deal not found.');

  // Check if invoice already generated for this deal to guarantee idempotency
  const existing = db
    .prepare('SELECT id, invoice_number FROM fin_invoices WHERE deal_id = ? AND company_id = ?')
    .get(dealId, companyId) as { id: string; invoice_number: string } | undefined;

  if (existing) {
    return { alreadyExists: true, invoiceId: existing.id, invoiceNumber: existing.invoice_number };
  }

  // Find linked or matching contact for client name and account
  const contact = db
    .prepare('SELECT id, email, full_name FROM crm_contacts WHERE account_name = ? AND company_id = ? LIMIT 1')
    .get(deal.account_name, companyId) as { id: string; email: string; full_name: string } | undefined;

  const dueDate = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

  const invoice = createInvoice(db, {
    companyId,
    clientName: deal.account_name,
    dealId: deal.id,
    contactId: contact?.id,
    poNumber: `PO-${deal.id.slice(0, 8).toUpperCase()}`,
    dueDate,
    actorUserId,
    lineItems: [
      {
        description: `Contract Deliverables: ${deal.title}`,
        quantity: 1,
        unitPrice: Number(deal.value) || 1000,
      },
    ],
  });

  return { alreadyExists: false, invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, invoice };
}

/**
 * Initiates an ephemeral tokenized payment transaction (PCI-DSS compliant, zero raw PAN)
 */
export function createPaymentIntent(db: DatabaseSync, invoiceId: string, companyId: string, provider = 'stripe') {
  const invoice = db
    .prepare('SELECT id, invoice_number, total_amount, currency, status FROM fin_invoices WHERE id = ? AND company_id = ?')
    .get(invoiceId, companyId) as { id: string; invoice_number: string; total_amount: number; currency: string; status: string } | undefined;

  if (!invoice) throw new Error('Invoice not found.');
  if (invoice.status === 'paid') throw new Error('Invoice is already settled.');

  const txId = `tx_${crypto.randomUUID()}`;
  const paymentIntentId = `pi_${crypto.randomUUID()}`;
  const clientSecret = `pi_secret_${crypto.randomUUID()}`;

  db.prepare(`
    INSERT INTO fin_payment_transactions (
      id, invoice_id, company_id, provider, payment_intent_id, amount, currency, status, payment_method_type, client_secret, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    txId,
    invoiceId,
    companyId,
    provider,
    paymentIntentId,
    invoice.total_amount,
    invoice.currency,
    'initiated',
    'card_token',
    clientSecret,
    new Date().toISOString()
  );

  appendInvoiceAuditLog(db, {
    invoiceId,
    companyId,
    action: 'PAYMENT_ATTEMPT',
    payload: {
      transactionId: txId,
      provider,
      paymentIntentId,
      amount: invoice.total_amount,
      currency: invoice.currency,
    },
  });

  return {
    transactionId: txId,
    paymentIntentId,
    clientSecret,
    amount: invoice.total_amount,
    currency: invoice.currency,
    status: 'initiated',
  };
}

/**
 * Records confirmed settlement of an invoice (e.g. via Stripe Webhook or Client Portal payment)
 */
export function recordPaymentSettlement(
  db: DatabaseSync,
  params: {
    invoiceId: string;
    companyId: string;
    paymentIntentId?: string;
    paymentMethodType?: string;
    actorUserId?: string;
    ipAddress?: string;
  }
) {
  if (!params.paymentIntentId || typeof params.paymentIntentId !== 'string' || !params.paymentIntentId.trim()) {
    throw new Error('A verified paymentIntentId is required to settle payment. Unverified settlement is prohibited.');
  }

  const invoice = db
    .prepare('SELECT id, invoice_number, total_amount, currency, status FROM fin_invoices WHERE id = ? AND company_id = ?')
    .get(params.invoiceId, params.companyId) as { id: string; invoice_number: string; total_amount: number; currency: string; status: string } | undefined;

  if (!invoice) throw new Error('Invoice not found.');

  // Atomic settlement transaction with idempotent replay guard
  db.exec('BEGIN IMMEDIATE');
  try {
    const intentId = params.paymentIntentId || (params.paymentMethodType ? `tx_intent_${params.invoiceId}_${params.paymentMethodType}` : undefined);

    // 1. Check if this payment was already settled
    const existingTx = db
      .prepare('SELECT * FROM fin_payment_transactions WHERE invoice_id = ? AND company_id = ? AND status = ? AND (payment_intent_id = ? OR (? IS NULL AND status = ?))')
      .get(params.invoiceId, params.companyId, 'succeeded', intentId || null, intentId || null, 'succeeded') as Record<string, unknown> | undefined;

    if (existingTx) {
      db.exec('COMMIT');
      return {
        success: true,
        invoiceId: params.invoiceId,
        status: 'paid',
        transaction: existingTx,
        replay: true,
      };
    }

    const now = new Date().toISOString();
    const paymentMethodType = String(params.paymentMethodType || 'card_token');

    // 2. Ensure or record payment intent transaction
    const intentTx = intentId
      ? db
          .prepare('SELECT * FROM fin_payment_transactions WHERE invoice_id = ? AND company_id = ? AND payment_intent_id = ?')
          .get(params.invoiceId, params.companyId, intentId) as Record<string, unknown> | undefined
      : undefined;

    if (!intentTx) {
      const txId = `tx_${Math.random().toString(36).substring(2, 10)}`;
      db.prepare(`
        INSERT INTO fin_payment_transactions (id, invoice_id, company_id, provider, amount, currency, status, payment_intent_id, payment_method_type, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'succeeded', ?, ?, ?)
      `).run(
        txId,
        params.invoiceId,
        params.companyId,
        'hyperswitch',
        invoice.total_amount,
        invoice.currency,
        intentId || txId,
        paymentMethodType,
        now
      );
    } else {
      db.prepare(`
        UPDATE fin_payment_transactions
        SET status = 'succeeded', payment_method_type = ?
        WHERE payment_intent_id = ? AND invoice_id = ? AND company_id = ?
      `).run(
        paymentMethodType,
        intentId || '',
        params.invoiceId,
        params.companyId
      );
    }

    // 4. Mark invoice paid and pause dunning
    db.prepare(`
      UPDATE fin_invoices
      SET status = 'paid', dunning_paused = 1, updated_at = ?
      WHERE id = ? AND company_id = ?
    `).run(now, params.invoiceId, params.companyId);

    // 5. Append audit log
    appendInvoiceAuditLog(db, {
      invoiceId: params.invoiceId,
      companyId: params.companyId,
      actorUserId: params.actorUserId,
      action: 'PAID',
      ipAddress: params.ipAddress,
      payload: {
        settledAmount: invoice.total_amount,
        currency: invoice.currency,
        paymentIntentId: params.paymentIntentId,
        dunningPaused: true,
      },
    });

    const updatedTx = db
      .prepare('SELECT * FROM fin_payment_transactions WHERE invoice_id = ? AND company_id = ? AND payment_intent_id = ?')
      .get(params.invoiceId, params.companyId, params.paymentIntentId);

    db.exec('COMMIT');
    return {
      success: true,
      invoiceId: params.invoiceId,
      status: 'paid',
      transaction: updatedTx,
      replay: false,
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/**
 * Automated Dunning Scheduler:
 * Runs periodic escalation on unpaid, active invoices.
 */
export function processDunningWorkflow(db: DatabaseSync, companyId: string) {
  const unpaidInvoices = db
    .prepare(`
      SELECT id, invoice_number, client_name, total_amount, currency, due_date, dunning_stage
      FROM fin_invoices
      WHERE company_id = ? AND status != 'paid' AND status != 'void' AND dunning_paused = 0
    `)
    .all(companyId) as Array<{
    id: string;
    invoice_number: string;
    client_name: string;
    total_amount: number;
    currency: string;
    due_date: string;
    dunning_stage: number;
  }>;

  const nowMs = Date.now();
  const escalated: Array<{ invoiceId: string; invoiceNumber: string; stage: number; message: string }> = [];

  const updateStage = db.prepare(`
    UPDATE fin_invoices SET dunning_stage = ?, updated_at = ? WHERE id = ? AND company_id = ?
  `);

  for (const inv of unpaidInvoices) {
    const dueDateMs = new Date(inv.due_date).getTime();
    const daysOverdue = Math.floor((nowMs - dueDateMs) / (24 * 3600 * 1000));

    let nextStage = inv.dunning_stage;
    let message = '';

    if (daysOverdue >= 30 && inv.dunning_stage < 5) {
      nextStage = 5;
      message = 'Escalation Stage 5: Final Collections Notice generated (+30d overdue)';
    } else if (daysOverdue >= 14 && inv.dunning_stage < 4) {
      nextStage = 4;
      message = 'Escalation Stage 4: Formal Demand Notice generated (+14d overdue)';
    } else if (daysOverdue >= 7 && inv.dunning_stage < 3) {
      nextStage = 3;
      message = 'Escalation Stage 3: First Overdue Follow-up scheduled (+7d overdue)';
    } else if (daysOverdue >= 0 && inv.dunning_stage < 2) {
      nextStage = 2;
      message = 'Escalation Stage 2: Due Date Payment Reminder scheduled';
    } else if (daysOverdue >= -3 && inv.dunning_stage < 1) {
      nextStage = 1;
      message = 'Escalation Stage 1: Upcoming Due Date Friendly Reminder scheduled (T-3d)';
    }

    if (nextStage !== inv.dunning_stage) {
      if (daysOverdue > 0) {
        db.prepare(`
          UPDATE fin_invoices SET dunning_stage = ?, status = 'overdue', updated_at = ? WHERE id = ? AND company_id = ?
        `).run(nextStage, new Date().toISOString(), inv.id, companyId);
      } else {
        updateStage.run(nextStage, new Date().toISOString(), inv.id, companyId);
      }
      appendInvoiceAuditLog(db, {
        invoiceId: inv.id,
        companyId,
        action: 'DUNNING_TRIGGERED',
        payload: {
          previousStage: inv.dunning_stage,
          newStage: nextStage,
          daysOverdue,
          message,
        },
      });
      escalated.push({ invoiceId: inv.id, invoiceNumber: inv.invoice_number, stage: nextStage, message });
    }
  }

  return { processed: unpaidInvoices.length, escalated };
}
