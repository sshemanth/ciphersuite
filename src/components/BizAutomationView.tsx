import { Download, Plus, Trash2 } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { DEPARTMENT_VISUALS } from '../config/departmentVisuals';
import { UserRole } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';
import { IsometricImage } from './IsometricImage';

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

  const visual = DEPARTMENT_VISUALS.automation;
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
    <div className="space-y-6">
      <div className="ep-card p-5 flex items-center gap-4">
        <div className="hidden sm:flex w-20 h-20 rounded-lg border border-[#CBD5E1] bg-[#EDF2F7] p-1.5 shrink-0">
          <IsometricImage
            src={visual.imagePath}
            alt={visual.imageAlt}
            className="w-full h-full"
            imgClassName="w-full h-full object-contain"
            fallbackLabel="Automation"
          />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span
              className="w-2 h-2 rounded-xs shrink-0"
              style={{ backgroundColor: visual.floorColor }}
              aria-hidden="true"
            />
            <span className="font-mono text-[11px] text-slate-700 font-bold uppercase tracking-wider">
              Floor {visual.floorNumber} · Event Engine
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-[30px] font-bold leading-tight tracking-[-0.015em] text-slate-900 mt-0.5">
            Automation rules
          </h1>
          <p className="text-sm text-slate-700 font-medium mt-1">
            Rules that run when CRM, inventory, support or recruitment records change
          </p>
        </div>
      </div>

      {/* Create Rule Form */}
      <form onSubmit={handleCreate} className="ep-card p-5 space-y-4 bg-white border border-slate-300 shadow-xs">
        <h2 className="font-display text-base font-bold text-slate-900">
          Add rule
        </h2>
        {error && (
          <div role="alert" className="px-3 py-2 rounded bg-[#FEE2E2] text-xs text-[#991B1B]">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label htmlFor="rule-name" className="block text-xs font-semibold text-[#111C2C] mb-1">
              Rule name
            </label>
            <input
              id="rule-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Escalate new support tickets"
              className="w-full h-9 px-3 rounded border border-[#CBD5E1] bg-white text-sm text-[#111C2C]"
            />
          </div>
          <div>
            <label htmlFor="rule-trigger" className="block text-xs font-semibold text-[#111C2C] mb-1">
              Trigger
            </label>
            <select
              id="rule-trigger"
              value={triggerEvent}
              onChange={(e) => setTriggerEvent(e.target.value)}
              className="w-full h-9 px-3 rounded border border-[#CBD5E1] bg-white text-xs text-[#111C2C]"
            >
              {Object.entries(TRIGGER_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="rule-action" className="block text-xs font-semibold text-[#111C2C] mb-1">
              Action
            </label>
            <select
              id="rule-action"
              value={actionType}
              onChange={(e) => setActionType(e.target.value)}
              className="w-full h-9 px-3 rounded border border-[#CBD5E1] bg-white text-xs text-[#111C2C]"
            >
              {Object.entries(ACTION_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="rule-target" className="block text-xs font-bold text-slate-900 mb-1">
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
                className="inline-flex items-center gap-1 h-9 px-3.5 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs font-semibold shrink-0 shadow-xs cursor-pointer"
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
            <p className="text-xs text-slate-700 font-medium mt-1 max-w-xl">
              Export your approved operational playbooks, departmental SOP policies, and winning win-loss retrospectives as an open-standard Markdown Obsidian Vault with bidirectional <code>[[WikiLinks]]</code>.
            </p>
          </div>
          <a
            href="/api/automation/export-vault"
            className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs font-semibold shadow-xs transition-colors shrink-0"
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
          <div className="divide-y divide-[#E2E8F0]">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[#F8FAFC]"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900">{rule.name}</div>
                  <div className="text-xs text-slate-700 font-medium mt-0.5">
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
                    className={`h-8 px-3 rounded-lg text-xs font-mono font-bold border transition-colors cursor-pointer ${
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
