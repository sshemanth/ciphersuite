import { Check, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CostCenterAllocation, VendorContract } from '../types/operations';
import {
  evaluateResourceHealth,
  formatCurrency,
  formatPercent,
} from '../utils/financeLogic';
import { ContractStatusTag, ResourceHealthTag } from './StatusTag';

interface ResourcesScreenProps {
  costCenters: CostCenterAllocation[];
  contracts: VendorContract[];
  onCommitRebalance: (
    costCenterId: string,
    newBudget: number,
    newReserveRatioPct: number
  ) => void;
  onMarkContractReviewed: (contractId: string) => void;
}

export function ResourcesScreen({
  costCenters,
  contracts,
  onCommitRebalance,
  onMarkContractReviewed,
}: ResourcesScreenProps) {
  const [selectedCcId, setSelectedCcId] = useState<string>(costCenters[0]?.id ?? '');
  const selectedCc = costCenters.find((c) => c.id === selectedCcId) ?? costCenters[0];

  const [draftBudget, setDraftBudget] = useState<number>(selectedCc?.allocatedBudget ?? 0);
  const [draftReserve, setDraftReserve] = useState<number>(selectedCc?.reserveRatioPct ?? 10);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (selectedCc) {
      setDraftBudget(selectedCc.allocatedBudget);
      setDraftReserve(selectedCc.reserveRatioPct);
    }
  }, [selectedCc?.id, selectedCc?.allocatedBudget, selectedCc?.reserveRatioPct]);

  const previewCc: CostCenterAllocation | undefined = selectedCc
    ? {
        ...selectedCc,
        allocatedBudget: draftBudget,
        reserveRatioPct: draftReserve,
      }
    : undefined;

  const previewHealth = previewCc ? evaluateResourceHealth(previewCc) : null;

  const handleCommit = () => {
    if (!selectedCc) return;
    onCommitRebalance(selectedCc.id, draftBudget, draftReserve);
    setSavedFeedback(`Committed ${selectedCc.code} capital envelope.`);
    setTimeout(() => setSavedFeedback(null), 3500);
  };

  const regions: Array<'North America' | 'EMEA' | 'APAC'> = ['North America', 'EMEA', 'APAC'];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-[32px] font-semibold leading-tight tracking-[-0.015em] text-[#111C2C]">
          Resource Allocation &amp; Capacity
        </h1>
        <p className="text-sm text-[#5A6578] mt-1">
          Rebalance departmental capital envelopes, reserve buffers, and institutional vendor MSAs
        </p>
      </div>

      {/* Regional Capital Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-6">
        {regions.map((region) => {
          const regionCenters = costCenters.filter((c) => c.region === region);
          const allocated = regionCenters.reduce((s, c) => s + c.allocatedBudget, 0);
          const committed = regionCenters.reduce((s, c) => s + c.committedSpend, 0);
          const pct = allocated > 0 ? (committed / allocated) * 100 : 0;
          const headcount = regionCenters.reduce((s, c) => s + c.headcount, 0);
          const cap = regionCenters.reduce((s, c) => s + c.headcountCap, 0);

          return (
            <div key={region} className="ep-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                  {region}
                </span>
                <span className="font-mono text-xs text-[#43474E] tabular-nums">
                  {headcount}/{cap} FTE
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-2xl font-semibold text-[#0F2A4A] tabular-nums">
                  {formatCurrency(allocated, true)}
                </span>
                <span className="font-mono text-xs font-medium text-[#186777] tabular-nums">
                  {formatPercent(pct)} utilized
                </span>
              </div>
              <div className="h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    pct > 90 ? 'bg-[#D97736]' : 'bg-[#186777]'
                  }`}
                  style={{ width: `${Math.min(100, pct)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive Capital Rebalance Workspace */}
      {selectedCc && previewHealth && (
        <section className="ep-card overflow-hidden" aria-label="Capital Rebalance Matrix">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal className="w-4 h-4 text-[#186777]" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-semibold text-[#111C2C]">
                  Departmental Envelope Rebalancer
                </h2>
                <p className="text-xs text-[#5A6578]">
                  Adjust capital ceiling and mandatory reserve buffer before committing to ledger
                </p>
              </div>
            </div>
            {savedFeedback && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded">
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                {savedFeedback}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0]">
            {/* Cost center selector list */}
            <div className="lg:col-span-5 divide-y divide-[#E2E8F0]">
              {costCenters.map((cc) => {
                const { utilizationPct, health } = evaluateResourceHealth(cc);
                const isSelected = cc.id === selectedCc.id;
                return (
                  <button
                    key={cc.id}
                    type="button"
                    onClick={() => setSelectedCcId(cc.id)}
                    aria-pressed={isSelected}
                    className={`w-full text-left px-5 py-3.5 transition-colors flex items-center justify-between gap-3 ${
                      isSelected ? 'bg-[#F0F3FF]' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] text-[#5A6578]">
                        {cc.code} · {cc.region}
                      </div>
                      <div className="text-sm font-semibold text-[#111C2C] truncate">
                        {cc.name}
                      </div>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <div className="font-mono text-xs font-semibold tabular-nums text-[#0F2A4A]">
                        {formatPercent(utilizationPct)}
                      </div>
                      <ResourceHealthTag health={health} />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Adjustment Controls */}
            <div className="lg:col-span-7 p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
                <div>
                  <span className="font-mono text-xs text-[#5A6578]">
                    {selectedCc.code} · Lead: {selectedCc.divisionLead}
                  </span>
                  <h3 className="font-display text-xl font-semibold text-[#111C2C] mt-0.5">
                    {selectedCc.name}
                  </h3>
                </div>
                <ResourceHealthTag health={previewHealth.health} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <span className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[#5A6578]">
                    Committed Spend
                  </span>
                  <span className="font-mono text-lg font-semibold tabular-nums text-[#111C2C]">
                    {formatCurrency(selectedCc.committedSpend)}
                  </span>
                </div>
                <div>
                  <span className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[#5A6578]">
                    Projected Utilization
                  </span>
                  <span className="font-mono text-lg font-semibold tabular-nums text-[#186777]">
                    {formatPercent(previewHealth.utilizationPct)}
                  </span>
                </div>
                <div>
                  <span className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[#5A6578]">
                    Remaining Headroom
                  </span>
                  <span
                    className={`font-mono text-lg font-semibold tabular-nums ${
                      previewHealth.remainingCapital < 0 ? 'text-[#BA1A1A]' : 'text-[#0F2A4A]'
                    }`}
                  >
                    {formatCurrency(previewHealth.remainingCapital)}
                  </span>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <label htmlFor="budget-slider" className="font-medium text-[#111C2C]">
                      Allocated Capital Envelope
                    </label>
                    <span className="font-mono font-semibold tabular-nums text-[#0F2A4A]">
                      {formatCurrency(draftBudget)}
                    </span>
                  </div>
                  <input
                    id="budget-slider"
                    type="range"
                    min={1_000_000}
                    max={7_500_000}
                    step={50_000}
                    value={draftBudget}
                    onChange={(e) => setDraftBudget(Number(e.target.value))}
                    className="w-full accent-[#0F2A4A] cursor-pointer"
                  />
                  <div className="flex justify-between font-mono text-[11px] text-[#5A6578] mt-1">
                    <span>$1.0M</span>
                    <span>$7.5M</span>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <label htmlFor="reserve-slider" className="font-medium text-[#111C2C]">
                      Mandatory Treasury Reserve Ratio
                    </label>
                    <span className="font-mono font-semibold tabular-nums text-[#186777]">
                      {draftReserve}%
                    </span>
                  </div>
                  <input
                    id="reserve-slider"
                    type="range"
                    min={2}
                    max={30}
                    step={1}
                    value={draftReserve}
                    onChange={(e) => setDraftReserve(Number(e.target.value))}
                    className="w-full accent-[#186777] cursor-pointer"
                  />
                  <div className="flex justify-between font-mono text-[11px] text-[#5A6578] mt-1">
                    <span>2% (Aggressive)</span>
                    <span>30% (Conservative)</span>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setDraftBudget(selectedCc.allocatedBudget);
                    setDraftReserve(selectedCc.reserveRatioPct);
                  }}
                  className="h-9 px-4 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-sm font-medium text-[#0F2A4A]"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={handleCommit}
                  className="h-9 px-4 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-sm font-semibold transition-colors"
                >
                  Commit Rebalance
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Institutional Vendor Contracts Table */}
      <section className="ep-card overflow-hidden" aria-label="Institutional Vendor Contracts">
        <div className="px-5 py-4 border-b border-[#E2E8F0]">
          <h2 className="font-display text-lg font-semibold text-[#111C2C]">
            Institutional Vendor MSAs &amp; SLA Compliance
          </h2>
          <p className="text-xs text-[#5A6578] mt-0.5">
            Active multi-year master service agreements and annual drawdowns
          </p>
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1]">
                <th className="py-2.5 px-5 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                  MSA Code
                </th>
                <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                  Vendor &amp; Domain
                </th>
                <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] text-right">
                  Consumed / Annual
                </th>
                <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] text-right">
                  SLA
                </th>
                <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                  Renewal
                </th>
                <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                  Status
                </th>
                <th className="py-2.5 px-5 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] text-right">
                  Governance
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {contracts.map((vc) => {
                const ratio = vc.annualValue > 0 ? (vc.consumedValue / vc.annualValue) * 100 : 0;
                return (
                  <tr key={vc.id} className="h-12 hover:bg-[#F8FAFC] transition-colors">
                    <td className="px-5 py-2.5 font-mono text-xs font-medium text-[#0F2A4A] whitespace-nowrap">
                      {vc.contractCode}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="text-sm font-medium text-[#111C2C]">{vc.vendorName}</div>
                      <div className="text-xs text-[#5A6578]">{vc.serviceDomain}</div>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="font-mono text-xs tabular-nums text-[#111C2C]">
                        {formatCurrency(vc.consumedValue, true)} / {formatCurrency(vc.annualValue, true)}
                      </div>
                      <div className="mt-1 h-1 w-28 ml-auto bg-[#F1F5F9] rounded-full overflow-hidden">
                        <div
                          className={`h-full ${ratio > 90 ? 'bg-[#D97736]' : 'bg-[#186777]'}`}
                          style={{ width: `${Math.min(100, ratio)}%` }}
                        />
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-[#111C2C] text-right whitespace-nowrap">
                      {vc.slaCompliancePct.toFixed(2)}%
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-[#43474E] whitespace-nowrap">
                      {vc.renewalDate}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <ContractStatusTag status={vc.status} />
                    </td>
                    <td className="px-5 py-2.5 text-right whitespace-nowrap">
                      {vc.status !== 'active' ? (
                        <button
                          type="button"
                          onClick={() => onMarkContractReviewed(vc.id)}
                          aria-label={`Clear renewal review for ${vc.contractCode}`}
                          className="h-8 px-3 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-medium text-[#0F2A4A]"
                        >
                          Verify Renewal
                        </button>
                      ) : (
                        <span className="font-mono text-[11px] text-[#5A6578]">Cleared</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Contract Cards */}
        <div className="md:hidden divide-y divide-[#E2E8F0]">
          {contracts.map((vc) => (
            <div key={vc.id} className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] text-[#5A6578]">
                    {vc.contractCode} · Renews {vc.renewalDate}
                  </span>
                  <h3 className="text-sm font-semibold text-[#111C2C]">{vc.vendorName}</h3>
                </div>
                <ContractStatusTag status={vc.status} />
              </div>
              <div className="flex items-center justify-between text-xs pt-1">
                <span className="font-mono tabular-nums text-[#0F2A4A]">
                  {formatCurrency(vc.consumedValue, true)} / {formatCurrency(vc.annualValue, true)}
                </span>
                {vc.status !== 'active' && (
                  <button
                    type="button"
                    onClick={() => onMarkContractReviewed(vc.id)}
                    aria-label={`Clear renewal review for ${vc.contractCode}`}
                    className="h-8 px-3 rounded border border-[#CBD5E1] bg-white text-xs font-medium text-[#0F2A4A]"
                  >
                    Verify Renewal
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
