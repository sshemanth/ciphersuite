import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  Lock,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  User,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import React, { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Company, UserProfile } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';
import { formatCurrency, getCurrencySymbol } from '../utils/format';

export interface AgentesAgent {
  id: string;
  company_id: string;
  name: string;
  agent_role: string;
  owner_user_id: string;
  owner_name: string;
  monthly_budget_usd: number;
  spent_usd: number;
  allowed_mcp_tools: string;
  require_hitl_approval: number;
  status: 'active' | 'paused';
  created_at: string;
}

export interface AgentesApproval {
  id: string;
  company_id: string;
  agent_id: string;
  agent_name: string;
  tool_name: string;
  tool_arguments_json: string;
  impact_summary: string;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  requested_by_user_id: string;
  reviewed_by_user_id: string;
  reviewed_by_name: string;
  execution_result_json: string;
  created_at: string;
  reviewed_at: string;
}

export interface AgentesMessage {
  id: string;
  company_id: string;
  channel_scope: string;
  sender_type: 'human' | 'agent';
  sender_id: string;
  sender_name: string;
  content: string;
  mcp_tool_called: string;
  approval_id: string;
  created_at: string;
}

export interface McpToolDef {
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

interface AgentesMcpHubViewProps {
  user: UserProfile;
  company: Company;
  onNotice?: (msg: string) => void;
  onError?: (msg: string) => void;
}

const DEFAULT_TOOL_ARGS: Record<string, Record<string, unknown>> = {
  re_list_units: { projectName: 'Metro Central', status: 'Available' },
  re_list_broker_leads: { stage: 'Negotiation' },
  re_generate_cost_sheet: { unitId: 'unit-sample-1' },
  re_update_unit_status: { unitId: 'unit-sample-1', status: 'Booked', buyerName: 'Aditya Verma' },
  re_create_broker_lead: {
    leadName: 'Rohan Mehra',
    leadEmail: 'rohan.mehra@example.com',
    leadPhone: '+91-9876543210',
    interestedProject: 'Metro Central',
    dealValue: 12500000,
  },
  const_list_boq_items: { projectName: 'Metro Central' },
  const_list_dprs: { projectName: 'Metro Central' },
  const_list_purchase_orders: { status: 'ordered' },
  const_submit_dpr: {
    projectName: 'Metro Central',
    workSummary: 'Superstructure 12th floor slab casting and concrete slump inspection',
    completedQty: 35,
    weather: 'Clear',
  },
  const_create_boq_item: {
    projectName: 'Metro Central',
    itemCode: 'BOQ-CIV-305',
    description: 'Vitrified lobby flooring & perimeter skirting',
    uom: 'SQM',
    totalEstimatedQty: 450,
    unitRate: 1650,
  },
  const_create_purchase_order: {
    supplierName: 'Tata Steel Ltd',
    projectName: 'Metro Central',
    category: 'Materials',
    totalAmount: 340000,
    itemSummary: '25 MT TMT Fe550D Reinforcement Bars',
  },
};

export function AgentesMcpHubView({
  user,
  company,
  onNotice,
  onError,
}: AgentesMcpHubViewProps) {
  // Main Data
  const [agents, setAgents] = useState<AgentesAgent[]>([]);
  const [approvals, setApprovals] = useState<AgentesApproval[]>([]);
  const [messages, setMessages] = useState<AgentesMessage[]>([]);
  const [tools, setTools] = useState<McpToolDef[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);

  // Channels
  const [activeChannel, setActiveChannel] = useState<string>('general');
  const [chatInput, setChatInput] = useState<string>('');

  // MCP Tool Runner
  const [selectedAgentId, setSelectedAgentId] = useState<string>('');
  const [selectedToolName, setSelectedToolName] = useState<string>('');
  const [toolArgsJson, setToolArgsJson] = useState<string>('{}');
  const [lastToolResult, setLastToolResult] = useState<{
    status: 'EXECUTED' | 'PENDING_HUMAN_APPROVAL';
    requiresApproval?: boolean;
    approvalId?: string;
    impactSummary?: string;
    data?: unknown;
  } | null>(null);

  // HITL Filter
  const [approvalFilter, setApprovalFilter] = useState<'pending' | 'all'>('pending');

  // Modal: New Scoped Agent (Admin only)
  const [newAgentModalOpen, setNewAgentModalOpen] = useState<boolean>(false);
  const [newAgentName, setNewAgentName] = useState<string>('');
  const [newAgentRole, setNewAgentRole] = useState<string>('');
  const [newAgentBudget, setNewAgentBudget] = useState<number>(150);
  const [newAgentHitl, setNewAgentHitl] = useState<boolean>(true);
  const [newAgentAllowedTools, setNewAgentAllowedTools] = useState<string[]>([]);

  // Fetch overview data
  const loadOverview = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiRequest<{
        ok: boolean;
        agents: AgentesAgent[];
        approvals: AgentesApproval[];
        messages: AgentesMessage[];
        tools: McpToolDef[];
      }>('/api/agentes/overview');

      if (res.ok) {
        setAgents(res.agents || []);
        setApprovals(res.approvals || []);
        setMessages(res.messages || []);
        setTools(res.tools || []);

        if (res.agents && res.agents.length > 0 && !selectedAgentId) {
          const firstActive = res.agents.find((a) => a.status === 'active') || res.agents[0];
          setSelectedAgentId(firstActive.id);
        }
      }
    } catch (err: any) {
      onError?.(err.message || 'Failed to load Agentes overview.');
    } finally {
      setLoading(false);
    }
  }, [onError, selectedAgentId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  // Selected Agent
  const selectedAgent = useMemo(
    () => agents.find((a) => a.id === selectedAgentId) || agents[0] || null,
    [agents, selectedAgentId]
  );

  // Permitted tools for selected agent
  const agentPermittedTools = useMemo(() => {
    if (!selectedAgent) return tools;
    try {
      const allowed = JSON.parse(selectedAgent.allowed_mcp_tools || '[]') as string[];
      if (!Array.isArray(allowed) || allowed.length === 0) return tools;
      return tools.filter((t) => allowed.includes(t.name));
    } catch {
      return tools;
    }
  }, [selectedAgent, tools]);

  // Sync tool selection when agent or permitted tools change
  useEffect(() => {
    if (agentPermittedTools.length > 0) {
      const currentValid = agentPermittedTools.some((t) => t.name === selectedToolName);
      if (!currentValid) {
        const firstTool = agentPermittedTools[0].name;
        setSelectedToolName(firstTool);
        setToolArgsJson(JSON.stringify(DEFAULT_TOOL_ARGS[firstTool] || {}, null, 2));
      }
    }
  }, [agentPermittedTools, selectedToolName]);

  // Handle tool select change
  const handleSelectTool = (name: string) => {
    setSelectedToolName(name);
    const sample = DEFAULT_TOOL_ARGS[name] || {};
    setToolArgsJson(JSON.stringify(sample, null, 2));
    setLastToolResult(null);
  };

  // Run MCP Tool via POST /api/mcp/verticals/call
  const handleExecuteTool = async () => {
    if (!selectedAgentId) {
      onError?.('Please select an agent to execute tool.');
      return;
    }
    if (!selectedToolName) {
      onError?.('Please select an MCP tool.');
      return;
    }

    let parsedArgs: Record<string, unknown> = {};
    try {
      parsedArgs = JSON.parse(toolArgsJson);
    } catch {
      onError?.('Invalid JSON arguments syntax.');
      return;
    }

    try {
      setActionLoading(true);
      const res = await apiRequest<{
        ok: boolean;
        status: 'EXECUTED' | 'PENDING_HUMAN_APPROVAL';
        requiresApproval: boolean;
        approvalId?: string;
        impactSummary?: string;
        toolName: string;
        data?: unknown;
      }>('/api/mcp/verticals/call', {
        method: 'POST',
        body: JSON.stringify({
          agentId: selectedAgentId,
          toolName: selectedToolName,
          args: parsedArgs,
          channelScope: activeChannel,
        }),
      });

      if (res.ok) {
        setLastToolResult(res);
        if (res.status === 'PENDING_HUMAN_APPROVAL') {
          onNotice?.(
            `HITL Gate Intercepted: Tool '${selectedToolName}' requires human approval before write. Added to approval queue.`
          );
        } else {
          onNotice?.(`Tool '${selectedToolName}' executed successfully by agent.`);
        }
        await loadOverview();
      }
    } catch (err: any) {
      onError?.(err.message || 'Failed to execute MCP tool.');
    } finally {
      setActionLoading(false);
    }
  };

  // Send Chat message via POST /api/agentes/chat
  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    try {
      setActionLoading(true);
      const res = await apiRequest<{ ok: boolean; message: AgentesMessage }>('/api/agentes/chat', {
        method: 'POST',
        body: JSON.stringify({
          content: chatInput.trim(),
          channelScope: activeChannel,
          targetAgentId: selectedAgentId || undefined,
        }),
      });

      if (res.ok) {
        setChatInput('');
        await loadOverview();
      }
    } catch (err: any) {
      onError?.(err.message || 'Failed to send chat message.');
    } finally {
      setActionLoading(false);
    }
  };

  // Toggle Agent Status (active / paused) via PATCH /api/agentes/agents/:id
  const handleToggleAgentStatus = async (agent: AgentesAgent) => {
    const nextStatus = agent.status === 'active' ? 'paused' : 'active';
    try {
      setActionLoading(true);
      const res = await apiRequest<{ ok: boolean; agent: AgentesAgent }>(
        `/api/agentes/agents/${agent.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      if (res.ok) {
        onNotice?.(`Agent "${agent.name}" status updated to ${nextStatus}.`);
        await loadOverview();
      }
    } catch (err: any) {
      onError?.(err.message || 'Failed to update agent status.');
    } finally {
      setActionLoading(false);
    }
  };

  // Decide HITL Approval (APPROVE or REJECT)
  const handleDecideApproval = async (approvalId: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      setActionLoading(true);
      const res = await apiRequest<{ ok: boolean; status: string; executionResult?: unknown }>(
        `/api/agentes/approvals/${approvalId}/decide`,
        {
          method: 'POST',
          body: JSON.stringify({ decision }),
        }
      );

      if (res.ok) {
        onNotice?.(`Approval ${approvalId} ${decision === 'APPROVED' ? 'Approved & Executed' : 'Rejected'}.`);
        await loadOverview();
      }
    } catch (err: any) {
      onError?.(err.message || 'Failed to decide approval.');
    } finally {
      setActionLoading(false);
    }
  };

  // Create New Agent Submit
  const handleCreateAgent = async (e: FormEvent) => {
    e.preventDefault();
    if (!newAgentName.trim() || !newAgentRole.trim()) {
      onError?.('Agent name and role are required.');
      return;
    }

    try {
      setActionLoading(true);
      const res = await apiRequest<{ ok: boolean; agent: AgentesAgent }>('/api/agentes/agents', {
        method: 'POST',
        body: JSON.stringify({
          name: newAgentName.trim(),
          agentRole: newAgentRole.trim(),
          monthlyBudgetUsd: Number(newAgentBudget) || 150,
          requireHitlApproval: newAgentHitl,
          allowedMcpTools: newAgentAllowedTools,
        }),
      });

      if (res.ok) {
        onNotice?.(`Scoped AI Agent "${newAgentName}" created successfully.`);
        setNewAgentModalOpen(false);
        setNewAgentName('');
        setNewAgentRole('');
        setNewAgentBudget(150);
        setNewAgentAllowedTools([]);
        await loadOverview();
      }
    } catch (err: any) {
      onError?.(err.message || 'Failed to create scoped agent.');
    } finally {
      setActionLoading(false);
    }
  };

  // Filter messages by channel
  const filteredMessages = useMemo(() => {
    return messages.filter(
      (m) => !activeChannel || activeChannel === 'general' || m.channel_scope === activeChannel
    );
  }, [messages, activeChannel]);

  // Filter approvals
  const filteredApprovals = useMemo(() => {
    if (approvalFilter === 'pending') {
      return approvals.filter((a) => a.status === 'PENDING_APPROVAL');
    }
    return approvals;
  }, [approvals, approvalFilter]);

  const pendingApprovalsCount = useMemo(
    () => approvals.filter((a) => a.status === 'PENDING_APPROVAL').length,
    [approvals]
  );

  return (
    <div className="space-y-6">
      {/* 1. TOP HEADER BANNER */}
      <div className="p-5 bg-white rounded-xl border border-slate-300 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-900 rounded-lg text-white shadow-2xs">
              <Bot className="w-5 h-5 text-indigo-200" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Team &amp; AI Copilot Chat
                </h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-indigo-100 text-indigo-950 border border-indigo-300">
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-700" />
                  <span>AI Work Assistants · Human Approval Required for Sensitive Changes · Private to Your Company</span>
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                Collaborate with AI copilot helpers to query records and run business tasks. Critical financial or inventory updates always require human confirmation before execution.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Hub</span>
          </button>
        </div>

        {/* Hub Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-200">
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Active AI Assistants
            </span>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {agents.filter((a) => a.status === 'active').length} / {agents.length}
            </div>
          </div>
          <div className="p-3 bg-amber-50 rounded-lg border border-amber-200">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
              Pending Approvals
            </span>
            <div className="text-base font-bold text-amber-900 mt-0.5">
              {pendingApprovalsCount} Action{pendingApprovalsCount === 1 ? '' : 's'}
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Month Budget
            </span>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {formatCurrency(agents.reduce((acc, a) => acc + (a.spent_usd || 0), 0), false, company.currency)} /{' '}
              {formatCurrency(agents.reduce((acc, a) => acc + (a.monthly_budget_usd || 0), 0), false, company.currency)}
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Permitted Tools
            </span>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {tools.length} Tools Available
            </div>
          </div>
        </div>
      </div>

      {/* 2. THREE-COLUMN DASHBOARD */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* ========================================================================= */}
        {/* LEFT COLUMN: SCOPED AI AGENTS ROSTER (3 Cols)                             */}
        {/* ========================================================================= */}
        <div className="xl:col-span-4 space-y-4">
          <div className="bg-white rounded-xl border border-slate-300 p-4 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-indigo-700" />
                <h3 className="font-display text-sm font-bold text-slate-900 uppercase tracking-wider">
                  AI Assistants ({agents.length})
                </h3>
              </div>

              {user.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => {
                    setNewAgentAllowedTools(tools.map((t) => t.name));
                    setNewAgentModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded bg-blue-900 hover:bg-blue-800 text-white text-[11px] font-bold cursor-pointer shadow-2xs"
                >
                  <Plus className="w-3 h-3" />
                  <span>New Agent</span>
                </button>
              )}
            </div>

            <div className="space-y-3 max-h-[750px] overflow-y-auto pr-1">
              {agents.map((agent) => {
                const isSelected = selectedAgentId === agent.id;
                const pctSpent = Math.min(
                  100,
                  Math.round(((agent.spent_usd || 0) / (agent.monthly_budget_usd || 100)) * 100)
                );
                let allowedToolsList: string[] = [];
                try {
                  allowedToolsList = JSON.parse(agent.allowed_mcp_tools || '[]');
                } catch {
                  allowedToolsList = [];
                }

                return (
                  <div
                    key={agent.id}
                    className={`p-3.5 rounded-lg border transition-all flex flex-col gap-2.5 ${
                      isSelected
                        ? 'border-indigo-900 bg-indigo-50/40 ring-1 ring-indigo-900 shadow-xs'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <span>{agent.name}</span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.2 rounded border ${
                              agent.status === 'active'
                                ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                : 'bg-slate-100 text-slate-600 border-slate-300'
                            }`}
                          >
                            {agent.status}
                          </span>
                        </h4>
                        <p className="text-[11px] font-medium text-slate-600 mt-0.5">
                          {agent.agent_role}
                        </p>
                      </div>

                      {user.role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => void handleToggleAgentStatus(agent)}
                          title={`Click to ${agent.status === 'active' ? 'pause' : 'activate'}`}
                          className="text-[10px] font-bold px-2 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                        >
                          {agent.status === 'active' ? 'Pause' : 'Activate'}
                        </button>
                      )}
                    </div>

                    {/* Owner & Approval Status */}
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Owner: {agent.owner_name}</span>
                      {agent.require_hitl_approval === 1 && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-900 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">
                          <ShieldAlert className="w-2.5 h-2.5 text-amber-700" />
                          <span>Approval Required for Writes</span>
                        </span>
                      )}
                    </div>

                    {/* Budget Progress Bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="text-slate-600">Monthly Budget</span>
                        <span className="font-bold text-slate-900">
                          {formatCurrency(agent.spent_usd || 0, false, company.currency)} /{' '}
                          {formatCurrency(agent.monthly_budget_usd, false, company.currency)} ({pctSpent}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all rounded-full ${
                            pctSpent >= 90
                              ? 'bg-red-600'
                              : pctSpent >= 75
                              ? 'bg-amber-500'
                              : 'bg-emerald-600'
                          }`}
                          style={{ width: `${pctSpent}%` }}
                        />
                      </div>
                    </div>

                    {/* Permitted MCP Tools */}
                    <div className="pt-2 border-t border-slate-100">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                        Permitted Tools ({allowedToolsList.length})
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {allowedToolsList.map((tName) => {
                          const toolObj = tools.find((t) => t.name === tName);
                          const isHitl = toolObj ? toolObj.requiresHitl : false;
                          return (
                            <span
                              key={tName}
                              className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                                isHitl
                                  ? 'bg-amber-50 text-amber-900 border-amber-200'
                                  : 'bg-blue-50 text-blue-900 border-blue-200'
                              }`}
                            >
                              {tName}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    {/* Action: Select for Runner */}
                    <div className="pt-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setSelectedAgentId(agent.id)}
                        className={`text-xs font-bold px-3 py-1 rounded cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-indigo-900 text-white'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                        }`}
                      >
                        {isSelected ? 'Active Agent Selected' : 'Select Agent'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* CENTER COLUMN: LIVE COLLABORATION STREAM & MCP TOOL RUNNER (5 Cols)      */}
        {/* ========================================================================= */}
        <div className="xl:col-span-5 space-y-4">
          {/* MCP Tool Runner Bar */}
          <div className="bg-white rounded-xl border border-slate-300 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-blue-900" />
                <h3 className="font-display text-sm font-bold text-slate-900 uppercase tracking-wider">
                  Ask AI Helper to Run a Task
                </h3>
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                POST /api/mcp/verticals/call
              </span>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="agent-mcp-select" className="block text-[11px] font-bold text-slate-800 mb-1">
                    Select Agent Persona
                  </label>
                  <select
                    id="agent-mcp-select"
                    value={selectedAgentId}
                    onChange={(e) => setSelectedAgentId(e.target.value)}
                    className="w-full h-8 px-2 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.status})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="tool-mcp-select" className="block text-[11px] font-bold text-slate-800 mb-1">
                    Select Permitted Tool
                  </label>
                  <select
                    id="tool-mcp-select"
                    value={selectedToolName}
                    onChange={(e) => handleSelectTool(e.target.value)}
                    className="w-full h-8 px-2 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    {agentPermittedTools.map((t) => (
                      <option key={t.name} value={t.name}>
                        {t.name} {t.requiresHitl ? '[Approval Required]' : '[Read Only]'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Tool Description & Approval Indicator */}
              {selectedToolName && (
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between text-xs">
                  <span className="text-slate-600 font-medium">
                    {tools.find((t) => t.name === selectedToolName)?.description || selectedToolName}
                  </span>
                  {tools.find((t) => t.name === selectedToolName)?.requiresHitl ? (
                    <span className="shrink-0 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                      Approval Required
                    </span>
                  ) : (
                    <span className="shrink-0 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-900 border border-blue-300">
                      Direct Read
                    </span>
                  )}
                </div>
              )}

              {/* Tool Arguments Editor */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="tool-args-textarea" className="text-[11px] font-bold text-slate-800">
                    Tool Input Arguments (JSON)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const sample = DEFAULT_TOOL_ARGS[selectedToolName] || {};
                      setToolArgsJson(JSON.stringify(sample, null, 2));
                    }}
                    className="text-[10px] font-bold text-sky-800 hover:underline cursor-pointer"
                  >
                    Reset to Default Sample
                  </button>
                </div>
                <textarea
                  id="tool-args-textarea"
                  rows={3}
                  value={toolArgsJson}
                  onChange={(e) => setToolArgsJson(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-300 bg-slate-900 text-slate-100 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleExecuteTool}
                  disabled={actionLoading || !selectedToolName}
                  className="inline-flex items-center gap-1.5 h-8 px-4 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current text-sky-300" />
                  <span>Execute MCP Tool via Agent</span>
                </button>
              </div>

              {/* Result Callout */}
              {lastToolResult && (
                <div
                  className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                    lastToolResult.status === 'PENDING_HUMAN_APPROVAL'
                      ? 'bg-amber-50 border-amber-300 text-amber-950'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span className="flex items-center gap-1.5">
                      {lastToolResult.status === 'PENDING_HUMAN_APPROVAL' ? (
                        <ShieldAlert className="w-4 h-4 text-amber-700" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      )}
                      <span>
                        Status:{' '}
                        {lastToolResult.status === 'PENDING_HUMAN_APPROVAL'
                          ? 'Intercepted by HITL Gate'
                          : 'Executed Successfully'}
                      </span>
                    </span>
                    {lastToolResult.approvalId && (
                      <span className="font-mono text-[10px] bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">
                        {lastToolResult.approvalId}
                      </span>
                    )}
                  </div>
                  {lastToolResult.impactSummary && (
                    <p className="text-[11px] font-medium">{lastToolResult.impactSummary}</p>
                  )}
                  {lastToolResult.data !== undefined && (
                    <pre className="p-2 bg-white/80 rounded text-[10px] font-mono overflow-x-auto max-h-24">
                      {JSON.stringify(lastToolResult.data, null, 2)}
                    </pre>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Team + Agent Collaboration Stream */}
          <div className="bg-white rounded-xl border border-slate-300 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-slate-700" />
                <h3 className="font-display text-sm font-bold text-slate-900 uppercase tracking-wider">
                  Live Stream: #{activeChannel}
                </h3>
              </div>

              {/* Channel Selector */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
                {(['general', 'deal:A-101', 'project:Metro Central'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setActiveChannel(ch)}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded cursor-pointer transition-colors ${
                      activeChannel === ch
                        ? 'bg-white text-slate-900 shadow-2xs border border-slate-300'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    #{ch}
                  </button>
                ))}
              </div>
            </div>

            {/* Message Feed */}
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto p-1">
              {filteredMessages.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No messages in channel #{activeChannel} yet. Post a message or run an MCP tool above!
                </div>
              ) : (
                filteredMessages.map((msg) => {
                  const isAgent = msg.sender_type === 'agent';
                  return (
                    <div
                      key={msg.id}
                      className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                        isAgent
                          ? 'bg-indigo-50/50 border-indigo-200 text-slate-900'
                          : 'bg-white border-slate-200 text-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          {isAgent ? (
                            <span className="p-1 bg-indigo-900 rounded text-white shadow-2xs">
                              <Bot className="w-3 h-3 text-indigo-200" />
                            </span>
                          ) : (
                            <span className="p-1 bg-slate-200 rounded text-slate-700 shadow-2xs">
                              <User className="w-3 h-3" />
                            </span>
                          )}
                          <span className="font-bold text-slate-900">{msg.sender_name}</span>
                          <span className="text-[10px] font-mono text-slate-400">
                            #{msg.channel_scope}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {new Date(msg.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      <div className="text-slate-800 leading-relaxed font-medium pl-6">
                        {msg.content}
                      </div>

                      {(msg.mcp_tool_called || msg.approval_id) && (
                        <div className="flex flex-wrap items-center gap-1.5 pl-6 pt-1">
                          {msg.mcp_tool_called && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-100 text-blue-900 border border-blue-200">
                              Tool: {msg.mcp_tool_called}
                            </span>
                          )}
                          {msg.approval_id && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-100 text-amber-900 border border-amber-300">
                              Approval: {msg.approval_id}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Message Composer */}
            <form onSubmit={handleSendMessage} className="pt-2 border-t border-slate-200 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={`Post to #${activeChannel} (e.g. "Review concrete quantity for Metro Central")...`}
                className="flex-1 h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <button
                type="submit"
                disabled={actionLoading || !chatInput.trim()}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* RIGHT COLUMN: HUMAN-IN-THE-LOOP (HITL) APPROVAL QUEUE (3 Cols)            */}
        {/* ========================================================================= */}
        <div className="xl:col-span-3 space-y-4">
          <div className="bg-white rounded-xl border border-slate-300 p-4 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600" />
                <h3 className="font-display text-sm font-bold text-slate-900 uppercase tracking-wider">
                  Pending Approvals ({pendingApprovalsCount})
                </h3>
              </div>

              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded border border-slate-300">
                <button
                  type="button"
                  onClick={() => setApprovalFilter('pending')}
                  className={`px-2 py-0.5 text-[10px] font-bold rounded cursor-pointer ${
                    approvalFilter === 'pending'
                      ? 'bg-white text-slate-900 shadow-2xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pending
                </button>
                <button
                  type="button"
                  onClick={() => setApprovalFilter('all')}
                  className={`px-2 py-0.5 text-[10px] font-bold rounded cursor-pointer ${
                    approvalFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-2xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All
                </button>
              </div>
            </div>

            <div className="space-y-3 max-h-[750px] overflow-y-auto pr-1">
              {filteredApprovals.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
                  <ShieldCheck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <span>No {approvalFilter === 'pending' ? 'pending' : ''} approvals in queue.</span>
                </div>
              ) : (
                filteredApprovals.map((app) => {
                  const isPending = app.status === 'PENDING_APPROVAL';
                  const isApproved = app.status === 'APPROVED';
                  const isRejected = app.status === 'REJECTED';
                  const canDecide = user.role === 'admin' || user.role === 'manager';

                  return (
                    <div
                      key={app.id}
                      className={`p-3.5 rounded-lg border space-y-2.5 transition-all ${
                        isPending
                          ? 'border-amber-300 bg-amber-50/50 shadow-xs'
                          : isApproved
                          ? 'border-emerald-200 bg-emerald-50/30'
                          : 'border-slate-200 bg-slate-50/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <div>
                          <span className="text-[10px] font-mono text-slate-500 block">
                            {app.id}
                          </span>
                          <h4 className="text-xs font-bold text-slate-900 mt-0.5">
                            {app.agent_name}
                          </h4>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                            isPending
                              ? 'bg-amber-100 text-amber-900 border-amber-300 animate-pulse'
                              : isApproved
                              ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                              : 'bg-red-100 text-red-900 border-red-300'
                          }`}
                        >
                          {app.status}
                        </span>
                      </div>

                      {/* Tool & Summary */}
                      <div className="space-y-1">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-800 border border-slate-200 inline-block">
                          Tool: {app.tool_name}
                        </span>
                        <p className="text-xs font-semibold text-slate-800 leading-snug">
                          {app.impact_summary}
                        </p>
                      </div>

                      {/* Arguments JSON */}
                      <details className="text-[11px] group cursor-pointer">
                        <summary className="font-semibold text-sky-800 group-hover:underline">
                          View Arguments JSON
                        </summary>
                        <pre className="mt-1.5 p-2 bg-slate-900 text-slate-100 rounded text-[10px] font-mono overflow-x-auto whitespace-pre-wrap max-h-32">
                          {app.tool_arguments_json}
                        </pre>
                      </details>

                      {/* Review details */}
                      {!isPending && (
                        <div className="text-[10px] text-slate-500 font-mono pt-1 border-t border-slate-200">
                          Reviewed by {app.reviewed_by_name || 'Admin'} on{' '}
                          {new Date(app.reviewed_at || app.created_at).toLocaleDateString()}
                        </div>
                      )}

                      {/* 1-Click Approve / Reject for Admin and Manager */}
                      {isPending && (
                        <div className="pt-2 border-t border-slate-200/80 flex items-center justify-end gap-2">
                          {canDecide ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleDecideApproval(app.id, 'REJECTED')}
                                disabled={actionLoading}
                                className="px-2.5 py-1 rounded bg-white hover:bg-red-50 text-red-700 border border-red-300 text-[11px] font-bold cursor-pointer transition-colors shadow-2xs"
                              >
                                Reject
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDecideApproval(app.id, 'APPROVED')}
                                disabled={actionLoading}
                                className="px-3 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold cursor-pointer transition-colors shadow-2xs flex items-center gap-1"
                              >
                                <Check className="w-3 h-3" />
                                <span>Approve &amp; Execute Write</span>
                              </button>
                            </>
                          ) : (
                            <span className="text-[10px] text-slate-500 italic">
                              Manager or Admin required to approve
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. MODAL: CREATE NEW SCOPED AGENT (ADMIN ONLY) */}
      {newAgentModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="New Scoped AI Agent"
        >
          <div className="relative w-full max-w-xl bg-white rounded-xl shadow-2xl border border-slate-300 p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-indigo-700" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  Register New Scoped AI Agent Persona
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setNewAgentModalOpen(false)}
                className="p-1 rounded text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateAgent} className="space-y-4">
              <div>
                <label htmlFor="agent-name" className="block text-xs font-bold text-slate-900 mb-1">
                  Agent Persona Name
                </label>
                <input
                  id="agent-name"
                  type="text"
                  value={newAgentName}
                  onChange={(e) => setNewAgentName(e.target.value)}
                  placeholder="e.g. Vikram - Materials &amp; Purchase Order Auditor"
                  required
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label htmlFor="agent-role" className="block text-xs font-bold text-slate-900 mb-1">
                  Functional Persona Role
                </label>
                <input
                  id="agent-role"
                  type="text"
                  value={newAgentRole}
                  onChange={(e) => setNewAgentRole(e.target.value)}
                  placeholder="e.g. Construction Procurement &amp; Vendor Auditor"
                  required
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label htmlFor="agent-budget" className="block text-xs font-bold text-slate-900 mb-1">
                  Monthly Budget Cap ({getCurrencySymbol(company.currency).trim()})
                </label>
                <input
                  id="agent-budget"
                  type="number"
                  min="10"
                  max="5000"
                  value={newAgentBudget}
                  onChange={(e) => setNewAgentBudget(Number(e.target.value))}
                  required
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-lg border border-slate-200">
                <input
                  type="checkbox"
                  id="agent-hitl-req"
                  checked={newAgentHitl}
                  onChange={(e) => setNewAgentHitl(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-900 focus:ring-blue-900 cursor-pointer"
                />
                <label htmlFor="agent-hitl-req" className="text-xs font-bold text-slate-900 cursor-pointer">
                  Require Human Approval before Money or Stock Changes
                </label>
              </div>

              {/* Permitted MCP Tools Selection */}
              <div>
                <span className="block text-xs font-bold text-slate-900 mb-1.5">
                  Permit MCP Tools for this Agent
                </span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 border border-slate-200 rounded-lg bg-slate-50">
                  {tools.map((t) => {
                    const checked = newAgentAllowedTools.includes(t.name);
                    return (
                      <label
                        key={t.name}
                        className="flex items-center gap-2 p-1.5 rounded hover:bg-white text-xs font-medium text-slate-800 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setNewAgentAllowedTools((prev) => [...prev, t.name]);
                            } else {
                              setNewAgentAllowedTools((prev) => prev.filter((n) => n !== t.name));
                            }
                          }}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-blue-900 focus:ring-blue-900 cursor-pointer"
                        />
                        <span className="font-mono text-[11px] truncate">{t.name}</span>
                        {t.requiresHitl && (
                          <span className="text-[9px] font-bold px-1 rounded bg-amber-100 text-amber-900 border border-amber-300">
                            HITL
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setNewAgentModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                >
                  Register Agent
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
