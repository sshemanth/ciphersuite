import { DatabaseSync } from 'node:sqlite';
import type { PolicySnapshot } from '../src/types/execution';
import { createId } from './db';
import { recordAuditLog } from './domainServices';
import {
  createSignedPolicySnapshot,
  isAiReceiptsEnabled,
} from './evidence/aiAccountability';
import { appendProofEvent, sha256Hex } from './evidence/proofEngine';
import type { AuthenticatedContext } from './app';

export interface McpToolDefinition {
  name: string;
  description: string;
  vertical: 'real_estate' | 'construction' | 'finance';
  requiresHitl: boolean;
  inputSchema: {
    type: 'object';
    properties: Record<string, { type: string; description?: string }>;
    required?: string[];
  };
}

export const VERTICAL_MCP_TOOLS: McpToolDefinition[] = [
  // 1. Read-Only Tools (requiresHitl: false)
  {
    name: 're_list_units',
    description: 'Query real estate inventory units for the tenant company with optional project/status filters.',
    vertical: 'real_estate',
    requiresHitl: false,
    inputSchema: {
      type: 'object',
      properties: {
        projectName: { type: 'string', description: 'Filter by project name' },
        status: { type: 'string', description: 'Filter by unit status (Available, Blocked, Booked, Sold)' },
      },
    },
  },
  {
    name: 're_list_broker_leads',
    description: 'List channel partner broker leads and pipeline stages for the company.',
    vertical: 'real_estate',
    requiresHitl: false,
    inputSchema: {
      type: 'object',
      properties: {
        stage: { type: 'string', description: 'Filter by lead stage (Registered, Site_Visit, Negotiation, Booked)' },
      },
    },
  },
  {
    name: 're_generate_cost_sheet',
    description: 'Generate accurate pricing breakdown, floor rise, taxes and milestone schedule for a property unit.',
    vertical: 'real_estate',
    requiresHitl: false,
    inputSchema: {
      type: 'object',
      properties: {
        unitId: { type: 'string', description: 'Target Unit ID to price' },
      },
      required: ['unitId'],
    },
  },
  {
    name: 'const_list_boq_items',
    description: 'List Bill of Quantities (BOQ) line items, estimated vs executed quantities and unit rates.',
    vertical: 'construction',
    requiresHitl: false,
    inputSchema: {
      type: 'object',
      properties: {
        projectName: { type: 'string', description: 'Filter by construction project' },
      },
    },
  },
  {
    name: 'const_list_dprs',
    description: 'Retrieve site engineer Daily Progress Reports (DPRs), weather logs and completed quantities.',
    vertical: 'construction',
    requiresHitl: false,
    inputSchema: {
      type: 'object',
      properties: {
        projectName: { type: 'string', description: 'Filter by project name' },
      },
    },
  },
  {
    name: 'const_list_purchase_orders',
    description: 'List material and contractor purchase orders for site construction.',
    vertical: 'construction',
    requiresHitl: false,
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', description: 'Filter by status (ordered, delivered, paid)' },
      },
    },
  },

  // 2. Financial & Inventory Write Tools (requiresHitl: true)
  {
    name: 're_update_unit_status',
    description: 'Transition unit status (Available, Blocked, Booked, Sold) and optionally trigger milestone payment schedules.',
    vertical: 'real_estate',
    requiresHitl: true,
    inputSchema: {
      type: 'object',
      properties: {
        unitId: { type: 'string', description: 'Unit ID to update' },
        status: { type: 'string', description: 'Target status (Available, Blocked, Booked, Sold)' },
        buyerName: { type: 'string', description: 'Allottee or buyer full name' },
        buyerId: { type: 'string', description: 'Optional buyer user ID' },
      },
      required: ['unitId', 'status'],
    },
  },
  {
    name: 're_create_broker_lead',
    description: 'Register a prospective buyer lead under a broker channel partner.',
    vertical: 'real_estate',
    requiresHitl: true,
    inputSchema: {
      type: 'object',
      properties: {
        leadName: { type: 'string', description: 'Lead contact name' },
        leadEmail: { type: 'string', description: 'Lead email address' },
        leadPhone: { type: 'string', description: 'Lead phone number' },
        interestedProject: { type: 'string', description: 'Project name' },
        dealValue: { type: 'number', description: 'Estimated transaction value' },
      },
      required: ['leadName', 'leadEmail', 'leadPhone'],
    },
  },
  {
    name: 'const_submit_dpr',
    description: 'Submit site Daily Progress Report (DPR) and increment executed BOQ quantity.',
    vertical: 'construction',
    requiresHitl: true,
    inputSchema: {
      type: 'object',
      properties: {
        projectName: { type: 'string', description: 'Project site name' },
        workSummary: { type: 'string', description: 'Detailed work execution summary' },
        completedQty: { type: 'number', description: 'Quantity executed today' },
        boqItemId: { type: 'string', description: 'Optional linked BOQ item ID' },
        weather: { type: 'string', description: 'Weather conditions' },
      },
      required: ['projectName', 'workSummary'],
    },
  },
  {
    name: 'const_create_boq_item',
    description: 'Add a new Bill of Quantities (BOQ) line item specification with estimation and rate.',
    vertical: 'construction',
    requiresHitl: true,
    inputSchema: {
      type: 'object',
      properties: {
        projectName: { type: 'string', description: 'Target construction project' },
        itemCode: { type: 'string', description: 'BOQ item code (e.g. BOQ-CIV-005)' },
        description: { type: 'string', description: 'Item description and technical spec' },
        uom: { type: 'string', description: 'Unit of measurement (CUM, SQM, MT)' },
        totalEstimatedQty: { type: 'number', description: 'Estimated quantity' },
        unitRate: { type: 'number', description: 'Unit rate in local currency' },
      },
      required: ['projectName', 'itemCode', 'description'],
    },
  },
  {
    name: 'const_create_purchase_order',
    description: 'Issue a material or equipment purchase order to a supplier.',
    vertical: 'construction',
    requiresHitl: true,
    inputSchema: {
      type: 'object',
      properties: {
        supplierName: { type: 'string', description: 'Supplier / vendor company name' },
        totalAmount: { type: 'number', description: 'Total purchase order value' },
        poNumber: { type: 'string', description: 'Optional custom PO number' },
        expectedDate: { type: 'string', description: 'Expected delivery date (YYYY-MM-DD)' },
      },
      required: ['supplierName', 'totalAmount'],
    },
  },
];

export function ensureDefaultAgentes(
  db: DatabaseSync,
  companyId: string,
  ownerId: string,
  ownerName: string
): Array<Record<string, unknown>> {
  const existing = db
    .prepare('SELECT * FROM agentes_agents WHERE company_id = ?')
    .all(companyId) as Array<Record<string, unknown>>;

  if (existing.length > 0) {
    return existing;
  }

  const defaults = [
    {
      name: 'Real Estate Deal Desk Agent',
      agent_role: 'real_estate_specialist',
      monthly_budget_usd: 150,
      tools: [
        're_list_units',
        're_list_broker_leads',
        're_generate_cost_sheet',
        're_update_unit_status',
        're_create_broker_lead',
      ],
    },
    {
      name: 'Construction QS & BOQ Copilot',
      agent_role: 'construction_qs',
      monthly_budget_usd: 200,
      tools: [
        'const_list_boq_items',
        'const_list_dprs',
        'const_list_purchase_orders',
        'const_submit_dpr',
        'const_create_boq_item',
      ],
    },
    {
      name: 'Procurement & Financial Controller Agent',
      agent_role: 'finance_controller',
      monthly_budget_usd: 250,
      tools: [
        'const_list_purchase_orders',
        'const_create_purchase_order',
        're_generate_cost_sheet',
      ],
    },
  ];

  const insertStmt = db.prepare(
    `INSERT INTO agentes_agents (
      id, company_id, name, agent_role, owner_user_id, owner_name,
      monthly_budget_usd, spent_usd, allowed_mcp_tools, require_hitl_approval,
      status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const now = new Date().toISOString();
  for (const d of defaults) {
    const id = createId('agent');
    insertStmt.run(
      id,
      companyId,
      d.name,
      d.agent_role,
      ownerId,
      ownerName,
      d.monthly_budget_usd,
      0,
      JSON.stringify(d.tools),
      1,
      'active',
      now
    );
  }

  return db
    .prepare('SELECT * FROM agentes_agents WHERE company_id = ?')
    .all(companyId) as Array<Record<string, unknown>>;
}

export interface InvokeMcpToolParams {
  agentId: string;
  toolName: string;
  args?: Record<string, unknown>;
  channelScope?: string;
}

export interface McpInvocationResult {
  status: 'EXECUTED' | 'PENDING_HUMAN_APPROVAL';
  requiresApproval: boolean;
  approvalId?: string;
  toolName: string;
  impactSummary?: string;
  data?: unknown;
  policySnapshot?: PolicySnapshot;
  proofEventId?: string;
}

export function invokeAgentesMcpTool(
  db: DatabaseSync,
  auth: AuthenticatedContext,
  params: InvokeMcpToolParams
): McpInvocationResult {
  const { agentId, toolName, channelScope = 'general' } = params;
  const args: Record<string, any> = { ...(params.args || {}), company_id: auth.company.id };

  // 1. Strict Tenant Verification
  const agent = db
    .prepare('SELECT * FROM agentes_agents WHERE id = ? AND company_id = ?')
    .get(agentId, auth.company.id) as Record<string, unknown> | undefined;

  if (!agent) {
    const err = new Error('Agent not found or does not belong to tenant company');
    (err as any).statusCode = 404;
    throw err;
  }

  // 2. Status & Tool Scope Gate
  if (agent.status !== 'active') {
    const err = new Error(`Agent is currently ${agent.status}; cannot invoke MCP tools`);
    (err as any).statusCode = 403;
    throw err;
  }

  const allowedTools = JSON.parse((agent.allowed_mcp_tools as string) || '[]') as string[];
  if (!allowedTools.includes(toolName)) {
    const err = new Error(`Tool ${toolName} is not permitted for this agent`);
    (err as any).statusCode = 403;
    throw err;
  }

  const toolDef = VERTICAL_MCP_TOOLS.find((t) => t.name === toolName);
  if (!toolDef) {
    const err = new Error(`Unknown MCP tool ${toolName}`);
    (err as any).statusCode = 404;
    throw err;
  }

  // 3. Budget Gate ($0.05 per tool invocation)
  const spentUsd = Number(agent.spent_usd || 0);
  const monthlyBudget = Number(agent.monthly_budget_usd || 0);
  const cost = 0.05;

  if (spentUsd + cost > monthlyBudget) {
    const err = new Error(`Agent monthly budget exhausted ($${spentUsd.toFixed(2)} spent of $${monthlyBudget.toFixed(2)})`);
    (err as any).statusCode = 402;
    throw err;
  }

  db.exec('SAVEPOINT sp_mcp_invoke');
  try {
    const policySnapshot = isAiReceiptsEnabled()
      ? createSignedPolicySnapshot(db, {
          companyId: auth.company.id,
          user: auth.user,
          allowedTools,
          maxSteps: 1,
          requiresHumanApproval: toolDef.requiresHitl,
        })
      : undefined;

    // Deduct budget
    db.prepare('UPDATE agentes_agents SET spent_usd = spent_usd + ? WHERE id = ? AND company_id = ?').run(
      cost,
      agentId,
      auth.company.id
    );

    const now = new Date().toISOString();

    // 4. Human-in-the-Loop (HITL) Gate for Write Tools
    if (toolDef.requiresHitl) {
      let impactSummary = `Execute write tool ${toolName}`;
      if (toolName === 're_update_unit_status') {
        impactSummary = `Transition Unit ${args.unitId || ''} to status '${args.status || ''}' for Buyer '${args.buyerName || 'Client'}'`;
      } else if (toolName === 're_create_broker_lead') {
        impactSummary = `Register broker lead '${args.leadName || ''}' (${args.leadEmail || ''}) for project '${args.interestedProject || 'General'}'`;
      } else if (toolName === 'const_submit_dpr') {
        impactSummary = `Submit DPR for project '${args.projectName || ''}' (Completed Qty: ${args.completedQty || 0})`;
      } else if (toolName === 'const_create_boq_item') {
        impactSummary = `Create BOQ item ${args.itemCode || ''} ('${args.description || ''}') in '${args.projectName || ''}'`;
      } else if (toolName === 'const_create_purchase_order') {
        impactSummary = `Issue purchase order to '${args.supplierName || ''}' for $${Number(args.totalAmount || 0).toLocaleString()}`;
      }

      const approvalId = createId('appr');
      db.prepare(
        `INSERT INTO agentes_approvals (
          id, company_id, agent_id, agent_name, tool_name, tool_arguments_json,
          impact_summary, status, requested_by_user_id, reviewed_by_user_id,
          reviewed_by_name, execution_result_json, created_at, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING_APPROVAL', ?, '', '', '{}', ?, '')`
      ).run(
        approvalId,
        auth.company.id,
        agent.id as string,
        agent.name as string,
        toolName,
        JSON.stringify(args),
        impactSummary,
        auth.user.id,
        now
      );

      // Post notice to agentes_messages
      db.prepare(
        `INSERT INTO agentes_messages (
          id, company_id, channel_scope, sender_type, sender_id, sender_name,
          content, mcp_tool_called, approval_id, created_at
        ) VALUES (?, ?, ?, 'agent', ?, ?, ?, ?, ?, ?)`
      ).run(
        createId('msg'),
        auth.company.id,
        channelScope,
        agent.id as string,
        agent.name as string,
        `[HITL Approval Required] Proposed execution of ${toolName}: ${impactSummary}. Action paused pending human manager/admin approval.`,
        toolName,
        approvalId,
        now
      );

      let proofEventId: string | undefined;
      if (policySnapshot) {
        const evt = appendProofEvent(db, {
          companyId: auth.company.id,
          eventType: 'ai.mcp_tool_queued',
          subjectType: 'ai_approval',
          subjectId: approvalId,
          actor: {
            userId: auth.user.id,
            name: auth.user.fullName,
            role: auth.user.role,
          },
          payload: {
            agent_id: agent.id as string,
            approval_id: approvalId,
            impact_summary: impactSummary,
            policy_snapshot_hash: policySnapshot.snapshotHash,
            policy_snapshot_id: policySnapshot.snapshotId,
            tool_name: toolName,
          },
        });
        proofEventId = evt.event.id;
      }

      db.exec('RELEASE sp_mcp_invoke');
      return {
        status: 'PENDING_HUMAN_APPROVAL',
        requiresApproval: true,
        approvalId,
        toolName,
        impactSummary,
        ...(policySnapshot ? { policySnapshot } : {}),
        ...(proofEventId ? { proofEventId } : {}),
      };
    }

    // 5. Read-Only Tool Execution (requiresHitl: false)
    let queryResult: unknown = null;

    if (toolName === 're_list_units') {
      let query = 'SELECT * FROM re_units WHERE company_id = ?';
      const qArgs: any[] = [auth.company.id];
      if (args.projectName) {
        query += ' AND project_name = ?';
        qArgs.push(String(args.projectName).trim());
      }
      if (args.status) {
        query += ' AND status = ?';
        qArgs.push(String(args.status).trim());
      }
      query += ' ORDER BY unit_number ASC';
      queryResult = db.prepare(query).all(...qArgs);
    } else if (toolName === 're_list_broker_leads') {
      let query = 'SELECT * FROM re_broker_leads WHERE company_id = ?';
      const qArgs: any[] = [auth.company.id];
      if (args.stage) {
        query += ' AND stage = ?';
        qArgs.push(String(args.stage).trim());
      }
      query += ' ORDER BY created_at DESC';
      queryResult = db.prepare(query).all(...qArgs);
    } else if (toolName === 're_generate_cost_sheet') {
      const unitId = String(args.unitId || args.id || '').trim();
      const unit = db
        .prepare('SELECT * FROM re_units WHERE id = ? AND company_id = ?')
        .get(unitId, auth.company.id) as Record<string, unknown> | undefined;

      if (!unit) {
        const err = new Error(`Unit ${unitId} not found in company`);
        (err as any).statusCode = 404;
        throw err;
      }

      const basePrice = Number(unit.base_price || 0);
      const floorNumber = Number(unit.floor_number || 1);
      const floorRise = floorNumber * 25000;
      const reraCharges = 15000;
      const subtotal = basePrice + floorRise + reraCharges;
      const gstRatePct = 5.0;
      const gstAmount = Math.round(subtotal * 0.05);
      const totalCost = subtotal + gstAmount;

      queryResult = {
        unit: {
          id: unit.id,
          unitNumber: unit.unit_number,
          towerName: unit.tower_name,
          projectName: unit.project_name,
          unitType: unit.unit_type,
          carpetAreaSqft: unit.carpet_area_sqft,
          status: unit.status,
        },
        costBreakdown: {
          basePrice,
          floorRise,
          reraCharges,
          subtotal,
          gstRatePct,
          gstAmount,
          totalCost,
        },
        milestoneSchedule: [
          { milestone: 'Booking Advance (10%)', amount: totalCost * 0.1 },
          { milestone: 'Plinth & Foundation (20%)', amount: totalCost * 0.2 },
          { milestone: 'Structural Slabs (30%)', amount: totalCost * 0.3 },
          { milestone: 'Flooring & Finishing (20%)', amount: totalCost * 0.2 },
          { milestone: 'Handover & Possession (20%)', amount: totalCost * 0.2 },
        ],
      };
    } else if (toolName === 'const_list_boq_items') {
      let query = 'SELECT * FROM const_boq_items WHERE company_id = ?';
      const qArgs: any[] = [auth.company.id];
      if (args.projectName) {
        query += ' AND project_name = ?';
        qArgs.push(String(args.projectName).trim());
      }
      query += ' ORDER BY item_code ASC';
      queryResult = db.prepare(query).all(...qArgs);
    } else if (toolName === 'const_list_dprs') {
      let query = 'SELECT * FROM const_dprs WHERE company_id = ?';
      const qArgs: any[] = [auth.company.id];
      if (args.projectName) {
        query += ' AND project_name = ?';
        qArgs.push(String(args.projectName).trim());
      }
      query += ' ORDER BY report_date DESC, created_at DESC';
      queryResult = db.prepare(query).all(...qArgs);
    } else if (toolName === 'const_list_purchase_orders') {
      let query = 'SELECT * FROM inv_purchase_orders WHERE company_id = ?';
      const qArgs: any[] = [auth.company.id];
      if (args.status) {
        query += ' AND status = ?';
        qArgs.push(String(args.status).trim());
      }
      query += ' ORDER BY expected_date DESC';
      queryResult = db.prepare(query).all(...qArgs);
    }

    // Log response message in thread
    const recCount = Array.isArray(queryResult) ? queryResult.length : 1;
    db.prepare(
      `INSERT INTO agentes_messages (
        id, company_id, channel_scope, sender_type, sender_id, sender_name,
        content, mcp_tool_called, approval_id, created_at
      ) VALUES (?, ?, ?, 'agent', ?, ?, ?, ?, '', ?)`
    ).run(
      createId('msg'),
      auth.company.id,
      channelScope,
      agent.id as string,
      agent.name as string,
      `[Executed ${toolName}] Successfully retrieved ${recCount} record(s) under company scope.`,
      toolName,
      now
    );

    let proofEventId: string | undefined;
    if (policySnapshot) {
      const evt = appendProofEvent(db, {
        companyId: auth.company.id,
        eventType: 'ai.mcp_tool_executed',
        subjectType: 'ai_agent',
        subjectId: agentId,
        actor: {
          userId: auth.user.id,
          name: auth.user.fullName,
          role: auth.user.role,
        },
        payload: {
          agent_id: agentId,
          policy_snapshot_hash: policySnapshot.snapshotHash,
          policy_snapshot_id: policySnapshot.snapshotId,
          record_count: recCount,
          tool_name: toolName,
        },
      });
      proofEventId = evt.event.id;
    }

    db.exec('RELEASE sp_mcp_invoke');
    return {
      status: 'EXECUTED',
      requiresApproval: false,
      toolName,
      data: queryResult,
      ...(policySnapshot ? { policySnapshot } : {}),
      ...(proofEventId ? { proofEventId } : {}),
    };
  } catch (err) {
    db.exec('ROLLBACK TO sp_mcp_invoke');
    db.exec('RELEASE sp_mcp_invoke');
    throw err;
  }
}

export interface DecideApprovalResult {
  ok: boolean;
  status: 'APPROVED' | 'REJECTED';
  approvalId: string;
  result?: unknown;
  proofEventId?: string;
}

export function decideAgentesApproval(
  db: DatabaseSync,
  auth: AuthenticatedContext,
  approvalId: string,
  decision: 'APPROVED' | 'REJECTED'
): DecideApprovalResult {
  // Only admin or manager can review HITL approvals
  if (auth.user.role !== 'admin' && auth.user.role !== 'manager') {
    const err = new Error('Only Manager or Administrator can review and decide approvals');
    (err as any).statusCode = 403;
    throw err;
  }

  const approval = db
    .prepare('SELECT * FROM agentes_approvals WHERE id = ? AND company_id = ?')
    .get(approvalId, auth.company.id) as Record<string, unknown> | undefined;

  if (!approval) {
    const err = new Error('Approval request not found');
    (err as any).statusCode = 404;
    throw err;
  }

  if (approval.status !== 'PENDING_APPROVAL') {
    const err = new Error(`Approval has already been finalized as '${approval.status}'`);
    (err as any).statusCode = 409;
    throw err;
  }

  const now = new Date().toISOString();

  db.exec('SAVEPOINT sp_mcp_decide');
  try {
    if (decision === 'REJECTED') {
      db.prepare(
        `UPDATE agentes_approvals SET
          status = 'REJECTED',
          reviewed_by_user_id = ?,
          reviewed_by_name = ?,
          reviewed_at = ?
         WHERE id = ? AND company_id = ?`
      ).run(auth.user.id, auth.user.fullName, now, approvalId, auth.company.id);

      db.prepare(
        `INSERT INTO agentes_messages (
          id, company_id, channel_scope, sender_type, sender_id, sender_name,
          content, mcp_tool_called, approval_id, created_at
        ) VALUES (?, ?, 'general', 'human', ?, ?, ?, ?, ?, ?)`
      ).run(
        createId('msg'),
        auth.company.id,
        auth.user.id,
        auth.user.fullName,
        `[REJECTED] Action '${approval.tool_name}' was rejected by ${auth.user.fullName}.`,
        approval.tool_name as string,
        approvalId,
        now
      );

      let rejectProofEventId: string | undefined;
      if (isAiReceiptsEnabled()) {
        const evt = appendProofEvent(db, {
          companyId: auth.company.id,
          eventType: 'ai.mcp_approval_rejected',
          subjectType: 'ai_approval',
          subjectId: approvalId,
          actor: {
            userId: auth.user.id,
            name: auth.user.fullName,
            role: auth.user.role,
          },
          payload: {
            agent_id: String(approval.agent_id ?? ''),
            approval_id: approvalId,
            decision: 'REJECTED',
            tool_name: String(approval.tool_name ?? ''),
          },
        });
        rejectProofEventId = evt.event.id;
      }

      db.exec('RELEASE sp_mcp_decide');
      return {
        ok: true,
        status: 'REJECTED',
        approvalId,
        ...(rejectProofEventId ? { proofEventId: rejectProofEventId } : {}),
      };
    }

    // If APPROVED: re-authorize against the agent's current capability state.
    // A queued approval must not outlive agent pause, revocation, or allowlist revocation.
    const agent = db
      .prepare('SELECT status, allowed_mcp_tools FROM agentes_agents WHERE id = ? AND company_id = ?')
      .get(String(approval.agent_id ?? ''), auth.company.id) as
      | { status: string; allowed_mcp_tools: string }
      | undefined;
    if (!agent || agent.status !== 'active') {
      const err = new Error('The agent is paused, revoked, or no longer exists; this approval cannot execute.');
      (err as any).statusCode = 409;
      throw err;
    }
    let allowedTools: unknown[] = [];
    try {
      const parsed = JSON.parse(agent.allowed_mcp_tools);
      allowedTools = Array.isArray(parsed) ? parsed : [];
    } catch {
      allowedTools = [];
    }
    if (!allowedTools.includes(approval.tool_name)) {
      const err = new Error('This tool is no longer allowed for the agent; the approval cannot execute.');
      (err as any).statusCode = 403;
      throw err;
    }

    // If APPROVED: execute the underlying write action
    const args = JSON.parse((approval.tool_arguments_json as string) || '{}');
    args.company_id = auth.company.id;
    const toolName = approval.tool_name as string;
    const approvalPolicySnapshot = isAiReceiptsEnabled()
      ? createSignedPolicySnapshot(db, {
          companyId: auth.company.id,
          user: auth.user,
          allowedTools: [toolName],
          maxSteps: 1,
          requiresHumanApproval: true,
        })
      : undefined;
    let writeResult: unknown = null;

    if (toolName === 're_update_unit_status') {
      const targetId = String(args.unitId || args.id || '').trim();
      const status = String(args.status || 'Available');
      const buyerId = args.buyerId ? String(args.buyerId) : null;
      const buyerName = args.buyerName ? String(args.buyerName) : null;

      db.prepare(
        `UPDATE re_units SET
          status = ?,
          booked_by_buyer_id = COALESCE(?, booked_by_buyer_id),
          booked_by_buyer_name = COALESCE(?, booked_by_buyer_name)
         WHERE id = ? AND company_id = ?`
      ).run(status, buyerId, buyerName, targetId, auth.company.id);

      if (status === 'Booked') {
        const existingSched = db
          .prepare('SELECT COUNT(*) as c FROM re_payment_schedules WHERE unit_id = ? AND company_id = ?')
          .get(targetId, auth.company.id) as { c: number };

        if (existingSched.c === 0) {
          const unit = db
            .prepare('SELECT * FROM re_units WHERE id = ? AND company_id = ?')
            .get(targetId, auth.company.id) as Record<string, unknown>;

          const price = Number(unit?.base_price || 0);
          const unitNum = String(unit?.unit_number || targetId);
          const milestones = [
            { name: 'Booking Advance (10%)', pct: 10, days: 0, status: 'Paid', receipt: 'REC-BK-' + createId('rc').slice(-5).toUpperCase() },
            { name: 'Foundation Completion (20%)', pct: 20, days: 30, status: 'Demand_Raised', receipt: '' },
            { name: '5th Slab Casting (20%)', pct: 20, days: 60, status: 'Pending', receipt: '' },
            { name: 'Flooring & MEP Services (25%)', pct: 25, days: 120, status: 'Pending', receipt: '' },
            { name: 'Possession & Handover (25%)', pct: 25, days: 180, status: 'Pending', receipt: '' },
          ];

          for (const m of milestones) {
            const dueDate = new Date(Date.now() + m.days * 86400_000).toISOString().slice(0, 10);
            const amount = price * (m.pct / 100);
            db.prepare(
              `INSERT INTO re_payment_schedules (
                id, company_id, unit_id, unit_number, buyer_user_id, buyer_name,
                milestone_name, percentage, amount, due_date, status, receipt_number, custom_fields, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?)`
            ).run(
              createId('sch'),
              auth.company.id,
              targetId,
              unitNum,
              buyerId || '',
              buyerName || 'Buyer',
              m.name,
              m.pct,
              amount,
              dueDate,
              m.status,
              m.receipt,
              now
            );
          }
        }
      }

      writeResult = db.prepare('SELECT * FROM re_units WHERE id = ?').get(targetId);
    } else if (toolName === 're_create_broker_lead') {
      const leadId = createId('lead');
      const dealVal = Number(args.dealValue || 0);
      const commPct = 2.0;
      const commAmt = dealVal * (commPct / 100);

      db.prepare(
        `INSERT INTO re_broker_leads (
          id, company_id, broker_user_id, broker_name, lead_name, lead_email,
          lead_phone, interested_project, unit_id, stage, deal_value,
          commission_pct, commission_amount, commission_status, custom_fields, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Registered', ?, ?, ?, 'Pending', '{}', ?)`
      ).run(
        leadId,
        auth.company.id,
        args.brokerUserId || auth.user.id,
        args.brokerName || auth.user.fullName,
        String(args.leadName || '').trim(),
        String(args.leadEmail || '').trim(),
        String(args.leadPhone || '').trim(),
        String(args.interestedProject || '').trim(),
        String(args.unitId || '').trim(),
        dealVal,
        commPct,
        commAmt,
        now
      );

      writeResult = db.prepare('SELECT * FROM re_broker_leads WHERE id = ?').get(leadId);
    } else if (toolName === 'const_submit_dpr') {
      const dprId = createId('dpr');
      const completedQty = Number(args.completedQty || 0);
      const boqItemId = String(args.boqItemId || '').trim();

      db.prepare(
        `INSERT INTO const_dprs (
          id, company_id, project_name, engineer_user_id, engineer_name, report_date,
          weather, work_summary, completed_qty, boq_item_id, skilled_labour_count,
          unskilled_labour_count, material_requested, material_qty, photo_urls,
          custom_fields, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', '{}', ?)`
      ).run(
        dprId,
        auth.company.id,
        String(args.projectName || '').trim(),
        auth.user.id,
        auth.user.fullName,
        args.reportDate || now.slice(0, 10),
        args.weather || 'Clear',
        String(args.workSummary || '').trim(),
        completedQty,
        boqItemId,
        Number(args.skilledLabourCount || 0),
        Number(args.unskilledLabourCount || 0),
        String(args.materialRequested || ''),
        Number(args.materialQty || 0),
        now
      );

      if (boqItemId && completedQty > 0) {
        db.prepare(
          'UPDATE const_boq_items SET executed_qty = executed_qty + ? WHERE id = ? AND company_id = ?'
        ).run(completedQty, boqItemId, auth.company.id);
      }

      writeResult = db.prepare('SELECT * FROM const_dprs WHERE id = ?').get(dprId);
    } else if (toolName === 'const_create_boq_item') {
      const boqId = createId('boq');
      db.prepare(
        `INSERT INTO const_boq_items (
          id, company_id, project_name, item_code, description, uom,
          total_estimated_qty, executed_qty, unit_rate, site_store_stock,
          custom_fields, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 0, '{}', ?)`
      ).run(
        boqId,
        auth.company.id,
        String(args.projectName || '').trim(),
        String(args.itemCode || '').trim(),
        String(args.description || '').trim(),
        String(args.uom || 'CUM').trim(),
        Number(args.totalEstimatedQty || 0),
        Number(args.unitRate || 0),
        now
      );

      writeResult = db.prepare('SELECT * FROM const_boq_items WHERE id = ?').get(boqId);
    } else if (toolName === 'const_create_purchase_order') {
      const poId = createId('po');
      const poNum = args.poNumber || `PO-${Date.now().toString().slice(-6)}`;
      const expectedDate = args.expectedDate || new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);

      db.prepare(
        `INSERT INTO inv_purchase_orders (
          id, company_id, po_number, supplier_name, total_amount, expected_date, status
        ) VALUES (?, ?, ?, ?, ?, ?, 'ordered')`
      ).run(
        poId,
        auth.company.id,
        poNum,
        String(args.supplierName || '').trim(),
        Number(args.totalAmount || 0),
        expectedDate
      );

      writeResult = db.prepare('SELECT * FROM inv_purchase_orders WHERE id = ?').get(poId);
    }

    // Record audit log
    recordAuditLog(db, {
      companyId: auth.company.id,
      actorUserId: auth.user.id,
      actorName: auth.user.fullName,
      actorRole: auth.user.role,
      action: 'agentes_approval_executed',
      moduleKey: 'agentes',
      targetId: approvalId,
      summary: `Approved and executed '${toolName}' for agent '${approval.agent_name}'`,
    });

    // Post approval confirmation to agentes_messages
    db.prepare(
      `INSERT INTO agentes_messages (
        id, company_id, channel_scope, sender_type, sender_id, sender_name,
        content, mcp_tool_called, approval_id, created_at
      ) VALUES (?, ?, 'general', 'human', ?, ?, ?, ?, ?, ?)`
    ).run(
      createId('msg'),
      auth.company.id,
      auth.user.id,
      auth.user.fullName,
      `[APPROVED] Action '${toolName}' was approved and executed by ${auth.user.fullName}.`,
      toolName,
      approvalId,
      now
    );

    // Update approval record
    db.prepare(
      `UPDATE agentes_approvals SET
        status = 'APPROVED',
        reviewed_by_user_id = ?,
        reviewed_by_name = ?,
        execution_result_json = ?,
        reviewed_at = ?
       WHERE id = ? AND company_id = ?`
    ).run(
      auth.user.id,
      auth.user.fullName,
      JSON.stringify(writeResult || {}),
      now,
      approvalId,
      auth.company.id
    );

    let proofEventId: string | undefined;
    if (approvalPolicySnapshot) {
      const evt = appendProofEvent(db, {
        companyId: auth.company.id,
        eventType: 'ai.mcp_approval_executed',
        subjectType: 'ai_approval',
        subjectId: approvalId,
        actor: {
          userId: auth.user.id,
          name: auth.user.fullName,
          role: auth.user.role,
        },
        payload: {
          agent_id: String(approval.agent_id ?? ''),
          approval_id: approvalId,
          decision: 'APPROVED',
          policy_snapshot_hash: approvalPolicySnapshot.snapshotHash,
          policy_snapshot_id: approvalPolicySnapshot.snapshotId,
          result_hash: sha256Hex(JSON.stringify(writeResult || {})),
          tool_name: toolName,
        },
      });
      proofEventId = evt.event.id;
    }

    db.exec('RELEASE sp_mcp_decide');
    return {
      ok: true,
      status: 'APPROVED',
      approvalId,
      result: writeResult,
      ...(approvalPolicySnapshot ? { policySnapshot: approvalPolicySnapshot } : {}),
      ...(proofEventId ? { proofEventId } : {}),
    };
  } catch (err) {
    db.exec('ROLLBACK TO sp_mcp_decide');
    db.exec('RELEASE sp_mcp_decide');
    throw err;
  }
}
