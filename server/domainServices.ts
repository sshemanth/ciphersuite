import { DatabaseSync } from 'node:sqlite';
import { MODULE_REGISTRY } from '../src/config/moduleRegistry';
import {
  AnalyticsSummary,
  ModuleKey,
  SearchResultItem,
  UserProfile,
} from '../src/types/bizsuite';
import { createId } from './db';
import { escapeCsvCell } from './security';
import { getEntityTableName } from './entityTableMap';

export type TriggerEvent =
  | 'deal_won'
  | 'ticket_created'
  | 'stock_low'
  | 'candidate_hired'
  | 'invoice_overdue';

export function computeInvoiceAmounts(
  netAmount: number,
  taxRatePct: number,
  dueDate: string,
  requestedStatus: string
): {
  net_amount: number;
  tax_rate_pct: number;
  tax_amount: number;
  total_amount: number;
  status: string;
} {
  const safeNet = Math.max(0, Number(netAmount) || 0);
  const safeRate = Math.max(0, Number(taxRatePct) || 0);
  const tax_amount = Number(((safeNet * safeRate) / 100).toFixed(2));
  const total_amount = Number((safeNet + tax_amount).toFixed(2));
  const today = new Date().toISOString().slice(0, 10);
  const status =
    requestedStatus !== 'paid' && requestedStatus !== 'draft' && dueDate && dueDate < today
      ? 'overdue'
      : requestedStatus || 'sent';

  return {
    net_amount: safeNet,
    tax_rate_pct: safeRate,
    tax_amount,
    total_amount,
    status,
  };
}

export function triggerAutomation(
  db: DatabaseSync,
  companyId: string,
  triggerEvent: TriggerEvent,
  context: {
    title: string;
    message: string;
    moduleKey: ModuleKey;
    taskTitle?: string;
    projectName?: string;
  }
): { firedRules: number } {
  const rules = db
    .prepare(
      'SELECT * FROM auto_rules WHERE company_id = ? AND trigger_event = ? AND enabled = 1'
    )
    .all(companyId, triggerEvent) as Array<{
    id: string;
    name: string;
    action_type: 'notify_user' | 'create_task';
    target_label: string;
  }>;

  const now = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  let fired = 0;

  const companyUsers = db
    .prepare('SELECT id, full_name, allowed_modules FROM users WHERE company_id = ?')
    .all(companyId) as Array<{ id: string; full_name: string; allowed_modules: string }>;

  for (const rule of rules) {
    fired += 1;
    if (rule.action_type === 'create_task') {
      const dueDate = new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10);
      db.prepare(
        'INSERT INTO proj_tasks (id, company_id, project_name, title, assignee_name, priority, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        createId('tsk'),
        companyId,
        context.projectName ?? 'Automated Operations',
        context.taskTitle ?? context.title,
        rule.target_label,
        'high',
        dueDate,
        'todo'
      );
    }

    // A notify rule goes to the person it names; with no name match (or for task rules),
    // everyone with current source-module access is eligible.
    const target = rule.target_label.trim().toLowerCase();
    const named =
      rule.action_type === 'notify_user'
        ? companyUsers.filter((u) => u.full_name.trim().toLowerCase() === target)
        : [];
    const recipients = (named.length ? named : companyUsers).filter((u) => {
          try {
            const mods = JSON.parse(u.allowed_modules) as ModuleKey[];
            return mods.includes(context.moduleKey);
          } catch {
            return false;
          }
        });

    for (const user of recipients) {
      db.prepare(
        'INSERT INTO notifications (id, company_id, user_id, title, message, module_key, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)'
      ).run(
        createId('not'),
        companyId,
        user.id,
        context.title,
        `${context.message} (Rule: ${rule.name})`,
        context.moduleKey,
        now
      );
    }
  }

  return { firedRules: fired };
}

export function executeStockMovement(
  db: DatabaseSync,
  companyId: string,
  input: { product_id: string; delta_qty: number; reason: string }
): {
  movement: Record<string, unknown>;
  updatedProduct: Record<string, unknown>;
  lowStockTriggered: boolean;
} {
  const product = db
    .prepare('SELECT * FROM inv_products WHERE id = ? AND company_id = ?')
    .get(input.product_id, companyId) as
    | {
        id: string;
        sku: string;
        name: string;
        stock_qty: number;
        reorder_level: number;
      }
    | undefined;

  if (!product) {
    throw new Error('Product not found in company inventory.');
  }

  const delta = Math.trunc(Number(input.delta_qty));
  if (!Number.isFinite(delta) || delta === 0) {
    throw new Error('Quantity delta must be a non-zero integer.');
  }

  const nextQty = product.stock_qty + delta;
  if (nextQty < 0) {
    throw new Error(
      `Insufficient stock for outbound movement: ${product.stock_qty} units available, requested ${Math.abs(delta)}.`
    );
  }
  const now = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  const movementId = createId('mov');

  db.prepare('UPDATE inv_products SET stock_qty = ? WHERE id = ? AND company_id = ?').run(
    nextQty,
    product.id,
    companyId
  );

  db.prepare(
    'INSERT INTO inv_stock_movements (id, company_id, product_id, product_name, delta_qty, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(movementId, companyId, product.id, product.name, delta, input.reason.trim(), now);

  let lowStockTriggered = false;
  if (nextQty <= product.reorder_level) {
    lowStockTriggered = true;
    triggerAutomation(db, companyId, 'stock_low', {
      title: `Low Stock Alert: ${product.name}`,
      message: `${product.sku} dropped to ${nextQty} units (threshold: ${product.reorder_level}).`,
      moduleKey: 'inventory',
      taskTitle: `Reorder ${product.sku} (${product.name})`,
      projectName: 'Inventory Replenishment',
    });
  }

  const movement = db
    .prepare('SELECT * FROM inv_stock_movements WHERE id = ? AND company_id = ?')
    .get(movementId, companyId) as Record<string, unknown>;
  const updatedProduct = db
    .prepare('SELECT * FROM inv_products WHERE id = ? AND company_id = ?')
    .get(product.id, companyId) as Record<string, unknown>;

  return { movement, updatedProduct, lowStockTriggered };
}

export function recordAuditLog(
  db: DatabaseSync,
  entry: {
    companyId: string;
    actorUserId: string;
    actorName: string;
    actorRole: string;
    action: string;
    moduleKey: string;
    entityKey?: string;
    targetId?: string;
    summary: string;
    ipAddress?: string;
  }
): void {
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  db.prepare(
    `INSERT INTO audit_logs
      (id, company_id, actor_user_id, actor_name, actor_role, action, module_key, entity_key, target_id, summary, ip_address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    createId('aud'),
    entry.companyId,
    entry.actorUserId,
    entry.actorName,
    entry.actorRole,
    entry.action,
    entry.moduleKey,
    entry.entityKey ?? '',
    entry.targetId ?? '',
    entry.summary,
    entry.ipAddress ?? '',
    now
  );
}

export function getCompanyAuditLogs(
  db: DatabaseSync,
  companyId: string,
  limit = 80,
  moduleFilter?: string
) {
  const safeLimit = Math.min(200, Math.max(1, Math.trunc(limit)));
  if (moduleFilter && moduleFilter !== 'all') {
    return db
      .prepare(
        'SELECT * FROM audit_logs WHERE company_id = ? AND module_key = ? ORDER BY created_at DESC, rowid DESC LIMIT ?'
      )
      .all(companyId, moduleFilter, safeLimit);
  }
  return db
    .prepare(
      'SELECT * FROM audit_logs WHERE company_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?'
    )
    .all(companyId, safeLimit);
}

export function candidateHireAuthorizationError(
  db: DatabaseSync,
  user: UserProfile,
  companyId: string
): string | null {
  if (!user.allowedModules.includes('hr')) {
    return 'Candidate onboarding also requires HR access.';
  }
  const createsTask = db
    .prepare(
      "SELECT 1 FROM auto_rules WHERE company_id = ? AND trigger_event = 'candidate_hired' AND action_type = 'create_task' AND enabled = 1 LIMIT 1"
    )
    .get(companyId);
  if (createsTask && !user.allowedModules.includes('projects')) {
    return 'This workflow also creates a Projects task and requires Projects access.';
  }
  return null;
}

export function hireCandidateToHr(
  db: DatabaseSync,
  companyId: string,
  candidateId: string
): {
  candidate: Record<string, unknown>;
  employeeCreated: boolean;
} {
  const candidate = db
    .prepare('SELECT * FROM rec_candidates WHERE id = ? AND company_id = ?')
    .get(candidateId, companyId) as
    | {
        id: string;
        full_name: string;
        email: string;
        opening_title: string;
        department_name: string;
        stage: string;
      }
    | undefined;

  if (!candidate) {
    throw new Error('Candidate not found.');
  }

  db.prepare('UPDATE rec_candidates SET stage = ? WHERE id = ? AND company_id = ?').run(
    'Hired',
    candidateId,
    companyId
  );

  const existingEmp = db
    .prepare('SELECT id FROM hr_employees WHERE company_id = ? AND lower(email) = lower(?)')
    .get(companyId, candidate.email) as { id: string } | undefined;

  let employeeCreated = false;
  if (!existingEmp) {
    const hiredDate = new Date().toISOString().slice(0, 10);
    db.prepare(
      'INSERT INTO hr_employees (id, company_id, full_name, email, role_title, department_name, status, salary, hired_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      createId('emp'),
      companyId,
      candidate.full_name,
      candidate.email,
      candidate.opening_title,
      candidate.department_name,
      'active',
      145000,
      hiredDate
    );
    employeeCreated = true;

    triggerAutomation(db, companyId, 'candidate_hired', {
      title: `New Hire Onboarded: ${candidate.full_name}`,
      message: `${candidate.full_name} was marked Hired for ${candidate.opening_title} and added to HR (${candidate.department_name}).`,
      moduleKey: 'hr',
      taskTitle: `Onboard ${candidate.full_name} (${candidate.department_name})`,
      projectName: 'HR Onboarding',
    });
  }

  const updatedCandidate = db
    .prepare('SELECT * FROM rec_candidates WHERE id = ? AND company_id = ?')
    .get(candidateId, companyId) as Record<string, unknown>;

  return { candidate: updatedCandidate, employeeCreated };
}

export function getCompanyAnalytics(
  db: DatabaseSync,
  companyId: string,
  allowedModules: ModuleKey[]
): AnalyticsSummary {
  const company = db
    .prepare('SELECT name FROM companies WHERE id = ?')
    .get(companyId) as { name: string } | undefined;

  const kpis: AnalyticsSummary['kpis'] = {};
  let dealsByStage: AnalyticsSummary['dealsByStage'] = [];
  let invoiceBreakdown: AnalyticsSummary['invoiceBreakdown'] = [];
  let lowStockItems: AnalyticsSummary['lowStockItems'] = [];

  if (allowedModules.includes('hr')) {
    const empRow = db
      .prepare("SELECT COUNT(*) as c FROM hr_employees WHERE company_id = ? AND status = 'active'")
      .get(companyId) as { c: number };
    const leaveRow = db
      .prepare("SELECT COUNT(*) as c FROM hr_leave_requests WHERE company_id = ? AND status = 'pending'")
      .get(companyId) as { c: number };
    kpis.activeEmployees = empRow.c;
    kpis.pendingLeaveRequests = leaveRow.c;
  }

  if (allowedModules.includes('crm')) {
    const pipeRow = db
      .prepare(
        "SELECT COALESCE(SUM(value), 0) as total, COUNT(*) as cnt FROM crm_deals WHERE company_id = ? AND stage NOT IN ('Won', 'Lost')"
      )
      .get(companyId) as { total: number; cnt: number };
    const wonRow = db
      .prepare("SELECT COALESCE(SUM(value), 0) as total FROM crm_deals WHERE company_id = ? AND stage = 'Won'")
      .get(companyId) as { total: number };
    kpis.pipelineValue = pipeRow.total;
    kpis.openDealsCount = pipeRow.cnt;
    kpis.wonDealsValue = wonRow.total;

    dealsByStage = db
      .prepare(
        'SELECT stage, COUNT(*) as count, COALESCE(SUM(value), 0) as value FROM crm_deals WHERE company_id = ? GROUP BY stage'
      )
      .all(companyId) as Array<{ stage: string; count: number; value: number }>;
  }

  if (allowedModules.includes('finance')) {
    const invRow = db
      .prepare('SELECT COALESCE(SUM(total_amount), 0) as total FROM fin_invoices WHERE company_id = ?')
      .get(companyId) as { total: number };
    const overdueRow = db
      .prepare("SELECT COUNT(*) as c FROM fin_invoices WHERE company_id = ? AND status = 'overdue'")
      .get(companyId) as { c: number };
    const expRow = db
      .prepare('SELECT COALESCE(SUM(amount), 0) as total FROM fin_expenses WHERE company_id = ?')
      .get(companyId) as { total: number };
    kpis.invoicedTotal = invRow.total;
    kpis.overdueInvoicesCount = overdueRow.c;
    kpis.totalExpenses = expRow.total;

    invoiceBreakdown = db
      .prepare(
        'SELECT status, COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total FROM fin_invoices WHERE company_id = ? GROUP BY status'
      )
      .all(companyId) as Array<{ status: string; count: number; total: number }>;
  }

  if (allowedModules.includes('inventory')) {
    const prodRow = db
      .prepare('SELECT COUNT(*) as c FROM inv_products WHERE company_id = ?')
      .get(companyId) as { c: number };
    lowStockItems = db
      .prepare(
        'SELECT id, sku, name, stock_qty, reorder_level FROM inv_products WHERE company_id = ? AND stock_qty <= reorder_level ORDER BY stock_qty ASC'
      )
      .all(companyId) as AnalyticsSummary['lowStockItems'];
    kpis.productCount = prodRow.c;
    kpis.lowStockCount = lowStockItems.length;
  }

  if (allowedModules.includes('projects')) {
    const prjRow = db
      .prepare("SELECT COUNT(*) as c FROM proj_projects WHERE company_id = ? AND status = 'active'")
      .get(companyId) as { c: number };
    const tskRow = db
      .prepare("SELECT COUNT(*) as c FROM proj_tasks WHERE company_id = ? AND status != 'done'")
      .get(companyId) as { c: number };
    kpis.activeProjectsCount = prjRow.c;
    kpis.openTasksCount = tskRow.c;
  }

  if (allowedModules.includes('support')) {
    const supRow = db
      .prepare("SELECT COUNT(*) as c FROM sup_tickets WHERE company_id = ? AND status != 'resolved'")
      .get(companyId) as { c: number };
    kpis.openTicketsCount = supRow.c;
  }

  if (allowedModules.includes('recruitment')) {
    const opnRow = db
      .prepare("SELECT COUNT(*) as c FROM rec_openings WHERE company_id = ? AND status = 'open'")
      .get(companyId) as { c: number };
    const candRow = db
      .prepare("SELECT COUNT(*) as c FROM rec_candidates WHERE company_id = ? AND stage NOT IN ('Hired', 'Declined')")
      .get(companyId) as { c: number };
    kpis.openPositionsCount = opnRow.c;
    kpis.activeCandidatesCount = candRow.c;
  }

  return {
    companyName: company?.name ?? 'Organization',
    permittedModules: allowedModules,
    kpis,
    dealsByStage,
    invoiceBreakdown,
    lowStockItems,
  };
}

export function searchCompanyRecords(
  db: DatabaseSync,
  companyId: string,
  allowedModules: ModuleKey[],
  query: string
): SearchResultItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const results: SearchResultItem[] = [];
  const like = `%${q}%`;

  for (const mod of MODULE_REGISTRY) {
    if (!allowedModules.includes(mod.key) || !mod.entities) continue;
    for (const ent of mod.entities) {
      const tableName = getEntityTableName(mod.key, ent.key) || ent.tableName;
      if (!tableName) continue;
      const rows = db
        .prepare(`SELECT * FROM ${tableName} WHERE company_id = ?`)
        .all(companyId) as Array<Record<string, unknown>>;

      for (const row of rows) {
        const matched = ent.searchKeys.some((key) =>
          String(row[key] ?? '').toLowerCase().includes(q)
        );
        if (!matched) continue;

        const title =
          String(row.title ?? row.full_name ?? row.name ?? row.invoice_number ?? row.subject ?? row.sku ?? row.po_number ?? row.id);
        const subtitle = `${mod.shortLabel} · ${ent.singularLabel}`;
        results.push({
          id: String(row.id),
          moduleKey: mod.key,
          entityKey: ent.key,
          title,
          subtitle,
        });
        if (results.length >= 16) return results;
      }
    }
  }
  void like;
  return results;
}

export interface GstBasSummary {
  totalSales: number;
  gstCollected: number;
  totalPurchases: number;
  gstPaid: number;
  netGstPayable: number;
  calculationPeriod: string;
}

export function getGstBasSummary(db: DatabaseSync, companyId: string): GstBasSummary {
  const invoiceRow = db
    .prepare(`
      SELECT 
        COALESCE(SUM(total_amount), 0) as total_sales,
        COALESCE(SUM(tax_amount), 0) as gst_collected
      FROM fin_invoices 
      WHERE company_id = ?
    `)
    .get(companyId) as { total_sales: number; gst_collected: number };

  const expenseRow = db
    .prepare(`
      SELECT 
        COALESCE(SUM(amount), 0) as total_purchases
      FROM fin_expenses 
      WHERE company_id = ?
    `)
    .get(companyId) as { total_purchases: number };

  const totalSales = Number(invoiceRow.total_sales || 0);
  const gstCollected = Number(invoiceRow.gst_collected || (totalSales * 0.1));
  const totalPurchases = Number(expenseRow.total_purchases || 0);
  const gstPaid = Math.round((totalPurchases / 11) * 100) / 100;
  const netGstPayable = Math.round((gstCollected - gstPaid) * 100) / 100;

  return {
    totalSales,
    gstCollected,
    totalPurchases,
    gstPaid,
    netGstPayable,
    calculationPeriod: 'Current Financial Year (Rolling)',
  };
}

export function generateAccountingExport(
  db: DatabaseSync,
  companyId: string,
  format: 'xero' | 'myob'
): { filename: string; content: string; contentType: string } {
  const invoices = db
    .prepare('SELECT * FROM fin_invoices WHERE company_id = ?')
    .all(companyId) as Array<Record<string, unknown>>;

  if (format === 'xero') {
    const headers = [
      '*ContactName',
      '*InvoiceNumber',
      '*InvoiceDate',
      '*DueDate',
      'Total',
      'TaxAmount',
      'Status',
      '*Description',
      '*Quantity',
      '*UnitAmount',
      '*AccountCode',
      '*TaxType',
    ];

    const rows = invoices.map((inv) => [
      String(inv.client_name ?? 'Client'),
      String(inv.invoice_number ?? 'INV-000'),
      String(inv.due_date ?? new Date().toISOString().slice(0, 10)),
      String(inv.due_date ?? new Date().toISOString().slice(0, 10)),
      String(inv.total_amount ?? 0),
      String(inv.tax_amount ?? 0),
      String(inv.status ?? 'AUTHORISED').toUpperCase(),
      `Invoice ${inv.invoice_number} for professional services`,
      '1',
      String(inv.net_amount ?? 0),
      '200',
      'OUTPUT',
    ]);

    const csv = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    ].join('\r\n');

    return {
      filename: `xero-sales-${companyId}-${new Date().toISOString().slice(0, 10)}.csv`,
      content: csv,
      contentType: 'text/csv; charset=utf-8',
    };
  }

  const exportPayload = {
    software: 'CipherSuite Australian Accounting Bridge',
    exportFormat: 'MYOB-AccountRight-API-Ready',
    companyId,
    exportedAt: new Date().toISOString(),
    invoices: invoices.map((inv) => ({
      InvoiceNumber: inv.invoice_number,
      Customer: { Name: inv.client_name },
      Date: inv.due_date,
      DueDate: inv.due_date,
      Subtotal: inv.net_amount,
      TotalTax: inv.tax_amount,
      TotalAmount: inv.total_amount,
      Status: inv.status,
      Lines: [
        {
          Description: `Services rendered - ${inv.invoice_number}`,
          Account: { Code: '4-1000', Name: 'Sales' },
          TaxCode: { Code: 'GST', Rate: 10 },
          Total: inv.net_amount,
        },
      ],
    })),
  };

  return {
    filename: `myob-ledger-${companyId}-${new Date().toISOString().slice(0, 10)}.json`,
    content: JSON.stringify(exportPayload, null, 2),
    contentType: 'application/json; charset=utf-8',
  };
}
