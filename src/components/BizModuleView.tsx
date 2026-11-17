import { ChevronDown, Download, ExternalLink, FileText, Mail, MessageSquare, Pencil, Plus, Search, Send, ShieldCheck, Sparkles, Trash2, Upload, UserPlus, X } from 'lucide-react';
import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { WORKSPACE_PRESENTATION } from '../config/workspacePresentation';
import { WorkspaceHeading } from './WorkspaceUI';
import { getModuleDefinition } from '../config/moduleRegistry';
import { ColumnDefinition, EntityDefinition, ModuleKey, UserRole } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';
import { parseCsvDocument } from '../utils/csv';
import { formatCurrency } from '../utils/format';
import { downloadTablePdf, exportTableInFormat, ExportFormat } from '../utils/pdfExport';
import { BizRecordModal } from './BizRecordModal';
import { BizStatusBadge } from './BizStatusBadge';
import { GSTInvoiceWorkspace, type GSTInvoiceRecord } from './GSTInvoiceWorkspace';
import { FileeImportModal } from './FileeImportModal';

interface BizModuleViewProps {
  moduleKey: ModuleKey;
  userRole: UserRole;
  companyName: string;
  onDataMutated: () => void;
  initialEntityKey?: string;
}

interface TicketReply {
  id: string;
  author_name: string;
  body: string;
  created_at: string;
}

interface ContactCommunicationItem {
  id: string;
  channel: 'email' | 'sms' | 'call' | 'meeting';
  provider: string;
  direction: 'inbound' | 'outbound';
  externalMessageId: string;
  subject: string;
  body: string;
  sender: string;
  recipient: string;
  status: string;
  sentAt: string;
  occurredAt: string;
}

function formatCellValue(col: ColumnDefinition, raw: unknown, row?: Record<string, unknown>) {
  if (raw === null || raw === undefined || raw === '') {
    return <span className="text-slate-400 font-medium">—</span>;
  }
  if (col.key === 'invoice_number' && typeof row?.public_token === 'string') {
    return (
      <a
        href={`/portal/invoice/${row.public_token}`}
        target="_blank"
        rel="noopener noreferrer"
        title="Open Printable & Signed Invoice"
        className="font-mono text-xs font-bold text-indigo-700 hover:text-indigo-900 hover:underline inline-flex items-center gap-1 group/inv"
      >
        <span>{String(raw)}</span>
        <ExternalLink className="w-3 h-3 text-indigo-400 group-hover/inv:text-indigo-600" />
      </a>
    );
  }
  switch (col.format) {
    case 'currency':
      return (
        <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
          {formatCurrency(Number(raw))}
        </span>
      );
    case 'number':
      return (
        <span className="font-mono text-xs tabular-nums text-slate-900 font-medium">
          {Number(raw).toLocaleString()}
        </span>
      );
    case 'mono':
    case 'date':
      return (
        <span className="font-mono text-xs text-slate-700 whitespace-nowrap font-medium">
          {String(raw)}
        </span>
      );
    case 'status':
      return <BizStatusBadge value={String(raw)} />;
    default:
      return <span className="text-sm text-slate-900 font-medium">{String(raw)}</span>;
  }
}

export function BizModuleView({ moduleKey, userRole, companyName, onDataMutated, initialEntityKey }: BizModuleViewProps) {
  const mod = getModuleDefinition(moduleKey);
  const presentation = WORKSPACE_PRESENTATION[moduleKey as keyof typeof WORKSPACE_PRESENTATION] || WORKSPACE_PRESENTATION.crm;
  const canDelete = userRole === 'admin' || userRole === 'manager';
  const entities = mod?.entities ?? [];

  const [activeEntityKey, setActiveEntityKey] = useState<string>(entities[0]?.key ?? '');
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [extraOptions, setExtraOptions] = useState<
    Record<string, Array<{ value: string; label: string }>> | undefined
  >(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [dealLayout, setDealLayout] = useState<'table' | 'board'>('board');
  const [recordLayout, setRecordLayout] = useState<'table' | 'cards'>(['hr', 'projects', 'recruitment'].includes(moduleKey) ? 'cards' : 'table');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<Record<string, unknown> | null>(null);
  const [gstInvoice, setGstInvoice] = useState<GSTInvoiceRecord | null>(null);
  const [importing, setImporting] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [fileeModalOpen, setFileeModalOpen] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    if (exportMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [exportMenuOpen]);

  // Support ticket replies drawer state
  const [replyTicket, setReplyTicket] = useState<Record<string, unknown> | null>(null);
  const [replies, setReplies] = useState<TicketReply[]>([]);
  const [replyText, setReplyText] = useState('');
  const [replyLoading, setReplyLoading] = useState(false);

  // CRM Contact Unified Timeline & Quick-Reply drawer state
  const [timelineContact, setTimelineContact] = useState<Record<string, unknown> | null>(null);
  const [contactTimeline, setContactTimeline] = useState<ContactCommunicationItem[]>([]);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [replyProvider, setReplyProvider] = useState<'gmail' | 'outlook'>('gmail');
  const [replySubject, setReplySubject] = useState('');
  const [replyMessageBody, setReplyMessageBody] = useState('');
  const [sendingCommunication, setSendingCommunication] = useState(false);

  useEffect(() => {
    const first = mod?.entities?.find(entity=>entity.key===initialEntityKey)?.key ?? mod?.entities?.[0]?.key ?? '';
    setActiveEntityKey(first);
    setSearchQuery('');
    setRecordLayout(['hr', 'projects', 'recruitment'].includes(moduleKey) ? 'cards' : 'table');
    setNotice(null);
    setReplyTicket(null);
    setTimelineContact(null);
  }, [moduleKey, mod, initialEntityKey]);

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

  const openContactTimeline = async (contact: Record<string, unknown>) => {
    setTimelineContact(contact);
    setTimelineLoading(true);
    setReplySubject(`Follow-up with ${String(contact.full_name ?? '')}`);
    setReplyMessageBody('');
    setError(null);
    try {
      const res = await apiRequest<{
        contact: Record<string, unknown>;
        timeline: ContactCommunicationItem[];
      }>(`/api/crm/contacts/${contact.id}/timeline`);
      setContactTimeline(res.timeline);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setTimelineLoading(false);
    }
  };

  const submitContactCommunication = async (e: FormEvent) => {
    e.preventDefault();
    if (!timelineContact || !replyMessageBody.trim()) return;
    setSendingCommunication(true);
    setError(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        communication: ContactCommunicationItem;
      }>(`/api/crm/contacts/${timelineContact.id}/send`, {
        method: 'POST',
        body: JSON.stringify({
          channel: 'email',
          provider: replyProvider,
          subject: replySubject.trim() || undefined,
          body: replyMessageBody.trim(),
        }),
      });
      setContactTimeline((prev) => [res.communication, ...prev]);
      setReplyMessageBody('');
      setReplySubject('');
      setNotice(
        `Sent ${replyProvider.toUpperCase()} message to ${String(timelineContact.full_name)}`
      );
      onDataMutated();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSendingCommunication(false);
    }
  };

  const handleImportCsv = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !activeEntity) return;

    setError(null);
    setNotice(null);
    setImporting(true);
    try {
      const csvRows = parseCsvDocument(await file.text());
      if (csvRows.length < 2) throw new Error('The CSV file has no records to import.');

      const [headers, ...dataRows] = csvRows;
      const fieldKeys = new Set(activeEntity.fields.map((field) => field.key));
      const headerToField = new Map<string, string | null>();
      const registerHeader = (header: string, fieldKey: string) => {
        const normalized = header.trim().toLowerCase();
        if (!normalized || !fieldKeys.has(fieldKey)) return;
        const existing = headerToField.get(normalized);
        if (existing === undefined) headerToField.set(normalized, fieldKey);
        else if (existing !== fieldKey) headerToField.set(normalized, null);
      };

      activeEntity.fields.forEach((field) => {
        registerHeader(field.key, field.key);
        registerHeader(field.label, field.key);
      });
      activeEntity.columns.forEach((column) => registerHeader(column.label, column.key));

      const isAppExport =
        headers[0]?.trim().toLowerCase() === 'id' &&
        activeEntity.columns.every(
          (column, index) =>
            headers[index + 1]?.trim().toLowerCase() === column.label.trim().toLowerCase(),
        );
      const headerMap = isAppExport
        ? headers.map((header, index) => {
            if (index === 0) return null;
            if (index <= activeEntity.columns.length) {
              const fieldKey = activeEntity.columns[index - 1].key;
              return fieldKeys.has(fieldKey) ? fieldKey : null;
            }
            const normalized = header.trim().toLowerCase();
            if (headerToField.get(normalized) === null) {
              throw new Error(`The CSV header "${header}" matches more than one field.`);
            }
            return headerToField.get(normalized) ?? null;
          })
        : headers.map((header) => {
            const normalized = header.trim().toLowerCase();
            if (normalized === 'id') return null;
            if (headerToField.get(normalized) === null) {
              throw new Error(`The CSV header "${header}" matches more than one field.`);
            }
            return headerToField.get(normalized) ?? null;
          });
      if (!headerMap.some(Boolean)) {
        throw new Error('No CSV headers match the fields for this record type.');
      }
      const mappedFields = headerMap.filter((fieldKey): fieldKey is string => Boolean(fieldKey));
      if (new Set(mappedFields).size !== mappedFields.length) {
        throw new Error('The CSV contains more than one column for the same field.');
      }

      const records = dataRows.map((cells, rowIndex) => {
        const values: Record<string, string> = {};
        headerMap.forEach((fieldKey, columnIndex) => {
          if (fieldKey) values[fieldKey] = cells[columnIndex] ?? '';
        });
        const payload: Record<string, unknown> = {};
        const issues: string[] = [];

        for (const field of activeEntity.fields) {
          const value = values[field.key];
          if (value !== undefined) payload[field.key] = value;
          else if (field.defaultValue !== undefined) payload[field.key] = field.defaultValue;

          const effectiveValue = payload[field.key];
          if (field.required && String(effectiveValue ?? '').trim() === '') {
            issues.push(`${field.label} is required`);
          } else if (
            field.type === 'number' &&
            effectiveValue !== undefined &&
            String(effectiveValue).trim() !== '' &&
            !Number.isFinite(Number(effectiveValue))
          ) {
            issues.push(`${field.label} must be a valid number`);
          }
        }

        return { rowNumber: rowIndex + 2, payload, issues };
      });

      const invalid = records.filter((record) => record.issues.length > 0);
      if (invalid.length) {
        const details = invalid
          .slice(0, 5)
          .map((record) => `Row ${record.rowNumber}: ${record.issues.join(', ')}`)
          .join('; ');
        throw new Error(
          `${invalid.length} CSV row(s) need correction before import. ${details}${
            invalid.length > 5 ? '; …' : ''
          }`,
        );
      }

      if (
        !window.confirm(
          `Import ${records.length} ${activeEntity.singularLabel.toLowerCase()} record(s) from "${file.name}"? New records will be added; CSV IDs are ignored.`,
        )
      ) {
        return;
      }

      const failures: string[] = [];
      let imported = 0;
      for (const record of records) {
        try {
          await apiRequest(`/api/modules/${moduleKey}/${activeEntity.key}`, {
            method: 'POST',
            body: JSON.stringify(record.payload),
          });
          imported += 1;
        } catch (err) {
          failures.push(`Row ${record.rowNumber}: ${(err as Error).message}`);
        }
      }

      if (imported > 0) {
        await fetchRows();
        onDataMutated();
      }
      setNotice(`Imported ${imported} of ${records.length} record(s).`);
      if (failures.length) setError(failures.slice(0, 5).join('; '));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!activeEntity) return;
    setError(null);
    setDownloadingPdf(true);
    try {
      const date = new Date().toISOString().slice(0, 10);
      await downloadTablePdf(
        activeEntity.label,
        activeEntity.columns,
        rows,
        `${moduleKey}-${activeEntity.key}-${date}.pdf`,
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleExportInFormat = async (format: ExportFormat) => {
    if (!activeEntity) return;
    setExportMenuOpen(false);
    setError(null);
    setExportingFormat(format);
    try {
      const date = new Date().toISOString().slice(0, 10);
      await exportTableInFormat(
        format,
        activeEntity.label,
        activeEntity.columns,
        rows,
        `${moduleKey}-${activeEntity.key}-${date}`,
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setExportingFormat(null);
    }
  };

  const openGstInvoice = (row: Record<string, unknown>) => {
    setGstInvoice({
      id: String(row.id),
      invoice_number: String(row.invoice_number ?? ''),
      client_name: String(row.client_name ?? ''),
      net_amount: Number(row.net_amount ?? 0),
      tax_rate_pct: Number(row.tax_rate_pct ?? 0),
      due_date: String(row.due_date ?? ''),
      status: String(row.status ?? ''),
    });
  };

  const handleDownloadInvoice = async (row: Record<string, unknown>, e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    let token = typeof row.public_token === 'string' && row.public_token ? row.public_token : null;
    if (token) {
      window.open(`/portal/invoice/${token}`, '_blank', 'noopener,noreferrer');
      return;
    }
    // For Safari compatibility: open the window reference synchronously before async await
    const popup = window.open('about:blank', '_blank');
    if (row.id) {
      try {
        const res = await apiRequest<{ token: string }>(`/api/invoicing/invoices/${encodeURIComponent(String(row.id))}/share-link`, {
          method: 'POST',
        });
        if (res?.token) {
          token = res.token;
          row.public_token = res.token;
        }
      } catch {
        await fetchRows();
      }
    }
    if (token) {
      if (popup) {
        popup.location.href = `/portal/invoice/${token}`;
      } else {
        window.open(`/portal/invoice/${token}`, '_blank', 'noopener,noreferrer');
      }
    } else {
      if (popup) popup.close();
      openGstInvoice(row);
    }
  };

  if (!mod || !activeEntity) return null;
  const isGstInvoiceEntity = moduleKey === 'finance' && activeEntity.key === 'invoices';
  const moneyColumn = activeEntity.columns.find(column => column.key === 'total_amount') || activeEntity.columns.find(column => column.format === 'currency');
  const statusKey = activeEntity.columns.find(column => column.key === 'status' || column.key === 'stage')?.key;
  const statusValues = statusKey ? Array.from(new Set(rows.map(row => String(row[statusKey] || 'Unspecified')))) : [];
  const moneyTotal = moneyColumn ? rows.reduce((total, row) => total + Number(row[moneyColumn.key] || 0), 0) : 0;

  return (
    <div className="cs-records space-y-6">
      <WorkspaceHeading eyebrow="Business tools" title={presentation.title} description={presentation.description} icon={presentation.icon} actions={<button type="button" className="cs-button primary" onClick={() => { setEditingRecord(null); setModalOpen(true); }}><Plus size={16} /> Add {activeEntity.singularLabel.toLowerCase()}</button>} />
      <div className="workspace-record-actions">
        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <input
            ref={importInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => void handleImportCsv(event)}
            className="hidden"
            aria-label={`Import ${activeEntity.label} from CSV`}
          />
          <details className="workspace-actions-menu"><summary>Import & export <ChevronDown size={14} /></summary><div>          {moduleKey === 'finance' && (
            <>
              <a
                href="/api/finance/accounting/export?format=xero"
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-blue-200 bg-blue-50/50 hover:bg-blue-100/60 text-blue-900 text-xs font-semibold transition-colors whitespace-nowrap shadow-2xs"
                title="Australian Tax Invoice Ledger (Xero CSV format)"
              >
                <Download className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                <span>Xero Ledger</span>
              </a>
              <a
                href="/api/finance/accounting/export?format=myob"
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-purple-200 bg-purple-50/50 hover:bg-purple-100/60 text-purple-900 text-xs font-semibold transition-colors whitespace-nowrap shadow-2xs"
                title="Australian General Journal Ledger (MYOB JSON format)"
              >
                <Download className="w-3.5 h-3.5 text-purple-700" aria-hidden="true" />
                <span>MYOB Ledger</span>
              </a>
            </>
          )}
          <a
            href={`/api/modules/${moduleKey}/${activeEntity.key}/export`}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shadow-2xs"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </a>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            disabled={importing}
            title="Import an app-exported CSV as new records"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shadow-2xs"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{importing ? 'Importing…' : 'Import CSV'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleDownloadPdf()}
            disabled={downloadingPdf || loading}
            title="Download the displayed records as a High-Resolution PDF"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shadow-2xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{downloadingPdf ? 'Preparing PDF…' : 'Download PDF'}</span>
          </button>

          {/* Export Format Dropdown Menu */}
          <div className="relative inline-block text-left" ref={exportMenuRef}>
            <button
              type="button"
              onClick={() => setExportMenuOpen((prev) => !prev)}
              disabled={loading || rows.length === 0}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shadow-2xs cursor-pointer"
              title="Download table in 8 enterprise formats (High-Res PDF, Excel, Word, CSV, JSON, HTML, Markdown, SQL)"
            >
              <Download className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
              <span>{exportingFormat ? `Exporting…` : 'Export Format ▾'}</span>
            </button>

            {exportMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-60 rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 z-40 text-xs divide-y divide-slate-100">
                <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Download Table ({rows.length} records)
                </div>
                <div className="py-1">
                  <button
                    type="button"
                    onClick={() => void handleExportInFormat('pdf')}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center justify-between text-slate-800 hover:text-slate-950 font-medium cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-red-500" />
                      <span>High-Res PDF Report</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 font-bold">.pdf · 300 DPI</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportInFormat('excel')}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center justify-between text-slate-800 hover:text-slate-950 font-medium cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-600" />
                      <span>Excel Spreadsheet</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 font-bold">.xls</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportInFormat('word')}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center justify-between text-slate-800 hover:text-slate-950 font-medium cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-blue-600" />
                      <span>Word Document</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 font-bold">.doc</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportInFormat('csv')}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center justify-between text-slate-800 hover:text-slate-950 font-medium cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-sky-600" />
                      <span>CSV Spreadsheet</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 font-bold">.csv</span>
                  </button>
                </div>
                <div className="py-1">
                  <button
                    type="button"
                    onClick={() => void handleExportInFormat('json')}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center justify-between text-slate-800 hover:text-slate-950 font-medium cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-amber-500" />
                      <span>Structured JSON Data</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 font-bold">.json</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportInFormat('html')}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center justify-between text-slate-800 hover:text-slate-950 font-medium cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-purple-500" />
                      <span>Printable HTML Report</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 font-bold">.html</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportInFormat('md')}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center justify-between text-slate-800 hover:text-slate-950 font-medium cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-slate-600" />
                      <span>Markdown Table</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 font-bold">.md</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportInFormat('sql')}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center justify-between text-slate-800 hover:text-slate-950 font-medium cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-teal-600" />
                      <span>SQL INSERT Script</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 font-bold">.sql</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFileeModalOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-sky-300 bg-sky-50/70 hover:bg-sky-100/80 text-sky-900 text-xs font-semibold transition-colors whitespace-nowrap shadow-2xs cursor-pointer"
            title={`Smart data importer and format studio for ${activeEntity.label}`}
          >
            <Sparkles className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
            <span>Smart Import</span>
          </button>
</div></details>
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

      <div className="workspace-record-summary"><div><span>Visible records</span><strong>{loading ? '—' : rows.length}</strong><small>{activeEntity.label}{searchQuery ? ' · Search results' : ''}</small></div><div><span>{moneyColumn ? `${moneyColumn.label} · visible total` : 'Record fields'}</span><strong>{loading ? '—' : moneyColumn ? formatCurrency(moneyTotal, true) : activeEntity.columns.length}</strong><small>{moneyColumn ? 'Based on the current results' : 'Shared business context'}</small></div><div><span>{statusKey ? 'Status overview' : 'Workspace access'}</span><strong className="capitalize">{statusKey ? statusValues.length : userRole.replaceAll('_', ' ')}</strong><small>{statusKey ? statusValues.slice(0, 3).join(' · ') || 'No records yet' : canDelete ? 'Create, edit and manage records' : 'Create and update records'}</small></div></div>
      {/* Sub-Entity Tabs & Search Toolbar */}
      <div className="workspace-record-toolbar">
        {entities.length > 1 ? (
          <div
            role="tablist"
            aria-label={`${mod.label} views`}
            className="flex flex-wrap items-center gap-1 p-1 bg-white/80 backdrop-blur-md rounded-xl border border-purple-100/60 shadow-xs"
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
                  className={`px-3 py-1.5 text-xs rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 text-white font-bold shadow-xs'
                      : 'text-slate-600 hover:text-purple-950 hover:bg-purple-50/50 font-semibold'
                  }`}
                >
                  {ent.label}
                </button>
              );
            })}
          </div>
        ) : (
          <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-300">
            {activeEntity.label} · {rows.length} {rows.length === 1 ? 'record' : 'records'}
          </span>
        )}

        <div className="relative w-full sm:w-72">
          <Search
            className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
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
            className="w-full h-9 pl-9 pr-8 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 placeholder:text-slate-500 transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900 p-0.5"
              aria-label="Clear filter"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {moduleKey === 'crm' && activeEntity.key === 'deals' && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-slate-500">{rows.length} opportunities · {formatCurrency(rows.reduce((total, row) => total + Number(row.value || 0), 0))} pipeline value</p>
          <div className="inline-flex p-1 rounded-lg border border-slate-200 bg-white" role="group" aria-label="Pipeline layout">
            {(['board', 'table'] as const).map(layout => <button key={layout} type="button" aria-pressed={dealLayout === layout} onClick={() => setDealLayout(layout)} className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize ${dealLayout === layout ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500 hover:bg-slate-50'}`}>{layout} view</button>)}
          </div>
        </div>
      )}
      {!(moduleKey === 'crm' && activeEntity.key === 'deals') && <div className="workspace-record-viewbar"><span>{activeEntity.label} <b>{rows.length}</b></span><div role="group" aria-label="Record layout">{(['table', 'cards'] as const).map(layout => <button key={layout} type="button" aria-pressed={recordLayout === layout} className={recordLayout === layout ? 'active' : ''} onClick={() => setRecordLayout(layout)}>{layout === 'table' ? 'List view' : 'Card view'}</button>)}</div></div>}
      {/* Data Table / Empty / Loading */}
      <section className="ep-card overflow-hidden bg-white border border-slate-300 shadow-xs" aria-label={activeEntity.label}>
        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="py-16 px-6 text-center max-w-md mx-auto">
            <div className="w-12 h-12 rounded-full bg-sky-100 text-[#0284C7] flex items-center justify-center mx-auto mb-3">
              <Search className="w-6 h-6" />
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              No {activeEntity.label.toLowerCase()} found
            </h2>
            <p className="text-xs text-slate-700 font-medium mt-1.5 leading-relaxed">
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
              className="mt-4 inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs font-semibold shadow-xs hover:shadow-md transition-all cursor-pointer"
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
        ) : moduleKey === 'crm' && activeEntity.key === 'deals' && dealLayout === 'board' ? (
          <div className="cs-deal-board" aria-label="Sales pipeline board">
            {Array.from(new Set(['Lead', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost', ...rows.map(row => String(row.stage || 'Lead'))])).map(stage => {
              const deals = rows.filter(row => String(row.stage || 'Lead') === stage);
              return <section className="cs-deal-column" key={stage} aria-label={`${stage} deals`}>
                <header><span className={`cs-stage-dot ${stage === 'Won' ? 'won' : stage === 'Lost' ? 'lost' : ''}`} /><h2>{stage}</h2><span>{deals.length}</span></header>
                <p className="cs-stage-total">{formatCurrency(deals.reduce((total, row) => total + Number(row.value || 0), 0))}</p>
                {deals.map(row => <button type="button" key={String(row.id)} className="cs-deal-card" onClick={() => { setEditingRecord(row); setModalOpen(true); }} aria-label={`Open deal ${row.title}`}>
                  <span className="cs-deal-account">{String(row.account_name || 'No account')}</span>
                  <strong>{String(row.title)}</strong><span className="cs-deal-value">{formatCurrency(Number(row.value || 0))}</span>
                  <span className="cs-deal-footer"><span>{String(row.owner_name || 'Unassigned')}</span><span>{String(row.close_date || '')}</span></span>
                </button>)}
                {!deals.length && <p className="cs-stage-empty">No deals in this stage</p>}
              </section>;
            })}
          </div>
        ) : recordLayout === 'cards' && !(moduleKey === 'crm' && activeEntity.key === 'deals') ? (
          <div className={`workspace-record-grid department-${moduleKey}`}>
            {rows.map(row => <article className="workspace-record-card" key={String(row.id)}><div className="workspace-record-card-title"><span className="workspace-record-avatar">{String(row[activeEntity.columns[0]?.key] || 'R').slice(0, 2).toUpperCase()}</span><div><h2>{String(row[activeEntity.columns[0]?.key] || activeEntity.singularLabel)}</h2><small>{activeEntity.singularLabel}</small></div>{activeEntity.allowEdit && <button type="button" aria-label={`Edit ${row[activeEntity.columns[0]?.key]}`} onClick={() => { setEditingRecord(row); setModalOpen(true); }}><Pencil size={15} /></button>}</div><dl>{activeEntity.columns.slice(1, 5).map(col => <div key={col.key}><dt>{col.label}</dt><dd>{formatCellValue(col, row[col.key], row)}</dd></div>)}</dl></article>)}
          </div>
        ) : (
          <>
            {/* Desktop Table with Sticky Header */}
            <div className="hidden md:block overflow-x-auto max-h-[640px]">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-100 shadow-2xs">
                  <tr className="border-b-2 border-slate-300">
                    {activeEntity.columns.map((col) => (
                      <th
                        key={col.key}
                        className={`py-3 px-4 font-mono text-[11px] font-bold text-slate-900 uppercase tracking-wider ${
                          col.align === 'right' ? 'text-right' : ''
                        }`}
                      >
                        {col.label}
                      </th>
                    ))}
                    <th className="py-3 px-4 font-mono text-[11px] font-bold text-slate-900 uppercase tracking-wider text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {rows.map((row) => {
                    const rowId = String(row.id);
                    const isCandidate = moduleKey === 'recruitment' && activeEntity.key === 'candidates';
                    const isTicket = moduleKey === 'support' && activeEntity.key === 'tickets';
                    const isCrmContact = moduleKey === 'crm' && activeEntity.key === 'contacts';

                    return (
                      <tr key={rowId} className="min-h-[44px] hover:bg-blue-50/50 transition-colors group">
                        {activeEntity.columns.map((col) => (
                          <td
                            key={col.key}
                            className={`py-3 px-4 ${col.align === 'right' ? 'text-right' : ''}`}
                          >
                            {formatCellValue(col, row[col.key], row)}
                          </td>
                        ))}
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {isCrmContact && (
                              <button
                                type="button"
                                onClick={() => void openContactTimeline(row)}
                                aria-label={`Timeline & Reply for ${row.full_name}`}
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-sky-300 bg-sky-50/80 hover:bg-sky-100 text-xs font-semibold text-sky-900 shadow-2xs cursor-pointer"
                              >
                                <MessageSquare className="w-3.5 h-3.5 text-[#0284C7]" aria-hidden="true" />
                                <span>Timeline &amp; Reply</span>
                              </button>
                            )}
                            {isCandidate && row.stage !== 'Hired' && (
                              <button
                                type="button"
                                onClick={() => handleMarkHired(row)}
                                aria-label={`Mark ${row.full_name} Hired`}
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-xs"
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
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 shadow-2xs"
                              >
                                <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Replies</span>
                              </button>
                            )}
                            {isGstInvoiceEntity && (
                              <button
                                type="button"
                                onClick={() => openGstInvoice(row)}
                                aria-label={`Create GST invoice for ${row.invoice_number}`}
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-sky-950 shadow-2xs"
                              >
                                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>GST invoice</span>
                              </button>
                            )}
                            {moduleKey === 'finance' && activeEntityKey === 'invoices' && (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={(e) => void handleDownloadInvoice(row, e)}
                                  aria-label={`Download Invoice ${String(row.invoice_number ?? '')}`}
                                  title="Download / Print Official Signed Invoice PDF"
                                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-bold text-indigo-700 shadow-2xs transition-colors cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                                  <span>Download</span>
                                </button>
                                {typeof row.public_token === 'string' && Boolean(row.public_token) && (
                                  <a
                                    href={`/api/portal/invoices/${row.public_token}/ubl`}
                                    download={`${String(row.invoice_number ?? 'invoice')}-peppol.xml`}
                                    aria-label={`Download Peppol XML for ${String(row.invoice_number ?? '')}`}
                                    title="Download Peppol UBL 2.1 E-Invoice XML"
                                    className="inline-flex items-center gap-1 h-8 px-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-colors"
                                  >
                                    <FileText className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                                    <span>XML</span>
                                  </a>
                                )}
                              </div>
                            )}
                            {activeEntity.allowEdit && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingRecord(row);
                                  setModalOpen(true);
                                }}
                                aria-label={`Edit ${row.title ?? row.full_name ?? row.name ?? row.invoice_number ?? row.sku ?? rowId}`}
                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 hover:text-slate-950 shadow-2xs"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                            {activeEntity.allowDelete && canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDelete(rowId)}
                                aria-label={`Delete ${row.title ?? row.full_name ?? row.name ?? row.invoice_number ?? row.sku ?? rowId}`}
                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 hover:text-red-900 shadow-2xs"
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
            <div className="md:hidden divide-y divide-slate-200">
              {rows.map((row) => {
                const rowId = String(row.id);
                const primaryCol = activeEntity.columns[0];
                const isCandidate = moduleKey === 'recruitment' && activeEntity.key === 'candidates';
                const isTicket = moduleKey === 'support' && activeEntity.key === 'tickets';
                const isCrmContact = moduleKey === 'crm' && activeEntity.key === 'contacts';

                return (
                  <div key={rowId} className="p-4 space-y-2.5 bg-white">
                    <div className="flex items-start justify-between gap-3">
                      <div className="font-bold text-sm text-slate-950">
                        {String(row[primaryCol.key] ?? rowId)}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isCrmContact && (
                          <button
                            type="button"
                            onClick={() => void openContactTimeline(row)}
                            className="h-8 px-2.5 rounded-lg border border-sky-300 bg-sky-50 text-xs font-semibold text-sky-900"
                          >
                            Timeline &amp; Reply
                          </button>
                        )}
                        {isCandidate && row.stage !== 'Hired' && (
                          <button
                            type="button"
                            onClick={() => handleMarkHired(row)}
                            className="h-8 px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                          >
                            Hire
                          </button>
                        )}
                        {isTicket && (
                          <button
                            type="button"
                            onClick={() => openTicketReplies(row)}
                            className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                          >
                            Replies
                          </button>
                        )}
                        {isGstInvoiceEntity && (
                          <button
                            type="button"
                            onClick={() => openGstInvoice(row)}
                            aria-label={`Create GST invoice for ${row.invoice_number}`}
                            className="inline-flex items-center gap-1 h-8 rounded-lg border border-sky-300 bg-sky-50 px-2.5 text-xs font-semibold text-sky-950 hover:bg-sky-100 transition-colors shadow-2xs cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>GST</span>
                          </button>
                        )}
                        {moduleKey === 'finance' && activeEntityKey === 'invoices' && (
                          <button
                            type="button"
                            onClick={(e) => void handleDownloadInvoice(row, e)}
                            aria-label={`Download Invoice ${String(row.invoice_number ?? '')}`}
                            title="Download / Print Official Signed Invoice PDF"
                            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-bold text-indigo-700 shadow-2xs transition-colors cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                            <span>Download</span>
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
                            className="w-8 h-8 rounded-lg border border-slate-300 flex items-center justify-center text-slate-800"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {activeEntity.columns.slice(1).map((col) => (
                        <div key={col.key}>
                          <span className="block font-mono text-[11px] font-bold text-slate-700">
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

      <GSTInvoiceWorkspace
        open={Boolean(gstInvoice)}
        invoice={gstInvoice}
        companyName={companyName}
        isAdmin={userRole === 'admin'}
        onClose={() => setGstInvoice(null)}
        onSaved={() => {
          void fetchRows();
          onDataMutated();
        }}
      />

      <FileeImportModal
        isOpen={fileeModalOpen}
        onClose={() => setFileeModalOpen(false)}
        moduleKey={moduleKey}
        entityKey={activeEntity.key}
        entityLabel={activeEntity.label}
        onImported={async (count) => {
          setNotice(`Successfully imported ${count} ${activeEntity.label} records via Smart Auto-Mapper.`);
          await fetchRows();
          onDataMutated();
        }}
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
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setReplyTicket(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md bg-white h-full ep-modal flex flex-col shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div>
                <span className="font-mono text-xs font-bold text-sky-800">
                  {String(replyTicket.ticket_code)} · {String(replyTicket.customer_name)}
                </span>
                <h2 id="ticket-drawer-title" className="font-display text-lg font-bold text-slate-900 mt-1">
                  {String(replyTicket.subject)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setReplyTicket(null)}
                aria-label="Close ticket thread"
                className="p-1.5 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {replyLoading ? (
                <div className="h-20 bg-slate-100 rounded-lg animate-pulse" />
              ) : replies.length === 0 ? (
                <p className="text-xs text-slate-700 font-medium">No replies posted yet. Add the first update below.</p>
              ) : (
                replies.map((rep) => (
                  <div key={rep.id} className="p-3.5 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-bold text-slate-900">{rep.author_name}</span>
                      <span className="font-mono text-[11px] text-slate-600 font-medium">{rep.created_at}</span>
                    </div>
                    <p className="text-xs text-slate-900 leading-relaxed font-medium">{rep.body}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={submitTicketReply} className="p-4 border-t border-slate-200 space-y-2.5 bg-slate-50">
              <label htmlFor="ticket-reply-input" className="sr-only">
                Reply message
              </label>
              <textarea
                id="ticket-reply-input"
                rows={3}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write an update"
                className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs font-semibold shadow-xs hover:shadow-md cursor-pointer"
                >
                  Post reply
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CRM Contact Unified Communication Timeline & Quick-Reply Drawer */}
      {timelineContact && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="contact-timeline-drawer-title"
        >
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs"
            onClick={() => setTimelineContact(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg bg-white h-full ep-modal flex flex-col shadow-2xl border-l border-slate-300">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-3">
              <div>
                <span className="font-mono text-[11px] font-bold text-[#0284C7] uppercase tracking-wider">
                  Unified Communication Timeline · {String(timelineContact.account_name ?? '')}
                </span>
                <h2
                  id="contact-timeline-drawer-title"
                  className="font-display text-lg font-bold text-slate-900 mt-0.5"
                >
                  {String(timelineContact.full_name ?? '')}
                </h2>
                <div className="flex flex-wrap items-center gap-3 mt-1 font-mono text-xs text-slate-600 font-medium">
                  <span>{String(timelineContact.email ?? '')}</span>
                  {timelineContact.phone ? <span>· {String(timelineContact.phone)}</span> : null}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTimelineContact(null)}
                aria-label="Close contact timeline"
                className="p-1.5 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-white">
              {timelineLoading ? (
                <div className="space-y-3">
                  <div className="h-20 bg-slate-100 rounded-lg animate-pulse" />
                  <div className="h-20 bg-slate-100 rounded-lg animate-pulse" />
                </div>
              ) : contactTimeline.length === 0 ? (
                <div className="p-6 text-center rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-700 font-medium">
                  No email messages recorded for this contact yet. Send the first quick reply below.
                </div>
              ) : (
                contactTimeline.map((item) => {
                  const isInbound = item.direction === 'inbound';
                  const channelLabel = `EMAIL · ${(item.provider || 'GMAIL').toUpperCase()}`;
                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 rounded-xl border space-y-1.5 ${
                        isInbound
                          ? 'bg-slate-50 border-slate-200'
                          : 'bg-sky-50/50 border-sky-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded font-bold border bg-sky-50 text-sky-800 border-sky-200">
                            {channelLabel}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded font-semibold ${
                              isInbound
                                ? 'bg-slate-200/80 text-slate-800'
                                : 'bg-[#0F2A4A] text-white'
                            }`}
                          >
                            {isInbound ? 'Inbound' : 'Outbound'}
                          </span>
                          <span className="text-slate-500 uppercase">{item.status}</span>
                        </div>
                        <span className="text-slate-600">
                          {String(item.sentAt || item.occurredAt || '').slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>

                      {item.subject && (
                        <div className="text-xs font-bold text-slate-900">{item.subject}</div>
                      )}
                      <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap font-medium">
                        {item.body}
                      </p>
                      <div className="text-[11px] font-mono text-slate-500 pt-1">
                        {item.sender} → {item.recipient}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Quick-Reply Composer */}
            <form
              onSubmit={submitContactCommunication}
              className="p-4 border-t border-slate-200 bg-slate-50 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Mail className="w-4 h-4 text-sky-700" />
                  <span>Send Direct Email</span>
                </div>

                <select
                  aria-label="Email provider"
                  value={replyProvider}
                  onChange={(e) => setReplyProvider(e.target.value as 'gmail' | 'outlook')}
                  className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                >
                  <option value="gmail">Gmail API</option>
                  <option value="outlook">Microsoft Graph Outlook</option>
                </select>
              </div>

              <div>
                <label htmlFor="contact-reply-subject" className="sr-only">
                  Email Subject
                </label>
                <input
                  id="contact-reply-subject"
                  type="text"
                  value={replySubject}
                  onChange={(e) => setReplySubject(e.target.value)}
                  placeholder="Subject line..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label htmlFor="contact-reply-body" className="sr-only">
                  Message body
                </label>
                <textarea
                  id="contact-reply-body"
                  rows={3}
                  required
                  value={replyMessageBody}
                  onChange={(e) => setReplyMessageBody(e.target.value)}
                  placeholder={`Write email to ${String(timelineContact.email)}...`}
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={sendingCommunication || !replyMessageBody.trim()}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-xs font-semibold shadow-xs cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sendingCommunication ? 'Sending…' : 'Send Message'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
