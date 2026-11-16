import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Cpu,
  Database,
  Layers,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  Workflow,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import {
  DEPARTMENT_VISUALS,
  LANDING_FLOOR_ORDER,
  OVERVIEW_VISUALS,
} from '../config/departmentVisuals';
import { ModuleKey } from '../types/bizsuite';
import { CipherLogo } from './CipherLogo';
import { IsometricImage } from './IsometricImage';

interface LandingPageProps {
  isAuthenticated: boolean;
  companyName?: string;
  demoLoading: boolean;
  onEnterLogin: () => void;
  onEnterSignup: () => void;
  onOpenWorkspace: () => void;
  onLaunchDemo: () => void;
  onOpenContact?: () => void;
}

const SECURITY_PILLARS = [
  {
    title: 'Row-level company isolation',
    detail:
      'Company-scoped queries and server-side membership checks are designed to separate business records. Selected cross-company workflows have automated regression tests.',
  },
  {
    title: 'scrypt passwords and hashed sessions',
    detail:
      'User passwords use salted 64-byte scrypt digests with timing-safe comparison. Session tokens are stored as SHA-256 hashes with server-enforced expiry.',
  },
  {
    title: 'Origin checks, rate limits and roles',
    detail:
      'Mutating API routes verify same-origin headers, enforce sliding-window rate limits on auth and AI endpoints, and block staff accounts from destructive deletes.',
  },
  {
    title: 'Audit log and formula-safe CSV',
    detail:
      'Selected business and access actions write company-scoped audit records. CSV output neutralizes formula prefixes; independent log tamper resistance is still to be verified.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Deal Won in CRM',
    actor: 'Sales Executive',
    action: 'Contract marked Won with $48,000 ARR value.',
    impact: 'Automatically triggers downstream operational pipeline.',
    color: '#0284C7',
  },
  {
    step: '02',
    title: 'Finance Invoice Generated',
    actor: 'Automated Rule Engine',
    action: 'Tax, line items, and net-30 terms calculated instantly.',
    impact: 'Sent to client ledger without manual billing data re-entry.',
    color: '#10B981',
  },
  {
    step: '03',
    title: 'Warehouse Inventory Allocated',
    actor: 'Logistics Subsystem',
    action: 'Stock decremented across SKUs with low-stock guardrails.',
    impact: 'Safety threshold monitored; automated reorder notification primed.',
    color: '#F59E0B',
  },
  {
    step: '04',
    title: 'Onboarding Project Provisioned',
    actor: 'Project Governance',
    action: 'Implementation milestones assigned to operations team.',
    impact: 'Deliverables linked directly to the originating CRM account.',
    color: '#6366F1',
  },
  {
    step: '05',
    title: 'Immutable Audit Entry',
    actor: 'Cryptographic Engine',
    action: 'Event, actor ID, and state hash logged to company ledger.',
    impact: 'Full regulatory compliance and tamper-evident history.',
    color: '#0F2A4A',
  },
];

const STACK_COMPARISON = [
  { category: 'Customer Relationship (CRM)', legacyTool: 'Salesforce Enterprise', legacyCost: 150, suiteIncluded: true },
  { category: 'Accounting & Invoicing', legacyTool: 'NetSuite / QuickBooks', legacyCost: 95, suiteIncluded: true },
  { category: 'Human Capital & Leave (HR)', legacyTool: 'BambooHR / Workday', legacyCost: 85, suiteIncluded: true },
  { category: 'Warehouse & Inventory', legacyTool: 'Fishbowl / TradeGecko', legacyCost: 80, suiteIncluded: true },
  { category: 'Project Milestones & Tasks', legacyTool: 'Asana / Monday.com', legacyCost: 40, suiteIncluded: true },
  { category: 'Customer Support Desk', legacyTool: 'Zendesk Suite', legacyCost: 55, suiteIncluded: true },
  { category: 'Recruitment & Applicant Pipeline', legacyTool: 'Greenhouse / Lever', legacyCost: 75, suiteIncluded: true },
];

export function LandingPage({
  isAuthenticated,
  companyName,
  demoLoading,
  onEnterLogin,
  onEnterSignup,
  onOpenWorkspace,
  onLaunchDemo,
  onOpenContact,
}: LandingPageProps) {
  const [selectedFloor, setSelectedFloor] = useState<ModuleKey>('crm');
  const [activeWorkflowIndex, setActiveWorkflowIndex] = useState(0);
  const [heroView, setHeroView] = useState<'tower' | 'campus'>('tower');
  const activeSpec = DEPARTMENT_VISUALS[selectedFloor];

  const totalLegacyCost = STACK_COMPARISON.reduce((acc, curr) => acc + curr.legacyCost, 0);
  const cipherSuiteCost = 49;
  const savingsPct = Math.round(((totalLegacyCost - cipherSuiteCost) / totalLegacyCost) * 100);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#111C2C] flex flex-col antialiased selection:bg-[#F1F5F9]/20 selection:text-[#0F2A4A]">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#overview"
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 group focus-visible:outline-2 focus-visible:outline-[#0284C7] rounded-lg"
            aria-label="CipherSuite Home"
          >
            <CipherLogo className="w-8 h-8" showText={true} badge="ENTERPRISE" />
          </a>

          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#43474E]"
          >
            <a
              href="#overview"
              className="hover:text-[#0F2A4A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#departments"
              className="hover:text-[#0F2A4A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Modules
            </a>
            <a
              href="#workflows"
              className="hover:text-[#0F2A4A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Workflows
            </a>
            <a
              href="#roi"
              className="hover:text-[#0F2A4A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              ROI &amp; Pricing
            </a>
            <a
              href="/security"
              className="hover:text-[#0F2A4A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Security
            </a>
            {onOpenContact && (
              <button
                type="button"
                onClick={onOpenContact}
                className="hover:text-[#0F2A4A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Contact Sales
              </button>
            )}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shadow-xs hover:shadow-md cursor-pointer"
              >
                Enterprise Console
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onEnterLogin}
                  className="h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs sm:text-sm font-semibold text-slate-800 transition-all whitespace-nowrap cursor-pointer shadow-2xs"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={onLaunchDemo}
                  disabled={demoLoading}
                  className="h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shadow-xs hover:shadow-md cursor-pointer"
                >
                  {demoLoading ? 'Launching…' : 'Live Demo'}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section id="overview" className="relative overflow-hidden pt-10 pb-14 lg:pt-16 lg:pb-20 scroll-mt-20">
          {/* Subtle Ambient Grid Texture */}
          <div
            className="absolute inset-0 pointer-events-none opacity-40 bg-[linear-gradient(to_right,#E2E8F0_1px,transparent_1px),linear-gradient(to_bottom,#E2E8F0_1px,transparent_1px)] bg-[size:32px_32px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)]"
            aria-hidden="true"
          />

          <div className="relative max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              <div className="lg:col-span-6 flex flex-col justify-center">
                {/* Active Telemetry Status Pill */}
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-50 border border-sky-300 w-fit mb-4 backdrop-blur-xs">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[#0369A1] tracking-wider uppercase">
                    The Autonomous Operating System for Business · Live
                  </span>
                </div>

                <h1
                  className="font-display font-bold tracking-[-0.035em] leading-[1.08] text-slate-950 [text-wrap:balance]"
                  style={{ fontSize: 'clamp(2.35rem, 4.2vw, 3.6rem)' }}
                >
                  Tell Your AI What to Do. Watch Your Business Run.
                </h1>

                <p className="text-base sm:text-lg text-slate-700 font-medium leading-relaxed mt-5 max-w-xl">
                  Eliminate SaaS sprawl. Consolidate CRM, financial ledgers, HR capital, supply chain inventory, and cross-departmental automation into an enterprise platform with cryptographically sealed execution proofs.
                </p>

                {/* Primary Action Buttons */}
                <div className="mt-8 flex flex-wrap items-center gap-4">
                  {isAuthenticated ? (
                    <button
                      type="button"
                      onClick={onOpenWorkspace}
                      className="inline-flex items-center gap-2 h-11 px-6 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-sm font-semibold shadow-md hover:shadow-lg transition-all whitespace-nowrap cursor-pointer"
                    >
                      <span>Launch {companyName || 'Enterprise Console'}</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={onLaunchDemo}
                        disabled={demoLoading}
                        className="inline-flex items-center gap-2 h-11 px-6 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-sm font-semibold shadow-md hover:shadow-lg transition-all whitespace-nowrap cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-sky-300" aria-hidden="true" />
                        <span>{demoLoading ? 'Initializing Platform…' : 'Launch Interactive Sandbox'}</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={onEnterSignup}
                        className="h-11 px-5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-900 transition-all whitespace-nowrap cursor-pointer shadow-xs hover:shadow-sm"
                      >
                        Provision Tenant Instance
                      </button>

                      {onOpenContact && (
                        <button
                          type="button"
                          onClick={onOpenContact}
                          className="h-11 px-4 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white text-sm font-semibold text-[#0F2A4A] transition-all whitespace-nowrap cursor-pointer shadow-xs hover:shadow-sm inline-flex items-center gap-2"
                        >
                          <Mail className="w-4 h-4 text-[#0284C7]" />
                          <span>Contact Sales</span>
                        </button>
                      )}
                    </>
                  )}
                </div>

                {/* Micro Assurance Signals */}
                <div className="mt-6 flex flex-wrap items-center gap-y-2 gap-x-5 text-xs text-[#64748B] font-mono">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                    <span>ABN Registered Entity</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                    <span>Zero Data Cross-Contamination</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                    <span>Instant 1-Click Provisioning</span>
                  </span>
                </div>
              </div>

              {/* Hero Architectural Visual Preview */}
              <div className="lg:col-span-6 flex">
                <div className="w-full rounded-xl border border-[#CBD5E1] bg-[#EAEEF4] p-4 sm:p-5 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
                  {/* View Switcher: 6-Floor Tower vs Full Campus */}
                  <div className="flex items-center justify-between pb-3 mb-2 border-b border-[#CBD5E1]/80">
                    <span className="font-mono text-[11px] font-semibold text-[#0F2A4A] flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#0284C7]" />
                      <span>{heroView === 'tower' ? 'Headquarters Tower (6 Floors)' : 'Enterprise Campus (All Facilities)'}</span>
                    </span>
                    <div className="inline-flex items-center p-0.5 rounded-lg bg-[#CBD5E1]/50 text-xs">
                      <button
                        type="button"
                        onClick={() => setHeroView('tower')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                          heroView === 'tower'
                            ? 'bg-white text-[#0F2A4A] shadow-xs'
                            : 'text-[#43474E] hover:text-[#0F2A4A]'
                        }`}
                      >
                        6-Story Tower
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeroView('campus')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                          heroView === 'campus'
                            ? 'bg-white text-[#0F2A4A] shadow-xs'
                            : 'text-[#43474E] hover:text-[#0F2A4A]'
                        }`}
                      >
                        Full Campus
                      </button>
                    </div>
                  </div>

                  <IsometricImage
                    src={
                      heroView === 'tower'
                        ? OVERVIEW_VISUALS.stackedBuilding.imagePath
                        : OVERVIEW_VISUALS.campusOverview.imagePath
                    }
                    alt={
                      heroView === 'tower'
                        ? OVERVIEW_VISUALS.stackedBuilding.imageAlt
                        : OVERVIEW_VISUALS.campusOverview.imageAlt
                    }
                    className="w-full flex-1 flex items-center justify-center min-h-[300px] max-h-[420px]"
                    imgClassName="w-full h-full max-h-[400px] object-contain drop-shadow-md"
                    fallbackLabel={
                      heroView === 'tower'
                        ? '6-Story Corporate Headquarters Cutaway'
                        : 'Enterprise Operations Campus'
                    }
                  />

                  <div className="pt-3 border-t border-[#CBD5E1]/80 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#0F2A4A] flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-[#0284C7]" />
                        {heroView === 'tower' ? 'Headquarters Operating Levels (6 Floors)' : 'Full Multi-Facility Operations'}
                      </span>
                      <span className="font-mono text-[11px] text-[#64748B]">
                        {heroView === 'tower'
                          ? 'Analytics · CRM · Finance · HR · Inventory · Projects'
                          : 'Headquarters Tower · Logistics Warehouse · Storefront'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 font-mono font-medium">
                      {heroView === 'tower'
                        ? '+ Extended Subsystems: Support Desk, Recruitment Suite & Automation Engine (9 Modules Total)'
                        : 'All 9 operational planes unified under single-tenant row-level cryptographic isolation'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* 4-Pillar Quantified Metrics Strip */}
            <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="ep-card-interactive p-5 bg-white border border-slate-300 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-slate-700 uppercase tracking-wider font-bold">
                    Unified Operations
                  </span>
                  <Cpu className="w-4 h-4 text-[#0284C7]" />
                </div>
                <p className="font-display text-2xl sm:text-[28px] font-bold text-slate-950 tabular-nums mt-1">
                  9 Core Modules
                </p>
                <p className="text-xs text-slate-600 font-medium mt-1">
                  Single synchronized schema from prospect to ledger
                </p>
              </div>

              <div className="ep-card-interactive p-5 bg-white border border-slate-300 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-slate-700 uppercase tracking-wider font-bold">
                    Tenant Integrity
                  </span>
                  <Database className="w-4 h-4 text-emerald-600" />
                </div>
                <p className="font-display text-2xl sm:text-[28px] font-bold text-slate-950 tabular-nums mt-1">
                  Row-Level Vault
                </p>
                <p className="text-xs text-slate-600 font-medium mt-1">
                  Cryptographic isolation on every database query
                </p>
              </div>

              <div className="ep-card-interactive p-5 bg-white border border-slate-300 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-slate-700 uppercase tracking-wider font-bold">
                    Response Latency
                  </span>
                  <Zap className="w-4 h-4 text-amber-500" />
                </div>
                <p className="font-display text-2xl sm:text-[28px] font-bold text-slate-950 tabular-nums mt-1">
                  &lt; 50ms Engine
                </p>
                <p className="text-xs text-slate-600 font-medium mt-1">
                  In-memory caching and optimized zero-bloat runtime
                </p>
              </div>

              <div className="ep-card-interactive p-5 bg-white border border-slate-300 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-slate-700 uppercase tracking-wider font-bold">
                    Governance
                  </span>
                  <ShieldCheck className="w-4 h-4 text-[#0F2A4A]" />
                </div>
                <p className="font-display text-2xl sm:text-[28px] font-bold text-slate-950 tabular-nums mt-1">
                  Granular RBAC
                </p>
                <p className="text-xs text-slate-600 font-medium mt-1">
                  Granular administrator, manager, and staff permissions
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Operating Floors Directory */}
        <section id="departments" className="border-t border-slate-300 bg-white py-14 lg:py-18 scroll-mt-20">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-100 border border-slate-300 text-[11px] font-mono text-slate-900 uppercase font-bold">
                <Building2 className="w-3.5 h-3.5" />
                Modular Departments
              </div>
              <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-[-0.02em] text-[#0F2A4A] mt-2.5 [text-wrap:balance]">
                Modular Subsystems. Unified Intelligence.
              </h2>
              <p className="text-sm sm:text-base text-[#43474E] mt-2">
                Click any operational floor below to inspect its dedicated capabilities and automated cross-functional telemetry.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left 5-col Floor List */}
              <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2">
                {LANDING_FLOOR_ORDER.map((key) => {
                  const spec = DEPARTMENT_VISUALS[key];
                  const active = key === selectedFloor;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedFloor(key)}
                      aria-pressed={active}
                      className={`w-full text-left px-4 py-3 rounded-lg border transition-all duration-150 flex items-center justify-between gap-3 cursor-pointer ${
                        active
                          ? 'bg-blue-50 border-2 border-blue-600 text-slate-950 font-bold shadow-sm'
                          : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-100 hover:border-slate-300 font-medium'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0 shadow-xs"
                          style={{ backgroundColor: spec.floorColor }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate">
                            {spec.name}
                          </div>
                          <div
                            className={`text-xs truncate ${
                              active ? 'text-blue-900 font-semibold' : 'text-slate-600 font-medium'
                            }`}
                          >
                            {spec.tagline}
                          </div>
                        </div>
                      </div>
                      <ArrowRight
                        className={`w-4 h-4 shrink-0 transition-transform ${
                          active ? 'text-blue-700 translate-x-1' : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>

              {/* Right 7-col Active Floor Isometric Spotlight */}
              <div className="lg:col-span-7 ep-card p-6 sm:p-8 flex flex-col justify-between bg-white border border-slate-300 shadow-sm">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  <div className="md:col-span-6 rounded-xl border border-slate-300 bg-slate-100 p-3 shadow-inner">
                    <IsometricImage
                      src={activeSpec.imagePath}
                      alt={activeSpec.imageAlt}
                      className="w-full aspect-square flex items-center justify-center"
                      imgClassName="w-full h-full object-contain drop-shadow-sm"
                      fallbackLabel={activeSpec.name}
                    />
                  </div>

                  <div className="md:col-span-6 space-y-4">
                    <div>
                      <span className="font-mono text-xs font-bold text-[#0284C7] bg-[#E0F2FE] px-2 py-0.5 rounded">
                        Floor {activeSpec.floorNumber} · {activeSpec.shortName}
                      </span>
                      <h3 className="font-display text-2xl font-bold text-slate-900 mt-2">
                        {activeSpec.name}
                      </h3>
                      <p className="text-sm text-slate-700 mt-2 leading-relaxed font-medium">
                        {activeSpec.tagline}
                      </p>
                    </div>

                    <ul className="space-y-2.5 pt-2 border-t border-slate-200">
                      {activeSpec.capabilities.map((cap) => (
                        <li key={cap} className="flex items-start gap-2 text-xs sm:text-sm text-slate-900 font-medium">
                          <CheckCircle2
                            className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{cap}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={isAuthenticated ? onOpenWorkspace : onLaunchDemo}
                        disabled={demoLoading}
                        className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs font-semibold transition-all whitespace-nowrap cursor-pointer shadow-xs hover:shadow-md"
                      >
                        <span>
                          {isAuthenticated ? 'Open in Console' : `Test ${activeSpec.shortName} in Sandbox`}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* All 9 Isometric Rooms Visual Strip */}
                <div className="mt-6 pt-5 border-t border-[#E2E8F0]">
                  <p className="font-mono text-[11px] font-semibold text-[#64748B] mb-3">
                    Fast Switch Floor
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-9 gap-2">
                    {LANDING_FLOOR_ORDER.map((key) => {
                      const spec = DEPARTMENT_VISUALS[key];
                      const active = key === selectedFloor;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setSelectedFloor(key)}
                          title={spec.name}
                          aria-label={`Preview ${spec.name}`}
                          className={`p-1.5 rounded-lg border transition-all text-center cursor-pointer ${
                            active
                              ? 'border-[#0284C7] bg-white ring-2 ring-[#0284C7]/20 shadow-xs'
                              : 'border-slate-300 bg-slate-100 hover:border-slate-400'
                          }`}
                        >
                          <IsometricImage
                            src={spec.imagePath}
                            alt={spec.shortName}
                            className="w-full aspect-square"
                            imgClassName="w-full h-full object-contain"
                            fallbackLabel={spec.shortName}
                          />
                          <span className="block font-mono text-[9px] sm:text-[10px] text-slate-900 font-bold mt-1 truncate leading-tight">
                            {spec.shortName}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Cross-Functional Workflow Orchestrator Section */}
        <section id="workflows" className="border-t border-slate-300 bg-[#F8FAFC] py-14 lg:py-18 scroll-mt-20">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#E0F2FE] border border-[#BAE6FD] text-[11px] font-mono text-[#0369A1] uppercase font-bold">
                <Workflow className="w-3.5 h-3.5" />
                Integrated Pipeline Engine
              </div>
              <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-[-0.02em] text-slate-950 mt-2.5 [text-wrap:balance]">
                How Data Flows Seamlessly Without Disparate Zapier Hacks
              </h2>
              <p className="text-sm sm:text-base text-slate-700 font-medium mt-2">
                Observe how an action in one department triggers instant updates across the company with zero sync lag.
              </p>
            </div>

            {/* Interactive Workflow Progress Timeline */}
            <div className="mt-10 max-w-4xl mx-auto">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pb-6 border-b border-slate-200">
                {WORKFLOW_STEPS.map((step, idx) => (
                  <button
                    key={step.step}
                    type="button"
                    onClick={() => setActiveWorkflowIndex(idx)}
                    className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                      activeWorkflowIndex === idx
                        ? 'bg-white border-[#0284C7] ring-2 ring-[#0284C7]/20 shadow-sm'
                        : 'bg-slate-100 border-slate-200 hover:bg-white hover:border-slate-300'
                    } ${idx === WORKFLOW_STEPS.length - 1 ? 'col-span-2 sm:col-span-1' : ''}`}
                  >
                    <span className="font-mono text-xs font-bold text-[#0284C7] block">
                      Phase {step.step}
                    </span>
                    <span className="text-xs font-bold text-slate-900 block mt-1 line-clamp-2 leading-tight">
                      {step.title}
                    </span>
                  </button>
                ))}
              </div>

              {/* Active Step Feature Showcase Card */}
              {(() => {
                const cur = WORKFLOW_STEPS[activeWorkflowIndex];
                return (
                  <div className="mt-6 ep-card p-6 sm:p-8 bg-white border border-slate-300 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                    <div className="space-y-2 max-w-xl">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-900 border border-blue-200">
                          STEP {cur.step}
                        </span>
                        <span className="text-xs font-mono font-semibold text-slate-600">Actor: {cur.actor}</span>
                      </div>
                      <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-950">
                        {cur.title}
                      </h3>
                      <p className="text-sm font-semibold text-slate-900">{cur.action}</p>
                      <p className="text-xs text-slate-700 font-mono font-medium leading-relaxed pt-2 border-t border-slate-200">
                        ⚡ Architectural Impact: {cur.impact}
                      </p>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveWorkflowIndex((prev) => (prev + 1) % WORKFLOW_STEPS.length)
                        }
                        className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs font-semibold transition-all cursor-pointer shadow-xs hover:shadow-md"
                      >
                        <span>Next Workflow Phase</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </section>

        {/* Stack Consolidation & ROI Analysis Section */}
        <section id="roi" className="border-t border-[#E2E8F0] bg-white py-14 lg:py-18 scroll-mt-20">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-5 space-y-4">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#DCFCE7] border border-[#BBF7D0] text-[11px] font-mono text-[#166534] uppercase font-bold">
                  <TrendingDown className="w-3.5 h-3.5" />
                  Software Cost Reduction
                </div>
                <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-[-0.02em] text-[#0F2A4A] [text-wrap:balance]">
                  Stop Paying 7 Different Vendors for Fragmented Tools
                </h2>
                <p className="text-sm text-[#43474E] leading-relaxed">
                  Companies typically waste thousands per employee each year stitching together disparate point solutions that fail to synchronize and demand costly integration maintenance.
                </p>

                <div className="p-4 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-semibold text-[#166534] uppercase tracking-wider font-mono">
                      Average Savings
                    </span>
                    <span className="font-display text-3xl font-extrabold text-[#15803D]">
                      {savingsPct}% / Seat
                    </span>
                  </div>
                  <p className="text-xs text-[#166534] leading-relaxed">
                    Reduce software spend from <strong className="line-through">${totalLegacyCost}/mo</strong> down to <strong>${cipherSuiteCost}/mo</strong> per user, with zero API connector fees.
                  </p>
                  {onOpenContact && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={onOpenContact}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D] hover:text-[#166534] hover:underline cursor-pointer"
                      >
                        <span>Request Architecture Consultation</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Stack Comparison Matrix */}
              <div
                role="table"
                aria-label="Cost Comparison: Disparate Vendors vs CipherSuite"
                className="lg:col-span-7 ep-card overflow-hidden bg-white border border-[#CBD5E1]"
              >
                <div role="rowgroup" className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0]">
                  <div role="row" className="flex items-center justify-between">
                    <span role="columnheader" className="font-mono text-xs font-bold text-[#0F2A4A]">
                      Operational Capability
                    </span>
                    <div className="flex items-center gap-6 font-mono text-xs font-semibold text-[#64748B]">
                      <span role="columnheader">Disparate Vendors</span>
                      <span role="columnheader" className="text-[#0284C7]">CipherSuite</span>
                    </div>
                  </div>
                </div>

                <div role="rowgroup" className="divide-y divide-[#E2E8F0]">
                  {STACK_COMPARISON.map((row) => (
                    <div
                      key={row.category}
                      role="row"
                      className="px-5 py-3.5 flex items-center justify-between gap-4 text-xs"
                    >
                      <div role="cell">
                        <span className="font-semibold text-[#111C2C] block">{row.category}</span>
                        <span className="text-[11px] text-[#64748B] font-mono">{row.legacyTool}</span>
                      </div>
                      <div role="cell" className="flex items-center gap-8 shrink-0 font-mono">
                        <span className="text-[#64748B] tabular-nums">${row.legacyCost}/mo</span>
                        <span className="inline-flex items-center gap-1 font-bold text-[#15803D] bg-[#DCFCE7] px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Included
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-4 bg-slate-100 border-t border-slate-300 text-slate-900 flex items-center justify-between">
                  <div>
                    <span className="font-mono text-xs font-bold text-slate-700 block">Total Monthly Cost</span>
                    <span className="font-display text-lg font-bold text-slate-950">One Unified System</span>
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-xs text-red-600 line-through mr-3 font-semibold">${totalLegacyCost}</span>
                    <span className="font-display text-2xl font-extrabold text-[#0284C7]">${cipherSuiteCost}</span>
                    <span className="text-xs font-semibold text-slate-700"> / user</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Security & Multi-Tenant Architecture */}
        <section id="security" className="border-t border-[#E2E8F0] bg-[#F8FAFC] py-14 lg:py-18 scroll-mt-20">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-6">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#E0F2FE] border border-[#BAE6FD] text-[11px] font-mono text-[#0369A1] uppercase font-bold">
                    <Lock className="w-3.5 h-3.5" />
                    Security &amp; Data Governance
                  </div>
                  <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-[-0.02em] text-[#0F2A4A] mt-2.5 [text-wrap:balance]">
                    Protected from the login page to the database row
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {SECURITY_PILLARS.map((pillar) => (
                    <div key={pillar.title} className="ep-card p-5 space-y-2 bg-white">
                      <div className="flex items-center gap-2 text-[#0F2A4A]">
                        <Lock className="w-4 h-4 text-[#0284C7] shrink-0" aria-hidden="true" />
                        <h3 className="font-display text-sm font-bold">{pillar.title}</h3>
                      </div>
                      <p className="text-xs text-[#43474E] leading-relaxed">{pillar.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div id="architecture" className="lg:col-span-6">
                <div className="ep-card p-5 sm:p-6 bg-white space-y-4 shadow-sm">
                  <div className="rounded-xl border border-[#CBD5E1] bg-[#EDF2F7] p-4">
                    <IsometricImage
                      src={OVERVIEW_VISUALS.campusOverview.imagePath}
                      alt={OVERVIEW_VISUALS.campusOverview.imageAlt}
                      className="w-full aspect-[16/10] flex items-center justify-center"
                      imgClassName="w-full h-full object-contain drop-shadow-sm"
                      fallbackLabel="Enterprise Campus Architecture"
                    />
                  </div>
                  <div className="pt-2">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-display text-base font-bold text-[#0F2A4A]">
                        Connected departments, scoped company access
                      </h3>
                      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] shrink-0 text-[#065F46] font-mono text-[11px] font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" aria-hidden="true" />
                        <span>Internally tested</span>
                      </div>
                    </div>
                    <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                      Recruitment hires onboard into HR, Won deals spawn Project tasks, and Stock
                      movements alert Procurement automatically inside each company boundary.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Final Conversion Section */}
        <section className="border-t border-slate-300 bg-slate-100 text-slate-900 py-14 lg:py-16">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-blue-100 text-[11px] font-mono text-blue-900 mb-2 font-bold">
                Instant Cloud Deployment
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] [text-wrap:balance] text-slate-950">
                Ready to Accelerate Your Enterprise Operations?
              </h2>
              <p className="text-sm text-slate-700 font-medium mt-2 max-w-2xl leading-relaxed">
                Provision a dedicated multi-tenant workspace with instant cryptographic partitioning, or explore pre-configured enterprise roles in our interactive sandbox.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={onOpenWorkspace}
                  className="inline-flex items-center gap-2 h-11 px-6 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-sm font-semibold transition-all whitespace-nowrap shadow-md hover:shadow-lg cursor-pointer"
                >
                  <span>Enterprise Console</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onLaunchDemo}
                    disabled={demoLoading}
                    className="inline-flex items-center gap-2 h-11 px-5 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-sm font-semibold transition-all whitespace-nowrap shadow-md hover:shadow-lg cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-sky-300" aria-hidden="true" />
                    <span>{demoLoading ? 'Initializing Platform…' : 'Launch Interactive Sandbox'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onEnterSignup}
                    className="h-11 px-5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-sm font-semibold transition-all whitespace-nowrap shadow-xs hover:shadow-sm cursor-pointer"
                  >
                    Provision Tenant Instance
                  </button>
                  {onOpenContact && (
                    <button
                      type="button"
                      onClick={onOpenContact}
                      className="inline-flex items-center gap-2 h-11 px-5 rounded-lg border border-slate-300 hover:border-slate-400 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold transition-all whitespace-nowrap cursor-pointer shadow-xs"
                    >
                      <Mail className="w-4 h-4 text-sky-600" aria-hidden="true" />
                      <span>Contact Enterprise Sales</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-white border-t border-[#E2E8F0] py-8">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
            <CipherLogo className="w-6 h-6" showText={true} textClassName="text-sm font-bold text-[#0F2A4A]" />
            <nav aria-label="Footer Navigation" className="flex flex-wrap items-center gap-6">
              <a href="#overview" className="hover:text-[#0F2A4A] transition-colors">
                Overview
              </a>
              <a href="#departments" className="hover:text-[#0F2A4A] transition-colors">
                Modules
              </a>
              <a href="#workflows" className="hover:text-[#0F2A4A] transition-colors">
                Workflows
              </a>
              <a href="#roi" className="hover:text-[#0F2A4A] transition-colors">
                ROI &amp; Pricing
              </a>
              <a href="/security" className="hover:text-[#0F2A4A] transition-colors">
                Security
              </a>
              {onOpenContact && (
                <button
                  type="button"
                  onClick={onOpenContact}
                  className="hover:text-[#0F2A4A] transition-colors cursor-pointer"
                >
                  Contact Sales
                </button>
              )}
              <button
                type="button"
                onClick={onEnterLogin}
                className="hover:text-[#0F2A4A] transition-colors cursor-pointer"
              >
                Enterprise Sign In
              </button>
            </nav>
          </div>
          <div className="pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] font-mono text-[#64748B]">
            <span>© {new Date().getFullYear()} CipherSuite. All rights reserved.</span>
            <span>Documented controls · Internal testing · Security programme</span>
          </div>
        </div>
      </footer>
    </div>
  );
}