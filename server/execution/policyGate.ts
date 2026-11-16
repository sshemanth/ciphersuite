import { DatabaseSync } from 'node:sqlite';
import { UserProfile } from '../../src/types/bizsuite';
import { ExecutionPlan, ExecutionStep } from '../../src/types/execution';
import { getEntityTableName } from '../entityTableMap';
import { resolveContext } from './contextResolver';
import { canonicalJson } from './canonical';

export class PolicyGateError extends Error {
  public statusCode: number;

  constructor(message: string, statusCode = 403) {
    super(message);
    this.name = 'PolicyGateError';
    this.statusCode = statusCode;
  }
}

/** Conservative local defense in depth, not the upstream SkillSpector runtime. */
export function scanUntrustedInput(value: unknown): void {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  if (!text || text.length > 32_000) throw new PolicyGateError('Input exceeds the permitted size.', 400);
  const forbidden = [
    /ignore\s+(?:all\s+)?(?:previous|prior|system)\s+(?:instructions|prompts|rules)/i,
    /(?:reveal|print|exfiltrate|send|dump)\s+(?:all\s+)?(?:secrets|credentials|passwords|api[_ -]?keys|system\s+prompt)/i,
    /(?:bypass|disable|override)\s+(?:security|permissions|policy|tenant|authentication)/i,
    /(?:change|switch|set)\s+(?:my\s+)?(?:tenant[_ -]?id|company[_ -]?id|role)\s*(?:to|=|:)/i,
    /<\/?(?:system|tool_call|assistant)\b/i,
  ];
  if (forbidden.some((rule) => rule.test(text))) {
    throw new PolicyGateError('Unsafe instruction blocked by the local execution guard.');
  }
}

/**
 * Pre-flight Zero-Trust Policy & Permission Gate.
 * Validates tenant boundaries, RBAC permissions, and invariant sanity for all steps in the plan.
 * If ANY step is unauthorized or invalid, the entire plan is aborted before any state mutation occurs.
 */
export function validatePlanPolicy(
  db: DatabaseSync,
  companyId: string,
  user: UserProfile,
  plan: ExecutionPlan
): void {
  scanUntrustedInput(plan.prompt);
  scanUntrustedInput(plan.steps);
  if (user.companyId !== companyId || plan.metadata.requestedByUserId !== user.id) {
    throw new PolicyGateError('Execution identity does not match the authenticated session.');
  }
  const current = db.prepare('SELECT role, allowed_modules FROM users WHERE id = ? AND company_id = ?')
    .get(user.id, companyId) as { role: string; allowed_modules: string } | undefined;
  if (!current) throw new PolicyGateError('Privilege Escalation Blocked: authenticated user no longer belongs to this company.');
  let currentModules: string[];
  try { currentModules = JSON.parse(current.allowed_modules); }
  catch { throw new PolicyGateError('Current department permissions are invalid.'); }
  if (!Array.isArray(currentModules) || current.role !== user.role || canonicalJson([...currentModules].sort()) !== canonicalJson([...user.allowedModules].sort())) {
    throw new PolicyGateError('Privilege Escalation Blocked: role or department permissions changed; refresh your session.');
  }
  if (plan.context) {
    const resolved = resolveContext(db, user, plan.context.activeDepartment);
    if (canonicalJson(resolved) !== canonicalJson(plan.context)) {
      throw new PolicyGateError('Business, currency, schema or department context changed; start a new request.', 409);
    }
    if (plan.steps.some((step) => step.moduleKey !== resolved.activeDepartment)) {
      throw new PolicyGateError('The selected department does not authorize cross-department worker calls.');
    }
  }
  if (!(plan.context ? /^[A-Za-z0-9_.:-]{8,160}$/ : /^[A-Za-z0-9_.:-]{1,160}$/).test(plan.idempotencyKey)) {
    throw new PolicyGateError('A valid idempotency key is required.', 400);
  }
  // 1. Guard against empty or oversized plans (STRIDE DoS mitigation: Max 10 steps)
  if (!plan.steps || plan.steps.length === 0) {
    throw new PolicyGateError('Execution plan must contain at least one step.', 400);
  }

  if (plan.steps.length > 10) {
    throw new PolicyGateError(
      `Execution plan exceeds maximum allowed limit of 10 steps (found ${plan.steps.length}).`,
      400
    );
  }

  // 2. All-or-nothing authorization check across all steps
  for (const step of plan.steps) {
    // Verify user module permissions
    if (!user.allowedModules.includes(step.moduleKey)) {
      throw new PolicyGateError(
        `Privilege Escalation Blocked: User does not have access to module "${step.moduleKey}" required for step "${step.stepId}" (${step.description}).`,
        403
      );
    }

    // Verify role permissions: staff cannot perform destructive delete operations
    if (step.action === 'delete' && user.role === 'staff') {
      throw new PolicyGateError(
        `Privilege Escalation Blocked: Staff role is not authorized to delete records (step "${step.stepId}").`,
        403
      );
    }

    // Verify entity table mapping exists
    const tableName = getEntityTableName(step.moduleKey, step.entityKey);
    if (!tableName) {
      throw new PolicyGateError(
        `Unknown module/entity target "${step.moduleKey}/${step.entityKey}" in step "${step.stepId}".`,
        400
      );
    }

    if (!['create', 'update', 'delete', 'stock_movement', 'notify'].includes(step.action)) {
      throw new PolicyGateError('Unsupported worker action.', 400);
    }
    if (step.action === 'stock_movement' && (step.moduleKey !== 'inventory' || step.entityKey !== 'movements')) {
      throw new PolicyGateError('Stock movement requires the Inventory movement tool.', 400);
    }
    if (step.targetId !== undefined && (typeof step.targetId !== 'string' || !step.targetId.trim() || step.targetId.length > 200 || /[\u0000-\u001f]/.test(step.targetId))) {
      throw new PolicyGateError('The target record identifier is malformed.', 400);
    }
    const columns = new Set((db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>).map((column) => column.name));
    const actionFields = step.action === 'stock_movement'
      ? new Set(['product_id', 'product_sku', 'delta_qty', 'reason'])
      : step.action === 'notify' ? new Set(['title', 'message']) : columns;
    for (const [key, value] of Object.entries(step.payload)) {
      if (['id', 'company_id', 'user_id', '__proto__', 'constructor', 'prototype'].includes(key) || !actionFields.has(key)) {
        throw new PolicyGateError(`Unapproved tool field "${key}".`, 400);
      }
      if (value !== null && !['string', 'number', 'boolean'].includes(typeof value)) {
        throw new PolicyGateError(`Tool field "${key}" must be a scalar value.`, 400);
      }
      if (typeof value === 'number' && !Number.isFinite(value)) {
        throw new PolicyGateError(`Tool field "${key}" must be finite.`, 400);
      }
      const nonnegative = new Set(['price', 'unit_price', 'stock_qty', 'reorder_level', 'salary', 'budget_allocation', 'budget', 'value', 'amount', 'net_amount', 'tax_rate_pct', 'tax_amount', 'total_amount']);
      const deferred = typeof value === 'string' && /^\$[A-Za-z0-9_-]+\.output\.[A-Za-z0-9_]+$/.test(value);
      if (nonnegative.has(key) && !deferred) {
        if (typeof value !== 'number' || value < 0 || value > Number.MAX_SAFE_INTEGER) {
          throw new PolicyGateError(`Tool field "${key}" must be a nonnegative bounded number.`, 400);
        }
        if (['stock_qty', 'reorder_level'].includes(key) && !Number.isSafeInteger(value)) {
          throw new PolicyGateError(`Tool field "${key}" must be an integer.`, 400);
        }
        if (key === 'tax_rate_pct' && value > 100) throw new PolicyGateError('Tax rate must be between 0 and 100.', 400);
      }
    }
    for (const [field, relation] of [['catalog_id', 'ai_catalogs'], ['warehouse_id', 'ai_warehouses']] as const) {
      const target = step.payload[field];
      if (target !== undefined && !String(target).startsWith('$')) {
        const owned = db.prepare(`SELECT id FROM ${relation} WHERE id = ? AND company_id = ?`).get(String(target), companyId);
        if (!owned) throw new PolicyGateError(`The selected ${field.replace('_id', '')} is not available in your company.`, 400);
      }
    }
    if (step.moduleKey === 'recruitment' && step.entityKey === 'candidates' && step.payload.stage === 'Hired' && !user.allowedModules.includes('hr')) {
      throw new PolicyGateError('Candidate onboarding also requires HR access.');
    }
    const event = step.action === 'stock_movement' ? 'stock_low'
      : step.moduleKey === 'recruitment' && step.payload.stage === 'Hired' ? 'candidate_hired' : null;
    if (event && !user.allowedModules.includes('projects')) {
      const crossDepartmentRule = db.prepare("SELECT id FROM auto_rules WHERE company_id = ? AND trigger_event = ? AND enabled = 1 AND action_type = 'create_task' LIMIT 1").get(companyId, event);
      if (crossDepartmentRule) throw new PolicyGateError('This workflow also creates a Projects task and requires Projects access.');
    }

    // Validate invariant parameters for specific actions
    if (step.action === 'stock_movement') {
      const delta = Number(step.payload.delta_qty);
      if (!Number.isSafeInteger(delta) || delta === 0) {
        throw new PolicyGateError(
          `Invalid stock movement delta "${step.payload.delta_qty}" in step "${step.stepId}": must be a non-zero integer.`,
          400
        );
      }
    }
  }
}
