import { useState } from 'react';
import { ArrowLeft, ArrowUpRight, ShieldCheck } from 'lucide-react';
import { SECURITY_CONTACT, SECURITY_CONTROLS, SECURITY_REVIEW_DATE } from '../config/securityAssurance';
import { CipherLogo } from './CipherLogo';

export function SecurityCentre() {
  const [filter, setFilter] = useState('All');
  const controls = SECURITY_CONTROLS.filter((control) => filter === 'All' || control.status === filter);
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#111C2C]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5">
          <a href="/" aria-label="CipherSuite home"><CipherLogo className="w-8 h-8" showText textClassName="text-lg font-bold text-[#0F2A4A]" /></a>
          <a href="/" className="inline-flex items-center gap-2 text-sm text-slate-600"><ArrowLeft className="h-4 w-4" />Back to CipherSuite</a>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-10 px-5 py-10 sm:py-16">
        <section className="max-w-3xl space-y-5">
          <p className="flex items-center gap-2 text-sm font-semibold text-teal-700"><ShieldCheck className="h-5 w-5" />Security assurance</p>
          <h1 className="text-4xl font-bold tracking-tight text-[#0F2A4A] sm:text-5xl">Evidence before promises.</h1>
          <p className="text-lg leading-relaxed text-slate-600">CipherSuite is building a documented security programme around its multi-company business software. This page distinguishes controls tested internally from work still requiring verification.</p>
          <p className="text-sm text-slate-500">Programme review: {SECURITY_REVIEW_DATE}. These are dated observations, not continuous monitoring.</p>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm leading-relaxed text-amber-950">No ISO 27001 certification, SOC 2 report, independent penetration test or completed ASVS assessment is claimed. Scanner scores and HTTPS certificates do not certify application security.</div>
          <nav aria-label="Security topics" className="flex flex-wrap gap-4 text-sm font-semibold text-teal-800">
            <a href="#controls">Control register</a><a href="#data">Data practices</a><a href="#testing">Testing</a><a href="#disclosure">Report a vulnerability</a>
          </nav>
        </section>
        <section id="controls" className="space-y-5 scroll-mt-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div><h2 className="text-2xl font-bold text-[#0F2A4A]">Control and evidence register</h2><p className="mt-2 text-sm text-slate-600">Partial means some evidence exists; it does not mean the whole control passed. No control is yet marked fully verified end to end.</p></div>
            <label className="text-sm text-slate-600">Show <select className="ml-2 rounded-md border border-slate-300 bg-white p-2" value={filter} onChange={(e) => setFilter(e.target.value)}><option>All</option><option>Partial</option><option>Pending</option></select></label>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {controls.map((control) => <article key={control.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between gap-3"><span className="text-xs font-mono text-slate-500">{control.id}</span><span className={`rounded-full px-3 py-1 text-xs font-semibold ${control.status === 'Pending' ? 'bg-slate-100 text-slate-600' : 'bg-amber-50 text-amber-800'}`}>{control.status}</span></div>
              <h3 className="text-lg font-semibold text-[#0F2A4A]">{control.title}</h3><p className="text-sm leading-relaxed text-slate-600">{control.evidence}</p><p className="border-t border-slate-100 pt-3 text-sm leading-relaxed text-slate-600"><strong className="text-slate-800">Next verification: </strong>{control.next}</p>
            </article>)}
          </div>
        </section>
        <section id="data" className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-5 scroll-mt-6">
          <h2 className="text-2xl font-bold text-[#0F2A4A]">Data and access practices</h2>
          <dl className="grid gap-6 md:grid-cols-2 text-sm leading-relaxed">
            <div><dt className="font-semibold">Transport and storage</dt><dd className="mt-1 text-slate-600">Public HTTPS has been observed. Passwords are salted and hashed; session tokens are stored as hashes. These are not claims of encrypted business records. Storage encryption, key custody and backup recovery require deployment verification.</dd></div>
            <div><dt className="font-semibold">Company access</dt><dd className="mt-1 text-slate-600">The application uses server-side company membership, roles and module permissions. Tests check selected tenant boundaries. Kubernetes, Keycloak and MFA configuration in the repository are not evidence of live deployment.</dd></div>
            <div><dt className="font-semibold">Data use and external services</dt><dd className="mt-1 text-slate-600">The application can hold account, enquiry and business records. If an optional external AI provider is configured, permission-filtered business summaries and questions can be sent to that provider. Confirm enabled providers and processing locations before supplying sensitive information.</dd></div>
            <div><dt className="font-semibold">Retention and privacy</dt><dd className="mt-1 text-slate-600">A verified retention schedule, subprocessor register and final privacy notice are still being established. This summary is not a complete privacy policy. Ask for current data-handling details before onboarding sensitive records.</dd></div>
          </dl>
        </section>
        <section id="testing" className="space-y-4 scroll-mt-6">
          <h2 className="text-2xl font-bold text-[#0F2A4A]">Testing and vulnerability management</h2>
          <p className="max-w-3xl text-slate-600 leading-relaxed">Internal source review and isolated application tests have been performed. CI configuration includes targeted Semgrep checks, Trivy, Checkov and a ZAP baseline. A configured workflow is not a passed scan: results require review, reproducible evidence and retesting. Active and authenticated tests belong in an authorized staging environment with synthetic accounts.</p>
          <p className="max-w-3xl text-slate-600 leading-relaxed">OWASP ASVS 5.0 is the planned verification baseline. Requirement-level mapping and assessment are not complete. Detailed findings, exploit steps, customer data and infrastructure details are kept out of this public summary; redacted evidence may be requested.</p>
          <a className="inline-flex items-center gap-2 text-sm font-semibold text-teal-800" href="https://asvs.owasp.org/">Read the OWASP ASVS standard<ArrowUpRight className="h-4 w-4" /></a>
        </section>
        <section id="disclosure" className="rounded-2xl bg-[#0F2A4A] p-6 text-white sm:p-8 space-y-4 scroll-mt-6">
          <h2 className="text-2xl font-bold">Report a vulnerability</h2>
          <p className="max-w-3xl text-slate-200 leading-relaxed">Email <a className="underline" href={`mailto:${SECURITY_CONTACT}?subject=CipherSuite%20security%20disclosure`}>{SECURITY_CONTACT}</a> with the subject “CipherSuite security disclosure”. Send a minimal description first. Do not send passwords, tokens, customer records or public exploit details. Ask for a protected channel for sensitive evidence.</p>
          <p className="max-w-3xl text-sm leading-relaxed text-slate-200">Use only your own accounts and data. Do not perform denial-of-service, social engineering, destructive tests or cross-customer access. Stop if unexpected personal data is encountered. This page does not authorize testing third-party systems or promise a bounty or legal safe harbour.</p>
          <p className="text-sm text-slate-200">Reports are assessed by severity and exposure. Any response or remediation targets are operating goals, not guaranteed service levels.</p>
        </section>
      </main>
      <footer className="border-t border-slate-200 p-6 text-center text-sm text-slate-500">CipherSuite · Internally assessed · Continuous improvement, without certification claims</footer>
    </div>
  );
}
