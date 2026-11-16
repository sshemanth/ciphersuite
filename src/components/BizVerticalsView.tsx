import {
  AlertCircle,
  Bot,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  Cpu,
  Download,
  Eye,
  FileCheck2,
  FileEdit,
  FileText,
  Filter,
  FolderKanban,
  HardHat,
  Layers,
  MapPin,
  Maximize2,
  Phone,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  User,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import React, { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Company, CustomFieldDef, IndustryVertical, UserProfile, UserRole } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';
import { formatCurrency, getCurrencySymbol, WORLD_CURRENCIES } from '../utils/format';
import { exportTableInFormat, ExportFormat } from '../utils/pdfExport';
import { isExternalRole } from './BizSidebar';
import { MineruDocumentAiView } from './MineruDocumentAiView';
import { AgentesMcpHubView } from './AgentesMcpHubView';
import { FileeImportModal } from './FileeImportModal';

// =========================================================================
// Types & Contracts
// =========================================================================

export interface ReUnit {
  id: string;
  company_id: string;
  project_name: string;
  tower_name: string;
  floor_number: number;
  unit_number: string;
  unit_type: string;
  carpet_area_sqft: number;
  base_price: number;
  status: 'Available' | 'Blocked' | 'Booked' | 'Sold';
  booked_by_buyer_id?: string;
  booked_by_buyer_name?: string;
  broker_id?: string;
  custom_fields: string | Record<string, unknown>;
  created_at: string;
}

export interface ReBrokerLead {
  id: string;
  company_id: string;
  broker_user_id: string;
  broker_name: string;
  lead_name: string;
  lead_email: string;
  lead_phone: string;
  interested_project: string;
  unit_id?: string;
  stage: 'Registered' | 'Site_Visit' | 'Negotiation' | 'Booked' | 'Rejected';
  deal_value: number;
  commission_pct: number;
  commission_amount: number;
  commission_status: 'Pending' | 'Approved' | 'Paid';
  custom_fields: string | Record<string, unknown>;
  created_at: string;
}

export interface RePaymentSchedule {
  id: string;
  company_id: string;
  unit_id: string;
  unit_number: string;
  buyer_user_id: string;
  buyer_name: string;
  milestone_name: string;
  percentage: number;
  amount: number;
  due_date: string;
  status: 'Pending' | 'Demand_Raised' | 'Paid' | 'Overdue';
  receipt_number: string;
  custom_fields: string | Record<string, unknown>;
  created_at: string;
}

export interface ReSnagTicket {
  id: string;
  company_id: string;
  unit_id: string;
  unit_number: string;
  buyer_user_id: string;
  buyer_name: string;
  category: string;
  description: string;
  status: 'Open' | 'In_Progress' | 'Resolved' | 'Verified';
  custom_fields: string | Record<string, unknown>;
  created_at: string;
}

export interface ConstBoqItem {
  id: string;
  company_id: string;
  project_name: string;
  item_code: string;
  description: string;
  uom: string;
  total_estimated_qty: number;
  executed_qty: number;
  unit_rate: number;
  site_store_stock: number;
  custom_fields: string | Record<string, unknown>;
  created_at: string;
}

export interface ConstDpr {
  id: string;
  company_id: string;
  project_name: string;
  engineer_user_id: string;
  engineer_name: string;
  report_date: string;
  weather: string;
  work_summary: string;
  completed_qty: number;
  boq_item_id?: string;
  skilled_labour_count: number;
  unskilled_labour_count: number;
  material_requested: string;
  material_qty: number;
  photo_urls: string | string[];
  custom_fields: string | Record<string, unknown>;
  created_at: string;
}

export interface ConstRaBill {
  id: string;
  company_id: string;
  vendor_user_id: string;
  vendor_name: string;
  po_number: string;
  project_name: string;
  bill_number: string;
  work_description: string;
  measured_qty: number;
  uom: string;
  gross_amount: number;
  retention_pct: number;
  net_payable: number;
  status: 'Submitted' | 'Verified' | 'Approved' | 'Paid' | 'Rejected';
  custom_fields: string | Record<string, unknown>;
  created_at: string;
}

export interface ConstRfi {
  id: string;
  company_id: string;
  project_name: string;
  rfi_code: string;
  drawing_number: string;
  revision_code: string;
  title: string;
  location_grid: string;
  checklist_json: string | unknown[];
  architect_user_id?: string;
  architect_name?: string;
  status: 'Pending_Inspection' | 'Approved' | 'Corrections_Required' | 'Rejected';
  signoff_notes?: string;
  signed_off_at?: string;
  custom_fields: string | Record<string, unknown>;
  created_at: string;
}

export interface InvPurchaseOrder {
  id: string;
  po_number: string;
  supplier_name: string;
  total_amount: number;
  expected_date: string;
  status: string;
}

export interface DocTemplate {
  id: string;
  template_type: 'cost_sheet' | 'demand_letter' | 'purchase_order' | 'ra_bill';
  name: string;
  html_template: string;
  updated_at: string;
}

interface BizVerticalsViewProps {
  user: UserProfile;
  company: Company;
  onCompanyUpdated?: (updated: Partial<Company>) => void;
}

const parseCustomFields = (val: string | Record<string, unknown> | undefined): Record<string, unknown> => {
  if (!val) return {};
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return {};
  }
};

const isInternal = (role: UserRole) => ['admin', 'manager', 'staff'].includes(role);

export function BizVerticalsView({ user, company, onCompanyUpdated }: BizVerticalsViewProps) {
  // Navigation / Tab state
  const isUserInternal = isInternal(user.role);
  const isTechnicalConstruction = ['site_engineer', 'vendor_subcontractor', 'architect_consultant'].includes(user.role);
  const isMineruAllowed = isUserInternal || isTechnicalConstruction;
  const isAgentesAllowed = isUserInternal;

  const isCompanyRealEstate = company.industryVertical === 'real_estate';
  const isCompanyConstruction = company.industryVertical === 'construction';

  const defaultTab: 'real_estate' | 'construction' | 'customizer' | 'mineru' | 'agentes' =
    isTechnicalConstruction || isCompanyConstruction
      ? 'construction'
      : isCompanyRealEstate
      ? 'real_estate'
      : 'mineru';

  const [activeSuiteTab, setActiveSuiteTab] = useState<'real_estate' | 'construction' | 'customizer' | 'mineru' | 'agentes'>(
    defaultTab
  );

  useEffect(() => {
    if (isCompanyRealEstate && activeSuiteTab === 'construction') {
      setActiveSuiteTab('real_estate');
    } else if (isCompanyConstruction && activeSuiteTab === 'real_estate') {
      setActiveSuiteTab('construction');
    } else if (company.industryVertical === 'general' && (activeSuiteTab === 'real_estate' || activeSuiteTab === 'construction')) {
      setActiveSuiteTab('mineru');
    }
  }, [company.industryVertical, activeSuiteTab, isCompanyRealEstate, isCompanyConstruction]);

  const [showGuide, setShowGuide] = useState(() => {
    try {
      return localStorage.getItem('ciphersuite_show_guided_onboarding') !== 'false';
    } catch {
      return true;
    }
  });

  const toggleGuide = () => {
    setShowGuide((prev) => {
      try {
        localStorage.setItem('ciphersuite_show_guided_onboarding', String(!prev));
      } catch {}
      return !prev;
    });
  };

  // Change Category & Currency Modal state
  const [changeCategoryModalOpen, setChangeCategoryModalOpen] = useState(false);
  const [modalCategory, setModalCategory] = useState<IndustryVertical>(company.industryVertical || 'general');
  const [modalCurrency, setModalCurrency] = useState<string>(company.currency || 'USD');
  const [modalSeedData, setModalSeedData] = useState<boolean>(true);

  useEffect(() => {
    setModalCategory(company.industryVertical || 'general');
    setModalCurrency(company.currency || 'USD');
  }, [company.industryVertical, company.currency]);

  const [reSubTab, setReSubTab] = useState<'units' | 'leads' | 'schedules' | 'snags'>('units');
  const [constSubTab, setConstSubTab] = useState<'boq' | 'dpr' | 'ra_bills' | 'rfis'>('boq');
  const [customizerSubTab, setCustomizerSubTab] = useState<'schema' | 'terminology' | 'templates'>('schema');

  // Loading & notification states
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Data collections
  const [reUnits, setReUnits] = useState<ReUnit[]>([]);
  const [reLeads, setReLeads] = useState<ReBrokerLead[]>([]);
  const [reSchedules, setReSchedules] = useState<RePaymentSchedule[]>([]);
  const [reSnags, setReSnags] = useState<ReSnagTicket[]>([]);

  const [constBoq, setConstBoq] = useState<ConstBoqItem[]>([]);
  const [constDprs, setConstDprs] = useState<ConstDpr[]>([]);
  const [constRaBills, setConstRaBills] = useState<ConstRaBill[]>([]);
  const [constRfis, setConstRfis] = useState<ConstRfi[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<InvPurchaseOrder[]>([]);

  const [templates, setTemplates] = useState<DocTemplate[]>([]);
  const [customFieldsSchema, setCustomFieldsSchema] = useState<Record<string, CustomFieldDef[]>>(
    company.customFieldsSchema || {}
  );
  const [terminologyMap, setTerminologyMap] = useState<Record<string, string>>(
    company.terminologyMap || {}
  );

  // Document Preview Modal State
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewContent, setPreviewContent] = useState<{ html: string; title: string } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Sign-off modal state for Architect RFIs
  const [signoffModalRfi, setSignoffModalRfi] = useState<ConstRfi | null>(null);
  const [signoffStatus, setSignoffStatus] = useState<'Approved' | 'Corrections_Required' | 'Rejected'>('Approved');
  const [signoffNotes, setSignoffNotes] = useState('');

  // Modals for adding items
  const [addUnitModalOpen, setAddUnitModalOpen] = useState(false);
  const [addBoqModalOpen, setAddBoqModalOpen] = useState(false);

  // Filee Universal Auto-Field Import Modal state
  const [fileeModalOpen, setFileeModalOpen] = useState(false);
  const [fileeTargetEntity, setFileeTargetEntity] = useState<string>('re_units');
  const [fileeTargetLabel, setFileeTargetLabel] = useState<string>('Real Estate Units');

  const getActiveVerticalTarget = useCallback((): { entityKey: string; label: string } => {
    if (activeSuiteTab === 'real_estate') {
      if (reSubTab === 'units') return { entityKey: 're_units', label: 'Real Estate Units' };
      if (reSubTab === 'leads') return { entityKey: 're_broker_leads', label: 'Broker Leads' };
      if (reSubTab === 'schedules') return { entityKey: 're_payment_schedules', label: 'Payment Schedules' };
      if (reSubTab === 'snags') return { entityKey: 're_snag_tickets', label: 'Snag Tickets' };
      return { entityKey: 're_units', label: 'Real Estate Units' };
    }
    if (activeSuiteTab === 'construction') {
      if (constSubTab === 'boq') return { entityKey: 'const_boq_items', label: 'BOQ Items' };
      if (constSubTab === 'dpr') return { entityKey: 'const_dprs', label: 'Daily Progress Reports' };
      if (constSubTab === 'ra_bills') return { entityKey: 'const_ra_bills', label: 'RA Bills' };
      if (constSubTab === 'rfis') return { entityKey: 'const_rfis', label: 'RFIs' };
      return { entityKey: 'const_boq_items', label: 'BOQ Items' };
    }
    return { entityKey: 're_units', label: 'Vertical Records' };
  }, [activeSuiteTab, reSubTab, constSubTab]);

  const openFileeModalForActiveTable = useCallback((entityKeyOverride?: string, labelOverride?: string) => {
    if (entityKeyOverride && labelOverride) {
      setFileeTargetEntity(entityKeyOverride);
      setFileeTargetLabel(labelOverride);
    } else {
      const active = getActiveVerticalTarget();
      setFileeTargetEntity(active.entityKey);
      setFileeTargetLabel(active.label);
    }
    setFileeModalOpen(true);
  }, [getActiveVerticalTarget]);

  // Multi-Format Export for active vertical table
  const [verticalExportMenuOpen, setVerticalExportMenuOpen] = useState(false);
  const [verticalExportingFormat, setVerticalExportingFormat] = useState<ExportFormat | null>(null);
  const verticalExportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (verticalExportMenuRef.current && !verticalExportMenuRef.current.contains(event.target as Node)) {
        setVerticalExportMenuOpen(false);
      }
    };
    if (verticalExportMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [verticalExportMenuOpen]);

  const getActiveVerticalDataAndColumns = useCallback((): {
    title: string;
    columns: Array<{ key: string; label: string; format?: 'currency' | 'number' }>;
    rows: Array<Record<string, unknown>>;
  } => {
    if (activeSuiteTab === 'real_estate') {
      if (reSubTab === 'leads') {
        return {
          title: 'Broker Leads',
          columns: [
            { key: 'lead_name', label: 'Lead' },
            { key: 'email', label: 'Email' },
            { key: 'phone', label: 'Phone' },
            { key: 'broker_firm', label: 'Broker Firm' },
            { key: 'project_name', label: 'Project' },
            { key: 'budget_amount', label: 'Budget', format: 'currency' },
            { key: 'commission_pct', label: 'Comm %', format: 'number' },
            { key: 'stage', label: 'Stage' },
          ],
          rows: reLeads as unknown as Array<Record<string, unknown>>,
        };
      }
      if (reSubTab === 'schedules') {
        return {
          title: 'Payment Schedules',
          columns: [
            { key: 'unit_number', label: 'Unit #' },
            { key: 'buyer_name', label: 'Buyer' },
            { key: 'milestone_name', label: 'Milestone' },
            { key: 'percentage', label: 'Pct %', format: 'number' },
            { key: 'due_amount', label: 'Due Amount', format: 'currency' },
            { key: 'due_date', label: 'Due Date' },
            { key: 'status', label: 'Status' },
          ],
          rows: reSchedules as unknown as Array<Record<string, unknown>>,
        };
      }
      if (reSubTab === 'snags') {
        return {
          title: 'Snag Tickets',
          columns: [
            { key: 'unit_number', label: 'Unit #' },
            { key: 'buyer_name', label: 'Buyer' },
            { key: 'category', label: 'Category' },
            { key: 'issue_description', label: 'Description' },
            { key: 'status', label: 'Status' },
          ],
          rows: reSnags as unknown as Array<Record<string, unknown>>,
        };
      }
      return {
        title: 'Real Estate Units',
        columns: [
          { key: 'project_name', label: 'Project' },
          { key: 'tower_name', label: 'Tower' },
          { key: 'unit_number', label: 'Unit #' },
          { key: 'unit_type', label: 'Type' },
          { key: 'carpet_area_sqft', label: 'Area (sqft)', format: 'number' },
          { key: 'base_price', label: 'Price', format: 'currency' },
          { key: 'status', label: 'Status' },
        ],
        rows: reUnits as unknown as Array<Record<string, unknown>>,
      };
    }
    if (activeSuiteTab === 'construction') {
      if (constSubTab === 'dpr') {
        return {
          title: 'Daily Progress Reports',
          columns: [
            { key: 'project_name', label: 'Project' },
            { key: 'log_date', label: 'Date' },
            { key: 'site_engineer_name', label: 'Engineer' },
            { key: 'weather', label: 'Weather' },
            { key: 'work_summary', label: 'Summary' },
            { key: 'manpower_skilled', label: 'Skilled Workers', format: 'number' },
            { key: 'manpower_unskilled', label: 'Unskilled Workers', format: 'number' },
          ],
          rows: constDprs as unknown as Array<Record<string, unknown>>,
        };
      }
      if (constSubTab === 'ra_bills') {
        return {
          title: 'RA Bills',
          columns: [
            { key: 'bill_number', label: 'Bill #' },
            { key: 'vendor_name', label: 'Vendor' },
            { key: 'project_name', label: 'Project' },
            { key: 'work_description', label: 'Work Description' },
            { key: 'gross_amount', label: 'Gross', format: 'currency' },
            { key: 'retention_pct', label: 'Retention %', format: 'number' },
            { key: 'net_payable', label: 'Net Payable', format: 'currency' },
            { key: 'status', label: 'Status' },
          ],
          rows: constRaBills as unknown as Array<Record<string, unknown>>,
        };
      }
      if (constSubTab === 'rfis') {
        return {
          title: 'RFIs',
          columns: [
            { key: 'rfi_code', label: 'RFI Code' },
            { key: 'drawing_number', label: 'Drawing #' },
            { key: 'revision_code', label: 'Rev' },
            { key: 'title', label: 'Title' },
            { key: 'location_grid', label: 'Grid' },
            { key: 'status', label: 'Status' },
          ],
          rows: constRfis as unknown as Array<Record<string, unknown>>,
        };
      }
      return {
        title: 'BOQ Items',
        columns: [
          { key: 'project_name', label: 'Project' },
          { key: 'item_code', label: 'Code' },
          { key: 'description', label: 'Description' },
          { key: 'uom', label: 'UOM' },
          { key: 'estimated_qty', label: 'Est Qty', format: 'number' },
          { key: 'unit_rate', label: 'Rate', format: 'currency' },
          { key: 'executed_qty', label: 'Exec Qty', format: 'number' },
          { key: 'current_spend', label: 'Current Spend', format: 'currency' },
        ],
        rows: constBoq as unknown as Array<Record<string, unknown>>,
      };
    }
    return {
      title: 'Units',
      columns: [{ key: 'unit_number', label: 'Unit' }],
      rows: reUnits as unknown as Array<Record<string, unknown>>,
    };
  }, [
    activeSuiteTab,
    reSubTab,
    constSubTab,
    reUnits,
    reLeads,
    reSchedules,
    reSnags,
    constBoq,
    constDprs,
    constRaBills,
    constRfis,
  ]);

  const handleVerticalExport = async (format: ExportFormat) => {
    const data = getActiveVerticalDataAndColumns();
    setVerticalExportMenuOpen(false);
    setVerticalExportingFormat(format);
    setError(null);
    try {
      const date = new Date().toISOString().slice(0, 10);
      const safeTitle = data.title.toLowerCase().replace(/[^a-z0-9]/g, '_');
      await exportTableInFormat(
        format,
        data.title,
        data.columns,
        data.rows,
        `vertical_${safeTitle}_${date}`,
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setVerticalExportingFormat(null);
    }
  };

  // Load Real Estate Overview
  const loadRealEstateData = useCallback(async () => {
    try {
      const res = await apiRequest<{
        units: ReUnit[];
        brokerLeads: ReBrokerLead[];
        paymentSchedules: RePaymentSchedule[];
        snagTickets: ReSnagTicket[];
      }>('/api/verticals/real-estate/overview');
      setReUnits(res.units || []);
      setReLeads(res.brokerLeads || []);
      setReSchedules(res.paymentSchedules || []);
      setReSnags(res.snagTickets || []);
    } catch (err) {
      // Role might not have permission if switched, ignore or log
    }
  }, []);

  // Load Construction Overview
  const loadConstructionData = useCallback(async () => {
    try {
      const res = await apiRequest<{
        boqItems: ConstBoqItem[];
        dprs: ConstDpr[];
        raBills: ConstRaBill[];
        rfis: ConstRfi[];
        purchaseOrders: InvPurchaseOrder[];
      }>('/api/verticals/construction/overview');
      setConstBoq(res.boqItems || []);
      setConstDprs(res.dprs || []);
      setConstRaBills(res.raBills || []);
      setConstRfis(res.rfis || []);
      setPurchaseOrders(res.purchaseOrders || []);
    } catch (err) {
      // Role might not have permission if switched, ignore or log
    }
  }, []);

  // Load Vertical Config & Templates
  const loadConfigData = useCallback(async () => {
    try {
      const res = await apiRequest<{
        industryVertical: IndustryVertical;
        terminologyMap: Record<string, string>;
        customFieldsSchema: Record<string, CustomFieldDef[]>;
        templates: DocTemplate[];
      }>('/api/verticals/config');
      setTemplates(res.templates || []);
      setCustomFieldsSchema(res.customFieldsSchema || {});
      setTerminologyMap(res.terminologyMap || {});
    } catch {
      // Ignore
    }
  }, []);

  const refreshAllData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const promises: Promise<void>[] = [loadConfigData()];
      if (isUserInternal || ['broker', 'buyer'].includes(user.role)) {
        promises.push(loadRealEstateData());
      }
      if (isUserInternal || ['site_engineer', 'vendor_subcontractor', 'architect_consultant'].includes(user.role)) {
        promises.push(loadConstructionData());
      }
      await Promise.all(promises);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [isUserInternal, user.role, loadConfigData, loadRealEstateData, loadConstructionData]);

  useEffect(() => {
    void refreshAllData();
  }, [refreshAllData]);

  // Handle Switch Category & Currency
  const handleSwitchCategoryAndCurrency = async (
    newVertical: IndustryVertical,
    newCurrency: string,
    seedDemo = true
  ) => {
    setActionLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        industryVertical: IndustryVertical;
        currency: string;
        terminologyMap: Record<string, string>;
        customFieldsSchema: Record<string, CustomFieldDef[]>;
        templates: DocTemplate[];
      }>('/api/verticals/config', {
        method: 'PUT',
        body: JSON.stringify({
          industryVertical: newVertical,
          currency: newCurrency,
          seedVerticalData: seedDemo,
        }),
      });

      if (onCompanyUpdated) {
        onCompanyUpdated({
          industryVertical: res.industryVertical,
          currency: res.currency,
          terminologyMap: res.terminologyMap,
          customFieldsSchema: res.customFieldsSchema,
        });
      }

      setNotice(
        `Workspace updated to ${
          newVertical === 'real_estate'
            ? 'Real Estate & Property'
            : newVertical === 'construction'
            ? 'Construction & Civil'
            : 'General Business'
        } (${res.currency})!`
      );
      setActiveSuiteTab(
        newVertical === 'construction'
          ? 'construction'
          : newVertical === 'real_estate'
          ? 'real_estate'
          : 'mineru'
      );
      setChangeCategoryModalOpen(false);
      await refreshAllData();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSwitchVertical = async (newVertical: IndustryVertical, seedDemo = true) => {
    await handleSwitchCategoryAndCurrency(newVertical, company.currency || 'USD', seedDemo);
  };

  // Handle Render Document Preview
  const handleRenderDocument = async (templateType: 'cost_sheet' | 'demand_letter' | 'purchase_order' | 'ra_bill', recordId: string) => {
    setPreviewLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        html: string;
        title: string;
        templateType: string;
      }>('/api/verticals/render-document', {
        method: 'POST',
        body: JSON.stringify({ templateType, recordId }),
      });
      setPreviewContent({ html: res.html, title: res.title });
      setPreviewModalOpen(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPreviewLoading(false);
    }
  };

  // Handle Unit Status Transition
  const handleUpdateUnitStatus = async (unitId: string, nextStatus: 'Available' | 'Blocked' | 'Booked' | 'Sold') => {
    let buyerName = '';
    let buyerId = '';
    if (nextStatus === 'Booked') {
      const entered = window.prompt('Enter Buyer / Allottee Full Name for booking records:', 'Elena Rostova');
      if (entered === null) return;
      buyerName = entered.trim() || 'Elena Rostova';
    }

    try {
      await apiRequest(`/api/verticals/real-estate/units/${unitId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          bookedByBuyerName: buyerName,
          bookedByBuyerId: buyerId,
        }),
      });
      setNotice(`Unit transitioned to ${nextStatus}.`);
      await loadRealEstateData();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  // Handle RA Bill Status Transition (Verified, Approved, Paid)
  const handleUpdateRaBillStatus = async (billId: string, nextStatus: 'Verified' | 'Approved' | 'Paid' | 'Rejected') => {
    try {
      await apiRequest(`/api/verticals/construction/ra-bills/${billId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setNotice(`RA Bill transitioned to ${nextStatus}.`);
      await loadConstructionData();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  // Handle RFI Architect Sign-off
  const handleSubmitSignoff = async () => {
    if (!signoffModalRfi) return;
    try {
      await apiRequest(`/api/verticals/construction/rfis/${signoffModalRfi.id}/signoff`, {
        method: 'PUT',
        body: JSON.stringify({
          status: signoffStatus,
          signoffNotes,
        }),
      });
      setNotice(`RFI inspection sign-off completed: ${signoffStatus}.`);
      setSignoffModalRfi(null);
      setSignoffNotes('');
      await loadConstructionData();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner & Control Bar */}
      <header className="ep-card p-6 bg-white border border-slate-300 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-900 shadow-xs">
              <Building2 className="w-6 h-6 text-sky-700" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                  {isUserInternal
                    ? isCompanyRealEstate
                      ? 'Real Estate Hub'
                      : isCompanyConstruction
                      ? 'Construction Hub'
                      : 'Smart Scanner & AI Team'
                    : user.role === 'broker'
                    ? 'Channel Partner Broker Portal'
                    : user.role === 'buyer'
                    ? 'Allottee & Buyer Portal'
                    : user.role === 'site_engineer'
                    ? 'Site Engineer DPR & Muster Roll'
                    : user.role === 'vendor_subcontractor'
                    ? 'Vendor & Subcontractor Portal'
                    : 'Architect & Consultant Portal'}
                </h1>
                <span className="px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-slate-100 text-slate-800 border border-slate-300">
                  {isCompanyRealEstate
                    ? `Real Estate Suite · ${company.currency || 'USD'} (${getCurrencySymbol(company.currency)})`
                    : isCompanyConstruction
                    ? `Construction Suite · ${company.currency || 'USD'} (${getCurrencySymbol(company.currency)})`
                    : `General ERP · ${company.currency || 'USD'} (${getCurrencySymbol(company.currency)})`}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1 font-medium">
                {isUserInternal
                  ? isCompanyRealEstate
                    ? 'Manage residential & commercial towers, unit inventory, broker leads, payment schedules, and handover snags.'
                    : isCompanyConstruction
                    ? 'Manage bill of quantities, daily progress reports, subcontractor RA bills, and drawing RFIs.'
                    : 'Process invoices, extract data from documents, and collaborate with AI copilots.'
                  : `Signed in as ${user.fullName} (${user.email}) · Strict company isolation enforced.`}
              </p>
            </div>
          </div>

          {/* Quick Actions / Refresh / Category Settings */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => openFileeModalForActiveTable()}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-sky-300 bg-sky-50/70 hover:bg-sky-100 text-xs font-semibold text-sky-900 transition-colors cursor-pointer shadow-2xs"
              title="Smart data importer and format studio for active vertical table"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-700" />
              <span>Smart Import</span>
            </button>

            {/* Vertical Multi-Format Export Dropdown */}
            <div className="relative inline-block text-left" ref={verticalExportMenuRef}>
              <button
                type="button"
                onClick={() => setVerticalExportMenuOpen((prev) => !prev)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer shadow-2xs"
                title="Download active table in 8 formats (High-Res PDF, Excel, Word, CSV, JSON, HTML, Markdown, SQL)"
              >
                <Download className="w-3.5 h-3.5 text-slate-600" />
                <span>{verticalExportingFormat ? 'Exporting…' : 'Export Format ▾'}</span>
              </button>

              {verticalExportMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-60 rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 z-40 text-xs divide-y divide-slate-100">
                  <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Download {getActiveVerticalTarget().label}
                  </div>
                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => void handleVerticalExport('pdf')}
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
                      onClick={() => void handleVerticalExport('excel')}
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
                      onClick={() => void handleVerticalExport('word')}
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
                      onClick={() => void handleVerticalExport('csv')}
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
                      onClick={() => void handleVerticalExport('json')}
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
                      onClick={() => void handleVerticalExport('html')}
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
                      onClick={() => void handleVerticalExport('md')}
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
                      onClick={() => void handleVerticalExport('sql')}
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
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() => setChangeCategoryModalOpen(true)}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer shadow-2xs"
              >
                <Sliders className="w-3.5 h-3.5 text-sky-700" />
                <span>Change Category / Currency</span>
              </button>
            )}
            <button
              type="button"
              onClick={refreshAllData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer shadow-2xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Suite Tabs (Internal & Technical Construction Stakeholders) - Category Isolated */}
        {(isUserInternal || isTechnicalConstruction) && (
          <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-200">
            {isUserInternal && isCompanyRealEstate && (
              <button
                type="button"
                onClick={() => setActiveSuiteTab('real_estate')}
                className={`px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
                  activeSuiteTab === 'real_estate'
                    ? 'bg-emerald-50 text-emerald-900 border border-emerald-300 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium'
                }`}
              >
                <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Real Estate Suite</span>
              </button>
            )}

            {(isUserInternal ? isCompanyConstruction : isTechnicalConstruction) && (
              <button
                type="button"
                onClick={() => setActiveSuiteTab('construction')}
                className={`px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
                  activeSuiteTab === 'construction'
                    ? 'bg-amber-50 text-amber-900 border border-amber-300 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium'
                }`}
              >
                <HardHat className="w-3.5 h-3.5 text-amber-600" />
                <span>Construction Suite</span>
              </button>
            )}

            {isMineruAllowed && (
              <button
                type="button"
                onClick={() => setActiveSuiteTab('mineru')}
                className={`px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
                  activeSuiteTab === 'mineru'
                    ? 'bg-sky-50 text-sky-900 border border-sky-300 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium'
                }`}
              >
                <Cpu className="w-3.5 h-3.5 text-sky-600" />
                <span>Smart Document Scanner</span>
              </button>
            )}

            {isAgentesAllowed && (
              <button
                type="button"
                onClick={() => setActiveSuiteTab('agentes')}
                className={`px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
                  activeSuiteTab === 'agentes'
                    ? 'bg-indigo-50 text-indigo-900 border border-indigo-300 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium'
                }`}
              >
                <Bot className="w-3.5 h-3.5 text-indigo-600" />
                <span>Team &amp; AI Copilot Chat</span>
              </button>
            )}

            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() => setActiveSuiteTab('customizer')}
                className={`px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
                  activeSuiteTab === 'customizer'
                    ? 'bg-blue-50 text-blue-900 border border-blue-300 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium'
                }`}
              >
                <Sliders className="w-3.5 h-3.5 text-blue-600" />
                <span>Custom Fields &amp; Templates</span>
              </button>
            )}
          </div>
        )}
      </header>

      {/* 4-Step Plain-English Guided UX Banner */}
      <section className="bg-gradient-to-r from-slate-50 via-sky-50/50 to-slate-50 border border-slate-300 rounded-xl p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center font-bold text-sm shadow-xs">
              ✓
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {isCompanyRealEstate
                  ? 'Real Estate Quick-Start: 4 Simple Steps'
                  : isCompanyConstruction
                  ? 'Construction Quick-Start: 4 Simple Steps'
                  : 'Getting Started: 4 Simple Steps'}
              </h2>
              <p className="text-xs text-slate-600 font-medium">
                {isCompanyRealEstate
                  ? 'Follow these 4 simple steps to manage property inventory, broker leads, buyer payments, and snags.'
                  : isCompanyConstruction
                  ? 'Follow these 4 simple steps to track site progress, material quantities, contractor bills, and drawings.'
                  : 'Follow these 4 simple steps to scan documents, chat with AI copilot helpers, and configure templates.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleGuide}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 transition-colors cursor-pointer shadow-2xs"
          >
            {showGuide ? 'Hide Guide' : 'Show Step-by-Step Guide'}
          </button>
        </div>

        {showGuide && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-200/80">
            {isCompanyRealEstate ? (
              <>
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center">1</span>
                      <span className="text-xs font-bold text-slate-900">Browse or Add Units</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Review towers, flat inventory, carpet area sq.ft., and base pricing.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSuiteTab('real_estate');
                        setReSubTab('units');
                      }}
                      className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-50 px-2 py-1 rounded"
                    >
                      View Units →
                    </button>
                    {user.role === 'admin' && (
                      <button
                        type="button"
                        onClick={() => setAddUnitModalOpen(true)}
                        className="text-[11px] font-bold text-slate-700 hover:text-slate-900 px-2 py-1 rounded hover:bg-slate-100"
                      >
                        + Add Unit
                      </button>
                    )}
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center">2</span>
                      <span className="text-xs font-bold text-slate-900">Register Broker Leads</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Record channel partner prospective buyers and calculate brokerage commission.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSuiteTab('real_estate');
                        setReSubTab('leads');
                      }}
                      className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-50 px-2 py-1 rounded"
                    >
                      Go to Broker Leads →
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center">3</span>
                      <span className="text-xs font-bold text-slate-900">Payments &amp; Cost Sheets</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Inspect buyer milestone schedules and 1-click print official quotation cost sheets.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSuiteTab('real_estate');
                        setReSubTab('schedules');
                      }}
                      className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-50 px-2 py-1 rounded"
                    >
                      Payment Schedules →
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center">4</span>
                      <span className="text-xs font-bold text-slate-900">Scan Docs or Ask AI</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Scan agreements to extract tables, or chat with AI copilot for instant assistance.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveSuiteTab('mineru')}
                      className="text-[11px] font-bold text-sky-700 hover:text-sky-900 bg-sky-50 px-2 py-1 rounded"
                    >
                      Scan Doc →
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSuiteTab('agentes')}
                      className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50 px-2 py-1 rounded"
                    >
                      Ask AI →
                    </button>
                  </div>
                </div>
              </>
            ) : isCompanyConstruction ? (
              <>
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold flex items-center justify-center">1</span>
                      <span className="text-xs font-bold text-slate-900">Review BOQ Materials</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Inspect structural materials (Concrete, Steel, PCC) and site store stock.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSuiteTab('construction');
                        setConstSubTab('boq');
                      }}
                      className="text-[11px] font-bold text-amber-700 hover:text-amber-900 bg-amber-50 px-2 py-1 rounded"
                    >
                      View BOQ →
                    </button>
                    {user.role === 'admin' && (
                      <button
                        type="button"
                        onClick={() => setAddBoqModalOpen(true)}
                        className="text-[11px] font-bold text-slate-700 hover:text-slate-900 px-2 py-1 rounded hover:bg-slate-100"
                      >
                        + Add BOQ
                      </button>
                    )}
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold flex items-center justify-center">2</span>
                      <span className="text-xs font-bold text-slate-900">Daily Site Progress (DPR)</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Submit site execution, labour muster roll, weather, and photos daily.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSuiteTab('construction');
                        setConstSubTab('dpr');
                      }}
                      className="text-[11px] font-bold text-amber-700 hover:text-amber-900 bg-amber-50 px-2 py-1 rounded"
                    >
                      Log Progress →
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold flex items-center justify-center">3</span>
                      <span className="text-xs font-bold text-slate-900">Contractor Bills (RA)</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Certify measurement sheets with automatic 5% retention deductions.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSuiteTab('construction');
                        setConstSubTab('ra_bills');
                      }}
                      className="text-[11px] font-bold text-amber-700 hover:text-amber-900 bg-amber-50 px-2 py-1 rounded"
                    >
                      Review RA Bills →
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold flex items-center justify-center">4</span>
                      <span className="text-xs font-bold text-slate-900">Drawings &amp; Document AI</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Track architect inspection checklists and scan supplier invoices to stock.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSuiteTab('construction');
                        setConstSubTab('rfis');
                      }}
                      className="text-[11px] font-bold text-amber-700 hover:text-amber-900 bg-amber-50 px-2 py-1 rounded"
                    >
                      Drawings RFIs →
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSuiteTab('mineru')}
                      className="text-[11px] font-bold text-sky-700 hover:text-sky-900 bg-sky-50 px-2 py-1 rounded"
                    >
                      Scan Bills →
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-sky-100 text-sky-800 text-[11px] font-bold flex items-center justify-center">1</span>
                      <span className="text-xs font-bold text-slate-900">Choose Business Category</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Tailor your workspace to Real Estate, Construction, or General Services.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setChangeCategoryModalOpen(true)}
                      className="text-[11px] font-bold text-sky-700 hover:text-sky-900 bg-sky-50 px-2 py-1 rounded"
                    >
                      Change Category →
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-sky-100 text-sky-800 text-[11px] font-bold flex items-center justify-center">2</span>
                      <span className="text-xs font-bold text-slate-900">Smart Document Scanner</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Extract structured data from PDF invoices, bills, and contracts in seconds.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setActiveSuiteTab('mineru')}
                      className="text-[11px] font-bold text-sky-700 hover:text-sky-900 bg-sky-50 px-2 py-1 rounded"
                    >
                      Scan Document →
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-800 text-[11px] font-bold flex items-center justify-center">3</span>
                      <span className="text-xs font-bold text-slate-900">Team &amp; AI Copilot Chat</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Coordinate with staff and AI helpers with strict approval gates for money and stock.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setActiveSuiteTab('agentes')}
                      className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50 px-2 py-1 rounded"
                    >
                      Open AI Chat →
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-800 text-[11px] font-bold flex items-center justify-center">4</span>
                      <span className="text-xs font-bold text-slate-900">Custom Fields &amp; Templates</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Add custom business attributes and brand your document print templates.
                    </p>
                  </div>
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setActiveSuiteTab('customizer')}
                      className="text-[11px] font-bold text-blue-700 hover:text-blue-900 bg-blue-50 px-2 py-1 rounded"
                    >
                      Customize Fields →
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </section>

      {/* Alerts */}
      {error && (
        <div role="alert" className="p-3.5 rounded-lg border border-red-300 bg-red-50 text-xs font-semibold text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-lg border border-emerald-300 bg-emerald-50 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. REAL ESTATE SUITE (Strictly Isolated to Real Estate Companies)          */}
      {/* ========================================================================= */}
      {(isUserInternal ? (isCompanyRealEstate && activeSuiteTab === 'real_estate') : ['broker', 'buyer'].includes(user.role)) && (
        <div className="space-y-6">
          {/* Sub Navigation for Internal Roles */}
          {isUserInternal && (
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-300 w-fit">
              <button
                type="button"
                onClick={() => setReSubTab('units')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  reSubTab === 'units'
                    ? 'bg-white text-slate-900 font-bold shadow-xs border border-slate-300'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Unit Inventory Matrix ({reUnits.length})
              </button>
              <button
                type="button"
                onClick={() => setReSubTab('leads')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  reSubTab === 'leads'
                    ? 'bg-white text-slate-900 font-bold shadow-xs border border-slate-300'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Broker Leads &amp; Commissions ({reLeads.length})
              </button>
              <button
                type="button"
                onClick={() => setReSubTab('schedules')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  reSubTab === 'schedules'
                    ? 'bg-white text-slate-900 font-bold shadow-xs border border-slate-300'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Milestone Demand Schedules ({reSchedules.length})
              </button>
              <button
                type="button"
                onClick={() => setReSubTab('snags')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  reSubTab === 'snags'
                    ? 'bg-white text-slate-900 font-bold shadow-xs border border-slate-300'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Buyer Snag Desk ({reSnags.length})
              </button>
            </div>
          )}

          {/* Broker View or Internal Units Tab */}
          {(reSubTab === 'units' || user.role === 'broker' || user.role === 'buyer') && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    {user.role === 'buyer' ? 'My Booked Unit Inventory & Cost Sheet' : 'Visual Property Unit Inventory Matrix'}
                  </h2>
                  <p className="text-xs text-slate-600 font-medium">
                    {user.role === 'broker'
                      ? 'Browse real-time unit availability. Buyer identities are anonymized for channel partners.'
                      : user.role === 'buyer'
                      ? 'Detailed specifications and official cost breakdown for your booked apartment.'
                      : 'Tower and floor visual inventory matrix. Manage allocations, bookings, and instant cost sheets.'}
                  </p>
                </div>
                {isUserInternal && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openFileeModalForActiveTable('re_units', 'Real Estate Units')}
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-sky-300 bg-sky-50/70 hover:bg-sky-100 text-sky-900 text-xs font-semibold cursor-pointer shadow-2xs"
                      title="Import units from Excel, CSV, or documents"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-sky-700" />
                      <span>Smart Import</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddUnitModalOpen(true)}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer shadow-xs"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Unit</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Unit Matrix Cards Grid */}
              {reUnits.length === 0 ? (
                <div className="p-8 text-center bg-white rounded-xl border border-slate-300">
                  <p className="text-sm font-semibold text-slate-800">No property units registered yet.</p>
                  {isUserInternal && (
                    <button
                      type="button"
                      onClick={() => handleSwitchVertical('real_estate', true)}
                      className="mt-3 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                    >
                      Seed Demo Property Units
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {reUnits.map((unit) => {
                    const custom = parseCustomFields(unit.custom_fields);
                    const statusColor =
                      unit.status === 'Available'
                        ? 'border-emerald-300 bg-emerald-50/40 text-emerald-800'
                        : unit.status === 'Blocked'
                        ? 'border-amber-300 bg-amber-50/40 text-amber-800'
                        : unit.status === 'Booked'
                        ? 'border-sky-300 bg-sky-50/40 text-sky-800'
                        : 'border-slate-300 bg-slate-100 text-slate-800';

                    const badgeColor =
                      unit.status === 'Available'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : unit.status === 'Blocked'
                        ? 'bg-amber-100 text-amber-800 border-amber-300'
                        : unit.status === 'Booked'
                        ? 'bg-sky-100 text-sky-800 border-sky-300'
                        : 'bg-slate-200 text-slate-700 border-slate-300';

                    return (
                      <div
                        key={unit.id}
                        className={`ep-card p-4 rounded-xl border transition-all ${statusColor} hover:shadow-md flex flex-col justify-between`}
                      >
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <span className="font-mono text-xs font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-300">
                              {unit.tower_name} · Fl {unit.floor_number}
                            </span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${badgeColor}`}>
                              {unit.status}
                            </span>
                          </div>

                          <div className="my-2">
                            <h3 className="font-display text-lg font-bold text-slate-950">
                              Unit {unit.unit_number}
                            </h3>
                            <p className="text-xs text-slate-700 font-semibold mt-0.5">
                              {unit.unit_type} · {unit.carpet_area_sqft} sq.ft.
                            </p>
                          </div>

                          <div className="pt-2 border-t border-slate-200/80 space-y-1 text-xs">
                            <div className="flex justify-between">
                              <span className="text-slate-600">Base Price:</span>
                              <span className="font-mono font-bold text-slate-950">
                                {formatCurrency(unit.base_price, false, company.currency)}
                              </span>
                            </div>
                            {unit.booked_by_buyer_name && (
                              <div className="flex justify-between">
                                <span className="text-slate-600">Allottee:</span>
                                <span className="font-semibold text-slate-900 truncate max-w-[130px]">
                                  {unit.booked_by_buyer_name}
                                </span>
                              </div>
                            )}
                            {Boolean(custom.facing) && (
                              <div className="flex justify-between text-[11px]">
                                <span className="text-slate-500">Facing:</span>
                                <span className="font-medium text-slate-800">{String(custom.facing)}</span>
                              </div>
                            )}
                            {Boolean(custom.rera_carpet_id) && (
                              <div className="flex justify-between text-[11px]">
                                <span className="text-slate-500">RERA ID:</span>
                                <span className="font-mono text-slate-800">{String(custom.rera_carpet_id)}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="pt-3 mt-3 border-t border-slate-200/80 space-y-2">
                          <button
                            type="button"
                            onClick={() => handleRenderDocument('cost_sheet', unit.id)}
                            className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                          >
                            <FileText className="w-3.5 h-3.5 text-sky-600" />
                            <span>Cost Sheet PDF</span>
                          </button>

                          {isUserInternal && (
                            <div className="grid grid-cols-2 gap-1 pt-1">
                              {unit.status !== 'Available' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateUnitStatus(unit.id, 'Available')}
                                  className="h-6 px-1 rounded text-[10px] font-semibold bg-emerald-100 hover:bg-emerald-200 text-emerald-900 cursor-pointer"
                                >
                                  Mark Avail
                                </button>
                              )}
                              {unit.status !== 'Blocked' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateUnitStatus(unit.id, 'Blocked')}
                                  className="h-6 px-1 rounded text-[10px] font-semibold bg-amber-100 hover:bg-amber-200 text-amber-900 cursor-pointer"
                                >
                                  Mark Block
                                </button>
                              )}
                              {unit.status !== 'Booked' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateUnitStatus(unit.id, 'Booked')}
                                  className="h-6 px-1 rounded text-[10px] font-semibold bg-sky-100 hover:bg-sky-200 text-sky-900 cursor-pointer"
                                >
                                  Mark Booked
                                </button>
                              )}
                              {unit.status !== 'Sold' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateUnitStatus(unit.id, 'Sold')}
                                  className="h-6 px-1 rounded text-[10px] font-semibold bg-slate-200 hover:bg-slate-300 text-slate-900 cursor-pointer"
                                >
                                  Mark Sold
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Broker Leads & Commission Portal (Broker Role or Staff Leads Sub-Tab) */}
          {(reSubTab === 'leads' || user.role === 'broker') && (
            <section className="space-y-5">
              <BrokerLeadsManager
                user={user}
                leads={reLeads}
                units={reUnits}
                currency={company.currency}
                customFieldsDefs={customFieldsSchema.re_broker_leads || []}
                onLeadRegistered={loadRealEstateData}
              />
            </section>
          )}

          {/* Payment Schedules (Buyer Role or Staff Schedules Sub-Tab) */}
          {(reSubTab === 'schedules' || user.role === 'buyer') && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    {user.role === 'buyer' ? 'My Milestone Demand Schedule & Receipts' : 'Master Milestone Payment Ledger'}
                  </h2>
                  <p className="text-xs text-slate-600 font-medium">
                    Construction-linked payment milestones, verified demand letters, and cryptographically stamped receipts.
                  </p>
                </div>
              </div>

              <div className="ep-card overflow-hidden bg-white border border-slate-300 shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b-2 border-slate-300 font-mono text-[11px] font-bold text-slate-900 uppercase">
                        <th className="py-2.5 px-4">Milestone</th>
                        <th className="py-2.5 px-4">Unit #</th>
                        <th className="py-2.5 px-4">Buyer</th>
                        <th className="py-2.5 px-4">Due Date</th>
                        <th className="py-2.5 px-4">Amount</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {reSchedules.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-6 text-center text-slate-500 font-medium">
                            No milestone schedules generated yet. Book a property unit to trigger milestone schedules.
                          </td>
                        </tr>
                      ) : (
                        reSchedules.map((sched) => (
                          <tr key={sched.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-bold text-slate-900">
                              {sched.milestone_name}
                              <span className="block font-mono text-[11px] text-slate-500 font-normal">
                                {sched.percentage}% Allocation
                              </span>
                            </td>
                            <td className="py-3 px-4 font-mono font-bold text-slate-950">{sched.unit_number}</td>
                            <td className="py-3 px-4 font-medium text-slate-900">{sched.buyer_name}</td>
                            <td className="py-3 px-4 font-mono text-slate-700">{sched.due_date}</td>
                            <td className="py-3 px-4 font-mono font-bold text-slate-950">
                              {formatCurrency(sched.amount, false, company.currency)}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                                  sched.status === 'Paid'
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                    : sched.status === 'Demand_Raised'
                                    ? 'bg-sky-100 text-sky-800 border-sky-300'
                                    : 'bg-amber-100 text-amber-800 border-amber-300'
                                }`}
                              >
                                {sched.status}
                              </span>
                              {sched.receipt_number && (
                                <span className="block font-mono text-[10px] text-emerald-700 mt-0.5">
                                  {sched.receipt_number}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleRenderDocument('demand_letter', sched.id)}
                                  className="h-7 px-2.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                                >
                                  <FileText className="w-3 h-3 text-sky-600" />
                                  <span>{sched.status === 'Paid' ? 'Receipt PDF' : 'Demand PDF'}</span>
                                </button>
                                {isUserInternal && sched.status !== 'Paid' && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await apiRequest(`/api/verticals/real-estate/payment-schedules/${sched.id}`, {
                                        method: 'PATCH',
                                        body: JSON.stringify({ status: 'Paid' }),
                                      });
                                      setNotice(`Milestone marked as Paid.`);
                                      await loadRealEstateData();
                                    }}
                                    className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] cursor-pointer"
                                  >
                                    Mark Paid
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* Snag Tickets Desk (Buyer Role or Staff Snags Sub-Tab) */}
          {(reSubTab === 'snags' || user.role === 'buyer') && (
            <section className="space-y-4">
              <BuyerSnagDesk
                user={user}
                units={reUnits}
                snags={reSnags}
                onSnagCreated={loadRealEstateData}
              />
            </section>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. CONSTRUCTION SUITE (Strictly Isolated to Construction Companies)       */}
      {/* ========================================================================= */}
      {(isUserInternal ? (isCompanyConstruction && activeSuiteTab === 'construction') : isTechnicalConstruction) && (
        <div className="space-y-6">
          {/* Sub Navigation for Internal Roles */}
          {isUserInternal && (
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-300 w-fit">
              <button
                type="button"
                onClick={() => setConstSubTab('boq')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  constSubTab === 'boq'
                    ? 'bg-white text-slate-900 font-bold shadow-xs border border-slate-300'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                BOQ &amp; Site Store Ledger ({constBoq.length})
              </button>
              <button
                type="button"
                onClick={() => setConstSubTab('dpr')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  constSubTab === 'dpr'
                    ? 'bg-white text-slate-900 font-bold shadow-xs border border-slate-300'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Daily Progress Reports (DPR) ({constDprs.length})
              </button>
              <button
                type="button"
                onClick={() => setConstSubTab('ra_bills')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  constSubTab === 'ra_bills'
                    ? 'bg-white text-slate-900 font-bold shadow-xs border border-slate-300'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Subcontractor RA Bills ({constRaBills.length})
              </button>
              <button
                type="button"
                onClick={() => setConstSubTab('rfis')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  constSubTab === 'rfis'
                    ? 'bg-white text-slate-900 font-bold shadow-xs border border-slate-300'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Architect Drawings &amp; RFIs ({constRfis.length})
              </button>
            </div>
          )}

          {/* BOQ & Site Store Ledger (Internal Staff or Referenced by Engineers) */}
          {(constSubTab === 'boq' && isUserInternal) && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Bill of Quantities (BOQ) &amp; Site Store Ledger
                  </h2>
                  <p className="text-xs text-slate-600 font-medium">
                    Itemized work quantities, contract rates, cumulative site executions, and real-time site store inventory.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openFileeModalForActiveTable('const_boq_items', 'BOQ Items')}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-sky-300 bg-sky-50/70 hover:bg-sky-100 text-sky-900 text-xs font-semibold cursor-pointer shadow-2xs"
                    title="Import BOQ items from Excel, CSV, or site documents"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-sky-700" />
                    <span>Smart Import</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddBoqModalOpen(true)}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer shadow-xs"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add BOQ Item</span>
                  </button>
                </div>
              </div>

              <div className="ep-card overflow-hidden bg-white border border-slate-300 shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b-2 border-slate-300 font-mono text-[11px] font-bold text-slate-900 uppercase">
                        <th className="py-2.5 px-4">Item Code</th>
                        <th className="py-2.5 px-4">Project &amp; Description</th>
                        <th className="py-2.5 px-4">UoM</th>
                        <th className="py-2.5 px-4">Estimated Qty</th>
                        <th className="py-2.5 px-4">Executed Qty (%)</th>
                        <th className="py-2.5 px-4">Unit Rate</th>
                        <th className="py-2.5 px-4">Site Store Stock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {constBoq.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-6 text-center text-slate-500 font-medium">
                            No BOQ items added yet. Click &quot;Add BOQ Item&quot; or seed demo data.
                          </td>
                        </tr>
                      ) : (
                        constBoq.map((item) => {
                          const est = Number(item.total_estimated_qty) || 1;
                          const exec = Number(item.executed_qty) || 0;
                          const pct = Math.min(100, Math.round((exec / est) * 100));

                          return (
                            <tr key={item.id} className="hover:bg-slate-50">
                              <td className="py-3 px-4 font-mono font-bold text-blue-900">{item.item_code}</td>
                              <td className="py-3 px-4">
                                <span className="font-bold text-slate-950 block">{item.description}</span>
                                <span className="text-[11px] text-slate-500 font-medium">{item.project_name}</span>
                              </td>
                              <td className="py-3 px-4 font-mono text-slate-700">{item.uom}</td>
                              <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                                {Number(item.total_estimated_qty).toLocaleString()}
                              </td>
                              <td className="py-3 px-4">
                                <div className="space-y-1">
                                  <div className="flex justify-between font-mono text-[11px] font-bold text-slate-900">
                                    <span>{exec.toLocaleString()}</span>
                                    <span>{pct}%</span>
                                  </div>
                                  <div className="w-32 h-2 bg-slate-200 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-emerald-600 rounded-full transition-all"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-4 font-mono text-slate-900">
                                {formatCurrency(item.unit_rate, false, company.currency)}
                              </td>
                              <td className="py-3 px-4 font-mono font-bold text-slate-900">
                                {Number(item.site_store_stock).toLocaleString()} {item.uom}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* Mobile-First Site Engineer DPR & Muster Roll Console */}
          {(constSubTab === 'dpr' || user.role === 'site_engineer') && (
            <section className="space-y-5">
              <SiteEngineerDprConsole
                user={user}
                boqItems={constBoq}
                dprs={constDprs}
                customFieldsDefs={customFieldsSchema.const_dprs || []}
                onDprSubmitted={() => {
                  void loadConstructionData();
                }}
              />
            </section>
          )}

          {/* Vendor / Subcontractor RA Bill Portal */}
          {(constSubTab === 'ra_bills' || user.role === 'vendor_subcontractor') && (
            <section className="space-y-5">
              <VendorRaBillManager
                user={user}
                raBills={constRaBills}
                purchaseOrders={purchaseOrders}
                currency={company.currency}
                customFieldsDefs={customFieldsSchema.const_ra_bills || []}
                onRaBillSubmitted={loadConstructionData}
                onRenderDocument={handleRenderDocument}
                onUpdateStatus={handleUpdateRaBillStatus}
              />
            </section>
          )}

          {/* Architect / Consultant Drawing & RFI Sign-Off Portal */}
          {(constSubTab === 'rfis' || user.role === 'architect_consultant') && (
            <section className="space-y-5">
              <ArchitectRfiManager
                user={user}
                rfis={constRfis}
                onRfiCreated={loadConstructionData}
                onOpenSignoffModal={(rfi) => {
                  setSignoffModalRfi(rfi);
                  setSignoffStatus(rfi.status === 'Pending_Inspection' ? 'Approved' : (rfi.status as any));
                  setSignoffNotes(rfi.signoff_notes || '');
                }}
              />
            </section>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. ZERO-FORK CUSTOMIZER (Admin Only)                                      */}
      {/* ========================================================================= */}
      {isUserInternal && activeSuiteTab === 'customizer' && user.role === 'admin' && (
        <section className="space-y-6">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-300 w-fit">
            <button
              type="button"
              onClick={() => setCustomizerSubTab('schema')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                customizerSubTab === 'schema'
                  ? 'bg-white text-slate-900 font-bold shadow-xs border border-slate-300'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Custom Fields Schema Builder
            </button>
            <button
              type="button"
              onClick={() => setCustomizerSubTab('terminology')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                customizerSubTab === 'terminology'
                  ? 'bg-white text-slate-900 font-bold shadow-xs border border-slate-300'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Terminology Map Overrides
            </button>
            <button
              type="button"
              onClick={() => setCustomizerSubTab('templates')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                customizerSubTab === 'templates'
                  ? 'bg-white text-slate-900 font-bold shadow-xs border border-slate-300'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              HTML-to-PDF Template Editor
            </button>
          </div>

          {customizerSubTab === 'schema' && (
            <CustomFieldSchemaBuilder
              currentSchema={customFieldsSchema}
              onSchemaSaved={(next) => {
                setCustomFieldsSchema(next);
                if (onCompanyUpdated) onCompanyUpdated({ customFieldsSchema: next });
                setNotice('Custom fields schema updated successfully.');
              }}
            />
          )}

          {customizerSubTab === 'terminology' && (
            <TerminologyMapCustomizer
              currentMap={terminologyMap}
              onMapSaved={(next) => {
                setTerminologyMap(next);
                if (onCompanyUpdated) onCompanyUpdated({ terminologyMap: next });
                setNotice('Terminology map updated. Module labels in sidebar have refreshed.');
              }}
            />
          )}

          {customizerSubTab === 'templates' && (
            <HtmlTemplateEditor
              templates={templates}
              onTemplateSaved={() => {
                void loadConfigData();
                setNotice('Document template saved successfully.');
              }}
              onPreview={(templateType, recordId) => handleRenderDocument(templateType, recordId)}
            />
          )}
        </section>
      )}

      {/* ========================================================================= */}
      {/* 4. MINERU DOCUMENT AI (Internal Staff + Technical Construction Stakeholders)*/}
      {/* ========================================================================= */}
      {isMineruAllowed && activeSuiteTab === 'mineru' && (
        <MineruDocumentAiView
          user={user}
          company={company}
          onNotice={setNotice}
          onError={setError}
        />
      )}

      {/* ========================================================================= */}
      {/* 5. AGENTES-CHAT & MCP HUB (Internal Staff)                                 */}
      {/* ========================================================================= */}
      {isAgentesAllowed && activeSuiteTab === 'agentes' && (
        <AgentesMcpHubView
          user={user}
          company={company}
          onNotice={setNotice}
          onError={setError}
        />
      )}

      {/* ========================================================================= */}
      {/* 4. MODALS: Document Preview Modal                                         */}
      {/* ========================================================================= */}
      {previewModalOpen && previewContent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Document PDF Preview"
        >
          <div className="relative w-full max-w-4xl bg-white rounded-xl shadow-2xl border border-slate-300 flex flex-col max-h-[90vh] overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-sky-700" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  {previewContent.title}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const iframe = document.getElementById('doc-preview-frame') as HTMLIFrameElement;
                    if (iframe && iframe.contentWindow) {
                      iframe.contentWindow.focus();
                      iframe.contentWindow.print();
                    } else {
                      window.print();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer shadow-2xs"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save as PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 p-6 overflow-y-auto bg-slate-100/50">
              <iframe
                id="doc-preview-frame"
                srcDoc={previewContent.html}
                title="Rendered Document Preview"
                className="w-full h-[650px] bg-white rounded-lg shadow-sm border border-slate-300"
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal: Architect Sign-off */}
      {signoffModalRfi && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Architect RFI Inspection Sign-off"
        >
          <div className="relative w-full max-w-lg bg-white rounded-xl shadow-2xl border border-slate-300 p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Architect Inspection Sign-off
                </h3>
                <p className="font-mono text-xs text-sky-800 font-semibold">
                  {signoffModalRfi.rfi_code} · {signoffModalRfi.drawing_number}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSignoffModalRfi(null)}
                className="p-1 rounded text-slate-500 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <span className="block text-xs font-bold text-slate-900 mb-1">Inspection Status</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['Approved', 'Corrections_Required', 'Rejected'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSignoffStatus(st)}
                      className={`py-2 px-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        signoffStatus === st
                          ? st === 'Approved'
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : st === 'Corrections_Required'
                            ? 'bg-amber-600 border-amber-600 text-white'
                            : 'bg-red-600 border-red-600 text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {st.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="signoff-remarks" className="block text-xs font-bold text-slate-900 mb-1">
                  Architect Inspection Notes &amp; Structural Checklist Remarks
                </label>
                <textarea
                  id="signoff-remarks"
                  rows={4}
                  value={signoffNotes}
                  onChange={(e) => setSignoffNotes(e.target.value)}
                  placeholder="Verified rebar spacing, concrete slump test certificates, and dowel cover thickness..."
                  className="w-full p-2.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setSignoffModalRfi(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitSignoff}
                className="px-4 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                Submit Sign-off
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add Unit */}
      {addUnitModalOpen && (
        <AddUnitModal
          customFieldsDefs={customFieldsSchema.re_units || []}
          currency={company.currency}
          onClose={() => setAddUnitModalOpen(false)}
          onAdded={() => {
            setAddUnitModalOpen(false);
            setNotice('Unit added successfully.');
            void loadRealEstateData();
          }}
        />
      )}

      {/* Modal: Add BOQ Item */}
      {addBoqModalOpen && (
        <AddBoqModal
          customFieldsDefs={customFieldsSchema.const_boq_items || []}
          currency={company.currency}
          onClose={() => setAddBoqModalOpen(false)}
          onAdded={() => {
            setAddBoqModalOpen(false);
            setNotice('BOQ Item added successfully.');
            void loadConstructionData();
          }}
        />
      )}

      {/* Modal: Filee Universal Auto-Field Importer */}
      <FileeImportModal
        isOpen={fileeModalOpen}
        onClose={() => setFileeModalOpen(false)}
        moduleKey={activeSuiteTab === 'real_estate' ? 'real_estate' : activeSuiteTab === 'construction' ? 'construction' : undefined}
        entityKey={fileeTargetEntity}
        entityLabel={fileeTargetLabel}
        onImported={(count) => {
          setNotice(`Successfully imported ${count} ${fileeTargetLabel} records via Smart Auto-Mapper.`);
          void loadRealEstateData();
          void loadConstructionData();
        }}
      />

      {/* Modal: Change Category / Currency */}
      {changeCategoryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Change Workspace Category and Currency"
        >
          <div className="relative w-full max-w-xl bg-white rounded-xl shadow-2xl border border-slate-300 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2.5">
                <Sliders className="w-5 h-5 text-sky-700" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  Workspace Category &amp; Operating Currency
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setChangeCategoryModalOpen(false)}
                className="p-1 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSwitchCategoryAndCurrency(modalCategory, modalCurrency, modalSeedData);
              }}
              className="p-6 space-y-5"
            >
              <div>
                <label className="block text-xs font-bold text-slate-900 mb-2">
                  1. Choose Your Primary Business Category
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setModalCategory('general')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      modalCategory === 'general'
                        ? 'border-sky-500 bg-sky-50/70 ring-2 ring-sky-500/20 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="w-7 h-7 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center">
                          <Layers className="w-4 h-4" />
                        </span>
                        {modalCategory === 'general' && (
                          <span className="w-4 h-4 rounded-full bg-sky-600 text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-slate-900">General Business</div>
                      <div className="text-[11px] text-slate-500 mt-1 leading-snug">
                        Sales, Invoicing, Inventory &amp; HR
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModalCategory('real_estate')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      modalCategory === 'real_estate'
                        ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/20 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                          <Building2 className="w-4 h-4" />
                        </span>
                        {modalCategory === 'real_estate' && (
                          <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-slate-900">Real Estate Suite</div>
                      <div className="text-[11px] text-slate-500 mt-1 leading-snug">
                        Towers, Units, Leads &amp; Buyer Payments
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModalCategory('construction')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      modalCategory === 'construction'
                        ? 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-500/20 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                          <HardHat className="w-4 h-4" />
                        </span>
                        {modalCategory === 'construction' && (
                          <span className="w-4 h-4 rounded-full bg-amber-600 text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-slate-900">Construction Suite</div>
                      <div className="text-[11px] text-slate-500 mt-1 leading-snug">
                        BOQ, Site DPR, Contractor Bills &amp; RFIs
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="modal-operating-currency" className="block text-xs font-bold text-slate-900 mb-1">
                  2. Operating Currency (Worldwide)
                </label>
                <select
                  id="modal-operating-currency"
                  value={modalCurrency}
                  onChange={(e) => setModalCurrency(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 font-medium transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] cursor-pointer"
                >
                  {WORLD_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Updates currency formatting and symbols across all tables, forms, and documents.
                </p>
              </div>

              <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-lg border border-slate-200">
                <input
                  id="modal-seed-checkbox"
                  type="checkbox"
                  checked={modalSeedData}
                  onChange={(e) => setModalSeedData(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
                <label htmlFor="modal-seed-checkbox" className="text-xs font-medium text-slate-700 cursor-pointer">
                  Auto-seed sample records &amp; documents for the chosen category
                </label>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setChangeCategoryModalOpen(false)}
                  disabled={actionLoading}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-2 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs font-bold transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {actionLoading ? 'Updating Workspace...' : 'Save & Update Workspace'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// SUB-COMPONENTS
// =========================================================================

// --- 1. Broker Leads & Commissions Component ---
function BrokerLeadsManager({
  user,
  leads,
  units,
  currency,
  customFieldsDefs,
  onLeadRegistered,
}: {
  user: UserProfile;
  leads: ReBrokerLead[];
  units: ReUnit[];
  currency?: string;
  customFieldsDefs: CustomFieldDef[];
  onLeadRegistered: () => void;
}) {
  const [leadName, setLeadName] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [interestedProject, setInterestedProject] = useState('Meridian Towers Phase 1');
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [dealValue, setDealValue] = useState<number>(1200000);
  const [commissionPct, setCommissionPct] = useState<number>(2.0);
  const [customFields, setCustomFields] = useState<Record<string, any>>({});

  const [submitting, setSubmitting] = useState(false);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const estimatedCommission = useMemo(() => {
    return (dealValue * (commissionPct / 100)) || 0;
  }, [dealValue, commissionPct]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setConflictError(null);
    setSuccessNotice(null);
    setSubmitting(true);

    try {
      await apiRequest('/api/verticals/real-estate/broker-leads', {
        method: 'POST',
        body: JSON.stringify({
          leadName,
          leadEmail,
          leadPhone,
          interestedProject,
          unitId: selectedUnitId,
          dealValue,
          commissionPct,
          customFields,
        }),
      });

      setSuccessNotice(`Lead "${leadName}" registered successfully! Brokerage commission calculation logged.`);
      setLeadName('');
      setLeadEmail('');
      setLeadPhone('');
      onLeadRegistered();
    } catch (err: any) {
      if (err.message && err.message.includes('Duplicate lead conflict')) {
        setConflictError(err.message);
      } else {
        setConflictError(err.message || 'Failed to register lead.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Registration Form */}
      <form onSubmit={handleSubmit} className="ep-card p-5 bg-white border border-slate-300 shadow-xs space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">
            Channel Partner Lead Registration &amp; Commission Lock
          </h3>
          <p className="text-xs text-slate-600 font-medium">
            Register prospective clients with automated duplicate protection across phone and email.
          </p>
        </div>

        {conflictError && (
          <div role="alert" className="p-3 rounded-lg border border-red-300 bg-red-50 text-xs font-bold text-red-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{conflictError}</span>
          </div>
        )}

        {successNotice && (
          <div className="p-3 rounded-lg border border-emerald-300 bg-emerald-50 text-xs font-bold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{successNotice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">
              Client Full Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={leadName}
              onChange={(e) => setLeadName(e.target.value)}
              placeholder="e.g. Vikram Malhotra"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">
              Client Email <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              required
              value={leadEmail}
              onChange={(e) => setLeadEmail(e.target.value)}
              placeholder="e.g. vikram@investments.com"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">
              Client Phone <span className="text-red-500">*</span>
            </label>
            <input
              type="tel"
              required
              value={leadPhone}
              onChange={(e) => setLeadPhone(e.target.value)}
              placeholder="+1-555-882-9911"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Interested Project</label>
            <input
              type="text"
              value={interestedProject}
              onChange={(e) => setInterestedProject(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">
              Estimated Deal Value ({getCurrencySymbol(currency).trim()})
            </label>
            <input
              type="number"
              value={dealValue}
              onChange={(e) => setDealValue(Number(e.target.value))}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Agreed Commission (%)</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                step="0.25"
                value={commissionPct}
                onChange={(e) => setCommissionPct(Number(e.target.value))}
                className="w-24 h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-300 whitespace-nowrap">
                Est. Brokerage: {formatCurrency(estimatedCommission, false, currency)}
              </span>
            </div>
          </div>
        </div>

        {/* Dynamic Custom Fields */}
        {customFieldsDefs.length > 0 && (
          <div className="pt-3 border-t border-slate-200">
            <span className="block text-xs font-bold text-slate-900 mb-2">Zero-Fork Custom Attributes:</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {customFieldsDefs.map((def) => (
                <div key={def.key}>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">{def.label}</label>
                  {def.type === 'select' ? (
                    <select
                      value={customFields[def.key] || ''}
                      onChange={(e) => setCustomFields({ ...customFields, [def.key]: e.target.value })}
                      className="w-full h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-900"
                    >
                      <option value="">Select option</option>
                      {(def.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={def.type}
                      value={customFields[def.key] || ''}
                      onChange={(e) => setCustomFields({ ...customFields, [def.key]: e.target.value })}
                      className="w-full h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-900"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs font-semibold shadow-xs cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{submitting ? 'Verifying & Registering...' : 'Register Lead & Lock Commission'}</span>
          </button>
        </div>
      </form>

      {/* Leads & Brokerage Ledger */}
      <div className="ep-card overflow-hidden bg-white border border-slate-300 shadow-xs">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <span className="font-display text-sm font-bold text-slate-900">
            Registered Leads &amp; Commission Ledger ({leads.length})
          </span>
          <span className="text-xs font-mono text-slate-600">Company-wide Conflict Gate Active</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 border-b-2 border-slate-300 font-mono text-[11px] font-bold text-slate-900 uppercase">
                <th className="py-2.5 px-4">Client</th>
                <th className="py-2.5 px-4">Contact</th>
                <th className="py-2.5 px-4">Project</th>
                <th className="py-2.5 px-4">Deal Value</th>
                <th className="py-2.5 px-4">Commission</th>
                <th className="py-2.5 px-4">Stage</th>
                <th className="py-2.5 px-4">Payout Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {leads.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-500 font-medium">
                    No leads registered yet. Submit your first client above.
                  </td>
                </tr>
              ) : (
                leads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-bold text-slate-950">{lead.lead_name}</td>
                    <td className="py-3 px-4 font-mono text-slate-600">
                      <div>{lead.lead_email}</div>
                      <div>{lead.lead_phone}</div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">{lead.interested_project}</td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-950">
                      {formatCurrency(lead.deal_value, false, currency)}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-emerald-800">
                      {formatCurrency(lead.commission_amount, false, currency)}
                      <span className="block text-[10px] text-slate-500 font-normal">({lead.commission_pct}%)</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-800 border border-slate-300">
                        {lead.stage}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                          lead.commission_status === 'Paid'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : lead.commission_status === 'Approved'
                            ? 'bg-sky-100 text-sky-800 border-sky-300'
                            : 'bg-amber-100 text-amber-800 border-amber-300'
                        }`}
                      >
                        {lead.commission_status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// --- 2. Buyer Handover Snag Desk Component ---
function BuyerSnagDesk({
  user,
  units,
  snags,
  onSnagCreated,
}: {
  user: UserProfile;
  units: ReUnit[];
  snags: ReSnagTicket[];
  onSnagCreated: () => void;
}) {
  const [selectedUnitId, setSelectedUnitId] = useState(units[0]?.id || '');
  const [category, setCategory] = useState('Civil');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedUnitId) return;
    setSubmitting(true);
    setNotice(null);
    try {
      const selectedUnit = units.find((u) => u.id === selectedUnitId);
      await apiRequest('/api/verticals/real-estate/snags', {
        method: 'POST',
        body: JSON.stringify({
          unitId: selectedUnitId,
          unitNumber: selectedUnit?.unit_number || 'Unit',
          category,
          description,
        }),
      });
      setNotice('Snag ticket lodged with facilities engineering.');
      setDescription('');
      onSnagCreated();
    } catch {
      // Handled
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Submit Snag Ticket */}
      <form onSubmit={handleSubmit} className="ep-card p-5 bg-white border border-slate-300 shadow-xs space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">
            Handover Snag Ticket Submission Desk
          </h3>
          <p className="text-xs text-slate-600 font-medium">
            Log cosmetic defects, plumbing observations, or electrical snags prior to final keys handover.
          </p>
        </div>

        {notice && (
          <div className="p-3 rounded-lg border border-emerald-300 bg-emerald-50 text-xs font-bold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{notice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Booked Unit</label>
            <select
              value={selectedUnitId}
              onChange={(e) => setSelectedUnitId(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900"
            >
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  Unit {u.unit_number} ({u.tower_name})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Snag Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900"
            >
              <option value="Civil">Civil / Plaster &amp; Masonry</option>
              <option value="Carpentry">Carpentry &amp; Door Hardware</option>
              <option value="Electrical">Electrical &amp; Switchgear</option>
              <option value="Plumbing">Plumbing &amp; Sanitary Fixtures</option>
              <option value="Finishing">Painting &amp; Silicone Sealants</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-900 mb-1">Defect Description</label>
          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Master bedroom balcony sliding door lock latch sticking..."
            className="w-full p-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer shadow-xs"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Submit Snag Ticket</span>
          </button>
        </div>
      </form>

      {/* Snag Tickets Tracker */}
      <div className="ep-card overflow-hidden bg-white border border-slate-300 shadow-xs">
        <div className="p-4 bg-slate-50 border-b border-slate-200">
          <span className="font-display text-sm font-bold text-slate-900">
            Handover Snag Tickets Register ({snags.length})
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 border-b-2 border-slate-300 font-mono text-[11px] font-bold text-slate-900 uppercase">
                <th className="py-2.5 px-4">Unit #</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Description</th>
                <th className="py-2.5 px-4">Logged By</th>
                <th className="py-2.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {snags.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-500 font-medium">
                    No snag tickets registered. Clean handover inspection verified.
                  </td>
                </tr>
              ) : (
                snags.map((snag) => (
                  <tr key={snag.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-950">{snag.unit_number}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{snag.category}</td>
                    <td className="py-3 px-4 text-slate-800 font-medium">{snag.description}</td>
                    <td className="py-3 px-4 font-medium text-slate-700">{snag.buyer_name}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                          snag.status === 'Resolved' || snag.status === 'Verified'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : snag.status === 'In_Progress'
                            ? 'bg-sky-100 text-sky-800 border-sky-300'
                            : 'bg-amber-100 text-amber-800 border-amber-300'
                        }`}
                      >
                        {snag.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// --- 3. Mobile-First Site Engineer DPR Console Component ---
function SiteEngineerDprConsole({
  user,
  boqItems,
  dprs,
  customFieldsDefs,
  onDprSubmitted,
}: {
  user: UserProfile;
  boqItems: ConstBoqItem[];
  dprs: ConstDpr[];
  customFieldsDefs: CustomFieldDef[];
  onDprSubmitted: () => void;
}) {
  const [projectName, setProjectName] = useState('Meridian Heights Tower 1');
  const [selectedBoqId, setSelectedBoqId] = useState(boqItems[0]?.id || '');
  const [completedQty, setCompletedQty] = useState<number>(15.5);
  const [weather, setWeather] = useState('Clear');
  const [workSummary, setWorkSummary] = useState('');
  const [skilledCount, setSkilledCount] = useState<number>(12);
  const [unskilledCount, setUnskilledCount] = useState<number>(24);
  const [materialRequested, setMaterialRequested] = useState('Ready-Mix Concrete M30');
  const [materialQty, setMaterialQty] = useState<number>(18.0);
  const [photoUrl, setPhotoUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const totalCrew = skilledCount + unskilledCount;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setNotice(null);

    try {
      await apiRequest('/api/verticals/construction/dprs', {
        method: 'POST',
        body: JSON.stringify({
          projectName,
          reportDate: new Date().toISOString().slice(0, 10),
          weather,
          workSummary,
          completedQty,
          boqItemId: selectedBoqId,
          skilledLabourCount: skilledCount,
          unskilledLabourCount: unskilledCount,
          materialRequested,
          materialQty,
          photoUrls: photoUrl ? [photoUrl] : [],
        }),
      });

      setNotice('Daily Progress Report submitted. BOQ executed quantity atomically incremented!');
      setWorkSummary('');
      onDprSubmitted();
    } catch {
      // Handled
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Mobile-Friendly DPR Form Card */}
      <form onSubmit={handleSubmit} className="ep-card p-5 bg-white border border-slate-300 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Site Engineer Daily Progress Report (DPR) Console
            </h3>
            <p className="text-xs text-slate-600 font-medium">
              Touch-optimized for mobile field tablets. Logs labour muster roll, site progress, and auto-updates BOQ execution.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-amber-50 text-amber-800 border border-amber-300">
            Crew: {totalCrew} On-Site
          </span>
        </div>

        {notice && (
          <div className="p-3 rounded-lg border border-emerald-300 bg-emerald-50 text-xs font-bold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{notice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Project Name</label>
            <input
              type="text"
              required
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-medium text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Linked BOQ Item</label>
            <select
              value={selectedBoqId}
              onChange={(e) => setSelectedBoqId(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900"
            >
              <option value="">None / General Work</option>
              {boqItems.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.item_code} - {b.description.slice(0, 24)}...
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Today's Executed Qty</label>
            <input
              type="number"
              step="0.1"
              value={completedQty}
              onChange={(e) => setCompletedQty(Number(e.target.value))}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono font-bold text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Weather Condition</label>
            <select
              value={weather}
              onChange={(e) => setWeather(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900"
            >
              <option value="Clear">Clear / Sunny (32°C)</option>
              <option value="Cloudy">Overcast / Cloudy</option>
              <option value="Rainy">Heavy Rain (Site Stoppage)</option>
              <option value="Extreme Heat">Extreme Heat Advisory</option>
            </select>
          </div>
        </div>

        {/* Labour Muster Roll */}
        <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
          <span className="block text-xs font-bold text-slate-900">Labour Muster Roll (Today's Workforce)</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Skilled Trades (Masons, Fitters, Welders)</label>
              <input
                type="number"
                value={skilledCount}
                onChange={(e) => setSkilledCount(Number(e.target.value))}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Unskilled Labour &amp; Helpers</label>
              <input
                type="number"
                value={unskilledCount}
                onChange={(e) => setUnskilledCount(Number(e.target.value))}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
              />
            </div>
          </div>
        </div>

        {/* Work Summary & Material Request */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Work Summary</label>
            <textarea
              required
              rows={3}
              value={workSummary}
              onChange={(e) => setWorkSummary(e.target.value)}
              placeholder="Completed shuttering and reinforcement inspection on 5th floor beam grid B2-D4..."
              className="w-full p-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-900"
            />
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-900 mb-1">Site Store Material Requisition</label>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Material (e.g. M30 RMC)"
                  value={materialRequested}
                  onChange={(e) => setMaterialRequested(e.target.value)}
                  className="col-span-2 h-9 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-900"
                />
                <input
                  type="number"
                  placeholder="Qty"
                  value={materialQty}
                  onChange={(e) => setMaterialQty(Number(e.target.value))}
                  className="h-9 px-2.5 rounded-lg border border-slate-300 text-xs font-mono font-bold text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-900 mb-1">Site Photo Verification URL</label>
              <input
                type="url"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://images.unsplash.com/photo-construction-sample..."
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs font-mono text-slate-900"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer shadow-xs"
          >
            <Check className="w-4 h-4" />
            <span>Submit DPR &amp; Increment BOQ</span>
          </button>
        </div>
      </form>

      {/* Submitted DPRs Feed */}
      <div className="ep-card overflow-hidden bg-white border border-slate-300 shadow-xs">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <span className="font-display text-sm font-bold text-slate-900">
            Daily Progress Reports Feed ({dprs.length})
          </span>
        </div>
        <div className="divide-y divide-slate-200">
          {dprs.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 font-medium">
              No DPRs logged yet today. Submit your first progress report above.
            </div>
          ) : (
            dprs.map((dpr) => (
              <div key={dpr.id} className="p-4 hover:bg-slate-50 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900">{dpr.report_date}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-300">
                      {dpr.weather}
                    </span>
                    <span className="font-semibold text-xs text-slate-900">{dpr.project_name}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono font-semibold text-slate-700">
                    <span>Skilled: {dpr.skilled_labour_count}</span>
                    <span>Unskilled: {dpr.unskilled_labour_count}</span>
                    <span className="font-bold text-emerald-700">Executed: {dpr.completed_qty}</span>
                  </div>
                </div>
                <p className="text-xs text-slate-800 font-medium leading-relaxed">{dpr.work_summary}</p>
                {dpr.material_requested && (
                  <div className="text-[11px] font-mono text-slate-600">
                    Material Requisition: {dpr.material_qty} {dpr.material_requested}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// --- 4. Vendor / Subcontractor RA Bills Component ---
function VendorRaBillManager({
  user,
  raBills,
  purchaseOrders,
  currency,
  customFieldsDefs,
  onRaBillSubmitted,
  onRenderDocument,
  onUpdateStatus,
}: {
  user: UserProfile;
  raBills: ConstRaBill[];
  purchaseOrders: InvPurchaseOrder[];
  currency?: string;
  customFieldsDefs: CustomFieldDef[];
  onRaBillSubmitted: () => void;
  onRenderDocument: (type: 'purchase_order' | 'ra_bill', id: string) => void;
  onUpdateStatus: (id: string, st: 'Verified' | 'Approved' | 'Paid' | 'Rejected') => void;
}) {
  const [poNumber, setPoNumber] = useState(purchaseOrders[0]?.po_number || 'PO-2026-001');
  const [projectName, setProjectName] = useState('Meridian Heights Tower 1');
  const [billNumber, setBillNumber] = useState('RA-BILL-004');
  const [workDescription, setWorkDescription] = useState('Structural Concrete Pour & Rebar Fixing (Floor 09)');
  const [measuredQty, setMeasuredQty] = useState<number>(120.0);
  const [uom, setUom] = useState('CUM');
  const [grossAmount, setGrossAmount] = useState<number>(45000);
  const [retentionPct, setRetentionPct] = useState<number>(5.0);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const netPayable = useMemo(() => {
    return grossAmount * (1 - retentionPct / 100);
  }, [grossAmount, retentionPct]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setNotice(null);

    try {
      await apiRequest('/api/verticals/construction/ra-bills', {
        method: 'POST',
        body: JSON.stringify({
          poNumber,
          projectName,
          billNumber,
          workDescription,
          measuredQty,
          uom,
          grossAmount,
          retentionPct,
        }),
      });

      setNotice(`RA Bill ${billNumber} submitted with ${retentionPct}% retention withheld.`);
      onRaBillSubmitted();
    } catch {
      // Handled
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Assigned Purchase Orders Table */}
      <div className="ep-card overflow-hidden bg-white border border-slate-300 shadow-xs">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <span className="font-display text-sm font-bold text-slate-900">
            Assigned Purchase Orders ({purchaseOrders.length})
          </span>
          <span className="text-xs text-slate-500">Official contract commitments</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 border-b-2 border-slate-300 font-mono text-[11px] font-bold text-slate-900 uppercase">
                <th className="py-2.5 px-4">PO Number</th>
                <th className="py-2.5 px-4">Supplier / Subcontractor</th>
                <th className="py-2.5 px-4">Expected Date</th>
                <th className="py-2.5 px-4">Total Amount</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Contract Document</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {purchaseOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-500 font-medium">
                    No purchase orders allocated to your vendor account yet.
                  </td>
                </tr>
              ) : (
                purchaseOrders.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-blue-900">{po.po_number}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{po.supplier_name}</td>
                    <td className="py-3 px-4 font-mono text-slate-600">{po.expected_date}</td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-950">
                      {formatCurrency(po.total_amount, false, currency)}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-800 border border-slate-300">
                        {po.status}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onRenderDocument('purchase_order', po.id)}
                        className="h-7 px-2.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                      >
                        <FileText className="w-3 h-3 text-sky-600" />
                        <span>View PO PDF</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* RA Bill Submission Form */}
      <form onSubmit={handleSubmit} className="ep-card p-5 bg-white border border-slate-300 shadow-xs space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">
            Running Account (RA) Bill Measurement Submission
          </h3>
          <p className="text-xs text-slate-600 font-medium">
            Submit measurement progress against approved Purchase Orders with automatic retention calculations.
          </p>
        </div>

        {notice && (
          <div className="p-3 rounded-lg border border-emerald-300 bg-emerald-50 text-xs font-bold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{notice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Linked PO Number</label>
            <input
              type="text"
              required
              value={poNumber}
              onChange={(e) => setPoNumber(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono font-bold text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Bill / Invoice Number</label>
            <input
              type="text"
              required
              value={billNumber}
              onChange={(e) => setBillNumber(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono font-bold text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Project Name</label>
            <input
              type="text"
              required
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-medium text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Measured Quantity &amp; UoM</label>
            <div className="flex gap-2">
              <input
                type="number"
                value={measuredQty}
                onChange={(e) => setMeasuredQty(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono font-bold text-slate-900"
              />
              <input
                type="text"
                value={uom}
                onChange={(e) => setUom(e.target.value)}
                className="w-16 h-9 px-2 rounded-lg border border-slate-300 text-xs font-mono font-bold text-slate-900"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-900 mb-1">Work Description</label>
          <input
            type="text"
            required
            value={workDescription}
            onChange={(e) => setWorkDescription(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-medium text-slate-900"
          />
        </div>

        <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Gross Amount ({getCurrencySymbol(currency).trim()})
              </label>
              <input
                type="number"
                value={grossAmount}
                onChange={(e) => setGrossAmount(Number(e.target.value))}
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900 w-36"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Retention Withheld (%)</label>
              <input
                type="number"
                step="0.5"
                value={retentionPct}
                onChange={(e) => setRetentionPct(Number(e.target.value))}
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900 w-24"
              />
            </div>
          </div>

          <div className="text-right">
            <span className="block text-[11px] font-bold text-slate-600">Net Payable Claim:</span>
            <span className="text-base font-mono font-bold text-blue-900">
              {formatCurrency(netPayable, false, currency)}
            </span>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer shadow-xs"
          >
            <Receipt className="w-4 h-4" />
            <span>Submit Running Account Bill</span>
          </button>
        </div>
      </form>

      {/* RA Bills Ledger */}
      <div className="ep-card overflow-hidden bg-white border border-slate-300 shadow-xs">
        <div className="p-4 bg-slate-50 border-b border-slate-200">
          <span className="font-display text-sm font-bold text-slate-900">
            Running Account Bills Ledger ({raBills.length})
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 border-b-2 border-slate-300 font-mono text-[11px] font-bold text-slate-900 uppercase">
                <th className="py-2.5 px-4">Bill Number</th>
                <th className="py-2.5 px-4">Subcontractor</th>
                <th className="py-2.5 px-4">Work Description</th>
                <th className="py-2.5 px-4">Gross</th>
                <th className="py-2.5 px-4">Retention</th>
                <th className="py-2.5 px-4">Net Payable</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {raBills.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-slate-500 font-medium">
                    No Running Account bills lodged yet.
                  </td>
                </tr>
              ) : (
                raBills.map((bill) => (
                  <tr key={bill.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-blue-900">{bill.bill_number}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{bill.vendor_name}</td>
                    <td className="py-3 px-4 text-slate-800 font-medium">{bill.work_description}</td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                      {formatCurrency(bill.gross_amount, false, currency)}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">
                      {bill.retention_pct}% ({formatCurrency(Number(bill.gross_amount) * (Number(bill.retention_pct) / 100), false, currency)})
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-emerald-800">
                      {formatCurrency(bill.net_payable, false, currency)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                          bill.status === 'Paid'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : bill.status === 'Approved'
                            ? 'bg-sky-100 text-sky-800 border-sky-300'
                            : bill.status === 'Verified'
                            ? 'bg-blue-100 text-blue-800 border-blue-300'
                            : 'bg-amber-100 text-amber-800 border-amber-300'
                        }`}
                      >
                        {bill.status}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onRenderDocument('ra_bill', bill.id)}
                          className="h-7 px-2.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                        >
                          <FileText className="w-3 h-3 text-sky-600" />
                          <span>RA Bill PDF</span>
                        </button>
                        {isInternal(user.role) && bill.status === 'Submitted' && (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(bill.id, 'Verified')}
                            className="h-7 px-2 rounded bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[10px] cursor-pointer"
                          >
                            Verify
                          </button>
                        )}
                        {isInternal(user.role) && bill.status === 'Verified' && (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(bill.id, 'Approved')}
                            className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[10px] cursor-pointer"
                          >
                            Approve
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// --- 5. Architect Drawing & RFI Sign-Off Component ---
function ArchitectRfiManager({
  user,
  rfis,
  onRfiCreated,
  onOpenSignoffModal,
}: {
  user: UserProfile;
  rfis: ConstRfi[];
  onRfiCreated: () => void;
  onOpenSignoffModal: (rfi: ConstRfi) => void;
}) {
  const [projectName, setProjectName] = useState('Meridian Heights Tower 1');
  const [rfiCode, setRfiCode] = useState('RFI-STR-104');
  const [drawingNumber, setDrawingNumber] = useState('DWG-STR-T1-F09');
  const [revisionCode, setRevisionCode] = useState('Rev-1');
  const [title, setTitle] = useState('Tower 1 - 9th Floor Slab Rebar Inspection');
  const [locationGrid, setLocationGrid] = useState('Grid C3 to E7');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setNotice(null);

    try {
      await apiRequest('/api/verticals/construction/rfis', {
        method: 'POST',
        body: JSON.stringify({
          projectName,
          rfiCode,
          drawingNumber,
          revisionCode,
          title,
          locationGrid,
        }),
      });

      setNotice(`Drawing Revision & Inspection RFI ${rfiCode} created.`);
      onRfiCreated();
    } catch {
      // Handled
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Create RFI Form */}
      <form onSubmit={handleSubmit} className="ep-card p-5 bg-white border border-slate-300 shadow-xs space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">
            Register Drawing Revision &amp; Site Inspection RFI
          </h3>
          <p className="text-xs text-slate-600 font-medium">
            Issue drawing updates, schedule pre-pour inspections, and capture structural sign-offs.
          </p>
        </div>

        {notice && (
          <div className="p-3 rounded-lg border border-emerald-300 bg-emerald-50 text-xs font-bold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{notice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">RFI Code</label>
            <input
              type="text"
              required
              value={rfiCode}
              onChange={(e) => setRfiCode(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono font-bold text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Drawing Number</label>
            <input
              type="text"
              required
              value={drawingNumber}
              onChange={(e) => setDrawingNumber(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono font-bold text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Revision Code</label>
            <input
              type="text"
              required
              value={revisionCode}
              onChange={(e) => setRevisionCode(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono font-bold text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Inspection Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-medium text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Location Grid / Tower</label>
            <input
              type="text"
              required
              value={locationGrid}
              onChange={(e) => setLocationGrid(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-medium text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Project</label>
            <input
              type="text"
              required
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-medium text-slate-900"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Register Drawing / RFI</span>
          </button>
        </div>
      </form>

      {/* RFI Register */}
      <div className="ep-card overflow-hidden bg-white border border-slate-300 shadow-xs">
        <div className="p-4 bg-slate-50 border-b border-slate-200">
          <span className="font-display text-sm font-bold text-slate-900">
            Drawing Revision &amp; Structural RFI Register ({rfis.length})
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 border-b-2 border-slate-300 font-mono text-[11px] font-bold text-slate-900 uppercase">
                <th className="py-2.5 px-4">RFI Code</th>
                <th className="py-2.5 px-4">Drawing #</th>
                <th className="py-2.5 px-4">Inspection Subject</th>
                <th className="py-2.5 px-4">Grid Location</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Sign-off Notes</th>
                <th className="py-2.5 px-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rfis.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-500 font-medium">
                    No drawings or RFIs lodged.
                  </td>
                </tr>
              ) : (
                rfis.map((rfi) => (
                  <tr key={rfi.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-blue-900">{rfi.rfi_code}</td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-950">
                      {rfi.drawing_number}
                      <span className="block text-[10px] text-slate-500 font-normal">{rfi.revision_code}</span>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{rfi.title}</td>
                    <td className="py-3 px-4 font-mono text-slate-600">{rfi.location_grid}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                          rfi.status === 'Approved'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : rfi.status === 'Corrections_Required'
                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                            : rfi.status === 'Rejected'
                            ? 'bg-red-100 text-red-800 border-red-300'
                            : 'bg-blue-50 text-blue-800 border-blue-200'
                        }`}
                      >
                        {rfi.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-[200px] truncate">
                      {rfi.signoff_notes || <span className="text-slate-400 italic">Pending inspection</span>}
                    </td>
                    <td className="py-3 px-4">
                      {(user.role === 'architect_consultant' || isInternal(user.role)) && (
                        <button
                          type="button"
                          onClick={() => onOpenSignoffModal(rfi)}
                          className="h-7 px-2.5 rounded bg-blue-900 hover:bg-blue-800 text-white font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                        >
                          <FileCheck2 className="w-3.5 h-3.5 text-sky-300" />
                          <span>Sign-off</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// --- 6. Admin Custom Field Schema Builder Component ---
function CustomFieldSchemaBuilder({
  currentSchema,
  onSchemaSaved,
}: {
  currentSchema: Record<string, CustomFieldDef[]>;
  onSchemaSaved: (schema: Record<string, CustomFieldDef[]>) => void;
}) {
  const [selectedEntity, setSelectedEntity] = useState<'re_units' | 're_broker_leads' | 'const_dprs' | 'const_ra_bills'>('re_units');
  const [schemaState, setSchemaState] = useState<Record<string, CustomFieldDef[]>>(currentSchema);

  const [fieldKey, setFieldKey] = useState('');
  const [fieldLabel, setFieldLabel] = useState('');
  const [fieldType, setFieldType] = useState<'text' | 'number' | 'select' | 'date'>('text');
  const [fieldOptions, setFieldOptions] = useState('');
  const [saving, setSaving] = useState(false);

  const activeFields = schemaState[selectedEntity] || [];

  const handleAddField = (e: FormEvent) => {
    e.preventDefault();
    if (!fieldKey.trim() || !fieldLabel.trim()) return;

    const normalizedKey = fieldKey.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const newDef: CustomFieldDef = {
      key: normalizedKey,
      label: fieldLabel.trim(),
      type: fieldType,
      options: fieldType === 'select' ? fieldOptions.split(',').map((o) => o.trim()).filter(Boolean) : undefined,
    };

    const nextList = [...activeFields.filter((f) => f.key !== normalizedKey), newDef];
    setSchemaState({
      ...schemaState,
      [selectedEntity]: nextList,
    });

    setFieldKey('');
    setFieldLabel('');
    setFieldOptions('');
  };

  const handleRemoveField = (key: string) => {
    setSchemaState({
      ...schemaState,
      [selectedEntity]: activeFields.filter((f) => f.key !== key),
    });
  };

  const handleSaveToBackend = async () => {
    setSaving(true);
    try {
      await apiRequest('/api/verticals/config', {
        method: 'PUT',
        body: JSON.stringify({
          customFieldsSchema: schemaState,
        }),
      });
      onSchemaSaved(schemaState);
    } catch {
      // Handled
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ep-card p-6 bg-white border border-slate-300 shadow-xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">
            Zero-Fork Custom Field Schema Builder
          </h3>
          <p className="text-xs text-slate-600 font-medium">
            Extend vertical databases with custom properties without migrations or code changes.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSaveToBackend}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold shadow-xs cursor-pointer"
        >
          <Check className="w-4 h-4 text-sky-300" />
          <span>{saving ? 'Saving...' : 'Save Schema Changes'}</span>
        </button>
      </div>

      <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
        <span className="text-xs font-bold text-slate-700">Target Entity:</span>
        <select
          value={selectedEntity}
          onChange={(e) => setSelectedEntity(e.target.value as any)}
          className="h-9 px-3 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900"
        >
          <option value="re_units">Real Estate Units (re_units)</option>
          <option value="re_broker_leads">Broker Leads &amp; Clients (re_broker_leads)</option>
          <option value="const_dprs">Site Daily Progress Reports (const_dprs)</option>
          <option value="const_ra_bills">Subcontractor RA Bills (const_ra_bills)</option>
        </select>
      </div>

      {/* Add Field Form */}
      <form onSubmit={handleAddField} className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
        <span className="text-xs font-bold text-slate-900 block">Add Custom Field to {selectedEntity}</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Field Label</label>
            <input
              type="text"
              required
              value={fieldLabel}
              onChange={(e) => setFieldLabel(e.target.value)}
              placeholder="e.g. Compass Facing"
              className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Property Key</label>
            <input
              type="text"
              required
              value={fieldKey}
              onChange={(e) => setFieldKey(e.target.value)}
              placeholder="e.g. facing"
              className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-900"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Data Type</label>
            <select
              value={fieldType}
              onChange={(e) => setFieldType(e.target.value as any)}
              className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
            >
              <option value="text">Text</option>
              <option value="number">Number</option>
              <option value="select">Dropdown Select</option>
              <option value="date">Date</option>
            </select>
          </div>

          {fieldType === 'select' && (
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Options (Comma separated)</label>
              <input
                type="text"
                value={fieldOptions}
                onChange={(e) => setFieldOptions(e.target.value)}
                placeholder="East, West, North, South"
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
              />
            </div>
          )}
        </div>

        <button
          type="submit"
          className="px-3 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer shadow-2xs"
        >
          Add Field to Schema
        </button>
      </form>

      {/* Active Fields Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100 border-b-2 border-slate-300 font-mono text-[11px] font-bold text-slate-900 uppercase">
              <th className="py-2 px-3">Field Label</th>
              <th className="py-2 px-3">Key</th>
              <th className="py-2 px-3">Type</th>
              <th className="py-2 px-3">Options</th>
              <th className="py-2 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {activeFields.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-4 text-center text-slate-500">
                  No custom fields defined for {selectedEntity}.
                </td>
              </tr>
            ) : (
              activeFields.map((field) => (
                <tr key={field.key} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-bold text-slate-900">{field.label}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-700">{field.key}</td>
                  <td className="py-2.5 px-3 uppercase font-mono text-[10px] text-sky-800 font-bold">{field.type}</td>
                  <td className="py-2.5 px-3 text-slate-600 font-mono text-[11px]">
                    {field.options ? field.options.join(', ') : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleRemoveField(field.key)}
                      className="p-1 text-red-600 hover:text-red-800 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// --- 7. Admin Terminology Map Customizer Component ---
function TerminologyMapCustomizer({
  currentMap,
  onMapSaved,
}: {
  currentMap: Record<string, string>;
  onMapSaved: (map: Record<string, string>) => void;
}) {
  const [mapState, setMapState] = useState<Record<string, string>>(currentMap);
  const [saving, setSaving] = useState(false);

  const departments = [
    { key: 'crm', defaultLabel: 'CRM & Sales', hint: 'e.g. Channel & Buyer CRM' },
    { key: 'inventory', defaultLabel: 'Inventory & Warehousing', hint: 'e.g. Unit Matrix & Site Store' },
    { key: 'finance', defaultLabel: 'Billing & Accounting', hint: 'e.g. Milestones & RA Bills' },
    { key: 'projects', defaultLabel: 'Projects & Tasks', hint: 'e.g. Civil Works & Site Engineering' },
    { key: 'support', defaultLabel: 'Customer Service & Tickets', hint: 'e.g. Snag Desk & Post-Handover' },
  ];

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiRequest('/api/verticals/config', {
        method: 'PUT',
        body: JSON.stringify({
          terminologyMap: mapState,
        }),
      });
      onMapSaved(mapState);
    } catch {
      // Handled
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ep-card p-6 bg-white border border-slate-300 shadow-xs space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">
            Tenant Dynamic Terminology Overrides
          </h3>
          <p className="text-xs text-slate-600 font-medium">
            Customize navigation labels across CipherSuite to mirror your vertical’s exact operational vocabulary.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold shadow-xs cursor-pointer"
        >
          <Check className="w-4 h-4 text-sky-300" />
          <span>{saving ? 'Saving...' : 'Apply Terminology Map'}</span>
        </button>
      </div>

      <div className="divide-y divide-slate-200">
        {departments.map((dept) => (
          <div key={dept.key} className="py-3 flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="font-mono text-xs font-bold text-blue-900 block uppercase">{dept.key}</span>
              <span className="text-xs font-semibold text-slate-800">{dept.defaultLabel}</span>
              <span className="text-[11px] text-slate-500 block">{dept.hint}</span>
            </div>
            <div className="w-full sm:w-72">
              <input
                type="text"
                value={mapState[dept.key] || ''}
                placeholder={dept.defaultLabel}
                onChange={(e) => setMapState({ ...mapState, [dept.key]: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// --- 8. Admin HTML-to-PDF Template Editor Component ---
function HtmlTemplateEditor({
  templates,
  onTemplateSaved,
  onPreview,
}: {
  templates: DocTemplate[];
  onTemplateSaved: () => void;
  onPreview: (type: 'cost_sheet' | 'demand_letter' | 'purchase_order' | 'ra_bill', recordId: string) => void;
}) {
  const [selectedType, setSelectedType] = useState<'cost_sheet' | 'demand_letter' | 'purchase_order' | 'ra_bill'>('cost_sheet');
  const activeTemplate = templates.find((t) => t.template_type === selectedType);

  const [name, setName] = useState(activeTemplate?.name || 'Cost Sheet Template');
  const [htmlContent, setHtmlContent] = useState(activeTemplate?.html_template || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (activeTemplate) {
      setName(activeTemplate.name);
      setHtmlContent(activeTemplate.html_template);
    }
  }, [activeTemplate]);

  const handleSave = async () => {
    if (!activeTemplate) return;
    setSaving(true);
    try {
      await apiRequest(`/api/verticals/templates/${activeTemplate.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name,
          htmlTemplate: htmlContent,
        }),
      });
      onTemplateSaved();
    } catch {
      // Handled
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ep-card p-6 bg-white border border-slate-300 shadow-xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">
            Zero-Fork HTML-to-PDF Document Template Editor
          </h3>
          <p className="text-xs text-slate-600 font-medium">
            Customize official printable documents with live variable placeholders (e.g. <code>&#123;&#123;companyName&#125;&#125;</code>, <code>&#123;&#123;basePrice&#125;&#125;</code>).
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold shadow-xs cursor-pointer"
        >
          <Check className="w-4 h-4 text-sky-300" />
          <span>{saving ? 'Saving...' : 'Save Template'}</span>
        </button>
      </div>

      <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
        <span className="text-xs font-bold text-slate-700">Template Target:</span>
        <select
          value={selectedType}
          onChange={(e) => setSelectedType(e.target.value as any)}
          className="h-9 px-3 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900"
        >
          <option value="cost_sheet">Real Estate Unit Cost Sheet</option>
          <option value="demand_letter">Milestone Demand Letter / Receipt</option>
          <option value="purchase_order">Construction Purchase Order</option>
          <option value="ra_bill">Subcontractor Running Account Bill</option>
        </select>
      </div>

      <div className="space-y-3">
        <div>
          <label className="block text-xs font-bold text-slate-900 mb-1">Template Display Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-900 mb-1">
            HTML Source (with ka-tex KaTeX &amp; standard inline styling)
          </label>
          <textarea
            rows={14}
            value={htmlContent}
            onChange={(e) => setHtmlContent(e.target.value)}
            className="w-full p-3 font-mono text-xs text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500 leading-normal"
          />
        </div>
      </div>
    </div>
  );
}

// --- 9. Modal: Add Unit Form ---
function AddUnitModal({
  customFieldsDefs,
  currency,
  onClose,
  onAdded,
}: {
  customFieldsDefs: CustomFieldDef[];
  currency?: string;
  onClose: () => void;
  onAdded: () => void;
}) {
  const [projectName, setProjectName] = useState('Meridian Heights Tower 1');
  const [towerName, setTowerName] = useState('Tower A');
  const [floorNumber, setFloorNumber] = useState<number>(4);
  const [unitNumber, setUnitNumber] = useState('A-402');
  const [unitType, setUnitType] = useState('3BHK');
  const [carpetAreaSqft, setCarpetAreaSqft] = useState<number>(1850);
  const [basePrice, setBasePrice] = useState<number>(1250000);
  const [status, setStatus] = useState<'Available' | 'Blocked' | 'Booked' | 'Sold'>('Available');
  const [customFields, setCustomFields] = useState<Record<string, any>>({ facing: 'North', rera_carpet_id: 'RERA-KAR-2026-99' });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/verticals/real-estate/units', {
        method: 'POST',
        body: JSON.stringify({
          projectName,
          towerName,
          floorNumber,
          unitNumber,
          unitType,
          carpetAreaSqft,
          basePrice,
          status,
          customFields,
        }),
      });
      onAdded();
    } catch {
      // Handled
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Add Property Unit"
    >
      <div className="relative w-full max-w-lg bg-white rounded-xl shadow-2xl border border-slate-300 p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 className="font-display text-base font-bold text-slate-900">Add Property Unit</h3>
          <button type="button" onClick={onClose} className="p-1 rounded text-slate-500 hover:text-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-900 mb-1">Project Name</label>
              <input
                type="text"
                required
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-900 mb-1">Tower Name</label>
              <input
                type="text"
                required
                value={towerName}
                onChange={(e) => setTowerName(e.target.value)}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-900 mb-1">Floor Number</label>
              <input
                type="number"
                required
                value={floorNumber}
                onChange={(e) => setFloorNumber(Number(e.target.value))}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-900 mb-1">Unit Number</label>
              <input
                type="text"
                required
                value={unitNumber}
                onChange={(e) => setUnitNumber(e.target.value)}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 font-mono font-bold"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-900 mb-1">Unit Type</label>
              <select
                value={unitType}
                onChange={(e) => setUnitType(e.target.value)}
                className="w-full h-8 px-2 rounded-lg border border-slate-300"
              >
                <option value="2BHK">2BHK Executive</option>
                <option value="3BHK">3BHK Luxury</option>
                <option value="4BHK">4BHK Signature</option>
                <option value="Penthouse">Sky Penthouse</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-900 mb-1">Carpet Area (sq.ft.)</label>
              <input
                type="number"
                value={carpetAreaSqft}
                onChange={(e) => setCarpetAreaSqft(Number(e.target.value))}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-900 mb-1">
                Base Price ({getCurrencySymbol(currency).trim()})
              </label>
              <input
                type="number"
                value={basePrice}
                onChange={(e) => setBasePrice(Number(e.target.value))}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 font-mono font-bold"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-900 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
                className="w-full h-8 px-2 rounded-lg border border-slate-300"
              >
                <option value="Available">Available</option>
                <option value="Blocked">Blocked</option>
                <option value="Booked">Booked</option>
                <option value="Sold">Sold</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-bold cursor-pointer"
            >
              Create Unit
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// --- 10. Modal: Add BOQ Item Form ---
function AddBoqModal({
  customFieldsDefs,
  currency,
  onClose,
  onAdded,
}: {
  customFieldsDefs: CustomFieldDef[];
  currency?: string;
  onClose: () => void;
  onAdded: () => void;
}) {
  const [projectName, setProjectName] = useState('Meridian Heights Tower 1');
  const [itemCode, setItemCode] = useState('BOQ-CIV-201');
  const [description, setDescription] = useState('M30 Grade Reinforced Cement Concrete for Columns');
  const [uom, setUom] = useState('CUM');
  const [totalEstimatedQty, setTotalEstimatedQty] = useState<number>(350);
  const [unitRate, setUnitRate] = useState<number>(145.0);
  const [siteStoreStock, setSiteStoreStock] = useState<number>(85.0);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/verticals/construction/boq', {
        method: 'POST',
        body: JSON.stringify({
          projectName,
          itemCode,
          description,
          uom,
          totalEstimatedQty,
          executedQty: 0,
          unitRate,
          siteStoreStock,
        }),
      });
      onAdded();
    } catch {
      // Handled
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Add BOQ Item"
    >
      <div className="relative w-full max-w-lg bg-white rounded-xl shadow-2xl border border-slate-300 p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 className="font-display text-base font-bold text-slate-900">Add BOQ Item</h3>
          <button type="button" onClick={onClose} className="p-1 rounded text-slate-500 hover:text-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-900 mb-1">Project</label>
              <input
                type="text"
                required
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-900 mb-1">Item Code</label>
              <input
                type="text"
                required
                value={itemCode}
                onChange={(e) => setItemCode(e.target.value)}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 font-mono font-bold"
              />
            </div>
            <div className="col-span-2">
              <label className="block font-bold text-slate-900 mb-1">Description</label>
              <input
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-900 mb-1">UoM (Unit of Measure)</label>
              <input
                type="text"
                required
                value={uom}
                onChange={(e) => setUom(e.target.value)}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-900 mb-1">Total Estimated Qty</label>
              <input
                type="number"
                value={totalEstimatedQty}
                onChange={(e) => setTotalEstimatedQty(Number(e.target.value))}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-900 mb-1">
                Unit Rate ({getCurrencySymbol(currency).trim()})
              </label>
              <input
                type="number"
                value={unitRate}
                onChange={(e) => setUnitRate(Number(e.target.value))}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-900 mb-1">Site Store Stock</label>
              <input
                type="number"
                value={siteStoreStock}
                onChange={(e) => setSiteStoreStock(Number(e.target.value))}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 font-mono"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-bold cursor-pointer"
            >
              Create BOQ Item
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
