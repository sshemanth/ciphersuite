import { ModuleKey } from '../types/bizsuite';

export interface DepartmentVisualSpec {
  moduleKey: ModuleKey;
  floorNumber: string;
  name: string;
  shortName: string;
  floorColor: string;
  imagePath: string;
  imageAlt: string;
  tagline: string;
  capabilities: string[];
}

export const OVERVIEW_VISUALS = {
  stackedBuilding: {
    imagePath: '/assets/departments/Isometric-cutaway-illustration-of-a-smal_67d21c0a.webp',
    imageAlt:
      'Isometric cutaway illustration of the 6-story company operations building with color-coded operating floors',
  },
  campusOverview: {
    imagePath: '/assets/departments/assdd_262e88d4.webp',
    imageAlt:
      'Isometric campus street illustration showing the multi-floor operations centre, retail storefront, and logistics warehouse',
  },
} as const;

export const DEPARTMENT_VISUALS: Record<ModuleKey, DepartmentVisualSpec> = {
  analytics: {
    moduleKey: 'analytics',
    floorNumber: '01',
    name: 'Analytics & Reporting',
    shortName: 'Analytics',
    floorColor: '#EEF1F4',
    imagePath: '/assets/departments/asssd_74cefe5d.webp',
    imageAlt:
      'Isometric slate-navy analytics command room with multi-screen bar, line, and donut telemetry displays',
    tagline: 'Live SQL telemetry across revenue, receivables, staffing, and inventory thresholds.',
    capabilities: [
      'Real-time KPI cards scoped strictly to user permissions',
      'Pipeline value distribution across 6 CRM deal stages',
      'Instant low-stock and overdue invoice threshold monitors',
    ],
  },
  crm: {
    moduleKey: 'crm',
    floorNumber: '02',
    name: 'CRM & Sales',
    shortName: 'CRM & Sales',
    floorColor: '#EEF1F4',
    imagePath: '/assets/departments/Isometric-cutaway-illustration-of-a-singaa_58c68677.webp',
    imageAlt:
      'Isometric blue CRM conference room featuring a sales funnel chart, round table, and achievement trophy',
    tagline: 'Enterprise contacts, deal velocity, and automated Won-deal onboarding triggers.',
    capabilities: [
      'Full contact directory and account ownership ledger',
      'Six-stage opportunity pipeline from Lead to Closed Won',
      'Automatic onboarding tasks triggered when deals close Won',
    ],
  },
  finance: {
    moduleKey: 'finance',
    floorNumber: '03',
    name: 'Finance & Accounting',
    shortName: 'Finance',
    floorColor: '#EEF1F4',
    imagePath: '/assets/departments/a_61200527.webp',
    imageAlt:
      'Isometric green finance office with calculator, coin stacks, ledger binders, and steel vault',
    tagline: 'Server-computed invoice tax/totals, overdue detection, and expense approvals.',
    capabilities: [
      'Automatic server-side net, tax rate, and total invoice math',
      'Automatic overdue status flagging against due dates',
      'Categorized operational expense tracking and CSV export',
    ],
  },
  hr: {
    moduleKey: 'hr',
    floorNumber: '04',
    name: 'HR Management',
    shortName: 'HR',
    floorColor: '#EEF1F4',
    imagePath: '/assets/departments/Isometric-cutaway-illustration-of-a-sing_cd07b8bd.webp',
    imageAlt:
      'Isometric coral-red human resources office with staff workstations, calendar, and employee badge board',
    tagline: 'Employee roster, departmental cost centers, and leave request governance.',
    capabilities: [
      'Active employee compensation and department assignment ledger',
      'Department budget allocation and leadership directory',
      'Leave request submission and manager approval workflow',
    ],
  },
  inventory: {
    moduleKey: 'inventory',
    floorNumber: '05',
    name: 'Inventory & Procurement',
    shortName: 'Inventory',
    floorColor: '#EEF1F4',
    imagePath: '/assets/departments/aa_692ccae9.webp',
    imageAlt:
      'Isometric amber warehouse floor with inventory shelving racks, palletized boxes, hand truck, and packing station',
    tagline: 'SKU tracking, atomic stock movements with deficit checks, suppliers, and purchase orders.',
    capabilities: [
      'Atomic stock movement ledger updating SKU quantities safely',
      'Automatic low-stock alerts when inventory hits reorder minimum',
      'Supplier lead times and purchase order fulfillment tracking',
    ],
  },
  projects: {
    moduleKey: 'projects',
    floorNumber: '06',
    name: 'Project Management',
    shortName: 'Projects',
    floorColor: '#EEF1F4',
    imagePath: '/assets/departments/as_ee1aaffc.webp',
    imageAlt:
      'Isometric purple project studio with Kanban sticky-note board, standing workstation, and rolled blueprints',
    tagline: 'Strategic initiatives, milestone deadlines, and cross-team task assignments.',
    capabilities: [
      'Active project portfolio with lead ownership and target dates',
      'Prioritized task execution across todo, in-progress, and done',
      'Automated onboarding tasks injected from CRM and HR events',
    ],
  },
  support: {
    moduleKey: 'support',
    floorNumber: '07',
    name: 'Customer Support',
    shortName: 'Support',
    floorColor: '#EEF1F4',
    imagePath: '/assets/departments/aaa_717b6f10.webp',
    imageAlt:
      'Isometric teal customer support center with dual headset desks and conversation whiteboard',
    tagline: 'Prioritized escalation queue, SLA status tracking, and threaded ticket replies.',
    capabilities: [
      'Priority-ranked customer tickets with owner accountability',
      'Slide-over reply thread persisted per ticket and tenant',
      'Instant escalation notifications when new tickets open',
    ],
  },
  recruitment: {
    moduleKey: 'recruitment',
    floorNumber: '08',
    name: 'Recruitment & Onboarding',
    shortName: 'Recruitment',
    floorColor: '#EEF1F4',
    imagePath: '/assets/departments/aaaaa_1c39ca3c.webp',
    imageAlt:
      'Isometric magenta onboarding suite with open welcome door, welcome gift box, and interview table',
    tagline: 'Open requisitions and candidate pipelines with one-click HR employee conversion.',
    capabilities: [
      'Department job openings with location and salary bands',
      'Stage-tracked candidate pipeline from Applied to Offer',
      'One-click Mark Hired action creating the HR employee record',
    ],
  },
  automation: {
    moduleKey: 'automation',
    floorNumber: '09',
    name: 'Workflow Automation',
    shortName: 'Automation',
    floorColor: '#EEF1F4',
    imagePath: '/assets/departments/asw_fd5b967c.webp',
    imageAlt:
      'Isometric orange workflow automation workshop with robotic arm, conveyor belt, wall gears, and control console',
    tagline: 'Event-driven rules connecting sales, inventory, support, and HR automatically.',
    capabilities: [
      'Triggers on deal won, low stock, new ticket, and candidate hired',
      'Actions send targeted alerts or create project tasks immediately',
      'Live toggleable rules scoped safely to each company tenant',
    ],
  },
  assistant: {
    moduleKey: 'assistant',
    floorNumber: '10',
    name: 'AI Business Assistant',
    shortName: 'AI Assistant',
    floorColor: '#EEF1F4',
    imagePath: '/assets/departments/asssd_74cefe5d.webp',
    imageAlt:
      'Isometric executive intelligence room displaying live business metrics across analytics monitors',
    tagline: 'Executive Q&A grounded strictly in permitted department metrics.',
    capabilities: [
      'Optional server-side AI reasoning over live SQLite summary JSON',
      'Deterministic fallback ensures answers work even offline',
      'Never sees records from departments outside user permissions',
    ],
  },
};

export const LANDING_FLOOR_ORDER: ModuleKey[] = [
  'analytics',
  'crm',
  'finance',
  'hr',
  'inventory',
  'projects',
  'support',
  'recruitment',
  'automation',
];
