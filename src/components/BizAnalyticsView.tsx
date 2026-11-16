import { ArrowRight, Building2, Check, HardHat, Layers, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DEPARTMENT_VISUALS } from '../config/departmentVisuals';
import { AnalyticsSummary, Company, ModuleKey, UserProfile } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';
import { formatCurrency, getCurrencySymbol } from '../utils/format';
import { WorkspaceView } from './BizSidebar';
import { IsometricImage } from './IsometricImage';

interface BizAnalyticsViewProps {
  user: UserProfile;
  company: Company;
  onNavigate: (view: WorkspaceView) => void;
}

const DEAL_STAGES = ['Lead', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'];

const ROLE_DESCRIPTIONS: Record<UserProfile['role'], string> = {
  admin: 'Full access, including team permissions, the audit log and deleting records',
  manager: 'Can create, edit, export and delete records in their departments',
  staff: 'Can create and edit records in their departments, but not delete them',
  broker: 'External Real Estate Partner: Lead registration, unit inventory, and commissions',
  buyer: 'External Real Estate Buyer: Unit details, payment schedules, and snag tickets',
  site_engineer: 'External Construction Lead: Daily progress reports, muster rolls, and BOQ',
  vendor_subcontractor: 'External Subcontractor: Purchase orders, RA bills, and measurement sheets',
  architect_consultant: 'External Design Consultant: Drawing revisions and RFI inspection sign-offs',
};

export function BizAnalyticsView({ user, company, onNavigate }: BizAnalyticsViewProps) {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(() => {
    try {
      return localStorage.getItem('ciphersuite_show_guided_onboarding') !== 'false';
    } catch {
      return true;
    }
  });

  const toggleGuide = () => {
    setShowGuide((prev) => {
      try {
        localStorage.setItem('ciphersuite_show_guided_onboarding', String(!prev));
      } catch {}
      return !prev;
    });
  };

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
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700 font-medium">
              <span className="font-mono text-sky-800 font-bold">
                <span className="capitalize">{user.role}</span> workspace
              </span>
              <span aria-hidden="true">·</span>
              <span>{company.industry}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-semibold">{permittedModules.length} floors</span>
              <span aria-hidden="true">·</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-200 text-slate-800 border border-slate-300">
                {company.industryVertical === 'real_estate'
                  ? 'Real Estate Suite'
                  : company.industryVertical === 'construction'
                  ? 'Construction Suite'
                  : 'General ERP'}{' '}
                · {company.currency || 'USD'} ({getCurrencySymbol(company.currency)})
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-[30px] font-bold leading-tight tracking-[-0.015em] text-slate-900 mt-1">
              {summary.companyName}
            </h1>
            <p className="text-xs sm:text-sm text-slate-700 font-medium mt-1">
              {ROLE_DESCRIPTIONS[user.role]}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {user.role === 'admin' && (
            <button
              type="button"
              onClick={() => onNavigate('team')}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shadow-2xs cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-sky-800" aria-hidden="true" />
              <span>Team &amp; audit log</span>
            </button>
          )}
          {has('assistant') && (
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-sm font-semibold transition-all whitespace-nowrap shadow-xs hover:shadow-md cursor-pointer"
            >
              <span>Ask the assistant</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Plain-English Guided Onboarding Banner */}
      <section className="bg-gradient-to-r from-slate-50 via-sky-50/50 to-slate-50 border border-slate-300 rounded-xl p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center font-bold text-sm shadow-xs">
              ✓
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {company.industryVertical === 'real_estate'
                  ? 'Real Estate Quick-Start: 4 Simple Steps'
                  : company.industryVertical === 'construction'
                  ? 'Construction Quick-Start: 4 Simple Steps'
                  : 'Getting Started: 4 Simple Steps'}
              </h2>
              <p className="text-xs text-slate-600 font-medium">
                {company.industryVertical === 'real_estate'
                  ? 'Manage your towers, units, broker commissions, and buyer schedules in 4 simple steps.'
                  : company.industryVertical === 'construction'
                  ? 'Track structural BOQ, daily progress reports, subcontractor bills, and RFIs in 4 simple steps.'
                  : 'Master sales deals, invoicing, stock inventory, and AI document scanning in 4 simple steps.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleGuide}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 transition-colors cursor-pointer shadow-2xs"
          >
            {showGuide ? 'Hide Guide' : 'Show Step-by-Step Guide'}
          </button>
        </div>

        {showGuide && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-200/80">
            {company.industryVertical === 'real_estate' ? (
              <>
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center">1</span>
                      <span className="text-xs font-bold text-slate-900">Explore Property Units</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Inspect flat inventory across towers with carpet area and pricing in {company.currency || 'USD'}.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onNavigate('verticals')}
                      className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-50 px-2 py-1 rounded"
                    >
                      View Units →
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center">2</span>
                      <span className="text-xs font-bold text-slate-900">Register Broker Leads</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Record channel partner prospective buyers and track brokerage commissions.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onNavigate('verticals')}
                      className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-50 px-2 py-1 rounded"
                    >
                      Broker Leads →
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center">3</span>
                      <span className="text-xs font-bold text-slate-900">Payment Schedules</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Track buyer installment due dates and 1-click print official cost sheets.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onNavigate('verticals')}
                      className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-50 px-2 py-1 rounded"
                    >
                      Payment Schedules →
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center">4</span>
                      <span className="text-xs font-bold text-slate-900">Smart Document AI</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Scan purchase agreements into tables and ask AI Copilot for availability.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onNavigate('verticals')}
                      className="text-[11px] font-bold text-sky-700 hover:text-sky-900 bg-sky-50 px-2 py-1 rounded"
                    >
                      Open Scanner →
                    </button>
                  </div>
                </div>
              </>
            ) : company.industryVertical === 'construction' ? (
              <>
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold flex items-center justify-center">1</span>
                      <span className="text-xs font-bold text-slate-900">Review BOQ Materials</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Inspect structural material quantities (RCC, Steel) and site store stock.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onNavigate('verticals')}
                      className="text-[11px] font-bold text-amber-700 hover:text-amber-900 bg-amber-50 px-2 py-1 rounded"
                    >
                      View BOQ →
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold flex items-center justify-center">2</span>
                      <span className="text-xs font-bold text-slate-900">Daily Site Progress (DPR)</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Log daily site execution, worker headcounts, weather, and photos.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onNavigate('verticals')}
                      className="text-[11px] font-bold text-amber-700 hover:text-amber-900 bg-amber-50 px-2 py-1 rounded"
                    >
                      Daily Progress →
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold flex items-center justify-center">3</span>
                      <span className="text-xs font-bold text-slate-900">Contractor Bills (RA)</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Certify subcontractor measurement sheets with automatic retention withholding.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onNavigate('verticals')}
                      className="text-[11px] font-bold text-amber-700 hover:text-amber-900 bg-amber-50 px-2 py-1 rounded"
                    >
                      Review RA Bills →
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold flex items-center justify-center">4</span>
                      <span className="text-xs font-bold text-slate-900">Drawings &amp; Document AI</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Track architect inspection checklists and scan supplier invoices into stock.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onNavigate('verticals')}
                      className="text-[11px] font-bold text-amber-700 hover:text-amber-900 bg-amber-50 px-2 py-1 rounded"
                    >
                      Drawings RFIs →
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-sky-100 text-sky-800 text-[11px] font-bold flex items-center justify-center">1</span>
                      <span className="text-xs font-bold text-slate-900">Sales &amp; Deals</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Track leads, proposals, and customer contract values.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onNavigate('crm')}
                      className="text-[11px] font-bold text-sky-700 hover:text-sky-900 bg-sky-50 px-2 py-1 rounded"
                    >
                      Go to CRM →
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-sky-100 text-sky-800 text-[11px] font-bold flex items-center justify-center">2</span>
                      <span className="text-xs font-bold text-slate-900">Finance &amp; Invoices</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Generate customer invoices and track revenue collections.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onNavigate('finance')}
                      className="text-[11px] font-bold text-sky-700 hover:text-sky-900 bg-sky-50 px-2 py-1 rounded"
                    >
                      Go to Finance →
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-sky-100 text-sky-800 text-[11px] font-bold flex items-center justify-center">3</span>
                      <span className="text-xs font-bold text-slate-900">Inventory &amp; Orders</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Monitor product quantities, reorder points, and purchase orders.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onNavigate('inventory')}
                      className="text-[11px] font-bold text-sky-700 hover:text-sky-900 bg-sky-50 px-2 py-1 rounded"
                    >
                      Go to Inventory →
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-800 text-[11px] font-bold flex items-center justify-center">4</span>
                      <span className="text-xs font-bold text-slate-900">Smart Document AI</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Scan vendor bills into tables and collaborate with AI assistants.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onNavigate('verticals')}
                      className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50 px-2 py-1 rounded"
                    >
                      Open Hub →
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </section>

      {/* Dynamic Permitted KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 lg:gap-6">
        {has('crm') && (
          <button
            type="button"
            onClick={() => onNavigate('crm')}
            className="ep-card-interactive p-5 text-left bg-white hover:border-[#0284C7] transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Pipeline Value
              </span>
              <span className="font-mono text-[11px] text-[#0369A1] bg-[#E0F2FE] px-2 py-0.5 rounded-full font-bold tabular-nums">
                {kpis.openDealsCount ?? 0} deals
              </span>
            </div>
            <p className="font-display text-[28px] font-bold text-slate-900 group-hover:text-[#0284C7] transition-colors tabular-nums mt-2">
              {formatCurrency(kpis.pipelineValue ?? 0, true)}
            </p>
            <div className="flex items-center justify-between text-xs text-slate-700 font-medium mt-2 font-mono tabular-nums border-t border-slate-200 pt-2">
              <span>Won: {formatCurrency(kpis.wonDealsValue ?? 0, true)}</span>
              <span className="text-emerald-700 font-bold">▲ Active</span>
            </div>
          </button>
        )}

        {has('finance') && (
          <button
            type="button"
            onClick={() => onNavigate('finance')}
            className="ep-card-interactive p-5 text-left bg-white hover:border-[#0284C7] transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Invoiced Ledger
              </span>
              <span className="font-mono text-[11px] text-[#C2410C] bg-[#FFEDD5] px-2 py-0.5 rounded-full font-bold tabular-nums">
                {kpis.overdueInvoicesCount ?? 0} overdue
              </span>
            </div>
            <p className="font-display text-[28px] font-bold text-slate-900 group-hover:text-[#0284C7] transition-colors tabular-nums mt-2">
              {formatCurrency(kpis.invoicedTotal ?? 0, true)}
            </p>
            <div className="flex items-center justify-between text-xs text-slate-700 font-medium mt-2 font-mono tabular-nums border-t border-slate-200 pt-2">
              <span>Expenses: {formatCurrency(kpis.totalExpenses ?? 0, true)}</span>
              <span className="text-[#0284C7] font-bold">● Net-30</span>
            </div>
          </button>
        )}

        {has('hr') && (
          <button
            type="button"
            onClick={() => onNavigate('hr')}
            className="ep-card-interactive p-5 text-left bg-white hover:border-[#0284C7] transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Active Headcount
              </span>
              <span className="font-mono text-[11px] text-slate-800 bg-slate-100 px-2 py-0.5 rounded-full font-bold tabular-nums">
                {kpis.pendingLeaveRequests ?? 0} on leave
              </span>
            </div>
            <p className="font-display text-[28px] font-bold text-slate-900 group-hover:text-[#0284C7] transition-colors tabular-nums mt-2">
              {kpis.activeEmployees ?? 0}
            </p>
            <div className="flex items-center justify-between text-xs text-slate-700 font-medium mt-2 font-mono tabular-nums border-t border-slate-200 pt-2 truncate">
              <span>
                {has('recruitment')
                  ? `${kpis.openPositionsCount ?? 0} roles · ${kpis.activeCandidatesCount ?? 0} candidates`
                  : 'Full Staff'}
              </span>
              <span className="text-emerald-700 font-bold">● Stable</span>
            </div>
          </button>
        )}

        {has('inventory') && (
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="ep-card-interactive p-5 text-left bg-white hover:border-[#0284C7] transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Tracked SKUs
              </span>
              <span className="font-mono text-[11px] text-[#C2410C] bg-[#FFEDD5] px-2 py-0.5 rounded-full font-bold tabular-nums">
                {kpis.lowStockCount ?? 0} low stock
              </span>
            </div>
            <p className="font-display text-[28px] font-bold text-slate-900 group-hover:text-[#0284C7] transition-colors tabular-nums mt-2">
              {kpis.productCount ?? 0}
            </p>
            <div className="flex items-center justify-between text-xs text-slate-700 font-medium mt-2 font-mono tabular-nums border-t border-slate-200 pt-2 truncate">
              <span>
                {has('support') ? `${kpis.openTicketsCount ?? 0} support tickets` : 'Active catalog'}
              </span>
              <span className="text-amber-700 font-bold">● Monitored</span>
            </div>
          </button>
        )}
      </div>

      {/* Deals by Stage Chart + Operational Attention Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {has('crm') && (
          <section className="lg:col-span-7 ep-card flex flex-col" aria-label="Deals by Stage">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Deals by stage
                </h2>
                <p className="text-xs text-slate-700 font-medium">
                  Open pipeline value by stage, with closed won highlighted
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('crm')}
                className="text-xs font-semibold text-sky-800 hover:text-sky-950"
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
                      <line x1="60" y1={y} x2="585" y2={y} stroke="#CBD5E1" strokeDasharray={idx === 0 ? undefined : '3 3'} />
                      <text x="50" y={y + 4} textAnchor="end" className="fill-[#334155] font-mono text-[11px] font-semibold">
                        {formatCurrency(Math.round(maxStageVal * t), true)}
                      </text>
                    </g>
                  );
                })}

                {stageSeries.map((item, idx) => {
                  const x = 80 + idx * 84;
                  const h = (item.value / maxStageVal) * 145;
                  // One accent: closed revenue. Open stages stay neutral.
                  const fill =
                    item.stage === 'Won'
                      ? '#0284C7'
                      : item.stage === 'Lost'
                      ? '#E2E8F0'
                      : '#38BDF8';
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
                        className="fill-slate-900 font-mono text-[11px] font-bold"
                      >
                        {item.count > 0 ? formatCurrency(item.value, true) : ''}
                      </text>
                      <text
                        x={x + 22}
                        y="202"
                        textAnchor="middle"
                        className="fill-[#334155] font-mono text-[11px] font-bold"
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
            <h2 className="font-display text-lg font-bold text-slate-900">
              Needs attention
            </h2>
            <p className="text-xs text-slate-700 font-medium">
              Low stock and invoice status
            </p>
          </div>

          <div className="p-5 space-y-5 flex-1">
            {has('inventory') && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-[11px] text-slate-700 font-bold uppercase tracking-wider">
                    Low stock ({summary.lowStockItems.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('inventory')}
                    className="text-xs font-semibold text-sky-800 hover:text-sky-950"
                  >
                    Manage stock
                  </button>
                </div>
                {summary.lowStockItems.length === 0 ? (
                  <p className="text-xs text-slate-700 font-medium">All inventory SKUs are above reorder levels.</p>
                ) : (
                  <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded">
                    {summary.lowStockItems.map((sku) => (
                      <div key={sku.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0 truncate">
                          <span className="font-mono font-bold text-slate-900">{sku.sku}</span>
                          <span className="text-slate-700 font-medium ml-2">{sku.name}</span>
                        </div>
                        <span className="font-mono font-bold text-orange-700 tabular-nums whitespace-nowrap shrink-0">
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
                  <span className="font-mono text-[11px] text-slate-700 font-bold uppercase tracking-wider">
                    Invoices by status
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('finance')}
                    className="text-xs font-semibold text-sky-800 hover:text-sky-950"
                  >
                    View invoices
                  </button>
                </div>
                <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded">
                  {summary.invoiceBreakdown.length === 0 ? (
                    <p className="p-3 text-xs text-slate-700 font-medium">No invoices recorded yet.</p>
                  ) : (
                    summary.invoiceBreakdown.map((row) => (
                      <div key={row.status} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold text-slate-900">
                          <span className="capitalize">{row.status}</span> ({row.count})
                        </span>
                        <span className="font-mono font-bold tabular-nums text-slate-900">
                          {formatCurrency(row.total)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {!has('inventory') && !has('finance') && (
              <div className="space-y-2 text-sm text-slate-700">
                <p className="font-bold text-slate-900">
                  Your departments
                </p>
                <p className="text-xs text-slate-700 font-medium leading-relaxed">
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
          <h2 className="font-display text-lg font-bold text-slate-900">
            Your floors
          </h2>
          <span className="font-mono text-xs font-bold text-slate-700">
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
                className="ep-card p-4 text-left hover:border-[#186777] transition-colors flex items-center gap-3.5 group cursor-pointer bg-white"
              >
                <div className="w-16 h-16 rounded-lg border border-slate-300 bg-slate-100 p-1 shrink-0">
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
                    <span className="font-mono text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                      Floor {spec.floorNumber}
                    </span>
                  </div>
                  <div className="font-display text-sm font-bold text-slate-900 group-hover:text-sky-800 truncate mt-0.5">
                    {spec.name}
                  </div>
                  <p className="text-xs text-slate-700 font-medium truncate mt-0.5">{spec.tagline}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
