import { CheckCircle2, Clock, XCircle } from 'lucide-react';

// Finished or healthy states.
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
]);

// States that are waiting on someone.
const ATTENTION = new Set(['pending', 'high', 'on_leave', 'paused']);

const BAD = new Set(['overdue', 'rejected', 'lost', 'declined', 'cancelled', 'critical']);

// Everything else (lead, qualified, proposal, in progress, open...) is a normal
// step in a workflow, so it gets a neutral badge without an icon.

const BASE =
  'inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-medium capitalize whitespace-nowrap';

export function BizStatusBadge({ value }: { value: string }) {
  const normalized = String(value ?? '').toLowerCase();
  const display = String(value ?? '').replace(/_/g, ' ');

  if (BAD.has(normalized)) {
    return (
      <span className={`${BASE} border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]`}>
        <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{display}</span>
      </span>
    );
  }

  if (ATTENTION.has(normalized)) {
    return (
      <span className={`${BASE} border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]`}>
        <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{display}</span>
      </span>
    );
  }

  if (GOOD.has(normalized)) {
    return (
      <span className={`${BASE} border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]`}>
        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{display}</span>
      </span>
    );
  }

  return (
    <span className={`${BASE} border-[#C3CAD3] bg-slate-100 text-slate-800 font-semibold`}>
      <span>{display}</span>
    </span>
  );
}
