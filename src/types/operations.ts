export type NavScreen = 'overview' | 'approvals' | 'resources' | 'analytics';

export type QuarterPeriod = 'Q1 2026' | 'Q2 2026' | 'Q3 2026' | 'Q4 2026';

export type ApprovalStatus = 'pending' | 'approved' | 'escalated' | 'rejected';

export type WorkflowCategory =
  | 'Capital Expenditure'
  | 'Cloud & Compute'
  | 'Vendor Contract'
  | 'Headcount Requisition'
  | 'Facility Expansion';

export type ResourceHealth = 'nominal' | 'approaching_cap' | 'over_threshold';

export interface LineItem {
  id: string;
  description: string;
  sku: string;
  quantity: number;
  unitCost: number;
}

export interface ApprovalRequest {
  id: string;
  referenceCode: string;
  title: string;
  department: string;
  costCenterId: string;
  ownerName: string;
  ownerRole: string;
  category: WorkflowCategory;
  amount: number;
  budgetImpactPct: number;
  status: ApprovalStatus;
  priority: 'standard' | 'high' | 'critical';
  submittedDate: string;
  dueDate: string;
  justification: string;
  executiveNote?: string;
  lineItems: LineItem[];
}

export interface CostCenterAllocation {
  id: string;
  code: string;
  name: string;
  divisionLead: string;
  region: 'North America' | 'EMEA' | 'APAC';
  allocatedBudget: number;
  committedSpend: number;
  headcount: number;
  headcountCap: number;
  reserveRatioPct: number;
  quarterlyVariancePct: number;
  lastAudited: string;
}

export interface VendorContract {
  id: string;
  contractCode: string;
  vendorName: string;
  serviceDomain: string;
  costCenterId: string;
  annualValue: number;
  consumedValue: number;
  renewalDate: string;
  status: 'active' | 'renewal_due' | 'under_review';
  slaCompliancePct: number;
}

export interface CapitalSeriesPoint {
  period: string;
  allocated: number;
  actual: number;
  forecast: number;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  actorRole: string;
  actionType: 'APPROVAL_GRANTED' | 'REQUEST_ESCALATED' | 'REQUEST_REJECTED' | 'REQUEST_SUBMITTED' | 'ALLOCATION_REBALANCED' | 'CONTRACT_REVIEWED';
  targetCode: string;
  summary: string;
  deltaAmount?: number;
}

export interface ExecutiveKpiSummary {
  totalAllocatedCapital: number;
  totalCommittedSpend: number;
  utilizationPct: number;
  pendingApprovalCount: number;
  pendingApprovalVolume: number;
  escalatedCount: number;
  averageVariancePct: number;
  headcountTotal: number;
  headcountCap: number;
}

export interface NewRequestInput {
  title: string;
  costCenterId: string;
  category: WorkflowCategory;
  amount: string;
  priority: 'standard' | 'high' | 'critical';
  justification: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof NewRequestInput, string>>;
}
