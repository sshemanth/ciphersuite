import type { Express, Request, Response, RequestHandler } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  createInvoice,
  generatePortalToken,
  verifyPortalToken,
  revokePortalToken,
  onDealClosedWon,
  createPaymentIntent,
  recordPaymentSettlement,
  verifyProviderPayment,
  processDunningWorkflow,
} from './invoicingEngine';
import { verifyInvoiceDocumentSignature, signInvoiceDocument } from './cryptoSigner';
import { verifyAuditChain, appendInvoiceAuditLog } from './auditTrail';
import { validatePoNumber, validateTaxId } from './validation';

function getIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || '127.0.0.1';
}

export function registerInvoicingRoutes(
  app: Express,
  db: DatabaseSync,
  requireAuth: RequestHandler,
  requireManagerOrAdmin: RequestHandler,
  requireFinance: RequestHandler
) {
  // ==========================================
  // INTERNAL AUTHENTICATED INVOICING APIS (Finance Entitled)
  // ==========================================

  // 1. List Invoices with enriched summary
  app.get('/api/invoicing/invoices', requireAuth, requireFinance, (req: Request, res: Response) => {
    try {
      const companyId = req.auth!.company.id;
      const rows = db
        .prepare(`
          SELECT 
            i.id,
            i.company_id,
            i.invoice_number,
            i.client_name,
            i.net_amount,
            i.tax_rate_pct,
            i.tax_amount,
            i.total_amount,
            i.due_date,
            i.status,
            i.deal_id,
            i.contact_id,
            i.po_number,
            i.tax_id_number,
            i.currency,
            i.exchange_rate,
            i.signed_pdf_hash,
            i.signature_digest,
            i.public_token,
            i.token_expires_at,
            i.dunning_stage,
            i.dunning_paused,
            i.created_at,
            i.updated_at,
            (SELECT COUNT(*) FROM fin_invoice_line_items li WHERE li.invoice_id = i.id) AS line_item_count,
            (SELECT COALESCE(SUM(amount), 0) FROM fin_payment_transactions pt WHERE pt.invoice_id = i.id AND pt.status = 'succeeded') AS amount_paid
          FROM fin_invoices i
          WHERE i.company_id = ?
          ORDER BY i.created_at DESC, i.id DESC
        `)
        .all(companyId);

      res.json({ invoices: rows });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // 2. Get Single Invoice Detail (with line items, audit logs, and payment transactions)
  app.get('/api/invoicing/invoices/:id', requireAuth, requireFinance, (req: Request, res: Response) => {
    try {
      const companyId = req.auth!.company.id;
      const invoiceId = req.params.id;

      const invoice = db
        .prepare('SELECT * FROM fin_invoices WHERE id = ? AND company_id = ?')
        .get(invoiceId, companyId) as Record<string, unknown> | undefined;

      if (!invoice) {
        res.status(404).json({ error: 'Invoice not found.' });
        return;
      }

      const lineItems = db
        .prepare('SELECT * FROM fin_invoice_line_items WHERE invoice_id = ? AND company_id = ? ORDER BY position ASC, id ASC')
        .all(invoiceId, companyId);

      const transactions = db
        .prepare('SELECT * FROM fin_payment_transactions WHERE invoice_id = ? AND company_id = ? ORDER BY created_at DESC')
        .all(invoiceId, companyId);

      const auditLogs = db
        .prepare('SELECT * FROM fin_invoice_audit_logs WHERE invoice_id = ? AND company_id = ? ORDER BY sequence_number ASC')
        .all(invoiceId, companyId);

      const auditVerification = verifyAuditChain(db, invoiceId, companyId);

      res.json({
        invoice,
        lineItems,
        transactions,
        auditLogs,
        auditVerification,
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // 3. Create Enterprise-Grade Invoice
  app.post('/api/invoicing/invoices', requireAuth, requireManagerOrAdmin, (req: Request, res: Response) => {
    try {
      const companyId = req.auth!.company.id;
      const {
        clientName,
        dealId,
        contactId,
        poNumber,
        taxIdNumber,
        currency,
        exchangeRate,
        dueDate,
        lineItems,
      } = req.body || {};

      if (!clientName || typeof clientName !== 'string' || !clientName.trim()) {
        res.status(400).json({ error: 'Client name is required.' });
        return;
      }

      if (!dueDate || typeof dueDate !== 'string') {
        res.status(400).json({ error: 'Due date is required (YYYY-MM-DD).' });
        return;
      }

      if (poNumber && !validatePoNumber(String(poNumber))) {
        res.status(400).json({ error: 'Invalid PO number format. Must be alphanumeric (e.g. PO-2026-001).' });
        return;
      }

      if (taxIdNumber) {
        const taxVal = validateTaxId(String(taxIdNumber));
        if (!taxVal.valid) {
          res.status(400).json({ error: taxVal.message || 'Invalid Tax ID / ABN / VAT number.' });
          return;
        }
      }

      if (!Array.isArray(lineItems) || lineItems.length === 0) {
        res.status(400).json({ error: 'At least one line item is required.' });
        return;
      }

      const invoice = createInvoice(db, {
        companyId,
        clientName: clientName.trim(),
        dealId,
        contactId,
        poNumber: poNumber ? String(poNumber).trim() : undefined,
        taxIdNumber: taxIdNumber ? String(taxIdNumber).trim() : undefined,
        currency: currency ? String(currency).trim() : undefined,
        exchangeRate: exchangeRate ? Number(exchangeRate) : undefined,
        dueDate: String(dueDate).trim(),
        actorUserId: req.auth!.user.id,
        ipAddress: getIp(req),
        userAgent: req.headers['user-agent'],
        lineItems,
      });

      res.status(201).json({ invoice });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // 4. Verify Digital Signature
  app.get('/api/invoicing/invoices/:id/verify-signature', requireAuth, (req: Request, res: Response) => {
    try {
      const companyId = req.auth!.company.id;
      const invoiceId = req.params.id;

      const invoice = db
        .prepare('SELECT * FROM fin_invoices WHERE id = ? AND company_id = ?')
        .get(invoiceId, companyId) as Record<string, unknown> | undefined;

      if (!invoice) {
        res.status(404).json({ error: 'Invoice not found.' });
        return;
      }

      const lineItems = db
        .prepare('SELECT description, quantity, unit_price AS unitPrice, tax_rate_pct AS taxRatePct, line_total AS lineTotal FROM fin_invoice_line_items WHERE invoice_id = ? AND company_id = ? ORDER BY position ASC')
        .all(invoiceId, companyId) as Array<{ description: string; quantity: number; unitPrice: number; taxRatePct: number; lineTotal: number }>;

      if (!invoice.signature_digest || !invoice.signer_pubkey) {
        res.json({
          invoiceId,
          invoiceNumber: invoice.invoice_number,
          verified: false,
          signed: false,
          message: 'Invoice has not been digitally signed yet.',
        });
        return;
      }

      const verification = verifyInvoiceDocumentSignature(
        {
          invoiceNumber: String(invoice.invoice_number),
          companyId: String(invoice.company_id),
          clientName: String(invoice.client_name),
          netAmount: Number(invoice.net_amount),
          taxAmount: Number(invoice.tax_amount),
          totalAmount: Number(invoice.total_amount),
          currency: String(invoice.currency || 'USD'),
          dueDate: String(invoice.due_date),
          poNumber: invoice.po_number ? String(invoice.po_number) : undefined,
          lineItems,
        },
        String(invoice.signature_digest),
        invoice.signer_pubkey ? String(invoice.signer_pubkey) : undefined
      );

      res.json({
        invoiceId,
        invoiceNumber: invoice.invoice_number,
        verified: verification.verified,
        signed: true,
        verification,
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // 4b. Explicit Digital Signing Endpoint (POST - mutates DB safely with audit trail)
  app.post('/api/invoicing/invoices/:id/sign', requireAuth, requireFinance, (req: Request, res: Response) => {
    try {
      const companyId = req.auth!.company.id;
      const invoiceId = req.params.id;

      const invoice = db
        .prepare('SELECT * FROM fin_invoices WHERE id = ? AND company_id = ?')
        .get(invoiceId, companyId) as Record<string, unknown> | undefined;

      if (!invoice) {
        res.status(404).json({ error: 'Invoice not found.' });
        return;
      }

      const lineItems = db
        .prepare('SELECT description, quantity, unit_price AS unitPrice, tax_rate_pct AS taxRatePct, line_total AS lineTotal FROM fin_invoice_line_items WHERE invoice_id = ? AND company_id = ? ORDER BY position ASC')
        .all(invoiceId, companyId) as Array<{ description: string; quantity: number; unitPrice: number; taxRatePct: number; lineTotal: number }>;

      const signature = signInvoiceDocument({
        invoiceNumber: String(invoice.invoice_number),
        companyId: String(invoice.company_id),
        clientName: String(invoice.client_name),
        netAmount: Number(invoice.net_amount),
        taxAmount: Number(invoice.tax_amount),
        totalAmount: Number(invoice.total_amount),
        currency: String(invoice.currency || 'USD'),
        dueDate: String(invoice.due_date),
        poNumber: invoice.po_number ? String(invoice.po_number) : undefined,
        lineItems,
      });

      db.prepare('UPDATE fin_invoices SET signed_pdf_hash = ?, signature_digest = ?, signer_pubkey = ? WHERE id = ? AND company_id = ?').run(
        signature.documentHash,
        signature.signatureDigest,
        signature.publicKey,
        invoiceId,
        companyId
      );

      appendInvoiceAuditLog(db, {
        invoiceId,
        companyId,
        actorUserId: req.auth!.user.id,
        action: 'ISSUED',
        payload: {
          signedAt: new Date().toISOString(),
          documentHash: signature.documentHash,
        },
      });

      res.json({ success: true, signature });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // 5. Verify Cryptographic Audit Chain
  app.get('/api/invoicing/invoices/:id/verify-audit', requireAuth, (req: Request, res: Response) => {
    try {
      const companyId = req.auth!.company.id;
      const invoiceId = req.params.id;

      const result = verifyAuditChain(db, invoiceId, companyId);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // 6. Download Peppol UBL 2.1 XML
  app.get('/api/invoicing/invoices/:id/ubl', requireAuth, (req: Request, res: Response) => {
    try {
      const companyId = req.auth!.company.id;
      const invoiceId = req.params.id;

      const invoice = db
        .prepare('SELECT invoice_number, ubl_xml FROM fin_invoices WHERE id = ? AND company_id = ?')
        .get(invoiceId, companyId) as { invoice_number: string; ubl_xml: string } | undefined;

      if (!invoice || !invoice.ubl_xml) {
        res.status(404).json({ error: 'UBL document not found for this invoice.' });
        return;
      }

      appendInvoiceAuditLog(db, {
        invoiceId,
        companyId,
        actorUserId: req.auth!.user.id,
        action: 'DOWNLOADED',
        ipAddress: getIp(req),
        payload: { documentType: 'UBL_2.1_XML' },
      });

      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${invoice.invoice_number}-peppol.xml"`);
      res.send(invoice.ubl_xml);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // 7. Settle Payment
  app.post('/api/invoicing/invoices/:id/pay', requireAuth, requireFinance, (req: Request, res: Response) => {
    try {
      const companyId = req.auth!.company.id;
      const invoiceId = req.params.id;
      const { paymentIntentId, paymentMethodType } = req.body || {};

      const result = recordPaymentSettlement(db, {
        invoiceId,
        companyId,
        paymentIntentId,
        paymentMethodType: paymentMethodType || 'manual_settlement',
        actorUserId: req.auth!.user.id,
        ipAddress: getIp(req),
      });

      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // 8. Create Payment Intent (PCI-DSS compliant, returns client secret token)
  app.post('/api/invoicing/invoices/:id/payment-intent', requireAuth, requireFinance, (req: Request, res: Response) => {
    try {
      const companyId = req.auth!.company.id;
      const invoiceId = req.params.id;
      const { provider } = req.body || {};

      const intent = createPaymentIntent(db, invoiceId, companyId, provider || 'stripe');
      res.json(intent);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // 9. Void Invoice
  app.post('/api/invoicing/invoices/:id/void', requireAuth, requireManagerOrAdmin, (req: Request, res: Response) => {
    try {
      const companyId = req.auth!.company.id;
      const invoiceId = req.params.id;
      const { reason } = req.body || {};

      const invoice = db
        .prepare('SELECT id, status FROM fin_invoices WHERE id = ? AND company_id = ?')
        .get(invoiceId, companyId) as { id: string; status: string } | undefined;

      if (!invoice) {
        res.status(404).json({ error: 'Invoice not found.' });
        return;
      }

      if (invoice.status === 'paid') {
        res.status(400).json({ error: 'Cannot void an already settled/paid invoice.' });
        return;
      }

      db.prepare(`
        UPDATE fin_invoices 
        SET status = 'void', dunning_paused = 1, updated_at = ?
        WHERE id = ? AND company_id = ?
      `).run(new Date().toISOString(), invoiceId, companyId);

      appendInvoiceAuditLog(db, {
        invoiceId,
        companyId,
        actorUserId: req.auth!.user.id,
        action: 'VOIDED',
        ipAddress: getIp(req),
        payload: { reason: reason || 'Voided by administrator' },
      });

      res.json({ success: true, invoiceId, status: 'void' });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // 10. Manual Quote-to-Invoice Conversion from Deal
  app.post('/api/invoicing/from-deal/:dealId', requireAuth, requireManagerOrAdmin, (req: Request, res: Response) => {
    try {
      const companyId = req.auth!.company.id;
      const dealId = req.params.dealId;

      const result = onDealClosedWon(db, dealId, companyId, req.auth!.user.id);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // 11. Run Dunning Evaluation
  app.post('/api/invoicing/dunning/run', requireAuth, requireManagerOrAdmin, (req: Request, res: Response) => {
    try {
      const companyId = req.auth!.company.id;
      const result = processDunningWorkflow(db, companyId);
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // 12. Generate / Retrieve Portal Share Link (supports both POST and GET)
  const handleShareLink = (req: Request, res: Response) => {
    try {
      const companyId = req.auth!.company.id;
      const invoiceId = req.params.id;

      const invoice = db
        .prepare('SELECT id, public_token, token_expires_at FROM fin_invoices WHERE id = ? AND company_id = ?')
        .get(invoiceId, companyId) as { id: string; public_token?: string; token_expires_at?: string } | undefined;

      if (!invoice) {
        res.status(404).json({ error: 'Invoice not found.' });
        return;
      }

      let token = invoice.public_token;
      let expiresAt = invoice.token_expires_at;

      const verification = token ? verifyPortalToken(token, db) : { valid: false, expired: true };
      if (!token || !verification.valid || verification.expired) {
        const generated = generatePortalToken(invoiceId, companyId);
        token = generated.token;
        expiresAt = generated.expiresAt;
        db.prepare(
          'UPDATE fin_invoices SET public_token = ?, token_expires_at = ?, token_shared_by = ? WHERE id = ? AND company_id = ?'
        ).run(token, expiresAt, req.auth!.user.id, invoiceId, companyId);
      }

      res.json({ token, expiresAt, url: `/portal/invoice/${token}` });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  };

  app.post('/api/invoicing/invoices/:id/share-link', requireAuth, requireFinance, handleShareLink);
  app.get('/api/invoicing/invoices/:id/share-link', requireAuth, requireFinance, handleShareLink);

  // ==========================================
  // PUBLIC CLIENT PORTAL APIS (HMAC Tokenized)
  // ==========================================

  // Public 1. Fetch Invoice by Client Portal Token
  app.get('/api/portal/invoices/:token', (req: Request, res: Response) => {
    try {
      const token = req.params.token;
      const tokenVerification = verifyPortalToken(token, db);

      if (!tokenVerification.valid || !tokenVerification.invoiceId || !tokenVerification.companyId) {
        if (tokenVerification.expired) {
          res.status(401).json({ error: 'Client portal access link has expired. Please request a new link from billing.' });
          return;
        }
        res.status(403).json({ error: 'Invalid or forged client portal security token.' });
        return;
      }

      const invoiceId = tokenVerification.invoiceId;
      const companyId = tokenVerification.companyId;

      const invoice = db
        .prepare(`
          SELECT 
            id, invoice_number, client_name, net_amount, tax_rate_pct, tax_amount, total_amount, due_date, status,
            po_number, tax_id_number, currency, exchange_rate, signed_pdf_hash, signature_digest, created_at
          FROM fin_invoices 
          WHERE id = ? AND company_id = ?
        `)
        .get(invoiceId, companyId) as Record<string, unknown> | undefined;

      if (!invoice) {
        res.status(404).json({ error: 'Invoice not found.' });
        return;
      }

      const company = db
        .prepare('SELECT name, currency FROM companies WHERE id = ?')
        .get(companyId) as { name: string; currency: string } | undefined;

      const lineItems = db
        .prepare('SELECT id, description, quantity, unit_price AS unitPrice, tax_rate_pct AS taxRatePct, line_total AS lineTotal FROM fin_invoice_line_items WHERE invoice_id = ? AND company_id = ? ORDER BY position ASC')
        .all(invoiceId, companyId);

      const transactions = db
        .prepare('SELECT id, provider, amount, currency, status, payment_method_type, created_at FROM fin_payment_transactions WHERE invoice_id = ? AND company_id = ? ORDER BY created_at DESC')
        .all(invoiceId, companyId);

      // Append viewed audit record
      appendInvoiceAuditLog(db, {
        invoiceId,
        companyId,
        actorUserId: 'CLIENT_PORTAL',
        action: 'VIEWED',
        ipAddress: getIp(req),
        payload: { userAgent: req.headers['user-agent'] },
      });

      res.json({
        invoice,
        supplier: {
          name: company?.name || 'CipherSuite Enterprise',
          country: invoice.currency === 'AUD' ? 'Australia' : invoice.currency === 'GBP' ? 'United Kingdom' : 'United States',
        },
        lineItems,
        transactions,
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Public 2. Download Peppol UBL XML via Client Portal Token
  app.get('/api/portal/invoices/:token/ubl', (req: Request, res: Response) => {
    try {
      const token = req.params.token;
      const tokenVerification = verifyPortalToken(token, db);

      if (!tokenVerification.valid || !tokenVerification.invoiceId || !tokenVerification.companyId) {
        res.status(403).json({ error: 'Invalid or expired portal token.' });
        return;
      }

      const invoiceId = tokenVerification.invoiceId;
      const companyId = tokenVerification.companyId;

      const invoice = db
        .prepare('SELECT invoice_number, ubl_xml FROM fin_invoices WHERE id = ? AND company_id = ?')
        .get(invoiceId, companyId) as { invoice_number: string; ubl_xml: string } | undefined;

      if (!invoice || !invoice.ubl_xml) {
        res.status(404).json({ error: 'UBL document not found.' });
        return;
      }

      appendInvoiceAuditLog(db, {
        invoiceId,
        companyId,
        actorUserId: 'CLIENT_PORTAL',
        action: 'DOWNLOADED',
        ipAddress: getIp(req),
        payload: { documentType: 'UBL_2.1_XML_PORTAL' },
      });

      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${invoice.invoice_number}-peppol.xml"`);
      res.send(invoice.ubl_xml);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Public 3. Verify Signature & Integrity via Portal Token
  app.get('/api/portal/invoices/:token/verify', (req: Request, res: Response) => {
    try {
      const token = req.params.token;
      const tokenVerification = verifyPortalToken(token, db);

      if (!tokenVerification.valid || !tokenVerification.invoiceId || !tokenVerification.companyId) {
        res.status(403).json({ error: 'Invalid or expired portal token.' });
        return;
      }

      const invoiceId = tokenVerification.invoiceId;
      const companyId = tokenVerification.companyId;

      const invoice = db
        .prepare('SELECT * FROM fin_invoices WHERE id = ? AND company_id = ?')
        .get(invoiceId, companyId) as Record<string, unknown> | undefined;

      if (!invoice) {
        res.status(404).json({ error: 'Invoice not found.' });
        return;
      }

      const lineItems = db
        .prepare('SELECT description, quantity, unit_price AS unitPrice, tax_rate_pct AS taxRatePct, line_total AS lineTotal FROM fin_invoice_line_items WHERE invoice_id = ? AND company_id = ? ORDER BY position ASC')
        .all(invoiceId, companyId) as Array<{ description: string; quantity: number; unitPrice: number; taxRatePct: number; lineTotal: number }>;

      if (!invoice.signature_digest || !invoice.signer_pubkey) {
        res.json({
          verified: false,
          signed: false,
          message: 'Invoice has not been digitally signed yet.',
        });
        return;
      }

      const verification = verifyInvoiceDocumentSignature(
        {
          invoiceNumber: String(invoice.invoice_number),
          companyId: String(invoice.company_id),
          clientName: String(invoice.client_name),
          netAmount: Number(invoice.net_amount),
          taxAmount: Number(invoice.tax_amount),
          totalAmount: Number(invoice.total_amount),
          currency: String(invoice.currency || 'USD'),
          dueDate: String(invoice.due_date),
          poNumber: invoice.po_number ? String(invoice.po_number) : undefined,
          lineItems,
        },
        String(invoice.signature_digest),
        invoice.signer_pubkey ? String(invoice.signer_pubkey) : undefined
      );

      const auditCheck = verifyAuditChain(db, invoiceId, companyId);

      res.json({
        signed: true,
        verified: verification.verified && auditCheck.valid,
        signature: verification,
        auditChain: auditCheck,
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Public 4. Client Settle Payment via Portal (PCI-DSS compliant, tokenized)
  app.post('/api/portal/invoices/:token/pay', async (req: Request, res: Response) => {
    try {
      const token = req.params.token;
      const tokenVerification = verifyPortalToken(token, db);

      if (!tokenVerification.valid || !tokenVerification.invoiceId || !tokenVerification.companyId) {
        res.status(403).json({ error: 'Invalid or expired portal token.' });
        return;
      }

      const invoiceId = tokenVerification.invoiceId;
      const companyId = tokenVerification.companyId;
      const { paymentProvider, paymentIntentId } = req.body || {};

      // PCI-DSS Verification: Ensure raw card data is NEVER sent
      if (req.body?.cardNumber || req.body?.pan || req.body?.cvv || req.body?.securityCode) {
        res.status(400).json({
          error: 'PCI-DSS Violation: Raw card credentials cannot be accepted. Use a client tokenized intent.',
        });
        return;
      }

      // Settlement requires a server-created intent and a provider-confirmed payment.
      if (!paymentIntentId || typeof paymentIntentId !== 'string') {
        res.status(400).json({ error: 'A verified payment intent is required.' });
        return;
      }
      const pendingIntent = db
        .prepare(
          "SELECT 1 FROM fin_payment_transactions WHERE invoice_id = ? AND company_id = ? AND payment_intent_id = ? AND status = 'initiated'"
        )
        .get(invoiceId, companyId, paymentIntentId);
      if (!pendingIntent) {
        res.status(400).json({ error: 'Payment intent not found or not in a settleable state.' });
        return;
      }
      try {
        await verifyProviderPayment(db, invoiceId, companyId, paymentIntentId);
      } catch (verifyErr) {
        const message = (verifyErr as Error).message;
        res.status(message.includes('not configured') ? 503 : 409).json({ error: message });
        return;
      }

      const settlement = recordPaymentSettlement(db, {
        invoiceId,
        companyId,
        paymentIntentId,
        paymentMethodType: `client_portal_${paymentProvider || 'card'}`,
        actorUserId: 'CLIENT_SELF_SERVICE',
        ipAddress: getIp(req),
      });

      res.json({
        success: true,
        message: 'Payment settled successfully.',
        settlement,
      });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });
}
