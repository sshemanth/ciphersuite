import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DEPARTMENT_VISUALS } from '../config/departmentVisuals';
import { AnalyticsSummary, Company, ModuleKey, UserProfile } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';
import { formatCurrency } from '../utils/financeLogic';
import { WorkspaceView } from './BizSidebar';
import { IsometricImage } from './IsometricImage';

interface BizAnalyticsViewProps {
  user: UserProfile;
  company: Company;
  onNavigate: (view: WorkspaceView) => void;
}

const DEAL_STAGES = ['Lead', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'];

const ROLE_DESCRIPTIONS: Record<UserProfile['role'], string> = {
  admin: 'Full company governance, team permissions, security audit log, and record deletion.',
  manager: 'Department operations leadership with create, edit, export, and deletion authority.',
  staff: 'Scoped operational access with create/update rights; destructive deletions are restricted.',
};

export function BizAnalyticsView({ user, company, onNavigate }: BizAnalyticsViewProps) {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<AnalyticsSummary>('/api/analytics')
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-64 bg-[#E2E8F0] rounded animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="ep-card p-5 h-28 animate-pulse bg-[#F1F5F9]" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="ep-card p-6 text-sm text-[#BA1A1A]" role="alert">
        {error ?? 'Unable to load analytics.'}
      </div>
    );
  }

  const { kpis, permittedModules } = summary;
  const has = (m: ModuleKey) => permittedModules.includes(m);

  const stageSeries = DEAL_STAGES.map((stage) => {
    const match = summary.dealsByStage.find((d) => d.stage === stage);
    return {
      stage,
      count: match?.count ?? 0,
      value: match?.value ?? 0,
    };
  });
  const maxStageVal = Math.max(...stageSeries.map((s) => s.value), 1000);

  const jumpModules = permittedModules.filter((m) => m !== 'analytics');

  return (
    <div className="space-y-6">
      {/* Role-Tailored Command Header */}
      <div className="ep-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start sm:items-center gap-4">
          <div className="hidden sm:flex w-20 h-20 rounded-lg border border-[#CBD5E1] bg-[#EDF2F7] p-1.5 shrink-0">
            <IsometricImage
              src={DEPARTMENT_VISUALS.analytics.imagePath}
              alt={DEPARTMENT_VISUALS.analytics.imageAlt}
              className="w-full h-full"
              imgClassName="w-full h-full object-contain"
              fallbackLabel="Analytics"
            />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A6578]">
              <span className="font-mono uppercase tracking-[0.04em] text-[#186777] font-semibold">
                {user.role} Workspace
              </span>
              <span aria-hidden="true">·</span>
              <span>{company.industry}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{permittedModules.length} Permitted Floors</span>
            </div>
            <h1 className="font-display text-2xl sm:text-[30px] font-semibold leading-tight tracking-[-0.015em] text-[#111C2C] mt-1">
              {summary.companyName} — {user.fullName}
            </h1>
            <p className="text-xs sm:text-sm text-[#5A6578] mt-1">
              {ROLE_DESCRIPTIONS[user.role]}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {user.role === 'admin' && (
            <button
              type="button"
              onClick={() => onNavigate('team')}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#0F2A4A] text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#186777]" aria-hidden="true" />
              <span>Team &amp; Audit Log</span>
            </button>
          )}
          {has('assistant') && (
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <span>Ask AI Assistant</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Dynamic Permitted KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 lg:gap-6">
        {has('crm') && (
          <button
            type="button"
            onClick={() => onNavigate('crm')}
            className="ep-card p-5 text-left hover:border-[#186777] transition-colors"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] whitespace-nowrap">
                Active Pipeline
              </span>
              <span className="font-mono text-[11px] text-[#186777] tabular-nums whitespace-nowrap">
                {kpis.openDealsCount ?? 0} deals
              </span>
            </div>
            <p className="font-display text-[28px] font-semibold text-[#0F2A4A] tabular-nums mt-2">
              {formatCurrency(kpis.pipelineValue ?? 0, true)}
            </p>
            <p className="text-xs text-[#5A6578] mt-1.5 font-mono tabular-nums">
              Closed Won: {formatCurrency(kpis.wonDealsValue ?? 0, true)}
            </p>
          </button>
        )}

        {has('finance') && (
          <button
            type="button"
            onClick={() => onNavigate('finance')}
            className="ep-card p-5 text-left hover:border-[#186777] transition-colors"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] whitespace-nowrap">
                Invoiced Total
              </span>
              <span className="font-mono text-[11px] text-[#D97736] tabular-nums whitespace-nowrap">
                {kpis.overdueInvoicesCount ?? 0} overdue
              </span>
            </div>
            <p className="font-display text-[28px] font-semibold text-[#186777] tabular-nums mt-2">
              {formatCurrency(kpis.invoicedTotal ?? 0, true)}
            </p>
            <p className="text-xs text-[#5A6578] mt-1.5 font-mono tabular-nums">
              Expenses: {formatCurrency(kpis.totalExpenses ?? 0, true)}
            </p>
          </button>
        )}

        {has('hr') && (
          <button
            type="button"
            onClick={() => onNavigate('hr')}
            className="ep-card p-5 text-left hover:border-[#186777] transition-colors"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] whitespace-nowrap">
                Team Headcount
              </span>
              <span className="font-mono text-[11px] text-[#5A6578] tabular-nums whitespace-nowrap">
                {kpis.pendingLeaveRequests ?? 0} leave
              </span>
            </div>
            <p className="font-display text-[28px] font-semibold text-[#111C2C] tabular-nums mt-2">
              {kpis.activeEmployees ?? 0}
            </p>
            <p className="text-xs text-[#5A6578] mt-1.5 font-mono tabular-nums">
              {has('recruitment')
                ? `${kpis.openPositionsCount ?? 0} open roles · ${kpis.activeCandidatesCount ?? 0} candidates`
                : 'Active headcount'}
            </p>
          </button>
        )}

        {has('inventory') && (
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="ep-card p-5 text-left hover:border-[#186777] transition-colors"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] whitespace-nowrap">
                Catalog SKUs
              </span>
              <span className="font-mono text-[11px] text-[#D97736] tabular-nums whitespace-nowrap">
                {kpis.lowStockCount ?? 0} low stock
              </span>
            </div>
            <p className="font-display text-[28px] font-semibold text-[#111C2C] tabular-nums mt-2">
              {kpis.productCount ?? 0} SKUs
            </p>
            <p className="text-xs text-[#5A6578] mt-1.5 font-mono tabular-nums">
              {has('support') ? `${kpis.openTicketsCount ?? 0} open support tickets` : 'Tracked catalog'}
            </p>
          </button>
        )}
      </div>

      {/* Deals by Stage Chart + Operational Attention Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {has('crm') && (
          <section className="lg:col-span-7 ep-card flex flex-col" aria-label="Deals by Stage">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#111C2C]">
                  Deals by Stage
                </h2>
                <p className="text-xs text-[#5A6578]">
                  Live CRM revenue distribution across pipeline stages
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('crm')}
                className="text-xs font-medium text-[#186777] hover:text-[#0F2A4A]"
              >
                Open CRM
              </button>
            </div>

            <div className="p-5 flex-1 flex flex-col justify-center">
              <svg viewBox="0 0 600 220" className="w-full h-[210px]" role="img" aria-label="Deals by stage bar chart">
                {[0, 0.5, 1].map((t, idx) => {
                  const y = 180 - t * 145;
                  return (
                    <g key={idx}>
                      <line x1="60" y1={y} x2="585" y2={y} stroke="#E2E8F0" strokeDasharray={idx === 0 ? undefined : '3 3'} />
                      <text x="50" y={y + 4} textAnchor="end" className="fill-[#5A6578] font-mono text-[10px]">
                        {formatCurrency(Math.round(maxStageVal * t), true)}
                      </text>
                    </g>
                  );
                })}

                {stageSeries.map((item, idx) => {
                  const x = 80 + idx * 84;
                  const h = (item.value / maxStageVal) * 145;
                  const fill =
                    item.stage === 'Won'
                      ? '#186777'
                      : item.stage === 'Lost'
                      ? '#94A3B8'
                      : item.stage === 'Negotiation'
                      ? '#D97736'
                      : '#0F2A4A';
                  return (
                    <g key={item.stage}>
                      <rect
                        x={x}
                        y={180 - Math.max(h, item.count > 0 ? 4 : 0)}
                        width="44"
                        height={Math.max(h, item.count > 0 ? 4 : 0)}
                        rx="3"
                        fill={fill}
                      />
                      <text
                        x={x + 22}
                        y={180 - Math.max(h, 4) - 6}
                        textAnchor="middle"
                        className="fill-[#111C2C] font-mono text-[10px] font-medium"
                      >
                        {item.count > 0 ? formatCurrency(item.value, true) : ''}
                      </text>
                      <text
                        x={x + 22}
                        y="202"
                        textAnchor="middle"
                        className="fill-[#5A6578] font-mono text-[10px]"
                      >
                        {item.stage}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>
        )}

        <section
          className={`${has('crm') ? 'lg:col-span-5' : 'lg:col-span-12'} ep-card flex flex-col`}
          aria-label="Operational Thresholds"
        >
          <div className="px-5 py-4 border-b border-[#E2E8F0]">
            <h2 className="font-display text-lg font-semibold text-[#111C2C]">
              Module Thresholds &amp; Attention
            </h2>
            <p className="text-xs text-[#5A6578]">
              Live replenishment alerts, invoices, and active workload
            </p>
          </div>

          <div className="p-5 space-y-5 flex-1">
            {has('inventory') && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-[11px] uppercase tracking-[0.04em] text-[#5A6578]">
                    Low Stock SKUs ({summary.lowStockItems.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('inventory')}
                    className="text-xs font-medium text-[#186777] hover:text-[#0F2A4A]"
                  >
                    Manage Stock
                  </button>
                </div>
                {summary.lowStockItems.length === 0 ? (
                  <p className="text-xs text-[#5A6578]">All inventory SKUs are above reorder levels.</p>
                ) : (
                  <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded">
                    {summary.lowStockItems.map((sku) => (
                      <div key={sku.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0 truncate">
                          <span className="font-mono font-semibold text-[#0F2A4A]">{sku.sku}</span>
                          <span className="text-[#43474E] ml-2">{sku.name}</span>
                        </div>
                        <span className="font-mono font-semibold text-[#D97736] tabular-nums whitespace-nowrap shrink-0">
                          {sku.stock_qty} / {sku.reorder_level} min
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {has('finance') && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-[11px] uppercase tracking-[0.04em] text-[#5A6578]">
                    Invoice Status Breakdown
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('finance')}
                    className="text-xs font-medium text-[#186777] hover:text-[#0F2A4A]"
                  >
                    View Ledger
                  </button>
                </div>
                <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded">
                  {summary.invoiceBreakdown.length === 0 ? (
                    <p className="p-3 text-xs text-[#5A6578]">No invoices recorded yet.</p>
                  ) : (
                    summary.invoiceBreakdown.map((row) => (
                      <div key={row.status} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                        <span className="font-mono uppercase text-[#111C2C]">
                          {row.status} ({row.count})
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-[#0F2A4A]">
                          {formatCurrency(row.total)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {!has('inventory') && !has('finance') && (
              <div className="space-y-2 text-sm text-[#43474E]">
                <p className="font-medium text-[#111C2C]">
                  Focused Department Scope
                </p>
                <p className="text-xs text-[#5A6578] leading-relaxed">
                  Your account is scoped strictly to {permittedModules.join(', ')}. Sensitive
                  financial ledgers, HR payroll, and procurement tables are isolated from your
                  session.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Role-Permitted Operating Floors Quick Directory */}
      <section aria-label="Permitted Operating Floors" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-[#111C2C]">
            Your Permitted Operating Floors
          </h2>
          <span className="font-mono text-xs text-[#5A6578]">
            {jumpModules.length} accessible floors
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {jumpModules.map((modKey) => {
            const spec = DEPARTMENT_VISUALS[modKey];
            if (!spec) return null;
            return (
              <button
                key={modKey}
                type="button"
                onClick={() => onNavigate(modKey)}
                className="ep-card p-4 text-left hover:border-[#186777] transition-colors flex items-center gap-3.5 group"
              >
                <div className="w-16 h-16 rounded border border-[#E2E8F0] bg-[#EDF2F7] p-1 shrink-0">
                  <IsometricImage
                    src={spec.imagePath}
                    alt={spec.imageAlt}
                    className="w-full h-full"
                    imgClassName="w-full h-full object-contain"
                    fallbackLabel={spec.shortName}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2 h-2 rounded-xs shrink-0"
                      style={{ backgroundColor: spec.floorColor }}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-[10px] uppercase tracking-[0.04em] text-[#5A6578]">
                      Floor {spec.floorNumber}
                    </span>
                  </div>
                  <div className="font-display text-sm font-semibold text-[#0F2A4A] group-hover:text-[#186777] truncate mt-0.5">
                    {spec.name}
                  </div>
                  <p className="text-xs text-[#5A6578] truncate mt-0.5">{spec.tagline}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
