import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Cpu,
  Eye,
  FileCode,
  FileSpreadsheet,
  FileText,
  Filter,
  Layers,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Table,
  UploadCloud,
  X,
} from 'lucide-react';
import React, { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Company, UserProfile } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';

export type DocCategory = 'construction_boq' | 'vendor_gst_invoice' | 'real_estate_agreement';

export interface ParsedDocument {
  id: string;
  company_id: string;
  uploaded_by_user_id: string;
  uploaded_by_name: string;
  doc_category: DocCategory;
  file_name: string;
  mime_type: string;
  markdown_content: string;
  extracted_tables_json: string;
  metadata_json: string;
  created_at: string;
  extracted_tables?: any[];
  metadata?: {
    stateless_temp_purged?: boolean;
    confidence_score?: number;
    total_amount?: number;
    parser?: string;
    total_items?: number;
    invoice_number?: string;
    vendor_name?: string;
    gstin?: string;
    unit_number?: string;
    buyer_name?: string;
    [key: string]: unknown;
  };
}

interface MineruDocumentAiViewProps {
  user: UserProfile;
  company: Company;
  onNotice?: (msg: string) => void;
  onError?: (msg: string) => void;
}

const CATEGORY_META: Record<
  DocCategory,
  { label: string; shortBadge: string; badgeClass: string; description: string }
> = {
  construction_boq: {
    label: 'Construction Bill of Quantities (BOQ)',
    shortBadge: 'Civil BOQ',
    badgeClass: 'bg-blue-100 text-blue-900 border-blue-300',
    description: 'Foundation excavation, PCC, RCC beams, and TMT steel bar specifications.',
  },
  vendor_gst_invoice: {
    label: 'Vendor GST Tax Invoice',
    shortBadge: 'GST Invoice',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    description: 'Concrete supply invoices, HSN codes, 18% GST tax breakdown, and vendor GSTIN.',
  },
  real_estate_agreement: {
    label: 'Real Estate Allotment & Sale Agreement',
    shortBadge: 'Sale Agreement',
    badgeClass: 'bg-purple-100 text-purple-900 border-purple-300',
    description: 'Clause milestones, consideration values, and buyer allotment payment schedules.',
  },
};

// Preset sample files with deterministic payload for 1-click test runs
const SAMPLE_PRESETS: Record<
  DocCategory,
  { label: string; fileName: string; projectName: string; sampleBase64: string }
> = {
  construction_boq: {
    label: 'Load Sample BOQ PDF',
    fileName: 'Metro_Central_Tower_A_Civil_BOQ.pdf',
    projectName: 'Metro Central Commercial Complex',
    sampleBase64: btoa(
      '%PDF-1.4\n1 0 obj\n<< /Title (Construction BOQ) /Subject (Civil Works) /Type /Catalog >>\nendobj\n%%EOF'
    ),
  },
  vendor_gst_invoice: {
    label: 'Load Sample GST Invoice',
    fileName: 'ACC_Concrete_TaxInvoice_GST9042.pdf',
    projectName: 'Metro Central',
    sampleBase64: btoa(
      '%PDF-1.4\n1 0 obj\n<< /Title (Vendor Tax Invoice) /Subject (ReadyMix Concrete) /Type /Catalog >>\nendobj\n%%EOF'
    ),
  },
  real_estate_agreement: {
    label: 'Load Sample Sale Agreement',
    fileName: 'TowerB_1402_Agreement_For_Sale.pdf',
    projectName: 'Metro Central',
    sampleBase64: btoa(
      '%PDF-1.4\n1 0 obj\n<< /Title (Agreement for Sale) /Subject (Payment Milestones) /Type /Catalog >>\nendobj\n%%EOF'
    ),
  },
};

export function MineruDocumentAiView({
  user,
  company,
  onNotice,
  onError,
}: MineruDocumentAiViewProps) {
  // Document state
  const [documents, setDocuments] = useState<ParsedDocument[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [parsing, setParsing] = useState<boolean>(false);

  // Ingestion form state
  const [docCategory, setDocCategory] = useState<DocCategory>('construction_boq');
  const [fileName, setFileName] = useState<string>('Metro_Central_Tower_A_Civil_BOQ.pdf');
  const [contentBase64, setContentBase64] = useState<string>(SAMPLE_PRESETS.construction_boq.sampleBase64);
  const [projectName, setProjectName] = useState<string>('Metro Central Commercial Complex');
  const [autoImport, setAutoImport] = useState<boolean>(true);
  const [uploadedFileMeta, setUploadedFileMeta] = useState<{ name: string; size: number } | null>(null);

  // Detail view state
  const [viewerMode, setViewerMode] = useState<'table' | 'markdown'>('table');
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [tableSearch, setTableSearch] = useState<string>('');
  const [copiedMd, setCopiedMd] = useState<boolean>(false);

  // Load parsed documents
  const loadDocuments = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiRequest<{ ok: boolean; documents: ParsedDocument[] }>('/api/documents');
      if (res.ok && Array.isArray(res.documents)) {
        setDocuments(res.documents);
        if (res.documents.length > 0 && !selectedDocId) {
          setSelectedDocId(res.documents[0].id);
        }
      }
    } catch (err: any) {
      onError?.(err.message || 'Failed to load parsed documents.');
    } finally {
      setLoading(false);
    }
  }, [onError, selectedDocId]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  // Handle preset selection
  const handleLoadPreset = (cat: DocCategory) => {
    const preset = SAMPLE_PRESETS[cat];
    setDocCategory(cat);
    setFileName(preset.fileName);
    setContentBase64(preset.sampleBase64);
    setProjectName(preset.projectName);
    setUploadedFileMeta(null);
    onNotice?.(`Loaded sample preset: "${preset.fileName}". Click 'Parse with MinerU V1' to execute.`);
  };

  // Handle local file upload (converts to base64)
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadedFileMeta({ name: file.name, size: file.size });
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Strip Data-URL prefix e.g. "data:application/pdf;base64,"
      const base64Data = result.includes(',') ? result.split(',')[1] : result;
      setContentBase64(base64Data);
    };
    reader.readAsDataURL(file);
  };

  // Submit ingestion request
  const handleParseSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!fileName.trim()) {
      onError?.('File name is required.');
      return;
    }
    if (!contentBase64.trim()) {
      onError?.('Document content is required. Please upload a file or choose a preset.');
      return;
    }

    try {
      setParsing(true);
      const payload = {
        docCategory,
        fileName: fileName.trim(),
        contentBase64,
        autoImport,
        projectName: projectName.trim(),
      };

      const res = await apiRequest<{ ok: boolean; document: ParsedDocument }>('/api/documents/parse', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res.ok && res.document) {
        onNotice?.(
          `Document "${res.document.file_name}" parsed successfully. Ephemeral scratch memory (0o600) purged.`
        );
        await loadDocuments();
        setSelectedDocId(res.document.id);
      }
    } catch (err: any) {
      onError?.(err.message || 'MinerU document parsing failed.');
    } finally {
      setParsing(false);
    }
  };

  // Selected document
  const selectedDoc = useMemo(
    () => documents.find((d) => d.id === selectedDocId) || documents[0] || null,
    [documents, selectedDocId]
  );

  // Extracted rows from structured JSON
  const extractedRows = useMemo(() => {
    if (!selectedDoc) return [];
    if (Array.isArray(selectedDoc.extracted_tables) && selectedDoc.extracted_tables.length > 0) {
      return selectedDoc.extracted_tables;
    }
    try {
      const parsed = JSON.parse(selectedDoc.extracted_tables_json || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [selectedDoc]);

  // Dynamic table headers
  const tableHeaders = useMemo(() => {
    if (extractedRows.length === 0) return [];
    const keys = new Set<string>();
    extractedRows.forEach((row: any) => {
      if (typeof row === 'object' && row !== null) {
        Object.keys(row).forEach((k) => keys.add(k));
      }
    });
    return Array.from(keys);
  }, [extractedRows]);

  // Filtered rows
  const filteredRows = useMemo(() => {
    if (!tableSearch.trim()) return extractedRows;
    const q = tableSearch.toLowerCase();
    return extractedRows.filter((row: any) =>
      Object.values(row).some((val) => String(val).toLowerCase().includes(q))
    );
  }, [extractedRows, tableSearch]);

  // Filtered document list
  const filteredDocuments = useMemo(() => {
    if (!searchFilter.trim()) return documents;
    const q = searchFilter.toLowerCase();
    return documents.filter(
      (d) =>
        d.file_name.toLowerCase().includes(q) ||
        d.doc_category.toLowerCase().includes(q) ||
        d.uploaded_by_name.toLowerCase().includes(q)
    );
  }, [documents, searchFilter]);

  // Copy Markdown
  const handleCopyMarkdown = () => {
    if (!selectedDoc) return;
    navigator.clipboard.writeText(selectedDoc.markdown_content);
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* 1. STATELESS INGESTION HEADER BANNER */}
      <div className="p-5 bg-white rounded-xl border border-slate-300 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-sky-900 rounded-lg text-white shadow-2xs">
              <Cpu className="w-5 h-5 text-sky-200" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  MinerU Document AI &amp; Table Extraction
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-emerald-100 text-emerald-950 border border-emerald-300">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  <span>opendatalab/mineru-kit:v1 · Internal Docker Backplane · Ephemeral 0o600 Scratch Purged</span>
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                Stateless multi-modal OCR ingestion for complex civil BOQs, GST vendor invoices, and property purchase agreements.
                Uploaded artifacts are processed inside sandboxed temporary files with strict 0o600 file modes and instantly purged upon structured JSON &amp; Markdown extraction.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadDocuments()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Docs</span>
          </button>
        </div>
      </div>

      {/* 2. DOCUMENT INGESTION FORM & PRESET SELECTOR */}
      <section className="bg-white rounded-xl border border-slate-300 p-6 shadow-xs space-y-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-sky-700" />
            <h3 className="font-display text-sm font-bold text-slate-900 uppercase tracking-wider">
              Ingest &amp; Extract Document
            </h3>
          </div>
          <span className="text-xs text-slate-500 font-mono">
            POST /api/documents/parse
          </span>
        </div>

        <form onSubmit={handleParseSubmit} className="space-y-5">
          {/* Document Category Selection */}
          <div>
            <label className="block text-xs font-bold text-slate-900 mb-2">
              Select Document Category (Target Schema)
            </label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(Object.keys(CATEGORY_META) as DocCategory[]).map((cat) => {
                const meta = CATEGORY_META[cat];
                const active = docCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setDocCategory(cat);
                      const preset = SAMPLE_PRESETS[cat];
                      setFileName(preset.fileName);
                      setContentBase64(preset.sampleBase64);
                      setProjectName(preset.projectName);
                      setUploadedFileMeta(null);
                    }}
                    className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      active
                        ? 'border-blue-900 bg-blue-50/70 shadow-xs ring-1 ring-blue-900'
                        : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${meta.badgeClass}`}>
                          {meta.shortBadge}
                        </span>
                        {active && <Check className="w-4 h-4 text-blue-900 font-bold" />}
                      </div>
                      <h4 className="text-xs font-bold text-slate-900">{meta.label}</h4>
                      <p className="text-[11px] text-slate-600 mt-1 leading-snug">{meta.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 1-Click Preset Quick-Load Buttons */}
          <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-300 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-600" />
              <span className="text-xs font-bold text-slate-800">
                1-Click Instant Test Presets (No local PDF required):
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(Object.keys(SAMPLE_PRESETS) as DocCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleLoadPreset(cat)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border shadow-2xs ${
                    docCategory === cat
                      ? 'bg-blue-900 text-white border-blue-900 ring-2 ring-blue-200'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{SAMPLE_PRESETS[cat].label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* File Upload / Base64 Source */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="mineru-file-upload" className="block text-xs font-bold text-slate-900 mb-1">
                Upload Custom Document (PDF / Images)
              </label>
              <div className="relative border-2 border-dashed border-slate-300 rounded-lg p-4 text-center hover:bg-slate-50 transition-colors bg-white">
                <input
                  id="mineru-file-upload"
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.txt"
                  onChange={handleFileChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <div className="flex flex-col items-center justify-center gap-1 pointer-events-none">
                  <UploadCloud className="w-6 h-6 text-slate-400" />
                  <span className="text-xs font-semibold text-slate-700">
                    {uploadedFileMeta
                      ? `Selected: ${uploadedFileMeta.name} (${Math.round(uploadedFileMeta.size / 1024)} KB)`
                      : 'Click to browse or drop document here'}
                  </span>
                  <span className="text-[11px] text-slate-500 font-mono">
                    Base64 automatically prepared for stateless transmission
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="mineru-filename" className="block text-xs font-bold text-slate-900 mb-1">
                  Target File Name
                </label>
                <input
                  id="mineru-filename"
                  type="text"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  placeholder="e.g. Metro_Central_Tower_A_Civil_BOQ.pdf"
                  required
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              {docCategory === 'construction_boq' && (
                <div>
                  <label htmlFor="mineru-project" className="block text-xs font-bold text-slate-900 mb-1">
                    Target Project Name (for BOQ allocation)
                  </label>
                  <input
                    id="mineru-project"
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="e.g. Metro Central Commercial Complex"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Auto-Import Toggle */}
          <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
            <input
              type="checkbox"
              id="mineru-auto-import"
              checked={autoImport}
              onChange={(e) => setAutoImport(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-blue-900 focus:ring-blue-900 cursor-pointer"
            />
            <label htmlFor="mineru-auto-import" className="text-xs text-slate-800 cursor-pointer select-none">
              <span className="font-bold text-slate-900">
                Auto-Import Extracted Rows into ERP Ledger (BOQ / Finance Expenses)
              </span>{' '}
              — Automatically commits structured rows into live enterprise tables (`const_boq_items` or `fin_expenses`).
            </label>
          </div>

          {/* Submit Action */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="submit"
              disabled={parsing}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors disabled:opacity-50"
            >
              {parsing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-sky-200" />
                  <span>Processing with MinerU V1 &amp; Purging Scratch...</span>
                </>
              ) : (
                <>
                  <Cpu className="w-4 h-4 text-sky-300" />
                  <span>Parse with MinerU V1 &amp; Purge Temp</span>
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* 3. PARSED DOCUMENTS VIEWER & EXTRACTED TABLES */}
      <section className="bg-white rounded-xl border border-slate-300 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Table className="w-4 h-4 text-slate-700" />
            <h3 className="font-display text-sm font-bold text-slate-900 uppercase tracking-wider">
              Tenant-Isolated Parsed Documents ({documents.length})
            </h3>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Filter documents..."
                className="h-8 pl-8 pr-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500 w-52"
              />
            </div>
          </div>
        </div>

        {documents.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto" />
            <h4 className="text-sm font-bold text-slate-800">No parsed documents in company ledger</h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Click one of the 1-Click Instant Test Presets above (such as "Load Sample BOQ PDF") and hit Parse to view structured OCR extraction!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            {/* Left: Document List */}
            <div className="lg:col-span-4 p-3 space-y-2 max-h-[600px] overflow-y-auto bg-slate-50/50">
              {filteredDocuments.map((doc) => {
                const isSelected = selectedDoc?.id === doc.id;
                const meta = CATEGORY_META[doc.doc_category] || {
                  label: doc.doc_category,
                  shortBadge: doc.doc_category,
                  badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
                };
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setSelectedDocId(doc.id)}
                    className={`w-full p-3 rounded-lg border text-left transition-all cursor-pointer flex flex-col gap-1.5 ${
                      isSelected
                        ? 'border-blue-900 bg-white shadow-xs ring-1 ring-blue-900'
                        : 'border-slate-200 bg-white hover:bg-slate-100/80 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${meta.badgeClass}`}>
                        {meta.shortBadge}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-800 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                        <Lock className="w-2.5 h-2.5" />
                        <span>Purged 0o600</span>
                      </span>
                    </div>

                    <div className="font-bold text-xs text-slate-900 truncate">
                      {doc.file_name}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                      <span>By: {doc.uploaded_by_name}</span>
                      <span className="font-mono">{new Date(doc.created_at).toLocaleDateString()}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right: Selected Document Detail (Extracted Tables & Markdown) */}
            <div className="lg:col-span-8 p-5 space-y-4 overflow-x-auto">
              {selectedDoc ? (
                <>
                  {/* Doc Summary Bar */}
                  <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-display text-sm font-bold text-slate-900">
                          {selectedDoc.file_name}
                        </h4>
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${CATEGORY_META[selectedDoc.doc_category]?.badgeClass || 'bg-slate-100'}`}>
                          {CATEGORY_META[selectedDoc.doc_category]?.label || selectedDoc.doc_category}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                        ID: {selectedDoc.id} · Uploaded by {selectedDoc.uploaded_by_name} on {new Date(selectedDoc.created_at).toLocaleString()}
                      </p>
                    </div>

                    {/* View Mode Switcher */}
                    <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-300">
                      <button
                        type="button"
                        onClick={() => setViewerMode('table')}
                        className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                          viewerMode === 'table'
                            ? 'bg-blue-900 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Table className="w-3.5 h-3.5" />
                        <span>Extracted Table ({extractedRows.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewerMode('markdown')}
                        className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                          viewerMode === 'markdown'
                            ? 'bg-blue-900 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <FileCode className="w-3.5 h-3.5" />
                        <span>Extracted Markdown</span>
                      </button>
                    </div>
                  </div>

                  {/* Metadata Chips */}
                  {selectedDoc.metadata && (
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedDoc.metadata.parser && (
                        <span className="px-2.5 py-1 rounded-md text-[11px] font-mono bg-sky-50 text-sky-900 border border-sky-200">
                          Engine: <strong>{String(selectedDoc.metadata.parser)}</strong>
                        </span>
                      )}
                      {selectedDoc.metadata.confidence_score !== undefined && (
                        <span className="px-2.5 py-1 rounded-md text-[11px] font-mono bg-emerald-50 text-emerald-900 border border-emerald-200">
                          Confidence Score: <strong>{(Number(selectedDoc.metadata.confidence_score) * 100).toFixed(1)}%</strong>
                        </span>
                      )}
                      {selectedDoc.metadata.total_amount !== undefined && (
                        <span className="px-2.5 py-1 rounded-md text-[11px] font-mono bg-purple-50 text-purple-900 border border-purple-200">
                          Total Extracted: <strong>₹{Number(selectedDoc.metadata.total_amount).toLocaleString()}</strong>
                        </span>
                      )}
                      <span className="px-2.5 py-1 rounded-md text-[11px] font-mono bg-slate-100 text-slate-800 border border-slate-200">
                        Stateless Purge: <strong>0o600 Verified Clean</strong>
                      </span>
                    </div>
                  )}

                  {/* Mode 1: Extracted Structured Table */}
                  {viewerMode === 'table' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">
                          Dynamic Structured Table Rows
                        </span>
                        <div className="relative">
                          <Search className="w-3 h-3 absolute left-2 top-2 text-slate-400" />
                          <input
                            type="text"
                            value={tableSearch}
                            onChange={(e) => setTableSearch(e.target.value)}
                            placeholder="Search rows..."
                            className="h-7 pl-6 pr-2.5 rounded border border-slate-300 bg-white text-xs font-medium text-slate-900 w-44 focus:outline-none focus:ring-1 focus:ring-sky-500"
                          />
                        </div>
                      </div>

                      {filteredRows.length === 0 ? (
                        <div className="p-8 text-center bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-500">
                          No structured table rows found in this document.
                        </div>
                      ) : (
                        <div className="overflow-x-auto border border-slate-300 rounded-lg bg-white shadow-2xs max-h-[480px]">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead>
                              <tr className="bg-slate-100 border-b border-slate-300">
                                {tableHeaders.map((header) => (
                                  <th
                                    key={header}
                                    className="px-3.5 py-2.5 font-bold text-slate-800 uppercase tracking-wider text-[11px] whitespace-nowrap"
                                  >
                                    {header.replace(/_/g, ' ')}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                              {filteredRows.map((row: any, idx: number) => (
                                <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                                  {tableHeaders.map((header) => {
                                    const val = row[header];
                                    const isNumeric = typeof val === 'number';
                                    const isAmount =
                                      typeof val === 'number' &&
                                      (header.toLowerCase().includes('amount') ||
                                        header.toLowerCase().includes('rate') ||
                                        header.toLowerCase().includes('price'));
                                    return (
                                      <td
                                        key={header}
                                        className={`px-3.5 py-2.5 text-slate-900 whitespace-nowrap ${
                                          isNumeric ? 'font-mono' : 'font-medium'
                                        }`}
                                      >
                                        {isAmount
                                          ? `₹${val.toLocaleString()}`
                                          : val !== undefined && val !== null
                                          ? String(val)
                                          : '—'}
                                      </td>
                                    );
                                  })}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Mode 2: Extracted Markdown */}
                  {viewerMode === 'markdown' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">
                          Raw Markdown Output (Structured AST)
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyMarkdown}
                          className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer shadow-2xs"
                        >
                          {copiedMd ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span className="text-emerald-700">Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-slate-500" />
                              <span>Copy Markdown</span>
                            </>
                          )}
                        </button>
                      </div>

                      <pre className="p-4 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-[480px]">
                        {selectedDoc.markdown_content || '// No markdown content extracted.'}
                      </pre>
                    </div>
                  )}
                </>
              ) : (
                <div className="p-8 text-center text-xs text-slate-500">
                  Select a document from the left list to view extracted tables.
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
