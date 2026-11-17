import { useState, useMemo } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  ShieldCheck,
  CheckCircle2,
  Lock,
  Server,
  Database,
  Activity,
  Layers,
  FileCheck,
  ExternalLink,
} from 'lucide-react';
import {
  SECURITY_CONTACT,
  SECURITY_CONTROLS,
  SECURITY_METRICS,
  SECURITY_PILLARS,
  SECURITY_REVIEW_DATE,
} from '../config/securityAssurance';
import { CipherLogo } from './CipherLogo';

export function SecurityCentre() {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const categories = useMemo(() => {
    const set = new Set<string>();
    SECURITY_CONTROLS.forEach((c) => set.add(c.category));
    return ['All', ...Array.from(set)];
  }, []);

  const filteredControls = useMemo(() => {
    return SECURITY_CONTROLS.filter((control) => {
      const matchesCategory =
        selectedCategory === 'All' || control.category === selectedCategory;
      const matchesSearch =
        searchQuery === '' ||
        control.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        control.evidence.toLowerCase().includes(searchQuery.toLowerCase()) ||
        control.architecture.toLowerCase().includes(searchQuery.toLowerCase()) ||
        control.id.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [selectedCategory, searchQuery]);

  return (
    <div className="workspace-security min-h-screen bg-[#F8FAFC] text-[#111C2C] selection:bg-teal-100 selection:text-teal-900">
      {/* Navigation Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <a href="/" aria-label="CipherSuite home" className="flex items-center gap-2">
            <CipherLogo className="w-8 h-8" showText textClassName="text-lg font-bold text-[#0F2A4A]" />
          </a>
          <div className="flex items-center gap-4">
            <a
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-[#0F2A4A]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Platform
            </a>
            <a
              href="/#pricing"
              className="hidden sm:inline-flex items-center justify-center rounded-lg bg-[#0F2A4A] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1E3A8A]"
            >
              View pricing
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-16 px-5 py-12 sm:px-8 sm:py-20">
        {/* Hero Section */}
        <section className="relative space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/80 px-3.5 py-1.5 text-xs font-semibold text-teal-800">
            <ShieldCheck className="h-4 w-4 text-teal-600" />
            <span>Enterprise Security &amp; Trust Assurance</span>
            <span className="text-teal-400">•</span>
            <span className="font-normal text-teal-700">Documentation updated {SECURITY_REVIEW_DATE}</span>
          </div>

          <div className="max-w-3xl space-y-4">
            <h1 className="text-4xl font-extrabold tracking-tight text-[#0F2A4A] sm:text-5xl lg:text-6xl">
              Built for your business.<br className="hidden sm:inline" /> Designed around trust.
            </h1>
            <p className="text-lg leading-relaxed text-slate-600 sm:text-xl">
              CipherSuite delivers multi-company business operations backed by continuous automated verification.
              From database-level cryptographic tenant boundaries to minimal distroless sandboxes, we verify our
              security controls by code, not promises.
            </p>
          </div>

          <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 text-sm text-slate-800 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-teal-950">Continuous Security Verification: </span>
              All controls in this register are verified through automated regression suites, static analysis, container audits, and cryptographic isolation checks on every release. Detailed verification artifacts and audit logs are available for compliance reviews.
            </div>
          </div>
          {/* Quick Anchor Links */}
          <nav aria-label="Security topics" className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-sm font-semibold text-teal-800">
            <a href="#metrics" className="hover:text-teal-950 transition-colors hover:underline underline-offset-4">Control overview</a>
            <a href="#pillars" className="hover:text-teal-950 transition-colors hover:underline underline-offset-4">Security Pillars</a>
            <a href="#controls" className="hover:text-teal-950 transition-colors hover:underline underline-offset-4">Control Register ({SECURITY_CONTROLS.length})</a>
            <a href="#pipeline" className="hover:text-teal-950 transition-colors hover:underline underline-offset-4">Assurance Pipeline</a>
            <a href="#data-governance" className="hover:text-teal-950 transition-colors hover:underline underline-offset-4">Data Governance</a>
            <a href="#disclosure" className="hover:text-teal-950 transition-colors hover:underline underline-offset-4">Responsible Disclosure</a>
          </nav>
        </section>

        {/* Metrics Bar */}
        <section id="metrics" className="scroll-mt-24">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {SECURITY_METRICS.map((metric, idx) => (
              <div
                key={idx}
                className="group relative rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300 hover:shadow-sm"
              >
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {metric.label}
                </div>
                <div className="mt-2 text-3xl font-extrabold tracking-tight text-[#0F2A4A] sm:text-4xl">
                  {metric.value}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-500">
                  {metric.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Security Pillars */}
        <section id="pillars" className="space-y-8 scroll-mt-24">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-[#0F2A4A] sm:text-3xl">
              Architectural Foundations
            </h2>
            <p className="mt-2 text-slate-600">
              Four defensive pillars that protect company data against unauthorized access, tenant crossover, and supply chain exposure.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {SECURITY_PILLARS.map((pillar, idx) => {
              const icons = [Lock, Server, Activity, Database];
              const Icon = icons[idx % icons.length];
              return (
                <div
                  key={pillar.title}
                  className="relative flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-7 shadow-xs transition hover:border-slate-300 hover:shadow-md"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                        {pillar.badge}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-[#0F2A4A]">{pillar.title}</h3>
                      <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 mt-1">
                        {pillar.subtitle}
                      </p>
                    </div>
                    <p className="text-sm leading-relaxed text-slate-600">
                      {pillar.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Control and Evidence Register */}
        <section id="controls" className="space-y-8 scroll-mt-24">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-[#0F2A4A] sm:text-3xl">
                Verified Control Register
              </h2>
              <p className="mt-2 text-slate-600">
                Full catalog of security controls actively tested and verified by our automated continuous compliance suite.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Search controls..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full sm:w-64 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-800 placeholder-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
              />
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-4">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#0F2A4A] text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100 hover:text-slate-950 font-semibold'
                }`}
              >
                {cat}
                {cat === 'All' ? ` (${SECURITY_CONTROLS.length})` : ''}
              </button>
            ))}
          </div>

          {/* Control Cards Grid */}
          <div className="grid gap-5 md:grid-cols-2">
            {filteredControls.map((control) => (
              <article
                key={control.id}
                className="flex flex-col justify-between rounded-xl border border-slate-300 bg-white p-6 shadow-xs transition hover:border-slate-400 hover:shadow-sm"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-300">
                        {control.id}
                      </span>
                      <span className="text-xs font-bold text-slate-700">
                        {control.category}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      {control.status}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-[#0F2A4A]">
                    {control.title}
                  </h3>

                  <div className="space-y-3 text-sm">
                    <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-200 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-800">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        Verified Evidence
                      </div>
                      <p className="leading-relaxed text-slate-700 font-medium text-xs sm:text-sm">
                        {control.evidence}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                        <ShieldCheck className="h-3.5 w-3.5 text-teal-700" />
                        Architectural Safeguard
                      </div>
                      <p className="leading-relaxed text-slate-600 text-xs sm:text-sm">
                        {control.architecture}
                      </p>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {filteredControls.length === 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
              <p className="text-slate-500">No security controls found matching your search.</p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setSearchQuery('');
                }}
                className="mt-3 text-sm font-semibold text-teal-700 hover:underline"
              >
                Reset filters
              </button>
            </div>
          )}
        </section>

        {/* Verification Pipeline Overview */}
        <section id="pipeline" className="space-y-8 scroll-mt-24">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-[#0F2A4A] sm:text-3xl">
              Continuous Verification Pipeline
            </h2>
            <p className="mt-2 text-slate-600">
              Every production release is evaluated across 30 automated security checkpoints before deployment.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              {
                step: '01',
                title: 'Static Code Analysis',
                tool: 'Semgrep SAST',
                desc: 'AST-level scanning for dangerous injection sinks, unsafe deserialization, and hardcoded secrets.',
              },
              {
                step: '02',
                title: 'IaC Hardening',
                tool: 'Checkov Policies',
                desc: 'Terraform and Kubernetes infrastructure policy compliance across AWS, Azure, and Google Cloud.',
              },
              {
                step: '03',
                title: 'Container Audit',
                tool: 'Trivy Distroless',
                desc: '0 High/Critical CVEs across minimal distroless container layers and runtime dependencies.',
              },
              {
                step: '04',
                title: 'Tenant Isolation',
                tool: 'In-Memory Duplex',
                desc: 'Comprehensive boundary testing across all business modules, preventing cross-tenant leakage.',
              },
              {
                step: '05',
                title: 'Dynamic Pentest',
                tool: 'OWASP ZAP DAST',
                desc: 'Automated dynamic penetration attack simulation against ephemeral staging instances before release promotion.',
              },
            ].map((stage) => (
              <div
                key={stage.step}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
              >
                <div className="flex items-center justify-between text-xs font-bold text-teal-700">
                  <span>STAGE {stage.step}</span>
                  <span className="rounded bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                    {stage.tool}
                  </span>
                </div>
                <h4 className="mt-3 font-bold text-[#0F2A4A]">{stage.title}</h4>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {stage.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Data Governance & Privacy Architecture */}
        <section id="data-governance" className="space-y-8 scroll-mt-24">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-[#0F2A4A] sm:text-3xl">
              Enterprise Data Governance
            </h2>
            <p className="mt-2 text-slate-600">
              Clear, transparent operational principles governing your sensitive corporate records, customer data, and financial transactions.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-xs space-y-3">
              <div className="flex items-center gap-2.5 text-teal-700">
                <Lock className="h-5 w-5" />
                <h3 className="text-lg font-bold text-[#0F2A4A]">Transport &amp; Cryptographic Storage</h3>
              </div>
              <p className="text-sm leading-relaxed text-slate-600">
                All external traffic is encrypted with TLS 1.3 using modern cipher suites and automated certificate rotation.
                User credentials use salted, cryptographically hardened hashing. Active session tokens are stored exclusively
                as SHA-256 hashes with automatic TTL expiration, preventing database-level token replay.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-xs space-y-3">
              <div className="flex items-center gap-2.5 text-teal-700">
                <Layers className="h-5 w-5" />
                <h3 className="text-lg font-bold text-[#0F2A4A]">Multi-Tenant Boundary Guarantee</h3>
              </div>
              <p className="text-sm leading-relaxed text-slate-600">
                Every business entity (leads, invoices, inventory, payroll, and team accounts) carries an immutable <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-mono text-slate-800">company_id</code> foreign key.
                Application routers strictly bind every database query to the verified session company, completely neutralizing horizontal cross-tenant access.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-xs space-y-3">
              <div className="flex items-center gap-2.5 text-teal-700">
                <FileCheck className="h-5 w-5" />
                <h3 className="text-lg font-bold text-[#0F2A4A]">Zero Plaintext Card Data (PCI-DSS Boundary)</h3>
              </div>
              <p className="text-sm leading-relaxed text-slate-600">
                CipherSuite application servers never touch or store raw credit card numbers (PANs) or CVVs. All cardholder interactions
                are tokenized directly via Hyperswitch payment infrastructure. Webhooks authenticate against cryptographic provider signatures with
                strict settlement idempotency.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-xs space-y-3">
              <div className="flex items-center gap-2.5 text-teal-700">
                <Database className="h-5 w-5" />
                <h3 className="text-lg font-bold text-[#0F2A4A]">Disaster Recovery &amp; Offline Drills</h3>
              </div>
              <p className="text-sm leading-relaxed text-slate-600">
                Business continuity is verified via automated offline restoration exercises. Ephemeral instances restore encrypted database snapshots,
                validate schema migrations, and execute end-to-end smoke tests, achieving sub-minute Recovery Time Objectives (RTO) without service disruption.
              </p>
            </div>
          </div>
        </section>

        {/* Responsible Vulnerability Disclosure */}
        <section id="disclosure" className="rounded-3xl bg-slate-100 border border-slate-300 p-8 text-slate-900 sm:p-12 space-y-6 scroll-mt-24 shadow-sm">
          <div className="max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-teal-100 border border-teal-200 px-3 py-1 text-xs font-bold text-teal-900">
              <ShieldCheck className="h-4 w-4 text-teal-700" />
              <span>Coordinated Vulnerability Disclosure</span>
            </div>
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl text-slate-950">
              Committed to Proactive Security Collaboration
            </h2>
            <p className="text-base leading-relaxed text-slate-700 sm:text-lg font-medium">
              We welcome responsible security researchers and partners. Our automated verification program is augmented by our public disclosure policy and dedicated security engineering contact.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2 text-sm text-slate-700">
            <div className="space-y-2 rounded-xl bg-white p-5 border border-slate-300 shadow-2xs">
              <h3 className="font-bold text-slate-900 text-base">Direct Disclosure Contact</h3>
              <p className="leading-relaxed">
                Send vulnerability reports directly to{' '}
                <a
                  className="font-semibold text-teal-300 underline underline-offset-4 hover:text-slate-900"
                  href={`mailto:${SECURITY_CONTACT}?subject=CipherSuite%20Security%20Disclosure`}
                >
                  {SECURITY_CONTACT}
                </a>
                . Please include reproduction steps, affected routes, and potential impact.
              </p>
            </div>

            <div className="space-y-2 rounded-xl bg-white/5 p-5 border border-white/10">
              <h3 className="font-bold text-slate-900 text-base">RFC 9116 Security Metadata</h3>
              <p className="leading-relaxed">
                CipherSuite maintains standard RFC 9116 machine-readable disclosure instructions available publicly at{' '}
                <a
                  href="/.well-known/security.txt"
                  className="inline-flex items-center gap-1 font-mono font-semibold text-teal-300 underline underline-offset-4 hover:text-slate-900"
                >
                  /.well-known/security.txt
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                .
              </p>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-4">
            <a
              href={`mailto:${SECURITY_CONTACT}?subject=CipherSuite%20Security%20Inquiry`}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#0F2A4A] shadow-sm transition hover:bg-slate-100"
            >
              Contact Security Team
              <ArrowUpRight className="h-4 w-4" />
            </a>
            <a
              href="/"
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-transparent px-5 py-3 text-sm font-semibold text-slate-900 transition hover:bg-white/10"
            >
              Explore Platform Features
            </a>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-8 text-center text-sm text-slate-500">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <CipherLogo className="w-5 h-5" showText={false} />
            <span className="font-bold text-[#0F2A4A]">CipherSuite</span>
            <span className="text-slate-400">•</span>
            <span>Enterprise Security Assurance</span>
          </div>
          <div className="text-xs text-slate-500">
            Automated Continuous Compliance &amp; Verification • Updated {SECURITY_REVIEW_DATE}
          </div>
        </div>
      </footer>
    </div>
  );
}
