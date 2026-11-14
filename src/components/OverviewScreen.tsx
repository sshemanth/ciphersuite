import { ArrowRight, Check, Eye } from 'lucide-react';
import {
  ApprovalRequest,
  CapitalSeriesPoint,
  CostCenterAllocation,
  ExecutiveKpiSummary,
  NavScreen,
  QuarterPeriod,
} from '../types/operations';
import {
  evaluateResourceHealth,
  formatCurrency,
  formatPercent,
} from '../utils/financeLogic';
import { CapitalChart } from './CapitalChart';
import { ApprovalStatusTag, ResourceHealthTag } from './StatusTag';

interface OverviewScreenProps {
  quarter: QuarterPeriod;
  kpi: ExecutiveKpiSummary;
  chartData: CapitalSeriesPoint[];
  requests: ApprovalRequest[];
  costCenters: CostCenterAllocation[];
  isRefreshing: boolean;
  onQuickApprove: (requestId: string) => void;
  onInspectRequest: (request: ApprovalRequest) => void;
  onNavigate: (screen: NavScreen) => void;
}

export function OverviewScreen({
  quarter,
  kpi,
  chartData,
  requests,
  costCenters,
  isRefreshing,
  onQuickApprove,
  onInspectRequest,
  onNavigate,
}: OverviewScreenProps) {
  const interventionQueue = requests
    .filter((r) => r.status === 'pending' || r.status === 'escalated')
    .sort((a, b) => {
      const rank = { escalated: 0, pending: 1, approved: 2, rejected: 3 };
      return rank[a.status] - rank[b.status] || b.amount - a.amount;
    })
    .slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Page Title & Context */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-[32px] font-semibold leading-tight tracking-[-0.015em] text-[#111C2C]">
            Enterprise Capital &amp; Operations
          </h1>
          <p className="text-sm text-[#5A6578] mt-1">
            Consolidated governance telemetry across 6 global cost centers · {quarter}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('approvals')}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-sm font-medium text-[#0F2A4A] transition-colors whitespace-nowrap shrink-0"
        >
          <span>Open Approval Queue</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* 4-Column Executive KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 lg:gap-6">
        <div className="ep-card p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
              Allocated Capital
            </span>
            <span className="font-mono text-[11px] text-[#186777] font-medium tabular-nums">
              {quarter}
            </span>
          </div>
          {isRefreshing ? (
            <div className="h-9 mt-2 bg-[#F1F5F9] rounded animate-pulse" />
          ) : (
            <p className="font-display text-[28px] sm:text-[32px] font-semibold tracking-[-0.015em] text-[#0F2A4A] tabular-nums mt-2">
              {formatCurrency(kpi.totalAllocatedCapital, true)}
            </p>
          )}
          <p className="text-xs text-[#5A6578] mt-2 font-mono tabular-nums">
            Committed: {formatCurrency(kpi.totalCommittedSpend, true)}
          </p>
        </div>

        <div className="ep-card p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] whitespace-nowrap">
              Capital Utilization
            </span>
            <span className="font-mono text-[11px] text-[#5A6578] tabular-nums whitespace-nowrap">
              {kpi.headcountTotal}/{kpi.headcountCap} FTE
            </span>
          </div>
          {isRefreshing ? (
            <div className="h-9 mt-2 bg-[#F1F5F9] rounded animate-pulse" />
          ) : (
            <p className="font-display text-[28px] sm:text-[32px] font-semibold tracking-[-0.015em] text-[#186777] tabular-nums mt-2">
              {formatPercent(kpi.utilizationPct)}
            </p>
          )}
          <div className="mt-2.5 h-1.5 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#186777] transition-all duration-300"
              style={{ width: `${Math.min(100, kpi.utilizationPct)}%` }}
            />
          </div>
        </div>

        <div className="ep-card p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
              Pending Sign-Off
            </span>
            <span className="font-mono text-[11px] text-[#D97736] font-medium tabular-nums">
              {kpi.escalatedCount} Escalated
            </span>
          </div>
          {isRefreshing ? (
            <div className="h-9 mt-2 bg-[#F1F5F9] rounded animate-pulse" />
          ) : (
            <p className="font-display text-[28px] sm:text-[32px] font-semibold tracking-[-0.015em] text-[#111C2C] tabular-nums mt-2">
              {kpi.pendingApprovalCount} Items
            </p>
          )}
          <p className="text-xs text-[#5A6578] mt-2 font-mono tabular-nums">
            Volume: {formatCurrency(kpi.pendingApprovalVolume)}
          </p>
        </div>

        <div className="ep-card p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
              Net Plan Variance
            </span>
            <span className="font-mono text-[11px] text-[#5A6578] tabular-nums">
              Target ±2.5%
            </span>
          </div>
          {isRefreshing ? (
            <div className="h-9 mt-2 bg-[#F1F5F9] rounded animate-pulse" />
          ) : (
            <p
              className={`font-display text-[28px] sm:text-[32px] font-semibold tracking-[-0.015em] tabular-nums mt-2 ${
                kpi.averageVariancePct > 2.5 ? 'text-[#D97736]' : 'text-emerald-700'
              }`}
            >
              {formatPercent(kpi.averageVariancePct, true)}
            </p>
          )}
          <p className="text-xs text-[#5A6578] mt-2">
            {kpi.averageVariancePct <= 0 ? 'Operating under quarterly plan' : 'Above baseline allocation'}
          </p>
        </div>
      </div>

      {/* Main Analytical Split: 7-col Capital Chart + 5-col Executive Intervention Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 flex flex-col">
          <CapitalChart quarter={quarter} data={chartData} />
        </div>

        <section
          className="lg:col-span-5 ep-card flex flex-col"
          aria-label="Executive Intervention Queue"
        >
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#111C2C] tracking-[-0.005em]">
                Executive Intervention Queue
              </h2>
              <p className="text-xs text-[#5A6578] mt-0.5">
                Priority approvals and escalated threshold reviews
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('approvals')}
              className="text-xs font-medium text-[#186777] hover:text-[#0F2A4A] whitespace-nowrap shrink-0"
            >
              View All
            </button>
          </div>

          <div className="flex-1 divide-y divide-[#E2E8F0]">
            {interventionQueue.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-[#111C2C]">
                  All executive requisitions cleared
                </p>
                <p className="text-xs text-[#5A6578] mt-1">
                  Zero pending or escalated items require sign-off right now.
                </p>
              </div>
            ) : (
              interventionQueue.map((item) => (
                <div
                  key={item.id}
                  className="px-5 py-4 hover:bg-[#F8FAFC] transition-colors flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-[#5A6578] font-mono">
                        <span>{item.referenceCode}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate font-sans">{item.department}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-[#111C2C] mt-1 leading-snug">
                        {item.title}
                      </h3>
                    </div>
                    <ApprovalStatusTag status={item.status} />
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                      <span className="font-semibold text-[#0F2A4A]">
                        {formatCurrency(item.amount)}
                      </span>
                      <span className="text-[#5A6578]">Due {item.dueDate}</span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onInspectRequest(item)}
                        aria-label={`Inspect ${item.referenceCode}`}
                        className="inline-flex items-center gap-1 h-8 px-2.5 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-medium text-[#0F2A4A] transition-colors whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Inspect</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onQuickApprove(item.id)}
                        aria-label={`Approve ${item.referenceCode}`}
                        className="inline-flex items-center gap-1 h-8 px-2.5 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-xs font-medium transition-colors whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Approve</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Cost-Center Governance Ledger */}
      <section className="ep-card overflow-hidden" aria-label="Cost-Center Governance Ledger">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#111C2C]">
              Cost-Center Governance Ledger
            </h2>
            <p className="text-xs text-[#5A6578] mt-0.5">
              Real-time budget utilization, reserve buffers, and regional variance
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('resources')}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-medium text-[#0F2A4A] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Rebalance Capital</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1]">
                <th className="py-2.5 px-5 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                  Code
                </th>
                <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                  Cost Center &amp; Lead
                </th>
                <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                  Region
                </th>
                <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] text-right">
                  Allocated
                </th>
                <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] text-right">
                  Committed
                </th>
                <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] text-right">
                  Utilization
                </th>
                <th className="py-2.5 px-5 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                  Threshold
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {costCenters.map((cc) => {
                const { utilizationPct, health } = evaluateResourceHealth(cc);
                return (
                  <tr key={cc.id} className="h-11 hover:bg-[#F8FAFC] transition-colors">
                    <td className="px-5 py-2.5 font-mono text-xs font-medium text-[#0F2A4A] whitespace-nowrap">
                      {cc.code}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="text-sm font-medium text-[#111C2C]">{cc.name}</div>
                      <div className="text-xs text-[#5A6578]">{cc.divisionLead}</div>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#43474E] whitespace-nowrap">
                      {cc.region}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-[#111C2C] text-right whitespace-nowrap">
                      {formatCurrency(cc.allocatedBudget)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-[#43474E] text-right whitespace-nowrap">
                      {formatCurrency(cc.committedSpend)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs font-medium tabular-nums text-[#0F2A4A] text-right whitespace-nowrap">
                      {formatPercent(utilizationPct)}
                    </td>
                    <td className="px-5 py-2.5 whitespace-nowrap">
                      <ResourceHealthTag health={health} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Reflow Cards */}
        <div className="md:hidden divide-y divide-[#E2E8F0]">
          {costCenters.map((cc) => {
            const { utilizationPct, health } = evaluateResourceHealth(cc);
            return (
              <div key={cc.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[11px] text-[#5A6578]">
                      {cc.code} · {cc.region}
                    </span>
                    <h3 className="text-sm font-semibold text-[#111C2C]">{cc.name}</h3>
                  </div>
                  <ResourceHealthTag health={health} />
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                  <div>
                    <span className="block text-[#5A6578]">Allocated</span>
                    <span className="font-mono font-medium tabular-nums text-[#111C2C]">
                      {formatCurrency(cc.allocatedBudget, true)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#5A6578]">Committed</span>
                    <span className="font-mono font-medium tabular-nums text-[#43474E]">
                      {formatCurrency(cc.committedSpend, true)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#5A6578]">Utilization</span>
                    <span className="font-mono font-semibold tabular-nums text-[#0F2A4A]">
                      {formatPercent(utilizationPct)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
