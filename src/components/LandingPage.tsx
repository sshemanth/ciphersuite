import { ArrowRight, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import {
  DEPARTMENT_VISUALS,
  LANDING_FLOOR_ORDER,
  OVERVIEW_VISUALS,
} from '../config/departmentVisuals';
import { ModuleKey } from '../types/bizsuite';
import { IsometricImage } from './IsometricImage';

interface LandingPageProps {
  isAuthenticated: boolean;
  companyName?: string;
  demoLoading: boolean;
  onEnterLogin: () => void;
  onEnterSignup: () => void;
  onOpenWorkspace: () => void;
  onLaunchDemo: () => void;
}

const SECURITY_PILLARS = [
  {
    title: 'Row-level company isolation',
    detail:
      'Every business table stores a foreign-keyed company_id and every SQL query, search, export, and automation rule filters strictly by the signed-in tenant.',
  },
  {
    title: 'scrypt passwords and hashed sessions',
    detail:
      'User passwords use salted 64-byte scrypt digests with timing-safe comparison. Cookie tokens are stored strictly as SHA-256 hashes with 7-day expiration.',
  },
  {
    title: 'Origin checks, rate limits and roles',
    detail:
      'Mutating API routes verify same-origin headers, enforce sliding-window rate limits on auth and AI endpoints, and block staff accounts from destructive deletes.',
  },
  {
    title: 'Audit log and formula-safe CSV',
    detail:
      'Every sign-in, permission edit, candidate hire, stock movement, and finance change writes to an immutable per-company audit trail with CSV injection escaping.',
  },
];

export function LandingPage({
  isAuthenticated,
  companyName,
  demoLoading,
  onEnterLogin,
  onEnterSignup,
  onOpenWorkspace,
  onLaunchDemo,
}: LandingPageProps) {
  const [selectedFloor, setSelectedFloor] = useState<ModuleKey>('crm');
  const activeSpec = DEPARTMENT_VISUALS[selectedFloor];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#111C2C] flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#E2E8F0]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#overview"
            className="font-display text-xl font-semibold tracking-tight text-[#0F2A4A] whitespace-nowrap shrink-0"
          >
            CipherSuite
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
              Departments
            </a>
            <a
              href="#security"
              className="hover:text-[#0F2A4A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Security
            </a>
            <a
              href="#architecture"
              className="hover:text-[#0F2A4A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Architecture
            </a>
          </nav>

          <div className="shrink-0">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="h-9 px-4 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Open workspace
              </button>
            ) : (
              <button
                type="button"
                onClick={onEnterLogin}
                className="h-9 px-4 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split */}
        <section id="overview" className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="font-mono text-xs text-[#186777] font-medium">
                Business software for growing companies
              </p>
              <h1
                className="font-display font-semibold tracking-[-0.025em] leading-[1.08] text-[#0F2A4A] mt-3 [text-wrap:balance]"
                style={{ fontSize: 'clamp(2.25rem, 3.8vw, 3.35rem)' }}
              >
                One building for your company. A floor for every department.
              </h1>
              <p className="text-base sm:text-[17px] text-[#43474E] leading-relaxed mt-5 max-w-xl">
                CRM, finance, HR, inventory, projects, support and hiring in one workspace. Each
                company&apos;s data stays separate, and each person only sees the floors you give them
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                {isAuthenticated ? (
                  <button
                    type="button"
                    onClick={onOpenWorkspace}
                    className="inline-flex items-center gap-2 h-11 px-6 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    <span>Continue to {companyName || 'Workspace'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onLaunchDemo}
                    disabled={demoLoading}
                    className="inline-flex items-center gap-2 h-11 px-6 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    <span>{demoLoading ? 'Opening demo…' : 'Try the live demo'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onEnterSignup}
                  className="h-11 px-5 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-sm font-semibold text-[#0F2A4A] transition-colors whitespace-nowrap"
                >
                  Create a workspace
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="w-full rounded-lg border border-[#CBD5E1] bg-[#EAEEF4] p-4 sm:p-5 flex flex-col justify-between">
                <IsometricImage
                  src={OVERVIEW_VISUALS.stackedBuilding.imagePath}
                  alt={OVERVIEW_VISUALS.stackedBuilding.imageAlt}
                  className="w-full flex-1 flex items-center justify-center min-h-[300px] max-h-[430px]"
                  imgClassName="w-full h-full max-h-[410px] object-contain"
                  fallbackLabel="Six-Floor Company Architecture"
                />
                <div className="pt-3 border-t border-[#CBD5E1]/80 flex flex-wrap items-center justify-between gap-2 text-xs text-[#43474E]">
                  <span className="font-medium text-[#0F2A4A]">
                    One floor per department
                  </span>
                  <span className="font-mono text-[11px] text-[#5A6578]">
                    HR · CRM · Finance · Inventory · Projects · Support
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Quantified Architecture Strip */}
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="ep-card p-4 sm:p-5">
              <span className="font-mono text-[11px] text-[#5A6578]">
                Departments
              </span>
              <p className="font-display text-2xl sm:text-[28px] font-medium text-[#0F2A4A] tabular-nums mt-1">
                10
              </p>
              <p className="text-xs text-[#5A6578] mt-1">
                One database from CRM to hiring
              </p>
            </div>
            <div className="ep-card p-4 sm:p-5">
              <span className="font-mono text-[11px] text-[#5A6578]">
                Data separation
              </span>
              <p className="font-display text-2xl sm:text-[28px] font-medium text-[#0F2A4A] tabular-nums mt-1">
                Per company
              </p>
              <p className="text-xs text-[#5A6578] mt-1">
                Every query filters by company
              </p>
            </div>
            <div className="ep-card p-4 sm:p-5">
              <span className="font-mono text-[11px] text-[#5A6578]">
                Roles
              </span>
              <p className="font-display text-2xl sm:text-[28px] font-medium text-[#0F2A4A] tabular-nums mt-1">
                3
              </p>
              <p className="text-xs text-[#5A6578] mt-1">
                Admin, manager and staff, set per floor
              </p>
            </div>
            <div className="ep-card p-4 sm:p-5">
              <span className="font-mono text-[11px] text-[#5A6578]">
                Sessions
              </span>
              <p className="font-display text-2xl sm:text-[28px] font-medium text-[#0F2A4A] tabular-nums mt-1">
                SHA-256
              </p>
              <p className="text-xs text-[#5A6578] mt-1">
                Hashed cookies and a full audit log
              </p>
            </div>
          </div>
        </section>

        {/* Interactive Operating Floors Directory */}
        <section id="departments" className="border-t border-[#E2E8F0] bg-white py-14 lg:py-18">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="font-mono text-xs text-[#186777] font-medium">
                Departments
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-semibold tracking-[-0.02em] text-[#0F2A4A] mt-2 [text-wrap:balance]">
                See every floor before you sign in
              </h2>
              <p className="text-sm sm:text-base text-[#43474E] mt-2">
                Pick a floor to see what it holds and how it connects to the others
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left 5-col Floor List */}
              <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                {LANDING_FLOOR_ORDER.map((key) => {
                  const spec = DEPARTMENT_VISUALS[key];
                  const active = key === selectedFloor;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedFloor(key)}
                      aria-pressed={active}
                      className={`w-full text-left px-4 py-3 rounded border transition-colors duration-75 flex items-center justify-between gap-3 ${
                        active
                          ? 'bg-[#0F2A4A] border-[#0F2A4A] text-white'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#111C2C] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: spec.floorColor }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate">
                            {spec.name}
                          </div>
                          <div
                            className={`text-xs truncate ${
                              active ? 'text-[#D4E3FF]' : 'text-[#5A6578]'
                            }`}
                          >
                            {spec.tagline}
                          </div>
                        </div>
                      </div>
                      <ArrowRight
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-[#A5EAFD]' : 'text-[#94A3B8]'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>

              {/* Right 7-col Active Floor Isometric Spotlight */}
              <div className="lg:col-span-7 ep-card p-6 sm:p-8 flex flex-col justify-between bg-[#F8FAFC]">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  <div className="md:col-span-6 rounded-lg border border-[#CBD5E1] bg-[#E8EEF5] p-3">
                    <IsometricImage
                      src={activeSpec.imagePath}
                      alt={activeSpec.imageAlt}
                      className="w-full aspect-square flex items-center justify-center"
                      imgClassName="w-full h-full object-contain"
                      fallbackLabel={activeSpec.name}
                    />
                  </div>

                  <div className="md:col-span-6 space-y-4">
                    <div>
                      <span className="font-mono text-xs font-medium text-[#186777]">
                        Floor {activeSpec.floorNumber} · {activeSpec.shortName}
                      </span>
                      <h3 className="font-display text-2xl font-semibold text-[#0F2A4A] mt-1">
                        {activeSpec.name}
                      </h3>
                      <p className="text-sm text-[#43474E] mt-2 leading-relaxed">
                        {activeSpec.tagline}
                      </p>
                    </div>

                    <ul className="space-y-2.5 pt-2 border-t border-[#E2E8F0]">
                      {activeSpec.capabilities.map((cap) => (
                        <li key={cap} className="flex items-start gap-2 text-xs sm:text-sm text-[#111C2C]">
                          <CheckCircle2
                            className="w-4 h-4 text-[#186777] shrink-0 mt-0.5"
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
                        className="inline-flex items-center gap-1.5 h-9 px-4 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        <span>
                          {isAuthenticated ? 'Open in workspace' : `Try ${activeSpec.shortName} in the demo`}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* All 9 Isometric Rooms Visual Strip */}
                <div className="mt-6 pt-5 border-t border-[#E2E8F0]">
                  <p className="font-mono text-[11px] text-[#5A6578] mb-3">
                    All departments
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-9 gap-2">
                    {LANDING_FLOOR_ORDER.map((key) => {
                      const spec = DEPARTMENT_VISUALS[key];
                      const active = key === selectedFloor;
                      const tileLabel: Record<string, string> = {
                        analytics: 'Analytics',
                        crm: 'CRM',
                        finance: 'Finance',
                        hr: 'HR',
                        inventory: 'Inventory',
                        projects: 'Projects',
                        support: 'Support',
                        recruitment: 'Hiring',
                        automation: 'Rules',
                      };
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setSelectedFloor(key)}
                          title={spec.name}
                          aria-label={`Preview ${spec.name}`}
                          className={`p-1.5 rounded border transition-colors duration-75 text-center ${
                            active
                              ? 'border-[#0F2A4A] bg-white'
                              : 'border-[#E2E8F0] bg-[#EAEEF4] hover:border-[#94A3B8]'
                          }`}
                        >
                          <IsometricImage
                            src={spec.imagePath}
                            alt={spec.shortName}
                            className="w-full aspect-square"
                            imgClassName="w-full h-full object-contain"
                            fallbackLabel={spec.shortName}
                          />
                          <span className="block font-mono text-[11px] text-[#111C2C] whitespace-nowrap mt-1">
                            {tileLabel[key] ?? spec.shortName}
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

        {/* Security & Multi-Tenant Architecture */}
        <section id="security" className="border-t border-[#E2E8F0] bg-[#F8FAFC] py-14 lg:py-18">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-6">
                <div>
                  <p className="font-mono text-xs text-[#186777] font-medium">
                    Security
                  </p>
                  <h2 className="font-display text-2xl sm:text-4xl font-semibold tracking-[-0.02em] text-[#0F2A4A] mt-2 [text-wrap:balance]">
                    Protected from the login page to the database row
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {SECURITY_PILLARS.map((pillar) => (
                    <div key={pillar.title} className="ep-card p-5 space-y-2">
                      <div className="flex items-center gap-2 text-[#0F2A4A]">
                        <Lock className="w-4 h-4 text-[#186777] shrink-0" aria-hidden="true" />
                        <h3 className="font-display text-sm font-semibold">{pillar.title}</h3>
                      </div>
                      <p className="text-xs text-[#43474E] leading-relaxed">{pillar.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div id="architecture" className="lg:col-span-6">
                <div className="ep-card p-5 sm:p-6 bg-white space-y-4">
                  <div className="rounded-lg border border-[#CBD5E1] bg-[#EDF2F7] p-4">
                    <IsometricImage
                      src={OVERVIEW_VISUALS.campusOverview.imagePath}
                      alt={OVERVIEW_VISUALS.campusOverview.imageAlt}
                      className="w-full aspect-[16/10] flex items-center justify-center"
                      imgClassName="w-full h-full object-contain"
                      fallbackLabel="Enterprise Campus Architecture"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div>
                      <h3 className="font-display text-base font-semibold text-[#0F2A4A]">
                        Connected departments, separate companies
                      </h3>
                      <p className="text-xs text-[#5A6578] mt-0.5">
                        Recruitment hires onboard into HR, Won deals spawn Project tasks, and Stock
                        movements alert Procurement automatically inside each company boundary.
                      </p>
                    </div>
                    <ShieldCheck className="w-5 h-5 text-[#186777] shrink-0" aria-hidden="true" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Final Conversion Section */}
        <section className="border-t border-[#E2E8F0] bg-[#0F2A4A] text-white py-12">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] [text-wrap:balance]">
                Set up your company, or try the demo first
              </h2>
              <p className="text-sm text-[#D4E3FF]/85 mt-2 max-w-2xl">
                Create your company in a minute, or explore the demo company as an admin, an
                operations manager or a sales rep who only sees CRM
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onEnterSignup}
                className="h-10 px-5 rounded bg-white hover:bg-[#F1F5F9] text-[#0F2A4A] text-sm font-semibold transition-colors whitespace-nowrap"
              >
                Create an account
              </button>
              <button
                type="button"
                onClick={isAuthenticated ? onOpenWorkspace : onEnterLogin}
                className="h-10 px-5 rounded border border-white/25 hover:bg-white/10 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                {isAuthenticated ? 'Back to workspace' : 'Sign in'}
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-white border-t border-[#E2E8F0] py-6">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-[#5A6578]">
          <span className="font-display font-semibold text-sm text-[#0F2A4A]">CipherSuite</span>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#overview" className="hover:text-[#0F2A4A]">
              Overview
            </a>
            <a href="#departments" className="hover:text-[#0F2A4A]">
              Departments
            </a>
            <a href="#security" className="hover:text-[#0F2A4A]">
              Security
            </a>
            <button type="button" onClick={onEnterLogin} className="hover:text-[#0F2A4A]">
              Sign in
            </button>
          </div>
          <span>SQLite · Role-based access · Audit log</span>
        </div>
      </footer>
    </div>
  );
}
