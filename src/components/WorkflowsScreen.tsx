import { Check, Filter, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ApprovalRequest, ApprovalStatus } from '../types/operations';
import { filterApprovalRequests, formatCurrency, formatPercent } from '../utils/financeLogic';
import { ApprovalStatusTag } from './StatusTag';

interface WorkflowsScreenProps {
  requests: ApprovalRequest[];
  departments: string[];
  onInspectRequest: (req: ApprovalRequest) => void;
  onBulkApprove: (ids: string[]) => void;
  onOpenNewRequest: () => void;
}

const STATUS_TABS: Array<{ id: 'all' | ApprovalStatus; label: string }> = [
  { id: 'all', label: 'All Requests' },
  { id: 'pending', label: 'Pending Review' },
  { id: 'escalated', label: 'Escalated' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
];

export function WorkflowsScreen({
  requests,
  departments,
  onInspectRequest,
  onBulkApprove,
  onOpenNewRequest,
}: WorkflowsScreenProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | ApprovalStatus>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'date_desc' | 'amount_desc' | 'amount_asc'>('date_desc');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const filtered = useMemo(
    () =>
      filterApprovalRequests(requests, {
        statusFilter,
        departmentFilter,
        searchQuery,
        sortBy,
      }),
    [requests, statusFilter, departmentFilter, searchQuery, sortBy]
  );

  const counts = useMemo(() => {
    const map: Record<'all' | ApprovalStatus, number> = {
      all: requests.length,
      pending: 0,
      escalated: 0,
      approved: 0,
      rejected: 0,
    };
    for (const r of requests) {
      map[r.status] += 1;
    }
    return map;
  }, [requests]);

  const selectableFilteredIds = filtered
    .filter((r) => r.status === 'pending' || r.status === 'escalated')
    .map((r) => r.id);

  const allSelectableChecked =
    selectableFilteredIds.length > 0 &&
    selectableFilteredIds.every((id) => selectedIds.includes(id));

  const toggleSelectAll = () => {
    if (allSelectableChecked) {
      setSelectedIds([]);
    } else {
      setSelectedIds(selectableFilteredIds);
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkSignOff = () => {
    if (selectedIds.length === 0) return;
    onBulkApprove(selectedIds);
    setSelectedIds([]);
  };

  const clearFilters = () => {
    setStatusFilter('all');
    setDepartmentFilter('all');
    setSearchQuery('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-[32px] font-semibold leading-tight tracking-[-0.015em] text-[#111C2C]">
          Financial Workflows &amp; Approvals
        </h1>
        <p className="text-sm text-[#5A6578] mt-1">
          Executive capital sign-off queue, line-item audits, and requisition tracking
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="ep-card p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Segmented Status Tabs */}
          <div
            role="tablist"
            aria-label="Filter approvals by status"
            className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] rounded border border-[#E2E8F0]"
          >
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    active
                      ? 'bg-white text-[#0F2A4A] shadow-xs'
                      : 'text-[#5A6578] hover:text-[#111C2C]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono text-[11px] tabular-nums text-[#5A6578]">
                    {counts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search & Department Controls */}
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 w-full lg:w-auto">
            <div className="relative w-full sm:w-64">
              <Search
                className="w-4 h-4 text-[#5A6578] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="workflow-search" className="sr-only">
                Search requisitions
              </label>
              <input
                id="workflow-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search code, title, owner..."
                className="w-full h-9 pl-8 pr-3 rounded border border-[#CBD5E1] bg-white text-sm text-[#111C2C] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B]"
              />
            </div>

            <label htmlFor="workflow-dept-filter" className="sr-only">
              Filter by department
            </label>
            <select
              id="workflow-dept-filter"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="h-9 px-3 rounded border border-[#CBD5E1] bg-white text-xs font-medium text-[#0F2A4A] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B]"
            >
              <option value="all">All Cost Centers</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>

            <label htmlFor="workflow-sort" className="sr-only">
              Sort requisitions
            </label>
            <select
              id="workflow-sort"
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'date_desc' | 'amount_desc' | 'amount_asc')
              }
              className="h-9 px-3 rounded border border-[#CBD5E1] bg-white text-xs font-medium text-[#0F2A4A] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B]"
            >
              <option value="date_desc">Newest First</option>
              <option value="amount_desc">Amount: High to Low</option>
              <option value="amount_asc">Amount: Low to High</option>
            </select>
          </div>
        </div>

        {/* Bulk Action Bar */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded bg-[#F0F3FF] border border-[#D8E3F9]">
            <span className="text-xs font-medium text-[#0F2A4A] font-mono tabular-nums">
              {selectedIds.length} requisition{selectedIds.length > 1 ? 's' : ''} selected for executive sign-off
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="h-8 px-3 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-medium text-[#0F2A4A]"
              >
                Clear Selection
              </button>
              <button
                type="button"
                onClick={handleBulkSignOff}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-xs font-semibold"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Approve Selected</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Enterprise Approvals Table */}
      <section className="ep-card overflow-hidden" aria-label="Approval Requisitions Ledger">
        {filtered.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <Filter className="w-8 h-8 text-[#7A92B7] mx-auto mb-3" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[#111C2C]">
              No matching requisitions found
            </h2>
            <p className="text-sm text-[#5A6578] mt-1 max-w-md mx-auto">
              Adjust your search terms or cost-center filter, or submit a new capital requisition.
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={clearFilters}
                className="h-9 px-4 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-sm font-medium text-[#0F2A4A]"
              >
                Clear Filters
              </button>
              <button
                type="button"
                onClick={onOpenNewRequest}
                className="h-9 px-4 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-sm font-semibold"
              >
                New Request
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1]">
                    <th className="py-2.5 pl-5 pr-2 w-10">
                      <input
                        type="checkbox"
                        aria-label="Select all actionable requisitions"
                        checked={allSelectableChecked}
                        disabled={selectableFilteredIds.length === 0}
                        onChange={toggleSelectAll}
                        className="w-4 h-4 rounded-xs border-[#CBD5E1] accent-[#0F2A4A] cursor-pointer disabled:opacity-40"
                      />
                    </th>
                    <th className="py-2.5 px-3 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                      Ref ID
                    </th>
                    <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                      Requisition &amp; Owner
                    </th>
                    <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                      Category
                    </th>
                    <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] text-right">
                      Amount
                    </th>
                    <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] text-right">
                      Impact
                    </th>
                    <th className="py-2.5 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                      Status
                    </th>
                    <th className="py-2.5 pr-5 pl-3 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578] text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filtered.map((req) => {
                    const canSelect = req.status === 'pending' || req.status === 'escalated';
                    const isChecked = selectedIds.includes(req.id);
                    return (
                      <tr
                        key={req.id}
                        className={`min-h-[44px] hover:bg-[#F8FAFC] transition-colors ${
                          isChecked ? 'bg-[#F0F3FF]/60' : ''
                        }`}
                      >
                        <td className="py-3 pl-5 pr-2">
                          <input
                            type="checkbox"
                            aria-label={`Select ${req.referenceCode}`}
                            checked={isChecked}
                            disabled={!canSelect}
                            onChange={() => toggleSelectOne(req.id)}
                            className="w-4 h-4 rounded-xs border-[#CBD5E1] accent-[#0F2A4A] cursor-pointer disabled:opacity-30"
                          />
                        </td>
                        <td className="py-3 px-3 font-mono text-xs font-medium text-[#0F2A4A] whitespace-nowrap">
                          {req.referenceCode}
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-sm font-medium text-[#111C2C]">{req.title}</div>
                          <div className="text-xs text-[#5A6578]">
                            {req.department} · {req.ownerName}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#43474E] whitespace-nowrap">
                          {req.category}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs font-semibold tabular-nums text-[#111C2C] text-right whitespace-nowrap">
                          {formatCurrency(req.amount)}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums text-[#5A6578] text-right whitespace-nowrap">
                          {formatPercent(req.budgetImpactPct)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <ApprovalStatusTag status={req.status} />
                        </td>
                        <td className="py-3 pr-5 pl-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onInspectRequest(req)}
                            aria-label={`Review ${req.referenceCode}`}
                            className="h-8 px-3 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-medium text-[#0F2A4A] transition-colors"
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Rows */}
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {filtered.map((req) => (
                <div key={req.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="font-mono text-[11px] text-[#5A6578]">
                        {req.referenceCode} · {req.category}
                      </span>
                      <h3 className="text-sm font-semibold text-[#111C2C] mt-0.5">{req.title}</h3>
                      <p className="text-xs text-[#5A6578] mt-0.5">
                        {req.department} · {req.ownerName}
                      </p>
                    </div>
                    <ApprovalStatusTag status={req.status} />
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <div className="font-mono text-sm font-semibold tabular-nums text-[#0F2A4A]">
                      {formatCurrency(req.amount)}
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspectRequest(req)}
                      aria-label={`Review ${req.referenceCode}`}
                      className="h-9 px-3.5 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-medium text-[#0F2A4A]"
                    >
                      Review Details
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
