import { AlertTriangle, Check, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ApprovalRequest, CostCenterAllocation } from '../types/operations';
import { formatCurrency, formatPercent } from '../utils/financeLogic';
import { ApprovalStatusTag } from './StatusTag';

interface RequestDetailSheetProps {
  request: ApprovalRequest | null;
  costCenter?: CostCenterAllocation;
  onClose: () => void;
  onDecision: (
    requestId: string,
    decision: 'approved' | 'escalated' | 'rejected',
    executiveNote: string
  ) => void;
}

export function RequestDetailSheet({
  request,
  costCenter,
  onClose,
  onDecision,
}: RequestDetailSheetProps) {
  const [note, setNote] = useState('');

  useEffect(() => {
    setNote(request?.executiveNote ?? '');
  }, [request?.id, request?.executiveNote]);

  useEffect(() => {
    if (!request) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [request, onClose]);

  if (!request) return null;

  const projectedCommitted = costCenter
    ? costCenter.committedSpend + (request.status === 'approved' ? 0 : request.amount)
    : 0;
  const projectedUtilPct =
    costCenter && costCenter.allocatedBudget > 0
      ? (projectedCommitted / costCenter.allocatedBudget) * 100
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-request-title"
    >
      <div
        className="fixed inset-0 bg-[#0F2A4A]/40 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-xl bg-white h-full ep-modal flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E2E8F0] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-xs font-semibold text-[#186777]">
                {request.referenceCode}
              </span>
              <ApprovalStatusTag status={request.status} />
            </div>
            <h2
              id="sheet-request-title"
              className="font-display text-xl font-semibold text-[#111C2C] mt-1.5 leading-snug"
            >
              {request.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close requisition details"
            className="p-2 rounded text-[#5A6578] hover:text-[#111C2C] hover:bg-[#F1F5F9] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pb-5 border-b border-[#E2E8F0]">
            <div>
              <span className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[#5A6578]">
                Capital Request
              </span>
              <span className="font-display text-xl font-bold text-[#0F2A4A] tabular-nums">
                {formatCurrency(request.amount)}
              </span>
            </div>
            <div>
              <span className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[#5A6578]">
                Department
              </span>
              <span className="text-sm font-medium text-[#111C2C] block mt-0.5">
                {request.department}
              </span>
            </div>
            <div>
              <span className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[#5A6578]">
                Submitted By
              </span>
              <span className="text-sm font-medium text-[#111C2C] block mt-0.5">
                {request.ownerName}
              </span>
              <span className="text-xs text-[#5A6578]">{request.ownerRole}</span>
            </div>
            <div>
              <span className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[#5A6578]">
                Category
              </span>
              <span className="text-xs font-medium text-[#111C2C] block mt-0.5">
                {request.category}
              </span>
            </div>
            <div>
              <span className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[#5A6578]">
                Target Sign-Off
              </span>
              <span className="font-mono text-xs text-[#111C2C] block mt-0.5">
                {request.dueDate}
              </span>
            </div>
            <div>
              <span className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[#5A6578]">
                Post-Approval Util
              </span>
              <span
                className={`font-mono text-xs font-semibold tabular-nums block mt-0.5 ${
                  projectedUtilPct > 90 ? 'text-[#D97736]' : 'text-[#186777]'
                }`}
              >
                {formatPercent(projectedUtilPct)}
              </span>
            </div>
          </div>

          {/* Operational Justification */}
          <div>
            <h3 className="font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] mb-2">
              Operational Justification
            </h3>
            <p className="text-sm text-[#111C2C] leading-relaxed bg-[#F8FAFC] border border-[#E2E8F0] rounded p-3.5">
              {request.justification}
            </p>
          </div>

          {/* Line Items Breakdown */}
          <div>
            <h3 className="font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] mb-2">
              Itemized Capital Schedule
            </h3>
            <div className="border border-[#E2E8F0] rounded overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1]">
                    <th className="py-2 px-3 font-mono text-[10px] uppercase tracking-[0.04em] text-[#5A6578]">
                      Description / SKU
                    </th>
                    <th className="py-2 px-3 font-mono text-[10px] uppercase tracking-[0.04em] text-[#5A6578] text-right">
                      Qty
                    </th>
                    <th className="py-2 px-3 font-mono text-[10px] uppercase tracking-[0.04em] text-[#5A6578] text-right">
                      Subtotal
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {request.lineItems.map((li) => (
                    <tr key={li.id}>
                      <td className="py-2.5 px-3">
                        <div className="text-xs font-medium text-[#111C2C]">{li.description}</div>
                        <div className="font-mono text-[11px] text-[#5A6578]">{li.sku}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs tabular-nums text-[#43474E] text-right">
                        {li.quantity}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs font-medium tabular-nums text-[#111C2C] text-right">
                        {formatCurrency(li.quantity * li.unitCost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Executive Governance Note */}
          <div>
            <label
              htmlFor="executive-decision-note"
              className="block font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] mb-2"
            >
              Executive Audit Note
            </label>
            <textarea
              id="executive-decision-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Record conditions, covenant remarks, or escalation guidance..."
              className="w-full rounded border border-[#CBD5E1] bg-white p-3 text-sm text-[#111C2C] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B]"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onDecision(request.id, 'rejected', note);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded bg-[#FEE2E2] hover:bg-[#FECACA] text-[#B91C1C] text-xs font-semibold transition-colors"
          >
            <XCircle className="w-4 h-4" aria-hidden="true" />
            <span>Reject</span>
          </button>

          <div className="flex items-center gap-2.5">
            {request.status !== 'escalated' && (
              <button
                type="button"
                onClick={() => {
                  onDecision(request.id, 'escalated', note);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#92400E] text-xs font-semibold transition-colors"
              >
                <AlertTriangle className="w-4 h-4 text-[#D97736]" aria-hidden="true" />
                <span>Escalate</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onDecision(request.id, 'approved', note);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-sm font-semibold transition-colors"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>Approve Request</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
