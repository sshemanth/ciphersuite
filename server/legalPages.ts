import { escapeHtml } from './emailService';

/**
 * Customer-facing legal, status, security disclosure, and company pages.
 */

const CONTACT = 'contact@ciphersuite.software';
const UPDATED = '18 November 2026';

interface ShellOptions {
  eyebrow?: string;
  lead?: string;
}

function shell(title: string, body: string, options: ShellOptions = {}): string {
  const eyebrow = escapeHtml(options.eyebrow ?? 'Legal');
  const lead = escapeHtml(
    options.lead ?? 'Legal and security documentation for DealX, a Cipher Suite Solutions product.'
  );
  const safeTitle = escapeHtml(title);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${safeTitle} · DealX by Cipher Suite Solutions</title>
<link rel="shortcut icon" href="/favicon.ico?v=3" />
<link rel="icon" type="image/png" sizes="64x64" href="/favicon.png?v=3" />
<link rel="icon" type="image/svg+xml" href="/favicon.svg?v=3" />
<link rel="apple-touch-icon" sizes="192x192" href="/assets/dealx-mark.png?v=3" />
<link rel="stylesheet" href="/legal.css" />
</head>
<body>
<header class="site-header"><div class="site-header-inner">
<a class="site-brand" href="/"><img src="/assets/dealx-logo.png" alt="DealX — A Cipher Suite Solutions Product" height="40" /></a>
<nav class="site-nav" aria-label="Site">
<a href="/">Platform</a>
<a href="/verify">Proof verifier</a>
<a href="/security">Security</a>
<a href="/status">Status</a>
<a href="/company">Company</a>
</nav>
<a class="site-cta" href="/">Open DealX</a>
</div></header>
<section class="page-hero"><div class="page-hero-inner">
<p class="eyebrow">${eyebrow}</p>
<h1>${safeTitle}</h1>
<p class="lead">${lead}</p>
</div></section>
<main class="doc-main">
<aside class="page-nav" aria-label="Documents">
<span>Documents</span>
<a href="/security">Security</a>
<a href="/status">System status</a>
<a href="/security-disclosure">Security disclosure</a>
<a href="/company">Cipher Suite Solutions</a>
<a href="/terms">Terms</a>
<a href="/privacy">Privacy</a>
<a href="/dpa">DPA</a>
<a href="/subprocessors">Subprocessors</a>
<a href="/data-retention">Retention</a>
</aside>
<article class="doc-content">
<p>Last updated: ${UPDATED}</p>
${body}
</article>
</main>
<footer class="site-footer"><div class="site-footer-inner">
<span>DealX — A Cipher Suite Solutions Product</span>
<span><a href="/security">Security</a> · <a href="/status">System status</a> · <a href="/security-disclosure">Security disclosure</a> · <a href="/subprocessors">Subprocessors</a> · <a href="https://tallyx.ciphersuite.software" target="_blank" rel="noopener noreferrer">Tallyx</a></span>
</div></footer>
</body>
</html>`;
}

export function renderStatusPage(status: {
  ok: boolean;
  db: string;
  timestamp: string;
  error?: string;
}): string {
  const badgeClass = status.ok ? 'status-badge' : 'status-badge-warn';
  const badgeLabel = status.ok ? 'Operational' : 'Degraded';
  return shell(
    'System Status',
    `<div class="commitment"><p><strong>Overall status: ${badgeLabel}.</strong> Checked at <code>${escapeHtml(status.timestamp)}</code>. Automated health probes can query <a href="/healthz"><code>/healthz</code></a> directly as JSON.</p></div>
<div class="status-grid">
<div class="status-card"><span class="${badgeClass}">${badgeLabel}</span><strong>Application &amp; API server</strong><p>Express API, authentication gateway, and tenant-scoped CRM routes.</p></div>
<div class="status-card"><span class="${badgeClass}">${escapeHtml(status.db)}</span><strong>Database engine</strong><p>${status.ok ? 'Primary SQLite datastore responded to integrity probe.' : escapeHtml(status.error || 'Database check returned an error.')}</p></div>
<div class="status-card"><span class="status-badge">Available</span><strong>Commitment proof &amp; offline verifier</strong><p>Browser WebCrypto bundle inspection at <a href="/verify">/verify</a> and Ed25519 checkpoint verification.</p></div>
<div class="status-card"><span class="status-badge">Available</span><strong>Client &amp; auditor portal</strong><p>Scoped read-only commitment grants and invoice portals.</p></div>
</div>
<h2>Machine-readable endpoint</h2>
<p>For uptime checks and monitoring agents, the raw JSON probe remains available at <a href="/healthz"><code>GET /healthz</code></a>.</p>`,
    {
      eyebrow: 'Status',
      lead: 'Live operational check for DealX core services, proof verification, and database connectivity.',
    }
  );
}

export function renderSecurityDisclosurePage(): string {
  return shell(
    'Security Disclosure',
    `<div class="commitment"><p><strong>Vulnerability reports:</strong> Email <a href="mailto:${CONTACT}?subject=DealX%20security%20disclosure">${CONTACT}</a> with a subject beginning <strong>DealX security disclosure</strong>.</p></div>
<h2>Coordinated disclosure guidelines</h2>
<ul>
<li>Include clear reproduction steps, affected URLs or routes, and expected vs. observed impact.</li>
<li>Use only your own test accounts and synthetic data; do not read, modify, or delete another customer's records.</li>
<li>Do not run denial-of-service scans, volumetric floods, or automated exploit traffic against production hosts.</li>
<li>Give us reasonable time to investigate and deploy a fix before publishing vulnerability details.</li>
</ul>
<h2>Related documentation</h2>
<div class="status-grid">
<div class="status-card"><span class="status-badge-blue">Architecture</span><strong>Security overview</strong><p>Review tenant isolation, SHA-256 event chains, Ed25519 checkpoints, and optional BYOK boundaries on the <a href="/security">Security page</a>.</p></div>
<div class="status-card"><span class="status-badge-blue">RFC 9116</span><strong>Machine-readable metadata</strong><p>Automated security scanners can read <a href="/.well-known/security.txt"><code>/.well-known/security.txt</code></a> in plain text.</p></div>
</div>`,
    {
      eyebrow: 'Security',
      lead: 'How to report a security issue affecting DealX or Cipher Suite Solutions infrastructure.',
    }
  );
}

export function renderCompanyPage(): string {
  return shell(
    'Cipher Suite Solutions',
    `<p><strong>Cipher Suite Solutions</strong> builds focused B2B business software with clear data boundaries and verifiable workflows.</p>
<h2>Product family</h2>
<div class="product-grid">
<div class="product-card product-card-featured">
<span class="status-badge">Active</span>
<h3>DealX</h3>
<p>Commitment CRM with verifiable promises and an external proof portal for 20–200 person B2B service firms.</p>
<p><code>dealx.ciphersuite.software</code></p>
<a class="product-link" href="/">Explore DealX</a>
</div>
<div class="product-card">
<span class="status-badge-blue">Available</span>
<h3>Tallyx</h3>
<p>Cloud accounting, GST, inventory, payroll, and modular business operations for Indian SMBs and Chartered Accountants.</p>
<p><code>tallyx.ciphersuite.software</code></p>
<a class="product-link" href="https://tallyx.ciphersuite.software" target="_blank" rel="noopener noreferrer">Visit Tallyx</a>
</div>
</div>
<h2>Contact &amp; governance</h2>
<p>For pilot inquiries, legal notices, or security disclosures, contact <a href="mailto:${CONTACT}">${CONTACT}</a> or review our <a href="/security">Security</a>, <a href="/privacy">Privacy</a>, <a href="/terms">Terms</a>, <a href="/dpa">DPA</a>, and <a href="/subprocessors">Subprocessors</a> pages.</p>`,
    {
      eyebrow: 'Product family',
      lead: 'Both DealX and Tallyx are built by Cipher Suite Solutions.',
    }
  );
}

export function renderTermsPage(): string {
  return shell(
    'Terms of Service',
    `<p>These Terms govern access to DealX, operated by <strong>Cipher Suite Solutions</strong> ("we", "us"). By creating a workspace or using the service you agree to these Terms.</p>
<h2>1. The service</h2><p>DealX provides a commitment CRM for accounts, pipeline, service, operations, approvals, and evidence-linked commitments, including records, documents, invoicing, scoped client/auditor portals, and optional AI assistance. Features may change; we will give reasonable notice of material removals.</p>
<h2>2. Accounts and authority</h2><p>You must be authorised to bind the company you register. You are responsible for users you invite, for keeping credentials secure, and for activity under your workspace. Notify us promptly of suspected compromise.</p>
<h2>3. Acceptable use</h2><p>Do not use the service to break the law, infringe rights, upload malware, probe other tenants, evade rate limits, send spam, or process data you are not authorised to process. We may suspend access to prevent harm or comply with law.</p>
<h2>4. Customer data</h2><p>You retain ownership of data you submit. You grant us a limited licence to host, process, back up, and display it to provide the service. Our <a href="/dpa">Data Processing Addendum</a> applies where we process personal data on your behalf.</p>
<h2>5. AI features</h2><p>AI output may be inaccurate. Writes require human approval where configured. Do not rely on AI output for legal, tax, engineering, or financial decisions without qualified review.</p>
<h2>6. Fees</h2><p>The service is currently provided to design partners at no charge. Before introducing paid plans, we will publish pricing, taxes, renewal, and refund terms and give at least 30 days’ notice.</p>
<h2>7. Intellectual property</h2><p>We retain rights in the service, documentation, and templates. You retain rights in your data. Feedback may be used to improve the service.</p>
<h2>8. Confidentiality</h2><p>Each party will protect the other's confidential information with reasonable care and use it only to perform under these Terms.</p>
<h2>9. Warranties and disclaimers</h2><p>The service is provided "as is" to the extent permitted by law. We do not warrant uninterrupted or error-free operation, or that AI output is correct. Nothing excludes rights that cannot be excluded by law.</p>
<h2>10. Limitation of liability</h2><p>To the extent permitted by law, neither party is liable for indirect or consequential loss, and our aggregate liability is limited to the greater of the fees paid in the twelve months before the claim or INR 25,000. These limits do not apply to fraud, wilful misconduct, or liability that cannot be limited.</p>
<h2>11. Suspension and termination</h2><p>You may stop using the service at any time. We may suspend or terminate for material breach, non-payment, or legal requirement. On termination we will make data available for export for 30 days and then delete it subject to the <a href="/data-retention">retention policy</a>.</p>
<h2>12. Governing law</h2><p>These Terms are governed by the laws of India, and the courts of India have exclusive jurisdiction, subject to mandatory consumer protections.</p>
<h2>13. Contact</h2><p><a href="mailto:${CONTACT}">${CONTACT}</a></p>`
  );
}

export function renderPrivacyPage(): string {
  return shell(
    'Privacy Policy',
    `<p><strong>Cipher Suite Solutions</strong> ("we") provides the DealX service. This policy explains how we handle personal data. For customer workspace data, the customer is normally the controller and we are the processor under the <a href="/dpa">DPA</a>.</p>
<h2>1. Data we collect</h2><ul>
<li>Account and company details: name, work email, role, company, authentication metadata.</li>
<li>Workspace content: commitments, evidence records, documents, messages, invoices, approvals, and audit events you submit.</li>
<li>Technical data: IP address, device/browser metadata, request logs, security events.</li>
<li>Billing and integration data where enabled.</li>
<li>AI prompts and outputs where you use AI features, subject to your configuration.</li>
</ul>
<h2>2. Purposes and legal bases</h2><p>We process data to provide and secure the service, authenticate users, prevent abuse, support customers, meet legal obligations, and improve the product. Legal bases may include contract, legitimate interests, consent, and legal obligation under applicable data protection law, including the Digital Personal Data Protection Act, 2023 (India) and the GDPR where applicable.</p>
<h2>3. Sharing</h2><p>We use the subprocessors listed at <a href="/subprocessors">/subprocessors</a>. We do not sell personal data. We may disclose data if required by law or to protect rights and safety.</p>
<h2>4. International transfers</h2><p>Data is hosted in Australia (Google Cloud <code>australia-southeast1</code>). Where data is transferred internationally, we use appropriate safeguards such as standard contractual clauses where required.</p>
<h2>5. Retention</h2><p>See <a href="/data-retention">/data-retention</a>. Retention depends on the data type, contract, and legal requirements.</p>
<h2>6. Your rights</h2><p>Subject to applicable law, you may request access, correction, deletion, portability, restriction, or objection, and withdraw consent. Workspace users should contact their administrator first. Requests: <a href="mailto:${CONTACT}">${CONTACT}</a>.</p>
<h2>7. Security</h2><p>We use tenant isolation, least privilege, encryption in transit, encrypted backups, audit logging, and human approval for AI writes. No system is perfectly secure. See <a href="/security">/security</a>.</p>
<h2>8. Cookies</h2><p>We use strictly necessary cookies for session and security. We do not use analytics or marketing cookies, so no consent banner is required.</p>
<h2>9. AI processing</h2><p>AI features may send the content you select to a configured model provider. We do not permit customer data to be used to train public models where the provider offers that control; verify the provider's terms for your deployment.</p>
<h2>10. Children</h2><p>The service is for business use and is not directed to children.</p>
<h2>11. Changes and contact</h2><p>We will post updates here. Contact <a href="mailto:${CONTACT}">${CONTACT}</a>.</p>`
  );
}

export function renderDpaPage(): string {
  return shell(
    'Data Processing Addendum',
    `<p>This DPA forms part of the agreement between <strong>Cipher Suite Solutions</strong> ("Processor") and the customer ("Controller") for DealX.</p>
<h2>1. Scope and roles</h2><p>Processor processes personal data only to provide the service, on documented instructions, and as required by law. The customer determines the purposes and means.</p>
<h2>2. Processor obligations</h2><p>Processor will: implement appropriate technical and organisational measures; ensure personnel are bound by confidentiality; assist with data-subject requests and impact assessments where required; notify the customer without undue delay after becoming aware of a personal-data breach; and delete or return data at the end of the agreement subject to law.</p>
<h2>3. Subprocessors</h2><p>The customer authorises the subprocessors at <a href="/subprocessors">/subprocessors</a>. Processor will give notice of changes and impose equivalent obligations.</p>
<h2>4. Security</h2><p>Measures include tenant-scoped access, role-based permissions, hashed sessions, scrypt passwords, passkeys, encryption in transit, encrypted backups, audit trails, and rate limiting. See <a href="/security">/security</a>.</p>
<h2>5. International transfers</h2><p>Where required, the parties rely on standard contractual clauses or another lawful transfer mechanism, together with the security measures in this DPA.</p>
<h2>6. Audits</h2><p>Processor will make information reasonably necessary to demonstrate compliance available and allow audits on reasonable notice, subject to confidentiality and security.</p>
<h2>7. Breach notification</h2><p>Processor will notify the customer's designated contact with the known facts, likely impact, and remediation steps, and will cooperate on regulatory and individual notifications.</p>
<h2>8. Return and deletion</h2><p>On termination, data is exportable for 30 days and then deleted in line with <a href="/data-retention">/data-retention</a>, except where law requires retention.</p>
<h2>9. Liability</h2><p>Liability under this DPA is subject to the limitations in the agreement, except where prohibited by law.</p>
<h2>10. Contact</h2><p><a href="mailto:${CONTACT}">${CONTACT}</a></p>`
  );
}

export function renderSubprocessorsPage(): string {
  return shell(
    'Subprocessors',
    `<p>Cipher Suite Solutions uses the following providers to operate DealX. Confirm which optional integrations are enabled for your workspace.</p>
<table border="1" cellpadding="6" cellspacing="0">
<tr><th>Provider</th><th>Purpose</th><th>Data</th><th>Location</th></tr>
<tr><td>Google Cloud</td><td>Hosting, disk, backups</td><td>All workspace data and backups</td><td>Australia (<code>australia-southeast1</code>)</td></tr>
<tr><td>Cloudflare</td><td>DNS, CDN, WAF, TLS edge</td><td>Request metadata, IP addresses</td><td>Global edge</td></tr>
<tr><td>Brevo (France)</td><td>Transactional email</td><td>Email address, message content</td><td>European Union</td></tr>
<tr><td>Hyperswitch (self-hosted)</td><td>Payment routing</td><td>Payment metadata; no card data in DealX</td><td>Australia</td></tr>
<tr><td>Google / Microsoft (optional)</td><td>OAuth sign-in</td><td>Identity claims, email</td><td>Provider infrastructure</td></tr>
</table>
<p>We will update this list before adding a new subprocessor that processes customer personal data. Contact <a href="mailto:${CONTACT}">${CONTACT}</a>.</p>`
  );
}

export function renderRetentionPage(): string {
  return shell(
    'Data Retention and Deletion',
    `<p>Retention depends on the data type, the customer's instructions, and legal requirements. The periods below are defaults for the hosted DealX service.</p>
<table border="1" cellpadding="6" cellspacing="0">
<tr><th>Data</th><th>Default retention</th></tr>
<tr><td>Active workspace data</td><td>Until the customer deletes it or the workspace is terminated</td></tr>
<tr><td>Deleted workspace data</td><td>Purged from live systems promptly; remains in backups up to 30 days</td></tr>
<tr><td>Session records</td><td>7 days, or 1 hour when an external identity provider is enforced</td></tr>
<tr><td>Email verification tokens</td><td>24 hours</td></tr>
<tr><td>Password reset tokens</td><td>15 minutes</td></tr>
<tr><td>Application and security logs</td><td>30 days</td></tr>
<tr><td>Audit trail</td><td>24 months</td></tr>
<tr><td>Invoices and tax records</td><td>7 years or the period required by applicable law</td></tr>
<tr><td>Backups</td><td>30 days, encrypted at rest</td></tr>
</table>
<h2>Deletion requests</h2><p>Workspace administrators can delete records in the product. For full erasure, contact <a href="mailto:${CONTACT}">${CONTACT}</a>; we verify authority, export on request, and confirm deletion. Some records may be retained where law requires.</p>`
  );
}
