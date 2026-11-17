import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { signInvoiceDocument } from './cryptoSigner';
import { generatePeppolUblXml } from './peppolUblSerializer';

/**
 * Enterprise Quote-to-Cash Invoicing Schema Migration
 * Backward-compatible, additive, and idempotent.
 */
export function ensureInvoicingSchema(db: DatabaseSync): void {
  // 1. Add enriched enterprise columns to fin_invoices if not already present
  const existingCols = db.prepare('PRAGMA table_info(fin_invoices)').all() as Array<{ name: string }>;
  const colNames = new Set(existingCols.map((c) => c.name));

  const addColumnIfNotExists = (col: string, definition: string) => {
    if (!colNames.has(col)) {
      db.exec(`ALTER TABLE fin_invoices ADD COLUMN ${col} ${definition}`);
      colNames.add(col);
    }
  };

  addColumnIfNotExists('deal_id', 'TEXT REFERENCES crm_deals(id) ON DELETE SET NULL');
  addColumnIfNotExists('contact_id', 'TEXT REFERENCES crm_contacts(id) ON DELETE SET NULL');
  addColumnIfNotExists('po_number', 'TEXT NOT NULL DEFAULT ""');
  addColumnIfNotExists('tax_id_number', 'TEXT NOT NULL DEFAULT ""');
  addColumnIfNotExists('currency', 'TEXT NOT NULL DEFAULT "USD"');
  addColumnIfNotExists('exchange_rate', 'REAL NOT NULL DEFAULT 1.0');
  addColumnIfNotExists('ubl_xml', 'TEXT');
  addColumnIfNotExists('signed_pdf_hash', 'TEXT');
  addColumnIfNotExists('signature_digest', 'TEXT');
  addColumnIfNotExists('signer_pubkey', 'TEXT');
  addColumnIfNotExists('public_token', 'TEXT');
  addColumnIfNotExists('token_expires_at', 'TEXT');
  addColumnIfNotExists('token_shared_by', 'TEXT');
  addColumnIfNotExists('revoked_at', 'TEXT');
  addColumnIfNotExists('dunning_stage', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfNotExists('dunning_paused', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfNotExists('created_at', 'TEXT');
  addColumnIfNotExists('updated_at', 'TEXT');

  // 2. Create Itemized Line Items Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS fin_invoice_line_items (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL REFERENCES fin_invoices(id) ON DELETE CASCADE,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES inv_products(id) ON DELETE SET NULL,
      description TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL DEFAULT 0,
      tax_rate_pct REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL DEFAULT 0,
      position INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_invoice_lines_inv ON fin_invoice_line_items(invoice_id, company_id);

    -- 3. Create Cryptographic Hash-Chained Audit Logs Table
    CREATE TABLE IF NOT EXISTS fin_invoice_audit_logs (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL REFERENCES fin_invoices(id) ON DELETE CASCADE,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      actor_user_id TEXT,
      action TEXT NOT NULL,
      ip_address TEXT NOT NULL DEFAULT '127.0.0.1',
      user_agent TEXT,
      event_payload TEXT NOT NULL,
      prev_hash TEXT NOT NULL,
      current_hash TEXT NOT NULL,
      timestamp TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_invoice_audit_inv ON fin_invoice_audit_logs(invoice_id, company_id, timestamp);

    -- 4. Create Tokenized Payment Transactions Table (Zero Raw PAN Stored)
    CREATE TABLE IF NOT EXISTS fin_payment_transactions (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL REFERENCES fin_invoices(id) ON DELETE CASCADE,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      provider TEXT NOT NULL DEFAULT 'stripe',
      payment_intent_id TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL,
      payment_method_type TEXT NOT NULL DEFAULT 'card_token',
      client_secret TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_invoice_payments_inv ON fin_payment_transactions(invoice_id, company_id);
    CREATE INDEX IF NOT EXISTS idx_invoice_payments_intent ON fin_payment_transactions(payment_intent_id);
  `);

  // 5. Backfill public_token and default line items for any existing invoices
  try {
    const unbackfilled = db
      .prepare("SELECT id, company_id, invoice_number, client_name, net_amount, tax_amount, total_amount, due_date FROM fin_invoices WHERE public_token IS NULL OR public_token = ''")
      .all() as Array<{
        id: string;
        company_id: string;
        invoice_number: string;
        client_name: string;
        net_amount: number;
        tax_amount: number;
        total_amount: number;
        due_date: string;
      }>;

    if (unbackfilled.length > 0) {
      const updateStmt = db.prepare('UPDATE fin_invoices SET public_token = ?, token_expires_at = ? WHERE id = ?');
      const lineStmt = db.prepare(`
        INSERT INTO fin_invoice_line_items (id, invoice_id, company_id, description, quantity, unit_price, tax_rate_pct, tax_amount, line_total, position)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const secret = process.env.INVOICE_PORTAL_SECRET || 'ciphersuite-portal-secret-key-salt';
      const expiresAt = new Date(Date.now() + 90 * 86400000).toISOString();

      for (const inv of unbackfilled) {
        const payload = `${inv.id}|${inv.company_id}|${expiresAt}`;
        const hmac = crypto.createHmac('sha256', secret).update(payload).digest('hex');
        const token = Buffer.from(`${payload}|${hmac}`).toString('base64url');

        updateStmt.run(token, expiresAt, inv.id);

        const checkLine = db.prepare('SELECT COUNT(*) as c FROM fin_invoice_line_items WHERE invoice_id = ?').get(inv.id) as { c: number } | undefined;
        if (!checkLine || checkLine.c === 0) {
          lineStmt.run(
            `li_${crypto.randomUUID()}`,
            inv.id,
            inv.company_id,
            `Contract Deliverables & Services (${inv.invoice_number})`,
            1,
            Number(inv.net_amount) || 1000,
            10,
            Number(inv.tax_amount) || 100,
            Number(inv.total_amount) || 1100,
            0
          );
        }
      }
    }

    // 6. Automatically sign and certify any existing invoices lacking PKI signature
    const unsignedInvoices = db
      .prepare("SELECT * FROM fin_invoices WHERE signature_digest IS NULL OR signature_digest = ''")
      .all() as Array<Record<string, unknown>>;

    if (unsignedInvoices.length > 0) {
      const signStmt = db.prepare('UPDATE fin_invoices SET signed_pdf_hash = ?, signature_digest = ?, ubl_xml = ? WHERE id = ?');
      for (const inv of unsignedInvoices) {
        const id = String(inv.id);
        const lines = db
          .prepare('SELECT description, quantity, unit_price AS unitPrice, tax_rate_pct AS taxRatePct, line_total AS lineTotal FROM fin_invoice_line_items WHERE invoice_id = ? ORDER BY position ASC')
          .all(id) as Array<{ description: string; quantity: number; unitPrice: number; taxRatePct: number; lineTotal: number }>;

        const lineItems = lines.length > 0 ? lines : [
          {
            description: `Contract Services (${inv.invoice_number})`,
            quantity: 1,
            unitPrice: Number(inv.net_amount) || 1000,
            taxRatePct: 10,
            lineTotal: Number(inv.total_amount) || 1100,
          }
        ];

        const signature = signInvoiceDocument({
          invoiceNumber: String(inv.invoice_number),
          companyId: String(inv.company_id),
          clientName: String(inv.client_name),
          netAmount: Number(inv.net_amount),
          taxAmount: Number(inv.tax_amount),
          totalAmount: Number(inv.total_amount),
          currency: String(inv.currency || 'USD'),
          dueDate: String(inv.due_date),
          poNumber: inv.po_number ? String(inv.po_number) : undefined,
          lineItems,
        });

        const ublXml = generatePeppolUblXml({
          invoiceNumber: String(inv.invoice_number),
          issueDate: String(inv.created_at ? String(inv.created_at).slice(0, 10) : new Date().toISOString().slice(0, 10)),
          dueDate: String(inv.due_date),
          currency: String(inv.currency || 'USD'),
          poNumber: inv.po_number ? String(inv.po_number) : undefined,
          supplier: {
            name: 'CipherSuite Enterprise',
            taxId: 'US-948271049',
            street: '100 Silicon Highway',
            city: 'San Francisco',
            countryCode: 'US',
          },
          customer: {
            name: String(inv.client_name),
            taxId: inv.tax_id_number ? String(inv.tax_id_number) : undefined,
          },
          lineItems: lineItems.map((l, i) => ({
            id: `li-${i + 1}`,
            description: l.description,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            taxRatePct: l.taxRatePct,
            lineTotal: l.lineTotal,
          })),
          netAmount: Number(inv.net_amount),
          taxAmount: Number(inv.tax_amount),
          totalAmount: Number(inv.total_amount),
        });

        signStmt.run(signature.documentHash, signature.signatureDigest, ublXml, id);
      }
    }

    // 7. Ensure all signed invoices have signer_pubkey recorded
    const missingPubKey = db
      .prepare("SELECT * FROM fin_invoices WHERE signer_pubkey IS NULL OR signer_pubkey = ''")
      .all() as Array<Record<string, unknown>>;
    if (missingPubKey.length > 0) {
      const updateKeyStmt = db.prepare('UPDATE fin_invoices SET signer_pubkey = ?, signature_digest = ?, signed_pdf_hash = ? WHERE id = ?');
      for (const inv of missingPubKey) {
        const id = String(inv.id);
        const lines = db
          .prepare('SELECT description, quantity, unit_price AS unitPrice, tax_rate_pct AS taxRatePct, line_total AS lineTotal FROM fin_invoice_line_items WHERE invoice_id = ? ORDER BY position ASC')
          .all(id) as Array<{ description: string; quantity: number; unitPrice: number; taxRatePct: number; lineTotal: number }>;

        const lineItems = lines.length > 0 ? lines : [
          {
            description: `Contract Services (${inv.invoice_number})`,
            quantity: 1,
            unitPrice: Number(inv.net_amount) || 1000,
            taxRatePct: 10,
            lineTotal: Number(inv.total_amount) || 1100,
          }
        ];

        const signature = signInvoiceDocument({
          invoiceNumber: String(inv.invoice_number),
          companyId: String(inv.company_id),
          clientName: String(inv.client_name),
          netAmount: Number(inv.net_amount),
          taxAmount: Number(inv.tax_amount),
          totalAmount: Number(inv.total_amount),
          currency: String(inv.currency || 'USD'),
          dueDate: String(inv.due_date),
          poNumber: inv.po_number ? String(inv.po_number) : undefined,
          lineItems,
        });

        updateKeyStmt.run(signature.publicKey, signature.signatureDigest, signature.documentHash, id);
      }
    }
  } catch (err) {
    console.error('Invoicing backfill notice:', err);
  }
}
