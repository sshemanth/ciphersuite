import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Cpu,
  CreditCard,
  Database,
  FileCheck,
  FileSpreadsheet,
  FileText,
  Globe,
  HardHat,
  HelpCircle,
  Layers,
  Lock,
  Mail,
  RefreshCw,
  Scale,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingDown,
  Users,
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

export interface LandingPageProps {
  isAuthenticated: boolean;
  companyName?: string;
  demoLoading: boolean;
  onEnterLogin: () => void;
  onEnterSignup: () => void;
  onEnterSignupWithCategory?: (
    category: 'general' | 'real_estate' | 'construction',
    currency?: string
  ) => void;
  onOpenWorkspace: () => void;
  onLaunchDemo: () => void;
  onOpenContact?: () => void;
}

export type LandingPageTab = 'home' | 'industries' | 'ai' | 'pricing' | 'about';

export const CURRENCY_CONVERSION: Record<
  string,
  { rate: number; symbol: string; label: string; name: string }
> = {
  USD: { rate: 1.0, symbol: '$', label: 'USD ($)', name: 'US Dollar' },
  EUR: { rate: 0.92, symbol: '€', label: 'EUR (€)', name: 'Euro' },
  GBP: { rate: 0.79, symbol: '£', label: 'GBP (£)', name: 'British Pound' },
  INR: { rate: 86.5, symbol: '₹', label: 'INR (₹)', name: 'Indian Rupee' },
  AED: { rate: 3.67, symbol: 'AED ', label: 'AED (د.إ)', name: 'UAE Dirham' },
  AUD: { rate: 1.55, symbol: 'A$', label: 'AUD (A$)', name: 'Australian Dollar' },
  SGD: { rate: 1.35, symbol: 'S$', label: 'SGD (S$)', name: 'Singapore Dollar' },
  CAD: { rate: 1.38, symbol: 'C$', label: 'CAD (C$)', name: 'Canadian Dollar' },
};

const STACK_COMPARISON = [
  { category: 'Customer Relationship (CRM)', legacyTool: 'Salesforce Enterprise', legacyCost: 150 },
  { category: 'Accounting & Invoicing', legacyTool: 'NetSuite / QuickBooks', legacyCost: 95 },
  { category: 'Human Capital & Leave (HR)', legacyTool: 'BambooHR / Workday', legacyCost: 85 },
  { category: 'Warehouse & Inventory', legacyTool: 'Fishbowl / TradeGecko', legacyCost: 80 },
  { category: 'Project Milestones & Tasks', legacyTool: 'Asana / Monday.com', legacyCost: 40 },
  { category: 'Customer Support Desk', legacyTool: 'Zendesk Suite', legacyCost: 55 },
  { category: 'Recruitment & Applicant Pipeline', legacyTool: 'Greenhouse / Lever', legacyCost: 75 },
];

const SECURITY_PILLARS = [
  {
    title: 'Row-level company isolation',
    detail:
      'Every database query is strictly filtered by the signed-in user’s organization. Your business records are completely separated from all other tenants.',
  },
  {
    title: 'scrypt passwords and hashed sessions',
    detail:
      'User credentials are encrypted using salted 64-byte scrypt hashes with timing-safe comparisons. Session tokens are stored as cryptographic SHA-256 hashes.',
  },
  {
    title: 'Origin checks, rate limits and roles',
    detail:
      'Mutating routes enforce CSRF origin protection, sliding-window rate limiters, and strict 8-role permission gates that block unauthorized actions.',
  },
  {
    title: 'Audit log & immutable receipts',
    detail:
      'Every transactional write generates a verifiable proof receipt logged to your company ledger with rollback protection if any step fails.',
  },
];

export function LandingPage({
  isAuthenticated,
  companyName,
  demoLoading,
  onEnterLogin,
  onEnterSignup,
  onEnterSignupWithCategory,
  onOpenWorkspace,
  onLaunchDemo,
  onOpenContact,
}: LandingPageProps) {
  const [activePage, setActivePage] = useState<LandingPageTab>('home');
  const [selectedCurrency, setSelectedCurrency] = useState<string>('USD');
  const [selectedIndustry, setSelectedIndustry] = useState<'real_estate' | 'construction' | 'general'>('real_estate');
  const [selectedFloor, setSelectedFloor] = useState<ModuleKey>('crm');
  const [heroView, setHeroView] = useState<'tower' | 'campus'>('tower');

  const currInfo = CURRENCY_CONVERSION[selectedCurrency] || CURRENCY_CONVERSION.USD;
  const totalLegacyUSD = STACK_COMPARISON.reduce((acc, curr) => acc + curr.legacyCost, 0);
  const cipherSuiteUSD = 49;
  const convertedCipherSuite = Math.round(cipherSuiteUSD * currInfo.rate);
  const convertedLegacy = Math.round(totalLegacyUSD * currInfo.rate);
  const savingsPct = Math.round(((totalLegacyUSD - cipherSuiteUSD) / totalLegacyUSD) * 100);

  const formatPrice = (usd: number) => {
    const converted = Math.round(usd * currInfo.rate);
    return `${currInfo.symbol}${converted.toLocaleString('en-US')}`;
  };

  const handleStartWithCategory = (category: 'general' | 'real_estate' | 'construction') => {
    if (onEnterSignupWithCategory) {
      onEnterSignupWithCategory(category, selectedCurrency);
    } else {
      onEnterSignup();
    }
  };

  const activeSpec = DEPARTMENT_VISUALS[selectedFloor];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#111C2C] flex flex-col antialiased selection:bg-[#F1F5F9]/20 selection:text-[#0F2A4A]">
      {/* 1. Top Navigation Bar: 5 Clean Pages + Currency Selector + Auth CTAs */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Logo */}
          <button
            type="button"
            onClick={() => setActivePage('home')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 group focus-visible:outline-2 focus-visible:outline-[#0284C7] rounded-lg cursor-pointer"
            aria-label="CipherSuite Home"
          >
            <CipherLogo className="w-8 h-8" showText={true} badge="ENTERPRISE" />
          </button>

          {/* 5-Page Navigation Tabs */}
          <nav
            aria-label="Website Navigation"
            className="hidden md:flex items-center gap-1.5 p-1 rounded-xl bg-slate-100/90 border border-slate-200 text-xs font-semibold text-slate-700"
          >
            <button
              type="button"
              onClick={() => setActivePage('home')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                activePage === 'home'
                  ? 'bg-white text-[#0F2A4A] font-bold shadow-xs'
                  : 'hover:text-[#0F2A4A] hover:bg-slate-200/50'
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => setActivePage('industries')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                activePage === 'industries'
                  ? 'bg-white text-[#0F2A4A] font-bold shadow-xs'
                  : 'hover:text-[#0F2A4A] hover:bg-slate-200/50'
              }`}
            >
              Industries &amp; Portals
            </button>
            <button
              type="button"
              onClick={() => setActivePage('ai')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                activePage === 'ai'
                  ? 'bg-white text-[#0F2A4A] font-bold shadow-xs'
                  : 'hover:text-[#0F2A4A] hover:bg-slate-200/50'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#0284C7]" />
              <span>AI &amp; Scanner</span>
            </button>
            <button
              type="button"
              onClick={() => setActivePage('pricing')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                activePage === 'pricing'
                  ? 'bg-white text-[#0F2A4A] font-bold shadow-xs'
                  : 'hover:text-[#0F2A4A] hover:bg-slate-200/50'
              }`}
            >
              Global Pricing
            </button>
            <button
              type="button"
              onClick={() => setActivePage('about')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                activePage === 'about'
                  ? 'bg-white text-[#0F2A4A] font-bold shadow-xs'
                  : 'hover:text-[#0F2A4A] hover:bg-slate-200/50'
              }`}
            >
              About Our Idea
            </button>
          </nav>

          {/* Right Action Controls: Currency Switcher & Auth Buttons */}
          <div className="flex items-center gap-2.5 shrink-0">
            {/* Global Currency Selector Pill */}
            <div className="flex items-center gap-1 bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs">
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              <select
                aria-label="Select currency"
                value={selectedCurrency}
                onChange={(e) => setSelectedCurrency(e.target.value)}
                className="bg-transparent font-mono font-bold text-slate-800 text-xs focus:outline-none cursor-pointer"
              >
                {Object.keys(CURRENCY_CONVERSION).map((code) => (
                  <option key={code} value={code}>
                    {CURRENCY_CONVERSION[code].label}
                  </option>
                ))}
              </select>
            </div>

            {isAuthenticated ? (
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shadow-xs hover:shadow-md cursor-pointer"
              >
                {companyName ? `Open ${companyName}` : 'Enterprise Console'}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onEnterLogin}
                  className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs sm:text-sm font-semibold text-slate-800 transition-all whitespace-nowrap cursor-pointer shadow-2xs"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={onLaunchDemo}
                  disabled={demoLoading}
                  className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-950 text-xs sm:text-sm font-bold transition-all whitespace-nowrap shadow-2xs cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>{demoLoading ? 'Starting…' : 'Try Live Demo'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleStartWithCategory('general')}
                  className="h-9 px-3.5 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shadow-xs hover:shadow-md cursor-pointer"
                >
                  Create Account
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Navigation Strip */}
        <div className="md:hidden flex overflow-x-auto px-4 py-2 border-t border-slate-200 bg-slate-50 gap-1.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActivePage('home')}
            className={`px-2.5 py-1 rounded-md shrink-0 ${
              activePage === 'home' ? 'bg-[#0F2A4A] text-white font-bold' : 'text-slate-700'
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => setActivePage('industries')}
            className={`px-2.5 py-1 rounded-md shrink-0 ${
              activePage === 'industries' ? 'bg-[#0F2A4A] text-white font-bold' : 'text-slate-700'
            }`}
          >
            Industries &amp; Portals
          </button>
          <button
            type="button"
            onClick={() => setActivePage('ai')}
            className={`px-2.5 py-1 rounded-md shrink-0 ${
              activePage === 'ai' ? 'bg-[#0F2A4A] text-white font-bold' : 'text-slate-700'
            }`}
          >
            AI &amp; Scanner
          </button>
          <button
            type="button"
            onClick={() => setActivePage('pricing')}
            className={`px-2.5 py-1 rounded-md shrink-0 ${
              activePage === 'pricing' ? 'bg-[#0F2A4A] text-white font-bold' : 'text-slate-700'
            }`}
          >
            Global Pricing
          </button>
          <button
            type="button"
            onClick={() => setActivePage('about')}
            className={`px-2.5 py-1 rounded-md shrink-0 ${
              activePage === 'about' ? 'bg-[#0F2A4A] text-white font-bold' : 'text-slate-700'
            }`}
          >
            About Our Idea
          </button>
        </div>
      </header>

      {/* 2. Main Multi-Page Content Area */}
      <main className="flex-1">
        {/* ========================================================================= */}
        {/* PAGE 1: HOME (Clean, Clear Business Idea & Category Picker - Zero Clutter) */}
        {/* ========================================================================= */}
        {activePage === 'home' && (
          <div className="space-y-16 py-10 lg:py-16">
            {/* Hero Section */}
            <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                <div className="lg:col-span-7 space-y-6">
                  {/* Badge */}
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-50 border border-sky-300 w-fit backdrop-blur-xs">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
                    </span>
                    <span className="font-mono text-[11px] font-bold text-[#0369A1] tracking-wider uppercase">
                      Simple, Complete Business Operating System · 17+ Global Currencies
                    </span>
                  </div>

                  {/* Headline */}
                  <h1
                    className="font-display font-bold tracking-tight text-slate-950 leading-[1.12]"
                    style={{ fontSize: 'clamp(2.2rem, 3.8vw, 3.4rem)' }}
                  >
                    Run Your Entire Business in One Place. Tailored to Your Industry.
                  </h1>

                  {/* Plain-English Subtitle */}
                  <p className="text-base sm:text-lg text-slate-700 font-normal leading-relaxed max-w-2xl">
                    Choose your business category—<strong>General Business</strong>, <strong>Real Estate</strong>, or <strong>Construction</strong>—and get only the exact tools, partner portals, and step-by-step AI assistant your team needs. No technical knowledge required.
                  </p>

                  {/* Primary Action Buttons */}
                  <div className="flex flex-wrap items-center gap-3.5 pt-2">
                    <button
                      type="button"
                      onClick={onLaunchDemo}
                      disabled={demoLoading}
                      className="inline-flex items-center gap-2 h-11 px-6 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-sm font-semibold shadow-md hover:shadow-lg transition-all cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 text-sky-300" />
                      <span>{demoLoading ? 'Starting Demo…' : 'Try Live Interactive Demo'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleStartWithCategory('general')}
                      className="h-11 px-5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-sm font-semibold transition-all shadow-xs hover:shadow-sm cursor-pointer"
                    >
                      Create Your Workspace
                    </button>

                    <button
                      type="button"
                      onClick={() => setActivePage('industries')}
                      className="h-11 px-4 rounded-lg text-sm font-semibold text-[#0284C7] hover:text-[#0369A1] hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <span>Explore Industries</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Assurance Signals */}
                  <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono text-slate-600">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>No Disparate Sync Plugins</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>$0 Instant AI Assistant</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Works in {currInfo.label}</span>
                    </span>
                  </div>
                </div>

                {/* Hero Architectural Isometric Visual */}
                <div className="lg:col-span-5">
                  <div className="w-full rounded-2xl border border-[#CBD5E1] bg-[#EAEEF4] p-4 sm:p-5 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between pb-3 mb-2 border-b border-[#CBD5E1]/80">
                      <span className="font-mono text-[11px] font-semibold text-[#0F2A4A] flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-[#0284C7]" />
                        <span>{heroView === 'tower' ? 'Headquarters Tower (6 Floors)' : 'Enterprise Campus'}</span>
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
                          6-Floor Tower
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
                          Campus View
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
                      className="w-full aspect-[4/3] flex items-center justify-center max-h-[340px]"
                      imgClassName="w-full h-full object-contain drop-shadow-md"
                      fallbackLabel="CipherSuite Headquarters"
                    />

                    <div className="pt-3 border-t border-[#CBD5E1]/80 flex items-center justify-between text-xs text-slate-700">
                      <span className="font-semibold text-[#0F2A4A]">Connected Operating Floors</span>
                      <span className="font-mono text-[11px] text-slate-600">Analytics · CRM · Finance · HR · Inventory</span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Interactive "Pick Your Business Category" Showcase */}
            <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
              <div className="text-center max-w-2xl mx-auto space-y-2 mb-10">
                <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-900 text-xs font-mono font-bold uppercase tracking-wider">
                  Pick Your Business Category
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
                  Customized for Your Line of Work from Day 1
                </h2>
                <p className="text-slate-700 text-sm sm:text-base">
                  No generic software that requires weeks of customization. Choose your industry below to start with pre-configured workflows, forms, and portals.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* 1. Real Estate & Property */}
                <div className="rounded-2xl border-2 border-emerald-200 bg-white p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
                        <Building2 className="w-6 h-6" />
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-mono text-[11px] font-bold">
                        Towers &amp; Plots
                      </span>
                    </div>
                    <div>
                      <h3 className="font-display text-xl font-bold text-slate-950">
                        Real Estate &amp; Property
                      </h3>
                      <p className="text-xs text-slate-600 font-medium mt-1 leading-relaxed">
                        For builders, developers, real estate agencies, and property management firms.
                      </p>
                    </div>

                    <ul className="space-y-2.5 pt-3 border-t border-slate-100 text-xs text-slate-800 font-medium">
                      <li className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span><strong>Tower &amp; Unit Matrix:</strong> Floor-by-floor real-time inventory matrix with pricing</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span><strong>Broker Lead Portal:</strong> Instant duplicate check on phone/email to protect commissions</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span><strong>Buyer Payment Schedules:</strong> Milestone payment demands &amp; printable cost sheets</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span><strong>Handover Snag List:</strong> Buyer inspection defect tickets and contractor sign-offs</span>
                      </li>
                    </ul>
                  </div>

                  <div className="pt-6">
                    <button
                      type="button"
                      onClick={() => handleStartWithCategory('real_estate')}
                      className="w-full h-10 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <span>Start with Real Estate</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* 2. Construction & Civil */}
                <div className="rounded-2xl border-2 border-amber-200 bg-white p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                        <HardHat className="w-6 h-6" />
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-mono text-[11px] font-bold">
                        BOQ &amp; Sites
                      </span>
                    </div>
                    <div>
                      <h3 className="font-display text-xl font-bold text-slate-950">
                        Construction &amp; Civil
                      </h3>
                      <p className="text-xs text-slate-600 font-medium mt-1 leading-relaxed">
                        For general contractors, civil engineers, site managers, and trade subcontractors.
                      </p>
                    </div>

                    <ul className="space-y-2.5 pt-3 border-t border-slate-100 text-xs text-slate-800 font-medium">
                      <li className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <span><strong>Bill of Quantities (BOQ):</strong> Structural line items with auto-cumulative measurements</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <span><strong>Mobile Daily Site Progress (DPR):</strong> Site engineers log labor, machinery &amp; work executed</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <span><strong>Subcontractor RA Bills:</strong> Running bills with automatic retention holdback calculations</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <span><strong>Architect Drawing Sign-offs:</strong> Structural RFI reviews and stamp approvals</span>
                      </li>
                    </ul>
                  </div>

                  <div className="pt-6">
                    <button
                      type="button"
                      onClick={() => handleStartWithCategory('construction')}
                      className="w-full h-10 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <span>Start with Construction</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* 3. General Business & Services */}
                <div className="rounded-2xl border-2 border-sky-200 bg-white p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="w-12 h-12 rounded-xl bg-sky-100 text-sky-800 flex items-center justify-center">
                        <Briefcase className="w-6 h-6" />
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-900 font-mono text-[11px] font-bold">
                        Universal Suite
                      </span>
                    </div>
                    <div>
                      <h3 className="font-display text-xl font-bold text-slate-950">
                        General Business &amp; Services
                      </h3>
                      <p className="text-xs text-slate-600 font-medium mt-1 leading-relaxed">
                        For service providers, SaaS companies, retail, logistics, and trading firms.
                      </p>
                    </div>

                    <ul className="space-y-2.5 pt-3 border-t border-slate-100 text-xs text-slate-800 font-medium">
                      <li className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                        <span><strong>CRM &amp; Sales Pipeline:</strong> Lead qualification, visual stages, and deal forecasting</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                        <span><strong>Invoicing &amp; Expenses:</strong> Multi-currency invoices, tax calculations, and P&amp;L ledger</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                        <span><strong>Inventory &amp; Suppliers:</strong> Multi-location warehouse stock with low-stock guardrails</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                        <span><strong>HR, Support &amp; Projects:</strong> Employee directory, customer tickets, and client tasks</span>
                      </li>
                    </ul>
                  </div>

                  <div className="pt-6">
                    <button
                      type="button"
                      onClick={() => handleStartWithCategory('general')}
                      className="w-full h-10 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <span>Start with General Business</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* 3 Simple Reasons Businesses Choose CipherSuite */}
            <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 border-t border-slate-200 pt-14">
              <div className="text-center max-w-xl mx-auto space-y-2 mb-10">
                <span className="text-xs font-mono font-bold text-[#0284C7] uppercase tracking-wider">
                  Why It’s Different
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
                  Three Simple Reasons Businesses Choose CipherSuite
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0284C7] flex items-center justify-center font-bold font-mono text-sm">
                    01
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-950">
                    No Confusing Clutter
                  </h3>
                  <p className="text-sm text-slate-700 leading-relaxed font-normal">
                    You only see the screens and terminology for your chosen industry. Real estate teams see towers and payment milestones; construction teams see BOQs and daily progress. No extra tabs you don’t need.
                  </p>
                </div>

                <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold font-mono text-sm">
                    02
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-950">
                    Safe AI That Always Asks First
                  </h3>
                  <p className="text-sm text-slate-700 leading-relaxed font-normal">
                    Ask your AI helper in everyday English. It runs in milliseconds at $0 cost and always pauses with a clear preview card for your approval before changing money or stock.
                  </p>
                </div>

                <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold font-mono text-sm">
                    03
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-950">
                    Works Worldwide in Any Currency
                  </h3>
                  <p className="text-sm text-slate-700 leading-relaxed font-normal">
                    Built-in support for 17+ global currencies (USD, EUR, GBP, INR, AED, AUD, SGD, CAD) and instant PDF document scanning that extracts tables directly into your workspace.
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ========================================================================= */}
        {/* PAGE 2: INDUSTRIES & PORTALS (`activePage === 'industries'`)               */}
        {/* ========================================================================= */}
        {activePage === 'industries' && (
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 space-y-12">
            <div className="text-center max-w-2xl mx-auto space-y-3">
              <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-900 text-xs font-mono font-bold uppercase tracking-wider">
                Industry-Specific Workflows &amp; Portals
              </span>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-950">
                Tailored for Real Estate, Construction &amp; General Business
              </h1>
              <p className="text-slate-700 text-sm sm:text-base">
                Explore how external partners (brokers, subcontractors, buyers, architects) collaborate directly with your team through dedicated, zero-training portals.
              </p>
            </div>

            {/* Industry Selector Tabs */}
            <div className="flex justify-center">
              <div className="inline-flex p-1.5 rounded-2xl bg-slate-200/80 border border-slate-300 gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedIndustry('real_estate')}
                  className={`px-4 sm:px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${
                    selectedIndustry === 'real_estate'
                      ? 'bg-white text-emerald-950 shadow-sm'
                      : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  <Building2 className="w-4 h-4 text-emerald-600" />
                  <span>Real Estate &amp; Property</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIndustry('construction')}
                  className={`px-4 sm:px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${
                    selectedIndustry === 'construction'
                      ? 'bg-white text-amber-950 shadow-sm'
                      : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  <HardHat className="w-4 h-4 text-amber-600" />
                  <span>Construction &amp; Civil</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIndustry('general')}
                  className={`px-4 sm:px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${
                    selectedIndustry === 'general'
                      ? 'bg-white text-[#0F2A4A] shadow-sm'
                      : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  <Briefcase className="w-4 h-4 text-[#0284C7]" />
                  <span>General Business</span>
                </button>
              </div>
            </div>

            {/* Selected Industry Details */}
            {selectedIndustry === 'real_estate' && (
              <div className="space-y-10 animate-in fade-in duration-200">
                {/* 4 Simple Steps */}
                <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
                  <div>
                    <span className="font-mono text-xs font-bold text-emerald-700 uppercase">Real Estate Flow</span>
                    <h2 className="font-display text-2xl font-bold text-slate-950 mt-1">
                      How Real Estate Operations Work in 4 Simple Steps
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <span className="font-mono text-xs font-bold text-emerald-700">Step 01</span>
                      <h3 className="font-bold text-sm text-slate-950">Setup Towers &amp; Units</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Configure residential or commercial towers, floor layouts, unit numbers, super built-up areas, and base pricing.
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <span className="font-mono text-xs font-bold text-emerald-700">Step 02</span>
                      <h3 className="font-bold text-sm text-slate-950">Invite Channel Partners</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Brokers register buyer leads via their portal. The system instantly checks phone/email duplicate leads across all partners.
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <span className="font-mono text-xs font-bold text-emerald-700">Step 03</span>
                      <h3 className="font-bold text-sm text-slate-950">Generate Cost Sheets</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Issue printable cost sheets with taxes and payment milestone plans (e.g. Plinth 20%, 5th Slab 25%, Possession 10%).
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <span className="font-mono text-xs font-bold text-emerald-700">Step 04</span>
                      <h3 className="font-bold text-sm text-slate-950">Handover &amp; Snag Tracking</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Track construction milestones for buyers, receive milestone payments, and resolve pre-possession snag inspection tickets.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Built-In External Partner Portals */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="p-6 rounded-2xl bg-white border border-emerald-200 shadow-xs space-y-3">
                    <div className="flex items-center gap-2.5 text-emerald-800">
                      <Users className="w-5 h-5 text-emerald-600" />
                      <h3 className="font-display text-lg font-bold">Channel Partner &amp; Broker Portal</h3>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      An external link for registered property brokers. They can submit new buyer leads, check duplicate lead protection status, and view earned commission payouts without having staff access to your internal accounting or CRM.
                    </p>
                    <div className="pt-2">
                      <span className="inline-block px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-900 border border-emerald-200 font-mono text-[11px] font-bold">
                        Role: broker · Scoped Row-Level Isolation
                      </span>
                    </div>
                  </div>

                  <div className="p-6 rounded-2xl bg-white border border-emerald-200 shadow-xs space-y-3">
                    <div className="flex items-center gap-2.5 text-emerald-800">
                      <Smartphone className="w-5 h-5 text-emerald-600" />
                      <h3 className="font-display text-lg font-bold">Buyer &amp; Allottee Portal</h3>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Homebuyers log in to see their specific unit’s construction progress photos, download payment demand notices, review milestone receipts, and raise pre-possession snag/defect inspection requests.
                    </p>
                    <div className="pt-2">
                      <span className="inline-block px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-900 border border-emerald-200 font-mono text-[11px] font-bold">
                        Role: buyer · Zero Cross-Buyer Visibility
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {selectedIndustry === 'construction' && (
              <div className="space-y-10 animate-in fade-in duration-200">
                {/* 4 Simple Steps */}
                <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
                  <div>
                    <span className="font-mono text-xs font-bold text-amber-700 uppercase">Construction Flow</span>
                    <h2 className="font-display text-2xl font-bold text-slate-950 mt-1">
                      How Construction &amp; Civil Sites Run in 4 Steps
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <span className="font-mono text-xs font-bold text-amber-700">Step 01</span>
                      <h3 className="font-bold text-sm text-slate-950">Import / Build BOQ</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Upload a PDF Bill of Quantities or enter work items with tender quantities, rates, and unit measurements (m³, sq.ft, kg).
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <span className="font-mono text-xs font-bold text-amber-700">Step 02</span>
                      <h3 className="font-bold text-sm text-slate-950">Mobile Daily Progress (DPR)</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Site engineers log daily executed work quantities, concrete pour cubic meters, labor headcounts, and equipment hours.
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <span className="font-mono text-xs font-bold text-amber-700">Step 03</span>
                      <h3 className="font-bold text-sm text-slate-950">Subcontractor RA Bills</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Subcontractors submit Running Account bills. The system automatically computes retention holdback (e.g. 5%) and TDS deductions.
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <span className="font-mono text-xs font-bold text-amber-700">Step 04</span>
                      <h3 className="font-bold text-sm text-slate-950">Architect Sign-offs</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Consultants and structural engineers review RFIs, sign off on drawing revisions, and log site inspection certificates.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Built-In External Partner Portals */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="p-6 rounded-2xl bg-white border border-amber-200 shadow-xs space-y-3">
                    <div className="flex items-center gap-2 text-amber-800">
                      <Smartphone className="w-5 h-5 text-amber-600" />
                      <h3 className="font-display text-base font-bold">Site Engineer DPR Console</h3>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Touch-optimized mobile interface for on-site civil engineers to submit daily progress reports directly from mobile phones.
                    </p>
                    <span className="inline-block px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 font-mono text-[11px] font-bold">
                      Role: site_engineer
                    </span>
                  </div>

                  <div className="p-6 rounded-2xl bg-white border border-amber-200 shadow-xs space-y-3">
                    <div className="flex items-center gap-2 text-amber-800">
                      <FileSpreadsheet className="w-5 h-5 text-amber-600" />
                      <h3 className="font-display text-base font-bold">Subcontractor RA Bill Portal</h3>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Subcontractors log in to view BOQ line items assigned to their work order and submit running progress billings with retention math.
                    </p>
                    <span className="inline-block px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 font-mono text-[11px] font-bold">
                      Role: vendor_subcontractor
                    </span>
                  </div>

                  <div className="p-6 rounded-2xl bg-white border border-amber-200 shadow-xs space-y-3">
                    <div className="flex items-center gap-2 text-amber-800">
                      <FileText className="w-5 h-5 text-amber-600" />
                      <h3 className="font-display text-base font-bold">Architect RFI &amp; Drawing Portal</h3>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Structural consultants and architects review requests for information (RFI), upload revision drawings, and record sign-offs.
                    </p>
                    <span className="inline-block px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 font-mono text-[11px] font-bold">
                      Role: architect_consultant
                    </span>
                  </div>
                </div>
              </div>
            )}

            {selectedIndustry === 'general' && (
              <div className="space-y-10 animate-in fade-in duration-200">
                {/* 4 Simple Steps */}
                <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
                  <div>
                    <span className="font-mono text-xs font-bold text-sky-700 uppercase">General Business Flow</span>
                    <h2 className="font-display text-2xl font-bold text-slate-950 mt-1">
                      How General Services &amp; Trade Run in 4 Steps
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <span className="font-mono text-xs font-bold text-sky-700">Step 01</span>
                      <h3 className="font-bold text-sm text-slate-950">Quick Setup</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Choose your primary operating currency ({currInfo.label}) and unlock needed modules (CRM, Finance, HR, Inventory).
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <span className="font-mono text-xs font-bold text-sky-700">Step 02</span>
                      <h3 className="font-bold text-sm text-slate-950">Capture Leads &amp; Invoices</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Track sales pipeline, close deals, and issue professional multi-currency invoices with tax breakdowns.
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <span className="font-mono text-xs font-bold text-sky-700">Step 03</span>
                      <h3 className="font-bold text-sm text-slate-950">Track Stock &amp; Team</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Manage inventory with low-stock alerts, track employee records, and assign project tasks across teams.
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <span className="font-mono text-xs font-bold text-sky-700">Step 04</span>
                      <h3 className="font-bold text-sm text-slate-950">Automated Assistant</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Ask questions in plain English or let your assistant prepare invoices, check inventory, and create records safely.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Built-In External Partner Portals */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="p-6 rounded-2xl bg-white border border-sky-200 shadow-xs space-y-3">
                    <div className="flex items-center gap-2 text-sky-800">
                      <CreditCard className="w-5 h-5 text-sky-600" />
                      <h3 className="font-display text-lg font-bold">Client Portal &amp; Quote Approvals</h3>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Clients can review quotations, sign agreements, download PDF invoices, and check ticket statuses through an external portal.
                    </p>
                  </div>

                  <div className="p-6 rounded-2xl bg-white border border-sky-200 shadow-xs space-y-3">
                    <div className="flex items-center gap-2 text-sky-800">
                      <Database className="w-5 h-5 text-sky-600" />
                      <h3 className="font-display text-lg font-bold">Supplier &amp; Vendor Invoicing</h3>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Suppliers can view purchase orders, submit delivery receipts, and upload vendor tax invoices with automatic parsing.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Interactive Visual Department Explorer (Preserved inside this tab) */}
            <div className="border-t border-slate-300 pt-10 space-y-6">
              <div>
                <span className="font-mono text-xs font-bold text-[#0284C7] uppercase">Interactive Visual Explorer</span>
                <h2 className="font-display text-2xl font-bold text-slate-950 mt-1">
                  Explore Individual Operating Departments
                </h2>
                <p className="text-slate-600 text-xs sm:text-sm">
                  Click any department floor below to view room cutaways and core capabilities.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Left Floor Selector */}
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
                        className={`w-full text-left px-4 py-3 rounded-lg border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                          active
                            ? 'bg-blue-50 border-2 border-blue-600 text-slate-950 font-bold shadow-xs'
                            : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-100 hover:border-slate-300 font-medium'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0 shadow-xs"
                            style={{ backgroundColor: spec.floorColor }}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold truncate">{spec.name}</div>
                            <div className="text-xs text-slate-500 truncate">{spec.tagline}</div>
                          </div>
                        </div>
                        <ArrowRight
                          className={`w-4 h-4 shrink-0 ${active ? 'text-blue-700' : 'text-slate-400'}`}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Right Floor Spotlight Card */}
                <div className="lg:col-span-7 rounded-2xl p-6 sm:p-8 bg-white border border-slate-300 shadow-sm flex flex-col justify-between">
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

                      <ul className="space-y-2 pt-2 border-t border-slate-200">
                        {activeSpec.capabilities.map((cap) => (
                          <li key={cap} className="flex items-start gap-2 text-xs text-slate-900 font-medium">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{cap}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* PAGE 3: AI & DOCUMENT SCANNER (`activePage === 'ai'`)                      */}
        {/* ========================================================================= */}
        {activePage === 'ai' && (
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 space-y-16">
            <div className="text-center max-w-2xl mx-auto space-y-3">
              <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-900 text-xs font-mono font-bold uppercase tracking-wider">
                Flagship Capabilities
              </span>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-950">
                Safe AI Assistant &amp; Smart Document Scanner
              </h1>
              <p className="text-slate-700 text-sm sm:text-base">
                Everything you need to automate tedious business tasks in plain English, with guaranteed human approval checkpoints and zero token charges.
              </p>
            </div>

            {/* Capability 1: Step-by-Step AI Copilot with Human Approval Safety Net */}
            <section className="rounded-3xl border border-slate-300 bg-white p-6 sm:p-10 shadow-sm space-y-8">
              <div className="max-w-2xl">
                <span className="font-mono text-xs font-bold text-[#0284C7] uppercase">Flagship Feature 1</span>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 mt-1">
                  Step-by-Step AI Copilot with Human Approval Safety Net
                </h2>
                <p className="text-slate-700 text-sm mt-2 leading-relaxed">
                  Unlike unpredictable chatbot tools that hallucinate or secretly change records in the background, CipherSuite follows a deterministic 5-stage pipeline where you are always in control.
                </p>
              </div>

              {/* Visual 5-Step Flow */}
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#0284C7]">Stage 01</span>
                    <Bot className="w-4 h-4 text-[#0284C7]" />
                  </div>
                  <h3 className="font-bold text-sm text-slate-950">1. Ask in Plain English</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Type instructions in everyday language like <em>&quot;Create invoice for $4,500 to Acme Corp&quot;</em>.
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#0284C7]">Stage 02</span>
                    <Lock className="w-4 h-4 text-[#0284C7]" />
                  </div>
                  <h3 className="font-bold text-sm text-slate-950">2. Check Team Access</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Verifies role permissions. A sales user cannot modify payroll, and an external broker cannot see other brokers’ leads.
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#0284C7]">Stage 03</span>
                    <Cpu className="w-4 h-4 text-[#0284C7]" />
                  </div>
                  <h3 className="font-bold text-sm text-slate-950">3. Prepare Record Details</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Validates numbers, dates, and item codes to ensure no corrupted data ever touches your database.
                  </p>
                </div>

                <div className="p-4 rounded-xl border-2 border-amber-300 bg-amber-50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-amber-900">Stage 04</span>
                    <ShieldCheck className="w-4 h-4 text-amber-700" />
                  </div>
                  <h3 className="font-bold text-sm text-amber-950">4. Pause for Approval</h3>
                  <p className="text-xs text-amber-900 leading-relaxed font-medium">
                    <strong>Mandatory human checkpoint.</strong> Shows exact proposed fields. Nothing is written until you click Approve!
                  </p>
                </div>

                <div className="p-4 rounded-xl border-2 border-emerald-300 bg-emerald-50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-emerald-900">Stage 05</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  </div>
                  <h3 className="font-bold text-sm text-emerald-950">5. Saved &amp; Verified</h3>
                  <p className="text-xs text-emerald-900 leading-relaxed font-medium">
                    Saves atomically and generates an immutable proof receipt with instant automatic rollback on failure.
                  </p>
                </div>
              </div>

              {/* Zero Cost Guarantee & Developer Freedom */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-200">
                <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-emerald-600" />
                    <h4 className="font-bold text-sm text-slate-950">$0 Guaranteed Running Cost</h4>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    The assistant runs on our built-in instant deterministic engine (&lt;10ms latency). It also supports 100% free local models (Ollama) or Google AI Studio’s free tier (Gemini Flash), so your company never receives surprise AI token bills.
                  </p>
                </div>

                <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center gap-2">
                    <Workflow className="w-4 h-4 text-indigo-600" />
                    <h4 className="font-bold text-sm text-slate-950">1-Click Python LangGraph &amp; n8n Export</h4>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Zero platform lock-in. Export your complete 5-stage workflow state machine as a standalone Python LangGraph script (<code className="font-mono text-[11px] bg-slate-200 px-1 py-0.5 rounded">.py</code>) or ready-to-import n8n visual flow (<code className="font-mono text-[11px] bg-slate-200 px-1 py-0.5 rounded">.json</code>) with one click.
                  </p>
                </div>
              </div>
            </section>

            {/* Capability 2: Smart PDF & Invoice Document Scanner */}
            <section className="rounded-3xl border border-slate-300 bg-white p-6 sm:p-10 shadow-sm space-y-8">
              <div className="max-w-2xl">
                <span className="font-mono text-xs font-bold text-[#0284C7] uppercase">Flagship Feature 2</span>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 mt-1">
                  Smart PDF &amp; Invoice Document Scanner
                </h2>
                <p className="text-slate-700 text-sm mt-2 leading-relaxed">
                  Stop manually typing paper invoices, complex contractor spreadsheets, or multi-page sale agreements. Upload your document and let CipherSuite turn it into clean database tables in seconds.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="p-6 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-base font-bold text-slate-950">
                    Construction BOQ PDF Scanner
                  </h3>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Upload multi-page civil engineering Bill of Quantities PDFs. The engine parses item descriptions, quantities, unit metrics (m³, sq.ft, kg), and rates directly into your BOQ table.
                  </p>
                </div>

                <div className="p-6 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center">
                    <FileText className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-base font-bold text-slate-950">
                    Vendor Tax Invoice Scanner
                  </h3>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Upload supplier receipts and invoices. Automatically extracts vendor name, tax ID (GST/VAT), invoice number, itemized lines, and payment due dates into Finance expenses.
                  </p>
                </div>

                <div className="p-6 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
                    <FileCheck className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-base font-bold text-slate-950">
                    Property Sale Agreement Scanner
                  </h3>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Scans signed buyer booking agreements, automatically extracting unit numbers, allottee details, consideration amounts, and stage-linked payment schedules.
                  </p>
                </div>
              </div>

              {/* Ephemeral Privacy Guarantee */}
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-bold text-xs text-emerald-950">
                    Zero Data Retention Guarantee
                  </h4>
                  <p className="text-xs text-emerald-900 leading-relaxed">
                    Uploaded PDF documents are processed in temporary server memory and immediately purged once table extraction completes. No customer documents are retained on disk or sent to public AI training datasets.
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ========================================================================= */}
        {/* PAGE 4: GLOBAL PRICING (`activePage === 'pricing'`)                         */}
        {/* ========================================================================= */}
        {activePage === 'pricing' && (
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 space-y-16">
            <div className="text-center max-w-2xl mx-auto space-y-3">
              <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 text-xs font-mono font-bold uppercase tracking-wider">
                Transparent Global Pricing
              </span>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-950">
                Replace 7 Software Invoices with One Predictable System
              </h1>
              <p className="text-slate-700 text-sm sm:text-base">
                No per-module surcharges, no API connector fees, and no AI token bills. Displayed in your selected currency: <strong>{currInfo.name} ({selectedCurrency})</strong>.
              </p>
            </div>

            {/* Currency Switcher Bar */}
            <div className="flex flex-wrap items-center justify-center gap-2 p-2 rounded-2xl bg-white border border-slate-200 max-w-2xl mx-auto shadow-2xs">
              <span className="text-xs font-bold text-slate-600 font-mono pl-2">Select Currency:</span>
              {Object.keys(CURRENCY_CONVERSION).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setSelectedCurrency(code)}
                  className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                    selectedCurrency === code
                      ? 'bg-[#0F2A4A] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {CURRENCY_CONVERSION[code].label}
                </button>
              ))}
            </div>

            {/* Stack Comparison Matrix with Dynamic Currency Conversion */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-5 space-y-5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#DCFCE7] border border-[#BBF7D0] text-[11px] font-mono text-[#166534] uppercase font-bold">
                  <TrendingDown className="w-3.5 h-3.5" />
                  Software Cost Reduction
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2A4A] leading-tight">
                  Stop Paying 7 Separate Software Bills
                </h2>
                <p className="text-sm text-slate-700 leading-relaxed font-normal">
                  Companies waste thousands per seat stitching together CRM, accounting, inventory, HR, support desk, and recruiting apps with fragile Zapier connectors.
                </p>

                <div className="p-5 rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-semibold text-[#166534] uppercase tracking-wider font-mono">
                      Average Savings
                    </span>
                    <span className="font-display text-3xl font-extrabold text-[#15803D]">
                      {savingsPct}% / Seat
                    </span>
                  </div>
                  <p className="text-xs text-[#166534] leading-relaxed">
                    Cut software spend from <strong className="line-through">{formatPrice(totalLegacyUSD)}/mo</strong> down to <strong>{formatPrice(cipherSuiteUSD)}/mo</strong> per seat, with zero API connector fees.
                  </p>
                </div>
              </div>

              {/* Table */}
              <div
                role="table"
                aria-label="Cost Comparison Table"
                className="lg:col-span-7 rounded-2xl overflow-hidden bg-white border border-[#CBD5E1] shadow-xs"
              >
                <div role="rowgroup" className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0]">
                  <div role="row" className="flex items-center justify-between">
                    <span role="columnheader" className="font-mono text-xs font-bold text-[#0F2A4A]">
                      Tool Category
                    </span>
                    <div className="flex items-center gap-6 font-mono text-xs font-semibold text-[#64748B]">
                      <span role="columnheader">Disparate Apps</span>
                      <span role="columnheader" className="text-[#0284C7]">CipherSuite</span>
                    </div>
                  </div>
                </div>

                <div role="rowgroup" className="divide-y divide-[#E2E8F0]">
                  {STACK_COMPARISON.map((row) => (
                    <div
                      key={row.category}
                      role="row"
                      className="px-5 py-3 flex items-center justify-between gap-4 text-xs"
                    >
                      <div role="cell">
                        <span className="font-semibold text-slate-900 block">{row.category}</span>
                        <span className="text-[11px] text-slate-500 font-mono">{row.legacyTool}</span>
                      </div>
                      <div role="cell" className="flex items-center gap-8 shrink-0 font-mono">
                        <span className="text-slate-600 tabular-nums">{formatPrice(row.legacyCost)}/mo</span>
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                          <Check className="w-3 h-3 stroke-[3]" />
                          Included
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-4 bg-slate-100 border-t border-slate-300 text-slate-900 flex items-center justify-between">
                  <div>
                    <span className="font-mono text-xs font-bold text-slate-700 block">Total Monthly Cost</span>
                    <span className="font-display text-base font-bold text-slate-950">One Unified System</span>
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-xs text-red-600 line-through mr-3 font-semibold">
                      {formatPrice(totalLegacyUSD)}
                    </span>
                    <span className="font-display text-2xl font-extrabold text-[#0284C7]">
                      {formatPrice(cipherSuiteUSD)}
                    </span>
                    <span className="text-xs font-semibold text-slate-700"> / seat</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Transparent Plan Tiers */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-8 border-t border-slate-200">
              <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-2xs">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-950">Starter Business</h3>
                  <p className="text-xs text-slate-600 mt-1">For single-entity businesses getting started</p>
                </div>
                <div className="py-2">
                  <span className="font-display text-3xl font-extrabold text-[#0F2A4A]">
                    {formatPrice(29)}
                  </span>
                  <span className="text-xs text-slate-600 font-semibold"> / user / mo</span>
                </div>
                <ul className="space-y-2 text-xs text-slate-800">
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>Choose 1 Industry Category</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>CRM, Finance, Invoicing &amp; HR</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>$0 Instant AI Assistant</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>Multi-Currency ({selectedCurrency})</span>
                  </li>
                </ul>
                <button
                  type="button"
                  onClick={() => handleStartWithCategory('general')}
                  className="w-full h-10 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-900 cursor-pointer"
                >
                  Start with Starter
                </button>
              </div>

              <div className="rounded-2xl bg-white border-2 border-[#0284C7] p-6 space-y-4 shadow-sm relative">
                <span className="absolute -top-3 right-6 px-3 py-0.5 rounded-full bg-[#0284C7] text-white font-mono text-[10px] font-bold uppercase tracking-wider">
                  Most Popular
                </span>
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-950">Professional</h3>
                  <p className="text-xs text-slate-600 mt-1">Full suite with all external partner portals</p>
                </div>
                <div className="py-2">
                  <span className="font-display text-3xl font-extrabold text-[#0284C7]">
                    {formatPrice(49)}
                  </span>
                  <span className="text-xs text-slate-600 font-semibold"> / user / mo</span>
                </div>
                <ul className="space-y-2 text-xs text-slate-800">
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-[#0284C7]" />
                    <span><strong>All 3 Categories Included</strong></span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-[#0284C7]" />
                    <span>Broker, Buyer &amp; Subcontractor Portals</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-[#0284C7]" />
                    <span>BOQ &amp; Invoice PDF Scanner</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-[#0284C7]" />
                    <span>LangGraph &amp; n8n Exporters</span>
                  </li>
                </ul>
                <button
                  type="button"
                  onClick={() => handleStartWithCategory('real_estate')}
                  className="w-full h-10 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-xs font-bold text-white shadow-xs cursor-pointer"
                >
                  Start Free 14-Day Trial
                </button>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-2xs">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-950">Enterprise</h3>
                  <p className="text-xs text-slate-600 mt-1">For multi-company groups &amp; large teams</p>
                </div>
                <div className="py-2">
                  <span className="font-display text-3xl font-extrabold text-[#0F2A4A]">
                    {formatPrice(99)}
                  </span>
                  <span className="text-xs text-slate-600 font-semibold"> / user / mo</span>
                </div>
                <ul className="space-y-2 text-xs text-slate-800">
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>Multi-Company Workspace Switching</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>Dedicated Local Ollama / Air-gapped AI</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>SAML / Okta / Azure SSO</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>24/7 Dedicated Architecture SLA</span>
                  </li>
                </ul>
                <button
                  type="button"
                  onClick={onOpenContact}
                  className="w-full h-10 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-900 cursor-pointer"
                >
                  Contact Enterprise Sales
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* PAGE 5: ABOUT OUR IDEA (`activePage === 'about'`)                           */}
        {/* ========================================================================= */}
        {activePage === 'about' && (
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 space-y-16">
            <div className="text-center max-w-2xl mx-auto space-y-3">
              <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-900 text-xs font-mono font-bold uppercase tracking-wider">
                Our Vision &amp; Philosophy
              </span>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-950">
                The Business Operating System for the Modern World
              </h1>
              <p className="text-slate-700 text-sm sm:text-base">
                Why we built CipherSuite and how we’re changing how companies operate across borders, currencies, and industries.
              </p>
            </div>

            {/* The Problem vs Our Solution */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch">
              <div className="p-8 rounded-3xl bg-white border border-rose-200 shadow-2xs space-y-4">
                <span className="font-mono text-xs font-bold text-rose-700 uppercase tracking-wider">
                  The Problem
                </span>
                <h2 className="font-display text-2xl font-bold text-slate-950">
                  Businesses Are Drowning in SaaS Sprawl &amp; Bloated ERPs
                </h2>
                <p className="text-sm text-slate-700 leading-relaxed font-normal">
                  Today, small and mid-sized businesses are forced to choose between two terrible options:
                </p>
                <ul className="space-y-3 text-xs text-slate-800">
                  <li className="flex items-start gap-2.5">
                    <span className="text-rose-600 font-bold">✕</span>
                    <span><strong>Fragmented Tool Chaos:</strong> Stitching together 6 to 8 disconnected software subscriptions that never stay in sync and break with every API update.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="text-rose-600 font-bold">✕</span>
                    <span><strong>Over-engineered Legacy ERPs:</strong> Complex enterprise systems built in the 1990s that take 6 months of consulting to set up and cost tens of thousands per month.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="text-rose-600 font-bold">✕</span>
                    <span><strong>Currency &amp; Region Lock-in:</strong> Software rigid to one country’s tax code or currency that fails when dealing internationally.</span>
                  </li>
                </ul>
              </div>

              <div className="p-8 rounded-3xl bg-white border border-emerald-200 shadow-2xs space-y-4">
                <span className="font-mono text-xs font-bold text-emerald-700 uppercase tracking-wider">
                  Our Solution
                </span>
                <h2 className="font-display text-2xl font-bold text-slate-950">
                  One Clean, Category-Tailored Platform for the World
                </h2>
                <p className="text-sm text-slate-700 leading-relaxed font-normal">
                  CipherSuite replaces disconnected SaaS tools with a clean, single-screen platform:
                </p>
                <ul className="space-y-3 text-xs text-slate-800">
                  <li className="flex items-start gap-2.5">
                    <span className="text-emerald-600 font-bold">✓</span>
                    <span><strong>Tailored to Your Category:</strong> Real Estate, Construction, or General Business. You get only what your team needs on Day 1.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="text-emerald-600 font-bold">✓</span>
                    <span><strong>Speaks Plain English:</strong> Execute complex multi-department actions through a safe AI assistant with guaranteed Human-in-the-Loop approval.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="text-emerald-600 font-bold">✓</span>
                    <span><strong>17+ Global Currencies:</strong> Manage multi-currency invoices, budgets, and ledgers in USD, EUR, GBP, INR, AED, AUD, SGD, CAD and more.</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Our 4 Core Principles */}
            <div className="space-y-6">
              <h2 className="font-display text-2xl font-bold text-slate-950 text-center">
                Our Core Engineering Principles
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
                  <span className="font-mono text-xs font-bold text-[#0284C7]">Principle 01</span>
                  <h3 className="font-bold text-base text-slate-950">Simplicity First</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Zero technical jargon. If a feature can’t be explained in plain English, it doesn’t belong in our user interface.
                  </p>
                </div>

                <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
                  <span className="font-mono text-xs font-bold text-emerald-600">Principle 02</span>
                  <h3 className="font-bold text-base text-slate-950">Always Asks First</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    We never let an AI make unreviewed edits to your financial records or inventory. Human in the loop is mandatory.
                  </p>
                </div>

                <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
                  <span className="font-mono text-xs font-bold text-amber-600">Principle 03</span>
                  <h3 className="font-bold text-base text-slate-950">Universal Currency</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Built from the ground up for international business. Switch currencies or view reports across worldwide exchange rates.
                  </p>
                </div>

                <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
                  <span className="font-mono text-xs font-bold text-indigo-600">Principle 04</span>
                  <h3 className="font-bold text-base text-slate-950">Cryptographic Proof</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Every transactional write yields an immutable verification receipt so your records are auditable and trustworthy.
                  </p>
                </div>
              </div>
            </div>

            {/* Security & Multi-Tenant Architecture Overview */}
            <div className="rounded-3xl border border-slate-300 bg-white p-6 sm:p-10 shadow-sm space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <span className="font-mono text-xs font-bold text-[#0284C7] uppercase">Enterprise Assurance</span>
                  <h2 className="font-display text-2xl font-bold text-slate-950 mt-1">
                    Protected from the Login Page to the Database Row
                  </h2>
                </div>
                <a
                  href="/security"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs font-bold transition-all shadow-xs"
                >
                  <span>View Security Centre (/security)</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {SECURITY_PILLARS.map((pillar) => (
                  <div key={pillar.title} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center gap-2 text-[#0F2A4A]">
                      <Lock className="w-4 h-4 text-[#0284C7] shrink-0" />
                      <h3 className="font-bold text-xs">{pillar.title}</h3>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{pillar.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Universal Bottom Call to Action */}
        <section className="border-t border-slate-300 bg-slate-100 text-slate-900 py-12 lg:py-16">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-blue-100 text-[11px] font-mono text-blue-900 mb-2 font-bold">
                Instant Provisioning
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
                Ready to Experience CipherSuite for Your Business?
              </h2>
              <p className="text-sm text-slate-700 font-medium mt-1 max-w-xl">
                Provision a dedicated workspace with your industry category and currency, or test our live interactive demo in 1 click.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={onOpenWorkspace}
                  className="inline-flex items-center gap-2 h-11 px-6 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-sm font-semibold transition-all shadow-md hover:shadow-lg cursor-pointer"
                >
                  <span>Enterprise Console</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onLaunchDemo}
                    disabled={demoLoading}
                    className="inline-flex items-center gap-2 h-11 px-5 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-sm font-semibold transition-all shadow-md hover:shadow-lg cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-sky-300" />
                    <span>{demoLoading ? 'Starting…' : 'Try Live Demo'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartWithCategory('general')}
                    className="h-11 px-5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-sm font-semibold transition-all shadow-xs hover:shadow-sm cursor-pointer"
                  >
                    Create Free Workspace
                  </button>
                  {onOpenContact && (
                    <button
                      type="button"
                      onClick={onOpenContact}
                      className="inline-flex items-center gap-2 h-11 px-4 rounded-lg border border-slate-300 hover:border-slate-400 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold transition-all cursor-pointer shadow-xs"
                    >
                      <Mail className="w-4 h-4 text-sky-600" />
                      <span>Contact Us</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* 3. Footer with 5-Page Navigation & Compliance Links */}
      <footer className="bg-white border-t border-[#E2E8F0] py-8">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
            <button
              type="button"
              onClick={() => setActivePage('home')}
              className="cursor-pointer"
            >
              <CipherLogo className="w-6 h-6" showText={true} textClassName="text-sm font-bold text-[#0F2A4A]" />
            </button>

            <nav aria-label="Footer Navigation" className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => setActivePage('home')}
                className={`transition-colors cursor-pointer ${activePage === 'home' ? 'text-[#0F2A4A] font-bold' : 'hover:text-[#0F2A4A]'}`}
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => setActivePage('industries')}
                className={`transition-colors cursor-pointer ${activePage === 'industries' ? 'text-[#0F2A4A] font-bold' : 'hover:text-[#0F2A4A]'}`}
              >
                Industries &amp; Portals
              </button>
              <button
                type="button"
                onClick={() => setActivePage('ai')}
                className={`transition-colors cursor-pointer ${activePage === 'ai' ? 'text-[#0F2A4A] font-bold' : 'hover:text-[#0F2A4A]'}`}
              >
                AI &amp; Scanner
              </button>
              <button
                type="button"
                onClick={() => setActivePage('pricing')}
                className={`transition-colors cursor-pointer ${activePage === 'pricing' ? 'text-[#0F2A4A] font-bold' : 'hover:text-[#0F2A4A]'}`}
              >
                Global Pricing
              </button>
              <button
                type="button"
                onClick={() => setActivePage('about')}
                className={`transition-colors cursor-pointer ${activePage === 'about' ? 'text-[#0F2A4A] font-bold' : 'hover:text-[#0F2A4A]'}`}
              >
                About Our Idea
              </button>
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
                Sign In
              </button>
            </nav>
          </div>

          <div className="pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] font-mono text-[#64748B]">
            <span>© {new Date().getFullYear()} CipherSuite. All rights reserved. Tailored for your business category.</span>
            <span>17+ Global Currencies · Documented Controls · Zero-Lockin Architecture</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
