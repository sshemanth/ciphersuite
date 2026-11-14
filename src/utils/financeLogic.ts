import {
  ApprovalRequest,
  ApprovalStatus,
  AuditLogEntry,
  CostCenterAllocation,
  ExecutiveKpiSummary,
  NewRequestInput,
  ResourceHealth,
  ValidationResult,
} from '../types/operations';

function trimZeros(value: string): string {
  return value.includes('.') ? value.replace(/\.?0+$/, '') : value;
}

export function formatCurrency(amount: number, compact = false): string {
  if (compact) {
    const abs = Math.abs(amount);
    const sign = amount < 0 ? '-' : '';
    if (abs >= 1_000_000) {
      return `${sign}$${trimZeros((abs / 1_000_000).toFixed(2))}M`;
    }
    if (abs >= 1_000) {
      return `${sign}$${trimZeros((abs / 1_000).toFixed(1))}K`;
    }
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatPercent(value: number, includePlus = false): string {
  const prefix = includePlus && value > 0 ? '+' : '';
  return `${prefix}${value.toFixed(1)}%`;
}

export function computeKpiSummary(
  costCenters: CostCenterAllocation[],
  requests: ApprovalRequest[]
): ExecutiveKpiSummary {
  const totalAllocatedCapital = costCenters.reduce((sum, cc) => sum + cc.allocatedBudget, 0);
  const totalCommittedSpend = costCenters.reduce((sum, cc) => sum + cc.committedSpend, 0);
  const utilizationPct =
    totalAllocatedCapital > 0
      ? Number(((totalCommittedSpend / totalAllocatedCapital) * 100).toFixed(1))
      : 0;

  const activePending = requests.filter((r) => r.status === 'pending' || r.status === 'escalated');
  const pendingApprovalCount = activePending.length;
  const pendingApprovalVolume = activePending.reduce((sum, r) => sum + r.amount, 0);
  const escalatedCount = requests.filter((r) => r.status === 'escalated').length;

  const averageVariancePct =
    costCenters.length > 0
      ? Number(
          (
            costCenters.reduce((sum, cc) => sum + cc.quarterlyVariancePct, 0) /
            costCenters.length
          ).toFixed(1)
        )
      : 0;

  const headcountTotal = costCenters.reduce((sum, cc) => sum + cc.headcount, 0);
  const headcountCap = costCenters.reduce((sum, cc) => sum + cc.headcountCap, 0);

  return {
    totalAllocatedCapital,
    totalCommittedSpend,
    utilizationPct,
    pendingApprovalCount,
    pendingApprovalVolume,
    escalatedCount,
    averageVariancePct,
    headcountTotal,
    headcountCap,
  };
}

export function evaluateResourceHealth(cc: CostCenterAllocation): {
  utilizationPct: number;
  remainingCapital: number;
  health: ResourceHealth;
} {
  const utilizationPct =
    cc.allocatedBudget > 0
      ? Number(((cc.committedSpend / cc.allocatedBudget) * 100).toFixed(1))
      : 0;
  const remainingCapital = cc.allocatedBudget - cc.committedSpend;
  const effectiveCapPct = 100 - cc.reserveRatioPct;

  let health: ResourceHealth = 'nominal';
  if (utilizationPct >= 93 || cc.quarterlyVariancePct > 4) {
    health = 'over_threshold';
  } else if (utilizationPct >= effectiveCapPct) {
    health = 'approaching_cap';
  }

  return {
    utilizationPct,
    remainingCapital,
    health,
  };
}

export function filterApprovalRequests(
  requests: ApprovalRequest[],
  options: {
    statusFilter: 'all' | ApprovalStatus;
    departmentFilter: string;
    searchQuery: string;
    sortBy?: 'amount_desc' | 'amount_asc' | 'date_desc';
  }
): ApprovalRequest[] {
  const query = options.searchQuery.trim().toLowerCase();

  const filtered = requests.filter((req) => {
    if (options.statusFilter !== 'all' && req.status !== options.statusFilter) {
      return false;
    }
    if (options.departmentFilter !== 'all' && req.department !== options.departmentFilter) {
      return false;
    }
    if (query) {
      const matchesText =
        req.title.toLowerCase().includes(query) ||
        req.referenceCode.toLowerCase().includes(query) ||
        req.ownerName.toLowerCase().includes(query) ||
        req.department.toLowerCase().includes(query) ||
        req.category.toLowerCase().includes(query);
      if (!matchesText) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  if (options.sortBy === 'amount_desc') {
    sorted.sort((a, b) => b.amount - a.amount);
  } else if (options.sortBy === 'amount_asc') {
    sorted.sort((a, b) => a.amount - b.amount);
  } else {
    sorted.sort((a, b) => b.submittedDate.localeCompare(a.submittedDate));
  }
  return sorted;
}

export function validateNewRequest(input: NewRequestInput): ValidationResult {
  const errors: Partial<Record<keyof NewRequestInput, string>> = {};
  if (!input.title.trim() || input.title.trim().length < 5) {
    errors.title = 'Enter a descriptive title (at least 5 characters).';
  }
  if (!input.costCenterId) {
    errors.costCenterId = 'Select a target cost center.';
  }
  const normalizedAmount = input.amount.replace(/[$,\s]/g, '');
  const parsedAmount = Number(normalizedAmount);
  if (!normalizedAmount || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
    errors.amount = 'Enter a valid capital amount greater than $0.';
  } else if (parsedAmount > 10_000_000) {
    errors.amount = 'Single requisitions above $10,000,000 require board resolution.';
  }
  if (!input.justification.trim() || input.justification.trim().length < 12) {
    errors.justification = 'Provide an operational justification (minimum 12 characters).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function applyWorkflowDecision(params: {
  requests: ApprovalRequest[];
  costCenters: CostCenterAllocation[];
  auditLog: AuditLogEntry[];
  requestId: string;
  decision: 'approved' | 'escalated' | 'rejected';
  executiveNote?: string;
  actorName?: string;
  actorRole?: string;
  timestamp?: string;
}): {
  requests: ApprovalRequest[];
  costCenters: CostCenterAllocation[];
  auditLog: AuditLogEntry[];
} {
  const target = params.requests.find((r) => r.id === params.requestId);
  if (!target) {
    return {
      requests: params.requests,
      costCenters: params.costCenters,
      auditLog: params.auditLog,
    };
  }

  const wasAlreadyApproved = target.status === 'approved';
  const nextRequests = params.requests.map((r) =>
    r.id === params.requestId
      ? {
          ...r,
          status: params.decision,
          executiveNote: params.executiveNote?.trim() || r.executiveNote,
        }
      : r
  );

  // If transitioning to approved from a non-approved state, commit the amount to the cost center
  const nextCostCenters =
    params.decision === 'approved' && !wasAlreadyApproved
      ? params.costCenters.map((cc) =>
          cc.id === target.costCenterId
            ? {
                ...cc,
                committedSpend: cc.committedSpend + target.amount,
              }
            : cc
        )
      : params.costCenters;

  const actionTypeMap: Record<'approved' | 'escalated' | 'rejected', AuditLogEntry['actionType']> = {
    approved: 'APPROVAL_GRANTED',
    escalated: 'REQUEST_ESCALATED',
    rejected: 'REQUEST_REJECTED',
  };

  const verbMap: Record<'approved' | 'escalated' | 'rejected', string> = {
    approved: 'Approved',
    escalated: 'Escalated',
    rejected: 'Rejected',
  };

  const entry: AuditLogEntry = {
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: params.timestamp ?? '2026-11-13 15:52 UTC',
    actor: params.actorName ?? 'Elena Rostova',
    actorRole: params.actorRole ?? 'Chief Operating Officer',
    actionType: actionTypeMap[params.decision],
    targetCode: target.referenceCode,
    summary: `${verbMap[params.decision]} ${target.title} (${target.department}).`,
    deltaAmount: params.decision === 'rejected' ? -target.amount : target.amount,
  };

  return {
    requests: nextRequests,
    costCenters: nextCostCenters,
    auditLog: [entry, ...params.auditLog],
  };
}

export function rebalanceCostCenter(
  costCenters: CostCenterAllocation[],
  costCenterId: string,
  newAllocatedBudget: number,
  newReserveRatioPct: number
): CostCenterAllocation[] {
  const clampedReserve = Math.max(2, Math.min(35, Math.round(newReserveRatioPct)));
  const clampedBudget = Math.max(500_000, Math.round(newAllocatedBudget));
  return costCenters.map((cc) =>
    cc.id === costCenterId
      ? {
          ...cc,
          allocatedBudget: clampedBudget,
          reserveRatioPct: clampedReserve,
        }
      : cc
  );
}

export function generateAuditCsv(entries: AuditLogEntry[]): string {
  const header = ['Timestamp', 'Actor', 'Role', 'Action Type', 'Reference', 'Summary', 'Amount Delta (USD)'];
  const escapeCell = (val: string) => `"${val.replace(/"/g, '""')}"`;

  const rows = entries.map((e) =>
    [
      escapeCell(e.timestamp),
      escapeCell(e.actor),
      escapeCell(e.actorRole),
      escapeCell(e.actionType),
      escapeCell(e.targetCode),
      escapeCell(e.summary),
      e.deltaAmount !== undefined ? String(e.deltaAmount) : '',
    ].join(',')
  );

  return [header.map(escapeCell).join(','), ...rows].join('\n');
}
