import { Download, MessageSquare, Pencil, Plus, Search, Trash2, UserPlus, X } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { DEPARTMENT_VISUALS } from '../config/departmentVisuals';
import { getModuleDefinition } from '../config/moduleRegistry';
import { ColumnDefinition, EntityDefinition, ModuleKey, UserRole } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';
import { formatCurrency } from '../utils/format';
import { BizRecordModal } from './BizRecordModal';
import { BizStatusBadge } from './BizStatusBadge';
import { IsometricImage } from './IsometricImage';

interface BizModuleViewProps {
  moduleKey: ModuleKey;
  userRole: UserRole;
  onDataMutated: () => void;
}

interface TicketReply {
  id: string;
  author_name: string;
  body: string;
  created_at: string;
}

function formatCellValue(col: ColumnDefinition, raw: unknown) {
  if (raw === null || raw === undefined || raw === '') {
    return <span className="text-[#94A3B8]">—</span>;
  }
  switch (col.format) {
    case 'currency':
      return (
        <span className="font-mono text-xs font-medium tabular-nums text-[#111C2C]">
          {formatCurrency(Number(raw))}
        </span>
      );
    case 'number':
      return (
        <span className="font-mono text-xs tabular-nums text-[#111C2C]">
          {Number(raw).toLocaleString()}
        </span>
      );
    case 'mono':
    case 'date':
      return (
        <span className="font-mono text-xs text-[#43474E] whitespace-nowrap">
          {String(raw)}
        </span>
      );
    case 'status':
      return <BizStatusBadge value={String(raw)} />;
    default:
      return <span className="text-sm text-[#111C2C]">{String(raw)}</span>;
  }
}

export function BizModuleView({ moduleKey, userRole, onDataMutated }: BizModuleViewProps) {
  const mod = getModuleDefinition(moduleKey);
  const visual = DEPARTMENT_VISUALS[moduleKey];
  const canDelete = userRole === 'admin' || userRole === 'manager';
  const entities = mod?.entities ?? [];

  const [activeEntityKey, setActiveEntityKey] = useState<string>(entities[0]?.key ?? '');
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [extraOptions, setExtraOptions] = useState<
    Record<string, Array<{ value: string; label: string }>> | undefined
  >(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<Record<string, unknown> | null>(null);

  // Support ticket replies drawer state
  const [replyTicket, setReplyTicket] = useState<Record<string, unknown> | null>(null);
  const [replies, setReplies] = useState<TicketReply[]>([]);
  const [replyText, setReplyText] = useState('');
  const [replyLoading, setReplyLoading] = useState(false);

  useEffect(() => {
    const first = mod?.entities?.[0]?.key ?? '';
    setActiveEntityKey(first);
    setSearchQuery('');
    setNotice(null);
    setReplyTicket(null);
  }, [moduleKey, mod]);

  const activeEntity: EntityDefinition | undefined =
    entities.find((e) => e.key === activeEntityKey) ?? entities[0];

  const fetchRows = useCallback(async () => {
    if (!activeEntity) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{
        rows: Array<Record<string, unknown>>;
        extraOptions?: Record<string, Array<{ value: string; label: string }>>;
      }>(
        `/api/modules/${moduleKey}/${activeEntity.key}?q=${encodeURIComponent(searchQuery)}`
      );
      setRows(data.rows);
      setExtraOptions(data.extraOptions);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [moduleKey, activeEntity, searchQuery]);

  useEffect(() => {
    void fetchRows();
  }, [fetchRows]);

  const handleSave = async (values: Record<string, unknown>, existingId?: string) => {
    if (!activeEntity) return;
    if (existingId) {
      await apiRequest(`/api/modules/${moduleKey}/${activeEntity.key}/${existingId}`, {
        method: 'PUT',
        body: JSON.stringify(values),
      });
      setNotice(`${activeEntity.singularLabel} updated`);
    } else {
      const res = await apiRequest<{ lowStockTriggered?: boolean }>(
        `/api/modules/${moduleKey}/${activeEntity.key}`,
        {
          method: 'POST',
          body: JSON.stringify(values),
        }
      );
      setNotice(
        res.lowStockTriggered
          ? `${activeEntity.singularLabel} recorded. Stock is now below its reorder level`
          : `${activeEntity.singularLabel} created`
      );
    }
    await fetchRows();
    onDataMutated();
  };

  const handleDelete = async (id: string) => {
    if (!activeEntity) return;
    setError(null);
    try {
      await apiRequest(`/api/modules/${moduleKey}/${activeEntity.key}/${id}`, {
        method: 'DELETE',
      });
      setNotice(`${activeEntity.singularLabel} deleted`);
      await fetchRows();
      onDataMutated();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleMarkHired = async (candidate: Record<string, unknown>) => {
    setError(null);
    try {
      const res = await apiRequest<{ employeeCreated: boolean }>(
        `/api/recruitment/candidates/${candidate.id}/hire`,
        { method: 'POST' }
      );
      setNotice(
        res.employeeCreated
          ? `${candidate.full_name} marked Hired and added to HR Employees.`
          : `${candidate.full_name} marked Hired.`
      );
      await fetchRows();
      onDataMutated();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const openTicketReplies = async (ticket: Record<string, unknown>) => {
    setReplyTicket(ticket);
    setReplyLoading(true);
    try {
      const res = await apiRequest<{ replies: TicketReply[] }>(
        `/api/support/tickets/${ticket.id}/replies`
      );
      setReplies(res.replies);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setReplyLoading(false);
    }
  };

  const submitTicketReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!replyTicket || !replyText.trim()) return;
    try {
      const res = await apiRequest<{ reply: TicketReply }>(
        `/api/support/tickets/${replyTicket.id}/replies`,
        {
          method: 'POST',
          body: JSON.stringify({ body: replyText.trim() }),
        }
      );
      setReplies((prev) => [...prev, res.reply]);
      setReplyText('');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (!mod || !activeEntity) return null;

  return (
    <div className="space-y-6">
      {/* Department Header with Isometric Room Visual */}
      <div className="ep-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {visual && (
            <div className="hidden sm:flex w-20 h-20 rounded-lg border border-[#CBD5E1] bg-[#EDF2F7] p-1.5 shrink-0">
              <IsometricImage
                src={visual.imagePath}
                alt={visual.imageAlt}
                className="w-full h-full"
                imgClassName="w-full h-full object-contain"
                fallbackLabel={visual.shortName}
              />
            </div>
          )}
          <div className="min-w-0">
            {visual && (
              <div className="flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: visual.floorColor }}
                  aria-hidden="true"
                />
                <span className="font-mono text-[11px] text-[#5A6578]">
                  Floor {visual.floorNumber} · {visual.shortName}
                </span>
              </div>
            )}
            <h1 className="font-display text-2xl sm:text-[30px] font-semibold leading-tight tracking-[-0.015em] text-[#111C2C] mt-0.5">
              {mod.label}
            </h1>
            <p className="text-sm text-[#5A6578] mt-1">{mod.description}</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          {moduleKey === 'finance' && (
            <>
              <a
                href="/api/finance/accounting/export?format=xero"
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded border border-blue-200 bg-blue-50/50 hover:bg-blue-100/60 text-blue-900 text-xs font-semibold transition-colors whitespace-nowrap"
                title="Australian Tax Invoice Ledger (Xero CSV format)"
              >
                <Download className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                <span>Xero Ledger</span>
              </a>
              <a
                href="/api/finance/accounting/export?format=myob"
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded border border-purple-200 bg-purple-50/50 hover:bg-purple-100/60 text-purple-900 text-xs font-semibold transition-colors whitespace-nowrap"
                title="Australian General Journal Ledger (MYOB JSON format)"
              >
                <Download className="w-3.5 h-3.5 text-purple-700" aria-hidden="true" />
                <span>MYOB Ledger</span>
              </a>
            </>
          )}
          <a
            href={`/api/modules/${moduleKey}/${activeEntity.key}/export`}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#0F2A4A] text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </a>
          <button
            type="button"
            onClick={() => {
              setEditingRecord(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add {activeEntity.singularLabel.toLowerCase()}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-900 flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="text-emerald-800 hover:text-emerald-950"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="px-4 py-2.5 rounded border border-[#FECACA] bg-[#FEE2E2] text-xs font-medium text-[#991B1B]"
        >
          {error}
        </div>
      )}

      {/* Sub-Entity Tabs & Search Toolbar */}
      <div className="ep-card p-4 flex flex-wrap items-center justify-between gap-3">
        {entities.length > 1 ? (
          <div
            role="tablist"
            aria-label={`${mod.label} views`}
            className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] rounded border border-[#E2E8F0]"
          >
            {entities.map((ent) => {
              const active = ent.key === activeEntity.key;
              return (
                <button
                  key={ent.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveEntityKey(ent.key);
                    setSearchQuery('');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#0F2A4A] shadow-xs'
                      : 'text-[#5A6578] hover:text-[#111C2C]'
                  }`}
                >
                  {ent.label}
                </button>
              );
            })}
          </div>
        ) : (
          <span className="font-mono text-xs font-semibold text-[#0F2A4A] bg-[#F1F5F9] px-2.5 py-1 rounded-md border border-[#E2E8F0]">
            {activeEntity.label} · {rows.length} {rows.length === 1 ? 'record' : 'records'}
          </span>
        )}

        <div className="relative w-full sm:w-72">
          <Search
            className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor={`search-${moduleKey}`} className="sr-only">
            Search {activeEntity.label}
          </label>
          <input
            id={`search-${moduleKey}`}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Filter ${activeEntity.label.toLowerCase()}...`}
            className="w-full h-9 pl-9 pr-8 rounded-lg border border-[#CBD5E1] bg-white text-xs text-[#111C2C] placeholder:text-[#94A3B8] transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#43474E] p-0.5"
              aria-label="Clear filter"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Data Table / Empty / Loading */}
      <section className="ep-card overflow-hidden bg-white border border-[#CBD5E1] shadow-xs" aria-label={activeEntity.label}>
        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-11 bg-[#F1F5F9] rounded-lg animate-pulse" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="py-16 px-6 text-center max-w-md mx-auto">
            <div className="w-12 h-12 rounded-full bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center mx-auto mb-3">
              <Search className="w-6 h-6" />
            </div>
            <h2 className="font-display text-lg font-bold text-[#0F2A4A]">
              No {activeEntity.label.toLowerCase()} found
            </h2>
            <p className="text-xs text-[#5A6578] mt-1.5 leading-relaxed">
              {searchQuery
                ? `No records match "${searchQuery}". Clear your search filter or add a new record.`
                : `Get started by recording your first ${activeEntity.singularLabel.toLowerCase()} in this secure ledger.`}
            </p>
            <button
              type="button"
              onClick={() => {
                if (searchQuery) setSearchQuery('');
                else {
                  setEditingRecord(null);
                  setModalOpen(true);
                }
              }}
              className="mt-4 inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-xs font-semibold shadow-xs hover:shadow-md transition-all cursor-pointer"
            >
              {searchQuery ? (
                'Clear search filter'
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Add {activeEntity.singularLabel.toLowerCase()}</span>
                </>
              )}
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table with Sticky Header */}
            <div className="hidden md:block overflow-x-auto max-h-[640px]">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-[#F8FAFC] shadow-2xs">
                  <tr className="border-b border-[#CBD5E1]">
                    {activeEntity.columns.map((col) => (
                      <th
                        key={col.key}
                        className={`py-3 px-4 font-mono text-[11px] font-semibold text-[#0F2A4A] uppercase tracking-wider ${
                          col.align === 'right' ? 'text-right' : ''
                        }`}
                      >
                        {col.label}
                      </th>
                    ))}
                    <th className="py-3 px-4 font-mono text-[11px] font-semibold text-[#0F2A4A] uppercase tracking-wider text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white">
                  {rows.map((row) => {
                    const rowId = String(row.id);
                    const isCandidate = moduleKey === 'recruitment' && activeEntity.key === 'candidates';
                    const isTicket = moduleKey === 'support' && activeEntity.key === 'tickets';

                    return (
                      <tr key={rowId} className="min-h-[44px] hover:bg-[#F0F9FF]/60 transition-colors group">
                        {activeEntity.columns.map((col) => (
                          <td
                            key={col.key}
                            className={`py-3 px-4 ${col.align === 'right' ? 'text-right' : ''}`}
                          >
                            {formatCellValue(col, row[col.key])}
                          </td>
                        ))}
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {isCandidate && row.stage !== 'Hired' && (
                              <button
                                type="button"
                                onClick={() => handleMarkHired(row)}
                                aria-label={`Mark ${row.full_name} Hired`}
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded bg-[#186777] hover:bg-[#145563] text-white text-xs font-medium"
                              >
                                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Mark hired</span>
                              </button>
                            )}
                            {isTicket && (
                              <button
                                type="button"
                                onClick={() => openTicketReplies(row)}
                                aria-label={`Replies for ${row.ticket_code}`}
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-medium text-[#0F2A4A]"
                              >
                                <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Replies</span>
                              </button>
                            )}
                            {activeEntity.allowEdit && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingRecord(row);
                                  setModalOpen(true);
                                }}
                                aria-label={`Edit ${row.title ?? row.full_name ?? row.name ?? row.invoice_number ?? row.sku ?? rowId}`}
                                className="inline-flex items-center justify-center w-8 h-8 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#0F2A4A]"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                            {activeEntity.allowDelete && canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDelete(rowId)}
                                aria-label={`Delete ${row.title ?? row.full_name ?? row.name ?? row.invoice_number ?? row.sku ?? rowId}`}
                                className="inline-flex items-center justify-center w-8 h-8 rounded border border-[#FECACA] bg-white hover:bg-[#FEE2E2] text-[#B91C1C]"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Rows */}
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {rows.map((row) => {
                const rowId = String(row.id);
                const primaryCol = activeEntity.columns[0];
                const isCandidate = moduleKey === 'recruitment' && activeEntity.key === 'candidates';
                const isTicket = moduleKey === 'support' && activeEntity.key === 'tickets';

                return (
                  <div key={rowId} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="font-semibold text-sm text-[#111C2C]">
                        {String(row[primaryCol.key] ?? rowId)}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isCandidate && row.stage !== 'Hired' && (
                          <button
                            type="button"
                            onClick={() => handleMarkHired(row)}
                            className="h-8 px-2.5 rounded bg-[#186777] text-white text-xs font-medium"
                          >
                            Hire
                          </button>
                        )}
                        {isTicket && (
                          <button
                            type="button"
                            onClick={() => openTicketReplies(row)}
                            className="h-8 px-2.5 rounded border border-[#CBD5E1] bg-white text-xs font-medium text-[#0F2A4A]"
                          >
                            Replies
                          </button>
                        )}
                        {activeEntity.allowEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRecord(row);
                              setModalOpen(true);
                            }}
                            aria-label={`Edit record ${rowId}`}
                            className="w-8 h-8 rounded border border-[#CBD5E1] flex items-center justify-center text-[#0F2A4A]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {activeEntity.columns.slice(1).map((col) => (
                        <div key={col.key}>
                          <span className="block font-mono text-[11px] text-[#5A6578]">
                            {col.label}
                          </span>
                          <div className="mt-0.5">{formatCellValue(col, row[col.key])}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      <BizRecordModal
        open={modalOpen}
        entity={activeEntity}
        initialRecord={editingRecord}
        extraOptions={extraOptions}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
      />

      {/* Support Ticket Replies Slide-Over Drawer */}
      {replyTicket && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ticket-drawer-title"
        >
          <div
            className="fixed inset-0 bg-[#0F2A4A]/40"
            onClick={() => setReplyTicket(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md bg-white h-full ep-modal flex flex-col">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
              <div>
                <span className="font-mono text-xs font-semibold text-[#186777]">
                  {String(replyTicket.ticket_code)} · {String(replyTicket.customer_name)}
                </span>
                <h2 id="ticket-drawer-title" className="font-display text-lg font-semibold text-[#111C2C] mt-1">
                  {String(replyTicket.subject)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setReplyTicket(null)}
                aria-label="Close ticket thread"
                className="p-1.5 rounded text-[#5A6578] hover:text-[#111C2C]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {replyLoading ? (
                <div className="h-20 bg-[#F1F5F9] rounded animate-pulse" />
              ) : replies.length === 0 ? (
                <p className="text-xs text-[#5A6578]">No replies posted yet. Add the first update below.</p>
              ) : (
                replies.map((rep) => (
                  <div key={rep.id} className="p-3.5 rounded border border-[#E2E8F0] bg-[#F8FAFC]">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-[#0F2A4A]">{rep.author_name}</span>
                      <span className="font-mono text-[11px] text-[#5A6578]">{rep.created_at}</span>
                    </div>
                    <p className="text-xs text-[#111C2C] leading-relaxed">{rep.body}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={submitTicketReply} className="p-4 border-t border-[#E2E8F0] space-y-2.5 bg-[#F8FAFC]">
              <label htmlFor="ticket-reply-input" className="sr-only">
                Reply message
              </label>
              <textarea
                id="ticket-reply-input"
                rows={3}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write an update"
                className="w-full rounded border border-[#CBD5E1] bg-white p-2.5 text-sm text-[#111C2C] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B]"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="h-9 px-4 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-xs font-semibold"
                >
                  Post reply
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
