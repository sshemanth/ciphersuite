export type ModuleKey =
  | 'analytics'
  | 'assistant'
  | 'crm'
  | 'finance'
  | 'hr'
  | 'inventory'
  | 'projects'
  | 'support'
  | 'recruitment'
  | 'automation';

export type UserRole =
  | 'admin'
  | 'manager'
  | 'staff'
  | 'broker'
  | 'buyer'
  | 'site_engineer'
  | 'vendor_subcontractor'
  | 'architect_consultant';

export type IndustryVertical = 'general' | 'real_estate' | 'construction';

export interface CustomFieldDef {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'date';
  options?: string[];
  required?: boolean;
}

export interface Company {
  id: string;
  name: string;
  slug: string;
  industry: string;
  industryVertical?: IndustryVertical;
  currency?: string;
  terminologyMap?: Record<string, string>;
  customFieldsSchema?: Record<string, CustomFieldDef[]>;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  companyId: string;
  email: string;
  fullName: string;
  role: UserRole;
  allowedModules: ModuleKey[];
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  companyId: string;
  userId: string;
  title: string;
  message: string;
  moduleKey: ModuleKey | 'chat';
  chatRoomId?: string;
  chatMessageId?: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  company_id: string;
  actor_user_id: string;
  actor_name: string;
  actor_role: UserRole | string;
  action: string;
  module_key: string;
  entity_key: string;
  target_id: string;
  summary: string;
  ip_address: string;
  created_at: string;
}

export interface AnalyticsSummary {
  companyName: string;
  permittedModules: ModuleKey[];
  kpis: {
    activeEmployees?: number;
    pendingLeaveRequests?: number;
    pipelineValue?: number;
    wonDealsValue?: number;
    openDealsCount?: number;
    invoicedTotal?: number;
    overdueInvoicesCount?: number;
    totalExpenses?: number;
    lowStockCount?: number;
    productCount?: number;
    activeProjectsCount?: number;
    openTasksCount?: number;
    openTicketsCount?: number;
    openPositionsCount?: number;
    activeCandidatesCount?: number;
  };
  dealsByStage: Array<{ stage: string; count: number; value: number }>;
  invoiceBreakdown: Array<{ status: string; count: number; total: number }>;
  lowStockItems: Array<{ id: string; sku: string; name: string; stock_qty: number; reorder_level: number }>;
}

export interface SearchResultItem {
  id: string;
  moduleKey: ModuleKey;
  entityKey: string;
  title: string;
  subtitle: string;
}

export interface FieldDefinition {
  key: string;
  label: string;
  type: 'text' | 'email' | 'number' | 'date' | 'select' | 'textarea' | 'checkbox';
  required?: boolean;
  options?: string[];
  placeholder?: string;
  readOnlyOnEdit?: boolean;
  defaultValue?: string | number | boolean;
}

export interface ColumnDefinition {
  key: string;
  label: string;
  format?: 'currency' | 'number' | 'date' | 'status' | 'mono' | 'percent' | 'boolean';
  align?: 'left' | 'right';
}

export interface EntityDefinition {
  key: string;
  label: string;
  singularLabel: string;
  tableName?: string;
  searchKeys: string[];
  columns: ColumnDefinition[];
  fields: FieldDefinition[];
  allowEdit?: boolean;
  allowDelete?: boolean;
}

export interface ModuleDefinition {
  key: ModuleKey;
  label: string;
  shortLabel: string;
  description: string;
  group: 'intelligence' | 'operations' | 'governance';
  entities?: EntityDefinition[];
}
