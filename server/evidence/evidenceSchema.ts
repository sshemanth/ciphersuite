import type { DatabaseSync } from 'node:sqlite';

/**
 * Evidence-Native CRM schema migration.
 * Creates all 6 evidence tables and lookup indexes idempotently.
 * Safe to run repeatedly on both fresh and pre-existing databases.
 */
export function ensureEvidenceSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS commitments (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      promise_statement TEXT NOT NULL DEFAULT '',
      promised_by_user_id TEXT NOT NULL DEFAULT '',
      promised_by_name TEXT NOT NULL,
      promised_to_name TEXT NOT NULL,
      promised_to_email TEXT NOT NULL DEFAULT '',
      owner_user_id TEXT NOT NULL DEFAULT '',
      owner_name TEXT NOT NULL,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'promised' CHECK (status IN (
        'promised', 'in_progress', 'kept', 'late', 'broken', 'waived', 'disputed'
      )),
      account_name TEXT NOT NULL DEFAULT '',
      contact_id TEXT REFERENCES crm_contacts(id) ON DELETE SET NULL,
      deal_id TEXT REFERENCES crm_deals(id) ON DELETE SET NULL,
      project_id TEXT REFERENCES proj_projects(id) ON DELETE SET NULL,
      task_id TEXT REFERENCES proj_tasks(id) ON DELETE SET NULL,
      invoice_id TEXT REFERENCES fin_invoices(id) ON DELETE SET NULL,
      ticket_id TEXT REFERENCES sup_tickets(id) ON DELETE SET NULL,
      ai_execution_id TEXT REFERENCES ai_execution_plans(id) ON DELETE SET NULL,
      waived_reason TEXT NOT NULL DEFAULT '',
      disputed_reason TEXT NOT NULL DEFAULT '',
      latest_event_id TEXT NOT NULL DEFAULT '',
      latest_event_hash TEXT NOT NULL DEFAULT '',
      encrypted_payload TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_commitments_company_created ON commitments(company_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_commitments_company_status ON commitments(company_id, status, due_date);
    CREATE INDEX IF NOT EXISTS idx_commitments_company_account ON commitments(company_id, account_name);
    CREATE INDEX IF NOT EXISTS idx_commitments_company_deal ON commitments(company_id, deal_id);
    CREATE INDEX IF NOT EXISTS idx_commitments_company_invoice ON commitments(company_id, invoice_id);

    CREATE TABLE IF NOT EXISTS commitment_evidence (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      commitment_id TEXT NOT NULL REFERENCES commitments(id) ON DELETE CASCADE,
      evidence_type TEXT NOT NULL CHECK (evidence_type IN (
        'document', 'message', 'approval', 'delivery_note', 'payment'
      )),
      title TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      source_table TEXT NOT NULL DEFAULT '',
      source_record_id TEXT NOT NULL DEFAULT '',
      content_hash TEXT NOT NULL,
      recorded_by_user_id TEXT NOT NULL,
      recorded_by_name TEXT NOT NULL,
      proof_event_id TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_commitment_evidence_company_created ON commitment_evidence(company_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_commitment_evidence_lookup ON commitment_evidence(company_id, commitment_id, created_at);

    CREATE TABLE IF NOT EXISTS proof_events (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      sequence_num INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      subject_type TEXT NOT NULL,
      subject_id TEXT NOT NULL,
      actor_user_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      canonical_payload TEXT NOT NULL,
      payload_hash TEXT NOT NULL,
      prev_hash TEXT NOT NULL,
      event_hash TEXT NOT NULL,
      checkpoint_id TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      UNIQUE(company_id, sequence_num),
      UNIQUE(company_id, event_hash)
    );
    CREATE INDEX IF NOT EXISTS idx_proof_events_company_created ON proof_events(company_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_proof_events_company_seq ON proof_events(company_id, sequence_num);
    CREATE INDEX IF NOT EXISTS idx_proof_events_subject ON proof_events(company_id, subject_type, subject_id, sequence_num);
    CREATE INDEX IF NOT EXISTS idx_proof_events_checkpoint ON proof_events(company_id, checkpoint_id);

    CREATE TABLE IF NOT EXISTS proof_checkpoints (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      checkpoint_date TEXT NOT NULL,
      start_sequence INTEGER NOT NULL,
      end_sequence INTEGER NOT NULL,
      event_count INTEGER NOT NULL,
      first_event_hash TEXT NOT NULL,
      last_event_hash TEXT NOT NULL,
      merkle_root TEXT NOT NULL,
      key_id TEXT NOT NULL,
      public_key_pem TEXT NOT NULL,
      signature TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(company_id, checkpoint_date)
    );
    CREATE INDEX IF NOT EXISTS idx_proof_checkpoints_company_created ON proof_checkpoints(company_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_proof_checkpoints_lookup ON proof_checkpoints(company_id, checkpoint_date, end_sequence);

    CREATE TABLE IF NOT EXISTS auditor_grants (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      auditor_email TEXT NOT NULL,
      scope_json TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      granted_by_user_id TEXT NOT NULL DEFAULT '',
      expires_at TEXT NOT NULL,
      revoked_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_auditor_grants_company_created ON auditor_grants(company_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_auditor_grants_token_hash ON auditor_grants(token_hash);

    CREATE TABLE IF NOT EXISTS tenant_keys (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      key_purpose TEXT NOT NULL CHECK (key_purpose IN (
        'proof_signing_ed25519', 'byok_encryption_x25519', 'byok_encryption_rsa', 'byok_wrapped_dek'
      )),
      algorithm TEXT NOT NULL,
      public_key_pem TEXT NOT NULL,
      encrypted_private_key TEXT NOT NULL DEFAULT '',
      wrapped_dek TEXT NOT NULL DEFAULT '',
      key_fingerprint TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'rotated', 'revoked')),
      rotated_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tenant_keys_company_created ON tenant_keys(company_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_tenant_keys_lookup ON tenant_keys(company_id, key_purpose, status);
  `);

  const duplicateCheckpoints = db
    .prepare(
      `SELECT company_id, checkpoint_date
       FROM proof_checkpoints
       GROUP BY company_id, checkpoint_date
       HAVING COUNT(*) > 1`
    )
    .all() as Array<{ company_id: string; checkpoint_date: string }>;

  for (const dup of duplicateCheckpoints) {
    const keepRow = db
      .prepare(
        `SELECT id FROM proof_checkpoints
         WHERE company_id = ? AND checkpoint_date = ?
         ORDER BY end_sequence DESC, created_at DESC, rowid DESC LIMIT 1`
      )
      .get(dup.company_id, dup.checkpoint_date) as { id: string } | undefined;
    if (keepRow) {
      db.prepare(
        `UPDATE proof_events
         SET checkpoint_id = ?
         WHERE company_id = ?
           AND checkpoint_id IN (
             SELECT id FROM proof_checkpoints
             WHERE company_id = ? AND checkpoint_date = ? AND id != ?
           )`
      ).run(keepRow.id, dup.company_id, dup.company_id, dup.checkpoint_date, keepRow.id);
      db.prepare(
        'DELETE FROM proof_checkpoints WHERE company_id = ? AND checkpoint_date = ? AND id != ?'
      ).run(dup.company_id, dup.checkpoint_date, keepRow.id);
    }
  }

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_proof_checkpoints_company_date
      ON proof_checkpoints(company_id, checkpoint_date);
  `);
}
