import { ArrowRight, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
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
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 group"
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
                className="h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 shadow-xs"
              >
                Enterprise Console
              </button>
            ) : (
              <button
                type="button"
                onClick={onEnterLogin}
                className="h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 shadow-xs"
              >
                Sign In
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
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#E0F2FE] border border-[#BAE6FD] w-fit mb-3">
                <span className="w-1.5 h-1.5 rounded-full bg-[#0284C7] animate-pulse" />
                <span className="font-mono text-[11px] font-semibold text-[#0369A1] tracking-wider uppercase">
                  Unified Enterprise Operating System
                </span>
              </div>
              <h1
                className="font-display font-bold tracking-[-0.03em] leading-[1.08] text-[#0F2A4A] [text-wrap:balance]"
                style={{ fontSize: 'clamp(2.25rem, 3.8vw, 3.35rem)' }}
              >
                One Unified Architecture. Complete Operational Synergy.
              </h1>
              <p className="text-base sm:text-[17px] text-[#43474E] leading-relaxed mt-5 max-w-xl">
                Harmonize CRM, financial engineering, human capital, procurement logistics, and automated project workflows into a singular high-integrity platform with cryptographically enforced tenant isolation.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                {isAuthenticated ? (
                  <button
                    type="button"
                    onClick={onOpenWorkspace}
                    className="inline-flex items-center gap-2 h-11 px-6 rounded-lg bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-sm font-semibold shadow-xs transition-colors whitespace-nowrap"
                  >
                    <span>Launch {companyName || 'Enterprise Console'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onLaunchDemo}
                    disabled={demoLoading}
                    className="inline-flex items-center gap-2 h-11 px-6 rounded-lg bg-[#0F2A4A] hover:bg-[#1B3E68] disabled:opacity-60 text-white text-sm font-semibold shadow-xs transition-colors whitespace-nowrap"
                  >
                    <span>{demoLoading ? 'Initializing Platform…' : 'Launch Interactive Sandbox'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onEnterSignup}
                  className="h-11 px-5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-sm font-semibold text-[#0F2A4A] transition-colors whitespace-nowrap"
                >
                  Provision Enterprise Instance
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
              <span className="font-mono text-[11px] text-[#5A6578] uppercase tracking-wider font-medium">
                Integrated Systems
              </span>
              <p className="font-display text-2xl sm:text-[28px] font-bold text-[#0F2A4A] tabular-nums mt-1">
                10 Core Modules
              </p>
              <p className="text-xs text-[#5A6578] mt-1">
                Singular data model from pipeline to payroll
              </p>
            </div>
            <div className="ep-card p-4 sm:p-5">
              <span className="font-mono text-[11px] text-[#5A6578] uppercase tracking-wider font-medium">
                Tenant Architecture
              </span>
              <p className="font-display text-2xl sm:text-[28px] font-bold text-[#0F2A4A] tabular-nums mt-1">
                Zero-Trust Isolation
              </p>
              <p className="text-xs text-[#5A6578] mt-1">
                Cryptographic boundaries on every query
              </p>
            </div>
            <div className="ep-card p-4 sm:p-5">
              <span className="font-mono text-[11px] text-[#5A6578] uppercase tracking-wider font-medium">
                Access Governance
              </span>
              <p className="font-display text-2xl sm:text-[28px] font-bold text-[#0F2A4A] tabular-nums mt-1">
                Tiered RBAC
              </p>
              <p className="text-xs text-[#5A6578] mt-1">
                Granular administrative, manager &amp; staff policies
              </p>
            </div>
            <div className="ep-card p-4 sm:p-5">
              <span className="font-mono text-[11px] text-[#5A6578] uppercase tracking-wider font-medium">
                Security &amp; Audit
              </span>
              <p className="font-display text-2xl sm:text-[28px] font-bold text-[#0F2A4A] tabular-nums mt-1">
                SHA-256 + Scrypt
              </p>
              <p className="text-xs text-[#5A6578] mt-1">
                Cryptographic hashing &amp; immutable audit trails
              </p>
            </div>
          </div>
        </section>

        {/* Interactive Operating Floors Directory */}
        <section id="departments" className="border-t border-[#E2E8F0] bg-white py-14 lg:py-18">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#F1F5F9] border border-[#E2E8F0] text-[11px] font-mono text-[#0F2A4A] uppercase font-semibold">
                Operational Modules
              </div>
              <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-[-0.02em] text-[#0F2A4A] mt-2 [text-wrap:balance]">
                Modular Subsystems. Unified Intelligence.
              </h2>
              <p className="text-sm sm:text-base text-[#43474E] mt-2">
                Inspect dedicated operational planes and observe automated cross-functional workflows.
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
        <section className="border-t border-[#E2E8F0] bg-[#0F2A4A] text-white py-14">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-white/10 text-[11px] font-mono text-[#A5EAFD] mb-2 font-medium">
                Enterprise Deployment
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] [text-wrap:balance]">
                Deploy Your Organization Instance
              </h2>
              <p className="text-sm text-[#D4E3FF]/85 mt-2 max-w-2xl">
                Provision a dedicated multi-tenant workspace with instant cryptographic partitioning, or explore pre-configured enterprise roles in our interactive sandbox.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onEnterSignup}
                className="h-11 px-6 rounded-lg bg-white hover:bg-[#F1F5F9] text-[#0F2A4A] text-sm font-semibold transition-colors whitespace-nowrap shadow-xs"
              >
                Provision Instance
              </button>
              <button
                type="button"
                onClick={isAuthenticated ? onOpenWorkspace : onEnterLogin}
                className="h-11 px-6 rounded-lg border border-white/25 hover:bg-white/10 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                {isAuthenticated ? 'Enterprise Console' : 'Sign In'}
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-white border-t border-[#E2E8F0] py-6">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-[#5A6578]">
          <CipherLogo className="w-6 h-6" showText={true} textClassName="text-sm font-bold text-[#0F2A4A]" />
          <div className="flex flex-wrap items-center gap-5">
            <a href="#overview" className="hover:text-[#0F2A4A] transition-colors">
              Overview
            </a>
            <a href="#departments" className="hover:text-[#0F2A4A] transition-colors">
              Modules
            </a>
            <a href="#security" className="hover:text-[#0F2A4A] transition-colors">
              Security
            </a>
            <button type="button" onClick={onEnterLogin} className="hover:text-[#0F2A4A] transition-colors cursor-pointer">
              Enterprise Access
            </button>
          </div>
          <span className="font-mono text-[11px] text-[#64748B]">High-Assurance Architecture · Zero-Trust RBAC · Audit Telemetry</span>
        </div>
      </footer>
    </div>
  );
}
