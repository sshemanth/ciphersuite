import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

export type InvoiceAuditAction =
  | 'CREATED'
  | 'APPROVED'
  | 'SIGNED'
  | 'ISSUED'
  | 'SENT'
  | 'VIEWED'
  | 'DOWNLOADED'
  | 'PAYMENT_ATTEMPT'
  | 'PAID'
  | 'VOIDED'
  | 'DUNNING_TRIGGERED'
  | 'REVOKED_PORTAL_LINK'
  | 'SHARED_PORTAL_LINK';

export interface AuditRecord {
  id: string;
  invoice_id: string;
  company_id: string;
  actor_user_id: string | null;
  action: InvoiceAuditAction;
  ip_address: string;
  user_agent: string | null;
  event_payload: string;
  prev_hash: string;
  current_hash: string;
  timestamp: string;
}

export const GENESIS_HASH = '0'.repeat(64);

export function computeAuditHash(
  prevHash: string,
  invoiceId: string,
  action: string,
  actorUserId: string | null,
  eventPayload: string,
  timestamp: string
): string {
  const content = `${prevHash}|${invoiceId}|${action}|${actorUserId || 'ANONYMOUS'}|${eventPayload}|${timestamp}`;
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * Appends a tamper-proof hash-chained event to the invoice audit trail
 */
export function appendInvoiceAuditLog(
  db: DatabaseSync,
  params: {
    invoiceId: string;
    companyId: string;
    actorUserId?: string | null;
    action: InvoiceAuditAction;
    ipAddress?: string;
    userAgent?: string | null;
    payload?: Record<string, unknown>;
  }
): AuditRecord {
  // Find the latest audit record for this invoice to obtain prev_hash
  const latest = db
    .prepare(
      'SELECT current_hash FROM fin_invoice_audit_logs WHERE invoice_id = ? AND company_id = ? ORDER BY rowid DESC LIMIT 1'
    )
    .get(params.invoiceId, params.companyId) as { current_hash: string } | undefined;

  const prevHash = latest ? latest.current_hash : GENESIS_HASH;
  const timestamp = new Date().toISOString();
  const payloadStr = JSON.stringify(params.payload || {});
  const id = `aud_${crypto.randomUUID()}`;
  const ip = params.ipAddress || '127.0.0.1';
  const ua = params.userAgent || 'CipherSuite-Core';
  const actor = params.actorUserId || null;

  const currentHash = computeAuditHash(
    prevHash,
    params.invoiceId,
    params.action,
    actor,
    payloadStr,
    timestamp
  );

  db.prepare(`
    INSERT INTO fin_invoice_audit_logs (
      id, invoice_id, company_id, actor_user_id, action, ip_address, user_agent, event_payload, prev_hash, current_hash, timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.invoiceId,
    params.companyId,
    actor,
    params.action,
    ip,
    ua,
    payloadStr,
    prevHash,
    currentHash,
    timestamp
  );

  return {
    id,
    invoice_id: params.invoiceId,
    company_id: params.companyId,
    actor_user_id: actor,
    action: params.action,
    ip_address: ip,
    user_agent: ua,
    event_payload: payloadStr,
    prev_hash: prevHash,
    current_hash: currentHash,
    timestamp,
  };
}

/**
 * Verifies the complete cryptographic SHA-256 hash chain of an invoice
 */
export function verifyAuditChain(
  db: DatabaseSync,
  invoiceId: string,
  companyId: string
): {
  valid: boolean;
  length: number;
  compromisedAt?: number;
  reason?: string;
} {
  const records = db
    .prepare(
      'SELECT * FROM fin_invoice_audit_logs WHERE invoice_id = ? AND company_id = ? ORDER BY rowid ASC'
    )
    .all(invoiceId, companyId) as unknown as AuditRecord[];

  if (records.length === 0) {
    return { valid: true, length: 0 };
  }

  let expectedPrevHash = GENESIS_HASH;

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];

    if (rec.prev_hash !== expectedPrevHash) {
      return {
        valid: false,
        length: records.length,
        compromisedAt: i,
        reason: `Broken chain link at index ${i}: prev_hash (${rec.prev_hash.slice(0, 8)}...) does not match expected (${expectedPrevHash.slice(0, 8)}...)`,
      };
    }

    const recomputed = computeAuditHash(
      rec.prev_hash,
      rec.invoice_id,
      rec.action,
      rec.actor_user_id,
      rec.event_payload,
      rec.timestamp
    );

    if (recomputed !== rec.current_hash) {
      return {
        valid: false,
        length: records.length,
        compromisedAt: i,
        reason: `Corrupted record at index ${i}: stored hash (${rec.current_hash.slice(0, 8)}...) does not match recomputed hash (${recomputed.slice(0, 8)}...)`,
      };
    }

    expectedPrevHash = rec.current_hash;
  }

  return { valid: true, length: records.length };
}
