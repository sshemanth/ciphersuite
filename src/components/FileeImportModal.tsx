import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Layers,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Table as TableIcon,
  Trash2,
  Upload,
  UploadCloud,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest } from '../utils/apiClient';

// ---------------------------------------------------------------------------
// Types & Props
// ---------------------------------------------------------------------------

export interface FileeImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  moduleKey?: string;
  entityKey: string;
  entityLabel: string;
  onImported: (count: number) => void;
}

export interface TargetFieldDef {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select' | 'textarea';
  required: boolean;
  defaultValue?: string | number;
  options?: string[];
}

export interface CleaningReport {
  totalRowsDetected: number;
  messyCellsRepaired: number;
  autoFilledDefaults: number;
  confidenceScore: number;
  fieldMappingMap: Record<string, string>;
}

export interface ParseMessyResponse {
  ok: boolean;
  entityKey: string;
  targetFields: TargetFieldDef[];
  mappedRows: Array<Record<string, unknown>>;
  cleaningReport: CleaningReport;
}

export interface FileeConversionRoute {
  hops: string[];
  mode: 'direct' | 'multi-hop';
  privacy: 'local-zero-cloud';
}

export interface FileeConvertResponse {
  ok: boolean;
  convertedContent: string;
  mimeType: string;
  outputFileName: string;
  route: FileeConversionRoute;
  stats: {
    bytesIn: number;
    bytesOut: number;
    durationMs: number;
  };
}

// ---------------------------------------------------------------------------
// 9 KnifeLemon/Filee Format Categories (60+ Formats)
// ---------------------------------------------------------------------------

export const FILEE_CATEGORIES = [
  { id: 'spreadsheets', label: 'Spreadsheets & Data', formats: ['csv', 'tsv', 'xlsx', 'xls', 'json', 'yaml', 'xml', 'sql'] },
  { id: 'erp_ledger', label: 'ERP Ledgers', formats: ['erp_auto_fields', 'xero_csv', 'myob_json', 'tally_xml'] },
  { id: 'documents', label: 'Documents', formats: ['pdf', 'docx', 'doc', 'txt', 'md', 'html', 'rtf', 'odt', 'hwp', 'hwpx'] },
  { id: 'images', label: 'Images', formats: ['png', 'jpg', 'jpeg', 'webp', 'avif', 'svg', 'ico', 'bmp', 'heic', 'tiff', 'psd'] },
  { id: 'audio', label: 'Audio', formats: ['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a'] },
  { id: 'video', label: 'Video', formats: ['mp4', 'webm', 'mkv', 'mov', 'avi', 'gif'] },
  { id: 'archives', label: 'Archives', formats: ['zip', 'tar', 'gz', '7z', 'rar'] },
  { id: 'ebooks_fonts', label: 'E-Books & Fonts', formats: ['epub', 'mobi', 'azw3', 'ttf', 'otf', 'woff2'] },
  { id: 'cad_3d', label: 'CAD & 3D', formats: ['dxf', 'dwg', 'obj', 'stl', 'gltf', 'step'] },
] as const;

// 12 Signature Radial Donut Wheel Slices
export const DONUT_SLICES = [
  { format: 'csv', label: 'CSV', color: '#0284C7', desc: 'Tabular Data' },
  { format: 'json', label: 'JSON', color: '#8B5CF6', desc: 'Structured JSON' },
  { format: 'sql', label: 'SQL', color: '#10B981', desc: 'SQL INSERTs' },
  { format: 'md', label: 'MD', color: '#F59E0B', desc: 'Markdown Table' },
  { format: 'html', label: 'HTML', color: '#EC4899', desc: 'HTML Data View' },
  { format: 'xlsx', label: 'XLSX', color: '#059669', desc: 'Excel Sheet' },
  { format: 'pdf', label: 'PDF', color: '#DC2626', desc: 'Document PDF' },
  { format: 'xero_csv', label: 'Xero CSV', color: '#2563EB', desc: 'Tax Invoice Ledger' },
  { format: 'myob_json', label: 'MYOB JSON', color: '#7C3AED', desc: 'General Journal' },
  { format: 'tally_xml', label: 'Tally XML', color: '#D97706', desc: 'Accounting Voucher' },
  { format: 'svg', label: 'SVG', color: '#06B6D4', desc: 'Vector Graphic' },
  { format: 'erp_auto_fields', label: 'ERP Auto', color: '#4F46E5', desc: 'Live DB Fields' },
];

// Context-aware messy text sample generator
const SAMPLE_MESSY_MAP: Record<string, string> = {
  deals: `Client: Apex Logistics | Amount: $145,000.00/- | Stage: won | Close: 15/12/2026 | Owner: Jordan Reed | Title: Enterprise Fleet Expansion
Client: Zenith Health | Value: approx $85,000 | Stage: qualified | Close: 2026-11-30 | Owner: Alex Morgan | Title: Clinical Telemetry System
Client: Horizon Retail | Val: 62,500 USD | Stage: proposal | Close: 10-01-2027 | Owner: Jordan Reed | Title: POS Terminal Upgrades`,

  contacts: `Full Name: Dr. Sarah Vance | Company: Apex Logistics | Email: s.vance@apexlogistics.com | Phone: +1 (555) 019-2834 | Owner: Jordan Reed
Full Name: Marcus Brody | Account: Zenith Health | Email: mbrody@zenith.org | Mobile: 555-014-9981 | Owner: Alex Morgan
Full Name: Elena Rostova | Org: Horizon Retail | Contact: elena@horizon-retail.co | Tel: +1 555 882 1092 | Owner: Jordan Reed`,

  invoices: `Invoice: INV-2026-901 | Client: Nordics Freight AB | Net: $12,450.50 | Tax Rate: 10% | Due: 15/12/2026 | Status: sent
Invoice: INV-2026-902 | Client: Pacific Rim Logistics | Net: €45,000.00 | Tax Rate: 8% | Due: 01/01/2027 | Status: draft
Invoice: INV-2026-903 | Client: Apex Logistics Corp | Net: $88,200.00/- | Tax: 10% | Due: 20-12-2026 | Status: paid`,

  expenses: `Description: AWS Cloud Hosting Oct-2026 | Category: Software | Amount: $ 3,450.75/- | Date: 15/11/2026 | Status: approved
Description: Executive Client Lunch (Apex) | Category: Operations | Amount: $ 284.50 | Date: 12-11-2026 | Status: approved
Description: Delta Flights - Sydney Tech Summit | Category: Travel | Amount: $ 1,850.00 | Date: 08/11/2026 | Status: pending`,

  products: `Item Name,SKU,Category,In Stock,Price,Reorder
"Industrial Sensor X-100",SKU-IND-100,Hardware,"1,250 units","$ 149.99/-",100
Quantum Gateway,,Electronics,450 pcs,approx $899.00,50
Thermal Core Module,SKU-THM-50,Hardware,"2,100","$ 45.50",250`,

  employees: `Full Name: Elena Rostova | Email: e.rostova@ciphersuite.local | Role: Senior Systems Architect | Dept: Engineering | Salary: $165,000 | Hired: 15/03/2024 | Status: active
Full Name: Marcus Chen | Email: m.chen@ciphersuite.local | Role: Lead Sales Representative | Dept: Sales | Salary: $110,000 | Hired: 01/06/2025 | Status: active
Full Name: Aisha Patel | Email: a.patel@ciphersuite.local | Role: Product Specialist | Dept: Operations | Salary: $92,000 | Hired: 10-09-2025 | Status: active`,

  tasks: `Title: Database Migration to SQLite 22.13 | Project: Core Infrastructure | Assignee: Elena Rostova | Priority: high | Due: 2026-12-15 | Status: in_progress
Title: Security Hardening CSRF Review | Project: Compliance 2026 | Assignee: Marcus Chen | Priority: urgent | Due: 30/11/2026 | Status: todo
Title: Update Australian Tax Invoice Templates | Project: Finance Expansion | Assignee: Aisha Patel | Priority: medium | Due: 2026-12-05 | Status: done`,

  tickets: `Code: TKT-9801 | Subject: Invoice calculation mismatch on GST | Customer: Nordics Freight | Assignee: Support Rep | Priority: high | Status: open
Code: TKT-9802 | Subject: Mobile view layout adjustment on floor matrix | Customer: Apex Logistics | Assignee: Tech Lead | Priority: medium | Status: open`,

  re_units: `Project: Grand Meridian | Tower: Tower A | Unit: A-402 | Type: 3BHK | Area: 1,850 sqft | Price: $ 1,450,000/- | Status: Available
Project: Grand Meridian | Tower: Tower B | Unit: B-805 | Type: 4BHK | Area: 2,400 sqft | Price: $ 2,100,000/- | Status: Available
Project: Apex Heights | Tower: West Wing | Unit: W-1201 | Type: Penthouse | Area: 3,600 sqft | Price: $ 3,850,000/- | Status: Available`,

  re_broker_leads: `Lead: David Vance | Email: dvance@invest.com | Phone: +1-555-0144 | Broker: Knight Frank | Project: Grand Meridian | Value: $ 1,450,000 | Comm: 2.5% | Stage: Registered
Lead: Sophia Chang | Email: sophia@changcap.org | Phone: +1-555-0812 | Broker: CBRE | Project: Apex Heights | Value: $ 3,850,000 | Comm: 2.0% | Stage: Site_Visit`,

  re_payment_schedules: `Unit: A-402 | Buyer: David Vance | Milestone: Excavation Complete | Pct: 10% | Amount: $ 145,000 | Due: 15/12/2026 | Status: Demand_Raised
Unit: B-805 | Buyer: Apex Capital LLC | Milestone: Foundation Pouring | Pct: 15% | Amount: $ 315,000 | Due: 01/01/2027 | Status: Pending`,

  re_snag_tickets: `Unit: A-402 | Buyer: David Vance | Category: Electrical | Description: Master bedroom secondary socket loose grounding | Status: Open
Unit: B-805 | Buyer: Apex Capital | Category: Finishing | Description: Balcony tile edge sealant touch-up needed | Status: Open`,

  const_boq_items: `Project: Metro Viaduct Phase 2 | Code: BOQ-CIV-01 | Description: Ready Mix Concrete M30 Grade | Qty: 4,500 CUM | Rate: $ 120.00/CUM
Project: Metro Viaduct Phase 2 | Code: BOQ-CIV-02 | Description: Reinforcement Steel Fe500D | Qty: 250 MT | Rate: $ 850.00/MT
Project: Metro Viaduct Phase 2 | Code: BOQ-CIV-03 | Description: High Tensile Post-Tensioning Strands | Qty: 85 MT | Rate: $ 1,420.00/MT`,

  const_dprs: `Project: Metro Viaduct Phase 2 | Engineer: Site Engineer Ray | Date: 15/11/2026 | Weather: Clear Sunny | Summary: Pier P14 concrete pour completed. Rebar cage placed for P15. | Qty: 45 CUM | Skilled: 14 | Unskilled: 28
Project: Metro Viaduct Phase 2 | Engineer: Site Engineer Ray | Date: 16/11/2026 | Weather: Partly Cloudy | Summary: Pre-stressed girder launching segment 4. | Qty: 2 Segments | Skilled: 18 | Unskilled: 32`,

  const_ra_bills: `Vendor: Premier Civil Contractors | PO: PO-CIVIL-01 | Project: Metro Viaduct Phase 2 | Bill: RA-04 | Description: Pier shaft casting P10-P14 | Measured Qty: 350 CUM | UOM: CUM | Gross: $ 42,000 | Retention: 5%
Vendor: Apex Steel Structures | PO: PO-STEEL-08 | Project: Metro Viaduct Phase 2 | Bill: RA-02 | Description: Fabrication and erection of bridge bearing plates | Measured Qty: 45 MT | UOM: MT | Gross: $ 68,500 | Retention: 5%`,

  const_rfis: `Project: Metro Viaduct Phase 2 | Code: RFI-2026-08 | Drawing: DWG-STR-104 | Rev: Rev-2 | Title: Pier P15 Foundation Rebar Spacing Clarification | Grid: Axis 4B-C
Project: Metro Viaduct Phase 2 | Code: RFI-2026-09 | Drawing: DWG-BEAR-201 | Rev: Rev-0 | Title: Elastomeric Bearing Pad Tolerance Check | Grid: Pier P12 Top`,
};

export function FileeImportModal({
  isOpen,
  onClose,
  moduleKey,
  entityKey,
  entityLabel,
  onImported,
}: FileeImportModalProps) {
  // Tabs: 'import' (Smart Auto-Field Import) | 'donut' (Filee Radial Donut Converter)
  const [activeTab, setActiveTab] = useState<'import' | 'donut'>('import');

  // Tab 1 state: Smart Auto-Field Import
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState('');
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [targetFields, setTargetFields] = useState<TargetFieldDef[]>([]);
  const [mappedRows, setMappedRows] = useState<Array<Record<string, unknown>>>([]);
  const [cleaningReport, setCleaningReport] = useState<CleaningReport | null>(null);
  const [dragOver, setDragOver] = useState(false);

  // Tab 2 state: Radial Donut Converter
  const [donutCategory, setDonutCategory] = useState<string>('spreadsheets');
  const [donutSourceFormat, setDonutSourceFormat] = useState<string>('csv');
  const [donutTargetFormat, setDonutTargetFormat] = useState<string>('json');
  const [donutContent, setDonutContent] = useState<string>('');
  const [donutFileName, setDonutFileName] = useState<string>('ciphersuite_data.csv');
  const [converting, setConverting] = useState(false);
  const [convertResult, setConvertResult] = useState<FileeConvertResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [donutDragOver, setDonutDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const donutFileInputRef = useRef<HTMLInputElement>(null);

  // Reset or initialize when opened
  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setRawText('');
    setFileName('');
    setTargetFields([]);
    setMappedRows([]);
    setCleaningReport(null);
    setConvertResult(null);

    // Seed donut content with current entity sample so users can test immediately
    const sample = SAMPLE_MESSY_MAP[entityKey] || SAMPLE_MESSY_MAP['deals'];
    setDonutContent(sample);
  }, [isOpen, entityKey]);

  // Escape key handler
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  // 1-Click Load Sample Document
  const handleLoadSample = () => {
    setError(null);
    const sample = SAMPLE_MESSY_MAP[entityKey] || SAMPLE_MESSY_MAP['deals'];
    setRawText(sample);
    setFileName(`sample_${entityKey}_messy_notes.txt`);
  };

  // Read dropped or selected file
  const handleFileRead = (file: File, isDonut = false) => {
    setError(null);
    const name = file.name;
    const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : 'txt';

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = String(e.target?.result || '');
      if (isDonut) {
        setDonutFileName(name);
        setDonutSourceFormat(ext);
        setDonutContent(content);
      } else {
        setFileName(name);
        setRawText(content);
      }
    };
    reader.onerror = () => {
      setError('Unable to read the chosen file.');
    };
    reader.readAsText(file);
  };

  // Clean & Map Fields Automatically
  const handleCleanAndMap = async () => {
    if (!rawText.trim()) {
      setError('Please paste messy text or drop a file before cleaning.');
      return;
    }

    setParsing(true);
    setError(null);
    try {
      const res = await apiRequest<ParseMessyResponse>('/api/filee/parse-messy', {
        method: 'POST',
        body: JSON.stringify({
          moduleKey,
          entityKey,
          rawText: rawText.trim(),
          fileName: fileName || `${entityKey}_upload.txt`,
        }),
      });

      setTargetFields(res.targetFields || []);
      setMappedRows(res.mappedRows || []);
      setCleaningReport(res.cleaningReport || null);
    } catch (err) {
      setError((err as Error).message || 'Failed to auto-clean and map fields.');
    } finally {
      setParsing(false);
    }
  };

  // Inline cell editor for preview table
  const handleCellChange = (rowIndex: number, fieldKey: string, value: string) => {
    setMappedRows((prev) => {
      const next = [...prev];
      next[rowIndex] = {
        ...next[rowIndex],
        [fieldKey]: value,
      };
      return next;
    });
  };

  // Delete row from preview table
  const handleDeleteRow = (rowIndex: number) => {
    setMappedRows((prev) => prev.filter((_, idx) => idx !== rowIndex));
  };

  // Execute bulk import into database
  const handleImportAll = async () => {
    if (mappedRows.length === 0) {
      setError('No mapped rows to import.');
      return;
    }

    setImporting(true);
    setError(null);
    try {
      const res = await apiRequest<{ ok: boolean; importedCount: number }>('/api/filee/import', {
        method: 'POST',
        body: JSON.stringify({
          moduleKey,
          entityKey,
          rows: mappedRows,
          autoCommit: true,
        }),
      });

      onImported(res.importedCount);
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Failed to import mapped rows into database.');
    } finally {
      setImporting(false);
    }
  };

  // Execute Filee Radial Donut format conversion
  const handleConvert = async (targetFormatOverride?: string) => {
    const target = targetFormatOverride || donutTargetFormat;
    setConverting(true);
    setError(null);
    setCopied(false);
    try {
      const res = await apiRequest<FileeConvertResponse>('/api/filee/convert', {
        method: 'POST',
        body: JSON.stringify({
          fileName: donutFileName,
          sourceFormat: donutSourceFormat,
          targetFormat: target,
          content: donutContent,
        }),
      });

      setConvertResult(res);
      setDonutTargetFormat(target);
    } catch (err) {
      setError((err as Error).message || 'Conversion failed.');
    } finally {
      setConverting(false);
    }
  };

  // Handle Donut Wheel slice click
  const handleSliceClick = (format: string, e: React.MouseEvent) => {
    setDonutTargetFormat(format);
    // Instant convert on click or Option/Alt click
    void handleConvert(format);
  };

  // Download converted file
  const handleDownloadConverted = () => {
    if (!convertResult) return;
    const blob = new Blob([convertResult.convertedContent], { type: convertResult.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = convertResult.outputFileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Copy converted output to clipboard
  const handleCopyConverted = () => {
    if (!convertResult) return;
    navigator.clipboard.writeText(convertResult.convertedContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="filee-modal-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog Card */}
      <div className="relative z-10 w-full max-w-5xl rounded-2xl ep-modal bg-white border border-slate-300 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-linear-to-r from-slate-50 via-white to-sky-50 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-linear-to-br from-[#0F2A4A] to-[#1E3A8A] flex items-center justify-center text-white shadow-xs shrink-0">
              <Sparkles className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="filee-modal-title" className="font-display text-lg font-bold text-slate-900">
                  Universal Filee Auto-Field Importer
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-sky-100 text-sky-800 border border-sky-200">
                  KnifeLemon/Filee v2.6
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                  100% Local-First
                </span>
              </div>
              <p className="text-xs text-slate-600 font-medium mt-0.5">
                Target Entity: <span className="font-semibold text-slate-900">{entityLabel}</span> ({entityKey})
                {moduleKey && <span className="ml-1 text-slate-500">· Module: {moduleKey}</span>}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selection */}
        <div className="flex items-center border-b border-slate-200 bg-slate-50/80 px-6 shrink-0 gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`py-3 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'import'
                ? 'border-[#0F2A4A] text-[#0F2A4A] bg-white rounded-t-lg shadow-2xs'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/60'
            }`}
          >
            <Wand2 className="w-4 h-4 text-sky-600" />
            <span>Smart Auto-Field Import (Handles Messy / Damaged Docs)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('donut')}
            className={`py-3 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'donut'
                ? 'border-[#0F2A4A] text-[#0F2A4A] bg-white rounded-t-lg shadow-2xs'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/60'
            }`}
          >
            <RotateCw className="w-4 h-4 text-purple-600" />
            <span>Filee Radial &quot;Donut&quot; Converter (9 Categories · 60+ Formats)</span>
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl border border-red-300 bg-red-50 text-xs font-semibold text-red-900 flex items-center gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* ============================================================= */}
          {/* TAB 1: Smart Auto-Field Import                                 */}
          {/* ============================================================= */}
          {activeTab === 'import' && (
            <div className="space-y-6">
              {/* Action Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-sky-50/70 p-3.5 rounded-xl border border-sky-100">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-sky-600 animate-pulse" />
                  <span className="text-xs font-bold text-sky-950">
                    Universal Fuzzy Parser & Cell Normalizer
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleLoadSample}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-sky-200 hover:bg-sky-100/60 text-xs font-bold text-sky-900 shadow-2xs transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>Load Sample Messy Document</span>
                  </button>
                  {rawText && (
                    <button
                      type="button"
                      onClick={() => {
                        setRawText('');
                        setFileName('');
                        setMappedRows([]);
                        setCleaningReport(null);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Drag & Drop File Zone + Paste Box */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* File Drop Area */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    const file = e.dataTransfer.files[0];
                    if (file) handleFileRead(file);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all flex flex-col items-center justify-center min-h-[170px] ${
                    dragOver
                      ? 'border-sky-500 bg-sky-50'
                      : 'border-slate-300 hover:border-slate-400 bg-slate-50/50 hover:bg-slate-50'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    accept=".csv,.tsv,.json,.txt,.md,.xml,.yaml,.pdf,.xlsx"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFileRead(file);
                    }}
                  />
                  <UploadCloud className="w-10 h-10 text-sky-600 mb-2" />
                  <p className="text-xs font-bold text-slate-900">
                    Drop any document, sheet or export here
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    .csv, .tsv, .json, .txt, .md, .xml, .yaml, or raw notes
                  </p>
                  {fileName && (
                    <span className="mt-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold bg-sky-100 text-sky-900 border border-sky-200">
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      {fileName}
                    </span>
                  )}
                </div>

                {/* Paste Area */}
                <div className="flex flex-col">
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="filee-paste-box" className="text-xs font-bold text-slate-900">
                      Or Paste Messy Text / WhatsApp / Notes / OCR
                    </label>
                    <span className="text-[10px] font-mono text-slate-500">
                      {rawText.length} chars
                    </span>
                  </div>
                  <textarea
                    id="filee-paste-box"
                    rows={6}
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    placeholder="Paste unformatted text, email fragments, WhatsApp receipts, or ragged spreadsheet rows..."
                    className="w-full flex-1 rounded-xl border border-slate-300 bg-white p-3 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600 resize-none min-h-[140px]"
                  />
                </div>
              </div>

              {/* Clean & Map Button */}
              <div className="flex items-center justify-between pt-1">
                <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  <span>Strips currencies, fixes dates, normalizes enums, and auto-fills missing fields.</span>
                </div>
                <button
                  type="button"
                  onClick={handleCleanAndMap}
                  disabled={parsing || !rawText.trim()}
                  className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-linear-to-r from-sky-600 to-[#0F2A4A] hover:from-sky-700 hover:to-[#1E3A8A] text-white text-xs font-bold shadow-md hover:shadow-lg disabled:opacity-50 cursor-pointer transition-all"
                >
                  <Wand2 className={`w-4 h-4 ${parsing ? 'animate-spin' : ''}`} />
                  <span>{parsing ? 'Cleaning & Mapping...' : 'Clean & Map Fields Automatically'}</span>
                </button>
              </div>

              {/* Cleaning & Field Mapping Report Banner */}
              {cleaningReport && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      <span className="text-xs font-bold text-emerald-950">
                        Cleaning & Field Mapping Report
                      </span>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-emerald-600 text-white shadow-2xs">
                      {Math.round(cleaningReport.confidenceScore * 100)}% Match Confidence
                    </span>
                  </div>

                  {/* 4 Stat Badges */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    <div className="bg-white p-2.5 rounded-lg border border-emerald-200 shadow-2xs text-center">
                      <div className="text-lg font-bold font-mono text-emerald-900">
                        {cleaningReport.totalRowsDetected}
                      </div>
                      <div className="text-[11px] font-medium text-emerald-700">
                        Total Rows Found
                      </div>
                    </div>
                    <div className="bg-white p-2.5 rounded-lg border border-emerald-200 shadow-2xs text-center">
                      <div className="text-lg font-bold font-mono text-emerald-900">
                        {cleaningReport.messyCellsRepaired}
                      </div>
                      <div className="text-[11px] font-medium text-emerald-700">
                        Messy Cells Repaired
                      </div>
                    </div>
                    <div className="bg-white p-2.5 rounded-lg border border-emerald-200 shadow-2xs text-center">
                      <div className="text-lg font-bold font-mono text-emerald-900">
                        {cleaningReport.autoFilledDefaults}
                      </div>
                      <div className="text-[11px] font-medium text-emerald-700">
                        Defaults Auto-Filled
                      </div>
                    </div>
                    <div className="bg-white p-2.5 rounded-lg border border-emerald-200 shadow-2xs text-center">
                      <div className="text-lg font-bold font-mono text-emerald-900">
                        {Object.keys(cleaningReport.fieldMappingMap).length}
                      </div>
                      <div className="text-[11px] font-medium text-emerald-700">
                        Synonym Fields Mapped
                      </div>
                    </div>
                  </div>

                  {/* Field Mapping Pills */}
                  {Object.keys(cleaningReport.fieldMappingMap).length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] font-bold text-emerald-900 mr-1">
                        Detected Mappings:
                      </span>
                      {Object.entries(cleaningReport.fieldMappingMap).map(([raw, target]) => (
                        <span
                          key={raw}
                          className="px-2 py-0.5 rounded text-[10px] font-mono bg-white border border-emerald-200 text-emerald-900"
                        >
                          {raw} <ArrowRight className="inline w-2.5 h-2.5 text-emerald-600" /> {target}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Interactive Auto-Mapped Preview Table */}
              {mappedRows.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <TableIcon className="w-4 h-4 text-slate-700" />
                      <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                        Cleaned & Mapped Rows ({mappedRows.length})
                      </h3>
                      <span className="text-[11px] text-slate-500">
                        · Click any cell to fine-tune before import
                      </span>
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs bg-white">
                    <div className="overflow-x-auto max-h-72">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-100/80 border-b border-slate-200 text-[11px] font-bold text-slate-800 uppercase tracking-wider sticky top-0 z-10 backdrop-blur-xs">
                            <th className="py-2.5 px-3 w-10 text-center">#</th>
                            {targetFields.map((field) => (
                              <th key={field.key} className="py-2.5 px-3 whitespace-nowrap">
                                <span>{field.label}</span>
                                {field.required && (
                                  <span className="text-red-500 ml-0.5">*</span>
                                )}
                              </th>
                            ))}
                            <th className="py-2.5 px-3 w-12 text-center">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {mappedRows.map((row, rIdx) => (
                            <tr key={rIdx} className="hover:bg-sky-50/40 transition-colors">
                              <td className="py-2 px-3 text-center font-mono text-[11px] text-slate-500">
                                {rIdx + 1}
                              </td>
                              {targetFields.map((field) => (
                                <td key={field.key} className="py-1.5 px-2">
                                  <input
                                    type={field.type === 'number' ? 'text' : field.type === 'date' ? 'date' : 'text'}
                                    value={String(row[field.key] ?? '')}
                                    onChange={(e) => handleCellChange(rIdx, field.key, e.target.value)}
                                    className={`w-full h-8 px-2 rounded border border-transparent hover:border-slate-300 focus:border-sky-500 focus:bg-white bg-transparent text-xs font-medium text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500 ${
                                      field.type === 'number' ? 'font-mono' : ''
                                    }`}
                                  />
                                </td>
                              ))}
                              <td className="py-2 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteRow(rIdx)}
                                  className="text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                                  title="Remove row"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================= */}
          {/* TAB 2: Filee Radial Donut Converter                            */}
          {/* ============================================================= */}
          {activeTab === 'donut' && (
            <div className="space-y-6">
              {/* Category Pills (All 9 Filee Categories) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Format Categories (60+ Universal Formats)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Click any slice or category to convert
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {FILEE_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setDonutCategory(cat.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        donutCategory === cat.id
                          ? 'bg-[#0F2A4A] text-white shadow-xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Donut Format Tags for Selected Category */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-700 mr-1.5">
                  Available in {FILEE_CATEGORIES.find((c) => c.id === donutCategory)?.label}:
                </span>
                {FILEE_CATEGORIES.find((c) => c.id === donutCategory)?.formats.map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => handleConvert(fmt)}
                    className={`px-2.5 py-1 rounded-md text-xs font-mono font-semibold transition-all cursor-pointer ${
                      donutTargetFormat === fmt
                        ? 'bg-purple-600 text-white shadow-2xs'
                        : 'bg-white border border-slate-300 text-slate-800 hover:border-purple-400 hover:text-purple-700'
                    }`}
                  >
                    .{fmt}
                  </button>
                ))}
              </div>

              {/* Radial Donut Format Ring Visualizer + Central Drop Area */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                {/* SVG Radial Donut Wheel (5 cols) */}
                <div className="lg:col-span-5 flex flex-col items-center justify-center relative select-none">
                  <div className="relative w-80 h-80 flex items-center justify-center">
                    {/* SVG Radial Segments Ring */}
                    <svg
                      viewBox="0 0 360 360"
                      className="w-full h-full transform -rotate-90 drop-shadow-sm"
                    >
                      {DONUT_SLICES.map((slice, i) => {
                        const total = DONUT_SLICES.length;
                        const angleStep = 360 / total;
                        const gap = 2; // degrees gap
                        const startAngle = i * angleStep + gap / 2;
                        const endAngle = (i + 1) * angleStep - gap / 2;

                        // Radii
                        const rOuter = 165;
                        const rInner = 95;
                        const cx = 180;
                        const cy = 180;

                        // Convert polar to cartesian
                        const toRad = (deg: number) => (deg * Math.PI) / 180;
                        const x1 = cx + rOuter * Math.cos(toRad(startAngle));
                        const y1 = cy + rOuter * Math.sin(toRad(startAngle));
                        const x2 = cx + rOuter * Math.cos(toRad(endAngle));
                        const y2 = cy + rOuter * Math.sin(toRad(endAngle));
                        const x3 = cx + rInner * Math.cos(toRad(endAngle));
                        const y3 = cy + rInner * Math.sin(toRad(endAngle));
                        const x4 = cx + rInner * Math.cos(toRad(startAngle));
                        const y4 = cy + rInner * Math.sin(toRad(startAngle));

                        const d = `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 0 1 ${x2} ${y2} L ${x3} ${y3} A ${rInner} ${rInner} 0 0 0 ${x4} ${y4} Z`;

                        const isSelected = donutTargetFormat === slice.format;

                        return (
                          <g key={slice.format} className="group cursor-pointer">
                            <path
                              d={d}
                              fill={slice.color}
                              fillOpacity={isSelected ? 1 : 0.85}
                              stroke={isSelected ? '#0F2A4A' : '#FFFFFF'}
                              strokeWidth={isSelected ? 3 : 1.5}
                              className="transition-all duration-200 hover:fill-opacity-100 hover:stroke-[#0F2A4A] hover:stroke-2"
                              onClick={(e) => handleSliceClick(slice.format, e)}
                            >
                              <title>{`${slice.label}: ${slice.desc} (Click to convert)`}</title>
                            </path>
                          </g>
                        );
                      })}
                    </svg>

                    {/* Donut Labels Overlay (rotated back to normal text orientation) */}
                    <div className="absolute inset-0 pointer-events-none">
                      {DONUT_SLICES.map((slice, i) => {
                        const total = DONUT_SLICES.length;
                        const angleStep = 360 / total;
                        const midAngle = i * angleStep + angleStep / 2 - 90; // Adjust for -90deg SVG rotation
                        const rMid = 130;
                        const cx = 160;
                        const cy = 160;
                        const toRad = (deg: number) => (deg * Math.PI) / 180;
                        const left = cx + rMid * Math.cos(toRad(midAngle));
                        const top = cy + rMid * Math.sin(toRad(midAngle));
                        const isSelected = donutTargetFormat === slice.format;

                        return (
                          <div
                            key={slice.format}
                            style={{
                              position: 'absolute',
                              left: `${left}px`,
                              top: `${top}px`,
                              transform: 'translate(-50%, -50%)',
                            }}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono tracking-tight pointer-events-auto cursor-pointer ${
                              isSelected
                                ? 'bg-slate-900 text-white shadow-xs scale-105'
                                : 'bg-white/95 text-slate-800 shadow-2xs hover:scale-105'
                            }`}
                            onClick={(e) => handleSliceClick(slice.format, e)}
                          >
                            {slice.label}
                          </div>
                        );
                      })}
                    </div>

                    {/* Center File Drop Zone (Inside Donut Hole) */}
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDonutDragOver(true);
                      }}
                      onDragLeave={() => setDonutDragOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDonutDragOver(false);
                        const file = e.dataTransfer.files[0];
                        if (file) handleFileRead(file, true);
                      }}
                      onClick={() => donutFileInputRef.current?.click()}
                      className={`absolute w-36 h-36 rounded-full border-2 border-dashed flex flex-col items-center justify-center p-2 text-center cursor-pointer transition-all z-20 ${
                        donutDragOver
                          ? 'border-purple-600 bg-purple-50 shadow-inner'
                          : 'border-slate-300 bg-white hover:border-purple-400 hover:bg-slate-50 shadow-xs'
                      }`}
                    >
                      <input
                        ref={donutFileInputRef}
                        type="file"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleFileRead(file, true);
                        }}
                      />
                      <RotateCw className="w-5 h-5 text-purple-600 mb-1" />
                      <span className="text-[11px] font-bold text-slate-900 leading-tight">
                        Drop File Here
                      </span>
                      <span className="text-[9px] text-slate-500 mt-0.5">
                        or click to browse
                      </span>
                      <span className="mt-1 px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-purple-100 text-purple-900">
                        .{donutSourceFormat} → .{donutTargetFormat}
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 text-center mt-2">
                    💡 Hold <kbd className="px-1 py-0.5 bg-slate-100 border rounded text-[10px] font-mono">Alt</kbd> or click any format slice to run conversion!
                  </p>
                </div>

                {/* Conversion Source Content & Actions (7 cols) */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="flex items-center justify-between">
                    <label htmlFor="donut-source-box" className="text-xs font-bold text-slate-900 flex items-center gap-2">
                      <FileCode className="w-4 h-4 text-purple-600" />
                      <span>Source Payload ({donutFileName})</span>
                    </label>
                    <span className="text-[11px] font-mono text-slate-500">
                      Format: {donutSourceFormat.toUpperCase()}
                    </span>
                  </div>

                  <textarea
                    id="donut-source-box"
                    rows={6}
                    value={donutContent}
                    onChange={(e) => setDonutContent(e.target.value)}
                    placeholder="Enter or paste content to convert..."
                    className="w-full rounded-xl border border-slate-300 bg-slate-50/50 p-3 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-600 resize-none"
                  />

                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-500">
                      Converting to <strong className="text-purple-700">.{donutTargetFormat}</strong> via local engine
                    </span>
                    <button
                      type="button"
                      onClick={() => handleConvert()}
                      disabled={converting || !donutContent.trim()}
                      className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs hover:shadow-md disabled:opacity-50 cursor-pointer transition-all"
                    >
                      <RotateCw className={`w-3.5 h-3.5 ${converting ? 'animate-spin' : ''}`} />
                      <span>{converting ? 'Converting...' : `Convert to .${donutTargetFormat}`}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Multi-Hop Conversion Graph Visualizer */}
              {convertResult && (
                <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Layers className="w-5 h-5 text-purple-600 shrink-0" />
                      <div>
                        <h4 className="text-xs font-bold text-purple-950">
                          Multi-Hop Conversion Graph Result
                        </h4>
                        <p className="text-[11px] text-purple-700">
                          Output: {convertResult.outputFileName} · {convertResult.mimeType}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        100% Local-First · Zero Cloud Upload
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyConverted}
                        className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-purple-300 bg-white hover:bg-purple-100/60 text-xs font-semibold text-purple-900 cursor-pointer shadow-2xs"
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadConverted}
                        className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-2xs cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Converted File</span>
                      </button>
                    </div>
                  </div>

                  {/* Multi-Hop Route Chain Nodes */}
                  <div className="bg-white p-3 rounded-lg border border-purple-200 shadow-2xs flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-purple-950 mr-1">
                      Conversion Chain ({convertResult.route.mode}):
                    </span>
                    {convertResult.route.hops.map((hop, idx) => (
                      <React.Fragment key={idx}>
                        <div className="px-2.5 py-1 rounded bg-purple-100 text-purple-900 font-mono text-xs font-bold border border-purple-200 shadow-2xs">
                          {hop.toUpperCase()}
                        </div>
                        {idx < convertResult.route.hops.length - 1 && (
                          <ArrowRight className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                        )}
                      </React.Fragment>
                    ))}

                    <div className="ml-auto text-[11px] font-mono text-slate-500">
                      ⚡ {convertResult.stats.durationMs}ms · In: {convertResult.stats.bytesIn}B → Out: {convertResult.stats.bytesOut}B
                    </div>
                  </div>

                  {/* Output Preview Box */}
                  <div className="rounded-lg border border-slate-200 bg-slate-900 p-3 text-slate-100 font-mono text-xs max-h-56 overflow-y-auto">
                    <pre className="whitespace-pre-wrap">{convertResult.convertedContent}</pre>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-600 font-medium">
            {activeTab === 'import' ? (
              <span>
                {mappedRows.length > 0
                  ? `Ready to import ${mappedRows.length} cleaned ${entityLabel.toLowerCase()} records.`
                  : 'Paste or upload a messy document, then click Clean & Map.'}
              </span>
            ) : (
              <span>Universal Filee Engine · Local zero-cloud conversion active.</span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer shadow-2xs"
            >
              Close
            </button>

            {activeTab === 'import' && mappedRows.length > 0 && (
              <button
                type="button"
                onClick={handleImportAll}
                disabled={importing}
                className="inline-flex items-center gap-2 h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md hover:shadow-lg disabled:opacity-50 cursor-pointer transition-all"
              >
                <Check className={`w-4 h-4 ${importing ? 'animate-spin' : ''}`} />
                <span>
                  {importing
                    ? 'Importing...'
                    : `✓ Import All Rows into ${entityLabel}`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
