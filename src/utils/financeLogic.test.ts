import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyWorkflowDecision,
  computeKpiSummary,
  evaluateResourceHealth,
  filterApprovalRequests,
  formatCurrency,
  generateAuditCsv,
  rebalanceCostCenter,
  validateNewRequest,
} from './financeLogic';
import {
  INITIAL_APPROVAL_REQUESTS,
  INITIAL_AUDIT_LOG,
  INITIAL_COST_CENTERS,
} from '../data/seedData';

test('formatCurrency formats standard and compact values accurately', () => {
  assert.equal(formatCurrency(425000), '$425,000');
  assert.equal(formatCurrency(4850000, true), '$4.85M');
  assert.equal(formatCurrency(94000, true), '$94.0K');
});

test('computeKpiSummary aggregates totals, utilization, and pending counts', () => {
  const summary = computeKpiSummary(INITIAL_COST_CENTERS, INITIAL_APPROVAL_REQUESTS);
  assert.equal(summary.totalAllocatedCapital, 20950000);
  assert.equal(summary.totalCommittedSpend, 17789500);
  assert.equal(summary.utilizationPct, 84.9);
  assert.equal(summary.pendingApprovalCount, 5);
  assert.equal(summary.escalatedCount, 2);
  assert.equal(summary.pendingApprovalVolume, 1245500);
});

test('applyWorkflowDecision updates status, commits spend on approval, and appends audit log', () => {
  const result = applyWorkflowDecision({
    requests: INITIAL_APPROVAL_REQUESTS,
    costCenters: INITIAL_COST_CENTERS,
    auditLog: INITIAL_AUDIT_LOG,
    requestId: 'req-841',
    decision: 'approved',
    executiveNote: 'Cleared for Q4 resilience',
    timestamp: '2026-11-13 16:00 UTC',
  });

  const updatedReq = result.requests.find((r) => r.id === 'req-841');
  assert.equal(updatedReq?.status, 'approved');
  assert.equal(updatedReq?.executiveNote, 'Cleared for Q4 resilience');

  const infra = result.costCenters.find((c) => c.id === 'cc-infra');
  assert.equal(infra?.committedSpend, 4120000 + 425000);

  assert.equal(result.auditLog.length, INITIAL_AUDIT_LOG.length + 1);
  assert.equal(result.auditLog[0].actionType, 'APPROVAL_GRANTED');
  assert.equal(result.auditLog[0].targetCode, 'APR-26-0841');
});

test('evaluateResourceHealth detects nominal, approaching_cap, and over_threshold states', () => {
  const fieldOps = INITIAL_COST_CENTERS.find((c) => c.id === 'cc-field')!;
  const dataGov = INITIAL_COST_CENTERS.find((c) => c.id === 'cc-data')!;
  const infra = INITIAL_COST_CENTERS.find((c) => c.id === 'cc-infra')!;

  assert.equal(evaluateResourceHealth(fieldOps).health, 'over_threshold');
  assert.equal(evaluateResourceHealth(dataGov).health, 'nominal');
  assert.equal(evaluateResourceHealth(infra).health, 'nominal');

  const pushedInfra = { ...infra, committedSpend: 4300000 }; // 88.7% >= 100 - 12 (88%)
  assert.equal(evaluateResourceHealth(pushedInfra).health, 'approaching_cap');
});

test('filterApprovalRequests filters by status, department, and search query', () => {
  const escalated = filterApprovalRequests(INITIAL_APPROVAL_REQUESTS, {
    statusFilter: 'escalated',
    departmentFilter: 'all',
    searchQuery: '',
  });
  assert.equal(escalated.length, 2);

  const searchMatch = filterApprovalRequests(INITIAL_APPROVAL_REQUESTS, {
    statusFilter: 'all',
    departmentFilter: 'all',
    searchQuery: 'Rotterdam',
  });
  assert.equal(searchMatch.length, 1);
  assert.equal(searchMatch[0].referenceCode, 'APR-26-0842');
});

test('validateNewRequest rejects empty/invalid inputs and accepts valid requisition', () => {
  const invalid = validateNewRequest({
    title: 'Hi',
    costCenterId: '',
    category: 'Capital Expenditure',
    amount: '-50',
    priority: 'high',
    justification: 'Short',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.title);
  assert.ok(invalid.errors.costCenterId);
  assert.ok(invalid.errors.amount);
  assert.ok(invalid.errors.justification);

  const valid = validateNewRequest({
    title: 'Zurich Ledger HSM Node Upgrade',
    costCenterId: 'cc-sec',
    category: 'Capital Expenditure',
    amount: '145000',
    priority: 'high',
    justification: 'Required for cross-border cryptographic compliance before year-end audit.',
  });
  assert.equal(valid.valid, true);
});

test('rebalanceCostCenter clamps reserve ratios and updates budget', () => {
  const updated = rebalanceCostCenter(INITIAL_COST_CENTERS, 'cc-sec', 2600000, 50);
  const sec = updated.find((c) => c.id === 'cc-sec')!;
  assert.equal(sec.allocatedBudget, 2600000);
  assert.equal(sec.reserveRatioPct, 35);
});

test('generateAuditCsv escapes quotes and outputs valid CSV rows', () => {
  const csv = generateAuditCsv([
    {
      id: '1',
      timestamp: '2026-11-13 10:00 UTC',
      actor: 'Elena Rostova',
      actorRole: 'COO',
      actionType: 'APPROVAL_GRANTED',
      targetCode: 'APR-26-0841',
      summary: 'Approved "Tier-4" expansion',
      deltaAmount: 425000,
    },
  ]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[1].includes('"Approved ""Tier-4"" expansion"'));
});
