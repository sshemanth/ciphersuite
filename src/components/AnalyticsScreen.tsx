import { Download, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AuditLogEntry, CostCenterAllocation } from '../types/operations';
import {
  evaluateResourceHealth,
  formatCurrency,
  formatPercent,
  generateAuditCsv,
} from '../utils/financeLogic';

interface AnalyticsScreenProps {
  costCenters: CostCenterAllocation[];
  auditLog: AuditLogEntry[];
  onResetDemoData: () => void;
}

const ACTION_LABELS: Record<AuditLogEntry['actionType'], string> = {
  APPROVAL_GRANTED: 'Approved',
  REQUEST_ESCALATED: 'Escalated',
  REQUEST_REJECTED: 'Rejected',
  REQUEST_SUBMITTED: 'Submitted',
  ALLOCATION_REBALANCED: 'Rebalanced',
  CONTRACT_REVIEWED: 'Contract Verified',
};

export function AnalyticsScreen({
  costCenters,
  auditLog,
  onResetDemoData,
}: AnalyticsScreenProps) {
  const [actionFilter, setActionFilter] = useState<'all' | AuditLogEntry['actionType']>('all');
  const [query, setQuery] = useState('');

  const filteredLog = useMemo(() => {
    const q = query.trim().toLowerCase();
    return auditLog.filter((entry) => {
      if (actionFilter !== 'all' && entry.actionType !== actionFilter) {
        return false;
      }
      if (q) {
        const hit =
          entry.actor.toLowerCase().includes(q) ||
          entry.targetCode.toLowerCase().includes(q) ||
          entry.summary.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [auditLog, actionFilter, query]);

  const handleExportCsv = () => {
    const csvContent = generateAuditCsv(filteredLog);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'meridian-audit-log.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-[32px] font-semibold leading-tight tracking-[-0.015em] text-[#111C2C]">
            Operational Analytics &amp; Audit Ledger
          </h1>
          <p className="text-sm text-[#5A6578] mt-1">
            Division efficiency ratios, quarterly variance benchmarks, and immutable executive audit trail
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onResetDemoData}
            className="h-9 px-3.5 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-medium text-[#5A6578] hover:text-[#0F2A4A] transition-colors whitespace-nowrap"
          >
            Restore Baseline
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Division Capital Efficiency Breakdown */}
      <section className="ep-card overflow-hidden" aria-label="Division Capital Efficiency Breakdown">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#111C2C]">
              Division Capital Efficiency &amp; Variance
            </h2>
            <p className="text-xs text-[#5A6578] mt-0.5">
              Committed ratio against allocated ceiling and reserve threshold
            </p>
          </div>
          <div className="flex items-center gap-5 text-xs text-[#43474E]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#0F2A4A] inline-block" aria-hidden="true" />
              Committed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#186777] inline-block" aria-hidden="true" />
              Reserve Target
            </span>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {costCenters.map((cc) => {
            const { utilizationPct, health } = evaluateResourceHealth(cc);
            const variancePositive = cc.quarterlyVariancePct > 0;
            return (
              <div key={cc.id} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-xs font-medium text-[#5A6578]">
                      {cc.code}
                    </span>
                    <span className="font-medium text-[#111C2C] truncate">{cc.name}</span>
                  </div>
                  <div className="flex items-center gap-4 font-mono text-xs tabular-nums shrink-0">
                    <span className="text-[#43474E]">
                      {formatCurrency(cc.committedSpend, true)} / {formatCurrency(cc.allocatedBudget, true)}
                    </span>
                    <span
                      className={`font-semibold ${
                        variancePositive ? 'text-[#D97736]' : 'text-emerald-700'
                      }`}
                    >
                      {formatPercent(cc.quarterlyVariancePct, true)} var
                    </span>
                    <span className="font-semibold text-[#0F2A4A] w-12 text-right">
                      {formatPercent(utilizationPct)}
                    </span>
                  </div>
                </div>

                <div className="relative h-2.5 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      health === 'over_threshold' ? 'bg-[#D97736]' : 'bg-[#0F2A4A]'
                    }`}
                    style={{ width: `${Math.min(100, utilizationPct)}%` }}
                  />
                  {/* Reserve threshold marker */}
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[#186777]"
                    style={{ left: `${Math.max(0, Math.min(100, 100 - cc.reserveRatioPct))}%` }}
                    title={`Reserve threshold: ${100 - cc.reserveRatioPct}%`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Immutable Governance Audit Log */}
      <section className="ep-card overflow-hidden" aria-label="Executive Governance Audit Log">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#111C2C]">
              Governance Audit Trail
            </h2>
            <p className="text-xs text-[#5A6578] mt-0.5">
              Chronological ledger of approvals, escalations, and capital rebalances
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-60">
              <Search
                className="w-4 h-4 text-[#5A6578] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="audit-search" className="sr-only">
                Filter audit log
              </label>
              <input
                id="audit-search"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search actor, code, summary..."
                className="w-full h-9 pl-8 pr-3 rounded border border-[#CBD5E1] bg-white text-sm text-[#111C2C] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B]"
              />
            </div>

            <label htmlFor="audit-action-filter" className="sr-only">
              Filter by event type
            </label>
            <select
              id="audit-action-filter"
              value={actionFilter}
              onChange={(e) =>
                setActionFilter(e.target.value as 'all' | AuditLogEntry['actionType'])
              }
              className="h-9 px-3 rounded border border-[#CBD5E1] bg-white text-xs font-medium text-[#0F2A4A] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B]"
            >
              <option value="all">All Events</option>
              <option value="APPROVAL_GRANTED">Approved</option>
              <option value="REQUEST_ESCALATED">Escalated</option>
              <option value="REQUEST_REJECTED">Rejected</option>
              <option value="REQUEST_SUBMITTED">Submitted</option>
              <option value="ALLOCATION_REBALANCED">Rebalanced</option>
              <option value="CONTRACT_REVIEWED">Contract Verified</option>
            </select>
          </div>
        </div>

        {filteredLog.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5A6578]">
            No audit entries match the current filter criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1]">
                  <th className="py-2.5 px-5 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                    Timestamp
                  </th>
                  <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                    Event
                  </th>
                  <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                    Target
                  </th>
                  <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                    Executive Actor
                  </th>
                  <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                    Summary
                  </th>
                  <th className="py-2.5 px-5 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] text-right">
                    Delta
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredLog.map((entry) => (
                  <tr key={entry.id} className="min-h-[44px] hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3 px-5 font-mono text-xs text-[#5A6578] whitespace-nowrap">
                      {entry.timestamp}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] font-medium text-[#0F2A4A] whitespace-nowrap">
                      {ACTION_LABELS[entry.actionType]}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#186777] whitespace-nowrap">
                      {entry.targetCode}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="text-xs font-medium text-[#111C2C]">{entry.actor}</div>
                      <div className="text-[11px] text-[#5A6578]">{entry.actorRole}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#43474E] max-w-md">
                      {entry.summary}
                    </td>
                    <td className="py-3 px-5 font-mono text-xs tabular-nums text-right whitespace-nowrap">
                      {entry.deltaAmount !== undefined ? (
                        <span
                          className={
                            entry.deltaAmount < 0 ? 'text-[#BA1A1A]' : 'text-[#0F2A4A] font-medium'
                          }
                        >
                          {formatCurrency(entry.deltaAmount)}
                        </span>
                      ) : (
                        <span className="text-[#94A3B8]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
