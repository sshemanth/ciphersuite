import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  CreditCard,
  Database,
  ExternalLink,
  FileCheck,
  FileText,
  Filter,
  Globe,
  HardHat,
  HelpCircle,
  KeyRound,
  Layers,
  LayoutGrid,
  LifeBuoy,
  Lock,
  Mail,
  Maximize2,
  Menu,
  Minus,
  Package,
  Phone,
  Plus,
  Receipt,
  RotateCcw,
  Scale,
  Search,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingDown,
  TrendingUp,
  User,
  Users,
  Workflow,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { ModuleKey } from '../types/bizsuite';
import { CipherLogo } from './CipherLogo';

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

export const CURRENCIES = [
  { code: 'USD', symbol: '$', rate: 1.0, label: 'USD ($)', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', rate: 0.92, label: 'EUR (€)', name: 'Euro' },
  { code: 'GBP', symbol: '£', rate: 0.79, label: 'GBP (£)', name: 'British Pound' },
  { code: 'AUD', symbol: 'A$', rate: 1.55, label: 'AUD (A$)', name: 'Australian Dollar' },
  { code: 'SGD', symbol: 'S$', rate: 1.35, label: 'SGD (S$)', name: 'Singapore Dollar' },
  { code: 'INR', symbol: '₹', rate: 86.5, label: 'INR (₹)', name: 'Indian Rupee' },
  { code: 'AED', symbol: 'AED ', rate: 3.67, label: 'AED (د.إ)', name: 'UAE Dirham' },
  { code: 'CAD', symbol: 'C$', rate: 1.38, label: 'CAD (C$)', name: 'Canadian Dollar' },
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
  // Navigation State
  const [activeNav, setActiveNav] = useState<'platform' | 'solutions' | 'pricing' | 'security'>('platform');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Currency Selection
  const [selectedCurrency, setSelectedCurrency] = useState('USD');
  const curr = CURRENCIES.find((c) => c.code === selectedCurrency) || CURRENCIES[0];

  // Interactive Real Workspace Demo Tab State
  const [workspaceTab, setWorkspaceTab] = useState<'dashboard' | 'pipeline' | 'invoicing' | 'inventory'>('dashboard');

  // Interactive ROI Calculator State
  const [teamSize, setTeamSize] = useState(25);

  // Industry Solutions Tabs
  const [selectedIndustry, setSelectedIndustry] = useState<'real_estate' | 'construction' | 'general'>('real_estate');

  // Helper price formatter
  const formatMoney = (usd: number) => {
    const val = Math.round(usd * curr.rate);
    return `${curr.symbol}${val.toLocaleString('en-US')}`;
  };

  const startWithCategory = (cat: 'general' | 'real_estate' | 'construction') => {
    if (onEnterSignupWithCategory) {
      onEnterSignupWithCategory(cat, selectedCurrency);
    } else {
      onEnterSignup();
    }
  };

  // Monthly SaaS stack comparison
  const legacyStackCostPerSeat = 45;
  const cipherSuiteCostPerSeat = 9;
  const monthlySavings = (legacyStackCostPerSeat - cipherSuiteCostPerSeat) * teamSize;
  const annualSavings = monthlySavings * 12;

  return (
    <div className="min-h-screen bg-[#FAFAFE] text-slate-900 flex flex-col font-sans antialiased selection:bg-pink-300 selection:text-slate-900 relative overflow-x-hidden">
      {/* Ambient Rainbow Aurora Mesh Background */}
      <div className="fixed inset-0 pointer-events-none rainbow-mesh z-0" />

      {/* ========================================================================= */}
      {/* 1. TOP NAVIGATION BAR (Luminous Frosted White)                             */}
      {/* ========================================================================= */}
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-xl border-b border-white/80 transition-all shadow-xs relative">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          {/* Left: Brand Identity with Iridescent Badge */}
          <div className="flex items-center gap-8">
            <button
              type="button"
              onClick={() => {
                setActiveNav('platform');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex items-center gap-2.5 group cursor-pointer focus:outline-none"
              aria-label="CipherSuite Home"
            >
              <CipherLogo className="w-8 h-8" showText={true} />
            </button>

            {/* Center Navigation Links */}
            <nav className="hidden md:flex items-center gap-1 text-sm font-medium text-slate-600">
              <a
                href="#platform"
                onClick={() => setActiveNav('platform')}
                className={`px-3.5 py-1.5 rounded-xl transition-colors ${
                  activeNav === 'platform' ? 'text-purple-900 font-bold bg-white/90 border border-purple-100 shadow-2xs' : 'hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                Platform
              </a>
              <a
                href="#solutions"
                onClick={() => setActiveNav('solutions')}
                className={`px-3.5 py-1.5 rounded-xl transition-colors ${
                  activeNav === 'solutions' ? 'text-purple-900 font-bold bg-white/90 border border-purple-100 shadow-2xs' : 'hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                Solutions
              </a>
              <a
                href="#pricing"
                onClick={() => setActiveNav('pricing')}
                className={`px-3.5 py-1.5 rounded-xl transition-colors ${
                  activeNav === 'pricing' ? 'text-purple-900 font-bold bg-white/90 border border-purple-100 shadow-2xs' : 'hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                Pricing
              </a>
              <a
                href="#security"
                onClick={() => setActiveNav('security')}
                className={`px-3.5 py-1.5 rounded-xl transition-colors ${
                  activeNav === 'security' ? 'text-purple-900 font-bold bg-white/90 border border-purple-100 shadow-2xs' : 'hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                Security &amp; Trust
              </a>
            </nav>
          </div>

          {/* Right Action Stack: Currency + Sign in + Primary CTA */}
          <div className="flex items-center gap-3">
            {/* Minimal Currency Switcher Pill */}
            <div className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/80 bg-white/80 text-xs font-mono font-bold text-slate-700 shadow-2xs">
              <Globe className="w-3.5 h-3.5 text-purple-500" />
              <select
                aria-label="Currency"
                value={selectedCurrency}
                onChange={(e) => setSelectedCurrency(e.target.value)}
                className="bg-transparent font-bold text-slate-800 text-xs focus:outline-none cursor-pointer"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            {isAuthenticated ? (
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="btn-rainbow h-9 px-4 rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
              >
                <span>{companyName ? `Open ${companyName}` : 'Console'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onEnterLogin}
                  className="h-9 px-3.5 rounded-xl text-xs sm:text-sm font-bold text-slate-700 hover:text-slate-950 hover:bg-white/70 transition-colors cursor-pointer"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={onLaunchDemo}
                  disabled={demoLoading}
                  className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-white/90 bg-white/80 hover:bg-white text-slate-800 text-xs sm:text-sm font-bold shadow-2xs transition-all cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                  <span>{demoLoading ? 'Starting…' : 'Live Console'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => startWithCategory('general')}
                  className="btn-rainbow h-9 px-4 rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-purple-500/20 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <span>Start Free</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Mobile Menu Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 md:hidden"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden px-4 pt-2 pb-4 border-t border-slate-100 bg-white space-y-2">
            <a
              href="#platform"
              onClick={() => setMobileMenuOpen(false)}
              className="block p-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Platform
            </a>
            <a
              href="#solutions"
              onClick={() => setMobileMenuOpen(false)}
              className="block p-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Solutions
            </a>
            <a
              href="#pricing"
              onClick={() => setMobileMenuOpen(false)}
              className="block p-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Pricing
            </a>
            <a
              href="#security"
              onClick={() => setMobileMenuOpen(false)}
              className="block p-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Security
            </a>
          </div>
        )}
      </header>

      {/* ========================================================================= */}
      {/* 2. HERO SECTION (Ramp / Linear Level Grandeur with Real Interactive UI)   */}
      {/* ========================================================================= */}
      <section id="platform" className="relative pt-12 pb-20 lg:pt-16 lg:pb-28 overflow-hidden z-10">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          {/* Hero Typography & Action Stack */}
          <div className="max-w-3xl mx-auto text-center space-y-6">
            {/* Announcement Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-pink-100/90 via-purple-100/90 to-sky-100/90 border border-purple-200/60 text-purple-800 text-xs font-bold shadow-xs">
              <span className="w-2 h-2 rounded-full bg-gradient-to-r from-pink-500 to-purple-600 animate-pulse" />
              <span>CipherSuite 4.0 · The Unified Business Operating Core</span>
              <ChevronRight className="w-3.5 h-3.5 text-purple-500" />
            </div>

            {/* Main Headline with Rainbow Text Accent */}
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold text-slate-950 tracking-tight leading-[1.08]">
              One unified platform to run your <br className="hidden sm:inline" />
              <span className="rainbow-text">entire business.</span>
            </h1>

            {/* Plain-English High-Trust Subtitle */}
            <p className="text-base sm:text-lg text-slate-700 font-normal leading-relaxed max-w-2xl mx-auto">
              Replace 7 disconnected SaaS subscriptions with one secure, high-integrity operating platform. Connect CRM, financial ledgers, automated quote-to-cash, and zero-knowledge client portals on a single verified architecture.
            </p>

            {/* Call to Action Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={() => startWithCategory('general')}
                className="btn-rainbow h-11 px-6 rounded-xl text-sm font-bold shadow-lg shadow-purple-500/25 transition-all flex items-center gap-2 cursor-pointer"
              >
                <span>Start Free Trial</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onLaunchDemo}
                disabled={demoLoading}
                className="h-11 px-5 rounded-xl border border-white/90 bg-white/85 hover:bg-white text-slate-800 text-sm font-bold shadow-md shadow-purple-500/5 transition-all flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-purple-600" />
                <span>{demoLoading ? 'Starting…' : 'Explore Live Workspace'}</span>
              </button>

              <a
                href="/?view=zk-crm"
                className="h-11 px-4 rounded-xl text-slate-600 hover:text-purple-700 text-sm font-semibold transition-colors flex items-center gap-1.5"
              >
                <span>Modular UI Spec</span>
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              </a>
            </div>

            {/* Trust Markers with Soft Glows */}
            <div className="pt-2 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-mono font-medium text-slate-600">
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-emerald-200/50 shadow-2xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>17+ Global Currencies</span>
              </span>
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-purple-200/50 shadow-2xs">
                <ShieldCheck className="w-4 h-4 text-purple-600" />
                <span>Isolated Tenant Vaults</span>
              </span>
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-sky-200/50 shadow-2xs">
                <Lock className="w-4 h-4 text-sky-600" />
                <span>Client-Side E2EE Encryption</span>
              </span>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* REAL, PIXEL-PERFECT SOFTWARE WORKSPACE WINDOW (Iridescent Glow Edition)   */}
          {/* ========================================================================= */}
          <div className="max-w-5xl mx-auto rounded-3xl border border-white/90 glow-card shadow-2xl overflow-hidden transition-all relative group">
            {/* macOS Glowing App Chrome Bar */}
            <div className="px-5 py-3.5 bg-white/70 backdrop-blur-xl border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              {/* Traffic Light Dots + Workspace Title */}
              <div className="flex items-center gap-3">
                <div className="flex gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-gradient-to-tr from-pink-400 to-red-400 inline-block" />
                  <span className="w-3 h-3 rounded-full bg-gradient-to-tr from-amber-300 to-yellow-400 inline-block" />
                  <span className="w-3 h-3 rounded-full bg-gradient-to-tr from-emerald-300 to-teal-400 inline-block" />
                </div>
                <div className="h-4 w-[1px] bg-slate-200 mx-1 hidden sm:block" />
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Building2 className="w-3.5 h-3.5 text-purple-600" />
                  <span>Northwind Logistics Pty Ltd</span>
                  <span className="font-mono text-xs text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200/60 font-bold">
                    SYDNEY HQ
                  </span>
                </div>
              </div>

              {/* Interactive Workspace Navigation Tabs with Rainbow Active Pill */}
              <div className="flex items-center p-1 rounded-xl bg-slate-100/80 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setWorkspaceTab('dashboard')}
                  className={`px-3.5 py-1 rounded-lg transition-all cursor-pointer ${
                    workspaceTab === 'dashboard'
                      ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 text-white font-bold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceTab('pipeline')}
                  className={`px-3.5 py-1 rounded-lg transition-all cursor-pointer ${
                    workspaceTab === 'pipeline'
                      ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 text-white font-bold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sales Pipeline
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceTab('invoicing')}
                  className={`px-3.5 py-1 rounded-lg transition-all cursor-pointer ${
                    workspaceTab === 'invoicing'
                      ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 text-white font-bold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Invoicing
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceTab('inventory')}
                  className={`px-3.5 py-1 rounded-lg transition-all cursor-pointer ${
                    workspaceTab === 'inventory'
                      ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 text-white font-bold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Inventory
                </button>
              </div>

              {/* Search Badge */}
              <div className="hidden lg:flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/80 border border-slate-200/80 text-xs text-slate-500 font-mono shadow-2xs">
                <Search className="w-3.5 h-3.5 text-purple-500" />
                <span>Search records…</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-100 text-xs text-slate-600 font-bold border border-slate-200">
                  ⌘K
                </kbd>
              </div>
            </div>

            {/* REAL APPLICATION BODY CONTENT */}
            <div className="p-5 sm:p-6 bg-white/50 backdrop-blur-md min-h-[440px]">
              {/* TAB 1: EXECUTIVE OPERATIONS DASHBOARD */}
              {workspaceTab === 'dashboard' && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  {/* Top 4 KPI Metrics with Pastel Glow Orbs */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div className="p-4.5 rounded-2xl bg-white/85 border border-white/90 shadow-sm space-y-1 relative overflow-hidden group">
                      <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full bg-pink-200/50 blur-xl pointer-events-none group-hover:scale-125 transition-transform duration-500" />
                      <span className="text-xs font-mono uppercase text-slate-500 font-bold">Total Revenue (YTD)</span>
                      <div className="text-xl sm:text-2xl font-bold font-display text-slate-900">
                        {formatMoney(1842500)}
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
                        <TrendingUp className="w-3.5 h-3.5" />
                        <span>+18.4% vs last year</span>
                      </span>
                    </div>

                    <div className="p-4.5 rounded-2xl bg-white/85 border border-white/90 shadow-sm space-y-1 relative overflow-hidden group">
                      <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full bg-sky-200/50 blur-xl pointer-events-none group-hover:scale-125 transition-transform duration-500" />
                      <span className="text-xs font-mono uppercase text-slate-500 font-bold">Receivables Collected</span>
                      <div className="text-xl sm:text-2xl font-bold font-display text-sky-600">
                        94.2%
                      </div>
                      <span className="text-xs font-mono text-slate-600">
                        DSO: 28.4 days settlement
                      </span>
                    </div>

                    <div className="p-4.5 rounded-2xl bg-white/85 border border-white/90 shadow-sm space-y-1 relative overflow-hidden group">
                      <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full bg-amber-200/50 blur-xl pointer-events-none group-hover:scale-125 transition-transform duration-500" />
                      <span className="text-xs font-mono uppercase text-slate-500 font-bold">Outstanding Invoices</span>
                      <div className="text-xl sm:text-2xl font-bold font-display text-amber-600">
                        {formatMoney(212480)}
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600">
                        <span>9 awaiting payment</span>
                      </span>
                    </div>

                    <div className="p-4.5 rounded-2xl bg-white/85 border border-white/90 shadow-sm space-y-1 relative overflow-hidden group">
                      <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full bg-emerald-200/50 blur-xl pointer-events-none group-hover:scale-125 transition-transform duration-500" />
                      <span className="text-xs font-mono uppercase text-slate-500 font-bold">Audit Status</span>
                      <div className="text-xl sm:text-2xl font-bold font-display rainbow-text">
                        100% Sealed
                      </div>
                      <span className="text-xs font-mono text-emerald-700 font-bold">
                        Zero ledger variance
                      </span>
                    </div>
                  </div>

                  {/* Two Columns: Revenue Chart & Activity */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                    {/* Left 8 Cols: Real Chart Simulation */}
                    <div className="lg:col-span-8 p-5 rounded-2xl bg-white/90 border border-white/90 shadow-sm flex flex-col justify-between">
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                        <div>
                          <h3 className="font-bold text-sm text-slate-900 font-display">Monthly Revenue vs Collections</h3>
                          <p className="text-xs text-slate-500">Rolling operational cash inflows verified by Peppol</p>
                        </div>
                        <div className="flex items-center gap-4 text-xs font-bold">
                          <span className="flex items-center gap-1.5 text-slate-700">
                            <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-pink-500 to-purple-600" />
                            <span>Invoiced</span>
                          </span>
                          <span className="flex items-center gap-1.5 text-slate-700">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
                            <span>Collected</span>
                          </span>
                        </div>
                      </div>

                      {/* Bar Visualization */}
                      <div className="h-44 w-full flex items-end justify-between gap-3 pt-6 pb-2">
                        {[
                          { m: 'Jun', inv: 210, col: 195 },
                          { m: 'Jul', inv: 260, col: 240 },
                          { m: 'Aug', inv: 245, col: 238 },
                          { m: 'Sep', inv: 310, col: 295 },
                          { m: 'Oct', inv: 365, col: 345 },
                          { m: 'Nov', inv: 412, col: 390 },
                        ].map((d) => (
                          <div key={d.m} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                            <div className="w-full flex items-end justify-center gap-1.5 h-32">
                              <div
                                className="w-3.5 sm:w-5 bg-gradient-to-t from-purple-500 to-pink-400 rounded-t-sm shadow-xs"
                                style={{ height: `${(d.inv / 450) * 100}%` }}
                                title={`Invoiced: $${d.inv}k`}
                              />
                              <div
                                className="w-3.5 sm:w-5 bg-gradient-to-t from-teal-500 to-emerald-400 rounded-t-sm shadow-xs"
                                style={{ height: `${(d.col / 450) * 100}%` }}
                                title={`Collected: $${d.col}k`}
                              />
                            </div>
                            <span className="text-xs font-mono text-slate-500 font-bold">{d.m}</span>
                          </div>
                        ))}
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 font-mono">
                        <span>Realized Inflow: <strong className="text-slate-900 font-bold">{formatMoney(1624300)}</strong></span>
                        <span className="text-purple-700 font-bold">Autonomous reconciliation: 0 discrepancies</span>
                      </div>
                    </div>

                    {/* Right 4 Cols: Recent Operational Events with Pastel Glows */}
                    <div className="lg:col-span-4 p-5 rounded-2xl bg-white/90 border border-white/90 shadow-sm space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                        <span className="font-bold text-xs text-slate-900 font-display">Live Operating Feed</span>
                        <span className="text-xs font-mono text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded-full font-bold">ACTIVE</span>
                      </div>

                      <div className="space-y-2.5 text-xs">
                        <div className="p-2.5 rounded-xl bg-purple-50/60 border border-purple-100/70 space-y-0.5">
                          <div className="flex justify-between font-bold text-slate-900">
                            <span>Invoice INV-0418 Settled</span>
                            <span className="text-xs text-slate-600 font-mono font-medium">12m ago</span>
                          </div>
                          <p className="font-mono text-xs text-slate-700">Harbour Freight Co · {formatMoney(18400)}</p>
                        </div>

                        <div className="p-2.5 rounded-xl bg-pink-50/60 border border-pink-100/70 space-y-0.5">
                          <div className="flex justify-between font-bold text-slate-900">
                            <span>Deal Won: Coastal Cold</span>
                            <span className="text-xs text-slate-600 font-mono font-medium">45m ago</span>
                          </div>
                          <p className="font-mono text-xs text-slate-700">Priya Raman · {formatMoney(96000)}</p>
                        </div>

                        <div className="p-2.5 rounded-xl bg-sky-50/60 border border-sky-100/70 space-y-0.5">
                          <div className="flex justify-between font-bold text-slate-900">
                            <span>Peppol UBL Confirmed</span>
                            <span className="text-xs text-slate-600 font-mono font-medium">2h ago</span>
                          </div>
                          <p className="font-mono text-xs text-slate-700">ATO Hub Verified Receipt</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: REAL SALES DEALS PIPELINE KANBAN */}
              {workspaceTab === 'pipeline' && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-100">
                    <span className="font-semibold text-slate-700">Active Deals Pipeline (23 Deals · {formatMoney(1840000)} Value)</span>
                    <span className="font-mono text-slate-600 text-xs font-semibold">Filtered by: All Owners</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {/* Column 1: Qualified */}
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-800 px-1">
                        <span>Qualified (5)</span>
                        <span className="font-mono text-slate-700">{formatMoney(388000)}</span>
                      </div>
                      <div className="p-3 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-1.5">
                        <span className="text-xs font-bold text-slate-900 block">Pacific Bulk Haulage</span>
                        <div className="text-sm font-bold text-[#2563EB] font-display">{formatMoney(125000)}</div>
                        <div className="flex justify-between text-xs font-mono text-slate-600 pt-1 border-t border-slate-100">
                          <span>Close: 18 Jan</span>
                          <span>Owner: PR</span>
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-1.5">
                        <span className="text-xs font-bold text-slate-900 block">Meridian Mining Depot</span>
                        <div className="text-sm font-bold text-[#2563EB] font-display">{formatMoney(72500)}</div>
                        <div className="flex justify-between text-xs font-mono text-slate-600 pt-1 border-t border-slate-100">
                          <span>Close: 15 Dec</span>
                          <span>Owner: AL</span>
                        </div>
                      </div>
                    </div>

                    {/* Column 2: Proposal */}
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-800 px-1">
                        <span>Proposal (5)</span>
                        <span className="font-mono text-slate-700">{formatMoney(441000)}</span>
                      </div>
                      <div className="p-3 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-1.5">
                        <span className="text-xs font-bold text-slate-900 block">Southern Cross Agri</span>
                        <div className="text-sm font-bold text-purple-700 font-display">{formatMoney(54200)}</div>
                        <div className="flex justify-between text-xs font-mono text-slate-600 pt-1 border-t border-slate-100">
                          <span>Close: 20 Dec</span>
                          <span>Owner: JM</span>
                        </div>
                      </div>
                    </div>

                    {/* Column 3: Negotiation (Selected Card) */}
                    <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-blue-900 px-1">
                        <span>Negotiation (4)</span>
                        <span className="font-mono text-blue-800 font-bold">{formatMoney(612000)}</span>
                      </div>
                      <div className="p-3 rounded-lg bg-white border-2 border-[#2563EB] shadow-xs space-y-1.5">
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-bold text-slate-900">Coastal Cold Chain</span>
                          <span className="text-xs font-mono bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded font-bold">E2EE</span>
                        </div>
                        <div className="text-sm font-bold text-[#2563EB] font-display">{formatMoney(96000)}</div>
                        <p className="text-xs text-slate-600">Contract floor: {formatMoney(88000)} · Terms 45d</p>
                        <div className="flex justify-between text-xs font-mono text-slate-600 pt-1 border-t border-slate-100">
                          <span>Close: 12 Dec</span>
                          <span>Owner: Priya Raman</span>
                        </div>
                      </div>
                    </div>

                    {/* Column 4: Won */}
                    <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-emerald-900 px-1">
                        <span>Closed-Won (9)</span>
                        <span className="font-mono text-emerald-700 font-bold">{formatMoney(780000)}</span>
                      </div>
                      <div className="p-3 rounded-lg bg-white border border-emerald-200 shadow-2xs space-y-1.5">
                        <span className="text-xs font-bold text-slate-900 block">Harbour Freight Co</span>
                        <div className="text-sm font-bold text-emerald-700 font-display">{formatMoney(148000)}</div>
                        <div className="flex justify-between text-xs font-mono text-slate-600 pt-1 border-t border-slate-100">
                          <span>Auto Invoiced #0418</span>
                          <span>Owner: JM</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: REAL INVOICING & QUOTE-TO-CASH ENGINE */}
              {workspaceTab === 'invoicing' && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                      <div>
                        <span className="font-mono text-[11px] font-bold text-[#2563EB] uppercase">INVOICE PREVIEW</span>
                        <h4 className="font-bold text-base text-slate-900">INV-2026-0089 · Sovereign Enterprise Ltd</h4>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-mono font-bold">
                        SEALED &amp; VERIFIED
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100 text-xs font-mono">
                      <div className="py-2.5 flex justify-between">
                        <span className="text-slate-600">Enterprise Operating Core License (Annual)</span>
                        <span className="font-bold text-slate-900">{formatMoney(4800)}</span>
                      </div>
                      <div className="py-2.5 flex justify-between">
                        <span className="text-slate-600">Zero-Knowledge Vault Hardware Security SLA</span>
                        <span className="font-bold text-slate-900">{formatMoney(1200)}</span>
                      </div>
                      <div className="py-2.5 flex justify-between text-slate-500">
                        <span>Regional Tax (GST/VAT 10%)</span>
                        <span>{formatMoney(600)}</span>
                      </div>
                      <div className="py-3 flex justify-between text-sm font-bold text-slate-950 border-t-2 border-slate-200">
                        <span>Total Payable ({curr.code})</span>
                        <span className="text-[#2563EB]">{formatMoney(6600)}</span>
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600">
                      <span>Digital Seal: RSA-SHA256 (X.509 Validated)</span>
                      <span>Peppol UBL 2.1 Ready</span>
                      <span className="text-emerald-700 font-bold">MATCHES AUDIT LOG</span>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: REAL INVENTORY & SUPPLY WAREHOUSE */}
              {workspaceTab === 'inventory' && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div className="p-4 rounded-xl bg-white border border-slate-200 overflow-x-auto">
                    <table className="w-full text-left text-xs font-mono">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-700 uppercase text-xs font-bold">
                          <th className="py-2.5 font-bold">SKU / ITEM</th>
                          <th className="py-2.5 font-bold">WAREHOUSE</th>
                          <th className="py-2.5 font-bold">ON HAND</th>
                          <th className="py-2.5 font-bold">REORDER THRESHOLD</th>
                          <th className="py-2.5 font-bold">STATUS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        <tr>
                          <td className="py-2.5 font-bold text-slate-900">Titanium Fasteners (SKU-810)</td>
                          <td className="py-2.5 text-slate-700 font-medium">Silo A-4</td>
                          <td className="py-2.5 font-bold text-slate-900">2,450 Units</td>
                          <td className="py-2.5 text-slate-700 font-medium">500 Units</td>
                          <td className="py-2.5"><span className="px-2.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-xs font-bold">OPTIMAL</span></td>
                        </tr>
                        <tr>
                          <td className="py-2.5 font-bold text-slate-900">Precision Actuators (SKU-104)</td>
                          <td className="py-2.5 text-slate-700 font-medium">Depot B-2</td>
                          <td className="py-2.5 font-bold text-amber-700">14 Units</td>
                          <td className="py-2.5 text-slate-700 font-medium">20 Units</td>
                          <td className="py-2.5"><span className="px-2.5 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-bold">LOW STOCK</span></td>
                        </tr>
                        <tr>
                          <td className="py-2.5 font-bold text-slate-900">Hydraulic Seals (SKU-492)</td>
                          <td className="py-2.5 text-slate-700 font-medium">Main Hub</td>
                          <td className="py-2.5 font-bold text-slate-900">820 Units</td>
                          <td className="py-2.5 text-slate-700 font-medium">200 Units</td>
                          <td className="py-2.5"><span className="px-2.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-xs font-bold">OPTIMAL</span></td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 3. BENTO FEATURE MATRIX (Glowing Pastel Prismatic Architecture)           */}
      {/* ========================================================================= */}
      <section id="solutions" className="py-16 lg:py-24 bg-white/60 backdrop-blur-xl border-t border-b border-white/80 z-10 relative">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <span className="font-mono text-xs font-bold text-purple-600 uppercase tracking-wider">
              Core Architectural Pillars
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight">
              Engineered for operational certainty.
            </h2>
            <p className="text-slate-600 text-sm sm:text-base">
              Every department operates in real-time on one verified relational foundation with zero sync plugins.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Bento Card 1: Pink/Purple Gradient */}
            <div className="glow-card p-7 rounded-3xl border border-white/90 space-y-4 hover:shadow-lg transition-shadow relative overflow-hidden group">
              <div className="absolute -right-10 -bottom-10 w-28 h-28 rounded-full bg-pink-200/50 blur-2xl pointer-events-none group-hover:scale-125 transition-transform duration-500" />
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-pink-400 to-purple-500 text-white flex items-center justify-center font-bold shadow-md shadow-pink-500/20 relative z-10">
                <Receipt className="w-6 h-6" />
              </div>
              <h3 className="font-display text-lg font-bold text-slate-950 relative z-10">
                Automated Quote-to-Cash
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed relative z-10">
                When a CRM Deal reaches Closed-Won, CipherSuite generates a sequential, tax-compliant invoice locked to current regional exchange rates.
              </p>
              <div className="pt-2 text-xs font-mono text-purple-700 flex items-center gap-1 font-bold relative z-10">
                <span>Peppol UBL 2.1 Ready</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Bento Card 2: Emerald/Teal Gradient */}
            <div className="glow-card p-7 rounded-3xl border border-white/90 space-y-4 hover:shadow-lg transition-shadow relative overflow-hidden group">
              <div className="absolute -right-10 -bottom-10 w-28 h-28 rounded-full bg-teal-200/50 blur-2xl pointer-events-none group-hover:scale-125 transition-transform duration-500" />
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-400 to-teal-500 text-white flex items-center justify-center font-bold shadow-md shadow-teal-500/20 relative z-10">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="font-display text-lg font-bold text-slate-950 relative z-10">
                Client-Side Zero-Knowledge
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed relative z-10">
                Sensitive client tax identifiers, bank account numbers, and contract floors are encrypted client-side using AES-256-GCM.
              </p>
              <div className="pt-2 text-xs font-mono text-teal-700 flex items-center gap-1 font-bold relative z-10">
                <span>Zero Plaintext Server Exposure</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Bento Card 3: Indigo/Sky Gradient */}
            <div className="glow-card p-7 rounded-3xl border border-white/90 space-y-4 hover:shadow-lg transition-shadow relative overflow-hidden group">
              <div className="absolute -right-10 -bottom-10 w-28 h-28 rounded-full bg-indigo-200/50 blur-2xl pointer-events-none group-hover:scale-125 transition-transform duration-500" />
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-sky-400 to-indigo-500 text-white flex items-center justify-center font-bold shadow-md shadow-indigo-500/20 relative z-10">
                <SlidersHorizontal className="w-6 h-6" />
              </div>
              <h3 className="font-display text-lg font-bold text-slate-950 relative z-10">
                Modular Department Gating
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed relative z-10">
                Choose any subset of the 7 departments for your workspace. Hide unneeded screens completely, or display locked modules with 1-click admin enablement.
              </p>
              <div className="pt-2 text-xs font-mono text-indigo-700 flex items-center gap-1 font-bold relative z-10">
                <span>Dynamic Sidebar Reflow</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 4. INDUSTRY SOLUTIONS SECTION (Real Estate, Construction, Enterprise)     */}
      {/* ========================================================================= */}
      <section id="solutions" className="py-16 lg:py-24">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <span className="font-mono text-xs font-bold text-emerald-700 uppercase tracking-wider">
              Tailored Workflows
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight">
              Configured for your industry from Day 1.
            </h2>
            <p className="text-slate-600 text-sm sm:text-base">
              No generic software that requires months of consulting. Dedicated partner portals let external brokers, contractors, and buyers work together seamlessly.
            </p>
          </div>

          {/* Industry Tabs */}
          <div className="flex justify-center">
            <div className="inline-flex p-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setSelectedIndustry('real_estate')}
                className={`px-4 py-2 rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
                  selectedIndustry === 'real_estate' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Building2 className="w-4 h-4 text-emerald-600" />
                <span>Real Estate &amp; Property</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedIndustry('construction')}
                className={`px-4 py-2 rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
                  selectedIndustry === 'construction' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <HardHat className="w-4 h-4 text-amber-600" />
                <span>Construction &amp; Civil</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedIndustry('general')}
                className={`px-4 py-2 rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
                  selectedIndustry === 'general' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Briefcase className="w-4 h-4 text-[#2563EB]" />
                <span>Everyday Business &amp; SaaS</span>
              </button>
            </div>
          </div>

          {/* Selected Industry Card */}
          <div className="max-w-4xl mx-auto rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 shadow-sm">
            {selectedIndustry === 'real_estate' && (
              <div className="space-y-6">
                <div>
                  <span className="font-mono text-xs font-bold text-emerald-700 uppercase">Real Estate Flow</span>
                  <h3 className="text-2xl font-bold text-slate-900 mt-1">Tower &amp; Unit Availability, Broker Portals &amp; Buyer Schedules</h3>
                  <p className="text-sm text-slate-600 mt-2">
                    Manage residential towers, floor-by-floor unit inventories, buyer payment milestone demands, and broker commissions with zero duplicate leads.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100 text-xs">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <span className="font-bold text-slate-900 block">Unit Inventory Matrix</span>
                    <p className="text-slate-700 font-medium">Floor plans, carpet areas, view premiums, and dynamic base rates.</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <span className="font-bold text-slate-900 block">Broker Partner Portal</span>
                    <p className="text-slate-700 font-medium">Instant duplicate lead check across contact phone numbers to protect commissions.</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <span className="font-bold text-slate-900 block">Milestone Demand Sheets</span>
                    <p className="text-slate-700 font-medium">Printable payment demands triggered upon completion of structural slabs.</p>
                  </div>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => startWithCategory('real_estate')}
                    className="h-10 px-5 rounded-xl btn-rainbow text-white text-xs font-bold shadow-xs flex items-center gap-2 cursor-pointer"
                  >
                    <span>Deploy Real Estate Workspace</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {selectedIndustry === 'construction' && (
              <div className="space-y-6">
                <div>
                  <span className="font-mono text-xs font-bold text-amber-700 uppercase">Civil Engineering</span>
                  <h3 className="text-2xl font-bold text-slate-900 mt-1">Bill of Quantities (BOQ), Daily Progress &amp; Subcontractor RA Bills</h3>
                  <p className="text-sm text-slate-600 mt-2">
                    Ingest messy contract BOQs, log mobile daily progress reports (DPR) on site, and compute contractor running account bills with automatic retention holdback.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100 text-xs">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <span className="font-bold text-slate-900 block">BOQ Quantity Tracking</span>
                    <p className="text-slate-700 font-medium">Structural line items, rate contracts, and cumulative work done.</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <span className="font-bold text-slate-900 block">Mobile DPR Logging</span>
                    <p className="text-slate-700 font-medium">Site supervisors log concrete pours, machinery hours, and subcontractor shifts.</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <span className="font-bold text-slate-900 block">Subcontractor RA Bills</span>
                    <p className="text-slate-700 font-medium">Auto-deduct 5% retention, advance amortizations, and regional tax withholdings.</p>
                  </div>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => startWithCategory('construction')}
                    className="h-10 px-5 rounded-xl btn-rainbow text-white text-xs font-bold shadow-xs flex items-center gap-2 cursor-pointer"
                  >
                    <span>Deploy Construction Workspace</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {selectedIndustry === 'general' && (
              <div className="space-y-6">
                <div>
                  <span className="font-mono text-xs font-bold text-purple-700 uppercase">Universal Commerce</span>
                  <h3 className="text-2xl font-bold text-slate-900 mt-1">Multi-Currency CRM, Automated Invoicing &amp; Inventory Ledger</h3>
                  <p className="text-sm text-slate-600 mt-2">
                    Manage multi-entity sales pipelines, cross-border invoicing in 17+ currencies, and multi-location warehouse stock from one console.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100 text-xs">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <span className="font-bold text-slate-900 block">Sales CRM &amp; Pipeline</span>
                    <p className="text-slate-700 font-medium">Lead qualification, visual stages, and deal forecasting.</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <span className="font-bold text-slate-900 block">Multi-Currency Invoicing</span>
                    <p className="text-slate-700 font-medium">Fixed exchange rate locks, GST/VAT tax compliance, and Peppol UBL 2.1.</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <span className="font-bold text-slate-900 block">Dual-Entry Inventory</span>
                    <p className="text-slate-700 font-medium">Multi-warehouse stock movements with zero phantom discrepancies.</p>
                  </div>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => startWithCategory('general')}
                    className="h-10 px-5 rounded-xl btn-rainbow text-white text-xs font-bold shadow-xs flex items-center gap-2 cursor-pointer"
                  >
                    <span>Deploy Universal Suite</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 5. PRICING & TCO CALCULATOR                                              */}
      {/* ========================================================================= */}
      <section id="pricing" className="py-16 lg:py-24 bg-slate-50/70 border-t border-b border-slate-200">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <span className="font-mono text-xs font-bold text-blue-700 uppercase tracking-wider">
              Transparent, Accessible Pricing
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight">
              Simple plans for any business size.
            </h2>
            <p className="text-slate-600 text-sm sm:text-base">
              No hidden fees, no per-module addons, and no enterprise lock-in.
            </p>
          </div>

          {/* Transparent 3-Tier Pricing Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {/* Free Starter Plan */}
            <div className="p-7 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-5 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="text-xs font-mono font-bold uppercase tracking-wider text-slate-500">Starter Plan</div>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-extrabold text-slate-900">$0</span>
                  <span className="text-xs text-slate-500 font-medium">/ free forever</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Best for solo operators and small teams getting started.
                </p>
                <div className="pt-2 border-t border-slate-100 space-y-2 text-xs text-slate-700">
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Up to 3 team members</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Sales CRM &amp; Deal Pipeline</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Basic Invoicing &amp; Estimates</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Encrypted Local Storage</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => startWithCategory('general')}
                className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 transition-colors cursor-pointer"
              >
                Get Started Free
              </button>
            </div>

            {/* Professional Standard Plan - Highlighted */}
            <div className="p-7 rounded-2xl bg-white border-2 border-purple-500 shadow-lg shadow-purple-500/10 space-y-5 flex flex-col justify-between relative">
              <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-gradient-to-r from-pink-500 to-purple-600 text-white font-mono text-xs font-bold tracking-wider uppercase shadow-xs">
                Most Popular
              </span>
              <div className="space-y-3">
                <div className="text-xs font-mono font-bold uppercase tracking-wider text-purple-700">Standard Suite</div>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-extrabold text-slate-900">$9</span>
                  <span className="text-xs text-slate-600 font-semibold">/ user / month</span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed font-medium">
                  Full multi-department platform for growing businesses.
                </p>
                <div className="pt-2 border-t border-slate-100 space-y-2 text-xs text-slate-800 font-medium">
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-purple-600 shrink-0" />
                    <span>All 7 Core Departments</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-purple-600 shrink-0" />
                    <span>Multi-Currency &amp; Invoicing</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-purple-600 shrink-0" />
                    <span>Inventory, HR &amp; Projects</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-purple-600 shrink-0" />
                    <span>CSV &amp; PDF Export Tools</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => startWithCategory('general')}
                className="w-full h-10 rounded-xl btn-rainbow text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
              >
                Start 14-Day Trial
              </button>
            </div>

            {/* Enterprise Plan */}
            <div className="p-7 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-5 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700">Enterprise</div>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-extrabold text-slate-900">$19</span>
                  <span className="text-xs text-slate-600 font-semibold">/ user / month</span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed font-medium">
                  For organizations requiring custom roles and dedicated database instances.
                </p>
                <div className="pt-2 border-t border-slate-100 space-y-2 text-xs text-slate-800 font-medium">
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Unlimited team seats &amp; data</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Custom Industry Hubs (Real Estate / Construction)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Dedicated database instance</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Priority technical onboarding</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenContact}
                className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 transition-colors cursor-pointer"
              >
                Contact Consultation
              </button>
            </div>
          </div>

          {/* Interactive Seat Calculator */}
          <div className="max-w-4xl mx-auto rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            {/* Left 6 Cols: Interactive Seat Slider */}
            <div className="md:col-span-6 space-y-6">
              <div>
                <label className="text-xs font-bold uppercase font-mono text-slate-700 block mb-1">
                  Team Seats: {teamSize} Members
                </label>
                <input
                  type="range"
                  min="5"
                  max="150"
                  step="5"
                  value={teamSize}
                  onChange={(e) => setTeamSize(Number(e.target.value))}
                  className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#2563EB]"
                />
                <div className="flex justify-between text-xs font-mono text-slate-600 font-semibold mt-1">
                  <span>5 seats</span>
                  <span>75 seats</span>
                  <span>150+ seats</span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                <div className="flex justify-between font-mono">
                  <span className="text-slate-700 font-medium">Separate Subscriptions (~$45/seat):</span>
                  <span className="text-slate-900 font-bold line-through">{formatMoney(legacyStackCostPerSeat * teamSize)}/mo</span>
                </div>
                <div className="flex justify-between font-mono">
                  <span className="text-slate-700 font-medium">CipherSuite Unified ($9/seat):</span>
                  <span className="text-[#2563EB] font-bold">{formatMoney(cipherSuiteCostPerSeat * teamSize)}/mo</span>
                </div>
              </div>
            </div>

            {/* Right 6 Cols: Annual Savings Callout */}
            <div className="md:col-span-6 p-6 rounded-2xl bg-emerald-50/70 border border-emerald-300 text-center space-y-2">
              <span className="text-xs font-mono font-bold uppercase text-emerald-800">
                Estimated Annual Savings
              </span>
              <div className="text-3xl sm:text-4xl font-extrabold font-display text-emerald-700">
                {formatMoney(annualSavings)}
              </div>
              <p className="text-xs text-emerald-800 font-medium">
                Saves ~$36 per seat monthly compared to separate standalone CRM, invoicing, and task tools.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => startWithCategory('general')}
                  className="h-10 px-5 rounded-xl btn-rainbow text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  Start with Free Tier
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 6. SECURITY & RELATIONAL INTEGRITY SECTION                                */}
      {/* ========================================================================= */}
      <section id="security" className="py-16 lg:py-24">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <span className="font-mono text-xs font-bold text-purple-700 uppercase tracking-wider">
              Security by Design
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight">
              Zero-Trust Architecture.
            </h2>
            <p className="text-slate-700 text-sm sm:text-base font-medium">
              Row-level tenant isolation and local cryptographic safeguards from authentication to storage.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-slate-700">
            <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
              <Server className="w-6 h-6 text-purple-600" />
              <h3 className="font-bold text-slate-900 text-base">Row-Level Company Isolation</h3>
              <p className="leading-relaxed">
                Every query is automatically scoped with <code className="bg-slate-100 px-1 py-0.5 rounded font-mono">WHERE company_id = ?</code>. Multi-tenant records cannot cross organizational boundaries.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
              <KeyRound className="w-6 h-6 text-emerald-600" />
              <h3 className="font-bold text-slate-900 text-base">Client-Side E2EE Encryption</h3>
              <p className="leading-relaxed">
                Sensitive client banking and tax records are encrypted client-side using AES-256-GCM. Zero raw secrets or sensitive credentials are ever accessible in plaintext.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
              <FileCheck className="w-6 h-6 text-purple-700" />
              <h3 className="font-bold text-slate-900 text-base">Cryptographic Audit Ledger</h3>
              <p className="leading-relaxed">
                Every mutating financial transaction generates an immutable BLAKE3 hash receipt logged to your organization ledger with full rollback protection.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 7. BOTTOM CALL TO ACTION (Luminous Frosted Glow Card)                    */}
      {/* ========================================================================= */}
      <section className="py-16 lg:py-20 relative z-10">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="glow-card rounded-3xl border border-white/90 shadow-2xl p-8 sm:p-12 lg:p-14 flex flex-col md:flex-row items-start md:items-center justify-between gap-8 relative overflow-hidden">
            <div className="absolute -right-20 -bottom-20 w-80 h-80 rounded-full bg-gradient-to-tr from-pink-200/40 via-purple-200/40 to-sky-200/40 blur-3xl pointer-events-none" />
            <div className="space-y-3 max-w-2xl relative z-10">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-purple-700 bg-purple-50 px-3 py-1 rounded-full border border-purple-200/60 inline-block">
                Deploy in under 2 minutes
              </span>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-950 font-display tracking-tight">
                Ready to upgrade your business operating system?
              </h2>
              <p className="text-slate-700 text-sm sm:text-base leading-relaxed">
                Choose your industry to create a pre-configured workspace, or explore sample data in our live interactive demo.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0 relative z-10">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={onOpenWorkspace}
                  className="btn-rainbow h-11 px-6 rounded-xl font-bold text-sm transition-all shadow-md cursor-pointer flex items-center gap-2"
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
                    className="h-11 px-5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 font-bold text-sm transition-all shadow-sm cursor-pointer flex items-center gap-2"
                  >
                    <Sparkles className="w-4 h-4 text-purple-600" />
                    <span>Live Demo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startWithCategory('general')}
                    className="btn-rainbow h-11 px-6 rounded-xl font-bold text-sm transition-all shadow-md shadow-purple-500/25 cursor-pointer flex items-center gap-2"
                  >
                    <span>Start Free Trial</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 8. FOOTER (Clean 4-column modern enterprise layout)                       */}
      {/* ========================================================================= */}
      <footer className="bg-white border-t border-slate-200 py-12 text-slate-600 text-xs">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CipherLogo className="w-7 h-7" showText={true} />
              <span className="text-slate-500">·</span>
              <span className="font-mono text-xs text-slate-700 font-semibold">The Connected Enterprise Suite</span>
            </div>

            <nav className="flex flex-wrap items-center gap-6 font-medium">
              <a href="#platform" className="hover:text-slate-950 transition-colors">Platform</a>
              <a href="#solutions" className="hover:text-slate-950 transition-colors">Solutions</a>
              <a href="#pricing" className="hover:text-slate-950 transition-colors">Pricing</a>
              <a href="/security" className="hover:text-slate-950 transition-colors">Security</a>
              {onOpenContact && (
                <button type="button" onClick={onOpenContact} className="hover:text-slate-950 transition-colors cursor-pointer">
                  Contact
                </button>
              )}
              <button type="button" onClick={onEnterLogin} className="hover:text-slate-950 transition-colors cursor-pointer">
                Sign In
              </button>
            </nav>
          </div>

          <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-mono text-slate-700 font-medium">
            <span>© {new Date().getFullYear()} CipherSuite Technologies. All rights reserved.</span>
            <span>Zero-Knowledge Data Security · 17+ Global Currencies</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
