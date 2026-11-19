import { WorkspaceHeading, WorkspaceStat } from './WorkspaceUI';
import { Download, Plus, Trash2, Zap } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { UserRole } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';

interface AutomationRule {
  id: string;
  name: string;
  trigger_event: string;
  action_type: string;
  target_label: string;
  enabled: number;
}

interface BizAutomationViewProps {
  userRole: UserRole;
}

const TRIGGER_LABELS: Record<string, string> = {
  deal_won: 'When a CRM Deal is Won',
  ticket_created: 'When a Support Ticket is Created',
  stock_low: 'When SKU Stock Drops Below Reorder Level',
  candidate_hired: 'When a Candidate is Marked Hired',
  invoice_overdue: 'When an invoice becomes overdue',
};

const ACTION_LABELS: Record<string, string> = {
  notify_user: 'Send notification',
  create_task: 'Create project task',
};

export function BizAutomationView({ userRole }: BizAutomationViewProps) {
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [triggerEvent, setTriggerEvent] = useState('deal_won');
  const [actionType, setActionType] = useState('create_task');
  const [targetLabel, setTargetLabel] = useState('');
  const [error, setError] = useState<string | null>(null);

  const canDelete = userRole === 'admin' || userRole === 'manager';

  const loadRules = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ rules: AutomationRule[] }>('/api/automation/rules');
      setRules(res.rules);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRules();
  }, []);

  const handleToggle = async (rule: AutomationRule) => {
    const nextEnabled = rule.enabled ? 0 : 1;
    await apiRequest(`/api/automation/rules/${rule.id}`, {
      method: 'PUT',
      body: JSON.stringify({ enabled: Boolean(nextEnabled) }),
    });
    setRules((prev) =>
      prev.map((r) => (r.id === rule.id ? { ...r, enabled: nextEnabled } : r))
    );
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !targetLabel.trim()) {
      setError('Rule name and assignee / recipient target are required.');
      return;
    }
    try {
      const res = await apiRequest<{ rule: AutomationRule }>('/api/automation/rules', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          trigger_event: triggerEvent,
          action_type: actionType,
          target_label: targetLabel.trim(),
        }),
      });
      setRules((prev) => [...prev, res.rule]);
      setName('');
      setTargetLabel('');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      await apiRequest(`/api/automation/rules/${id}`, { method: 'DELETE' });
      setRules((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="workspace-automation workspace-page space-y-6">
      <WorkspaceHeading eyebrow="Workspace settings / Automation" title="Let the routine run itself" description="Connect business events to the next step. Build simple rules that keep your teams moving." />
      <div className="workspace-stats"><WorkspaceStat label="All workflows" value={rules.length} detail="Rules in this workspace" icon={Zap} /><WorkspaceStat label="Running" value={rules.filter(rule => rule.enabled).length} detail="Ready for matching events" icon={Zap} /><WorkspaceStat label="Paused" value={rules.filter(rule => !rule.enabled).length} detail="Available when you need them" icon={Zap} /></div>
      {/* Create Rule Form */}
      <form onSubmit={handleCreate} className="workspace-panel workspace-workflow-builder p-6 space-y-4">
        <h2 className="font-display text-base font-bold text-slate-900">
          Create a workflow
        </h2>
        {error && (
          <div role="alert" className="px-3 py-2 rounded bg-[#FEE2E2] text-sm text-[#991B1B]">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label htmlFor="rule-name" className="block text-sm font-semibold text-[#101828] mb-1">
              Rule name
            </label>
            <input
              id="rule-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Escalate new support tickets"
              className="w-full h-9 px-3 rounded border border-[#C3CAD3] bg-white text-sm text-[#101828]"
            />
          </div>
          <div>
            <label htmlFor="rule-trigger" className="block text-sm font-semibold text-[#101828] mb-1">
              Trigger
            </label>
            <select
              id="rule-trigger"
              value={triggerEvent}
              onChange={(e) => setTriggerEvent(e.target.value)}
              className="w-full h-9 px-3 rounded border border-[#C3CAD3] bg-white text-sm text-[#101828]"
            >
              {Object.entries(TRIGGER_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="rule-action" className="block text-sm font-semibold text-[#101828] mb-1">
              Action
            </label>
            <select
              id="rule-action"
              value={actionType}
              onChange={(e) => setActionType(e.target.value)}
              className="w-full h-9 px-3 rounded border border-[#C3CAD3] bg-white text-sm text-[#101828]"
            >
              {Object.entries(ACTION_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="rule-target" className="block text-sm font-bold text-slate-900 mb-1">
              Assignee or recipient
            </label>
            <div className="flex gap-2">
              <input
                id="rule-target"
                type="text"
                value={targetLabel}
                onChange={(e) => setTargetLabel(e.target.value)}
                placeholder="Elena Rostova"
                className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-500 font-medium"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 h-9 px-3.5 rounded-[10px] bg-[#0B5CAB] hover:bg-[#0A2857] text-white text-sm font-semibold shrink-0 shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add</span>
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Obsidian + Graphify Vault Export Card */}
      <section className="ep-card p-5 bg-gradient-to-r from-slate-50 to-slate-100 border border-slate-300 shadow-xs" aria-label="Export Enterprise Brain">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Distilled Company Brain (Obsidian Vault & Graphify)</h2>
            </div>
            <p className="text-sm text-slate-700 font-medium mt-1 max-w-xl">
              Export your approved operational playbooks, departmental SOP policies, and winning win-loss retrospectives as an open-standard Markdown Obsidian Vault with bidirectional <code>[[WikiLinks]]</code>.
            </p>
          </div>
          <a
            href="/api/automation/export-vault"
            className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-[10px] bg-[#0B5CAB] hover:bg-[#0A2857] text-white text-sm font-semibold shadow-xs transition-colors shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Export Brain (.zip)</span>
          </a>
        </div>
      </section>

      {/* Rules List */}
      <section className="ep-card overflow-hidden bg-white border border-slate-300 shadow-xs" aria-label="Configured Automation Rules">
        {loading ? (
          <div className="p-6 h-28 bg-slate-100 animate-pulse" />
        ) : (
          <div className="divide-y divide-[#DCE1E7]">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[#F7F8FA]"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900">{rule.name}</div>
                  <div className="text-sm text-slate-700 font-medium mt-0.5">
                    {TRIGGER_LABELS[rule.trigger_event] ?? rule.trigger_event} ·{' '}
                    <span className="font-bold text-sky-800">
                      {ACTION_LABELS[rule.action_type] ?? rule.action_type}
                    </span>{' '}
                    ({rule.target_label})
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggle(rule)}
                    aria-pressed={Boolean(rule.enabled)}
                    className={`h-8 px-3 rounded-lg text-sm font-mono font-bold border transition-colors cursor-pointer ${
                      rule.enabled
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-slate-100 border-slate-300 text-slate-700'
                    }`}
                  >
                    {rule.enabled ? 'Active' : 'Paused'}
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(rule.id)}
                      aria-label={`Delete rule ${rule.name}`}
                      className="w-8 h-8 rounded border border-[#FECACA] flex items-center justify-center text-[#B91C1C] hover:bg-[#FEE2E2]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
