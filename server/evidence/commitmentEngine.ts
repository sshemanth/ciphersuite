import type { DatabaseSync } from 'node:sqlite';
import { createId } from '../db';
import { recordAuditLog } from '../domainServices';
import {
  appendProofEvent,
  computeCommitmentStateHash,
  computeEvidenceStateHash,
  exportProofBundle,
  getEventWithMerkleProof,
  PROOF_GENESIS_HASH,
  sha256Hex,
  canonicalJson,
  type CommitmentEvidenceRecord,
  type CommitmentStateRecord,
  type ProofActor,
  type ProofBundle,
  type ProofEventRow,
} from './proofEngine';

export const COMMITMENT_STATUSES = [
  'promised',
  'in_progress',
  'kept',
  'late',
  'broken',
  'waived',
  'disputed',
] as const;

export type CommitmentStatus = (typeof COMMITMENT_STATUSES)[number];

export const EVIDENCE_TYPES = [
  'document',
  'message',
  'approval',
  'delivery_note',
  'payment',
] as const;

export type CommitmentEvidenceType = (typeof EVIDENCE_TYPES)[number];

const ALLOWED_SOURCE_TABLES = new Set([
  'crm_deals',
  'crm_contacts',
  'communications',
  'proj_projects',
  'proj_tasks',
  'fin_invoices',
  'fin_payment_transactions',
  'sup_tickets',
  'ai_proof_receipts',
  'agentes_approvals',
  'parsed_documents',
]);

export class CommitmentError extends Error {
  public statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'CommitmentError';
    this.statusCode = statusCode;
  }
}

export interface CommitmentInput {
  title: string;
  promiseStatement?: string;
  promisedByName?: string;
  promisedToName: string;
  promisedToEmail?: string;
  ownerUserId?: string;
  ownerName?: string;
  dueDate: string;
  status?: CommitmentStatus;
  accountName?: string;
  contactId?: string | null;
  dealId?: string | null;
  projectId?: string | null;
  taskId?: string | null;
  invoiceId?: string | null;
  ticketId?: string | null;
  aiExecutionId?: string | null;
  encryptedPayload?: string;
}

export interface CommitmentPatchInput {
  title?: string;
  promiseStatement?: string;
  promisedToName?: string;
  promisedToEmail?: string;
  ownerUserId?: string;
  ownerName?: string;
  dueDate?: string;
  status?: CommitmentStatus;
  accountName?: string;
  contactId?: string | null;
  dealId?: string | null;
  projectId?: string | null;
  taskId?: string | null;
  invoiceId?: string | null;
  ticketId?: string | null;
  aiExecutionId?: string | null;
  encryptedPayload?: string;
  note?: string;
}

export interface AttachEvidenceInput {
  evidenceType: CommitmentEvidenceType;
  title: string;
  summary?: string;
  sourceTable?: string;
  sourceRecordId?: string;
  contentHash?: string;
  artifactContent?: string;
}

export function getNextCommitmentChainLink(
  db: DatabaseSync,
  companyId: string,
  commitmentId: string
): { commitmentEventCount: number; commitmentPrevEventHash: string } {
  const stats = db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM proof_events
       WHERE company_id = ? AND subject_type = 'commitment' AND subject_id = ?`
    )
    .get(companyId, commitmentId) as { cnt: number };
  const prev = db
    .prepare(
      `SELECT event_hash
       FROM proof_events
       WHERE company_id = ? AND subject_type = 'commitment' AND subject_id = ?
       ORDER BY sequence_num DESC LIMIT 1`
    )
    .get(companyId, commitmentId) as { event_hash: string } | undefined;
  return {
    commitmentEventCount: Number(stats?.cnt ?? 0) + 1,
    commitmentPrevEventHash: prev?.event_hash ?? PROOF_GENESIS_HASH,
  };
}

export interface TraceStage {
  stage:
    | 'sales_promise'
    | 'project_task'
    | 'approval'
    | 'invoice'
    | 'payment'
    | 'support_outcome';
  label: string;
  present: boolean;
  status: string;
  summary: string;
  recordId: string | null;
  recordRef: string | null;
  hash: string | null;
  details: Record<string, unknown> | null;
}

function runInSavepoint<T>(db: DatabaseSync, name: string, fn: () => T): T {
  db.exec(`SAVEPOINT ${name}`);
  try {
    const result = fn();
    db.exec(`RELEASE ${name}`);
    return result;
  } catch (err) {
    db.exec(`ROLLBACK TO ${name}`);
    db.exec(`RELEASE ${name}`);
    throw err;
  }
}

function normalizeNullableId(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed ? trimmed : null;
}

function validateLinkedRecordsInTenant(
  db: DatabaseSync,
  companyId: string,
  links: {
    contactId: string | null;
    dealId: string | null;
    projectId: string | null;
    taskId: string | null;
    invoiceId: string | null;
    ticketId: string | null;
    aiExecutionId: string | null;
  }
): { inferredAccountName: string } {
  let inferredAccountName = '';

  const checks: Array<{
    id: string | null;
    table: string;
    label: string;
    accountCol?: string;
  }> = [
    { id: links.contactId, table: 'crm_contacts', label: 'contact', accountCol: 'account_name' },
    { id: links.dealId, table: 'crm_deals', label: 'deal', accountCol: 'account_name' },
    { id: links.projectId, table: 'proj_projects', label: 'project' },
    { id: links.taskId, table: 'proj_tasks', label: 'task' },
    { id: links.invoiceId, table: 'fin_invoices', label: 'invoice', accountCol: 'client_name' },
    { id: links.ticketId, table: 'sup_tickets', label: 'support ticket', accountCol: 'customer_name' },
    { id: links.aiExecutionId, table: 'ai_execution_plans', label: 'AI execution plan' },
  ];

  for (const check of checks) {
    if (!check.id) continue;
    const cols = check.accountCol ? `id, ${check.accountCol} AS acct` : 'id';
    const found = db
      .prepare(`SELECT ${cols} FROM ${check.table} WHERE id = ? AND company_id = ?`)
      .get(check.id, companyId) as { id: string; acct?: string } | undefined;
    if (!found) {
      throw new CommitmentError(404, `Linked ${check.label} was not found in your company.`);
    }
    if (!inferredAccountName && found.acct) {
      inferredAccountName = String(found.acct);
    }
  }

  return { inferredAccountName };
}

export function listCommitments(
  db: DatabaseSync,
  companyId: string,
  filters: {
    accountName?: string;
    dealId?: string;
    status?: string;
    q?: string;
  } = {}
): Array<CommitmentStateRecord & { evidence_count: number; event_count: number }> {
  const clauses = ['c.company_id = ?'];
  const args: Array<string | number> = [companyId];

  if (filters.accountName?.trim()) {
    clauses.push('lower(c.account_name) = lower(?)');
    args.push(filters.accountName.trim());
  }
  if (filters.dealId?.trim()) {
    clauses.push('c.deal_id = ?');
    args.push(filters.dealId.trim());
  }
  if (filters.status?.trim()) {
    clauses.push('c.status = ?');
    args.push(filters.status.trim());
  }

  const rows = db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM commitment_evidence ce WHERE ce.commitment_id = c.id AND ce.company_id = c.company_id) AS evidence_count,
              (SELECT COUNT(*) FROM proof_events pe WHERE pe.subject_type = 'commitment' AND pe.subject_id = c.id AND pe.company_id = c.company_id) AS event_count
       FROM commitments c
       WHERE ${clauses.join(' AND ')}
       ORDER BY c.created_at DESC, c.id DESC`
    )
    .all(...args) as unknown as Array<CommitmentStateRecord & { evidence_count: number; event_count: number }>;

  const q = filters.q?.trim().toLowerCase() ?? '';
  if (!q) return rows;

  return rows.filter((row) =>
    [
      row.title,
      row.promise_statement,
      row.account_name,
      row.promised_to_name,
      row.owner_name,
      row.status,
      row.id,
    ].some((val) => String(val ?? '').toLowerCase().includes(q))
  );
}

export function getCommitmentDetail(
  db: DatabaseSync,
  companyId: string,
  commitmentId: string
): {
  commitment: CommitmentStateRecord;
  evidence: CommitmentEvidenceRecord[];
  events: Array<{
    event: ProofEventRow;
    payload: Record<string, unknown> | null;
    checkpointId: string;
    merkleRoot: string | null;
    merkleProof: ReturnType<typeof getEventWithMerkleProof> extends infer R
      ? R extends { merkleProof: infer M }
        ? M
        : never
      : never;
  }>;
  trace: TraceStage[];
  proofBundle: ProofBundle;
} | null {
  const commitment = db
    .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
    .get(commitmentId, companyId) as unknown as CommitmentStateRecord | undefined;

  if (!commitment) return null;

  const evidence = db
    .prepare(
      'SELECT * FROM commitment_evidence WHERE commitment_id = ? AND company_id = ? ORDER BY created_at ASC'
    )
    .all(commitmentId, companyId) as unknown as CommitmentEvidenceRecord[];

  const rawEvents = db
    .prepare(
      `SELECT id FROM proof_events
       WHERE company_id = ? AND subject_type = 'commitment' AND subject_id = ?
       ORDER BY sequence_num ASC`
    )
    .all(companyId, commitmentId) as Array<{ id: string }>;

  const events = rawEvents
    .map((item) => getEventWithMerkleProof(db, companyId, item.id))
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .map((item) => ({
      event: item.event,
      payload: item.payload,
      checkpointId: item.event.checkpoint_id,
      merkleRoot: item.checkpoint?.merkle_root ?? null,
      merkleProof: item.merkleProof,
    }));

  const trace = buildDealToCashTrace(db, companyId, commitment, evidence);
  const proofBundle = exportProofBundle(db, companyId, commitmentId);

  return {
    commitment,
    evidence,
    events,
    trace,
    proofBundle,
  };
}

export function createCommitment(
  db: DatabaseSync,
  companyId: string,
  actor: ProofActor,
  input: CommitmentInput,
  options: {
    id?: string;
    createdAt?: string;
    ipAddress?: string;
    skipAuditLog?: boolean;
  } = {}
): { commitment: CommitmentStateRecord; event: ProofEventRow } {
  const title = String(input.title ?? '').trim();
  const promisedToName = String(input.promisedToName ?? '').trim();
  const dueDate = String(input.dueDate ?? '').trim();

  if (!title) throw new CommitmentError(400, 'Commitment title is required.');
  if (!promisedToName) throw new CommitmentError(400, 'Recipient name (promisedToName) is required.');
  if (!dueDate) throw new CommitmentError(400, 'Due date is required.');

  const status = input.status ?? 'promised';
  if (!COMMITMENT_STATUSES.includes(status)) {
    throw new CommitmentError(400, `Invalid commitment status "${status}".`);
  }
  if (
    (status === 'waived' || status === 'broken' || status === 'kept' || status === 'disputed') &&
    actor.role !== 'admin' &&
    actor.role !== 'manager'
  ) {
    throw new CommitmentError(
      403,
      'Manager or Administrator role is required to create a commitment in waived, broken, kept, or disputed status.'
    );
  }

  const links = {
    contactId: normalizeNullableId(input.contactId),
    dealId: normalizeNullableId(input.dealId),
    projectId: normalizeNullableId(input.projectId),
    taskId: normalizeNullableId(input.taskId),
    invoiceId: normalizeNullableId(input.invoiceId),
    ticketId: normalizeNullableId(input.ticketId),
    aiExecutionId: normalizeNullableId(input.aiExecutionId),
  };

  return runInSavepoint(db, 'sp_commit_create', () => {
    const { inferredAccountName } = validateLinkedRecordsInTenant(db, companyId, links);
    const id = options.id || createId('cmt');
    const now = options.createdAt || new Date().toISOString();
    const accountName = String(input.accountName ?? '').trim() || inferredAccountName;
    const ownerName = String(input.ownerName ?? '').trim() || actor.name;
    const ownerUserId = String(input.ownerUserId ?? '').trim() || actor.userId;
    const promisedByName = String(input.promisedByName ?? '').trim() || actor.name;

    const encryptedPayload = String(input.encryptedPayload ?? '').trim();
    const rawStatement = String(input.promiseStatement ?? '').trim();
    const activeByok = db
      .prepare(
        `SELECT id FROM tenant_keys
         WHERE company_id = ?
           AND key_purpose IN ('byok_encryption_rsa', 'byok_encryption_x25519')
           AND status = 'active'
         LIMIT 1`
      )
      .get(companyId);

    if (
      activeByok &&
      rawStatement &&
      rawStatement !== '[BYOK_ENCRYPTED]' &&
      !encryptedPayload.startsWith('v1:byok:')
    ) {
      throw new CommitmentError(
        400,
        'BYOK mode is active: sensitive promiseStatement must be encrypted in the browser (v1:byok:) before sending.'
      );
    }

    const storedPromiseStatement = encryptedPayload.startsWith('v1:byok:')
      ? '[BYOK_ENCRYPTED]'
      : rawStatement;

    db.prepare(
      `INSERT INTO commitments (
        id, company_id, title, promise_statement, promised_by_user_id, promised_by_name,
        promised_to_name, promised_to_email, owner_user_id, owner_name, due_date, status,
        account_name, contact_id, deal_id, project_id, task_id, invoice_id, ticket_id,
        ai_execution_id, waived_reason, disputed_reason, latest_event_id, latest_event_hash,
        encrypted_payload, updated_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', '', '', ?, ?, ?)`
    ).run(
      id,
      companyId,
      title,
      storedPromiseStatement,
      actor.userId,
      promisedByName,
      promisedToName,
      String(input.promisedToEmail ?? '').trim(),
      ownerUserId,
      ownerName,
      dueDate,
      status,
      accountName,
      links.contactId,
      links.dealId,
      links.projectId,
      links.taskId,
      links.invoiceId,
      links.ticketId,
      links.aiExecutionId,
      encryptedPayload,
      now,
      now
    );

    const row = db
      .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
      .get(id, companyId) as unknown as CommitmentStateRecord;

    const stateHash = computeCommitmentStateHash(row);
    const { commitmentEventCount, commitmentPrevEventHash } = getNextCommitmentChainLink(
      db,
      companyId,
      id
    );
    const { event } = appendProofEvent(db, {
      companyId,
      eventType: 'commitment.created',
      subjectType: 'commitment',
      subjectId: id,
      actor,
      createdAt: now,
      payload: {
        action: 'created',
        commitment_event_count: commitmentEventCount,
        commitment_id: id,
        commitment_prev_event_hash: commitmentPrevEventHash,
        status: row.status,
        title: row.title,
        promised_by_name: row.promised_by_name,
        promised_to_name: row.promised_to_name,
        owner_name: row.owner_name,
        due_date: row.due_date,
        account_name: row.account_name,
        links: {
          contact_id: row.contact_id,
          deal_id: row.deal_id,
          project_id: row.project_id,
          task_id: row.task_id,
          invoice_id: row.invoice_id,
          ticket_id: row.ticket_id,
          ai_execution_id: row.ai_execution_id,
        },
        state_hash: stateHash,
      },
    });

    db.prepare(
      'UPDATE commitments SET latest_event_id = ?, latest_event_hash = ? WHERE id = ? AND company_id = ?'
    ).run(event.id, event.event_hash, id, companyId);

    if (!options.skipAuditLog) {
      recordAuditLog(db, {
        companyId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'commitment_created',
        moduleKey: 'crm',
        entityKey: 'commitments',
        targetId: id,
        summary: `Recorded commitment "${title}" for ${promisedToName} (due ${dueDate})`,
        ipAddress: options.ipAddress,
      });
    }

    const updated = db
      .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
      .get(id, companyId) as unknown as CommitmentStateRecord;
    return { commitment: updated, event };
  });
}

export function updateCommitment(
  db: DatabaseSync,
  companyId: string,
  actor: ProofActor,
  commitmentId: string,
  input: CommitmentPatchInput,
  options: { ipAddress?: string; createdAt?: string; skipAuditLog?: boolean } = {}
): { commitment: CommitmentStateRecord; event: ProofEventRow } {
  return runInSavepoint(db, 'sp_commit_update', () => {
    const existing = db
      .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
      .get(commitmentId, companyId) as unknown as CommitmentStateRecord | undefined;
    if (!existing) {
      throw new CommitmentError(404, 'Commitment not found in your company.');
    }

    const nextStatus = input.status ?? (existing.status as CommitmentStatus);
    if (!COMMITMENT_STATUSES.includes(nextStatus)) {
      throw new CommitmentError(400, `Invalid commitment status "${nextStatus}".`);
    }
    if (
      (nextStatus === 'waived' || nextStatus === 'broken') &&
      actor.role !== 'admin' &&
      actor.role !== 'manager'
    ) {
      throw new CommitmentError(
        403,
        'Manager or Administrator role is required to mark a commitment broken or waived.'
      );
    }

    const links = {
      contactId: input.contactId !== undefined ? normalizeNullableId(input.contactId) : existing.contact_id,
      dealId: input.dealId !== undefined ? normalizeNullableId(input.dealId) : existing.deal_id,
      projectId: input.projectId !== undefined ? normalizeNullableId(input.projectId) : existing.project_id,
      taskId: input.taskId !== undefined ? normalizeNullableId(input.taskId) : existing.task_id,
      invoiceId: input.invoiceId !== undefined ? normalizeNullableId(input.invoiceId) : existing.invoice_id,
      ticketId: input.ticketId !== undefined ? normalizeNullableId(input.ticketId) : existing.ticket_id,
      aiExecutionId:
        input.aiExecutionId !== undefined ? normalizeNullableId(input.aiExecutionId) : existing.ai_execution_id,
    };

    const { inferredAccountName } = validateLinkedRecordsInTenant(db, companyId, links);

    const nextTitle = input.title !== undefined ? String(input.title).trim() : existing.title;
    const nextPromisedTo =
      input.promisedToName !== undefined ? String(input.promisedToName).trim() : existing.promised_to_name;
    const nextDueDate = input.dueDate !== undefined ? String(input.dueDate).trim() : existing.due_date;
    if (!nextTitle || !nextPromisedTo || !nextDueDate) {
      throw new CommitmentError(400, 'Title, recipient, and due date cannot be empty.');
    }

    const now = options.createdAt || new Date().toISOString();
    const nextAccountName =
      input.accountName !== undefined
        ? String(input.accountName).trim() || inferredAccountName
        : existing.account_name || inferredAccountName;

    const nextEncryptedPayload =
      input.encryptedPayload !== undefined
        ? String(input.encryptedPayload).trim()
        : existing.encrypted_payload;
    const activeByok = db
      .prepare(
        `SELECT id FROM tenant_keys
         WHERE company_id = ?
           AND key_purpose IN ('byok_encryption_rsa', 'byok_encryption_x25519')
           AND status = 'active'
         LIMIT 1`
      )
      .get(companyId);

    const rawNextStatement =
      input.promiseStatement !== undefined
        ? String(input.promiseStatement).trim()
        : existing.promise_statement;

    if (
      activeByok &&
      input.promiseStatement !== undefined &&
      rawNextStatement &&
      rawNextStatement !== '[BYOK_ENCRYPTED]' &&
      !nextEncryptedPayload.startsWith('v1:byok:')
    ) {
      throw new CommitmentError(
        400,
        'BYOK mode is active: sensitive promiseStatement must be encrypted in the browser (v1:byok:) before sending.'
      );
    }

    const storedNextStatement = nextEncryptedPayload.startsWith('v1:byok:')
      ? '[BYOK_ENCRYPTED]'
      : rawNextStatement;

    db.prepare(
      `UPDATE commitments SET
        title = ?,
        promise_statement = ?,
        promised_to_name = ?,
        promised_to_email = ?,
        owner_user_id = ?,
        owner_name = ?,
        due_date = ?,
        status = ?,
        account_name = ?,
        contact_id = ?,
        deal_id = ?,
        project_id = ?,
        task_id = ?,
        invoice_id = ?,
        ticket_id = ?,
        ai_execution_id = ?,
        encrypted_payload = ?,
        updated_at = ?
       WHERE id = ? AND company_id = ?`
    ).run(
      nextTitle,
      storedNextStatement,
      nextPromisedTo,
      input.promisedToEmail !== undefined
        ? String(input.promisedToEmail).trim()
        : existing.promised_to_email,
      input.ownerUserId !== undefined ? String(input.ownerUserId).trim() : existing.owner_user_id,
      input.ownerName !== undefined
        ? String(input.ownerName).trim() || existing.owner_name
        : existing.owner_name,
      nextDueDate,
      nextStatus,
      nextAccountName,
      links.contactId,
      links.dealId,
      links.projectId,
      links.taskId,
      links.invoiceId,
      links.ticketId,
      links.aiExecutionId,
      nextEncryptedPayload,
      now,
      commitmentId,
      companyId
    );

    const updatedRow = db
      .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
      .get(commitmentId, companyId) as unknown as CommitmentStateRecord;

    const stateHash = computeCommitmentStateHash(updatedRow);
    const eventType =
      nextStatus !== existing.status ? 'commitment.status_changed' : 'commitment.updated';
    const { commitmentEventCount, commitmentPrevEventHash } = getNextCommitmentChainLink(
      db,
      companyId,
      commitmentId
    );
    const { event } = appendProofEvent(db, {
      companyId,
      eventType,
      subjectType: 'commitment',
      subjectId: commitmentId,
      actor,
      createdAt: now,
      payload: {
        action: nextStatus !== existing.status ? 'status_changed' : 'updated',
        commitment_event_count: commitmentEventCount,
        commitment_id: commitmentId,
        commitment_prev_event_hash: commitmentPrevEventHash,
        previous_status: existing.status,
        status: updatedRow.status,
        note: String(input.note ?? '').trim(),
        links: {
          contact_id: updatedRow.contact_id,
          deal_id: updatedRow.deal_id,
          project_id: updatedRow.project_id,
          task_id: updatedRow.task_id,
          invoice_id: updatedRow.invoice_id,
          ticket_id: updatedRow.ticket_id,
          ai_execution_id: updatedRow.ai_execution_id,
        },
        state_hash: stateHash,
      },
    });

    db.prepare(
      'UPDATE commitments SET latest_event_id = ?, latest_event_hash = ? WHERE id = ? AND company_id = ?'
    ).run(event.id, event.event_hash, commitmentId, companyId);

    if (!options.skipAuditLog) {
      recordAuditLog(db, {
        companyId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'commitment_updated',
        moduleKey: 'crm',
        entityKey: 'commitments',
        targetId: commitmentId,
        summary: `Updated commitment "${updatedRow.title}" (${existing.status} -> ${updatedRow.status})`,
        ipAddress: options.ipAddress,
      });
    }

    const finalRow = db
      .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
      .get(commitmentId, companyId) as unknown as CommitmentStateRecord;
    return { commitment: finalRow, event };
  });
}

export function attachCommitmentEvidence(
  db: DatabaseSync,
  companyId: string,
  actor: ProofActor,
  commitmentId: string,
  input: AttachEvidenceInput,
  options: { id?: string; createdAt?: string; ipAddress?: string; skipAuditLog?: boolean } = {}
): {
  commitment: CommitmentStateRecord;
  evidence: CommitmentEvidenceRecord;
  event: ProofEventRow;
} {
  if (!EVIDENCE_TYPES.includes(input.evidenceType)) {
    throw new CommitmentError(400, `Invalid evidence type "${input.evidenceType}".`);
  }
  const title = String(input.title ?? '').trim();
  if (!title) {
    throw new CommitmentError(400, 'Evidence title is required.');
  }

  const sourceTable = String(input.sourceTable ?? '').trim();
  const sourceRecordId = String(input.sourceRecordId ?? '').trim();

  if (sourceTable && !ALLOWED_SOURCE_TABLES.has(sourceTable)) {
    throw new CommitmentError(400, `Unsupported evidence source table "${sourceTable}".`);
  }
  if (sourceRecordId && !sourceTable) {
    throw new CommitmentError(400, 'sourceTable is required when sourceRecordId is specified.');
  }

  return runInSavepoint(db, 'sp_commit_evidence', () => {
    const existing = db
      .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
      .get(commitmentId, companyId) as unknown as CommitmentStateRecord | undefined;
    if (!existing) {
      throw new CommitmentError(404, 'Commitment not found in your company.');
    }

    let sourceRecordHash = '';
    if (sourceTable && sourceRecordId) {
      const sourceFound = db
        .prepare(`SELECT * FROM ${sourceTable} WHERE id = ? AND company_id = ?`)
        .get(sourceRecordId, companyId) as Record<string, unknown> | undefined;
      if (!sourceFound) {
        throw new CommitmentError(404, `Linked evidence record not found in ${sourceTable}.`);
      }
      sourceRecordHash = sha256Hex(canonicalJson(sourceFound));
    }

    const evidenceId = options.id || createId('evd');
    const now = options.createdAt || new Date().toISOString();
    const summary = String(input.summary ?? '').trim();
    const activeByok = db
      .prepare(
        `SELECT id FROM tenant_keys
         WHERE company_id = ?
           AND key_purpose IN ('byok_encryption_rsa', 'byok_encryption_x25519')
           AND status = 'active'
         LIMIT 1`
      )
      .get(companyId);

    if (
      activeByok &&
      summary &&
      summary !== '[BYOK_ENCRYPTED]' &&
      !summary.startsWith('v1:byok:')
    ) {
      throw new CommitmentError(
        400,
        'BYOK mode is active: sensitive evidence summary must be encrypted in the browser (v1:byok:) before sending.'
      );
    }
    const computedContentHash =
      input.artifactContent !== undefined && String(input.artifactContent).length > 0
        ? sha256Hex(String(input.artifactContent))
        : sha256Hex(
            canonicalJson({
              commitment_id: commitmentId,
              evidence_type: input.evidenceType,
              ...(sourceRecordHash ? { source_record_hash: sourceRecordHash } : {}),
              source_record_id: sourceRecordId,
              source_table: sourceTable,
              summary,
              title,
            })
          );
    if (input.contentHash !== undefined && String(input.contentHash).trim() !== '') {
      const providedHash = String(input.contentHash).trim().toLowerCase();
      if (providedHash !== computedContentHash) {
        throw new CommitmentError(
          400,
          'Provided contentHash does not match the server-computed SHA-256 digest of the evidence artifact.'
        );
      }
    }
    const contentHash = computedContentHash;

    db.prepare(
      `INSERT INTO commitment_evidence (
        id, company_id, commitment_id, evidence_type, title, summary,
        source_table, source_record_id, content_hash, recorded_by_user_id,
        recorded_by_name, proof_event_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?)`
    ).run(
      evidenceId,
      companyId,
      commitmentId,
      input.evidenceType,
      title,
      summary,
      sourceTable,
      sourceRecordId,
      contentHash,
      actor.userId,
      actor.name,
      now
    );

    db.prepare('UPDATE commitments SET updated_at = ? WHERE id = ? AND company_id = ?').run(
      now,
      commitmentId,
      companyId
    );

    const updatedCommitment = db
      .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
      .get(commitmentId, companyId) as unknown as CommitmentStateRecord;
    const evidenceRow = db
      .prepare('SELECT * FROM commitment_evidence WHERE id = ? AND company_id = ?')
      .get(evidenceId, companyId) as unknown as CommitmentEvidenceRecord;

    const stateHash = computeCommitmentStateHash(updatedCommitment);
    const evidenceStateHash = computeEvidenceStateHash(evidenceRow);
    const { commitmentEventCount, commitmentPrevEventHash } = getNextCommitmentChainLink(
      db,
      companyId,
      commitmentId
    );

    const { event } = appendProofEvent(db, {
      companyId,
      eventType: 'commitment.evidence_attached',
      subjectType: 'commitment',
      subjectId: commitmentId,
      actor,
      createdAt: now,
      payload: {
        action: 'evidence_attached',
        commitment_event_count: commitmentEventCount,
        commitment_id: commitmentId,
        commitment_prev_event_hash: commitmentPrevEventHash,
        evidence_id: evidenceId,
        evidence_type: evidenceRow.evidence_type,
        title: evidenceRow.title,
        content_hash: evidenceRow.content_hash,
        source_table: evidenceRow.source_table,
        source_record_id: evidenceRow.source_record_id,
        evidence_state_hash: evidenceStateHash,
        state_hash: stateHash,
      },
    });

    db.prepare(
      'UPDATE commitment_evidence SET proof_event_id = ? WHERE id = ? AND company_id = ?'
    ).run(event.id, evidenceId, companyId);
    db.prepare(
      'UPDATE commitments SET latest_event_id = ?, latest_event_hash = ? WHERE id = ? AND company_id = ?'
    ).run(event.id, event.event_hash, commitmentId, companyId);

    if (!options.skipAuditLog) {
      recordAuditLog(db, {
        companyId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'commitment_evidence_attached',
        moduleKey: 'crm',
        entityKey: 'commitments',
        targetId: commitmentId,
        summary: `Attached ${input.evidenceType} evidence "${title}" to commitment ${commitmentId}`,
        ipAddress: options.ipAddress,
      });
    }

    const finalCommitment = db
      .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
      .get(commitmentId, companyId) as unknown as CommitmentStateRecord;
    const finalEvidence = db
      .prepare('SELECT * FROM commitment_evidence WHERE id = ? AND company_id = ?')
      .get(evidenceId, companyId) as unknown as CommitmentEvidenceRecord;

    return {
      commitment: finalCommitment,
      evidence: finalEvidence,
      event,
    };
  });
}

export function waiveCommitment(
  db: DatabaseSync,
  companyId: string,
  actor: ProofActor,
  commitmentId: string,
  reason: string,
  options: { ipAddress?: string } = {}
): { commitment: CommitmentStateRecord; event: ProofEventRow } {
  const cleanReason = String(reason ?? '').trim();
  if (!cleanReason) {
    throw new CommitmentError(400, 'A reason is required to waive a commitment.');
  }
  return runInSavepoint(db, 'sp_commit_waive', () => {
    const existing = db
      .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
      .get(commitmentId, companyId) as unknown as CommitmentStateRecord | undefined;
    if (!existing) {
      throw new CommitmentError(404, 'Commitment not found in your company.');
    }
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE commitments SET status = 'waived', waived_reason = ?, updated_at = ? WHERE id = ? AND company_id = ?`
    ).run(cleanReason, now, commitmentId, companyId);

    const updatedRow = db
      .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
      .get(commitmentId, companyId) as unknown as CommitmentStateRecord;

    const { commitmentEventCount, commitmentPrevEventHash } = getNextCommitmentChainLink(
      db,
      companyId,
      commitmentId
    );
    const { event } = appendProofEvent(db, {
      companyId,
      eventType: 'commitment.waived',
      subjectType: 'commitment',
      subjectId: commitmentId,
      actor,
      createdAt: now,
      payload: {
        action: 'waived',
        commitment_event_count: commitmentEventCount,
        commitment_id: commitmentId,
        commitment_prev_event_hash: commitmentPrevEventHash,
        previous_status: existing.status,
        status: 'waived',
        reason: cleanReason,
        state_hash: computeCommitmentStateHash(updatedRow),
      },
    });

    db.prepare(
      'UPDATE commitments SET latest_event_id = ?, latest_event_hash = ? WHERE id = ? AND company_id = ?'
    ).run(event.id, event.event_hash, commitmentId, companyId);

    recordAuditLog(db, {
      companyId,
      actorUserId: actor.userId,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'commitment_waived',
      moduleKey: 'crm',
      entityKey: 'commitments',
      targetId: commitmentId,
      summary: `Waived commitment "${updatedRow.title}": ${cleanReason}`,
      ipAddress: options.ipAddress,
    });

    const finalRow = db
      .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
      .get(commitmentId, companyId) as unknown as CommitmentStateRecord;
    return { commitment: finalRow, event };
  });
}

export function disputeCommitment(
  db: DatabaseSync,
  companyId: string,
  actor: ProofActor,
  commitmentId: string,
  reason: string,
  options: { ipAddress?: string } = {}
): { commitment: CommitmentStateRecord; event: ProofEventRow } {
  const cleanReason = String(reason ?? '').trim();
  if (!cleanReason) {
    throw new CommitmentError(400, 'A reason is required to dispute a commitment.');
  }
  return runInSavepoint(db, 'sp_commit_dispute', () => {
    const existing = db
      .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
      .get(commitmentId, companyId) as unknown as CommitmentStateRecord | undefined;
    if (!existing) {
      throw new CommitmentError(404, 'Commitment not found in your company.');
    }
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE commitments SET status = 'disputed', disputed_reason = ?, updated_at = ? WHERE id = ? AND company_id = ?`
    ).run(cleanReason, now, commitmentId, companyId);

    const updatedRow = db
      .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
      .get(commitmentId, companyId) as unknown as CommitmentStateRecord;

    const { commitmentEventCount, commitmentPrevEventHash } = getNextCommitmentChainLink(
      db,
      companyId,
      commitmentId
    );
    const { event } = appendProofEvent(db, {
      companyId,
      eventType: 'commitment.disputed',
      subjectType: 'commitment',
      subjectId: commitmentId,
      actor,
      createdAt: now,
      payload: {
        action: 'disputed',
        commitment_event_count: commitmentEventCount,
        commitment_id: commitmentId,
        commitment_prev_event_hash: commitmentPrevEventHash,
        previous_status: existing.status,
        status: 'disputed',
        reason: cleanReason,
        state_hash: computeCommitmentStateHash(updatedRow),
      },
    });

    db.prepare(
      'UPDATE commitments SET latest_event_id = ?, latest_event_hash = ? WHERE id = ? AND company_id = ?'
    ).run(event.id, event.event_hash, commitmentId, companyId);

    recordAuditLog(db, {
      companyId,
      actorUserId: actor.userId,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'commitment_disputed',
      moduleKey: 'crm',
      entityKey: 'commitments',
      targetId: commitmentId,
      summary: `Disputed commitment "${updatedRow.title}": ${cleanReason}`,
      ipAddress: options.ipAddress,
    });

    const finalRow = db
      .prepare('SELECT * FROM commitments WHERE id = ? AND company_id = ?')
      .get(commitmentId, companyId) as unknown as CommitmentStateRecord;
    return { commitment: finalRow, event };
  });
}

export function buildDealToCashTrace(
  db: DatabaseSync,
  companyId: string,
  commitment: CommitmentStateRecord,
  evidenceList?: CommitmentEvidenceRecord[]
): TraceStage[] {
  const evidence =
    evidenceList ??
    (db
      .prepare(
        'SELECT * FROM commitment_evidence WHERE commitment_id = ? AND company_id = ? ORDER BY created_at ASC'
      )
      .all(commitment.id, companyId) as unknown as CommitmentEvidenceRecord[]);

  const deal = commitment.deal_id
    ? (db
        .prepare(
          'SELECT id, title, account_name, value, stage, owner_name, close_date FROM crm_deals WHERE id = ? AND company_id = ?'
        )
        .get(commitment.deal_id, companyId) as Record<string, unknown> | undefined)
    : undefined;

  const contact = commitment.contact_id
    ? (db
        .prepare(
          'SELECT id, full_name, account_name, email FROM crm_contacts WHERE id = ? AND company_id = ?'
        )
        .get(commitment.contact_id, companyId) as Record<string, unknown> | undefined)
    : undefined;

  const task = commitment.task_id
    ? (db
        .prepare(
          'SELECT id, project_name, title, assignee_name, priority, due_date, status FROM proj_tasks WHERE id = ? AND company_id = ?'
        )
        .get(commitment.task_id, companyId) as Record<string, unknown> | undefined)
    : undefined;

  const project = commitment.project_id
    ? (db
        .prepare(
          'SELECT id, code, name, lead_name, due_date, status FROM proj_projects WHERE id = ? AND company_id = ?'
        )
        .get(commitment.project_id, companyId) as Record<string, unknown> | undefined)
    : undefined;

  const deliveryEvidence = evidence.find((e) => e.evidence_type === 'delivery_note');
  const approvalEvidence = evidence.find((e) => e.evidence_type === 'approval');

  const aiReceipt = commitment.ai_execution_id
    ? (db
        .prepare(
          'SELECT id, execution_id, status, merkle_root, verification_seal, created_at FROM ai_proof_receipts WHERE execution_id = ? AND company_id = ?'
        )
        .get(commitment.ai_execution_id, companyId) as Record<string, unknown> | undefined)
    : undefined;

  const aiPlan = commitment.ai_execution_id && !aiReceipt
    ? (db
        .prepare(
          'SELECT id, prompt, status, created_at FROM ai_execution_plans WHERE id = ? AND company_id = ?'
        )
        .get(commitment.ai_execution_id, companyId) as Record<string, unknown> | undefined)
    : undefined;

  let invoice = commitment.invoice_id
    ? (db
        .prepare(
          `SELECT id, invoice_number, client_name, net_amount, tax_amount, total_amount, currency, status, due_date, signed_pdf_hash, signature_digest
           FROM fin_invoices WHERE id = ? AND company_id = ?`
        )
        .get(commitment.invoice_id, companyId) as Record<string, unknown> | undefined)
    : undefined;

  if (!invoice && commitment.deal_id) {
    invoice = db
      .prepare(
        `SELECT id, invoice_number, client_name, net_amount, tax_amount, total_amount, currency, status, due_date, signed_pdf_hash, signature_digest
         FROM fin_invoices WHERE deal_id = ? AND company_id = ? ORDER BY created_at DESC LIMIT 1`
      )
      .get(commitment.deal_id, companyId) as Record<string, unknown> | undefined;
  }

  const paymentTx = invoice
    ? (db
        .prepare(
          `SELECT id, provider, payment_intent_id, amount, currency, status, payment_method_type, created_at
           FROM fin_payment_transactions WHERE invoice_id = ? AND company_id = ? ORDER BY created_at DESC LIMIT 1`
        )
        .get(String(invoice.id), companyId) as Record<string, unknown> | undefined)
    : undefined;
  const paymentEvidence = evidence.find((e) => e.evidence_type === 'payment');

  const ticket = commitment.ticket_id
    ? (db
        .prepare(
          'SELECT id, ticket_code, subject, customer_name, assignee_name, priority, status, created_at FROM sup_tickets WHERE id = ? AND company_id = ?'
        )
        .get(commitment.ticket_id, companyId) as Record<string, unknown> | undefined)
    : undefined;

  return [
    {
      stage: 'sales_promise',
      label: 'Sales promise',
      present: true,
      status: commitment.status,
      summary: deal
        ? `${commitment.title} · Deal "${String(deal.title)}" (${String(deal.stage)})`
        : `${commitment.title} · Promised to ${commitment.promised_to_name}`,
      recordId: commitment.id,
      recordRef: deal ? String(deal.id) : commitment.id,
      hash: commitment.latest_event_hash || null,
      details: {
        commitmentId: commitment.id,
        dueDate: commitment.due_date,
        ownerName: commitment.owner_name,
        deal: deal ?? null,
        contact: contact ?? null,
      },
    },
    {
      stage: 'project_task',
      label: 'Project delivery',
      present: Boolean(task || project || deliveryEvidence),
      status: task
        ? String(task.status)
        : project
          ? String(project.status)
          : deliveryEvidence
            ? 'delivered'
            : 'unlinked',
      summary: task
        ? `${String(task.title)} (${String(task.assignee_name)})`
        : project
          ? `${String(project.code)} · ${String(project.name)}`
          : deliveryEvidence
            ? deliveryEvidence.title
            : 'No linked project or delivery task',
      recordId: task ? String(task.id) : project ? String(project.id) : deliveryEvidence?.id ?? null,
      recordRef: task
        ? String(task.project_name)
        : project
          ? String(project.code)
          : deliveryEvidence?.source_record_id ?? null,
      hash: deliveryEvidence?.content_hash ?? null,
      details: {
        project: project ?? null,
        task: task ?? null,
        deliveryEvidence: deliveryEvidence ?? null,
      },
    },
    {
      stage: 'approval',
      label: 'Approval & policy sign-off',
      present: Boolean(aiReceipt || aiPlan || approvalEvidence),
      status: aiReceipt
        ? String(aiReceipt.status)
        : aiPlan
          ? String(aiPlan.status)
          : approvalEvidence
            ? 'approved'
            : 'unlinked',
      summary: aiReceipt
        ? `AI Receipt ${String(aiReceipt.id)} · ${String(aiReceipt.status)}`
        : aiPlan
          ? `AI Plan ${String(aiPlan.id)} · ${String(aiPlan.status)}`
          : approvalEvidence
            ? approvalEvidence.title
            : 'No linked approval or AI receipt',
      recordId: aiReceipt
        ? String(aiReceipt.id)
        : aiPlan
          ? String(aiPlan.id)
          : approvalEvidence?.id ?? null,
      recordRef: aiReceipt ? String(aiReceipt.execution_id) : approvalEvidence?.source_record_id ?? null,
      hash: aiReceipt
        ? String(aiReceipt.merkle_root)
        : approvalEvidence?.content_hash ?? null,
      details: {
        aiReceipt: aiReceipt ?? null,
        aiPlan: aiPlan ?? null,
        approvalEvidence: approvalEvidence ?? null,
      },
    },
    {
      stage: 'invoice',
      label: 'Signed invoice',
      present: Boolean(invoice),
      status: invoice ? String(invoice.status) : 'unlinked',
      summary: invoice
        ? `${String(invoice.invoice_number)} · ${String(invoice.currency || 'USD')} ${Number(invoice.total_amount || 0).toLocaleString()}`
        : 'No linked invoice',
      recordId: invoice ? String(invoice.id) : null,
      recordRef: invoice ? String(invoice.invoice_number) : null,
      hash: invoice?.signed_pdf_hash ? String(invoice.signed_pdf_hash) : null,
      details: invoice ?? null,
    },
    {
      stage: 'payment',
      label: 'Payment settlement',
      present: Boolean(paymentTx || paymentEvidence || invoice?.status === 'paid'),
      status: paymentTx
        ? String(paymentTx.status)
        : invoice?.status === 'paid'
          ? 'paid'
          : paymentEvidence
            ? 'recorded'
            : 'unsettled',
      summary: paymentTx
        ? `${String(paymentTx.provider)} · ${String(paymentTx.payment_intent_id)} (${String(paymentTx.status)})`
        : paymentEvidence
          ? paymentEvidence.title
          : invoice?.status === 'paid'
            ? `Invoice ${String(invoice.invoice_number)} marked paid`
            : 'Awaiting settlement record',
      recordId: paymentTx ? String(paymentTx.id) : paymentEvidence?.id ?? null,
      recordRef: paymentTx ? String(paymentTx.payment_intent_id) : paymentEvidence?.source_record_id ?? null,
      hash: paymentEvidence?.content_hash ?? null,
      details: {
        transaction: paymentTx ?? null,
        paymentEvidence: paymentEvidence ?? null,
      },
    },
    {
      stage: 'support_outcome',
      label: 'Support outcome',
      present: Boolean(ticket),
      status: ticket ? String(ticket.status) : 'unlinked',
      summary: ticket
        ? `${String(ticket.ticket_code)} · ${String(ticket.subject)} (${String(ticket.status)})`
        : 'No linked support ticket',
      recordId: ticket ? String(ticket.id) : null,
      recordRef: ticket ? String(ticket.ticket_code) : null,
      hash: null,
      details: ticket ?? null,
    },
  ];
}

export function seedDemoCommitments(db: DatabaseSync): void {
  if (
    process.env.NODE_ENV === 'production' &&
    !process.env.PROOF_SIGNING_MASTER_KEY &&
    !process.env.ENCRYPTION_KEY &&
    !process.env.AI_SEAL_SECRET
  ) {
    return;
  }
  const countRow = db
    .prepare('SELECT COUNT(*) AS c FROM commitments')
    .get() as { c: number };
  if (countRow.c > 0) return;

  const demoTime = '2026-11-13T10:00:00.000Z';
  const meridianActor: ProofActor = {
    userId: 'usr-demo-sales',
    name: 'Jordan Reed',
    role: 'staff',
  };
  const meridianAdmin: ProofActor = {
    userId: 'usr-demo-admin',
    name: 'Elena Rostova',
    role: 'admin',
  };

  const c1 = createCommitment(
    db,
    'comp-meridian',
    meridianActor,
    {
      title: 'Frankfurt Clearing Core 99.99% SLA & Cutover Guarantee',
      promiseStatement:
        'Deliver redundant 400G optical cross-connects, security sign-off, and Q4 clearing telemetry cutover by 2026-11-30.',
      promisedByName: 'Jordan Reed',
      promisedToName: 'Dr. Nadia Patel',
      promisedToEmail: 'n.patel@heliosclearing.com',
      ownerUserId: 'usr-demo-ops',
      ownerName: 'Marcus Vance',
      dueDate: '2026-11-30',
      status: 'in_progress',
      accountName: 'Helios Clearing House',
      contactId: 'cnt-2',
      dealId: 'deal-2',
      projectId: 'prj-1',
      taskId: 'tsk-1',
      invoiceId: 'inv-1',
      ticketId: 'tkt-2',
    },
    { id: 'cmt-1', createdAt: demoTime, skipAuditLog: true }
  );

  attachCommitmentEvidence(
    db,
    'comp-meridian',
    meridianAdmin,
    c1.commitment.id,
    {
      evidenceType: 'approval',
      title: 'Executive Architecture & SLA Sign-Off',
      summary: 'Approved redundant Frankfurt failover topology and SLA parameters prior to billing.',
    },
    { id: 'evd-1', createdAt: '2026-11-13T10:05:00.000Z', skipAuditLog: true }
  );

  attachCommitmentEvidence(
    db,
    'comp-meridian',
    meridianAdmin,
    c1.commitment.id,
    {
      evidenceType: 'document',
      title: 'Signed Clearing Telemetry Invoice INV-2026-104',
      summary: 'Issued billing record INV-2026-104 linked to Closed-Won deal deal-2.',
      sourceTable: 'fin_invoices',
      sourceRecordId: 'inv-1',
    },
    { id: 'evd-2', createdAt: '2026-11-13T10:10:00.000Z', skipAuditLog: true }
  );

  createCommitment(
    db,
    'comp-meridian',
    meridianActor,
    {
      title: 'Stockholm Gateway Latency Remediation under 50ms p99',
      promiseStatement:
        'Complete primary/secondary fiber ring reroute and validate Stockholm clearing latency stays under 50ms p99.',
      promisedByName: 'Jordan Reed',
      promisedToName: 'Henrik Lindqvist',
      promisedToEmail: 'h.lindqvist@nordicsfreight.se',
      ownerUserId: 'usr-demo-ops',
      ownerName: 'Marcus Vance',
      dueDate: '2026-11-28',
      status: 'promised',
      accountName: 'Nordics Freight AB',
      contactId: 'cnt-1',
      dealId: 'deal-1',
      invoiceId: 'inv-2',
      ticketId: 'tkt-1',
    },
    { id: 'cmt-2', createdAt: '2026-11-13T10:15:00.000Z', skipAuditLog: true }
  );

  const c3 = createCommitment(
    db,
    'comp-meridian',
    meridianAdmin,
    {
      title: 'Portline Harbor Fleet Portal Delivery & Settlement',
      promiseStatement:
        'Complete fleet telemetry portal handover and finalize settlement for INV-2026-098.',
      promisedByName: 'Elena Rostova',
      promisedToName: 'Portline Operations',
      promisedToEmail: 'ops@portline.example',
      ownerUserId: 'usr-demo-admin',
      ownerName: 'Elena Rostova',
      dueDate: '2026-10-25',
      status: 'kept',
      accountName: 'Portline Logistics BV',
      dealId: 'deal-5',
      invoiceId: 'inv-3',
    },
    { id: 'cmt-3', createdAt: '2026-11-13T10:20:00.000Z', skipAuditLog: true }
  );

  attachCommitmentEvidence(
    db,
    'comp-meridian',
    meridianAdmin,
    c3.commitment.id,
    {
      evidenceType: 'payment',
      title: 'Settlement Verified for INV-2026-098',
      summary: 'Invoice INV-2026-098 marked paid and reconciled.',
      sourceTable: 'fin_invoices',
      sourceRecordId: 'inv-3',
    },
    { id: 'evd-3', createdAt: '2026-11-13T10:25:00.000Z', skipAuditLog: true }
  );

  // Secondary Tenant Demo Commitment (strictly isolated in comp-nordic)
  createCommitment(
    db,
    'comp-nordic',
    {
      userId: 'usr-nordic-admin',
      name: 'Astrid Solberg',
      role: 'admin',
    },
    {
      title: 'Oslo Pharma Cold-Chain Vault Qualification',
      promiseStatement:
        'Deliver certified -80C vault monitoring compliance pack for Oslo Pharma.',
      promisedByName: 'Astrid Solberg',
      promisedToName: 'Oslo Pharma QA',
      promisedToEmail: 'qa@oslopharma.example',
      ownerUserId: 'usr-nordic-admin',
      ownerName: 'Astrid Solberg',
      dueDate: '2026-12-20',
      status: 'promised',
      accountName: 'Oslo Pharma',
      dealId: 'deal-nordic-1',
    },
    { id: 'cmt-nordic-1', createdAt: demoTime, skipAuditLog: true }
  );
}
