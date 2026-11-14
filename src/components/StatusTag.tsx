import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { ApprovalStatus, ResourceHealth, VendorContract } from '../types/operations';

export function ApprovalStatusTag({ status }: { status: ApprovalStatus }) {
  const config: Record<
    ApprovalStatus,
    { label: string; classes: string; Icon: typeof CheckCircle2 }
  > = {
    approved: {
      label: 'Approved',
      classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      Icon: CheckCircle2,
    },
    pending: {
      label: 'Pending',
      classes: 'bg-[#F0F3FF] text-[#0F2A4A] border-[#D8E3F9]',
      Icon: Clock,
    },
    escalated: {
      label: 'Escalated',
      classes: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
      Icon: AlertTriangle,
    },
    rejected: {
      label: 'Rejected',
      classes: 'bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]',
      Icon: XCircle,
    },
  };

  const { label, classes, Icon } = config[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-mono text-[11px] font-medium tracking-[0.04em] whitespace-nowrap shrink-0 ${classes}`}
    >
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function ResourceHealthTag({ health }: { health: ResourceHealth }) {
  const config: Record<
    ResourceHealth,
    { label: string; classes: string; Icon: typeof CheckCircle2 }
  > = {
    nominal: {
      label: 'Nominal',
      classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      Icon: CheckCircle2,
    },
    approaching_cap: {
      label: 'Near Cap',
      classes: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
      Icon: Clock,
    },
    over_threshold: {
      label: 'Over Limit',
      classes: 'bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]',
      Icon: AlertTriangle,
    },
  };

  const { label, classes, Icon } = config[health];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-mono text-[11px] font-medium tracking-[0.04em] whitespace-nowrap shrink-0 ${classes}`}
    >
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function ContractStatusTag({ status }: { status: VendorContract['status'] }) {
  const config: Record<
    VendorContract['status'],
    { label: string; classes: string; Icon: typeof CheckCircle2 }
  > = {
    active: {
      label: 'Active',
      classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      Icon: CheckCircle2,
    },
    renewal_due: {
      label: 'Renewal Due',
      classes: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
      Icon: AlertTriangle,
    },
    under_review: {
      label: 'In Review',
      classes: 'bg-[#F0F3FF] text-[#0F2A4A] border-[#D8E3F9]',
      Icon: Clock,
    },
  };

  const { label, classes, Icon } = config[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-mono text-[11px] font-medium tracking-[0.04em] whitespace-nowrap shrink-0 ${classes}`}
    >
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
