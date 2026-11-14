import { X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import {
  CostCenterAllocation,
  NewRequestInput,
  WorkflowCategory,
} from '../types/operations';
import { validateNewRequest } from '../utils/financeLogic';

interface NewRequestModalProps {
  open: boolean;
  costCenters: CostCenterAllocation[];
  onClose: () => void;
  onSubmit: (input: NewRequestInput) => void;
}

const CATEGORIES: WorkflowCategory[] = [
  'Capital Expenditure',
  'Cloud & Compute',
  'Vendor Contract',
  'Headcount Requisition',
  'Facility Expansion',
];

export function NewRequestModal({
  open,
  costCenters,
  onClose,
  onSubmit,
}: NewRequestModalProps) {
  const [title, setTitle] = useState('');
  const [costCenterId, setCostCenterId] = useState(costCenters[0]?.id ?? '');
  const [category, setCategory] = useState<WorkflowCategory>('Capital Expenditure');
  const [amount, setAmount] = useState('');
  const [priority, setPriority] = useState<'standard' | 'high' | 'critical'>('high');
  const [justification, setJustification] = useState('');
  const [errors, setErrors] = useState<Partial<Record<keyof NewRequestInput, string>>>({});

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const payload: NewRequestInput = {
      title,
      costCenterId,
      category,
      amount,
      priority,
      justification,
    };
    const result = validateNewRequest(payload);
    if (!result.valid) {
      setErrors(result.errors);
      return;
    }

    onSubmit(payload);
    setTitle('');
    setAmount('');
    setJustification('');
    setErrors({});
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-req-modal-title"
    >
      <div
        className="fixed inset-0 bg-[#0F2A4A]/40"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-lg rounded-lg ep-modal overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
          <div>
            <h2
              id="new-req-modal-title"
              className="font-display text-xl font-semibold text-[#111C2C]"
            >
              Submit Capital Requisition
            </h2>
            <p className="text-xs text-[#5A6578] mt-0.5">
              Route new expenditure or headcount allocation for executive sign-off
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded text-[#5A6578] hover:text-[#111C2C] hover:bg-[#F1F5F9]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
          <div>
            <label htmlFor="req-title" className="block text-xs font-semibold text-[#111C2C] mb-1.5">
              Requisition Title
            </label>
            <input
              id="req-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
              }}
              placeholder="e.g., Zurich Ledger HSM Node Upgrade"
              className="w-full h-9 px-3 rounded border border-[#CBD5E1] bg-white text-sm text-[#111C2C] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B]"
            />
            {errors.title && (
              <p className="text-xs text-[#BA1A1A] mt-1" role="alert">
                {errors.title}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="req-cost-center"
                className="block text-xs font-semibold text-[#111C2C] mb-1.5"
              >
                Cost Center
              </label>
              <select
                id="req-cost-center"
                value={costCenterId}
                onChange={(e) => setCostCenterId(e.target.value)}
                className="w-full h-9 px-3 rounded border border-[#CBD5E1] bg-white text-sm text-[#111C2C] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B]"
              >
                {costCenters.map((cc) => (
                  <option key={cc.id} value={cc.id}>
                    {cc.code} — {cc.name}
                  </option>
                ))}
              </select>
              {errors.costCenterId && (
                <p className="text-xs text-[#BA1A1A] mt-1" role="alert">
                  {errors.costCenterId}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="req-category"
                className="block text-xs font-semibold text-[#111C2C] mb-1.5"
              >
                Workflow Category
              </label>
              <select
                id="req-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as WorkflowCategory)}
                className="w-full h-9 px-3 rounded border border-[#CBD5E1] bg-white text-sm text-[#111C2C] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B]"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="req-amount"
                className="block text-xs font-semibold text-[#111C2C] mb-1.5"
              >
                Capital Amount (USD)
              </label>
              <input
                id="req-amount"
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  if (errors.amount) setErrors((prev) => ({ ...prev, amount: undefined }));
                }}
                placeholder="145000"
                className="w-full h-9 px-3 rounded border border-[#CBD5E1] bg-white font-mono text-sm text-[#111C2C] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B]"
              />
              {errors.amount && (
                <p className="text-xs text-[#BA1A1A] mt-1" role="alert">
                  {errors.amount}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="req-priority"
                className="block text-xs font-semibold text-[#111C2C] mb-1.5"
              >
                Priority Tier
              </label>
              <select
                id="req-priority"
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as 'standard' | 'high' | 'critical')
                }
                className="w-full h-9 px-3 rounded border border-[#CBD5E1] bg-white text-sm text-[#111C2C] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B]"
              >
                <option value="standard">Standard</option>
                <option value="high">High Priority</option>
                <option value="critical">Critical / SLA Impact</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="req-justification"
              className="block text-xs font-semibold text-[#111C2C] mb-1.5"
            >
              Operational Justification
            </label>
            <textarea
              id="req-justification"
              rows={3}
              value={justification}
              onChange={(e) => {
                setJustification(e.target.value);
                if (errors.justification) {
                  setErrors((prev) => ({ ...prev, justification: undefined }));
                }
              }}
              placeholder="Explain compliance requirement, ROI, or operational risk mitigation..."
              className="w-full rounded border border-[#CBD5E1] bg-white p-3 text-sm text-[#111C2C] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B]"
            />
            {errors.justification && (
              <p className="text-xs text-[#BA1A1A] mt-1" role="alert">
                {errors.justification}
              </p>
            )}
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-sm font-medium text-[#0F2A4A]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-sm font-semibold transition-colors"
            >
              Submit Requisition
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
