import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ensureInvoicingSchema } from './invoicing/invoicingSchema';
import { ensureEvidenceSchema } from './evidence/evidenceSchema';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export function openDatabase(dbPath?: string): DatabaseSync {
  const target = dbPath ?? process.env.DATABASE_PATH ?? path.resolve(process.cwd(), 'data', 'bizsuite.db');
  if (target !== ':memory:') {
    fs.mkdirSync(path.dirname(target), { recursive: true });
  }
  const db = new DatabaseSync(target);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  initializeSchema(db);
  return db;
}

export function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS companies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      industry TEXT NOT NULL DEFAULT 'Enterprise Operations',
      industry_vertical TEXT NOT NULL DEFAULT 'general',
      currency TEXT NOT NULL DEFAULT 'USD',
      terminology_map TEXT NOT NULL DEFAULT '{}',
      custom_fields_schema TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      email TEXT NOT NULL UNIQUE,
      canonical_email TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN (
        'admin',
        'manager',
        'staff',
        'broker',
        'buyer',
        'site_engineer',
        'vendor_subcontractor',
        'architect_consultant'
      )),
      allowed_modules TEXT NOT NULL,
      email_verified_at TEXT NOT NULL DEFAULT '',
      totp_secret_encrypted TEXT NOT NULL DEFAULT '',
      totp_pending_secret_encrypted TEXT NOT NULL DEFAULT '',
      totp_enabled INTEGER NOT NULL DEFAULT 0,
      totp_last_used_step INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS email_verification_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      consumed_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_email_verification_user ON email_verification_tokens(user_id, created_at);
  `);

  // Safely upgrade companies table with new vertical columns on existing databases
  const companyCols = db.prepare('PRAGMA table_info(companies)').all() as Array<{ name: string }>;
  if (!companyCols.some((c) => c.name === 'industry_vertical')) {
    db.exec("ALTER TABLE companies ADD COLUMN industry_vertical TEXT NOT NULL DEFAULT 'general';");
  }
  if (!companyCols.some((c) => c.name === 'currency')) {
    db.exec("ALTER TABLE companies ADD COLUMN currency TEXT NOT NULL DEFAULT 'USD';");
  }
  if (!companyCols.some((c) => c.name === 'terminology_map')) {
    db.exec("ALTER TABLE companies ADD COLUMN terminology_map TEXT NOT NULL DEFAULT '{}';");
  }
  if (!companyCols.some((c) => c.name === 'custom_fields_schema')) {
    db.exec("ALTER TABLE companies ADD COLUMN custom_fields_schema TEXT NOT NULL DEFAULT '{}';");
  }

  // Safely inspect users table definition and upgrade role constraint if missing 'broker'
  const userTableDef = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'")
    .get() as { sql?: string } | undefined;
  if (userTableDef?.sql && !userTableDef.sql.includes("'broker'")) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      BEGIN;
      CREATE TABLE users_migrated (
        id TEXT PRIMARY KEY,
        company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        email TEXT NOT NULL UNIQUE,
        canonical_email TEXT NOT NULL DEFAULT '',
        password_hash TEXT NOT NULL,
        full_name TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN (
          'admin',
          'manager',
          'staff',
          'broker',
          'buyer',
          'site_engineer',
          'vendor_subcontractor',
          'architect_consultant'
        )),
        allowed_modules TEXT NOT NULL,
        email_verified_at TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );
      INSERT INTO users_migrated (id, company_id, email, canonical_email, password_hash, full_name, role, allowed_modules, email_verified_at, created_at)
      SELECT id, company_id, email, lower(email), password_hash, full_name, role, allowed_modules, '', created_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_migrated RENAME TO users;
      CREATE INDEX IF NOT EXISTS idx_users_company ON users(company_id);
      COMMIT;
      PRAGMA foreign_keys = ON;
    `);
  }

  const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  if (!userCols.some((c) => c.name === 'canonical_email')) {
    db.exec("ALTER TABLE users ADD COLUMN canonical_email TEXT NOT NULL DEFAULT '';");
  }
  if (!userCols.some((c) => c.name === 'email_verified_at')) {
    db.exec("ALTER TABLE users ADD COLUMN email_verified_at TEXT NOT NULL DEFAULT '';");
  }
  if (!userCols.some((c) => c.name === 'totp_secret_encrypted')) {
    db.exec("ALTER TABLE users ADD COLUMN totp_secret_encrypted TEXT NOT NULL DEFAULT '';");
  }
  if (!userCols.some((c) => c.name === 'totp_pending_secret_encrypted')) {
    db.exec("ALTER TABLE users ADD COLUMN totp_pending_secret_encrypted TEXT NOT NULL DEFAULT '';");
  }
  if (!userCols.some((c) => c.name === 'totp_enabled')) {
    db.exec('ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0;');
  }
  if (!userCols.some((c) => c.name === 'totp_last_used_step')) {
    db.exec('ALTER TABLE users ADD COLUMN totp_last_used_step INTEGER NOT NULL DEFAULT 0;');
  }
  db.exec("UPDATE users SET canonical_email = lower(email) WHERE canonical_email = '';");
  db.exec('CREATE INDEX IF NOT EXISTS idx_users_canonical_email ON users(canonical_email);');

  // Safely upgrade legacy sessions table (plain token -> SHA-256 token_hash) if present on disk
  const sessionCols = db.prepare('PRAGMA table_info(sessions)').all() as Array<{ name: string }>;
  if (sessionCols.length > 0 && !sessionCols.some((c) => c.name === 'token_hash')) {
    db.exec('DROP TABLE sessions;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS external_identities (
      issuer TEXT NOT NULL,
      subject TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (issuer, subject),
      UNIQUE (issuer, user_id)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      ip_address TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      actor_user_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      module_key TEXT NOT NULL,
      entity_key TEXT NOT NULL DEFAULT '',
      target_id TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL,
      ip_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hr_departments (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      lead_name TEXT NOT NULL,
      budget_allocation REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS hr_employees (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      role_title TEXT NOT NULL,
      department_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      salary REAL NOT NULL DEFAULT 0,
      hired_date TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hr_leave_requests (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      employee_name TEXT NOT NULL,
      leave_type TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending'
    );

    CREATE TABLE IF NOT EXISTS crm_contacts (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      account_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      owner_name TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS crm_deals (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      account_name TEXT NOT NULL,
      value REAL NOT NULL DEFAULT 0,
      stage TEXT NOT NULL DEFAULT 'Qualified',
      owner_name TEXT NOT NULL,
      close_date TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fin_invoices (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      invoice_number TEXT NOT NULL,
      client_name TEXT NOT NULL,
      net_amount REAL NOT NULL DEFAULT 0,
      tax_rate_pct REAL NOT NULL DEFAULT 8,
      tax_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'sent'
    );

    CREATE TABLE IF NOT EXISTS fin_gst_profiles (
      company_id TEXT PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
      profile_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fin_gst_invoice_details (
      invoice_id TEXT PRIMARY KEY REFERENCES fin_invoices(id) ON DELETE CASCADE,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      details_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fin_expenses (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      expense_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending'
    );

    CREATE TABLE IF NOT EXISTS inv_products (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      sku TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      stock_qty INTEGER NOT NULL DEFAULT 0,
      reorder_level INTEGER NOT NULL DEFAULT 10,
      unit_price REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS inv_suppliers (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      contact_email TEXT NOT NULL,
      lead_time_days INTEGER NOT NULL DEFAULT 14
    );

    CREATE TABLE IF NOT EXISTS inv_stock_movements (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES inv_products(id) ON DELETE CASCADE,
      product_name TEXT NOT NULL,
      delta_qty INTEGER NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inv_purchase_orders (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      po_number TEXT NOT NULL,
      supplier_name TEXT NOT NULL,
      total_amount REAL NOT NULL DEFAULT 0,
      expected_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ordered'
    );

    CREATE TABLE IF NOT EXISTS proj_projects (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      lead_name TEXT NOT NULL,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active'
    );

    CREATE TABLE IF NOT EXISTS proj_tasks (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      project_name TEXT NOT NULL,
      title TEXT NOT NULL,
      assignee_name TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'standard',
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'todo'
    );

    CREATE TABLE IF NOT EXISTS sup_tickets (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      ticket_code TEXT NOT NULL,
      subject TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      assignee_name TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'medium',
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sup_replies (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      ticket_id TEXT NOT NULL REFERENCES sup_tickets(id) ON DELETE CASCADE,
      author_name TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rec_openings (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      department_name TEXT NOT NULL,
      location TEXT NOT NULL,
      salary_band TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open'
    );

    CREATE TABLE IF NOT EXISTS rec_candidates (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      opening_title TEXT NOT NULL,
      department_name TEXT NOT NULL,
      stage TEXT NOT NULL DEFAULT 'Screening',
      applied_date TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auto_rules (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      trigger_event TEXT NOT NULL,
      action_type TEXT NOT NULL,
      target_label TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      module_key TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contact_inquiries (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      company_name TEXT,
      phone TEXT,
      inquiry_type TEXT NOT NULL,
      message TEXT,
      amount_cents INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'USD',
      payment_status TEXT NOT NULL DEFAULT 'unpaid',
      payment_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_transactions (
      id TEXT PRIMARY KEY,
      inquiry_id TEXT REFERENCES contact_inquiries(id) ON DELETE CASCADE,
      amount_cents INTEGER NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL,
      payment_method TEXT,
      psp_reference TEXT,
      created_at TEXT NOT NULL
    );

    -- Phase 1 & 2 Blueprint Extensions: Knowledge Base, Comms, Timesheets, Client Portal, AI Core
    CREATE TABLE IF NOT EXISTS knowledge_docs (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      department TEXT NOT NULL,
      title TEXT NOT NULL,
      markdown_body TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      is_published INTEGER NOT NULL DEFAULT 1,
      updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS communications (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      tenant_id TEXT NOT NULL DEFAULT '',
      contact_id TEXT REFERENCES crm_contacts(id) ON DELETE SET NULL,
      deal_id TEXT REFERENCES crm_deals(id) ON DELETE SET NULL,
      channel TEXT NOT NULL CHECK (channel IN ('email', 'sms', 'call', 'meeting')),
      provider TEXT NOT NULL DEFAULT 'internal',
      direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
      external_message_id TEXT NOT NULL DEFAULT '',
      thread_id TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      body_text TEXT NOT NULL DEFAULT '',
      body_html TEXT NOT NULL DEFAULT '',
      sender TEXT NOT NULL DEFAULT '',
      recipient TEXT NOT NULL DEFAULT '',
      provider_message_id TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'received',
      sent_at TEXT NOT NULL DEFAULT '',
      occurred_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS identity_providers (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      provider TEXT NOT NULL CHECK (provider IN ('google', 'microsoft')),
      provider_subject_id TEXT NOT NULL,
      email TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (provider, provider_subject_id)
    );

    CREATE TABLE IF NOT EXISTS user_passkeys (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      credential_id TEXT NOT NULL UNIQUE,
      public_key TEXT NOT NULL,
      counter INTEGER NOT NULL DEFAULT 0,
      transports TEXT NOT NULL DEFAULT '[]',
      device_name TEXT NOT NULL DEFAULT 'Passkey',
      created_at TEXT NOT NULL,
      last_used_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS auth_challenges (
      id TEXT PRIMARY KEY,
      challenge TEXT NOT NULL UNIQUE,
      flow_type TEXT NOT NULL CHECK (flow_type IN ('oauth_google', 'oauth_microsoft', 'webauthn_register', 'webauthn_login', 'password_reset')),
      code_verifier TEXT NOT NULL DEFAULT '',
      nonce TEXT NOT NULL DEFAULT '',
      user_id TEXT NOT NULL DEFAULT '',
      metadata_json TEXT NOT NULL DEFAULT '{}',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS integration_connections (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL CHECK (provider IN ('gmail', 'outlook')),
      account_identifier TEXT NOT NULL,
      encrypted_access_token TEXT NOT NULL,
      encrypted_refresh_token TEXT NOT NULL DEFAULT '',
      token_expires_at TEXT NOT NULL DEFAULT '',
      webhook_subscription_id TEXT NOT NULL DEFAULT '',
      webhook_secret TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'expired', 'disconnected', 'error')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (tenant_id, provider, account_identifier)
    );

    CREATE TABLE IF NOT EXISTS tenant_spam_rules (
      company_id TEXT PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
      block_disposable INTEGER NOT NULL DEFAULT 1,
      block_plus_aliases INTEGER NOT NULL DEFAULT 1,
      require_mx_records INTEGER NOT NULL DEFAULT 1,
      filter_bulk_headers INTEGER NOT NULL DEFAULT 1,
      allowlist_domains TEXT NOT NULL DEFAULT '[]',
      blocklist_domains TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS time_entries (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      task_id TEXT REFERENCES proj_tasks(id) ON DELETE CASCADE,
      project_id TEXT REFERENCES proj_projects(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_name TEXT NOT NULL,
      hours REAL NOT NULL CHECK (hours > 0),
      hourly_rate REAL NOT NULL DEFAULT 0,
      is_billable INTEGER NOT NULL DEFAULT 1,
      description TEXT NOT NULL,
      entry_date TEXT NOT NULL,
      invoice_id TEXT REFERENCES fin_invoices(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS client_portal_tokens (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      resource_type TEXT NOT NULL CHECK (resource_type IN ('invoice', 'project', 'ticket', 'quote')),
      resource_id TEXT NOT NULL,
      client_email TEXT NOT NULL,
      permission TEXT NOT NULL DEFAULT 'read_approve',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_embeddings (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      module_name TEXT NOT NULL,
      record_id TEXT NOT NULL,
      chunk_text TEXT NOT NULL,
      embedding_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_playbooks (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      module_name TEXT NOT NULL,
      rule_text TEXT NOT NULL,
      confidence_score REAL NOT NULL DEFAULT 1.0,
      approved_by_user_id TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_audit_citations (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      prompt TEXT NOT NULL,
      response_json TEXT NOT NULL,
      cited_record_ids TEXT NOT NULL,
      model_used TEXT NOT NULL,
      verification_passed INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    -- Autonomous AI Execution Engine Tables
    CREATE TABLE IF NOT EXISTS ai_idempotency_records (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      plan_hash TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('IN_PROGRESS', 'COMPLETED', 'FAILED', 'ROLLED_BACK')),
      receipt_id TEXT,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      UNIQUE(company_id, idempotency_key)
    );

    CREATE TABLE IF NOT EXISTS ai_execution_plans (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      prompt TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('PENDING', 'VALIDATING', 'EXECUTING', 'COMPLETED', 'ROLLING_BACK', 'ROLLED_BACK', 'FAILED')),
      plan_json TEXT NOT NULL,
      error_message TEXT,
      created_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS ai_proof_receipts (
      id TEXT PRIMARY KEY,
      execution_id TEXT NOT NULL REFERENCES ai_execution_plans(id) ON DELETE CASCADE,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      actor_user_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('COMPLETED', 'ROLLED_BACK', 'FAILED')),
      prompt TEXT NOT NULL,
      merkle_root TEXT NOT NULL,
      verification_seal TEXT NOT NULL,
      receipt_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    -- Multi-Vertical Blueprint Extensions: Real Estate, Construction, Document Templates
    CREATE TABLE IF NOT EXISTS re_units (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      project_name TEXT NOT NULL,
      tower_name TEXT NOT NULL,
      floor_number INTEGER NOT NULL DEFAULT 1,
      unit_number TEXT NOT NULL,
      unit_type TEXT NOT NULL DEFAULT '3BHK',
      carpet_area_sqft REAL NOT NULL DEFAULT 0,
      base_price REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'Blocked', 'Booked', 'Sold')),
      booked_by_buyer_id TEXT DEFAULT '',
      booked_by_buyer_name TEXT NOT NULL DEFAULT '',
      broker_id TEXT DEFAULT '',
      custom_fields TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS re_broker_leads (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      broker_user_id TEXT NOT NULL,
      broker_name TEXT NOT NULL,
      lead_name TEXT NOT NULL,
      lead_email TEXT NOT NULL,
      lead_phone TEXT NOT NULL,
      interested_project TEXT NOT NULL DEFAULT '',
      unit_id TEXT DEFAULT '',
      stage TEXT NOT NULL DEFAULT 'Registered' CHECK (stage IN ('Registered', 'Site_Visit', 'Negotiation', 'Booked', 'Rejected')),
      deal_value REAL NOT NULL DEFAULT 0,
      commission_pct REAL NOT NULL DEFAULT 2.0,
      commission_amount REAL NOT NULL DEFAULT 0,
      commission_status TEXT NOT NULL DEFAULT 'Pending' CHECK (commission_status IN ('Pending', 'Approved', 'Paid')),
      custom_fields TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS re_payment_schedules (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      unit_id TEXT NOT NULL,
      unit_number TEXT NOT NULL,
      buyer_user_id TEXT NOT NULL,
      buyer_name TEXT NOT NULL,
      milestone_name TEXT NOT NULL,
      percentage REAL NOT NULL DEFAULT 10,
      amount REAL NOT NULL DEFAULT 0,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Demand_Raised', 'Paid', 'Overdue')),
      receipt_number TEXT NOT NULL DEFAULT '',
      custom_fields TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS re_snag_tickets (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      unit_id TEXT NOT NULL,
      unit_number TEXT NOT NULL,
      buyer_user_id TEXT NOT NULL,
      buyer_name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Civil',
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In_Progress', 'Resolved', 'Verified')),
      custom_fields TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS const_boq_items (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      project_name TEXT NOT NULL,
      item_code TEXT NOT NULL,
      description TEXT NOT NULL,
      uom TEXT NOT NULL DEFAULT 'CUM',
      total_estimated_qty REAL NOT NULL DEFAULT 0,
      executed_qty REAL NOT NULL DEFAULT 0,
      unit_rate REAL NOT NULL DEFAULT 0,
      site_store_stock REAL NOT NULL DEFAULT 0,
      custom_fields TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS const_dprs (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      project_name TEXT NOT NULL,
      engineer_user_id TEXT NOT NULL,
      engineer_name TEXT NOT NULL,
      report_date TEXT NOT NULL,
      weather TEXT NOT NULL DEFAULT 'Clear',
      work_summary TEXT NOT NULL,
      completed_qty REAL NOT NULL DEFAULT 0,
      boq_item_id TEXT DEFAULT '',
      skilled_labour_count INTEGER NOT NULL DEFAULT 0,
      unskilled_labour_count INTEGER NOT NULL DEFAULT 0,
      material_requested TEXT NOT NULL DEFAULT '',
      material_qty REAL NOT NULL DEFAULT 0,
      photo_urls TEXT NOT NULL DEFAULT '[]',
      custom_fields TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS const_ra_bills (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      vendor_user_id TEXT NOT NULL,
      vendor_name TEXT NOT NULL,
      po_number TEXT NOT NULL,
      project_name TEXT NOT NULL,
      bill_number TEXT NOT NULL,
      work_description TEXT NOT NULL,
      measured_qty REAL NOT NULL DEFAULT 0,
      uom TEXT NOT NULL DEFAULT 'CUM',
      gross_amount REAL NOT NULL DEFAULT 0,
      retention_pct REAL NOT NULL DEFAULT 5.0,
      net_payable REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Submitted', 'Verified', 'Approved', 'Paid', 'Rejected')),
      custom_fields TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS const_rfis (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      project_name TEXT NOT NULL,
      rfi_code TEXT NOT NULL,
      drawing_number TEXT NOT NULL,
      revision_code TEXT NOT NULL DEFAULT 'Rev-0',
      title TEXT NOT NULL,
      location_grid TEXT NOT NULL DEFAULT '',
      checklist_json TEXT NOT NULL DEFAULT '[]',
      architect_user_id TEXT DEFAULT '',
      architect_name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending_Inspection' CHECK (status IN ('Pending_Inspection', 'Approved', 'Corrections_Required', 'Rejected')),
      signoff_notes TEXT NOT NULL DEFAULT '',
      signed_off_at TEXT DEFAULT '',
      custom_fields TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS doc_templates (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      template_type TEXT NOT NULL CHECK (template_type IN ('cost_sheet', 'demand_letter', 'purchase_order', 'ra_bill')),
      name TEXT NOT NULL,
      html_template TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- Autonomous MinerU Ingestion & Agentes MCP Architecture
    CREATE TABLE IF NOT EXISTS parsed_documents (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      uploaded_by_user_id TEXT NOT NULL,
      uploaded_by_name TEXT NOT NULL,
      doc_category TEXT NOT NULL CHECK (doc_category IN ('construction_boq', 'vendor_gst_invoice', 'real_estate_agreement')),
      file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL DEFAULT 'application/pdf',
      markdown_content TEXT NOT NULL,
      extracted_tables_json TEXT NOT NULL DEFAULT '[]',
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agentes_agents (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      agent_role TEXT NOT NULL,
      owner_user_id TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      monthly_budget_usd REAL NOT NULL DEFAULT 100,
      spent_usd REAL NOT NULL DEFAULT 0,
      allowed_mcp_tools TEXT NOT NULL DEFAULT '[]',
      require_hitl_approval INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'revoked')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agentes_approvals (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      agent_id TEXT NOT NULL,
      agent_name TEXT NOT NULL,
      tool_name TEXT NOT NULL,
      tool_arguments_json TEXT NOT NULL,
      impact_summary TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK (status IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED')),
      requested_by_user_id TEXT NOT NULL,
      reviewed_by_user_id TEXT NOT NULL DEFAULT '',
      reviewed_by_name TEXT NOT NULL DEFAULT '',
      execution_result_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      reviewed_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS agentes_messages (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      channel_scope TEXT NOT NULL DEFAULT 'general',
      sender_type TEXT NOT NULL CHECK (sender_type IN ('human', 'agent')),
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      content TEXT NOT NULL,
      mcp_tool_called TEXT NOT NULL DEFAULT '',
      approval_id TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_company ON users(company_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_audit_company ON audit_logs(company_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_deals_company ON crm_deals(company_id);
    CREATE INDEX IF NOT EXISTS idx_invoices_company ON fin_invoices(company_id);
    CREATE INDEX IF NOT EXISTS idx_employees_company ON hr_employees(company_id);
    CREATE INDEX IF NOT EXISTS idx_products_company ON inv_products(company_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_company ON sup_tickets(company_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(company_id, user_id);
    CREATE INDEX IF NOT EXISTS idx_contact_inquiries_email ON contact_inquiries(email);
    CREATE INDEX IF NOT EXISTS idx_payments_inquiry ON payment_transactions(inquiry_id);
    CREATE INDEX IF NOT EXISTS idx_kdocs_company_dept ON knowledge_docs(company_id, department);
    CREATE INDEX IF NOT EXISTS idx_comms_contact ON communications(company_id, contact_id);
    CREATE INDEX IF NOT EXISTS idx_time_entries_task ON time_entries(company_id, task_id);
    CREATE INDEX IF NOT EXISTS idx_client_tokens_hash ON client_portal_tokens(token_hash);
    CREATE INDEX IF NOT EXISTS idx_ai_embeddings_company ON ai_embeddings(company_id, module_name);
    CREATE INDEX IF NOT EXISTS idx_ai_playbooks_company ON ai_playbooks(company_id, status);
    CREATE INDEX IF NOT EXISTS idx_ai_citations_audit ON ai_audit_citations(company_id, user_id);
    CREATE INDEX IF NOT EXISTS idx_ai_idempotency_key ON ai_idempotency_records(company_id, idempotency_key);
    CREATE INDEX IF NOT EXISTS idx_ai_execution_company ON ai_execution_plans(company_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_ai_proof_receipts_lookup ON ai_proof_receipts(company_id, idempotency_key);
    CREATE INDEX IF NOT EXISTS idx_ai_proof_receipts_execution ON ai_proof_receipts(execution_id);
    CREATE INDEX IF NOT EXISTS idx_re_units_company ON re_units(company_id, project_name);
    CREATE INDEX IF NOT EXISTS idx_re_broker_leads_company ON re_broker_leads(company_id, broker_user_id);
    CREATE INDEX IF NOT EXISTS idx_re_payment_schedules_company ON re_payment_schedules(company_id, buyer_user_id);
    CREATE INDEX IF NOT EXISTS idx_re_snag_tickets_company ON re_snag_tickets(company_id, buyer_user_id);
    CREATE INDEX IF NOT EXISTS idx_const_boq_items_company ON const_boq_items(company_id, project_name);
    CREATE INDEX IF NOT EXISTS idx_const_dprs_company ON const_dprs(company_id, engineer_user_id);
    CREATE INDEX IF NOT EXISTS idx_const_ra_bills_company ON const_ra_bills(company_id, vendor_user_id);
    CREATE INDEX IF NOT EXISTS idx_const_rfis_company ON const_rfis(company_id, project_name);
    CREATE INDEX IF NOT EXISTS idx_doc_templates_company ON doc_templates(company_id, template_type);
    CREATE INDEX IF NOT EXISTS idx_parsed_documents_company ON parsed_documents(company_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_agentes_agents_company ON agentes_agents(company_id, status);
    CREATE INDEX IF NOT EXISTS idx_agentes_approvals_company ON agentes_approvals(company_id, status);
    CREATE INDEX IF NOT EXISTS idx_agentes_messages_company ON agentes_messages(company_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_idp_user ON identity_providers(user_id);
    CREATE INDEX IF NOT EXISTS idx_idp_email ON identity_providers(lower(email));
    CREATE INDEX IF NOT EXISTS idx_passkeys_user ON user_passkeys(user_id);
    CREATE INDEX IF NOT EXISTS idx_integrations_tenant ON integration_connections(tenant_id, provider);
  `);

  // Safely upgrade legacy auth_challenges table to support password_reset flow_type
  try {
    const authChlDef = db
      .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='auth_challenges'")
      .get() as { sql?: string } | undefined;
    if (authChlDef?.sql && !authChlDef.sql.includes('password_reset')) {
      db.exec(`
        PRAGMA foreign_keys = OFF;
        BEGIN;
        CREATE TABLE auth_challenges_migrated (
          id TEXT PRIMARY KEY,
          challenge TEXT NOT NULL UNIQUE,
          flow_type TEXT NOT NULL CHECK (flow_type IN ('oauth_google', 'oauth_microsoft', 'webauthn_register', 'webauthn_login', 'password_reset')),
          code_verifier TEXT NOT NULL DEFAULT '',
          nonce TEXT NOT NULL DEFAULT '',
          user_id TEXT NOT NULL DEFAULT '',
          metadata_json TEXT NOT NULL DEFAULT '{}',
          expires_at TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        INSERT OR IGNORE INTO auth_challenges_migrated SELECT id, challenge, flow_type, code_verifier, nonce, user_id, metadata_json, expires_at, created_at FROM auth_challenges;
        DROP TABLE auth_challenges;
        ALTER TABLE auth_challenges_migrated RENAME TO auth_challenges;
        COMMIT;
        PRAGMA foreign_keys = ON;
      `);
    }
  } catch {
    // Non-fatal
  }

  // Safely upgrade legacy communications table if missing 'whatsapp' in CHECK constraint or new omnichannel columns
  const commsTableDef = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='communications'")
    .get() as { sql?: string } | undefined;
  if (commsTableDef?.sql && !commsTableDef.sql.includes("'whatsapp'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      db.exec(`
        BEGIN;
        CREATE TABLE communications_migrated (
          id TEXT PRIMARY KEY,
          company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
          tenant_id TEXT NOT NULL DEFAULT '',
          contact_id TEXT REFERENCES crm_contacts(id) ON DELETE SET NULL,
          deal_id TEXT REFERENCES crm_deals(id) ON DELETE SET NULL,
          channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp', 'sms', 'call', 'meeting')),
          provider TEXT NOT NULL DEFAULT 'internal',
          direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
          external_message_id TEXT NOT NULL DEFAULT '',
          thread_id TEXT NOT NULL DEFAULT '',
          subject TEXT NOT NULL DEFAULT '',
          body TEXT NOT NULL DEFAULT '',
          body_text TEXT NOT NULL DEFAULT '',
          body_html TEXT NOT NULL DEFAULT '',
          sender TEXT NOT NULL DEFAULT '',
          recipient TEXT NOT NULL DEFAULT '',
          provider_message_id TEXT DEFAULT '',
          status TEXT NOT NULL DEFAULT 'received',
          sent_at TEXT NOT NULL DEFAULT '',
          occurred_at TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT ''
        );
        INSERT INTO communications_migrated (
          id, company_id, tenant_id, contact_id, deal_id, channel, provider, direction,
          external_message_id, subject, body, body_text, sender, recipient, provider_message_id,
          status, sent_at, occurred_at, created_at
        )
        SELECT
          id, company_id, company_id, contact_id, deal_id, channel, 'internal', direction,
          COALESCE(provider_message_id, ''), subject, body, body, sender, recipient, COALESCE(provider_message_id, ''),
          CASE WHEN direction = 'outbound' THEN 'sent' ELSE 'received' END, occurred_at, occurred_at, created_at
        FROM communications;
        DROP TABLE communications;
        ALTER TABLE communications_migrated RENAME TO communications;
        CREATE INDEX IF NOT EXISTS idx_comms_contact ON communications(company_id, contact_id);
        COMMIT;
      `);
    } catch (err) {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // Ignore rollback error if transaction was not active
      }
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  } else {
    const commsCols = db.prepare('PRAGMA table_info(communications)').all() as Array<{ name: string }>;
    const requiredCommsCols: Array<[string, string]> = [
      ['tenant_id', "TEXT NOT NULL DEFAULT ''"],
      ['provider', "TEXT NOT NULL DEFAULT 'internal'"],
      ['external_message_id', "TEXT NOT NULL DEFAULT ''"],
      ['thread_id', "TEXT NOT NULL DEFAULT ''"],
      ['body_text', "TEXT NOT NULL DEFAULT ''"],
      ['body_html', "TEXT NOT NULL DEFAULT ''"],
      ['status', "TEXT NOT NULL DEFAULT 'received'"],
      ['sent_at', "TEXT NOT NULL DEFAULT ''"],
    ];
    for (const [colName, colDef] of requiredCommsCols) {
      if (!commsCols.some((c) => c.name === colName)) {
        db.exec(`ALTER TABLE communications ADD COLUMN ${colName} ${colDef};`);
      }
    }
  }
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_comms_external_dedup ON communications(company_id, provider, external_message_id) WHERE external_message_id != '';"
  );

  // Clean up any stale WhatsApp integration records
  db.exec(`
    DELETE FROM integration_connections WHERE provider = 'whatsapp';
    DELETE FROM communications WHERE provider = 'whatsapp' OR channel = 'whatsapp';
  `);

  // A mailbox may belong to one workspace. Existing duplicate rows are left in
  // place (and reported) so the operator can resolve ownership before enforcement.
  const duplicateMailboxes = db
    .prepare(
      `SELECT provider, lower(account_identifier) AS mailbox, COUNT(DISTINCT tenant_id) AS owners
       FROM integration_connections
       GROUP BY provider, lower(account_identifier)
       HAVING owners > 1`
    )
    .all() as Array<{ provider: string; mailbox: string; owners: number }>;
  if (duplicateMailboxes.length === 0) {
    db.exec(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_integration_mailbox_owner ON integration_connections(provider, lower(account_identifier));"
    );
  } else {
    console.warn(
      `[integration] ${duplicateMailboxes.length} mailbox address(es) are claimed by multiple workspaces; resolve them before inbound mail routing can resume.`
    );
  }

  // Safely upgrade agentes_agents table if missing 'revoked' status
  const agentesDef = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='agentes_agents'")
    .get() as { sql?: string } | undefined;
  if (agentesDef?.sql && !agentesDef.sql.includes("'revoked'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      db.exec(`
        BEGIN;
        CREATE TABLE agentes_agents_migrated (
          id TEXT PRIMARY KEY,
          company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          agent_role TEXT NOT NULL,
          owner_user_id TEXT NOT NULL,
          owner_name TEXT NOT NULL,
          monthly_budget_usd REAL NOT NULL DEFAULT 100,
          spent_usd REAL NOT NULL DEFAULT 0,
          allowed_mcp_tools TEXT NOT NULL DEFAULT '[]',
          require_hitl_approval INTEGER NOT NULL DEFAULT 1,
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'revoked')),
          created_at TEXT NOT NULL
        );
        INSERT INTO agentes_agents_migrated SELECT id, company_id, name, agent_role, owner_user_id, owner_name, monthly_budget_usd, spent_usd, allowed_mcp_tools, require_hitl_approval, status, created_at FROM agentes_agents;
        DROP TABLE agentes_agents;
        ALTER TABLE agentes_agents_migrated RENAME TO agentes_agents;
        CREATE INDEX IF NOT EXISTS idx_agentes_agents_company ON agentes_agents(company_id, status);
        COMMIT;
      `);
      const fkErrors = db.prepare('PRAGMA foreign_key_check(agentes_agents)').all();
      if (fkErrors.length > 0) {
        throw new Error('Foreign key check failed on agentes_agents migration');
      }
      const rebuiltDef = db
        .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='agentes_agents'")
        .get() as { sql?: string } | undefined;
      if (!rebuiltDef?.sql?.includes("'revoked'")) {
        throw new Error('agentes_agents rebuild validation failed: missing revoked status constraint');
      }
    } catch (err) {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // Ignore rollback error if transaction was not active
      }
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  // Ensure Quote-to-Cash Invoicing Schema
  ensureInvoicingSchema(db);

  // Ensure Evidence-Native CRM Schema
  ensureEvidenceSchema(db);
}
