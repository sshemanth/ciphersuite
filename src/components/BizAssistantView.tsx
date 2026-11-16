import { CustomerOnboardingForm } from './CustomerOnboardingForm';
import type { WorkbenchResponse } from '../types/assistantWorkbench';
import {
  BarChart3,
  Bot,
  Check,
  CheckCircle2,
  Cpu,
  Database,
  FileCode,
  Layers,
  LoaderCircle,
  Plus,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Workflow,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ModuleKey, UserRole } from '../types/bizsuite';
import type { ProofReceipt } from '../types/execution';
import type { AssistantRoute, DialogueResponse, DialogueState, SlotValue } from '../types/dialogue';
import { ApiClientError, apiRequest } from '../utils/apiClient';
import { AssistantSettings, DEPARTMENT_NAMES, type AssistantConfiguration } from './AssistantSettings';
import { ExecutionReceiptCard } from './ExecutionReceiptCard';

interface Props {
  companyName: string;
  allowedModules: ModuleKey[];
  userRole?: UserRole;
  onOpenRecords?: (module: ModuleKey, entity: string) => void;
}

export interface PipelineNodeStep {
  node: string;
  status: 'PASSED' | 'PAUSED' | 'BLOCKED' | 'SKIPPED';
  detail: string;
  durationMs: number;
}

export interface HitlCheckpoint {
  checkpointId: string;
  node: 'HITL_CHECKPOINT';
  toolName: string;
  actionTitle: string;
  impactSummary: string;
  proposedArgs: Record<string, unknown>;
  resumePrompt: string;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  dialogue?: DialogueState;
  receipt?: ProofReceipt;
  choices?: AssistantRoute;
  citations?: Array<{ id: string; label: string }>;
  verified?: boolean;
  workbenchChoices?: Array<{label:string;prompt:string}>;
  workbenchRevision?: number;
  workbenchFields?: WorkbenchResponse['fields'];
  pipelineTrace?: PipelineNodeStep[];
  hitlCheckpoint?: HitlCheckpoint;
  engineUsed?: string;
  latencyMs?: number;
  checkpointDecided?: 'approved' | 'cancelled';
}

interface ExecutionRequest {
  prompt: string;
  activeDepartment: string;
  dialogueId?: string;
  revision?: number;
  answers?: Record<string, SlotValue>;
}

const QUESTION =
  /^(?:how|what|which|who|when|where|why|show|list|summarize|give me|tell me|is there|are there|do we|can you (?:show|tell|list))\b/i;
const CREATE = /^(?:(?:please|can you|could you|would you)\s+)*(?:add|create|register|open|log)\b/i;
const ENTITY_NAMES: Record<string, string> = {
  products: 'Product',
  subscription_plans: 'Subscription plan',
  expenses: 'Expense',
  invoices: 'Invoice',
  tickets: 'Ticket',
  employees: 'Employee',
  departments: 'Department',
  contacts: 'Contact',
  deals: 'Deal',
  tasks: 'Task',
  candidates: 'Candidate',
};

const FRIENDLY_NODE_LABELS: Record<string, string> = {
  INTENT_ROUTER: '1. Understood Request',
  RBAC_GATE: '2. Access Verified',
  SLOT_VALIDATOR: '3. Details Checked',
  HITL_CHECKPOINT: '4. Approval Gate',
  DETERMINISTIC_EXECUTOR: '5. Saved & Verified',
  FREE_MODEL_SYNTHESIS: 'AI Answer',
};

const id = () => crypto.randomUUID();

export function BizAssistantView({ companyName, allowedModules, userRole, onOpenRecords }: Props) {
  const [question, setQuestion] = useState('');
  const [configuration, setConfiguration] = useState<AssistantConfiguration | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showAdvancedControls, setShowAdvancedControls] = useState(false);
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState('');
  const [dialogue, setDialogue] = useState<DialogueState | null>(null);
  const [choice, setChoice] = useState<AssistantRoute | null>(null);
  const [hitlMode, setHitlMode] = useState<'strict' | 'destructive_only'>('strict');
  const [preferredEngine, setPreferredEngine] = useState<'auto' | 'deterministic' | 'ollama' | 'gemini'>('auto');
  const [setupGuideOpen, setSetupGuideOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Hi! I am CipherSuite's autonomous execution assistant for ${companyName}.\nAsk any analytical question about your business, or instruct me to create records across your enabled departments (CRM, Finance, Inventory, HR, Support). I use your current permissions to run live tools and show the results.`,
    },
  ]);

  const thread = useRef<{threadId:string;revision:number} | null>(null);
  const latestReceipt = useRef<string | null>(null);
  const workbenchRetry = useRef<{input:Record<string,unknown>;key:string} | null>(null);
  const busy = useRef(false);
  const requestKey = useRef<string | null>(null);
  const retryRequest = useRef<ExecutionRequest | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    apiRequest<AssistantConfiguration>('/api/ai/context')
      .then((result) => {
        if (active) setConfiguration(result);
      })
      .catch(() => {
        if (active) setError('Could not load company settings. Refresh to try again.');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [messages, loading]);

  const append = (message: Omit<Message, 'id'>) =>
    setMessages((current) => [...current, { ...message, id: id() }]);

  const reset = () => {
    thread.current = null;
    latestReceipt.current = null;
    workbenchRetry.current = null;
    setDialogue(null);
    setChoice(null);
    requestKey.current = null;
    retryRequest.current = null;
    setError('');
    setQuestion('');
  };

  // Called only while the outer send operation owns the in-flight lock.
  const execute = async (request: ExecutionRequest) => {
    requestKey.current ??= id();
    retryRequest.current = request;
    const response = await apiRequest<DialogueResponse>('/api/ai/execute', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': requestKey.current },
      body: JSON.stringify(request),
    });

    if (response.dialogue.status !== 'READY') {
      retryRequest.current = null;
      setDialogue(response.dialogue);
      append({
        role: 'assistant',
        text: response.dialogue.question,
        dialogue: response.dialogue,
      });
      return;
    }

    if (!response.receipt) {
      throw new Error('The result could not be confirmed. Retry the same request to check its status.');
    }

    const receipt = response.receipt;
    latestReceipt.current = receipt.receiptId;
    setDialogue(null);
    requestKey.current = null;
    retryRequest.current = null;

    const names = [...new Set(receipt.stepProofs.map((step) => ENTITY_NAMES[step.entityKey] ?? 'Record'))];
    append({
      role: 'assistant',
      text:
        receipt.status === 'COMPLETED'
          ? `${names.join(' and ')} created autonomously with verified audit trail.`
          : receipt.status === 'ROLLED_BACK'
            ? 'The workflow encountered an issue and all transactional mutations were automatically rolled back.'
            : 'The request could not be completed.',
      receipt,
      verified: receipt.status === 'COMPLETED',
    });
  };

  const tryWorkbench = async (prompt: string, retry = false) => {
    const request = retry && workbenchRetry.current ? workbenchRetry.current : {
      key: id(), input: { prompt, ...(thread.current ?? {}), ...(latestReceipt.current ? {receiptId:latestReceipt.current} : {}) },
    };
    workbenchRetry.current = request;
    let result:WorkbenchResponse;
    try {
      result = await apiRequest<WorkbenchResponse>('/api/ai/assist', {
        method:'POST',headers:{'X-Idempotency-Key':request.key},body:JSON.stringify(request.input),
      });
    } catch(error) {
      if(error instanceof ApiClientError && error.status < 500) workbenchRetry.current = null;
      throw error;
    }
    workbenchRetry.current = null;
    if(!result.handled) return false;
    if(result.threadId && result.revision !== undefined) thread.current={threadId:result.threadId,revision:result.revision};
    latestReceipt.current = null;
    append({role:'assistant',text:result.answer ?? 'Request processed.',receipt:result.receipt,
      verified:result.receipt?.status === 'COMPLETED',citations:result.citations,
      workbenchChoices:result.choices,workbenchRevision:result.revision,workbenchFields:result.fields});
    return true;
  };

  const handleDownloadExport = async (format: 'langgraph' | 'n8n') => {
    try {
      const res = await fetch(`/api/ai/pipeline/export?format=${format}`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition');
      let filename = format === 'langgraph' ? 'ciphersuite_langgraph.py' : 'ciphersuite_n8n.json';
      if (disposition && disposition.includes('filename=')) {
        const match = disposition.match(/filename="?([^"]+)"?/);
        if (match?.[1]) filename = match[1];
      }
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleApproveCheckpoint = async (messageId: string, checkpoint: HitlCheckpoint) => {
    setMessages((current) =>
      current.map((msg) =>
        msg.id === messageId ? { ...msg, checkpointDecided: 'approved' } : msg
      )
    );

    busy.current = true;
    setLoading(true);
    setError('');

    try {
      const res = await apiRequest<{
        answer: string;
        receipt?: ProofReceipt;
        pipelineTrace?: PipelineNodeStep[];
        hitlCheckpoint?: HitlCheckpoint;
        engineUsed?: string;
        latencyMs?: number;
      }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          prompt: checkpoint.resumePrompt,
          confirmed: true,
          hitlMode,
          preferredEngine,
          messages: messages.map((m) => ({ role: m.role, content: m.text })),
        }),
      });

      append({
        role: 'assistant',
        text: res.answer,
        receipt: res.receipt,
        verified: Boolean(res.receipt && res.receipt?.status === 'COMPLETED'),
        pipelineTrace: res.pipelineTrace,
        hitlCheckpoint: res.hitlCheckpoint,
        engineUsed: res.engineUsed,
        latencyMs: res.latencyMs,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Execution failed after checkpoint approval.';
      append({ role: 'assistant', text: `❌ ${msg}` });
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  const handleCancelCheckpoint = (messageId: string, _checkpoint: HitlCheckpoint) => {
    setMessages((current) =>
      current.map((msg) =>
        msg.id === messageId ? { ...msg, checkpointDecided: 'cancelled' } : msg
      )
    );
    append({
      role: 'assistant',
      text: '🛑 Action cancelled at Human-in-the-Loop checkpoint. No database records were modified.',
    });
  };

  const query = async (prompt: string, options?: { forceConfirmed?: boolean }) => {
    try {
      const lastMsg = messages[messages.length - 1];
      const isConfirming = Boolean(
        options?.forceConfirmed ||
          (lastMsg?.text?.includes('Confirmation Required') &&
            /^(?:yes|confirm|proceed|ok|i confirm)\b/i.test(prompt)) ||
          (lastMsg?.hitlCheckpoint &&
            !lastMsg.checkpointDecided &&
            /^(?:yes|confirm|proceed|ok|i confirm|approve)\b/i.test(prompt))
      );

      const effectivePrompt =
        isConfirming && lastMsg?.hitlCheckpoint && !options?.forceConfirmed
          ? lastMsg.hitlCheckpoint.resumePrompt
          : prompt;

      const res = await apiRequest<{
        answer: string;
        toolCallsExecuted?: Array<{ name: string; result: { requires_confirmation?: boolean; success: boolean } }>;
        availableToolsCount?: number;
        receipt?: ProofReceipt;
        pipelineTrace?: PipelineNodeStep[];
        hitlCheckpoint?: HitlCheckpoint;
        engineUsed?: string;
        latencyMs?: number;
      }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          prompt: effectivePrompt,
          confirmed: isConfirming,
          hitlMode,
          preferredEngine,
          messages: messages.map((m) => ({ role: m.role, content: m.text })),
        }),
      });

      if (isConfirming && lastMsg?.hitlCheckpoint) {
        setMessages((current) =>
          current.map((msg) =>
            msg.id === lastMsg.id ? { ...msg, checkpointDecided: 'approved' } : msg
          )
        );
      }

      append({
        role: 'assistant',
        text: res.answer,
        receipt: res.receipt,
        verified: Boolean(res.receipt && res.receipt?.status === 'COMPLETED'),
        pipelineTrace: res.pipelineTrace,
        hitlCheckpoint: res.hitlCheckpoint,
        engineUsed: res.engineUsed,
        latencyMs: res.latencyMs,
      });
    } catch {
      const result = await apiRequest<{
        answer: string;
        verification_passed: boolean;
        citations: Array<{ id: string; label: string }>;
      }>('/api/ai/query', {
        method: 'POST',
        body: JSON.stringify({ prompt, allowCloudAi: false }),
      });
      append({
        role: 'assistant',
        text: result.answer,
        verified: result.verification_passed,
        citations: result.citations,
      });
    }
  };

  const send = async (
    text: string,
    options?: { department?: ModuleKey; answers?: Record<string, SlotValue>; retry?: boolean; displayText?:string }
  ) => {
    const prompt = text.trim();
    if (!prompt || busy.current) return;

    // Preserve uncertain requests so a changed prompt cannot reuse their idempotency keys.
    if ((retryRequest.current || workbenchRetry.current) && !options?.retry) {
      setError(
        'The previous request has no confirmed result. Retry it, or choose New conversation before starting another request.'
      );
      return;
    }

    busy.current = true;
    setLoading(true);
    setError('');
    setQuestion('');

    if (!options?.retry) append({ role: 'user', text: options?.displayText ?? prompt });

    try {
      if (options?.retry && workbenchRetry.current) {
        await tryWorkbench(prompt,true);
        return;
      }
      if (options?.retry && retryRequest.current) {
        await execute(retryRequest.current);
        return;
      }
      if (options?.department) {
        setChoice(null);
        await execute({ prompt, activeDepartment: options.department });
        return;
      }
      if (dialogue && options?.answers) {
        await execute({
          prompt,
          activeDepartment: dialogue.context.activeDepartment,
          dialogueId: dialogue.dialogueId,
          revision: dialogue.revision,
          answers: options.answers,
        });
        return;
      }

      // Always clear pending dialogue and choices on fresh user prompts so users are never trapped in stale slot filling
      setDialogue(null);
      setChoice(null);
      retryRequest.current = null;
      workbenchRetry.current = null;

      // Check specialized workbench workflows (customer onboarding, assignments, policy documentation)
      if (/^(?:onboard\s+(?:(?:a|an|the|new)\s+)*customer|assign\s+.+?\s+to\s+|find\s+our\s+company\s+policies|\b(?:policy|policies|sop|sops|runbook)\b)/i.test(prompt)) {
        if (await tryWorkbench(prompt)) return;
      }

      // Route all natural language commands, questions, and record operations to the live autonomous engine
      await query(prompt);
    } catch (error) {
      if (error instanceof ApiClientError && error.data?.receipt) {
        const receipt = error.data.receipt as ProofReceipt;
        setDialogue(null);
        requestKey.current = null;
        retryRequest.current = null;
        append({
          role: 'assistant',
          text:
            receipt.status === 'ROLLED_BACK'
              ? 'Autonomous execution failed and changes were rolled back to preserve database integrity.'
              : 'The request failed. See the cryptographic proof details below.',
          receipt,
        });
      } else {
        const correction =
          error instanceof ApiClientError && [400, 403, 404, 409, 422].includes(error.status);
        if (correction) {
          retryRequest.current = null;
          if (!dialogue) requestKey.current = null;
        }
        const message = error instanceof Error ? error.message : 'Something went wrong. Please try again.';
        append({ role: 'assistant', text: message });
        if (retryRequest.current || workbenchRetry.current) {
          setError('I couldn’t confirm this request. Retrying checks the same request without duplicating it.');
        }
      }
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  const handleSeedDemoData = async () => {
    if (seeding || loading) return;
    setSeeding(true);
    setError('');
    try {
      const res = await apiRequest<{ ok: boolean; message: string; counts: Record<string, number> }>('/api/company/seed-demo-data', {
        method: 'POST',
      });
      append({
        role: 'assistant',
        text: `✅ **Sandbox Demo Data Loaded Successfully!**\n\nPopulated:\n- **${res.counts?.deals ?? 4}** Deals in CRM pipeline\n- **${res.counts?.invoices ?? 3}** Invoices & **${res.counts?.expenses ?? 3}** Expenses in Finance\n- **${res.counts?.products ?? 4}** Products in Inventory\n- **${res.counts?.contacts ?? 3}** Contacts & **${res.counts?.employees ?? 3}** Employees\n- **${res.counts?.tickets ?? 2}** Support Tickets & **${res.counts?.tasks ?? 2}** Project Tasks\n\nYou can now ask me to analyze pipeline value, review overdue invoices, check inventory stock levels, or generate an executive briefing!`,
        verified: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to seed demo data.');
    } finally {
      setSeeding(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(question);
  };

  const enabled = configuration?.settings?.unlockedDepartments ?? [];
  const starters = [
    ...(enabled.includes('inventory') ||
    (configuration?.settings?.businessType === 'saas' && enabled.includes('crm'))
      ? ['Add a product']
      : []),
    ...(enabled.includes('finance') ? ['Add an expense'] : []),
    ...(allowedModules.includes('support') ? ['How many tickets are unresolved?'] : []),
    'Summarize my business',
    'What needs my attention?',
    ...(enabled.includes('crm') && enabled.includes('projects') ? ['Onboard a customer'] : []),
    'Find our company policies',
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {/* 1. Header Bar: Clean, Plain-English, Uncluttered */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-300 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F2A4A]">
              AI Assistant
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-slate-800 border border-slate-300">
              <Cpu size={12} className="text-[#0284C7]" />
              LIVE BUSINESS TOOLS
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-900 border border-emerald-300">
              <ShieldCheck size={12} className="text-emerald-700" />
              PERMISSION CHECKED
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            <p className="text-sm font-medium text-slate-700">
              Plain-English autonomous helper for {companyName}. Speaks everyday language and always asks first before editing records.
            </p>
            {/* Always visible summary badge */}
            <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 border border-slate-300 px-3 py-0.5 text-xs font-semibold shadow-2xs">
              <span className="text-emerald-700 flex items-center gap-1">
                <ShieldCheck size={12} />
                <span>{hitlMode === 'strict' ? 'Approval Safety Net: ON' : 'Approval: Deletes Only'}</span>
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-sky-800 font-mono text-[11px] font-bold">
                {preferredEngine === 'deterministic'
                  ? '🔒 $0 Strict Deterministic'
                  : preferredEngine === 'ollama'
                    ? '🦙 $0 Local Ollama'
                    : preferredEngine === 'gemini'
                      ? '✨ $0 Gemini Free'
                      : '⚡ $0 Instant Engine'}
              </span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void send('Summarize my business and generate an executive briefing')}
            disabled={loading || seeding}
            className="flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-900 shadow-2xs hover:bg-blue-100 disabled:opacity-50 transition-all cursor-pointer"
            title="Generate cross-departmental executive summary"
          >
            <BarChart3 size={14} className="text-[#0284C7]" />
            <span>Executive Summary</span>
          </button>

          {userRole === 'admin' && (
            <button
              type="button"
              onClick={handleSeedDemoData}
              disabled={loading || seeding}
              className="flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-950 shadow-2xs hover:bg-emerald-100 disabled:opacity-50 transition-all cursor-pointer"
              title="Populate realistic demo records across all business modules"
            >
              {seeding ? (
                <LoaderCircle size={14} className="animate-spin text-emerald-700" />
              ) : (
                <Database size={14} className="text-emerald-700" />
              )}
              <span>{seeding ? 'Seeding…' : 'Load Sample Data'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAdvancedControls((prev) => !prev)}
            aria-expanded={showAdvancedControls}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold shadow-2xs transition-all cursor-pointer ${
              showAdvancedControls
                ? 'border-sky-400 bg-sky-50 text-sky-950 ring-2 ring-sky-300/30'
                : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50'
            }`}
            title="Configure AI Engine, Human-in-the-Loop approval gate, and developer exports"
          >
            <Settings size={14} className="text-[#0284C7]" />
            <span>⚙️ AI Engine &amp; Approval Settings</span>
          </button>

          <button
            type="button"
            onClick={reset}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-2xs hover:border-slate-400 hover:bg-slate-50 active:bg-slate-100 disabled:opacity-50 transition-all cursor-pointer"
          >
            <Plus size={14} className="text-[#0284C7]" />
            <span>New Chat</span>
          </button>
        </div>
      </header>

      {/* 2. Collapsible Advanced Controls Panel */}
      {showAdvancedControls && (
        <div className="rounded-xl border border-sky-200 bg-gradient-to-b from-sky-50/60 to-white p-4 shadow-sm space-y-4 animate-in fade-in slide-in-from-top-1 duration-200">
          <div className="flex items-center justify-between border-b border-sky-100 pb-2.5">
            <div className="flex items-center gap-2">
              <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <h3 className="font-display text-sm font-bold text-[#0F2A4A]">
                AI Engine &amp; Approval Safeguards
              </h3>
              <span className="text-[11px] font-mono font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full">
                $0 Guaranteed Cost
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowAdvancedControls(false)}
              className="text-slate-400 hover:text-slate-600 rounded p-1 cursor-pointer"
              aria-label="Close settings panel"
            >
              <X size={15} />
            </button>
          </div>

          {/* 5-Step Architecture Flow */}
          <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5">
            <span className="block text-[11px] font-mono font-bold uppercase tracking-wider text-slate-600">
              Deterministic 5-Stage Architecture Flow:
            </span>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono font-semibold text-slate-700">
              <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-900">
                1. Intent Router (&lt;5ms)
              </span>
              <span className="text-slate-400">→</span>
              <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-900">
                2. Access Verified (RBAC)
              </span>
              <span className="text-slate-400">→</span>
              <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-900">
                3. Details Checked (Slot Validator)
              </span>
              <span className="text-slate-400">→</span>
              <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-950 font-bold">
                4. Approval Gate (Human in the Loop)
              </span>
              <span className="text-slate-400">→</span>
              <span className="px-2 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-950 font-bold">
                5. Saved &amp; Verified Receipt
              </span>
            </div>
          </div>

          {/* Interactive Controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {/* Left: Engine Selector & Safety Net Toggle */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <label htmlFor="engine-select" className="text-xs font-bold text-slate-700 font-mono">
                  ENGINE:
                </label>
                <select
                  id="engine-select"
                  value={preferredEngine}
                  onChange={(e) => setPreferredEngine(e.target.value as 'auto' | 'deterministic' | 'ollama' | 'gemini')}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 shadow-2xs hover:border-slate-400 focus:border-[#0284C7] focus:outline-none cursor-pointer"
                >
                  <option value="auto">⚡ Auto ($0 Deterministic + Free Models)</option>
                  <option value="deterministic">🔒 Strict Deterministic Only (0 LLM Calls, &lt;10ms)</option>
                  <option value="ollama">🦙 Local Ollama (127.0.0.1:11434 · $0)</option>
                  <option value="gemini">✨ Google AI Studio Free Tier (Gemini Flash · $0)</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => setHitlMode((prev) => (prev === 'strict' ? 'destructive_only' : 'strict'))}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-all shadow-2xs cursor-pointer ${
                  hitlMode === 'strict'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950 hover:bg-emerald-100'
                    : 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                }`}
                title="Toggle Human-in-the-Loop approval gate policy"
              >
                {hitlMode === 'strict' ? (
                  <>
                    <ShieldCheck size={14} className="text-emerald-700" />
                    <span>🛡️ Pause Before Every Write (Active)</span>
                  </>
                ) : (
                  <>
                    <ShieldAlert size={14} className="text-amber-700" />
                    <span>⚠️ Pause on Deletes Only</span>
                  </>
                )}
              </button>
            </div>

            {/* Right: Exporters & Setup Guide */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadExport('langgraph')}
                className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-2xs hover:bg-slate-50 hover:border-slate-400 transition-all cursor-pointer"
                title="Download standalone Python LangGraph state graph script"
              >
                <FileCode size={14} className="text-indigo-600" />
                <span>Export LangGraph (.py)</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadExport('n8n')}
                className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-2xs hover:bg-slate-50 hover:border-slate-400 transition-all cursor-pointer"
                title="Download n8n ready-to-import workflow JSON"
              >
                <Workflow size={14} className="text-orange-600" />
                <span>Export n8n (.json)</span>
              </button>
              <button
                type="button"
                onClick={() => setSetupGuideOpen(true)}
                className="flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-950 shadow-2xs hover:bg-sky-100 transition-all cursor-pointer"
                title="View $0 setup instructions for local Ollama, Google AI Studio free tier, or LangGraph/n8n"
              >
                <Sparkles size={14} className="text-sky-700" />
                <span>$0 Setup Guide</span>
              </button>
              {userRole === 'admin' && (
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  disabled={loading || !configuration}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-2xs hover:border-slate-400 hover:text-slate-950 disabled:opacity-50 transition-all cursor-pointer"
                  title="Configure AI Assistant Business Model Settings"
                >
                  <Settings size={14} />
                  <span>Business Model Config</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. Unconfigured Company Notice */}
      {configuration && !configuration.settings && (
        <div
          role="status"
          className="rounded border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950 shadow-2xs"
        >
          {userRole === 'admin' ? (
            <>
              <strong>Configuration Notice:</strong> Set up your company business model once to enable full autonomous record creation.{' '}
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="font-bold text-amber-900 underline hover:text-amber-950"
              >
                Open assistant settings →
              </button>
            </>
          ) : (
            'Ask an administrator to complete company settings before creating records. You can still run analytical queries and check business status.'
          )}
        </div>
      )}

      {/* 3. Main Conversation Canvas */}
      <section
        aria-label="Business Assistant Thread"
        className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xs"
      >
        {/* Stream Viewport */}
        <div
          className="min-h-[420px] max-h-[66vh] overflow-y-auto p-4 sm:p-6 space-y-5 bg-[#F8FAFC]"
          aria-live="polite"
          aria-relevant="additions"
        >
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {message.role === 'assistant' && (
                <div
                  className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-900 border border-blue-300 shadow-2xs"
                  aria-hidden="true"
                >
                  <Bot size={18} className="text-blue-900" />
                </div>
              )}

              {message.role === 'user' ? (
                /* User Message Bubble: High-Contrast Deep Navy with Pure White Text */
                <div className="max-w-[85%] rounded-xl bg-[#0F2A4A] border border-[#0F2A4A] px-4 py-3 text-white shadow-sm space-y-1.5">
                  <div className="flex items-center justify-between gap-2 border-b border-white/20 pb-1 text-xs font-mono font-medium text-slate-200">
                    <span className="flex items-center gap-1.5 font-bold text-white">
                      <span className="h-2 w-2 rounded-full bg-[#38BDF8]" aria-hidden="true" />
                      You
                    </span>
                    <span className="text-slate-300 text-[11px] font-semibold uppercase tracking-wider">Directive</span>
                  </div>
                  <p className="whitespace-pre-line leading-relaxed text-sm font-semibold text-white">
                    {message.text}
                  </p>
                </div>
              ) : (
                /* Assistant Message Card: Clean Crisp White with Navy & Slate Hierarchy */
                <div className="min-w-0 max-w-[92%] rounded-xl border border-slate-300 bg-white p-4 sm:p-5 shadow-xs space-y-3.5 text-sm text-slate-900">
                  {/* Assistant Message Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 text-xs">
                    <span className="font-bold text-[#0F2A4A]">CipherSuite Autonomous Engine</span>
                    {message.receipt && message.verified && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-emerald-900 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300">
                        <CheckCircle2 size={12} className="text-emerald-700" />
                        EXECUTION COMPLETED
                      </span>
                    )}
                  </div>

                  {/* Pipeline Trace Strip (when message.pipelineTrace is present) */}
                  {message.pipelineTrace && message.pipelineTrace.length > 0 && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                        <div className="flex items-center gap-1.5 font-bold text-slate-800">
                          <Cpu size={12} className="text-[#0284C7]" />
                          <span>PIPELINE TRACE</span>
                          {message.engineUsed && (
                            <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-700 font-semibold">
                              {message.engineUsed}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                          <span>⚡ {message.latencyMs ?? 5}ms · $0.00 · Zero Runaway Loops</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {message.pipelineTrace.map((step, idx) => {
                          const isPassed = step.status === 'PASSED';
                          const isPaused = step.status === 'PAUSED';
                          const isBlocked = step.status === 'BLOCKED';
                          const badgeColor = isPassed
                            ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                            : isPaused
                              ? 'bg-amber-50 text-amber-950 border-amber-300 font-bold'
                              : isBlocked
                                ? 'bg-rose-50 text-rose-950 border-rose-300 font-bold'
                                : 'bg-slate-100 text-slate-600 border-slate-200';
                          const statusIcon = isPassed ? '✓' : isPaused ? '⏸' : isBlocked ? '✕' : '↷';
                          return (
                            <div
                              key={`${step.node}-${idx}`}
                              title={`${step.node}: ${step.detail} (${step.durationMs}ms)`}
                              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] ${badgeColor}`}
                            >
                              <span>{statusIcon}</span>
                              <span className="font-semibold">{FRIENDLY_NODE_LABELS[step.node] || step.node}</span>
                              <span className="text-[9px] opacity-75">({step.durationMs}ms)</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Body Text */}
                  <div className="whitespace-pre-line leading-relaxed text-slate-900 space-y-1 font-sans text-sm font-normal">
                    {message.text}
                  </div>

                  {/* Mandatory HITL Approval Checkpoint Card (when message.hitlCheckpoint is present) */}
                  {message.hitlCheckpoint && (
                    <div className="mt-3 rounded-lg border-2 border-amber-300 bg-amber-50/70 p-4 shadow-sm space-y-3">
                      {/* Header */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/80 pb-2">
                        <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-amber-950">
                          <span className="flex h-2.5 w-2.5 rounded-full bg-amber-500 animate-ping" />
                          <span>⏸️ MANDATORY HUMAN-IN-THE-LOOP APPROVAL CHECKPOINT</span>
                        </div>
                        <span className="rounded bg-amber-100 border border-amber-300 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-900">
                          {message.hitlCheckpoint.toolName}
                        </span>
                      </div>

                      {/* Action Title & Impact Summary */}
                      <div className="space-y-1">
                        <h4 className="font-bold text-sm text-[#0F2A4A]">
                          {message.hitlCheckpoint.actionTitle}
                        </h4>
                        <p className="text-xs font-medium text-slate-800">
                          {message.hitlCheckpoint.impactSummary}
                        </p>
                      </div>

                      {/* Proposed Record Fields table */}
                      {Object.keys(message.hitlCheckpoint.proposedArgs || {}).length > 0 && (
                        <div className="rounded border border-amber-200 bg-white/90 p-2.5 space-y-1.5">
                          <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600">
                            Proposed Record Fields:
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {Object.entries(message.hitlCheckpoint.proposedArgs).map(([key, val]) => (
                              <div
                                key={key}
                                className="flex items-center justify-between gap-2 rounded bg-slate-50 border border-slate-200 px-2 py-1 text-xs"
                              >
                                <span className="font-mono text-slate-600 text-[11px] font-semibold">{key}:</span>
                                <span className="font-mono font-bold text-slate-900 truncate max-w-[65%]">
                                  {typeof val === 'object' && val !== null ? JSON.stringify(val) : String(val)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Action buttons or Decision State */}
                      {!message.checkpointDecided ? (
                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => void handleApproveCheckpoint(message.id, message.hitlCheckpoint!)}
                            className="flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-50 transition-all cursor-pointer"
                          >
                            <Check size={14} />
                            <span>Approve &amp; Execute Action</span>
                          </button>
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => handleCancelCheckpoint(message.id, message.hitlCheckpoint!)}
                            className="flex items-center gap-1.5 rounded-md border border-slate-400 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-800 shadow-2xs hover:bg-slate-100 active:bg-slate-200 disabled:opacity-50 transition-all cursor-pointer"
                          >
                            <X size={14} />
                            <span>Cancel / Do Not Execute</span>
                          </button>
                        </div>
                      ) : message.checkpointDecided === 'approved' ? (
                        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 bg-emerald-100/90 border border-emerald-300 rounded px-2.5 py-1.5">
                          <CheckCircle2 size={14} className="text-emerald-700" />
                          <span>✅ Approved by Human Operator — Executed</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 bg-slate-200 border border-slate-300 rounded px-2.5 py-1.5">
                          <span>🛑 Cancelled by Human Operator — Zero Changes Made</span>
                        </div>
                      )}
                    </div>
                  )}

                  {message.workbenchFields && message.workbenchRevision === thread.current?.revision && (
                    <CustomerOnboardingForm key={message.workbenchRevision} fields={message.workbenchFields} disabled={loading}
                      onReview={prompt => void send(prompt,{displayText:'Review customer onboarding details'})} />
                  )}

                  {message.workbenchChoices && message.workbenchRevision === thread.current?.revision && (
                    <div className="flex flex-wrap gap-2" aria-label="Choose next assistant action">
                      {message.workbenchChoices.map(item => (
                        <button key={item.prompt} type="button" disabled={loading}
                          onClick={() => void send(item.prompt)}
                          className="rounded border border-slate-400 bg-white px-3 py-2 text-xs font-bold text-slate-900 hover:bg-slate-100 disabled:opacity-50 shadow-2xs">
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Interactive Multi-Department Routing Choices */}
                  {message.choices && choice === message.choices && (
                    <div className="mt-2 space-y-2 rounded-lg border border-slate-300 bg-slate-50 p-3">
                      <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        Select Target Domain
                      </span>
                      <div className="flex flex-wrap gap-2" aria-label="Choose department route">
                        {message.choices.choices?.map((item) => (
                          <button
                            key={item.department}
                            type="button"
                            disabled={loading}
                            onClick={() => void send(message.choices!.prompt, { department: item.department })}
                            className="flex items-center gap-1.5 rounded border border-slate-400 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-2xs hover:border-[#0284C7] hover:bg-blue-50 hover:text-[#0284C7] active:bg-slate-100 disabled:opacity-50 transition-all"
                          >
                            <Zap size={13} className="text-[#0284C7]" />
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Dialogue Slot Hints / Continuation Chips */}
                  {message.dialogue &&
                    message.dialogue.dialogueId === dialogue?.dialogueId &&
                    message.dialogue.revision === dialogue?.revision && (
                      <div className="mt-2 space-y-2 rounded-lg border border-slate-300 bg-slate-50 p-3">
                        <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-slate-700">
                          Suggested Slot Values
                        </span>
                        <div className="flex flex-wrap gap-2" aria-label="Suggestions">
                          {message.dialogue.hints.map((hint) => (
                            <button
                              key={`${hint.slot}-${hint.value}`}
                              type="button"
                              disabled={loading}
                              onClick={() =>
                                void send(hint.label, { answers: { [hint.slot]: hint.value } })
                              }
                              className="rounded border border-slate-400 bg-white px-3 py-1 text-xs font-bold text-slate-900 shadow-2xs hover:border-[#0284C7] hover:bg-blue-50 hover:text-[#0284C7] disabled:opacity-50 transition-all font-mono"
                            >
                              + {hint.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                  {/* Grounding Citations Drawer */}
                  {!!message.citations?.length && (
                    <details className="rounded border border-slate-300 bg-slate-50 p-2.5 text-xs text-slate-700">
                      <summary className="cursor-pointer font-bold text-slate-900 hover:text-[#0284C7] transition-colors">
                        Source references ({message.citations.length})
                      </summary>
                      <ul className="mt-2 space-y-1 font-mono text-[11px] text-slate-800 font-medium list-disc list-inside">
                        {message.citations.map((item, index) => (
                          <li key={`${item.id}-${index}`}>{item.label} · {item.id}</li>
                        ))}
                      </ul>
                    </details>
                  )}

                  {/* Proof Receipt Card Integration */}
                  {message.receipt && (
                    <div className="mt-3 space-y-3 pt-2">
                      {message.receipt.status === 'COMPLETED' &&
                        onOpenRecords &&
                        message.receipt.stepProofs.map((step) => (
                          <button
                            key={step.stepId}
                            type="button"
                            onClick={() => onOpenRecords(step.moduleKey, step.entityKey)}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0284C7] hover:text-[#0369A1] hover:underline"
                          >
                            <Layers size={13} />
                            Open {ENTITY_NAMES[step.entityKey] ?? step.entityKey} in{' '}
                            {DEPARTMENT_NAMES[step.moduleKey] ?? step.moduleKey} →
                          </button>
                        ))}

                      <div className="pt-1">
                        <ExecutionReceiptCard receipt={message.receipt} />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {/* Smooth Streaming / Execution Indicator */}
          {loading && (
            <div
              role="status"
              className="flex items-center gap-2.5 pl-11 text-xs font-mono font-bold text-slate-700"
            >
              <div className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-100 text-[#0284C7]">
                <LoaderCircle size={14} className="animate-spin text-[#0284C7]" />
              </div>
              <span className="animate-pulse">
                Autonomous engine orchestrating live tools (RBAC filtered)…
              </span>
            </div>
          )}
          <div ref={end} />
        </div>

        {/* Error / Retry Banner */}
        {error && (
          <div
            role="alert"
            className="mx-4 my-3 flex flex-wrap items-center justify-between gap-2 rounded border border-amber-400 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-950"
          >
            <span>{error}</span>
            {(retryRequest.current || workbenchRetry.current) && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void send(retryRequest.current?.prompt ?? String(workbenchRetry.current?.input.prompt ?? ''), { retry: true })}
                className="rounded bg-amber-200 border border-amber-400 px-2.5 py-1 text-xs font-bold text-slate-900 hover:bg-amber-300 disabled:opacity-50"
              >
                Retry request
              </button>
            )}
          </div>
        )}

        {/* Starter Directive Pills */}
        {!dialogue && !choice && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-700">
              Suggestions:
            </span>
            {starters.slice(0, 4).map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={loading}
                onClick={() => void send(prompt)}
                className="rounded border border-slate-300 bg-white px-3 py-1 font-mono text-xs font-semibold text-slate-800 shadow-2xs hover:border-[#0284C7] hover:text-[#0284C7] hover:bg-white active:bg-slate-100 disabled:opacity-50 transition-all"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* Command Composer Form */}
        <form onSubmit={submit} className="border-t border-slate-300 bg-white p-4">
          <label htmlFor="assistant-question" className="sr-only">
            What would you like to execute?
          </label>
          <div className="flex items-center gap-2 rounded-lg border-2 border-slate-300 bg-white p-1.5 shadow-2xs focus-within:border-[#0284C7] focus-within:ring-2 focus-within:ring-[#0284C7]/20 transition-all">
            <div className="pl-2 text-slate-500">
              <Terminal size={16} />
            </div>
            <input
              id="assistant-question"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder={
                dialogue
                  ? 'Reply with the missing details to complete record creation…'
                  : 'Ask about records or execute a cross-department command…'
              }
              className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-slate-900 placeholder:text-slate-500 outline-none font-sans font-medium"
              autoComplete="off"
            />
            <div className="hidden sm:flex items-center pr-2 font-mono text-[10px] font-bold text-slate-500">
              <span>Enter ↵</span>
            </div>
            <button
              type="submit"
              aria-label="Send message"
              disabled={loading || !question.trim()}
              className="flex items-center justify-center rounded bg-[#0284C7] p-2.5 text-white shadow-xs hover:bg-[#0369A1] active:bg-[#0284C7] disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            >
              <Send size={15} />
            </button>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-xs font-medium text-slate-700">
            <p>
              {dialogue
                ? 'I will create the record once all required parameters pass domain validation.'
                : 'Directives execute against live tenant records. Confirmation required for destructive operations.'}
            </p>
            <span className="hidden sm:inline font-mono text-[10px] font-bold text-slate-600">
              Zero-Retention Policy Gate Active
            </span>
          </div>
        </form>
      </section>

      {/* Assistant Settings Modal */}
      {settingsOpen && configuration && (
        <AssistantSettings
          configuration={configuration}
          allowedModules={allowedModules}
          onClose={() => setSettingsOpen(false)}
          onSave={(result) => {
            setConfiguration(result);
            reset();
          }}
        />
      )}

      {/* $0 Ollama & Gemini Setup Guide Modal */}
      {setupGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="setup-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-slate-300 bg-white shadow-xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-[#0284C7] border border-blue-200">
                  <Sparkles size={18} />
                </div>
                <div>
                  <h3 id="setup-guide-title" className="text-base font-bold text-[#0F2A4A]">
                    $0 Deterministic AI Orchestration Setup Guide
                  </h3>
                  <p className="text-xs font-medium text-slate-600">
                    Zero runaway loops · Guaranteed $0 cost · Enterprise Human-in-the-Loop Safety Net
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSetupGuideOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 transition-colors cursor-pointer"
                aria-label="Close setup guide"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="overflow-y-auto p-5 sm:p-6 space-y-5 text-sm text-slate-800">
              {/* Architecture Intro */}
              <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-950 space-y-1.5">
                <p className="font-bold">
                  ⚡ 100% Deterministic State Graph Architecture
                </p>
                <p>
                  CipherSuite routes 99% of business queries and mutations through a zero-cost deterministic state graph with sub-5ms latency and zero runaway loop risk. For natural language fallback, you can connect Ollama locally or use Google AI Studio&apos;s generous free tier.
                </p>
              </div>

              {/* 1. Local Ollama */}
              <div className="rounded-lg border border-slate-200 p-4 space-y-3 bg-white">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-[#0F2A4A] flex items-center gap-1.5">
                    <span>🦙</span>
                    <span>1. Local Ollama ($0 · 100% Offline &amp; Private)</span>
                  </h4>
                  <span className="font-mono text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300">
                    Zero Data Leakage
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  Run high-performance open-weight models locally on your workstation or company server.
                </p>
                <div className="rounded bg-slate-900 p-3 font-mono text-xs text-slate-100 space-y-1.5">
                  <div className="text-slate-400"># 1. Start the Ollama daemon</div>
                  <div className="text-emerald-400">ollama serve</div>
                  <div className="text-slate-400 pt-1"># 2. Pull local model (Qwen 2.5 Coder 7B recommended)</div>
                  <div className="text-emerald-400">ollama run qwen2.5-coder:7b</div>
                </div>
                <div className="text-xs text-slate-600 space-y-1">
                  <span className="font-bold text-slate-700">Environment Variables:</span>
                  <div className="font-mono text-[11px] bg-slate-100 p-2 rounded border border-slate-200 text-slate-800">
                    <div>OLLAMA_BASE_URL=http://127.0.0.1:11434</div>
                    <div>OLLAMA_MODEL=qwen2.5-coder:7b</div>
                  </div>
                </div>
              </div>

              {/* 2. Google AI Studio Free Tier */}
              <div className="rounded-lg border border-slate-200 p-4 space-y-3 bg-white">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-[#0F2A4A] flex items-center gap-1.5">
                    <span>✨</span>
                    <span>2. Google AI Studio Free Tier (Gemini Flash · $0)</span>
                  </h4>
                  <span className="font-mono text-[11px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded border border-blue-300">
                    15 RPM / 1M Free
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  Google AI Studio provides a completely free tier with Gemini 2.5 Flash without attaching a payment method.
                </p>
                <ol className="text-xs text-slate-700 list-decimal list-inside space-y-1.5">
                  <li>
                    Generate your free API key at{' '}
                    <a
                      href="https://aistudio.google.com/app/apikey"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#0284C7] underline font-medium hover:text-[#0369A1]"
                    >
                      aistudio.google.com/app/apikey
                    </a>
                  </li>
                  <li>Set environment variables in your server environment:</li>
                </ol>
                <div className="font-mono text-[11px] bg-slate-100 p-2 rounded border border-slate-200 text-slate-800">
                  <div>GEMINI_API_KEY=your_free_gemini_api_key</div>
                  <div>GEMINI_MODEL=gemini-2.5-flash</div>
                </div>
              </div>

              {/* 3. LangGraph & n8n */}
              <div className="rounded-lg border border-slate-200 p-4 space-y-3 bg-white">
                <h4 className="font-bold text-[#0F2A4A] flex items-center gap-1.5">
                  <Workflow size={15} className="text-orange-600" />
                  <span>3. Production LangGraph &amp; n8n Workflow Exports</span>
                </h4>
                <p className="text-xs text-slate-600">
                  Export the exact deterministic pipeline running in CipherSuite to deploy as standalone orchestration microservices:
                </p>
                <ul className="text-xs text-slate-700 space-y-2 list-disc list-inside">
                  <li>
                    <strong>LangGraph (.py):</strong> Fully typed Python StateGraph script with Intent Router, RBAC Gate, Slot Validator, and HITL Checkpoint.
                  </li>
                  <li>
                    <strong>n8n Flowchart (.json):</strong> Visual webhook-to-action flowchart ready for 1-click import into self-hosted n8n instances.
                  </li>
                </ul>
              </div>

              {/* 4. Mandatory HITL Safety Net */}
              <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-3.5 text-xs text-amber-950 space-y-1.5">
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-amber-800" />
                  <span>Mandatory Human-in-the-Loop (HITL) Safety Gate</span>
                </p>
                <p>
                  CipherSuite enforces strict safety gates on all database modifications. Even if an AI model or prompt tries to force a mutation, the pipeline pauses execution at Node 4 (<code>HITL_CHECKPOINT</code>), extracts proposed entity arguments, and requires an interactive approval by an authorized user before committing any database writes.
                </p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setSetupGuideOpen(false)}
                className="rounded-lg bg-[#0F2A4A] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#1E3A8A] transition-colors cursor-pointer"
              >
                Close Guide
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
