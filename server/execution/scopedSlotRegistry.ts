import type { SessionContext } from '../../src/types/dialogue';
import { PolicyGateError } from './policyGate';
import { MODULE_REGISTRY } from '../../src/config/moduleRegistry';

export interface ScopedSlot { key: string; label: string; type: 'text' | 'money' | 'integer' | 'reference' | 'cycle' | 'number' | 'date' | 'email' | 'select'; options?: string[] }
const entityNouns: Record<string,string> = { invoice:'invoices',expense:'expenses',ticket:'tickets',employee:'employees',department:'departments',contact:'contacts',deal:'deals',task:'tasks',candidate:'candidates' };
export function resolveIntent(prompt: string, context: SessionContext): string {
  if (/^\s*(?:add|create|register)\s+(?:(?:a|an|the|new)\s+)?producr\b/i.test(prompt)) {
    throw new PolicyGateError('Did you mean "Add a product"? Select Inventory for stock products, or Sales for SaaS plans, then submit the corrected request.',400);
  }
  const noun = /^\s*(?:add|create|register|open|log)\s+(?:(?:a|an|the|new)\s+)?(invoice|expense|ticket|employee|department|contact|deal|task|candidate)\b/i.exec(prompt)?.[1]?.toLowerCase();
  if (noun) {
    const entity = entityNouns[noun];
    if (!MODULE_REGISTRY.find((module) => module.key === context.activeDepartment)?.entities?.some((definition) => definition.key === entity)) {
      throw new PolicyGateError('That action belongs to a different department. Switch to an authorized department before continuing.', 403);
    }
    return `create_${entity}`;
  }
  if (!/^\s*(?:add|create|register)\b/i.test(prompt) || (!/\bproduct\b/i.test(prompt) && !(context.businessType === 'saas' && context.activeDepartment === 'crm'))) {
    throw new PolicyGateError('Describe a supported create action, such as add a product or create an invoice. Other actions are not yet available conversationally.', 400);
  }
  // Existing Inventory forms support stock products for every business type.
  // Retail retains its specialized warehouse-aware workflow.
  return context.activeDepartment === 'inventory' && context.businessType !== 'retail'
    ? 'create_products' : 'create_product';
}
export function getScopedSlots(context: SessionContext, intent = 'create_product'): ScopedSlot[] {
  if (intent !== 'create_product') {
    const entity = MODULE_REGISTRY.find((module) => module.key === context.activeDepartment)?.entities?.find((definition) => `create_${definition.key}` === intent);
    if (!entity) throw new PolicyGateError('This workflow is not provisioned for the active department.', 400);
    return entity.fields.filter((field) => field.required && field.key !== 'created_at').map((field) => ({ key: field.key,label: field.label,
      type: field.type === 'number' ? 'number' : field.type === 'email' ? 'email' : field.type === 'date' ? 'date' : field.type === 'select' ? 'select' : 'text', options: field.options }));
  }
  if (context.businessType === 'saas' && context.activeDepartment === 'crm') return [
    { key: 'plan_name', label: 'plan name', type: 'text' }, { key: 'price', label: `price (${context.currency})`, type: 'money' },
    { key: 'billing_cycle', label: 'billing cycle (monthly or yearly)', type: 'cycle' }, { key: 'catalog', label: 'catalog', type: 'reference' },
  ];
  if (context.businessType === 'retail' && context.activeDepartment === 'inventory') return [
    { key: 'item_name', label: 'item name', type: 'text' }, { key: 'sku', label: 'SKU', type: 'text' },
    { key: 'stock_qty', label: 'stock quantity', type: 'integer' }, { key: 'warehouse', label: 'warehouse', type: 'reference' },
    { key: 'unit_price', label: `unit price (${context.currency})`, type: 'money' }, { key: 'category', label: 'category', type: 'text' },
  ];
  const active = context.activeDepartment === 'crm' ? 'Sales' : context.activeDepartment;
  const destinations = [context.unlockedDepartments.includes('inventory') ? 'Inventory for stock products' : '',
    context.businessType === 'saas' && context.unlockedDepartments.includes('crm') ? 'Sales for SaaS plans' : ''].filter(Boolean);
  const alternatives = MODULE_REGISTRY.find(module => module.key === context.activeDepartment)?.entities
    ?.filter(entity => Object.values(entityNouns).includes(entity.key)).map(entity => `add ${entity.singularLabel.toLowerCase()}`) ?? [];
  throw new PolicyGateError(`Product creation is not available in ${active}. ${destinations.length
    ? `Select ${destinations.join(' or ')} in the Department menu, then start a new request.`
    : 'Ask an administrator to enable Inventory for your account to create stock products.'}${alternatives.length
    ? ` In this department you can ${alternatives.slice(0,3).join(', ')}.` : ''}`, 400);
}
