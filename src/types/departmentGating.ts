import type { LucideIcon } from 'lucide-react';
import {
  TrendingUp,
  Megaphone,
  LifeBuoy,
  Receipt,
  Users,
  Boxes,
  Scale,
} from 'lucide-react';
import type { ModuleKey } from './bizsuite';

export type DepartmentId =
  | 'sales'
  | 'marketing'
  | 'support'
  | 'finance'
  | 'hr'
  | 'operations'
  | 'legal';

export type GatingMode = 'hide' | 'lock';

export interface DepartmentMeta {
  id: DepartmentId;
  label: string;
  tagline: string;
  description: string;
  icon: LucideIcon;
  mappedModuleKey?: ModuleKey;
  kpiLabel?: string;
  kpiValue?: string;
  kpiChange?: string;
  color: string;
  accentBg: string;
}

export const DEPARTMENTS: Record<DepartmentId, DepartmentMeta> = {
  sales: {
    id: 'sales',
    label: 'Sales & Pipeline',
    tagline: 'Deals, quotes and forecasts',
    description: 'Track deals, contacts, pipeline stages, and revenue conversion metrics.',
    icon: TrendingUp,
    mappedModuleKey: 'crm',
    kpiLabel: 'Open pipeline',
    kpiValue: 'A$1.84M',
    kpiChange: '+12.4%',
    color: '#2563EB',
    accentBg: '#EFF6FF',
  },
  marketing: {
    id: 'marketing',
    label: 'Marketing & Campaigns',
    tagline: 'Email campaigns and lead sources',
    description: 'Multi-channel attribution, email campaigns, outbound cadences, and ROI.',
    icon: Megaphone,
    kpiLabel: 'Active campaigns',
    kpiValue: '12',
    kpiChange: '+4 new',
    color: '#7C3AED',
    accentBg: '#F5F3FF',
  },
  support: {
    id: 'support',
    label: 'Customer Support',
    tagline: 'Tickets, SLAs and customer replies',
    description: 'Ticket queues, customer response times, SLA adherence, and CSAT.',
    icon: LifeBuoy,
    mappedModuleKey: 'support',
    kpiLabel: 'Open tickets',
    kpiValue: '37',
    kpiChange: '42m reply',
    color: '#0284C7',
    accentBg: '#F0F9FF',
  },
  finance: {
    id: 'finance',
    label: 'Finance & Billing',
    tagline: 'Invoices, payments and tax',
    description: 'Multi-currency invoicing, GST/VAT tax rules, Peppol UBL, and ledgers.',
    icon: Receipt,
    mappedModuleKey: 'finance',
    kpiLabel: 'Outstanding invoices',
    kpiValue: 'A$212,480',
    kpiChange: '9 overdue',
    color: '#0D9488',
    accentBg: '#F0FDFA',
  },
  hr: {
    id: 'hr',
    label: 'HR & Talent',
    tagline: 'People, leave and hiring',
    description: 'Employee directory, leave tracking, applicant pipelines, and payroll.',
    icon: Users,
    mappedModuleKey: 'hr',
    kpiLabel: 'Total team members',
    kpiValue: '48',
    kpiChange: '2 onboard',
    color: '#D97706',
    accentBg: '#FFFBEB',
  },
  operations: {
    id: 'operations',
    label: 'Operations & Inventory',
    tagline: 'Stock, suppliers and projects',
    description: 'Multi-warehouse stock, purchase orders, milestone delivery, and logistics.',
    icon: Boxes,
    mappedModuleKey: 'inventory',
    kpiLabel: 'Low-stock SKUs',
    kpiValue: '14',
    kpiChange: '3 restock',
    color: '#EA580C',
    accentBg: '#FFF7ED',
  },
  legal: {
    id: 'legal',
    label: 'Legal & Compliance',
    tagline: 'Contracts, policies and audits',
    description: 'Contract reviews, compliance checklists, audit logs, and NDAs.',
    icon: Scale,
    kpiLabel: 'Active contracts',
    kpiValue: '28',
    kpiChange: '3 renewal',
    color: '#4B5563',
    accentBg: '#F3F4F6',
  },
};

export const DEPARTMENT_ORDER: DepartmentId[] = [
  'sales',
  'marketing',
  'support',
  'finance',
  'hr',
  'operations',
  'legal',
];

export interface WorkspaceConfig {
  enabledDepartments: DepartmentId[];
  gatingMode: GatingMode;
  encryptionStatus: {
    enabled: boolean;
    keyFingerprint: string;
    algorithm: string;
    lastDecryptedAt?: string;
  };
}

export const DEFAULT_WORKSPACE_CONFIG: WorkspaceConfig = {
  enabledDepartments: ['sales', 'support', 'finance', 'operations'],
  gatingMode: 'lock',
  encryptionStatus: {
    enabled: true,
    keyFingerprint: 'A3F9 · 7C21',
    algorithm: 'AES-256-GCM',
    lastDecryptedAt: '0.4s ago',
  },
};
