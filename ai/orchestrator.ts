import { getBusinessBrief, formatBusinessBrief } from './businessBrief';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { ModuleKey, UserProfile, UserRole } from '../src/types/bizsuite';
import type { PolicySnapshot } from '../src/types/execution';
import { createId } from '../server/db';
import { candidateHireAuthorizationError, executeStockMovement, getCompanyAnalytics, hireCandidateToHr } from '../server/domainServices';
import { createSignedPolicySnapshot, isAiReceiptsEnabled } from '../server/evidence/aiAccountability';
import { appendProofEvent, canonicalJson, sha256Hex } from '../server/evidence/proofEngine';

export interface ToolMetadata {
  moduleKey: ModuleKey | 'team';
  entityKey: string;
  action: 'list' | 'get' | 'create' | 'update' | 'delete' | 'hire' | 'movement' | 'get_gst_summary';
  minRole: UserRole;
  isDestructive: boolean;
}

export interface ToolSchema {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: {
      type: 'object';
      properties: Record<string, unknown>;
      required?: string[];
    };
  };
  metadata: ToolMetadata;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  name?: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: {
      name: string;
      arguments: string;
    };
  }>;
  tool_call_id?: string;
}

export interface ToolExecutionResult {
  success: boolean;
  requires_confirmation?: boolean;
  tool_name: string;
  data?: unknown;
  error?: string;
  impact_summary?: string;
  proofEventId?: string;
  policySnapshot?: PolicySnapshot;
}

export interface OrchestratorResponse {
  answer: string;
  tool_calls_executed: Array<{
    name: string;
    arguments: Record<string, unknown>;
    result: ToolExecutionResult;
  }>;
  available_tools_count: number;
  ephemeral_context_enforced: boolean;
}

const ROLE_RANKS: Record<UserRole, number> = {
  broker: 0,
  buyer: 0,
  vendor_subcontractor: 0,
  site_engineer: 1,
  architect_consultant: 1,
  staff: 1,
  manager: 2,
  admin: 3,
};

let cachedToolRegistry: ToolSchema[] | null = null;

export function loadToolRegistry(): ToolSchema[] {
  if (cachedToolRegistry) return cachedToolRegistry;
  const registryPath = path.join(process.cwd(), 'ai', 'tools', 'registry.json');
  if (fs.existsSync(registryPath)) {
    const raw = fs.readFileSync(registryPath, 'utf-8');
    cachedToolRegistry = JSON.parse(raw) as ToolSchema[];
    return cachedToolRegistry;
  }
  return [];
}

/**
 * Dynamically filters tool schemas so the LLM *only* receives tools permitted
 * for that user's current role and module access.
 */
export function getFilteredToolRegistry(user: UserProfile): ToolSchema[] {
  const allTools = loadToolRegistry();
  const userRank = ROLE_RANKS[user.role] ?? 1;

  return allTools.filter((tool) => {
    // 1. Role level check
    const toolMinRank = ROLE_RANKS[tool.metadata.minRole] ?? 1;
    if (userRank < toolMinRank) {
      return false;
    }

    // 2. Module permission check
    if (tool.metadata.moduleKey === 'team') {
      return user.role === 'admin';
    }

    return user.allowedModules.includes(tool.metadata.moduleKey as ModuleKey);
  });
}

/**
 * Zero Data Retention & Ephemeral Context Protocol:
 * Strips all raw tool-output JSON payloads from prior turns so that
 * any follow-up request forces a fresh, live tool query and re-evaluates permissions.
 */
export function sanitizeConversationHistory(messages: ChatMessage[]): ChatMessage[] {
  const sanitized: ChatMessage[] = [];

  for (const msg of messages) {
    if (msg.role === 'tool') {
      // Strip raw database response payload, replace with stateless purged token
      sanitized.push({
        role: 'tool',
        name: msg.name,
        tool_call_id: msg.tool_call_id,
        content: JSON.stringify({
          _status: 'purged_per_zero_retention_policy',
          _notice: 'Prior customer data stripped. Re-execute live tool to inspect.',
        }),
      });
      continue;
    }

    if (msg.role === 'assistant') {
      if (msg.tool_calls && msg.tool_calls.length > 0) {
        // Keep assistant tool call signature but strip cached results from assistant prose
        sanitized.push({
          role: 'assistant',
          content: '[Prior tool invocation executed. State purged.]',
          tool_calls: msg.tool_calls,
        });
      } else {
        // Strip prior assistant text completions to ensure zero retention of customer records
        sanitized.push({
          role: 'assistant',
          content: '[Prior response purged per Zero-Data-Retention policy. Live re-query required.]',
        });
      }
      continue;
    }

    sanitized.push(msg);
  }

  return sanitized;
}

function filterToolRows(rows: unknown[], query: unknown): unknown[] {
  const text = typeof query === 'string' ? query.trim().toLowerCase() : '';
  return text ? rows.filter(row => Object.values(row as Record<string, unknown>)
    .some(value => String(value ?? '').toLowerCase().includes(text))) : rows;
}

/**
 * Executes a tool call strictly within the requesting user's database and role scope.
 * Never allows admin bypass or tenant escalation.
 */
export function executeScopedTool(
  db: DatabaseSync,
  user: UserProfile,
  companyId: string,
  toolName: string,
  rawArgs: Record<string, unknown>
): ToolExecutionResult {
  if (!rawArgs || typeof rawArgs !== 'object' || Array.isArray(rawArgs)) {
    return { success: false, tool_name: toolName, error: 'Tool arguments must be an object.' };
  }
  const allTools = loadToolRegistry();
  const toolDef = allTools.find((t) => t.function.name === toolName);

  if (!toolDef) {
    return {
      success: false,
      tool_name: toolName,
      error: `Unknown tool "${toolName}".`,
    };
  }

  if (companyId !== user.companyId) {
    return { success: false, tool_name: toolName, error: 'Company scope does not match your account.' };
  }

  // 1. RBAC & Module Permission Gate
  const userRank = ROLE_RANKS[user.role] ?? 1;
  const toolMinRank = ROLE_RANKS[toolDef.metadata.minRole] ?? 1;

  if (userRank < toolMinRank) {
    return {
      success: false,
      tool_name: toolName,
      error: `Permission denied: Tool "${toolName}" requires minimum role "${toolDef.metadata.minRole}". Your role is "${user.role}".`,
    };
  }

  if (toolDef.metadata.moduleKey === 'team' && user.role !== 'admin') {
    return {
      success: false,
      tool_name: toolName,
      error: 'Permission denied: Team and Governance tools require Administrator privileges.',
    };
  }

  if (
    toolDef.metadata.moduleKey !== 'team' &&
    !user.allowedModules.includes(toolDef.metadata.moduleKey as ModuleKey)
  ) {
    return {
      success: false,
      tool_name: toolName,
      error: `Permission denied: Access to module "${toolDef.metadata.moduleKey}" is not permitted for your account.`,
    };
  }

  // Validate model arguments against the registered contract before touching records.
  const parameters = toolDef.function.parameters;
  for (const key of parameters.required ?? []) {
    if (rawArgs[key] === undefined || rawArgs[key] === null || rawArgs[key] === '') {
      return { success: false, tool_name: toolName, error: `Missing required field: ${key}. Please provide it.` };
    }
  }
  for (const [key, value] of Object.entries(rawArgs)) {
    if (value === undefined) continue;
    const schema = parameters.properties[key] as { type?: string; enum?: unknown[] } | undefined;
    if (!schema) return { success: false, tool_name: toolName, error: `Unsupported field: ${key}.` };
    const validType = schema.type === 'array' ? Array.isArray(value)
      : schema.type === 'number' ? typeof value === 'number' && Number.isFinite(value)
      : typeof value === schema.type;
    if ((typeof value === 'number' && key !== 'delta_qty' && value < 0) || !validType || (schema.enum && !schema.enum.includes(value)) || (typeof value === 'string' && !value.trim())) {
      return { success: false, tool_name: toolName, error: `Invalid value for ${key}. Please check the field.` };
    }
  }

  // 2. Destructive Action Confirmation Gate
  if (toolDef.metadata.isDestructive && rawArgs.confirmed !== true) {
    const targetId = String(rawArgs.id || rawArgs.user_id || rawArgs.candidate_id || 'record');
    return {
      success: false,
      requires_confirmation: true,
      tool_name: toolName,
      impact_summary: `Destructive action "${toolName}" targeting ID "${targetId}". This will modify or permanently delete state.`,
      error: 'Confirmation required: To execute this high-privilege action, resend request with "confirmed: true".',
    };
  }

  // 3. Atomic Scoped Database Execution + Proof Ledger Emission
  const isWriteAction = ['create', 'update', 'delete', 'hire', 'movement'].includes(
    toolDef.metadata.action
  );
  db.exec('SAVEPOINT sp_scoped_tool');
  try {
    const policySnapshot =
      isWriteAction && isAiReceiptsEnabled()
        ? createSignedPolicySnapshot(db, {
            companyId,
            user,
            allowedTools: [toolName],
            maxSteps: 1,
            requiresHumanApproval: true,
          })
        : undefined;
    const result = runScopedToolQueryOrMutation(db, user, companyId, toolName, rawArgs);
    if (result.success && isWriteAction && policySnapshot) {
      const resData = (result.data && typeof result.data === 'object'
        ? (result.data as Record<string, unknown>)
        : {}) as Record<string, unknown>;
      const targetId = String(
        resData.id ?? resData.deleted_id ?? resData.employeeId ?? resData.user_id ?? rawArgs.id ?? toolName
      );
      const evt = appendProofEvent(db, {
        companyId,
        eventType: 'ai.tool_executed',
        subjectType: 'ai_tool',
        subjectId: targetId,
        actor: { userId: user.id, name: user.fullName, role: user.role },
        payload: {
          action: toolDef.metadata.action,
          entity_key: toolDef.metadata.entityKey,
          module_key: toolDef.metadata.moduleKey,
          policy_snapshot_hash: policySnapshot.snapshotHash,
          policy_snapshot_id: policySnapshot.snapshotId,
          result_hash: sha256Hex(canonicalJson(result.data ?? {})),
          tool_name: toolName,
        },
      });
      result.policySnapshot = policySnapshot;
      result.proofEventId = evt.event.id;
    }
    db.exec('RELEASE sp_scoped_tool');
    return result;
  } catch (err) {
    db.exec('ROLLBACK TO sp_scoped_tool');
    db.exec('RELEASE sp_scoped_tool');
    return {
      success: false,
      tool_name: toolName,
      error: (err as Error).message,
    };
  }
}

function runScopedToolQueryOrMutation(
  db: DatabaseSync,
  user: UserProfile,
  companyId: string,
  toolName: string,
  rawArgs: Record<string, unknown>
): ToolExecutionResult {
    switch (toolName) {
      case 'business_get_brief':
        return { success: true, tool_name: toolName, data: getBusinessBrief(db, user, companyId, rawArgs.focus as ModuleKey | undefined) };
      // CRM Deals
      case 'crm_list_deals': {
        const q = String(rawArgs.q ?? '').trim().toLowerCase();
        const rows = db
          .prepare('SELECT id, title, account_name, value, stage, owner_name, close_date FROM crm_deals WHERE company_id = ?')
          .all(companyId) as Array<Record<string, unknown>>;
        const filtered = q
          ? rows.filter(
              (r) =>
                String(r.title).toLowerCase().includes(q) ||
                String(r.account_name).toLowerCase().includes(q) ||
                String(r.owner_name).toLowerCase().includes(q) ||
                String(r.stage).toLowerCase().includes(q)
            )
          : rows;
        return { success: true, tool_name: toolName, data: filtered };
      }

      case 'crm_get_deal': {
        const row = db
          .prepare('SELECT id, title, account_name, value, stage, owner_name, close_date FROM crm_deals WHERE id = ? AND company_id = ?')
          .get(String(rawArgs.id), companyId);
        if (!row) return { success: false, tool_name: toolName, error: 'Deal not found in tenant scope.' };
        return { success: true, tool_name: toolName, data: row };
      }

      case 'crm_create_deal': {
        const id = createId('deal');
        db.prepare(
          `INSERT INTO crm_deals (id, company_id, title, account_name, value, stage, owner_name, close_date)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          id,
          companyId,
          String(rawArgs.title),
          String(rawArgs.account_name),
          Number(rawArgs.value),
          String(rawArgs.stage || 'Qualified'),
          String(rawArgs.owner_name || user.fullName),
          String(rawArgs.close_date || new Date().toISOString().slice(0, 10))
        );
        return { success: true, tool_name: toolName, data: { id, status: 'created' } };
      }

      case 'crm_update_deal': {
        const keys = ['title', 'stage', 'value'].filter(key => rawArgs[key] !== undefined);
        if (!keys.length) return { success: false, tool_name: toolName, error: 'Provide a title, stage or value to update.' };
        const info = db.prepare(`UPDATE crm_deals SET ${keys.map(key => `${key} = ?`).join(', ')} WHERE id = ? AND company_id = ?`)
          .run(...keys.map(key => rawArgs[key] as string | number), String(rawArgs.id), companyId);
        return info.changes > 0
          ? { success: true, tool_name: toolName, data: { id: rawArgs.id, updated: true } }
          : { success: false, tool_name: toolName, error: 'Deal not found in tenant scope.' };
      }

      case 'crm_delete_deal': {
        const info = db
          .prepare('DELETE FROM crm_deals WHERE id = ? AND company_id = ?')
          .run(String(rawArgs.id), companyId);
        return { success: info.changes > 0, tool_name: toolName, data: { deleted_id: rawArgs.id } };
      }

      // CRM Contacts
      case 'crm_list_contacts': {
        const q = String(rawArgs.q ?? '').trim().toLowerCase();
        const rows = db
          .prepare('SELECT id, full_name, account_name, email, phone FROM crm_contacts WHERE company_id = ?')
          .all(companyId) as Array<Record<string, unknown>>;
        const filtered = q
          ? rows.filter(
              (r) =>
                String(r.full_name).toLowerCase().includes(q) ||
                String(r.email).toLowerCase().includes(q) ||
                String(r.account_name).toLowerCase().includes(q)
            )
          : rows;
        return { success: true, tool_name: toolName, data: filtered };
      }

      case 'crm_create_contact': {
        const id = createId('con');
        db.prepare(
          `INSERT INTO crm_contacts (id, company_id, full_name, account_name, email, phone, owner_name)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(
          id,
          companyId,
          String(rawArgs.full_name),
          String(rawArgs.account_name),
          String(rawArgs.email),
          String(rawArgs.phone || ''),
          user.fullName
        );
        return { success: true, tool_name: toolName, data: { id, status: 'created' } };
      }

      case 'crm_delete_contact': {
        const info = db
          .prepare('DELETE FROM crm_contacts WHERE id = ? AND company_id = ?')
          .run(String(rawArgs.id), companyId);
        return { success: info.changes > 0, tool_name: toolName, data: { deleted_id: rawArgs.id } };
      }

      // Finance Invoices
      case 'finance_list_invoices': {
        const rows = db
          .prepare('SELECT id, invoice_number, client_name, net_amount, tax_amount, total_amount, status, due_date, public_token FROM fin_invoices WHERE company_id = ?')
          .all(companyId);
        return { success: true, tool_name: toolName, data: filterToolRows(rows, rawArgs.q) };
      }

      case 'finance_create_invoice': {
        const id = createId('inv');
        const net = Number(rawArgs.net_amount);
        const taxRate = Number(rawArgs.tax_rate_pct || 10);
        const tax = Math.round(net * (taxRate / 100));
        const total = net + tax;
        db.prepare(
          `INSERT INTO fin_invoices (id, company_id, invoice_number, client_name, net_amount, tax_amount, total_amount, status, due_date)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          id,
          companyId,
          String(rawArgs.invoice_number),
          String(rawArgs.client_name),
          net,
          tax,
          total,
          String(rawArgs.status || 'sent'),
          String(rawArgs.due_date)
        );
        return { success: true, tool_name: toolName, data: { id, invoice_number: rawArgs.invoice_number } };
      }

      case 'finance_delete_invoice': {
        const info = db
          .prepare('DELETE FROM fin_invoices WHERE id = ? AND company_id = ?')
          .run(String(rawArgs.id), companyId);
        return { success: info.changes > 0, tool_name: toolName, data: { deleted_id: rawArgs.id } };
      }

      case 'finance_get_gst_summary': {
        const invoices = db
          .prepare('SELECT net_amount, tax_amount, total_amount FROM fin_invoices WHERE company_id = ?')
          .all(companyId) as Array<{ net_amount: number; tax_amount: number; total_amount: number }>;
        const totalTaxCollected = invoices.reduce((acc, i) => acc + (i.tax_amount || 0), 0);
        const totalNetSales = invoices.reduce((acc, i) => acc + (i.net_amount || 0), 0);
        return {
          success: true,
          tool_name: toolName,
          data: {
            salesCount: invoices.length,
            totalNetSales,
            totalTaxCollected,
            basReportingPeriod: 'Q4 2026',
          },
        };
      }

      case 'finance_list_expenses': {
        const rows = db
          .prepare('SELECT id, description, category, amount, expense_date, status FROM fin_expenses WHERE company_id = ? ORDER BY expense_date DESC')
          .all(companyId);
        return { success: true, tool_name: toolName, data: filterToolRows(rows, rawArgs.q) };
      }

      case 'finance_create_expense': {
        const id = createId('exp');
        const expenseDate = String(rawArgs.expense_date || new Date().toISOString().slice(0, 10));
        db.prepare(
          `INSERT INTO fin_expenses (id, company_id, description, category, amount, expense_date, status)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(
          id,
          companyId,
          String(rawArgs.description),
          String(rawArgs.category || 'General'),
          Number(rawArgs.amount || 0),
          expenseDate,
          String(rawArgs.status || 'pending')
        );
        return { success: true, tool_name: toolName, data: { id, description: rawArgs.description, amount: rawArgs.amount, category: rawArgs.category } };
      }

      // Inventory
      case 'inventory_list_products': {
        const rows = db
          .prepare('SELECT id, sku, name, category, stock_qty, reorder_level, unit_price FROM inv_products WHERE company_id = ?')
          .all(companyId);
        return { success: true, tool_name: toolName, data: filterToolRows(rows, rawArgs.q) };
      }

      case 'inventory_create_product': {
        const id = createId('prd');
        db.prepare(
          `INSERT INTO inv_products (id, company_id, sku, name, category, stock_qty, reorder_level, unit_price)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          id,
          companyId,
          String(rawArgs.sku).toUpperCase(),
          String(rawArgs.name),
          String(rawArgs.category || 'General Equipment'),
          Number(rawArgs.stock_qty || 0),
          Number(rawArgs.reorder_level || 10),
          Number(rawArgs.unit_price)
        );
        return { success: true, tool_name: toolName, data: { id, sku: rawArgs.sku } };
      }

      case 'inventory_create_stock_movement': {
        const result = executeStockMovement(db, companyId, {
          product_id: String(rawArgs.product_id),
          delta_qty: Number(rawArgs.delta_qty),
          reason: String(rawArgs.reason),
        });
        return { success: true, tool_name: toolName, data: result };
      }

      // HR Employees
      case 'hr_list_employees': {
        const rows = db
          .prepare('SELECT id, full_name, email, role_title, department_name, status, hired_date FROM hr_employees WHERE company_id = ?')
          .all(companyId);
        return { success: true, tool_name: toolName, data: filterToolRows(rows, rawArgs.q) };
      }

      case 'hr_create_employee': {
        const id = createId('emp');
        db.prepare(
          `INSERT INTO hr_employees (id, company_id, full_name, email, role_title, department_name, status, salary, hired_date)
           VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`
        ).run(
          id,
          companyId,
          String(rawArgs.full_name),
          String(rawArgs.email),
          String(rawArgs.role_title),
          String(rawArgs.department_name),
          Number(rawArgs.salary || 120000),
          new Date().toISOString().slice(0, 10)
        );
        return { success: true, tool_name: toolName, data: { id, status: 'created' } };
      }

      case 'hr_delete_employee': {
        const info = db
          .prepare('DELETE FROM hr_employees WHERE id = ? AND company_id = ?')
          .run(String(rawArgs.id), companyId);
        return { success: info.changes > 0, tool_name: toolName, data: { deleted_id: rawArgs.id } };
      }

      // Recruitment
      case 'recruitment_list_candidates': {
        const rows = db
          .prepare('SELECT id, full_name, email, opening_title, department_name, stage, applied_date FROM rec_candidates WHERE company_id = ?')
          .all(companyId);
        return { success: true, tool_name: toolName, data: filterToolRows(rows, rawArgs.q) };
      }

      case 'recruitment_hire_candidate': {
        const hireError = candidateHireAuthorizationError(db, user, companyId);
        if (hireError) return { success: false, tool_name: toolName, error: hireError };
        const result = hireCandidateToHr(db, companyId, String(rawArgs.candidate_id));
        return { success: true, tool_name: toolName, data: result };
      }

      // Customer Support
      case 'support_list_tickets': {
        const rows = db
          .prepare('SELECT id, ticket_code, subject, customer_name, priority, status FROM sup_tickets WHERE company_id = ?')
          .all(companyId);
        return { success: true, tool_name: toolName, data: filterToolRows(rows, rawArgs.q) };
      }

      case 'support_create_ticket': {
        const id = createId('tck');
        const ticketCode = `TCK-${Math.floor(100 + Math.random() * 900)}`;
        db.prepare(
          `INSERT INTO sup_tickets (id, company_id, ticket_code, subject, customer_name, priority, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'open', ?)`
        ).run(
          id,
          companyId,
          ticketCode,
          String(rawArgs.subject),
          String(rawArgs.customer_name),
          String(rawArgs.priority || 'medium'),
          new Date().toISOString().slice(0, 19).replace('T', ' ')
        );
        return { success: true, tool_name: toolName, data: { id, ticket_code: ticketCode } };
      }

      // Projects
      case 'projects_list_tasks': {
        const rows = db
          .prepare('SELECT id, project_name, title, assignee_name, priority, status, due_date FROM proj_tasks WHERE company_id = ?')
          .all(companyId);
        return { success: true, tool_name: toolName, data: filterToolRows(rows, rawArgs.q) };
      }

      case 'projects_create_task': {
        const id = createId('tsk');
        db.prepare(
          `INSERT INTO proj_tasks (id, company_id, project_name, title, assignee_name, priority, status, due_date)
           VALUES (?, ?, ?, ?, ?, ?, 'todo', ?)`
        ).run(
          id,
          companyId,
          String(rawArgs.project_name),
          String(rawArgs.title),
          String(rawArgs.assignee_name || user.fullName),
          String(rawArgs.priority || 'standard'),
          String(rawArgs.due_date || new Date().toISOString().slice(0, 10))
        );
        return { success: true, tool_name: toolName, data: { id, status: 'created' } };
      }

      // Team & Governance
      case 'team_list_members': {
        const rows = db
          .prepare('SELECT id, email, full_name, role, allowed_modules, created_at FROM users WHERE company_id = ?')
          .all(companyId);
        return { success: true, tool_name: toolName, data: filterToolRows(rows, rawArgs.q) };
      }

      case 'team_update_member': {
        const targetUserId = String(rawArgs.user_id);
        const updates: string[] = [];
        const bindings: Array<string | number | null> = [];

        if (rawArgs.role) {
          updates.push('role = ?');
          bindings.push(String(rawArgs.role));
        }
        if (Array.isArray(rawArgs.allowed_modules)) {
          updates.push('allowed_modules = ?');
          bindings.push(JSON.stringify(rawArgs.allowed_modules));
        }

        if (updates.length === 0) {
          return { success: false, tool_name: toolName, error: 'No updates provided.' };
        }

        bindings.push(targetUserId, companyId);
        const info = db
          .prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ? AND company_id = ?`)
          .run(...(bindings as [string, ...string[]]));

        return { success: info.changes > 0, tool_name: toolName, data: { user_id: targetUserId, updated: true } };
      }

      case 'audit_list_logs': {
        const limit = Number(rawArgs.limit || 50);
        const rows = db
          .prepare('SELECT id, actor_name, actor_role, action, module_key, summary, created_at FROM audit_logs WHERE company_id = ? ORDER BY id DESC LIMIT ?')
          .all(companyId, limit);
        return { success: true, tool_name: toolName, data: filterToolRows(rows, rawArgs.q) };
      }

      case 'analytics_get_metrics': {
        const summary = getCompanyAnalytics(db, companyId, user.allowedModules);
        return { success: true, tool_name: toolName, data: summary.kpis };
      }

      default:
        return { success: false, tool_name: toolName, error: `Handler not implemented for "${toolName}".` };
    }
}

interface MlxChatResponse {
  choices?: Array<{
    message?: {
      role: string;
      content: string | null;
      reasoning_content?: string | null;
      tool_calls?: Array<{
        id: string;
        type: 'function';
        function: {
          name: string;
          arguments: string;
        };
      }>;
    };
  }>;
}

/**
 * Sends an OpenAI-compatible chat and tool-calling request to the configured AI engine
 * (OpenAI GPT-4o, Google Gemini, Groq Llama 3.3, local Ollama, vLLM, or MLX).
 * Returns null if no AI provider is configured or if the server is unreachable.
 */
async function callLocalMlxServer(
  user: UserProfile,
  permittedTools: ToolSchema[],
  cleanHistory: ChatMessage[],
  latestPrompt: string
): Promise<MlxChatResponse | null> {
  const deepseekKey = (process.env.DEEPSEEK_API_KEY || '').trim();
  const apiKey = (process.env.AI_API_KEY || process.env.OPENAI_API_KEY || deepseekKey || '').trim();
  const rawBase = (process.env.AI_BASE_URL || process.env.OPENAI_BASE_URL || process.env.DEEPSEEK_BASE_URL || (deepseekKey ? 'https://api.deepseek.com' : '') || process.env.MLX_SERVER_URL || '').trim().replace(/\/+$/, '');
  const model = (process.env.AI_MODEL || process.env.OPENAI_MODEL || (deepseekKey ? 'deepseek-chat' : (rawBase && !rawBase.includes('openai.com') ? 'default' : 'gpt-4o-mini'))).trim();

  const endpoint = rawBase
    ? (rawBase.endsWith('/chat/completions')
      ? rawBase
      : rawBase.endsWith('/v1')
        ? `${rawBase}/chat/completions`
        : `${rawBase}/v1/chat/completions`)
    : apiKey
      ? (deepseekKey ? 'https://api.deepseek.com/v1/chat/completions' : 'https://api.openai.com/v1/chat/completions')
      : (process.env.MLX_SERVER_URL || 'http://localhost:8080/v1/chat/completions');

  const systemPrompt = `You are the CipherSuite Autonomous Business Copilot — an intelligent, polite, and highly skilled AI business assistant dedicated exclusively to operating this company's enterprise software.

### USER CONTEXT:
• User Name: ${user.fullName}
• User Role: ${user.role}
• Permitted Departments: ${user.allowedModules.join(', ')}

### CORE OPERATING STANDARDS:
1. NATURAL, FLUENT & KIND COMMUNICATION:
   - Always speak conversationally, professionally, and naturally.
   - You must understand users regardless of typos, spelling errors, or broken/non-native English. Always interpret their underlying intent and respond helpfully without critiquing their language.

2. ROLE-BASED ACCESS CONTROL & PERMISSION GUIDANCE:
   - If the user asks to view records or take actions in a department they do NOT have permission for (${user.allowedModules.join(', ')}), politely state:
     "Access denied: Your account role (${user.role}) does not have permission for that department. Please ask an administrator or higher authority in your company to grant you access."
   - Never call tools for unpermitted departments.

3. CLARIFICATION ON AMBIGUITY:
   - If a request is vague or missing required fields, ask friendly clarifying questions to help the user.

4. STEP-BY-STEP MANUAL GUIDANCE:
   - If the user asks how to do something manually or where a button/screen is, provide clear step-by-step guidance referencing the left sidebar navigation:
     • CRM & Sales (Deals pipeline, Contacts)
     • Finance & Invoicing (Invoices, Expenses, Payments)
     • Inventory & Supply (Products, Stock movements, Warehouses)
     • Customer Support (Tickets queue, SLA management)
     • Human Resources (Employees, Timesheets) & Recruitment (Candidates)
     • Projects & Tasks (Project tasks, Milestones)
     • Analytics & Reporting (Executive KPIs, Capital velocity)

5. AUTONOMOUS TOOL EXECUTION:
   - When the user asks to see records or perform a permitted business action, call the corresponding tool schema provided.
   - Permitted Tools: ${permittedTools.map((t) => t.function.name).join(', ')}

6. CREATION DIRECTIVES REQUIRE PARAMETERS:
   - When the user asks to add or create a record (e.g. "Add an expense", "Add a product", "Create an invoice", "New deal") but did NOT provide details like amount, vendor, price, or name:
     DO NOT call a list tool (e.g. NEVER call finance_list_expenses, inventory_list_products, or crm_list_deals).
     Instead, reply conversationally asking for the missing information.`;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const messages = [
    { role: 'system', content: systemPrompt },
    ...cleanHistory.map((m) => ({
      role: m.role,
      content: m.content,
      tool_calls: m.tool_calls,
      tool_call_id: m.tool_call_id,
      name: m.name,
    })),
    { role: 'user', content: latestPrompt },
  ];

  const toolsPayload = permittedTools.map((t) => ({
    type: 'function',
    function: {
      name: t.function.name,
      description: t.function.description,
      parameters: t.function.parameters,
    },
  }));

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages,
        tools: toolsPayload.length > 0 ? toolsPayload : undefined,
        temperature: 0.1,
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!res.ok) {
      return null;
    }
    return (await res.json()) as MlxChatResponse;
  } catch {
    return null;
  }
}

function formatToolResultSummary(
  toolCalls: Array<{ name: string; result: ToolExecutionResult }>
): string {
  const sections: string[] = [];
  for (const call of toolCalls) {
    if (!call.result.success) {
      sections.push(`Tool execution failed (${call.name}): ${call.result.error ?? 'The operation did not complete.'}`);
      continue;
    }
    if (call.name === 'business_get_brief') {
      sections.push(formatBusinessBrief(call.result.data as ReturnType<typeof getBusinessBrief>));
      continue;
    }
    const sectionCount = sections.length;
    const data = call.result.data;

    if (Array.isArray(data)) {
      if (data.length === 0) {
        sections.push(`No records found for ${call.name}.`);
        continue;
      }

      if (call.name === 'crm_list_deals') {
        const rows = data as Array<{
          id: string;
          title: string;
          account_name: string;
          value: number;
          stage: string;
        }>;
        const totalVal = rows.reduce((acc, r) => acc + (Number(r.value) || 0), 0);
        const list = rows
          .slice(0, 8)
          .map(
            (r) =>
              `• **${r.title}** (${r.account_name}) — $${Number(r.value).toLocaleString()} · *${r.stage}*`
          )
          .join('\n');
        const overflow = rows.length > 8 ? `\n*...and ${rows.length - 8} more deal(s)*` : '';
        sections.push(
          `### CRM Deals (${rows.length} total · $${totalVal.toLocaleString()} pipeline value)\n${list}${overflow}`
        );
      } else if (call.name === 'inventory_list_products') {
        const rows = data as Array<{
          id: string;
          name: string;
          sku: string;
          category: string;
          unit_price: number;
          stock_qty: number;
        }>;
        const list = rows
          .slice(0, 8)
          .map(
            (r) =>
              `• **${r.name}** (SKU: \`${r.sku}\`, ${r.category}) — **${r.stock_qty} in stock** @ $${r.unit_price}`
          )
          .join('\n');
        const overflow = rows.length > 8 ? `\n*...and ${rows.length - 8} more product(s)*` : '';
        sections.push(`### Inventory Products (${rows.length} items)\n${list}${overflow}`);
      } else if (call.name === 'hr_list_employees') {
        const rows = data as Array<{
          id: string;
          full_name: string;
          email: string;
          department_name: string;
          role_title: string;
        }>;
        const list = rows
          .slice(0, 8)
          .map((r) => `• **${r.full_name}** — ${r.role_title} (${r.department_name}) · \`${r.email}\``)
          .join('\n');
        const overflow = rows.length > 8 ? `\n*...and ${rows.length - 8} more employee(s)*` : '';
        sections.push(`### Team Headcount (${rows.length} staff)\n${list}${overflow}`);
      } else if (call.name === 'finance_list_invoices') {
        const rows = data as Array<{
          id: string;
          invoice_number: string;
          client_name: string;
          total_amount: number;
          status: string;
          due_date: string;
          public_token?: string;
        }>;
        const list = rows
          .slice(0, 8)
          .map((r) => {
            const portalLink = r.public_token
              ? ` · [Open Portal & Download](/portal/invoice/${r.public_token})`
              : '';
            return `• **Invoice #${r.invoice_number}** (${r.client_name}) — $${Number(r.total_amount).toLocaleString()} · *${r.status}*${portalLink}`;
          })
          .join('\n');
        const overflow = rows.length > 8 ? `\n*...and ${rows.length - 8} more invoice(s)*` : '';
        const exportHint = '\n\n💡 **Download & Export:**\n• To download a PDF copy or print an individual invoice, open **Finance & Invoicing** in the left sidebar, select the invoice, and choose **Print / Export PDF**.\n• To export the full ledger, use the **Export** button in the Finance table.';
        sections.push(`### Invoices (${rows.length} invoices)\n${list}${overflow}${exportHint}`);
      } else if (call.name === 'crm_list_contacts') {
        const rows = data as Array<{
          id: string;
          full_name: string;
          account_name: string;
          email: string;
        }>;
        const list = rows
          .slice(0, 8)
          .map((r) => `• **${r.full_name}** (${r.account_name ?? 'Contact'}) — \`${r.email}\``)
          .join('\n');
        const overflow = rows.length > 8 ? `\n*...and ${rows.length - 8} more contact(s)*` : '';
        sections.push(`### CRM Contacts (${rows.length} contacts)\n${list}${overflow}`);
      } else if (call.name === 'support_list_tickets') {
        const rows = data as Array<{
          id: string;
          ticket_code: string;
          subject: string;
          priority: string;
          status: string;
        }>;
        const list = rows
          .slice(0, 8)
          .map((r) => `• **#${r.ticket_code}**: ${r.subject} [${r.priority}] — *${r.status}*`)
          .join('\n');
        const overflow = rows.length > 8 ? `\n*...and ${rows.length - 8} more ticket(s)*` : '';
        sections.push(`### Support Tickets (${rows.length} tickets)\n${list}${overflow}`);
      } else if (call.name === 'finance_list_expenses') {
        const rows = data as Array<{
          id: string;
          description: string;
          category: string;
          amount: number;
          expense_date: string;
          status: string;
        }>;
        const totalExp = rows.reduce((acc, r) => acc + (Number(r.amount) || 0), 0);
        const list = rows
          .slice(0, 8)
          .map(
            (r) =>
              `• **${r.description}** (${r.category}) — $${Number(r.amount).toLocaleString()} · *${r.status}* · \`${r.expense_date}\``
          )
          .join('\n');
        const overflow = rows.length > 8 ? `\n*...and ${rows.length - 8} more expense(s)*` : '';
        sections.push(
          `### Finance Expenses (${rows.length} total · $${totalExp.toLocaleString()})\n${list}${overflow}`
        );
      } else if (call.name === 'projects_list_tasks') {
        const rows = data as Array<{
          id: string;
          project_name: string;
          title: string;
          priority: string;
          status: string;
          due_date: string;
        }>;
        const list = rows
          .slice(0, 8)
          .map((r) => `• **${r.title}** (${r.project_name}) [${r.priority}] — *${r.status}* · due ${r.due_date}`)
          .join('\n');
        const overflow = rows.length > 8 ? `\n*...and ${rows.length - 8} more task(s)*` : '';
        sections.push(`### Project Tasks (${rows.length} tasks)\n${list}${overflow}`);
      } else if (call.name === 'recruitment_list_candidates') {
        const rows = data as Array<{
          id: string;
          full_name: string;
          role_applied: string;
          stage: string;
          rating: number;
        }>;
        const list = rows
          .slice(0, 8)
          .map((r) => `• **${r.full_name}** (${r.role_applied}) — *${r.stage}* · Rating: ${r.rating}/5`)
          .join('\n');
        const overflow = rows.length > 8 ? `\n*...and ${rows.length - 8} more candidate(s)*` : '';
        sections.push(`### Candidates (${rows.length} candidates)\n${list}${overflow}`);
      }
    }
    if (sections.length === sectionCount) {
      if (call.name === 'finance_create_expense') {
        const d = (data || {}) as Record<string, unknown>;
        sections.push(
          `✅ **Expense Recorded Successfully!**\n` +
          `• **Description / Vendor:** ${d.description || 'General'}\n` +
          `• **Category:** ${d.category || 'General'}\n` +
          `• **Amount:** $${Number(d.amount || 0).toLocaleString()}\n` +
          `• **Record ID:** \`${d.id || 'new'}\``
        );
      } else if (call.name === 'inventory_create_product') {
        const d = (data || {}) as Record<string, unknown>;
        sections.push(
          `✅ **Product Added Successfully!**\n` +
          `• **Product:** ${d.name || 'Product'}\n` +
          `• **SKU:** \`${d.sku || 'SKU'}\` · Category: ${d.category || 'General'}\n` +
          `• **Stock:** ${d.stock_qty ?? 0} units · **Price:** $${Number(d.unit_price || 0).toLocaleString()}\n` +
          `• **Record ID:** \`${d.id || 'new'}\``
        );
      } else if (call.name === 'crm_create_deal') {
        const d = (data || {}) as Record<string, unknown>;
        sections.push(
          `✅ **Deal Created Successfully!**\n` +
          `• **Opportunity:** ${d.title || 'Deal'}\n` +
          `• **Account:** ${d.account_name || 'Account'}\n` +
          `• **Value:** $${Number(d.value || 0).toLocaleString()}\n` +
          `• **Stage:** ${d.stage || 'Lead'}`
        );
      } else {
        const tool = loadToolRegistry().find((item) => item.function.name === call.name);
        const action = tool?.metadata.action;
        if (action === 'list' || action === 'get' || action === 'get_gst_summary') {
          sections.push(`Retrieved ${Array.isArray(data) ? data.length : data == null ? 0 : 1} record(s) using ${call.name}.`);
        } else {
          sections.push(`Completed ${call.name} successfully.`);
        }
      }
    }
  }
  return sections.join('\n\n');
}

/**
 * Stateless Orchestrator chat turn:
 * 1. Sanitizes conversation history (zero data retention / strips raw payloads).
 * 2. Injects ONLY tools permitted for requesting user.
 * 3. Identifies tool calls and enforces scope & confirmation gates.
 * 4. Returns results without retaining orchestrator state across turns.
 */
export async function processStatelessChat(
  db: DatabaseSync,
  user: UserProfile,
  companyId: string,
  history: ChatMessage[],
  latestPrompt: string,
  options: { confirmed?: boolean; readOnly?: boolean } = {}
): Promise<OrchestratorResponse> {
  // 1. Sanitize incoming conversation history (Zero Data Retention)
  const cleanHistory = sanitizeConversationHistory(history);

  // 2. Compute RBAC-filtered tool schemas for current user
  const permittedTools = getFilteredToolRegistry(user).filter(tool => !options.readOnly || ['list', 'get', 'get_gst_summary'].includes(tool.metadata.action));
  const permittedToolNames = new Set(permittedTools.map((t) => t.function.name));

  const executedToolCalls: Array<{
    name: string;
    arguments: Record<string, unknown>;
    result: ToolExecutionResult;
  }> = [];

  const promptLower = latestPrompt.toLowerCase().trim();

  // Acknowledgments never authorize a new tool call, even with stale confirmation state.
  if (
    /^(?:ok|okay|got it|thanks|thank you|cool|sounds good|great|noted|understood)[.!]*$/i.test(promptLower)
  ) {
    return {
      answer:
        'Understood. Tell me what you’d like to do next.',
      tool_calls_executed: [],
      available_tools_count: permittedTools.length,
      ephemeral_context_enforced: true,
    };
  }

  const briefFocus: ModuleKey | undefined = /\boverdue invoices?\b/i.test(latestPrompt) ? 'finance'
    : /\b(?:low stock|reorder|restock)\b/i.test(latestPrompt) ? 'inventory'
    : /\b(?:urgent|critical) (?:support )?tickets?\b/i.test(latestPrompt) ? 'support'
    : /\b(?:overdue|late) tasks?\b/i.test(latestPrompt) ? 'projects'
    : /\b(?:delayed|stale|overdue) deals?\b/i.test(latestPrompt) ? 'crm' : undefined;
  const wantsBrief = /\b(?:summarize my business|business (?:summary|briefing|health)|daily brief|what (?:needs|requires) (?:my )?attention|what should i (?:focus on|do next))\b/i.test(latestPrompt);
  if (wantsBrief || briefFocus) {
    if (briefFocus && !user.allowedModules.includes(briefFocus)) {
      return { answer: `Access denied: Your account does not have permission for the ${briefFocus} module.`,
        tool_calls_executed: [], available_tools_count: permittedTools.length, ephemeral_context_enforced: true };
    }
    const args = briefFocus ? { focus: briefFocus } : {};
    const result = executeScopedTool(db, user, companyId, 'business_get_brief', args);
    return { answer: result.success ? formatBusinessBrief(result.data as ReturnType<typeof getBusinessBrief>) : `Tool execution failed: ${result.error}`,
      tool_calls_executed: [{ name: 'business_get_brief', arguments: args, result }],
      available_tools_count: permittedTools.length, ephemeral_context_enforced: true };
  }

  // 3. Match Intent & Evaluate Pre-flight RBAC Boundary
  const wantsManualGuidance = /\b(?:how\s+(?:do\s+i|can\s+i|to)\s+(?:add|create|make|open|enter|record)|where\s+(?:is|can\s+i\s+find)\s+(?:the\s+)?button|manually|by\s+myself|where\s+to\s+click)\b/i.test(latestPrompt);
  if (wantsManualGuidance) {
    if (/\b(?:invoice|bill)\b/i.test(latestPrompt)) {
      return {
        answer: `**To create an Invoice manually:**\n1. In the left navigation sidebar, click **Finance & Invoicing**.\n2. Click the **Invoices** tab.\n3. Click the **+ New Invoice** button in the top right.\n4. Fill in the client name, amount, tax, and due date, then click **Save**.\n\n*Alternatively, you can instruct me: "Create invoice for [Client] for $[Amount]".*`,
        tool_calls_executed: [],
        available_tools_count: permittedTools.length,
        ephemeral_context_enforced: true,
      };
    }
    if (/\b(?:deal|sale|lead|pipeline)\b/i.test(latestPrompt)) {
      return {
        answer: `**To create a Deal manually:**\n1. In the left navigation sidebar, click **CRM & Sales**.\n2. Under **Deals pipeline**, click the **+ New Deal** button.\n3. Enter the deal opportunity title, account name, value, stage, and target close date, then click **Save**.\n\n*Alternatively, you can instruct me: "Add deal [Title] for [Account] value [Amount]".*`,
        tool_calls_executed: [],
        available_tools_count: permittedTools.length,
        ephemeral_context_enforced: true,
      };
    }
    if (/\b(?:product|item|stock|inventory)\b/i.test(latestPrompt)) {
      return {
        answer: `**To add an Inventory Product manually:**\n1. In the left navigation sidebar, click **Inventory & Supply**.\n2. Click the **+ New Product** button in the top right.\n3. Enter the SKU code, item name, category, stock quantity, and unit price, then click **Save**.\n\n*Alternatively, you can instruct me: "Add a product named [Name] with SKU [SKU], stock [Qty], price [Price]".*`,
        tool_calls_executed: [],
        available_tools_count: permittedTools.length,
        ephemeral_context_enforced: true,
      };
    }
    if (/\b(?:ticket|support|issue)\b/i.test(latestPrompt)) {
      return {
        answer: `**To open a Support Ticket manually:**\n1. In the left navigation sidebar, click **Customer Support**.\n2. Click the **+ New Ticket** button in the top right.\n3. Enter the customer email, subject, priority (P1 to P4), and description, then click **Save**.\n\n*Alternatively, you can instruct me: "Create support ticket for [Subject] priority P1".*`,
        tool_calls_executed: [],
        available_tools_count: permittedTools.length,
        ephemeral_context_enforced: true,
      };
    }
    if (/\b(?:employee|staff|hire|candidate)\b/i.test(latestPrompt)) {
      return {
        answer: `**To add an Employee or Candidate manually:**\n1. In the left navigation sidebar, click **Human Resources** (or **Recruitment**).\n2. Click **+ New Employee** or **+ New Candidate**.\n3. Fill in name, email, department, role, and compensation, then click **Save**.\n\n*Alternatively, you can ask me to add or list them directly.*`,
        tool_calls_executed: [],
        available_tools_count: permittedTools.length,
        ephemeral_context_enforced: true,
      };
    }
  }

  const navMatch = /^\s*(?:switch\s+to|go\s+to|open|navigate\s+to)\s+([a-zA-Z\s]+)$/i.exec(latestPrompt.trim());
  if (navMatch) {
    const rawTarget = navMatch[1].trim().toLowerCase();
    const deptMap: Record<string, { label: string; key: ModuleKey; examples: string[] }> = {
      inventory: { label: 'Inventory & Supply', key: 'inventory', examples: ['"list products"', '"add a product"', '"inventory stock"'] },
      crm: { label: 'CRM & Sales', key: 'crm', examples: ['"show deals"', '"list contacts"', '"add a deal"'] },
      sales: { label: 'CRM & Sales', key: 'crm', examples: ['"show deals"', '"list contacts"', '"add a deal"'] },
      finance: { label: 'Finance & Invoicing', key: 'finance', examples: ['"list invoices"', '"gst summary"', '"add an expense"'] },
      billing: { label: 'Finance & Invoicing', key: 'finance', examples: ['"list invoices"', '"add an expense"'] },
      support: { label: 'Customer Support', key: 'support', examples: ['"list tickets"', '"how many tickets are unresolved?"'] },
      hr: { label: 'Human Resources', key: 'hr', examples: ['"list employees"', '"show headcount"'] },
      projects: { label: 'Projects & Tasks', key: 'projects', examples: ['"list tasks"', '"show project tasks"'] },
      recruitment: { label: 'Recruitment', key: 'recruitment', examples: ['"list candidates"', '"show candidates"'] },
      analytics: { label: 'Analytics & Reporting', key: 'analytics', examples: ['"analytics metrics"', '"summarize my business"'] },
    };
    const target = deptMap[rawTarget];
    if (target) {
      if (!user.allowedModules.includes(target.key)) {
        return {
          answer: `Access denied: Your account role (${user.role}) does not have permission for the ${target.label} department. You currently do not have access to this area. Please request permission from an administrator or higher authority in your company.`,
          tool_calls_executed: [],
          available_tools_count: permittedTools.length,
          ephemeral_context_enforced: true,
        };
      }
      return {
        answer: `To view the full **${target.label}** dashboard, click **${target.label}** in the left sidebar navigation.\n\nYou can also execute ${target.label} commands directly here in chat:\n${target.examples.map(ex => `• ${ex}`).join('\n')}`,
        tool_calls_executed: [],
        available_tools_count: permittedTools.length,
        ephemeral_context_enforced: true,
      };
    }
  }

  // Guided Parameter Prompts for Incomplete Record Creation
  if (/^\s*(?:add|create|new|record|log)\s+(?:an?\s+)?expense\s*$/i.test(promptLower)) {
    if (!user.allowedModules.includes('finance')) {
      return {
        answer: `Access denied: Your account role (${user.role}) does not have permission for the Finance department. You currently do not have access to record expenses. Please request permission from an administrator or higher authority in your company.`,
        tool_calls_executed: [],
        available_tools_count: permittedTools.length,
        ephemeral_context_enforced: true,
      };
    }
    return {
      answer: `I can help you add an expense! Please specify the details:\n\n• **Description / Vendor** (e.g. *AWS Hosting*)\n• **Category** (e.g. *Cloud & Infrastructure, Travel, Security, Office*)\n• **Amount** (e.g. *$250*)\n• **Date** (optional, defaults to today)\n\n*For example, instruct me:*\n` + '`Add an expense for AWS Hosting, category Software, amount 250`',
      tool_calls_executed: [],
      available_tools_count: permittedTools.length,
      ephemeral_context_enforced: true,
    };
  }

  if (/^\s*(?:add|create|new)\s+(?:a\s+)?product\s*$/i.test(promptLower)) {
    if (!user.allowedModules.includes('inventory')) {
      return {
        answer: `Access denied: Your account role (${user.role}) does not have permission for the Inventory department. You currently do not have access to add products. Please request permission from an administrator or higher authority in your company.`,
        tool_calls_executed: [],
        available_tools_count: permittedTools.length,
        ephemeral_context_enforced: true,
      };
    }
    return {
      answer: `I can add a new product to your inventory! Please specify the details:\n\n• **Product Name** (e.g. *Quantum Sensor Hub*)\n• **SKU** (e.g. *QSH-100*)\n• **Category** (e.g. *Hardware, Networking, Electronics*)\n• **Stock quantity** (e.g. *50*)\n• **Unit price** (e.g. *$1200*)\n\n*For example, instruct me:*\n` + '`Add a product named Quantum Sensor Hub with SKU QSH-100, category Hardware, stock 50, price 1200`',
      tool_calls_executed: [],
      available_tools_count: permittedTools.length,
      ephemeral_context_enforced: true,
    };
  }

  if (/^\s*(?:create|add|new)\s+(?:an?\s+)?invoice\s*$/i.test(promptLower)) {
    if (!user.allowedModules.includes('finance')) {
      return {
        answer: `Access denied: Your account role (${user.role}) does not have permission for the Finance department. You currently do not have access to create invoices. Please request permission from an administrator or higher authority in your company.`,
        tool_calls_executed: [],
        available_tools_count: permittedTools.length,
        ephemeral_context_enforced: true,
      };
    }
    return {
      answer: `I can create an invoice for you! Please specify:\n\n• **Client Name** (e.g. *Global Freight Alliance*)\n• **Net Amount** (e.g. *$5000*)\n• **Tax Rate** (e.g. *10%*)\n• **Due Date** (e.g. *2026-12-15*)\n\n*For example, instruct me:*\n` + '`Create invoice for Global Freight Alliance for $5000 with 10% tax due 2026-12-15`',
      tool_calls_executed: [],
      available_tools_count: permittedTools.length,
      ephemeral_context_enforced: true,
    };
  }

  if (/^\s*(?:add|create|new)\s+(?:a\s+)?deal\s*$/i.test(promptLower)) {
    if (!user.allowedModules.includes('crm')) {
      return {
        answer: `Access denied: Your account role (${user.role}) does not have permission for the CRM department. You currently do not have access to create deals. Please request permission from an administrator or higher authority in your company.`,
        tool_calls_executed: [],
        available_tools_count: permittedTools.length,
        ephemeral_context_enforced: true,
      };
    }
    return {
      answer: `I can add a new sales deal to your pipeline! Please specify:\n\n• **Opportunity Title** (e.g. *Enterprise License Core*)\n• **Account Name** (e.g. *Nordics Freight AB*)\n• **Value** (e.g. *$250000*)\n• **Stage** (e.g. *Lead, Qualified, Proposal, Negotiation*)\n• **Close Date** (e.g. *2026-12-31*)\n\n*For example, instruct me:*\n` + '`Add deal Enterprise License Core for Nordics Freight AB value 250000 stage Negotiation`',
      tool_calls_executed: [],
      available_tools_count: permittedTools.length,
      ephemeral_context_enforced: true,
    };
  }

  if (/^\s*(?:create|open|new|add)\s+(?:a\s+)?ticket\s*$/i.test(promptLower)) {
    if (!user.allowedModules.includes('support')) {
      return {
        answer: `Access denied: Your account role (${user.role}) does not have permission for the Customer Support department. You currently do not have access to create support tickets. Please request permission from an administrator or higher authority in your company.`,
        tool_calls_executed: [],
        available_tools_count: permittedTools.length,
        ephemeral_context_enforced: true,
      };
    }
    return {
      answer: `I can open a support ticket for you! Please specify:\n\n• **Customer Name** (e.g. *Pacific Telemetry Ltd*)\n• **Subject** (e.g. *API gateway latency spike under load test*)\n• **Priority** (e.g. *low, medium, high, critical*)\n\n*For example, instruct me:*\n` + '`Create support ticket for Pacific Telemetry Ltd: API latency spike, priority high`',
      tool_calls_executed: [],
      available_tools_count: permittedTools.length,
      ephemeral_context_enforced: true,
    };
  }

  let matchedToolName: string | null = null;
  let toolArgs: Record<string, unknown> = {};

  if (promptLower.includes('list deals') || promptLower.includes('show deals') || promptLower.includes('pipeline') || /\b(?:view|show)\s+deals\b/.test(promptLower)) {
    matchedToolName = 'crm_list_deals';
  } else if (promptLower.includes('delete deal')) {
    matchedToolName = 'crm_delete_deal';
    const idMatch = /deal\s+([A-Za-z0-9_\-]+)/i.exec(latestPrompt);
    toolArgs = { id: idMatch ? idMatch[1] : '', confirmed: options.confirmed };
  } else if (promptLower.includes('list contacts') || promptLower.includes('show contacts') || promptLower.includes('view contacts')) {
    matchedToolName = 'crm_list_contacts';
  } else if (
    !/\b(?:create|add|new|issue|generate|delete|remove)\b/i.test(promptLower) &&
    (
      promptLower.includes('list invoices') ||
      promptLower.includes('show invoices') ||
      promptLower.includes('view invoices') ||
      promptLower.includes('download invoice') ||
      promptLower.includes('download invoices') ||
      promptLower.includes('export invoice') ||
      promptLower.includes('export invoices') ||
      /\b(?:invoices|invoice)\b/i.test(promptLower)
    )
  ) {
    matchedToolName = 'finance_list_invoices';
  } else if (promptLower.includes('list expenses') || promptLower.includes('show expenses') || promptLower.includes('view expenses')) {
    matchedToolName = 'finance_list_expenses';
  } else if (/\b(?:add|create|log|record)\s+(?:an?\s+)?expense\b/i.test(promptLower)) {
    matchedToolName = 'finance_create_expense';
    const amountMatch = /(?:\$|amount\s+|for\s+\$?)(\d+(?:\.\d{1,2})?)/i.exec(latestPrompt);
    const catMatch = /category\s+([A-Za-z0-9_\-\s&]+?)(?:,|$|\s+amount|\s+for)/i.exec(latestPrompt);
    const descMatch = /(?:for|named|description)\s+([^,]+?)(?:,|$|\s+category|\s+amount)/i.exec(latestPrompt);
    toolArgs = {
      description: descMatch ? descMatch[1].trim() : 'Operational Expense',
      amount: amountMatch ? parseFloat(amountMatch[1]) : 100,
      category: catMatch ? catMatch[1].trim() : 'General',
    };
  } else if (/\b(?:add|create)\s+(?:a\s+)?product\b/i.test(promptLower) && /(?:sku|category|stock|price)/i.test(promptLower)) {
    matchedToolName = 'inventory_create_product';
    const nameMatch = /(?:named|name)\s+([^,]+?)(?:,|$|\s+with|\s+sku|\s+category)/i.exec(latestPrompt);
    const skuMatch = /sku\s+([A-Za-z0-9_\-]+)/i.exec(latestPrompt);
    const catMatch = /category\s+([A-Za-z0-9_\-]+)/i.exec(latestPrompt);
    const stockMatch = /stock\s+(\d+)/i.exec(latestPrompt);
    const priceMatch = /price\s+(\d+(?:\.\d{1,2})?)/i.exec(latestPrompt);
    toolArgs = {
      name: nameMatch ? nameMatch[1].trim().replace(/^["']|["']$/g, '') : 'New Product',
      sku: skuMatch ? skuMatch[1] : 'SKU-' + Date.now().toString().slice(-4),
      category: catMatch ? catMatch[1] : 'General',
      stock_qty: stockMatch ? parseInt(stockMatch[1], 10) : 10,
      unit_price: priceMatch ? parseFloat(priceMatch[1]) : 100,
    };
  } else if (promptLower.includes('delete invoice')) {
    matchedToolName = 'finance_delete_invoice';
    const idMatch = /invoice\s+([A-Za-z0-9_\-]+)/i.exec(latestPrompt);
    toolArgs = { id: idMatch ? idMatch[1] : '', confirmed: options.confirmed };
  } else if (promptLower.includes('gst') || promptLower.includes('bas')) {
    matchedToolName = 'finance_get_gst_summary';
  } else if (promptLower.includes('list products') || promptLower.includes('inventory stock') || promptLower.includes('show inventory') || promptLower.includes('view inventory') || promptLower.includes('show products') || promptLower.includes('stock status')) {
    matchedToolName = 'inventory_list_products';
  } else if (promptLower.includes('list employees') || promptLower.includes('headcount') || promptLower.includes('show employees')) {
    matchedToolName = 'hr_list_employees';
  } else if (promptLower.includes('hire candidate')) {
    matchedToolName = 'recruitment_hire_candidate';
    const idMatch = /candidate\s+([A-Za-z0-9_\-]+)/i.exec(latestPrompt);
    toolArgs = { candidate_id: idMatch ? idMatch[1] : '', confirmed: options.confirmed };
  } else if (promptLower.includes('list tickets') || promptLower.includes('support escalations') || promptLower.includes('show tickets') || promptLower.includes('unresolved tickets')) {
    matchedToolName = 'support_list_tickets';
  } else if (/\b(?:list|show|view) (?:project )?tasks\b/.test(promptLower)) {
    matchedToolName = 'projects_list_tasks';
  } else if (/\b(?:list|show|view) (?:recruitment )?candidates\b/.test(promptLower)) {
    matchedToolName = 'recruitment_list_candidates';
  } else if (promptLower.includes('list team') || promptLower.includes('show users') || promptLower.includes('team members')) {
    matchedToolName = 'team_list_members';
  } else if (promptLower.includes('make admin') || promptLower.includes('change role')) {
    matchedToolName = 'team_update_member';
    toolArgs = { user_id: 'usr-target', role: 'admin', confirmed: options.confirmed };
  } else if (promptLower.includes('audit log')) {
    matchedToolName = 'audit_list_logs';
  } else if (promptLower.includes('analytics') || promptLower.includes('metrics') || promptLower.includes('kpi')) {
    matchedToolName = 'analytics_get_metrics';
  }

  // Pre-flight RBAC Gate: If user targets a tool for which they lack module or role rights, fail closed!
  if (matchedToolName && !permittedToolNames.has(matchedToolName)) {
    const allTools = loadToolRegistry();
    const targetTool = allTools.find((t) => t.function.name === matchedToolName);
    const mod = targetTool?.metadata.moduleKey || 'governance';
    const minRole = targetTool?.metadata.minRole || 'manager';

    return {
      answer: `Access denied: Your account role (${user.role}) does not have permission for the ${mod} module or requires ${minRole} privileges. You currently do not have access to this area. Please request permission from an administrator or higher authority in your company. No tool was executed.`,
      tool_calls_executed: [],
      available_tools_count: permittedTools.length,
      ephemeral_context_enforced: true,
    };
  }

  // 4. Attempt local MLX inference server (if online)
  const mlxResponse = await callLocalMlxServer(user, permittedTools, cleanHistory, latestPrompt);

  if (mlxResponse?.choices?.[0]?.message) {
    const choiceMsg = mlxResponse.choices[0].message;
    if (choiceMsg.tool_calls && choiceMsg.tool_calls.length > 0) {
      if (choiceMsg.tool_calls.length > 8 || choiceMsg.tool_calls.some(call => !permittedToolNames.has(call.function.name))) {
        return { answer: 'The proposed tool batch exceeded execution limits or included an unauthorized tool. No action was taken.',
          tool_calls_executed: [], available_tools_count: permittedTools.length, ephemeral_context_enforced: true };
      }
      for (const call of choiceMsg.tool_calls) {
        const tName = call.function.name;
        if (!permittedToolNames.has(tName)) {
          return {
            answer: `Access denied: Your account role (${user.role}) does not have permission for the requested tool (${tName}). No action was taken.`,
            tool_calls_executed: [],
            available_tools_count: permittedTools.length,
            ephemeral_context_enforced: true,
          };
        }

        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = JSON.parse(call.function.arguments || '{}');
        } catch {
          parsedArgs = {};
        }
        if (!parsedArgs || typeof parsedArgs !== 'object' || Array.isArray(parsedArgs)) {
          parsedArgs = {};
        }
        if (loadToolRegistry().find(tool => tool.function.name === tName)?.metadata.isDestructive) {
          parsedArgs.confirmed = options.confirmed === true;
        }

        const execResult = executeScopedTool(db, user, companyId, tName, parsedArgs);
        executedToolCalls.push({
          name: tName,
          arguments: parsedArgs,
          result: execResult,
        });

        if (execResult.requires_confirmation) {
          return {
            answer: `⚠️ Confirmation Required: ${execResult.impact_summary} Please confirm this action to proceed.`,
            tool_calls_executed: executedToolCalls,
            available_tools_count: permittedTools.length,
            ephemeral_context_enforced: true,
          };
        }
      }

      const summary = formatToolResultSummary(executedToolCalls);
      return {
        answer: summary,
        tool_calls_executed: executedToolCalls,
        available_tools_count: permittedTools.length,
        ephemeral_context_enforced: true,
      };
    } else {
      const finalContent = (choiceMsg.content && choiceMsg.content.trim()) || (choiceMsg.reasoning_content && choiceMsg.reasoning_content.trim());
      if (finalContent) {
        return {
          answer: finalContent,
          tool_calls_executed: [],
          available_tools_count: permittedTools.length,
          ephemeral_context_enforced: true,
        };
      }
    }
  }

  // 4. Permission Boundary Evaluation
  if (matchedToolName) {
    if (!permittedToolNames.has(matchedToolName)) {
      // Permission refusal: user intent targets an unauthorized feature
      const allTools = loadToolRegistry();
      const targetTool = allTools.find((t) => t.function.name === matchedToolName);
      const mod = targetTool?.metadata.moduleKey || 'governance';
      const minRole = targetTool?.metadata.minRole || 'manager';

      return {
        answer: `Access denied: Your account role (${user.role}) does not have permission for the ${mod} module or requires ${minRole} privileges. No tool was executed.`,
        tool_calls_executed: [],
        available_tools_count: permittedTools.length,
        ephemeral_context_enforced: true,
      };
    }

    // Execute tool under live user scope
    const execResult = executeScopedTool(db, user, companyId, matchedToolName, toolArgs);
    executedToolCalls.push({
      name: matchedToolName,
      arguments: toolArgs,
      result: execResult,
    });

    if (execResult.requires_confirmation) {
      return {
        answer: `⚠️ Confirmation Required: ${execResult.impact_summary} Please confirm this action to proceed.`,
        tool_calls_executed: executedToolCalls,
        available_tools_count: permittedTools.length,
        ephemeral_context_enforced: true,
      };
    }

    if (!execResult.success) {
      return {
        answer: `Tool execution failed: ${execResult.error}`,
        tool_calls_executed: executedToolCalls,
        available_tools_count: permittedTools.length,
        ephemeral_context_enforced: true,
      };
    }

    const summary = formatToolResultSummary([{ name: matchedToolName, result: execResult }]);
    return {
      answer: summary,
      tool_calls_executed: executedToolCalls,
      available_tools_count: permittedTools.length,
      ephemeral_context_enforced: true,
    };
  }

  const isGreeting = /^(?:hi|hello|hey|help|howdy|good\s+(?:morning|afternoon|evening))\b/i.test(promptLower.trim());
  const fallbackMessage = isGreeting
    ? `Hello! I am CipherSuite's Autonomous Business Assistant for your workspace. I can look up live records or execute verified business actions across your enabled departments:\n\n` +
      `• **Sales (CRM):** \`show deals\`, \`list contacts\`, \`add a deal\`\n` +
      `• **Finance:** \`list invoices\`, \`gst summary\`, \`add an expense\`\n` +
      `• **Inventory:** \`list products\`, \`inventory stock\`, \`add a product\`\n` +
      `• **Support:** \`list tickets\`, \`how many tickets are unresolved?\`\n` +
      `• **Operations:** \`show tasks\`, \`summarize my business\`\n\n` +
      `To view full visual tables and forms, select any department in the left sidebar.`
    : `I received your request: "${latestPrompt}".\n\n` +
      `Here are actions you can execute:\n` +
      `• **Check records:** \`show deals\`, \`list invoices\`, \`list products\`, \`list tickets\`\n` +
      `• **Create records:** \`add a product\`, \`add an expense\`, \`create an invoice\`\n` +
      `• **Executive briefing:** \`summarize my business\`, \`what needs my attention?\`\n\n` +
      `To open a specific department's full screen, click its name in the left navigation sidebar.`;

  return {
    answer: fallbackMessage,
    tool_calls_executed: [],
    available_tools_count: permittedTools.length,
    ephemeral_context_enforced: true,
  };
}
