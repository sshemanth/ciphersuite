import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FolderKanban,
  Headphones,
  Package,
  Receipt,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { AnalyticsSummary, Company, ModuleKey, UserProfile } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';
import { formatCurrency } from '../utils/format';
import { MODULE_REGISTRY } from '../config/moduleRegistry';
import type { WorkspaceView } from './BizSidebar';

interface Props {
  user: UserProfile;
  company: Company;
  onNavigate: (view: WorkspaceView) => void;
}

type Row = Record<string, unknown>;
const stages = ['Lead', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'];

export function BizAnalyticsView({ user, company, onNavigate }: Props) {
  const [summary, setSummary] = useState<AnalyticsSummary>();
  const [invoices, setInvoices] = useState<Row[]>([]);
  const [tasks, setTasks] = useState<Row[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [period, setPeriod] = useState<'monthly' | 'weekly'>('monthly');
  const [months, setMonths] = useState(6);

  useEffect(() => {
    let active = true;
    setErrors([]);
    const requests = [
      apiRequest<AnalyticsSummary>('/api/analytics').then((value) => {
        if (active) setSummary(value);
      }),
    ];
    if (user.allowedModules.includes('finance')) {
      requests.push(
        apiRequest<{ rows: Row[] }>('/api/modules/finance/invoices').then((value) => {
          if (active) setInvoices(value.rows);
        })
      );
    }
    if (user.allowedModules.includes('projects')) {
      requests.push(
        apiRequest<{ rows: Row[] }>('/api/modules/projects/tasks').then((value) => {
          if (active) setTasks(value.rows);
        })
      );
    }
    void Promise.allSettled(requests).then((results) => {
      if (active) {
        setErrors(
          results.flatMap((result) =>
            result.status === 'rejected' ? [(result.reason as Error).message] : []
          )
        );
      }
    });
    return () => {
      active = false;
    };
  }, [attempt, user.allowedModules]);

  if (!summary) {
    return (
      <div className="space-y-6 animate-pulse p-2">
        <div className="h-10 w-64 bg-slate-200 rounded-xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 bg-white rounded-2xl border border-slate-200 p-5 space-y-3" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-72 bg-white rounded-2xl border border-slate-200" />
          <div className="h-72 bg-white rounded-2xl border border-slate-200" />
        </div>
      </div>
    );
  }

  const has = (module: ModuleKey) => summary.permittedModules.includes(module);
  const kpi = summary.kpis;
  const paid = summary.invoiceBreakdown.find((item) => item.status.toLowerCase() === 'paid');

  const metrics = [
    {
      module: 'crm' as ModuleKey,
      title: 'Active Deal Pipeline',
      value: formatCurrency(kpi.pipelineValue || 0),
      detail: `${kpi.openDealsCount || 0} open deals in stage`,
      trend: '+18.4%',
      icon: TrendingUp,
      colorBg: 'bg-blue-50 text-blue-600 border border-blue-200/60',
    },
    {
      module: 'finance' as ModuleKey,
      title: 'Collected Revenue',
      value: formatCurrency(paid?.total || 0),
      detail: `${paid?.count || 0} paid invoices settled`,
      trend: '+12.1%',
      icon: Receipt,
      colorBg: 'bg-emerald-50 text-emerald-600 border border-emerald-200/60',
    },
    {
      module: 'projects' as ModuleKey,
      title: 'Active Projects',
      value: `${kpi.activeProjectsCount || 0} Ongoing`,
      detail: `${kpi.openTasksCount || 0} tasks in progress`,
      trend: 'On Track',
      icon: FolderKanban,
      colorBg: 'bg-indigo-50 text-indigo-600 border border-indigo-200/60',
    },
    {
      module: 'support' as ModuleKey,
      title: 'Open Support Tickets',
      value: `${kpi.openTicketsCount || 0} Tickets`,
      detail: 'Customer SLA responses pending',
      trend: '99.4% SLA',
      icon: Headphones,
      colorBg: 'bg-teal-50 text-teal-600 border border-teal-200/60',
    },
    {
      module: 'hr' as ModuleKey,
      title: 'Team Directory',
      value: `${kpi.activeEmployees || 0} Members`,
      detail: `${kpi.pendingLeaveRequests || 0} leave requests pending`,
      trend: 'Active',
      icon: Users,
      colorBg: 'bg-rose-50 text-rose-600 border border-rose-200/60',
    },
    {
      module: 'inventory' as ModuleKey,
      title: 'Products in Stock',
      value: `${kpi.productCount || 0} SKUs`,
      detail: `${kpi.lowStockCount || 0} below reorder mark`,
      trend: 'Stocked',
      icon: Package,
      colorBg: 'bg-amber-50 text-amber-600 border border-amber-200/60',
    },
  ]
    .filter((item) => has(item.module))
    .slice(0, 4);

  const now = new Date();
  const buckets = Array.from({ length: period === 'monthly' ? months : 8 }, (_, index) => {
    const start =
      period === 'monthly'
        ? new Date(now.getFullYear(), now.getMonth() - months + index + 1, 1)
        : new Date(now.getFullYear(), now.getMonth(), now.getDate() - (7 - index) * 7 - 6);
    const end =
      period === 'monthly'
        ? new Date(start.getFullYear(), start.getMonth() + 1, 1)
        : new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
    const total = invoices
      .filter((row) => {
        const due = new Date(`${row.due_date}T12:00:00`);
        return due >= start && due < end;
      })
      .reduce((sum, row) => sum + Number(row.total_amount || 0), 0);
    return {
      label: new Intl.DateTimeFormat(undefined, {
        month: 'short',
        ...(period === 'weekly' ? { day: 'numeric' } : {}),
      }).format(start),
      total,
    };
  });

  const max = Math.max(1, ...buckets.map((bucket) => bucket.total));
  const coordinates = buckets.map(
    (bucket, index) =>
      `${60 + (index * 520) / Math.max(1, buckets.length - 1)},${178 - (bucket.total / max) * 140}`
  );
  const openTasks = tasks
    .filter((row) => row.status !== 'done')
    .sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)))
    .slice(0, 4);
  const stageMax = Math.max(1, ...summary.dealsByStage.map((stage) => stage.value));

  return (
    <div className="space-y-6">
      {/* Executive Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-200/80">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Executive Overview
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Real-time telemetry and cash-flow diagnostics for {company.name}.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 shadow-2xs">
            <CalendarDays className="w-3.5 h-3.5 text-slate-400" />
            <span>
              {new Intl.DateTimeFormat(undefined, {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              }).format(now)}
            </span>
          </div>

          {has('assistant') && (
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-blue-600 text-white text-xs font-semibold transition-all shadow-xs cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-blue-300" />
              <span>Ask AI Workspace</span>
            </button>
          )}
        </div>
      </div>

      {!!errors.length && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex items-center justify-between">
          <span>Some telemetry panels could not refresh: {errors.join(' ')}</span>
          <button
            type="button"
            onClick={() => setAttempt((v) => v + 1)}
            className="font-bold underline hover:text-amber-950"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4 Elevated Bento Metric Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Key business metrics">
        {metrics.map((item, index) => {
          const orbColors = ['bg-pink-200/50', 'bg-sky-200/50', 'bg-amber-200/50', 'bg-emerald-200/50'];
          const orbColor = orbColors[index % orbColors.length];

          return (
            <button
              key={item.module}
              type="button"
              onClick={() => onNavigate(item.module)}
              className="w-full text-left p-5 rounded-2xl border border-white/90 glow-card-interactive shadow-sm hover:shadow-md transition-all group cursor-pointer relative overflow-hidden"
            >
              <div className={`absolute -right-6 -top-6 w-24 h-24 rounded-full ${orbColor} blur-xl pointer-events-none group-hover:scale-125 transition-transform duration-500`} />
              
              <div className="flex items-center justify-between gap-3 mb-3 relative z-10">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-600">
                  {item.title}
                </span>
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${item.colorBg} shadow-2xs`}>
                  <item.icon className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight font-display relative z-10">
                {item.value}
              </div>
              <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-slate-100/80 relative z-10">
                <span className="text-xs text-slate-600 truncate">{item.detail}</span>
                <span className="inline-flex items-center gap-0.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/80 shrink-0">
                  <ArrowUpRight className="w-3 h-3" />
                  {item.trend}
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Primary Analytics Grid: Revenue Trend & Attention Required */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Revenue Trend Chart (7 cols) */}
        {has('finance') && (
          <section className="lg:col-span-7 glow-card rounded-2xl border border-white/90 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 font-display">Invoicing &amp; Cash Flow Velocity</h2>
                <p className="text-xs text-slate-600 mt-0.5">Invoice totals grouped by due date.</p>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex p-1 bg-slate-100/90 rounded-xl border border-slate-200/80 text-xs font-semibold">
                  {(['monthly', 'weekly'] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setPeriod(v)}
                      className={`px-3 py-1 rounded-lg capitalize transition-all cursor-pointer ${
                        period === v ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 text-white shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>

                {period === 'monthly' && (
                  <select
                    value={months}
                    onChange={(e) => setMonths(Number(e.target.value))}
                    className="h-8 px-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
                  >
                    <option value={6}>Last 6 mo</option>
                    <option value={12}>Last 12 mo</option>
                  </select>
                )}
              </div>
            </div>

            {/* SVG Chart */}
            <div className="pt-2">
              <svg
                className="w-full h-auto block"
                viewBox="0 0 620 220"
                role="img"
                aria-label="Revenue chart"
              >
                <defs>
                  <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563EB" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#2563EB" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {[0, 1, 2, 3, 4].map((value) => (
                  <g key={value}>
                    <line
                      x1="60"
                      x2="595"
                      y1={178 - value * 35}
                      y2={178 - value * 35}
                      stroke="#F1F5F9"
                      strokeDasharray="4 4"
                    />
                    <text x="50" y={182 - value * 35} textAnchor="end" className="text-xs font-mono fill-slate-600 font-medium">
                      {formatCurrency((max * value) / 4, true)}
                    </text>
                  </g>
                ))}

                <path
                  d={`M ${coordinates.join(' L ')} L ${60 + ((buckets.length - 1) * 520) / Math.max(1, buckets.length - 1)},178 L 60,178 Z`}
                  fill="url(#revenueGradient)"
                  opacity={0.9}
                />

                <polyline
                  points={coordinates.join(' ')}
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />

                {buckets.map((bucket, index) => (
                  <g key={index}>
                    <circle
                      cx={60 + (index * 520) / Math.max(1, buckets.length - 1)}
                      cy={178 - (bucket.total / max) * 140}
                      r="4"
                      className="fill-blue-600 ring-4 ring-blue-100"
                    >
                      <title>
                        {bucket.label}: {formatCurrency(bucket.total)}
                      </title>
                    </circle>
                    <text
                      x={60 + (index * 520) / Math.max(1, buckets.length - 1)}
                      y="204"
                      textAnchor="middle"
                      className="text-xs font-mono font-medium fill-slate-600"
                    >
                      {bucket.label}
                    </text>
                  </g>
                ))}
              </svg>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-600 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                <span className="font-medium">Total invoiced value ({company.currency || 'USD'})</span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('finance')}
                className="font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
              >
                <span>View Finance Ledger</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>
        )}

        {/* Priority Attention Required (5 cols) */}
        <section className="lg:col-span-5 glow-card rounded-2xl border border-white/90 p-5 sm:p-6 shadow-sm space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 font-display">Priority Attention Required</h2>
            <p className="text-xs text-slate-600 mt-0.5">Operational bottlenecks requiring sign-off.</p>
          </div>

          <div className="divide-y divide-slate-100">
            {[
              {
                module: 'finance' as ModuleKey,
                count: kpi.overdueInvoicesCount || 0,
                title: 'Overdue Client Invoices',
                detail: 'Review unpaid invoices past due date',
                icon: Receipt,
                colorBadge: 'bg-rose-50 text-rose-700 border border-rose-200/50',
              },
              {
                module: 'inventory' as ModuleKey,
                count: kpi.lowStockCount || 0,
                title: 'Products Below Reorder Point',
                detail: 'Restock before inventory exhaustion',
                icon: Package,
                colorBadge: 'bg-amber-50 text-amber-700 border border-amber-200/50',
              },
              {
                module: 'hr' as ModuleKey,
                count: kpi.pendingLeaveRequests || 0,
                title: 'Leave Requests Pending Approval',
                detail: 'Employee requests awaiting manager review',
                icon: Users,
                colorBadge: 'bg-purple-50 text-purple-700 border border-purple-200/50',
              },
            ]
              .filter((item) => has(item.module))
              .map((item) => (
                <button
                  key={item.module}
                  type="button"
                  onClick={() => onNavigate(item.module)}
                  className="w-full text-left py-3.5 flex items-center justify-between gap-3 group hover:bg-purple-50/50 rounded-xl px-2.5 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${item.colorBadge} shadow-2xs`}>
                      <item.icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 group-hover:text-purple-700 transition-colors truncate">
                        {item.count} {item.title}
                      </div>
                      <div className="text-xs text-slate-600 truncate mt-0.5">{item.detail}</div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-purple-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              ))}
          </div>

          {!has('finance') && !has('inventory') && !has('hr') && (
            <p className="text-xs text-slate-600 py-6 text-center">No alerts in active departments.</p>
          )}
        </section>
      </div>

      {/* Secondary Grid: Pipeline Stage Breakdown & Open Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Deal Pipeline Funnel */}
        {has('crm') && (
          <section className="glow-card rounded-2xl border border-white/90 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 font-display">Sales Pipeline Stages</h2>
                <p className="text-xs text-slate-600 mt-0.5">Distribution of deal opportunities.</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('crm')}
                className="text-xs font-bold text-purple-600 hover:text-purple-800 flex items-center gap-1 cursor-pointer"
              >
                <span>Pipeline Board</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-3 pt-1">
              {stages.map((stage) => {
                const data = summary.dealsByStage.find((item) => item.stage === stage);
                const count = data?.count || 0;
                const value = data?.value || 0;
                const percent = stageMax > 0 ? (value / stageMax) * 100 : 0;
                return (
                  <div key={stage} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">{stage}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-slate-600 font-mono text-xs">{count} deals</span>
                        <span className="font-extrabold text-slate-900">{formatCurrency(value, true)}</span>
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 transition-all duration-500 shadow-2xs"
                        style={{ width: `${Math.max(4, percent)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Milestone Tasks */}
        {has('projects') && (
          <section className="glow-card rounded-2xl border border-white/90 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 font-display">Milestone Tasks</h2>
                <p className="text-xs text-slate-600 mt-0.5">Upcoming project deliverables &amp; owners.</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="text-xs font-bold text-purple-600 hover:text-purple-800 flex items-center gap-1 cursor-pointer"
              >
                <span>All Projects</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {openTasks.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {openTasks.map((row) => {
                  const isOverdue = String(row.due_date) < now.toISOString().slice(0, 10);
                  return (
                    <button
                      key={String(row.id)}
                      type="button"
                      onClick={() => onNavigate('projects')}
                      className="w-full text-left py-3 flex items-center justify-between gap-3 group hover:bg-purple-50/50 rounded-xl px-2.5 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Clock3
                          className={`w-4 h-4 shrink-0 ${
                            isOverdue ? 'text-red-500' : 'text-purple-600'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 group-hover:text-purple-600 transition-colors truncate">
                            {String(row.title)}
                          </div>
                          <div className="text-xs text-slate-600 font-mono mt-0.5 truncate">
                            {String(row.project_name)} · {String(row.assignee_name)}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-xs font-mono font-bold px-2 py-0.5 rounded-md shrink-0 ${
                          isOverdue
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {String(row.due_date)}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                <p className="text-xs font-bold text-slate-800">All project tasks completed</p>
                <p className="text-xs text-slate-600">No overdue or pending project deliverables.</p>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Department Quick Jump Navigation */}
      <section className="glow-card rounded-2xl border border-white/90 p-5 shadow-sm space-y-3">
        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-600">
          Fast Department Launcher
        </h3>
        <div className="flex flex-wrap gap-2.5">
          {MODULE_REGISTRY.filter((mod) => mod.group === 'operations' && has(mod.key)).map((mod) => (
            <button
              key={mod.key}
              type="button"
              onClick={() => onNavigate(mod.key)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/80 bg-white/70 hover:bg-gradient-to-r hover:from-pink-50 hover:via-purple-50 hover:to-sky-50 hover:border-purple-300 text-xs font-bold text-slate-800 transition-all cursor-pointer shadow-2xs"
            >
              <span>{mod.shortLabel}</span>
              <ArrowRight className="w-3.5 h-3.5 text-purple-500" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
