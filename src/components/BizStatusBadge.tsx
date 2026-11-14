import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';

const GOOD = new Set([
  'active',
  'approved',
  'paid',
  'reimbursed',
  'won',
  'completed',
  'done',
  'resolved',
  'received',
  'hired',
  'open',
]);

const WARN = new Set([
  'pending',
  'in_progress',
  'negotiation',
  'proposal',
  'offer',
  'ordered',
  'high',
  'on_leave',
  'paused',
  'planning',
  'screening',
  'interview',
  'lead',
  'qualified',
]);

const BAD = new Set(['overdue', 'rejected', 'lost', 'declined', 'cancelled', 'critical']);

export function BizStatusBadge({ value }: { value: string }) {
  const normalized = String(value ?? '').toLowerCase();
  const display = String(value ?? '').replace(/_/g, ' ');

  if (BAD.has(normalized)) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#FECACA] bg-[#FEE2E2] text-[#991B1B] font-mono text-[11px] font-medium capitalize whitespace-nowrap">
        <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{display}</span>
      </span>
    );
  }

  if (WARN.has(normalized)) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#FDE68A] bg-[#FEF3C7] text-[#92400E] font-mono text-[11px] font-medium capitalize whitespace-nowrap">
        <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{display}</span>
      </span>
    );
  }

  if (GOOD.has(normalized)) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-800 font-mono text-[11px] font-medium capitalize whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{display}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#D8E3F9] bg-[#F0F3FF] text-[#0F2A4A] font-mono text-[11px] font-medium capitalize whitespace-nowrap">
      <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{display}</span>
    </span>
  );
}
