// Private server-side database table mappings.
// Kept strictly on the backend to prevent database schema exposure in client JavaScript bundles.

export const ENTITY_TABLE_MAP: Record<string, string> = {
  'crm/subscription_plans': 'crm_subscription_plans',
  'crm/deals': 'crm_deals',
  'crm/contacts': 'crm_contacts',
  'crm/communications': 'communications',
  'finance/invoices': 'fin_invoices',
  'finance/expenses': 'fin_expenses',
  'hr/employees': 'hr_employees',
  'hr/departments': 'hr_departments',
  'hr/leaves': 'hr_leave_requests',
  'hr/leave_requests': 'hr_leave_requests',
  'inventory/products': 'inv_products',
  'inventory/movements': 'inv_stock_movements',
  'inventory/suppliers': 'inv_suppliers',
  'inventory/orders': 'inv_purchase_orders',
  'inventory/purchase_orders': 'inv_purchase_orders',
  'projects/projects': 'proj_projects',
  'projects/tasks': 'proj_tasks',
  'projects/timesheets': 'time_entries',
  'support/tickets': 'sup_tickets',
  'recruitment/candidates': 'rec_candidates',
  'recruitment/openings': 'rec_openings',
  'assistant/knowledge': 'knowledge_docs',
  'assistant/playbooks': 'ai_playbooks',
};

export function getEntityTableName(moduleKey: string, entityKey: string): string | undefined {
  return ENTITY_TABLE_MAP[`${moduleKey}/${entityKey}`];
}
