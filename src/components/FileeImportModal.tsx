import {
  AlertCircle,
  ArrowRight,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCheck,
  FileCode,
  FileSpreadsheet,
  FileText,
  Layers,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Table as TableIcon,
  Trash2,
  UploadCloud,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../utils/apiClient';
import { exportTableInFormat, ExportFormat } from '../utils/pdfExport';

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

export interface ConversionRoute {
  hops: string[];
  mode: 'direct' | 'multi-hop';
  privacy: 'local-zero-cloud';
}

export interface ConvertResponse {
  ok: boolean;
  convertedContent: string;
  mimeType: string;
  outputFileName: string;
  route: ConversionRoute;
  stats: {
    bytesIn: number;
    bytesOut: number;
    durationMs: number;
  };
}

// ---------------------------------------------------------------------------
// Enterprise Format Studio Categories (Organized Clean Grid)
// ---------------------------------------------------------------------------

export interface FormatCategory {
  id: string;
  label: string;
  description: string;
  formats: Array<{
    id: string;
    label: string;
    extension: string;
    desc: string;
  }>;
}

export const ENTERPRISE_FORMAT_CATEGORIES: FormatCategory[] = [
  {
    id: 'spreadsheets',
    label: 'Spreadsheets & Data',
    description: 'Tabular workbooks, databases, and structured exchange formats',
    formats: [
      { id: 'csv', label: 'CSV Table', extension: '.csv', desc: 'Comma-Separated Standard' },
      { id: 'xlsx', label: 'Excel Workbook', extension: '.xlsx', desc: 'Microsoft Excel OpenXML' },
      { id: 'xls', label: 'Excel Sheet', extension: '.xls', desc: 'SpreadsheetML Table' },
      { id: 'json', label: 'JSON Data', extension: '.json', desc: 'Structured JavaScript Objects' },
      { id: 'sql', label: 'SQL Script', extension: '.sql', desc: 'Database INSERT Statements' },
      { id: 'tsv', label: 'TSV Delimited', extension: '.tsv', desc: 'Tab-Separated Values' },
      { id: 'yaml', label: 'YAML Config', extension: '.yaml', desc: 'Hierarchical YAML Format' },
      { id: 'xml', label: 'XML Document', extension: '.xml', desc: 'Standard XML Schema' },
    ],
  },
  {
    id: 'documents',
    label: 'Documents & Reports',
    description: 'Printable documentation, word processors, and text records',
    formats: [
      { id: 'pdf', label: 'PDF Report', extension: '.pdf', desc: 'High-Resolution 300 DPI Document' },
      { id: 'docx', label: 'Word Document', extension: '.docx', desc: 'Office Open XML Document' },
      { id: 'doc', label: 'Word Compatible', extension: '.doc', desc: 'Executive Formatted Doc' },
      { id: 'txt', label: 'Plain Text', extension: '.txt', desc: 'UTF-8 Plain Text Record' },
      { id: 'md', label: 'Markdown', extension: '.md', desc: 'GitHub-Flavored Markdown' },
      { id: 'html', label: 'Printable HTML', extension: '.html', desc: 'Styled Standalone Web View' },
      { id: 'rtf', label: 'Rich Text', extension: '.rtf', desc: 'Cross-Platform Rich Text' },
      { id: 'odt', label: 'OpenDocument', extension: '.odt', desc: 'LibreOffice Document' },
    ],
  },
  {
    id: 'erp_ledger',
    label: 'Accounting Ledgers',
    description: 'Specialized corporate accounting systems & journal feeds',
    formats: [
      { id: 'erp_auto_fields', label: 'ERP Auto-Fields', extension: '.erp', desc: 'Direct Database Schema Map' },
      { id: 'xero_csv', label: 'Xero Tax Ledger', extension: '.csv', desc: 'Australian Tax Invoice Feed' },
      { id: 'myob_json', label: 'MYOB Journal', extension: '.json', desc: 'General Journal Ledger' },
      { id: 'tally_xml', label: 'Tally Voucher', extension: '.xml', desc: 'Corporate Accounting Voucher' },
    ],
  },
  {
    id: 'images',
    label: 'Images & Graphics',
    description: 'High-fidelity graphics, vector assets, and web imagery',
    formats: [
      { id: 'png', label: 'PNG Image', extension: '.png', desc: 'Lossless Bitmap Graphic' },
      { id: 'webp', label: 'WebP Modern', extension: '.webp', desc: 'Next-Gen Compressed Image' },
      { id: 'jpeg', label: 'JPEG Photo', extension: '.jpg', desc: 'Standard Photographic Image' },
      { id: 'svg', label: 'Vector SVG', extension: '.svg', desc: 'Scalable Vector Graphic' },
      { id: 'avif', label: 'AVIF Image', extension: '.avif', desc: 'Ultra-Compressed HDR Media' },
      { id: 'bmp', label: 'Bitmap BMP', extension: '.bmp', desc: 'Uncompressed Raster' },
    ],
  },
  {
    id: 'archives_cad',
    label: 'Archives & CAD',
    description: 'Package compression archives and CAD engineering models',
    formats: [
      { id: 'zip', label: 'ZIP Archive', extension: '.zip', desc: 'Universal Compressed Package' },
      { id: 'tar', label: 'TAR Archive', extension: '.tar', desc: 'Unix Tape Archive' },
      { id: 'gz', label: 'GZIP Stream', extension: '.gz', desc: 'Gnu Zip Compression' },
      { id: 'dxf', label: 'AutoCAD DXF', extension: '.dxf', desc: 'Drawing Exchange Format' },
      { id: 'obj', label: '3D Wavefront', extension: '.obj', desc: '3D Polygon Mesh Geometry' },
      { id: 'stl', label: 'STL Model', extension: '.stl', desc: 'Standard Triangle CAD Mesh' },
    ],
  },
];

// Sample documents for 1-click test populating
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
  // Tabs: 'import' (Smart Auto-Field Import) | 'converter' (Universal Format Converter)
  const [activeTab, setActiveTab] = useState<'import' | 'converter'>('import');

  // Tab 1 state: Smart Auto-Field Import (Simple 3-Step Flow)
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState('');
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [targetFields, setTargetFields] = useState<TargetFieldDef[]>([]);
  const [mappedRows, setMappedRows] = useState<Array<Record<string, unknown>>>([]);
  const [cleaningReport, setCleaningReport] = useState<CleaningReport | null>(null);
  const [dragOver, setDragOver] = useState(false);

  // Tab 2 state: Universal Format Converter (Clean Grid)
  const [converterCategory, setConverterCategory] = useState<string>('spreadsheets');
  const [converterSourceFormat, setConverterSourceFormat] = useState<string>('csv');
  const [converterTargetFormat, setConverterTargetFormat] = useState<string>('xlsx');
  const [converterContent, setConverterContent] = useState<string>('');
  const [converterFileName, setConverterFileName] = useState<string>('ciphersuite_export.csv');
  const [converting, setConverting] = useState(false);
  const [convertResult, setConvertResult] = useState<ConvertResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [converterDragOver, setConverterDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const converterFileInputRef = useRef<HTMLInputElement>(null);

  // Initialize or reset when opened
  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setRawText('');
    setFileName('');
    setTargetFields([]);
    setMappedRows([]);
    setCleaningReport(null);
    setConvertResult(null);

    // Provide default sample content for converter tab
    const sample = SAMPLE_MESSY_MAP[entityKey] || SAMPLE_MESSY_MAP['deals'];
    setConverterContent(sample);
  }, [isOpen, entityKey]);

  // Escape key close handler
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  // Step 1: Load 1-Click Sample Data
  const handleLoadSample = () => {
    setError(null);
    const sample = SAMPLE_MESSY_MAP[entityKey] || SAMPLE_MESSY_MAP['deals'];
    setRawText(sample);
    setFileName(`sample_${entityKey}_records.txt`);
  };

  // Step 1: Read File
  const handleFileRead = (file: File, isConverter = false) => {
    setError(null);
    const name = file.name;
    const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : 'txt';

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = String(e.target?.result || '');
      if (isConverter) {
        setConverterFileName(name);
        setConverterSourceFormat(ext);
        setConverterContent(content);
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

  // Step 1 -> Step 2: Match Fields Automatically
  const handleMatchFields = async () => {
    if (!rawText.trim()) {
      setError('Please paste text or drop a file before matching.');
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
      setError((err as Error).message || 'Failed to auto-match and clean fields.');
    } finally {
      setParsing(false);
    }
  };

  // Step 2: Edit cell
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

  // Step 2: Delete row
  const handleDeleteRow = (rowIndex: number) => {
    setMappedRows((prev) => prev.filter((_, idx) => idx !== rowIndex));
  };

  // Step 3: Save all records into database table
  const handleSaveAll = async () => {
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
      setError((err as Error).message || 'Failed to save records into database.');
    } finally {
      setImporting(false);
    }
  };

  // Step 3: Download Cleaned Data in Any Format
  const handleDownloadCleaned = async (format: ExportFormat) => {
    if (mappedRows.length === 0) return;
    setExportingFormat(format);
    setError(null);
    try {
      const columns = targetFields.map((f) => ({
        key: f.key,
        label: f.label,
        format: (f.type === 'number' ? 'number' : undefined) as 'number' | undefined,
      }));
      const date = new Date().toISOString().slice(0, 10);
      await exportTableInFormat(
        format,
        `Cleaned ${entityLabel}`,
        columns,
        mappedRows,
        `${entityKey}_cleaned_${date}`,
      );
    } catch (err) {
      setError((err as Error).message || 'Failed to export cleaned data.');
    } finally {
      setExportingFormat(null);
    }
  };

  // Tab 2: Execute Format Conversion
  const handleExecuteConvert = async (targetFormatOverride?: string) => {
    const target = targetFormatOverride || converterTargetFormat;
    setConverting(true);
    setError(null);
    setCopied(false);
    try {
      const res = await apiRequest<ConvertResponse>('/api/filee/convert', {
        method: 'POST',
        body: JSON.stringify({
          fileName: converterFileName,
          sourceFormat: converterSourceFormat,
          targetFormat: target,
          content: converterContent,
        }),
      });

      setConvertResult(res);
      setConverterTargetFormat(target);
    } catch (err) {
      setError((err as Error).message || 'Conversion failed.');
    } finally {
      setConverting(false);
    }
  };

  // Tab 2: Download converted output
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

  // Tab 2: Copy converted output
  const handleCopyConverted = () => {
    if (!convertResult) return;
    navigator.clipboard.writeText(convertResult.convertedContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!isOpen) return null;

  const currentCategory =
    ENTERPRISE_FORMAT_CATEGORIES.find((c) => c.id === converterCategory) ??
    ENTERPRISE_FORMAT_CATEGORIES[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-importer-modal-title"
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
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-linear-to-br from-[#0F2A4A] to-[#1E3A8A] flex items-center justify-center text-white shadow-xs shrink-0">
              <Sparkles className="w-5 h-5 text-sky-300" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="smart-importer-modal-title"
                  className="font-display text-lg font-bold text-slate-900 tracking-tight"
                >
                  Smart Data Importer & Format Studio
                </h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-sky-100 text-sky-800 border border-sky-200">
                  <ShieldCheck className="w-3 h-3 text-sky-700" />
                  100% Local-First
                </span>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  Zero Cloud Upload
                </span>
              </div>
              <p className="text-xs text-slate-600 font-medium mt-0.5 truncate">
                Target Entity: <span className="font-semibold text-slate-900">{entityLabel}</span> ({entityKey})
                {moduleKey && <span className="ml-1 text-slate-500">· Department: {moduleKey}</span>}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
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
            <span>Smart Auto-Field Import</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-sky-100 text-sky-800 font-normal">
              3 Steps
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('converter')}
            className={`py-3 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'converter'
                ? 'border-[#0F2A4A] text-[#0F2A4A] bg-white rounded-t-lg shadow-2xs'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/60'
            }`}
          >
            <ArrowRightLeft className="w-4 h-4 text-purple-600" />
            <span>Universal Format Converter</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-purple-100 text-purple-800 font-normal">
              Grid Studio
            </span>
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl border border-red-300 bg-red-50 text-xs font-semibold text-red-900 flex items-center gap-2.5 shadow-2xs"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* ============================================================= */}
          {/* TAB 1: Smart Auto-Field Import (Simple 3-Step Layout)          */}
          {/* ============================================================= */}
          {activeTab === 'import' && (
            <div className="space-y-6">
              {/* Step Flow Indicator */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-xl bg-slate-100 border border-slate-200">
                <div
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold transition-all ${
                    !mappedRows.length
                      ? 'bg-white text-[#0F2A4A] shadow-xs'
                      : 'text-slate-600 bg-transparent'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-sky-600 text-white flex items-center justify-center text-[11px] shrink-0">
                    1
                  </span>
                  <span>Upload File or Paste Text</span>
                </div>

                <div
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold transition-all ${
                    mappedRows.length > 0
                      ? 'bg-white text-[#0F2A4A] shadow-xs'
                      : 'text-slate-400 bg-transparent'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] shrink-0 ${
                      mappedRows.length > 0 ? 'bg-sky-600 text-white' : 'bg-slate-300 text-slate-600'
                    }`}
                  >
                    2
                  </span>
                  <span>Review Auto-Matched Fields</span>
                </div>

                <div
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold transition-all ${
                    mappedRows.length > 0
                      ? 'bg-emerald-50 text-emerald-900 border border-emerald-200 shadow-2xs'
                      : 'text-slate-400 bg-transparent'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] shrink-0 ${
                      mappedRows.length > 0 ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-600'
                    }`}
                  >
                    3
                  </span>
                  <span>Save or Download Cleaned</span>
                </div>
              </div>

              {/* STEP 1: Upload File or Paste Text */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-sky-50/70 p-3.5 rounded-xl border border-sky-100">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-sky-600 animate-pulse" />
                    <span className="text-xs font-bold text-sky-950">
                      Step 1 — Upload Document or Paste Messy Data
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleLoadSample}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-sky-200 hover:bg-sky-100/60 text-xs font-bold text-sky-900 shadow-2xs transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span>Load Sample Data</span>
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

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* File Drop Card */}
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
                    className={`border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-all flex flex-col items-center justify-center min-h-[160px] ${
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
                    <UploadCloud className="w-9 h-9 text-sky-600 mb-1.5" />
                    <p className="text-xs font-bold text-slate-900">
                      Drop Excel, CSV, PDF, JSON, or text file
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Or click to browse from your device
                    </p>
                    {fileName && (
                      <span className="mt-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold bg-sky-100 text-sky-900 border border-sky-200">
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        {fileName}
                      </span>
                    )}
                  </div>

                  {/* Paste Text Box */}
                  <div className="flex flex-col">
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="smart-paste-box" className="text-xs font-bold text-slate-900">
                        Or Paste Messy Text, Notes, Receipts
                      </label>
                      <span className="text-[10px] font-mono text-slate-500">
                        {rawText.length} characters
                      </span>
                    </div>
                    <textarea
                      id="smart-paste-box"
                      rows={5}
                      value={rawText}
                      onChange={(e) => setRawText(e.target.value)}
                      placeholder="Paste unformatted rows, email fragments, WhatsApp receipts, or notes..."
                      className="w-full flex-1 rounded-xl border border-slate-300 bg-white p-3 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600 resize-none min-h-[130px]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-500" />
                    <span>Auto-detects currencies, normalizes dates, and completes missing defaults.</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleMatchFields}
                    disabled={parsing || !rawText.trim()}
                    className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-linear-to-r from-sky-600 to-[#0F2A4A] hover:from-sky-700 hover:to-[#1E3A8A] text-white text-xs font-bold shadow-md hover:shadow-lg disabled:opacity-50 cursor-pointer transition-all"
                  >
                    <Wand2 className={`w-4 h-4 ${parsing ? 'animate-spin' : ''}`} />
                    <span>{parsing ? 'Matching Fields...' : 'Match Fields Automatically'}</span>
                  </button>
                </div>
              </div>

              {/* STEP 2: Review Auto-Matched Fields */}
              {cleaningReport && mappedRows.length > 0 && (
                <div className="space-y-4 pt-2 border-t border-slate-200">
                  {/* Clean Summary Bar */}
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        <span className="text-xs font-bold text-emerald-950">
                          Step 2 — Auto-Matched Field Summary
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-emerald-600 text-white shadow-2xs">
                        {Math.round(cleaningReport.confidenceScore * 100)}% Match Confidence
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                      <div className="bg-white p-2.5 rounded-lg border border-emerald-200 shadow-2xs text-center">
                        <div className="text-lg font-bold font-mono text-emerald-900">
                          {cleaningReport.totalRowsDetected}
                        </div>
                        <div className="text-[11px] font-medium text-emerald-700">Records Ready</div>
                      </div>
                      <div className="bg-white p-2.5 rounded-lg border border-emerald-200 shadow-2xs text-center">
                        <div className="text-lg font-bold font-mono text-emerald-900">
                          {cleaningReport.messyCellsRepaired}
                        </div>
                        <div className="text-[11px] font-medium text-emerald-700">Messy Values Cleaned</div>
                      </div>
                      <div className="bg-white p-2.5 rounded-lg border border-emerald-200 shadow-2xs text-center">
                        <div className="text-lg font-bold font-mono text-emerald-900">
                          {cleaningReport.autoFilledDefaults}
                        </div>
                        <div className="text-[11px] font-medium text-emerald-700">Missing Fields Completed</div>
                      </div>
                      <div className="bg-white p-2.5 rounded-lg border border-emerald-200 shadow-2xs text-center">
                        <div className="text-lg font-bold font-mono text-emerald-900">
                          {Object.keys(cleaningReport.fieldMappingMap).length}
                        </div>
                        <div className="text-[11px] font-medium text-emerald-700">Column Headers Mapped</div>
                      </div>
                    </div>

                    {Object.keys(cleaningReport.fieldMappingMap).length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] font-bold text-emerald-900 mr-1">
                          Matched Headers:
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

                  {/* Clean Editable Preview Table */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <TableIcon className="w-4 h-4 text-slate-700" />
                        <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                          Editable Preview ({mappedRows.length} Records)
                        </h3>
                      </div>
                      <span className="text-[11px] text-slate-500">
                        Click any cell below to adjust values before saving
                      </span>
                    </div>

                    <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs bg-white">
                      <div className="overflow-x-auto max-h-72">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-100/90 border-b border-slate-200 text-[11px] font-bold text-slate-800 uppercase tracking-wider sticky top-0 z-10 backdrop-blur-xs">
                              <th className="py-2.5 px-3 w-10 text-center">#</th>
                              {targetFields.map((field) => (
                                <th key={field.key} className="py-2.5 px-3 whitespace-nowrap">
                                  <span>{field.label}</span>
                                  {field.required && <span className="text-red-500 ml-0.5">*</span>}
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
                                  <td key={field.key} className="py-1 px-2">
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

                  {/* STEP 3: Save to Table or Download Cleaned Data */}
                  <div className="pt-3 border-t border-slate-200 space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-600" />
                      <span className="text-xs font-bold text-slate-900">
                        Step 3 — Save to Table or Download Cleaned Data
                      </span>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-4">
                      {/* Left: Download Cleaned Data Bar */}
                      <div className="space-y-1.5">
                        <div className="text-xs font-bold text-slate-700">
                          Download Cleaned Data As:
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              { format: 'pdf', label: 'High-Res PDF' },
                              { format: 'excel', label: 'Excel (.xls)' },
                              { format: 'csv', label: 'CSV (.csv)' },
                              { format: 'word', label: 'Word (.doc)' },
                              { format: 'json', label: 'JSON (.json)' },
                              { format: 'sql', label: 'SQL (.sql)' },
                            ] as Array<{ format: ExportFormat; label: string }>
                          ).map((item) => (
                            <button
                              key={item.format}
                              type="button"
                              onClick={() => void handleDownloadCleaned(item.format)}
                              disabled={exportingFormat !== null}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 transition-colors cursor-pointer shadow-2xs disabled:opacity-50"
                            >
                              <Download className="w-3 h-3 text-slate-600" />
                              <span>{exportingFormat === item.format ? 'Exporting...' : item.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Right: Prominent Save All Button */}
                      <button
                        type="button"
                        onClick={handleSaveAll}
                        disabled={importing}
                        className="inline-flex items-center gap-2 h-10 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md hover:shadow-lg disabled:opacity-50 cursor-pointer transition-all"
                      >
                        <Check className={`w-4 h-4 ${importing ? 'animate-spin' : ''}`} />
                        <span>
                          {importing
                            ? 'Saving Records...'
                            : `Save All Records to ${entityLabel}`}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================= */}
          {/* TAB 2: Universal Format Converter (Clean Grid Studio)          */}
          {/* ============================================================= */}
          {activeTab === 'converter' && (
            <div className="space-y-6">
              {/* Source Payload / File Upload Card */}
              <div className="p-4 rounded-xl border border-purple-200 bg-purple-50/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <FileCode className="w-4 h-4 text-purple-700" />
                    <span className="text-xs font-bold text-purple-950">
                      Source Content ({converterFileName})
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-100 text-purple-800">
                      .{converterSourceFormat}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => converterFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-purple-300 bg-white hover:bg-purple-50 text-xs font-semibold text-purple-900 cursor-pointer shadow-2xs"
                    >
                      <UploadCloud className="w-3.5 h-3.5 text-purple-700" />
                      <span>Choose Different File</span>
                    </button>
                    <input
                      ref={converterFileInputRef}
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleFileRead(file, true);
                      }}
                    />
                  </div>
                </div>

                <textarea
                  rows={4}
                  value={converterContent}
                  onChange={(e) => setConverterContent(e.target.value)}
                  placeholder="Paste or type content to convert..."
                  className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-600 resize-none"
                />
              </div>

              {/* Category Navigation Pills */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Select Target Category
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {currentCategory.description}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {ENTERPRISE_FORMAT_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setConverterCategory(cat.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        converterCategory === cat.id
                          ? 'bg-[#0F2A4A] text-white shadow-xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Target Format Clean Card Grid */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Target Format in {currentCategory.label}
                </span>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {currentCategory.formats.map((fmt) => {
                    const isSelected = converterTargetFormat === fmt.id;
                    return (
                      <div
                        key={fmt.id}
                        onClick={() => void handleExecuteConvert(fmt.id)}
                        className={`p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? 'border-purple-600 bg-purple-50/70 shadow-sm ring-1 ring-purple-500'
                            : 'border-slate-200 bg-white hover:border-purple-300 hover:bg-slate-50 shadow-2xs'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-xs font-bold ${
                              isSelected
                                ? 'bg-purple-600 text-white'
                                : 'bg-slate-100 text-slate-800'
                            }`}
                          >
                            {fmt.extension}
                          </span>
                          {isSelected && <Check className="w-4 h-4 text-purple-600" />}
                        </div>

                        <div>
                          <div className="text-xs font-bold text-slate-900">{fmt.label}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                            {fmt.desc}
                          </div>
                        </div>

                        <div className="mt-3 pt-2 border-t border-slate-100 text-[11px] font-semibold text-purple-700 flex items-center gap-1">
                          <span>Convert Now</span>
                          <ArrowRight className="w-3 h-3" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Conversion Result Banner */}
              {convertResult && (
                <div className="rounded-xl border border-purple-200 bg-purple-50/60 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Layers className="w-5 h-5 text-purple-700 shrink-0" />
                      <div>
                        <h4 className="text-xs font-bold text-purple-950">
                          Conversion Ready: {convertResult.outputFileName}
                        </h4>
                        <p className="text-[11px] text-purple-700">
                          {convertResult.mimeType} · {convertResult.stats.bytesOut} bytes generated
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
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
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-2xs cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download File</span>
                      </button>
                    </div>
                  </div>

                  {/* Route Chain & Stats */}
                  <div className="bg-white p-3 rounded-lg border border-purple-200 shadow-2xs flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-purple-950 mr-1">
                      Conversion Path ({convertResult.route.mode}):
                    </span>
                    {convertResult.route.hops.map((hop, idx) => (
                      <React.Fragment key={idx}>
                        <div className="px-2 py-0.5 rounded bg-purple-100 text-purple-900 font-mono text-xs font-bold border border-purple-200">
                          {hop.toUpperCase()}
                        </div>
                        {idx < convertResult.route.hops.length - 1 && (
                          <ArrowRight className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                        )}
                      </React.Fragment>
                    ))}

                    <div className="ml-auto text-[11px] font-mono text-slate-500">
                      ⚡ {convertResult.stats.durationMs}ms
                    </div>
                  </div>

                  {/* Converted Output Preview */}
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
          <div className="text-xs text-slate-600 font-medium flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Enterprise Studio · Local Zero-Cloud Isolation Active</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer shadow-2xs"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
