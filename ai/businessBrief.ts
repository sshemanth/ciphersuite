import type { DatabaseSync } from 'node:sqlite';
import type { ModuleKey, UserProfile } from '../src/types/bizsuite';

interface BriefSection {
  module: ModuleKey;
  label: string;
  count: number;
  records: Array<{ id: string; label: string }>;
  nextAction: string;
}

// Fixed queries only: user/model text never becomes SQL or a table name.
export function getBusinessBrief(db: DatabaseSync, user: UserProfile, companyId: string, focus?: ModuleKey) {
  if (companyId !== user.companyId) throw new Error('Company scope does not match your account.');
  const today = new Date().toISOString().slice(0, 10);
  const sections: BriefSection[] = [];
  const definitions: Array<{ module: ModuleKey; label: string; sql: string; dated?: boolean; nextAction: string }> = [
    { module: 'finance', label: 'Overdue unpaid invoices', dated: true,
      sql: "SELECT id, invoice_number || ' · ' || client_name || ' · due ' || due_date AS label FROM fin_invoices WHERE company_id = ? AND lower(status) NOT IN ('paid','draft','cancelled','canceled','void') AND due_date < ? ORDER BY due_date, id",
      nextAction: 'Review payment status and follow up with the clients listed below.' },
    { module: 'inventory', label: 'Products at or below reorder level',
      sql: "SELECT id, sku || ' · ' || name || ' · stock ' || stock_qty || ', reorder level ' || reorder_level AS label FROM inv_products WHERE company_id = ? AND stock_qty <= reorder_level ORDER BY stock_qty, id",
      nextAction: 'Review demand and supplier lead times before replenishing these products.' },
    { module: 'support', label: 'Urgent unresolved support tickets',
      sql: "SELECT id, ticket_code || ' · ' || subject || ' · ' || priority AS label FROM sup_tickets WHERE company_id = ? AND lower(status) NOT IN ('resolved','closed') AND lower(priority) IN ('high','critical') ORDER BY CASE lower(priority) WHEN 'critical' THEN 0 ELSE 1 END, created_at, id",
      nextAction: 'Assign an owner and review the customer impact of these tickets.' },
    { module: 'projects', label: 'Overdue unfinished tasks', dated: true,
      sql: "SELECT id, title || ' · ' || project_name || ' · due ' || due_date AS label FROM proj_tasks WHERE company_id = ? AND lower(status) NOT IN ('done','completed','cancelled','canceled') AND due_date < ? ORDER BY due_date, id",
      nextAction: 'Check blockers with the assignees and agree on updated delivery dates.' },
    { module: 'crm', label: 'Open deals past expected close date', dated: true,
      sql: "SELECT id, title || ' · ' || account_name || ' · expected ' || close_date AS label FROM crm_deals WHERE company_id = ? AND lower(stage) NOT IN ('won','lost') AND close_date < ? ORDER BY close_date, id",
      nextAction: 'Review the next sales step and update close dates after speaking with deal owners.' },
  ];
  for (const definition of definitions) {
    if (!user.allowedModules.includes(definition.module) || (focus && focus !== definition.module)) continue;
    const bindings = definition.dated ? [companyId, today] : [companyId];
    // Count all matches, but retrieve only a bounded evidence sample.
    const count = Number((db.prepare(`SELECT count(*) AS n FROM (${definition.sql})`).get(...bindings) as { n: number }).n);
    const records = db.prepare(`${definition.sql} LIMIT 5`).all(...bindings) as Array<{ id: string; label: string }>;
    sections.push({ module: definition.module, label: definition.label, count, records, nextAction: definition.nextAction });
  }
  return { asOf: today, sections };
}

export function formatBusinessBrief(brief: ReturnType<typeof getBusinessBrief>): string {
  if (!brief.sections.length) return 'No supported business briefing departments are available to your account.';
  const sections = brief.sections.map(section => {
    const heading = `${section.label}: ${section.count}`;
    if (!section.count) return `${heading}\nNo matching records.`;
    const records = section.records.map(record => `• ${record.label} (ID: ${record.id})`).join('\n');
    const remainder = section.count > section.records.length ? `\nShowing ${section.records.length} of ${section.count} matching records.` : '';
    return `${heading}\n${records}${remainder}\nSuggested next action: ${section.nextAction}`;
  });
  return `Business attention briefing · ${brief.asOf} (UTC)\nBased on live records in your permitted departments.\n\n${sections.join('\n\n')}\n\nSuggestions are for review; this briefing has not changed any records.`;
}
