import { DatabaseSync } from 'node:sqlite';
import { ALL_MODULE_KEYS } from '../src/config/moduleRegistry';
import type { IndustryVertical } from '../src/types/bizsuite';
import { hashPassword } from './db';
import { seedVerticalWorkspace } from './verticalService';
import { seedDemoCommitments } from './evidence/commitmentEngine';

export function seedDemoData(db: DatabaseSync): void {
  const existing = db.prepare('SELECT COUNT(*) as count FROM companies').get() as { count: number };
  if (existing.count > 0) return;

  const now = '2026-11-13T10:00:00Z';

  // Primary Demo Company: Meridian Dynamics Corp
  const companyId = 'comp-meridian';
  db.prepare(
    'INSERT INTO companies (id, name, slug, industry, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(companyId, 'Meridian Dynamics Corp', 'meridian-dynamics', 'Enterprise Systems & Logistics', now);

  const demoPassHash = hashPassword('demo-pass-2468');
  const adminId = 'usr-demo-admin';
  const salesId = 'usr-demo-sales';
  const opsId = 'usr-demo-ops';

  db.prepare(
    'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    adminId,
    companyId,
    'demo@example.com',
    demoPassHash,
    'Elena Rostova',
    'admin',
    JSON.stringify(ALL_MODULE_KEYS),
    now
  );

  db.prepare(
    'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    salesId,
    companyId,
    'sales@example.com',
    demoPassHash,
    'Jordan Reed',
    'staff',
    JSON.stringify(['crm', 'analytics', 'assistant']),
    now
  );

  db.prepare(
    'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    opsId,
    companyId,
    'ops@example.com',
    demoPassHash,
    'Marcus Vance',
    'manager',
    JSON.stringify(['inventory', 'projects', 'support', 'analytics', 'assistant']),
    now
  );

  // HR Departments & Employees
  const depts = [
    ['dept-1', 'Core Platform Infrastructure', 'Marcus Vance', 4850000],
    ['dept-2', 'Commercial & Enterprise Sales', 'Jordan Reed', 2950000],
    ['dept-3', 'Global Supply & Logistics', 'Claire Beaumont', 3600000],
    ['dept-4', 'Enterprise Risk & Security', 'Kenji Takahashi', 2400000],
  ] as const;
  for (const [id, name, lead, budget] of depts) {
    db.prepare(
      'INSERT INTO hr_departments (id, company_id, name, lead_name, budget_allocation) VALUES (?, ?, ?, ?, ?)'
    ).run(id, companyId, name, lead, budget);
  }

  const employees = [
    ['emp-1', 'Elena Rostova', 'demo@example.com', 'Chief Operating Officer', 'Core Platform Infrastructure', 'active', 265000, '2023-03-15'],
    ['emp-2', 'Marcus Vance', 'ops@example.com', 'VP Infrastructure', 'Core Platform Infrastructure', 'active', 210000, '2023-06-01'],
    ['emp-3', 'Jordan Reed', 'sales@example.com', 'Enterprise Account Executive', 'Commercial & Enterprise Sales', 'active', 165000, '2024-01-10'],
    ['emp-4', 'Claire Beaumont', 'c.beaumont@meridian.io', 'Director of Logistics', 'Global Supply & Logistics', 'active', 185000, '2024-04-22'],
    ['emp-5', 'Kenji Takahashi', 'k.takahashi@meridian.io', 'Principal Security Architect', 'Enterprise Risk & Security', 'on_leave', 198000, '2023-11-04'],
  ] as const;
  for (const [id, fullName, email, title, dept, status, salary, hiredDate] of employees) {
    db.prepare(
      'INSERT INTO hr_employees (id, company_id, full_name, email, role_title, department_name, status, salary, hired_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, companyId, fullName, email, title, dept, status, salary, hiredDate);
  }

  db.prepare(
    'INSERT INTO hr_leave_requests (id, company_id, employee_name, leave_type, start_date, end_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run('lv-1', companyId, 'Kenji Takahashi', 'Annual Leave', '2026-11-12', '2026-11-18', 'approved');
  db.prepare(
    'INSERT INTO hr_leave_requests (id, company_id, employee_name, leave_type, start_date, end_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run('lv-2', companyId, 'Claire Beaumont', 'Conference', '2026-11-24', '2026-11-26', 'pending');

  // CRM Contacts & Deals
  const contacts = [
    ['cnt-1', 'Henrik Lindqvist', 'Nordics Freight AB', 'h.lindqvist@nordicsfreight.se', '+46 8 501 2340', 'Jordan Reed'],
    ['cnt-2', 'Dr. Nadia Patel', 'Helios Clearing House', 'n.patel@heliosclearing.com', '+1 212 555 0144', 'Jordan Reed'],
    ['cnt-3', 'Sophia Chen', 'Pacific Cold-Chain Ltd', 's.chen@pacificcold.sg', '+65 6555 0182', 'Elena Rostova'],
  ] as const;
  for (const [id, name, acct, email, phone, owner] of contacts) {
    db.prepare(
      'INSERT INTO crm_contacts (id, company_id, full_name, account_name, email, phone, owner_name) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(id, companyId, name, acct, email, phone, owner);
  }

  const deals = [
    ['deal-1', 'EMEA Autonomous Routing License', 'Nordics Freight AB', 420000, 'Negotiation', 'Jordan Reed', '2026-11-28'],
    ['deal-2', 'Frankfurt Clearing Telemetry Core', 'Helios Clearing House', 680000, 'Won', 'Jordan Reed', '2026-11-05'],
    ['deal-3', 'APAC Cold-Chain Sensor Grid', 'Pacific Cold-Chain Ltd', 295000, 'Proposal', 'Elena Rostova', '2026-12-10'],
    ['deal-4', 'Zurich Settlement Node Expansion', 'Helvetia Treasury AG', 540000, 'Qualified', 'Jordan Reed', '2026-12-18'],
    ['deal-5', 'Rotterdam Harbor Fleet Portal', 'Portline Logistics BV', 185000, 'Lead', 'Jordan Reed', '2027-01-12'],
  ] as const;
  for (const [id, title, acct, val, stage, owner, closeDate] of deals) {
    db.prepare(
      'INSERT INTO crm_deals (id, company_id, title, account_name, value, stage, owner_name, close_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, companyId, title, acct, val, stage, owner, closeDate);
  }

  // Finance Invoices & Expenses
  const invoices = [
    ['inv-1', 'INV-2026-104', 'Helios Clearing House', 340000, 8, 27200, 367200, '2026-11-30', 'sent'],
    ['inv-2', 'INV-2026-101', 'Nordics Freight AB', 210000, 8, 16800, 226800, '2026-11-01', 'overdue'],
    ['inv-3', 'INV-2026-098', 'Portline Logistics BV', 185000, 8, 14800, 199800, '2026-10-25', 'paid'],
  ] as const;
  for (const [id, num, client, net, rate, tax, total, due, status] of invoices) {
    db.prepare(
      'INSERT INTO fin_invoices (id, company_id, invoice_number, client_name, net_amount, tax_rate_pct, tax_amount, total_amount, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, companyId, num, client, net, rate, tax, total, due, status);
  }

  const expenses = [
    ['exp-1', 'Frankfurt Tier-4 Colocation Power', 'Cloud & Infrastructure', 48500, '2026-11-08', 'approved'],
    ['exp-2', 'Q4 Institutional Security Audit', 'Professional Services', 32000, '2026-11-10', 'pending'],
    ['exp-3', 'Rotterdam Port Field Deployment', 'Travel & Logistics', 14200, '2026-11-11', 'reimbursed'],
  ] as const;
  for (const [id, desc, cat, amt, dt, status] of expenses) {
    db.prepare(
      'INSERT INTO fin_expenses (id, company_id, description, category, amount, expense_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(id, companyId, desc, cat, amt, dt, status);
  }

  // Inventory Products, Suppliers, Movements, POs
  const products = [
    ['prod-1', 'HW-BLADE-900', 'High-Density Compute Blade', 'Compute Hardware', 28, 12, 24500],
    ['prod-2', 'NET-OPT-400G', '400G Fiber Interconnect Transceiver', 'Networking', 14, 15, 3200],
    ['prod-3', 'SEC-KEY-F2', 'FIDO2 Enterprise Hardware Token', 'Security Custody', 420, 100, 190],
  ] as const;
  for (const [id, sku, name, cat, qty, reorder, price] of products) {
    db.prepare(
      'INSERT INTO inv_products (id, company_id, sku, name, category, stock_qty, reorder_level, unit_price) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, companyId, sku, name, cat, qty, reorder, price);
  }

  db.prepare(
    'INSERT INTO inv_suppliers (id, company_id, name, contact_email, lead_time_days) VALUES (?, ?, ?, ?, ?)'
  ).run('sup-1', companyId, 'Equinix Hardware Supply', 'orders@equinix-supply.example', 10);
  db.prepare(
    'INSERT INTO inv_suppliers (id, company_id, name, contact_email, lead_time_days) VALUES (?, ?, ?, ?, ?)'
  ).run('sup-2', companyId, 'Nordic Photonics GmbH', 'procurement@nordicphotonics.example', 18);

  db.prepare(
    'INSERT INTO inv_stock_movements (id, company_id, product_id, product_name, delta_qty, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run('mov-1', companyId, 'prod-2', '400G Fiber Interconnect Transceiver', -6, 'Frankfurt failover rack cabling', '2026-11-11 09:15 UTC');

  db.prepare(
    'INSERT INTO inv_purchase_orders (id, company_id, po_number, supplier_name, total_amount, expected_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run('po-1', companyId, 'PO-2026-408', 'Nordic Photonics GmbH', 96000, '2026-11-22', 'ordered');

  // Projects & Tasks
  db.prepare(
    'INSERT INTO proj_projects (id, company_id, code, name, lead_name, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run('prj-1', companyId, 'PRJ-201', 'Frankfurt Tier-4 Failover Rollout', 'Marcus Vance', '2026-12-05', 'active');
  db.prepare(
    'INSERT INTO proj_projects (id, company_id, code, name, lead_name, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run('prj-2', companyId, 'PRJ-202', 'SOC2 Type II Zero-Trust Audit', 'Kenji Takahashi', '2026-12-18', 'active');

  db.prepare(
    'INSERT INTO proj_tasks (id, company_id, project_name, title, assignee_name, priority, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run('tsk-1', companyId, 'Frankfurt Tier-4 Failover Rollout', 'Provision redundant 400G optical cross-connects', 'Marcus Vance', 'critical', '2026-11-18', 'in_progress');
  db.prepare(
    'INSERT INTO proj_tasks (id, company_id, project_name, title, assignee_name, priority, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run('tsk-2', companyId, 'SOC2 Type II Zero-Trust Audit', 'Verify hardware key custody logs for APAC', 'Kenji Takahashi', 'high', '2026-11-24', 'todo');

  // Support Tickets & Replies
  db.prepare(
    'INSERT INTO sup_tickets (id, company_id, ticket_code, subject, customer_name, assignee_name, priority, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run('tkt-1', companyId, 'SUP-401', 'Latency spike on Stockholm clearing gateway', 'Nordics Freight AB', 'Marcus Vance', 'critical', 'in_progress', '2026-11-12');
  db.prepare(
    'INSERT INTO sup_tickets (id, company_id, ticket_code, subject, customer_name, assignee_name, priority, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run('tkt-2', companyId, 'SUP-402', 'Batch CSV invoice export timeout for Q3 archive', 'Helios Clearing House', 'Elena Rostova', 'medium', 'open', '2026-11-13');

  db.prepare(
    'INSERT INTO sup_replies (id, company_id, ticket_id, author_name, body, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run('rep-1', companyId, 'tkt-1', 'Marcus Vance', 'Failover routing shifted to secondary Frankfurt fiber ring; monitoring p99 under 38ms.', '2026-11-12 16:40 UTC');

  // Recruitment Openings & Candidates
  db.prepare(
    'INSERT INTO rec_openings (id, company_id, title, department_name, location, salary_band, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run('opn-1', companyId, 'Principal Distributed Systems Architect', 'Core Platform Infrastructure', 'Frankfurt / Hybrid', '$185K - $215K', 'open');
  db.prepare(
    'INSERT INTO rec_openings (id, company_id, title, department_name, location, salary_band, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run('opn-2', companyId, 'Enterprise Solutions Engineer', 'Commercial & Enterprise Sales', 'London / Remote', '$140K - $165K', 'open');

  db.prepare(
    'INSERT INTO rec_candidates (id, company_id, full_name, email, opening_title, department_name, stage, applied_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run('cand-1', companyId, 'Lukas Lindholm', 'lukas.lindholm@example.org', 'Principal Distributed Systems Architect', 'Core Platform Infrastructure', 'Offer', '2026-11-02');
  db.prepare(
    'INSERT INTO rec_candidates (id, company_id, full_name, email, opening_title, department_name, stage, applied_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run('cand-2', companyId, 'Amara Okafor', 'amara.okafor@example.org', 'Enterprise Solutions Engineer', 'Commercial & Enterprise Sales', 'Interview', '2026-11-09');

  // Workflow Automation Rules
  db.prepare(
    'INSERT INTO auto_rules (id, company_id, name, trigger_event, action_type, target_label, enabled) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run('rule-1', companyId, 'Create onboarding task when deal is won', 'deal_won', 'create_task', 'Elena Rostova', 1);
  db.prepare(
    'INSERT INTO auto_rules (id, company_id, name, trigger_event, action_type, target_label, enabled) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run('rule-2', companyId, 'Alert operations when SKU stock drops below reorder level', 'stock_low', 'notify_user', 'Marcus Vance', 1);
  db.prepare(
    'INSERT INTO auto_rules (id, company_id, name, trigger_event, action_type, target_label, enabled) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run('rule-3', companyId, 'Notify HR lead when candidate is marked Hired', 'candidate_hired', 'notify_user', 'Elena Rostova', 1);

  // Initial Notifications
  db.prepare(
    'INSERT INTO notifications (id, company_id, user_id, title, message, module_key, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run('not-1', companyId, adminId, 'Low Stock Alert: 400G Fiber Transceiver', 'NET-OPT-400G is at 14 units (reorder threshold: 15).', 'inventory', 0, '2026-11-11 09:16 UTC');
  db.prepare(
    'INSERT INTO notifications (id, company_id, user_id, title, message, module_key, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run('not-2', companyId, adminId, 'Overdue Invoice Flagged', 'INV-2026-101 ($226,800) for Nordics Freight AB is past due.', 'finance', 0, '2026-11-12 08:00 UTC');

  // Internal SOP & Knowledge Wiki (Floor 10 ground truth)
  db.prepare(
    'INSERT INTO knowledge_docs (id, company_id, department, title, markdown_body, category, is_published, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    'kdoc-1',
    companyId,
    'Engineering',
    'High-Availability & Incident Response Runbook',
    '# High-Availability Runbook\n\n1. Target RTO is < 5 minutes.\n2. In case of node degradation, verify /healthz.\n3. Automatic backups run every 6 hours with verified off-site rotation.',
    'Operations',
    1,
    'Elena Rostova',
    '2026-11-14'
  );

  db.prepare(
    'INSERT INTO knowledge_docs (id, company_id, department, title, markdown_body, category, is_published, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    'kdoc-2',
    companyId,
    'Customer Support',
    'Enterprise SLA & Support Escalation Policy',
    '# Support SLA Policy\n\n- Critical P1 tickets require initial acknowledgement within 15 minutes.\n- Standard resolution SLA for enterprise customers is 4 hours.\n- Post-mortem required for any Sev-1 downtime.',
    'Support',
    1,
    'Marcus Vance',
    '2026-11-13'
  );

  // Communications (Email Sync)
  db.prepare(
    'INSERT INTO communications (id, company_id, contact_id, deal_id, channel, direction, subject, body, sender, recipient, occurred_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    'comm-1',
    companyId,
    'cnt-1',
    'deal-1',
    'email',
    'inbound',
    'Nordics Fleet Telemetry - Milestone 2 Scope Alignment',
    'Hi Jordan,\n\nWe reviewed the contract terms and SLA warranties for the EMEA fleet telemetry deployment. Looks solid, proceeding with executive signoff.',
    'elena.lindqvist@nordicsfreight.example',
    'jordan.reed@meridian.example',
    '2026-11-14T14:30:00Z',
    now
  );

  // Time Entries (Timesheets)
  db.prepare(
    'INSERT INTO time_entries (id, company_id, task_id, project_id, user_id, user_name, hours, hourly_rate, is_billable, description, entry_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    'time-1',
    companyId,
    'tsk-1',
    'prj-1',
    adminId,
    'Elena Rostova',
    6.5,
    185,
    1,
    'Architectural review and zero-trust perimeter configuration for telemetry edge nodes',
    '2026-11-14',
    now
  );

  // Self-learned AI Playbooks (Distilled Winning Patterns)
  db.prepare(
    'INSERT INTO ai_playbooks (id, company_id, module_name, rule_text, confidence_score, approved_by_user_id, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    'pb-1',
    companyId,
    'crm',
    'When quoting enterprise telemetry licenses over $100k, include high-availability SLA and dedicated solutions engineer onboarding.',
    0.96,
    adminId,
    'approved',
    '2026-11-13',
    '2026-11-14'
  );

  // Secondary Tenant Company (ensures strict isolation testing & verification)
  const secondCompanyId = 'comp-nordic';
  db.prepare(
    'INSERT INTO companies (id, name, slug, industry, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(secondCompanyId, 'Nordic Cryo Systems', 'nordic-cryo', 'Cold-Chain Manufacturing', now);

  db.prepare(
    'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    'usr-nordic-admin',
    secondCompanyId,
    'admin@nordiccryo.example',
    demoPassHash,
    'Astrid Solberg',
    'admin',
    JSON.stringify(ALL_MODULE_KEYS),
    now
  );

  db.prepare(
    'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    'usr-nordic-nils',
    secondCompanyId,
    'nils@nordiccryo.io',
    demoPassHash,
    'Nils Holgersson',
    'admin',
    JSON.stringify(ALL_MODULE_KEYS),
    now
  );

  db.prepare(
    'INSERT INTO crm_deals (id, company_id, title, account_name, value, stage, owner_name, close_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run('deal-nordic-1', secondCompanyId, 'Confidential Cryo Vault Deal', 'Oslo Pharma', 990000, 'Negotiation', 'Astrid Solberg', '2026-12-20');

  seedDemoCommitments(db);
}

/**
 * Seeds a comprehensive demo business dataset for any tenant company (e.g., for investor demos, sandboxes, and AI testing).
 */
export function seedCompanyDemoData(db: DatabaseSync, companyId: string, companyName: string): {
  deals: number;
  invoices: number;
  expenses: number;
  products: number;
  contacts: number;
  employees: number;
  tickets: number;
  tasks: number;
} {
  const now = new Date().toISOString().slice(0, 10);
  const prefix = companyId.replace(/[^a-zA-Z0-9]/g, '').slice(-4) || 'demo';

  // 1. CRM Contacts
  const contacts = [
    [`cnt-${prefix}-1`, 'Dr. Marcus Vance', 'Global Freight Alliance', 'm.vance@gfa-logistics.com', '+1 415 555 0192', 'Executive Lead'],
    [`cnt-${prefix}-2`, 'Elena Rostova', 'Aether Dynamics AG', 'e.rostova@aetherdynamics.ch', '+41 44 668 1200', 'Account Executive'],
    [`cnt-${prefix}-3`, 'Sophia Chen', 'Pacific Telemetry Ltd', 's.chen@pacifictelemetry.sg', '+65 6777 0188', 'Regional Director'],
  ];
  for (const [id, name, acct, email, phone, owner] of contacts) {
    db.prepare(
      'INSERT OR IGNORE INTO crm_contacts (id, company_id, full_name, account_name, email, phone, owner_name) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(id, companyId, name, acct, email, phone, owner);
  }

  // 2. CRM Deals
  const deals = [
    [`deal-${prefix}-1`, `${companyName} Enterprise License Core`, 'Global Freight Alliance', 420000, 'Negotiation', 'Account Executive', '2026-12-15'],
    [`deal-${prefix}-2`, 'APAC Telemetry Infrastructure Expansion', 'Pacific Telemetry Ltd', 280000, 'Won', 'Regional Director', now],
    [`deal-${prefix}-3`, 'High-Frequency Settlement Engine', 'Aether Dynamics AG', 650000, 'Proposal', 'Executive Lead', '2026-12-28'],
    [`deal-${prefix}-4`, 'Edge Compute Sensor Array', 'Nordic Logistics AB', 175000, 'Qualified', 'Account Executive', '2027-01-10'],
  ];
  for (const [id, title, acct, val, stage, owner, closeDate] of deals) {
    db.prepare(
      'INSERT OR IGNORE INTO crm_deals (id, company_id, title, account_name, value, stage, owner_name, close_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, companyId, title, acct, val, stage, owner, closeDate);
  }

  // 3. Finance Invoices
  const invoices = [
    [`inv-${prefix}-1`, 'INV-2026-801', 'Pacific Telemetry Ltd', 280000, 10, 28000, 308000, '2026-12-05', 'paid'],
    [`inv-${prefix}-2`, 'INV-2026-802', 'Global Freight Alliance', 140000, 10, 14000, 154000, now, 'sent'],
    [`inv-${prefix}-3`, 'INV-2026-803', 'Nordic Logistics AB', 85000, 10, 8500, 93500, '2026-11-01', 'overdue'],
  ];
  for (const [id, num, client, net, rate, tax, total, due, status] of invoices) {
    db.prepare(
      'INSERT OR IGNORE INTO fin_invoices (id, company_id, invoice_number, client_name, net_amount, tax_rate_pct, tax_amount, total_amount, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, companyId, num, client, net, rate, tax, total, due, status);
  }

  // 4. Finance Expenses
  const expenses = [
    [`exp-${prefix}-1`, 'Tier-4 Bare Metal Cloud Node Hosting', 'Cloud & Infrastructure', 14500, now, 'approved'],
    [`exp-${prefix}-2`, 'Q4 Third-Party Pentest & Cryptographic Audit', 'Security & Compliance', 22000, now, 'pending'],
    [`exp-${prefix}-3`, 'APAC Solutions Engineering Deployment', 'Travel & Logistics', 6800, now, 'approved'],
  ];
  for (const [id, desc, cat, amt, dt, status] of expenses) {
    db.prepare(
      'INSERT OR IGNORE INTO fin_expenses (id, company_id, description, category, amount, expense_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(id, companyId, desc, cat, amt, dt, status);
  }

  // 5. Inventory Products
  const products = [
    [`prd-${prefix}-1`, 'QSH-100', 'Quantum Sensor Hub', 'Hardware', 50, 10, 1200],
    [`prd-${prefix}-2`, 'HW-BLADE-900', 'High-Density Compute Blade', 'Hardware', 25, 8, 24500],
    [`prd-${prefix}-3`, 'OPT-400G-TX', '400G Fiber Optical Transceiver', 'Networking', 40, 15, 3200],
    [`prd-${prefix}-4`, 'EDGE-GW-50', 'Ruggedized Industrial Gateway', 'Hardware', 30, 5, 4800],
  ];
  for (const [id, sku, name, cat, qty, reorder, price] of products) {
    db.prepare(
      'INSERT OR IGNORE INTO inv_products (id, company_id, sku, name, category, stock_qty, reorder_level, unit_price) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, companyId, sku, name, cat, qty, reorder, price);
  }

  // 6. HR Employees
  const employees = [
    [`emp-${prefix}-1`, 'Kenji Takahashi', 'k.takahashi@example.com', 'Staff Security Architect', 'Engineering', 'active', 210000, '2026-01-15'],
    [`emp-${prefix}-2`, 'Claire Beaumont', 'c.beaumont@example.com', 'Enterprise Solutions Lead', 'Sales', 'active', 185000, '2026-03-01'],
    [`emp-${prefix}-3`, 'Devon Zhao', 'd.zhao@example.com', 'Site Reliability Engineer', 'Operations', 'active', 165000, '2026-06-20'],
  ];
  for (const [id, fullName, email, title, dept, status, salary, hiredDate] of employees) {
    db.prepare(
      'INSERT OR IGNORE INTO hr_employees (id, company_id, full_name, email, role_title, department_name, status, salary, hired_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, companyId, fullName, email, title, dept, status, salary, hiredDate);
  }

  // 7. Support Tickets
  const tickets = [
    [`tkt-${prefix}-1`, 'SUP-101', 'API gateway latency spike under load test', 'Global Freight Alliance', 'Claire Beaumont', 'high', 'in_progress', now],
    [`tkt-${prefix}-2`, 'SUP-102', 'SAML SSO signing certificate renewal verification', 'Pacific Telemetry Ltd', 'Kenji Takahashi', 'critical', 'open', now],
  ];
  for (const [id, code, subj, cust, ass, pri, st, dt] of tickets) {
    db.prepare(
      'INSERT OR IGNORE INTO sup_tickets (id, company_id, ticket_code, subject, customer_name, assignee_name, priority, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, companyId, code, subj, cust, ass, pri, st, dt);
  }

  // 8. Projects & Tasks
  db.prepare(
    'INSERT OR IGNORE INTO proj_projects (id, company_id, code, name, lead_name, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(`prj-${prefix}-1`, companyId, 'PRJ-101', 'Autonomous Production Rollout', 'Kenji Takahashi', '2026-12-31', 'active');

  const tasks = [
    [`tsk-${prefix}-1`, 'Autonomous Production Rollout', 'Complete ISO/SOC2 zero-trust compliance review', 'Kenji Takahashi', 'high', '2026-12-10', 'in_progress'],
    [`tsk-${prefix}-2`, 'Autonomous Production Rollout', 'Provision dual 400G cross-connect redundancy', 'Devon Zhao', 'critical', '2026-12-05', 'todo'],
  ];
  for (const [id, prj, title, ass, pri, due, st] of tasks) {
    db.prepare(
      'INSERT OR IGNORE INTO proj_tasks (id, company_id, project_name, title, assignee_name, priority, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, companyId, prj, title, ass, pri, due, st);
  }

  const comp = db.prepare('SELECT industry_vertical FROM companies WHERE id = ?').get(companyId) as
    | { industry_vertical?: IndustryVertical }
    | undefined;
  const vertical = comp?.industry_vertical || 'general';
  if (vertical !== 'general') {
    seedVerticalWorkspace(db, companyId, companyName, vertical);
  }

  // Demo identities are pre-verified; real signups start unverified.
  db.exec("UPDATE users SET email_verified_at = created_at WHERE email_verified_at = ''");

  return {
    deals: deals.length,
    invoices: invoices.length,
    expenses: expenses.length,
    products: products.length,
    contacts: contacts.length,
    employees: employees.length,
    tickets: tickets.length,
    tasks: tasks.length,
  };
}
