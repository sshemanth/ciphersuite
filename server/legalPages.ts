/**
 * Draft customer-facing policies. These are templates, not legal advice.
 * Replace the bracketed placeholders and have counsel review before setting
 * LEGAL_DRAFT=0 in production.
 */

const CONTACT = 'contact@ciphersuite.software';
const UPDATED = '18 November 2026';

function shell(title: string, body: string): string {
  const draft = process.env.LEGAL_DRAFT !== '0';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title} · CipherSuite</title>
<link rel="stylesheet" href="/legal.css" />
</head>
<body>
<header class="legal-header">
<a class="legal-brand" href="/"><img src="/favicon.svg" alt="" width="28" height="28" /><span>CipherSuite</span></a>
<nav class="legal-nav" aria-label="Legal">
<a href="/">Platform</a>
<a href="/security">Security</a>
<a href="/terms">Terms</a>
<a href="/privacy">Privacy</a>
<a href="/dpa">DPA</a>
</nav>
</header>
<main class="legal-main">
<article class="legal-card">
${draft ? '<p class="legal-draft">Draft for legal review. Bracketed placeholders must be completed and reviewed by counsel before this document is relied on.</p>' : ''}
<h1>${title}</h1>
<p>Last updated: ${UPDATED}</p>
${body}
</article>
</main>
<footer class="legal-footer">
<span>CipherSuite by Cipher Suite Solutions</span>
<span><a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · <a href="/dpa">DPA</a> · <a href="/subprocessors">Subprocessors</a> · <a href="/data-retention">Retention</a> · <a href="/security">Security</a></span>
</footer>
</body>
</html>`;
}

export function renderTermsPage(): string {
  return shell(
    'Terms of Service',
    `<p>These Terms govern access to CipherSuite, operated by <strong>Cipher Suite Solutions</strong> ("we", "us"). By creating a workspace or using the service you agree to these Terms.</p>
<h2>1. The service</h2><p>CipherSuite provides an enterprise CRM for accounts, pipeline, service, operations, approvals, and optional construction and real-estate packs, including records, documents, invoicing, portals, and optional AI assistance. Features may change; we will give reasonable notice of material removals.</p>
<h2>2. Accounts and authority</h2><p>You must be authorised to bind the company you register. You are responsible for users you invite, for keeping credentials secure, and for activity under your workspace. Notify us promptly of suspected compromise.</p>
<h2>3. Acceptable use</h2><p>Do not use the service to break the law, infringe rights, upload malware, probe other tenants, evade rate limits, send spam, or process data you are not authorised to process. We may suspend access to prevent harm or comply with law.</p>
<h2>4. Customer data</h2><p>You retain ownership of data you submit. You grant us a limited licence to host, process, back up, and display it to provide the service. Our <a href="/dpa">Data Processing Addendum</a> applies where we process personal data on your behalf.</p>
<h2>5. AI features</h2><p>AI output may be inaccurate. Writes require human approval where configured. Do not rely on AI output for legal, tax, engineering, or financial decisions without qualified review.</p>
<h2>6. Fees</h2><p>The service is currently provided to design partners at no charge. We will give at least 30 days’ notice before introducing paid plans, and any fees, taxes, renewal, and refund terms will be published before you are charged. <strong>[FUTURE PRICING AND REFUND TERMS]</strong></p>
<h2>7. Intellectual property</h2><p>We retain rights in the service, documentation, and templates. You retain rights in your data. Feedback may be used to improve the service.</p>
<h2>8. Confidentiality</h2><p>Each party will protect the other's confidential information with reasonable care and use it only to perform under these Terms.</p>
<h2>9. Warranties and disclaimers</h2><p>The service is provided "as is" to the extent permitted by law. We do not warrant uninterrupted or error-free operation, or that AI output is correct. Nothing excludes rights that cannot be excluded by law.</p>
<h2>10. Limitation of liability</h2><p>To the extent permitted by law, neither party is liable for indirect or consequential loss, and our aggregate liability is limited to <strong>[LIABILITY CAP]</strong>. These limits do not apply to fraud, wilful misconduct, or liability that cannot be limited.</p>
<h2>11. Suspension and termination</h2><p>You may stop using the service at any time. We may suspend or terminate for material breach, non-payment, or legal requirement. On termination we will make data available for export for <strong>[EXPORT WINDOW]</strong> and then delete it subject to the <a href="/data-retention">retention policy</a>.</p>
<h2>12. Governing law</h2><p>These Terms are governed by the laws of <strong>[GOVERNING LAW]</strong>, and the courts of <strong>[JURISDICTION]</strong> have exclusive jurisdiction, subject to mandatory consumer protections.</p>
<h2>13. Contact</h2><p><a href="mailto:${CONTACT}">${CONTACT}</a></p>`
  );
}

export function renderPrivacyPage(): string {
  return shell(
    'Privacy Policy',
    `<p><strong>Cipher Suite Solutions</strong> ("we") provides CipherSuite. This policy explains how we handle personal data. For customer workspace data, the customer is normally the controller and we are the processor under the <a href="/dpa">DPA</a>.</p>
<h2>1. Data we collect</h2><ul>
<li>Account and company details: name, work email, role, company, authentication metadata.</li>
<li>Workspace content: records, documents, messages, invoices, approvals, and audit events you submit.</li>
<li>Technical data: IP address, device/browser metadata, request logs, security events.</li>
<li>Billing and integration data where enabled.</li>
<li>AI prompts and outputs where you use AI features, subject to your configuration.</li>
</ul>
<h2>2. Purposes and legal bases</h2><p>We process data to provide and secure the service, authenticate users, prevent abuse, support customers, meet legal obligations, and improve the product. Legal bases may include contract, legitimate interests, consent, and legal obligation under <strong>[GDPR/DPDP/OTHER]</strong>.</p>
<h2>3. Sharing</h2><p>We use the subprocessors listed at <a href="/subprocessors">/subprocessors</a>. We do not sell personal data. We may disclose data if required by law or to protect rights and safety.</p>
<h2>4. International transfers</h2><p>Data is hosted in <strong>[REGION]</strong>. Where data is transferred internationally, we use appropriate safeguards such as standard contractual clauses where required.</p>
<h2>5. Retention</h2><p>See <a href="/data-retention">/data-retention</a>. Retention depends on the data type, contract, and legal requirements.</p>
<h2>6. Your rights</h2><p>Subject to applicable law, you may request access, correction, deletion, portability, restriction, or objection, and withdraw consent. Workspace users should contact their administrator first. Requests: <a href="mailto:${CONTACT}">${CONTACT}</a>.</p>
<h2>7. Security</h2><p>We use tenant isolation, least privilege, encryption in transit, encrypted backups, audit logging, and human approval for AI writes. No system is perfectly secure. See <a href="/security">/security</a>.</p>
<h2>8. Cookies</h2><p>We use strictly necessary cookies for session and security. <strong>[ANALYTICS/MARKETING COOKIES AND CONSENT]</strong></p>
<h2>9. AI processing</h2><p>AI features may send the content you select to a configured model provider. We do not permit customer data to be used to train public models where the provider offers that control; verify the provider's terms for your deployment.</p>
<h2>10. Children</h2><p>The service is for business use and is not directed to children.</p>
<h2>11. Changes and contact</h2><p>We will post updates here. Contact <a href="mailto:${CONTACT}">${CONTACT}</a>.</p>`
  );
}

export function renderDpaPage(): string {
  return shell(
    'Data Processing Addendum',
    `<p>This DPA forms part of the agreement between <strong>Cipher Suite Solutions</strong> ("Processor") and the customer ("Controller") for CipherSuite.</p>
<h2>1. Scope and roles</h2><p>Processor processes personal data only to provide the service, on documented instructions, and as required by law. The customer determines the purposes and means.</p>
<h2>2. Processor obligations</h2><p>Processor will: implement appropriate technical and organisational measures; ensure personnel are bound by confidentiality; assist with data-subject requests and impact assessments where required; notify the customer without undue delay after becoming aware of a personal-data breach; and delete or return data at the end of the agreement subject to law.</p>
<h2>3. Subprocessors</h2><p>The customer authorises the subprocessors at <a href="/subprocessors">/subprocessors</a>. Processor will give notice of changes and impose equivalent obligations.</p>
<h2>4. Security</h2><p>Measures include tenant-scoped access, role-based permissions, hashed sessions, scrypt passwords, passkeys, encryption in transit, encrypted backups, audit trails, and rate limiting. See <a href="/security">/security</a>.</p>
<h2>5. International transfers</h2><p>Where required, the parties rely on <strong>[SCCs/IDTA/OTHER]</strong> and the additional safeguards in <strong>[TRANSFER ANNEX]</strong>.</p>
<h2>6. Audits</h2><p>Processor will make information reasonably necessary to demonstrate compliance available and allow audits on reasonable notice, subject to confidentiality and security.</p>
<h2>7. Breach notification</h2><p>Processor will notify the customer's designated contact with the known facts, likely impact, and remediation steps, and will cooperate on regulatory and individual notifications.</p>
<h2>8. Return and deletion</h2><p>On termination, data is exportable for <strong>[EXPORT WINDOW]</strong> and then deleted in line with <a href="/data-retention">/data-retention</a>, except where law requires retention.</p>
<h2>9. Liability</h2><p>Liability under this DPA is subject to the limitations in the agreement, except where prohibited by law.</p>
<h2>10. Contact</h2><p><a href="mailto:${CONTACT}">${CONTACT}</a></p>`
  );
}

export function renderSubprocessorsPage(): string {
  return shell(
    'Subprocessors',
    `<p>We use the following providers to operate CipherSuite. Confirm which optional integrations are enabled for your workspace.</p>
<table border="1" cellpadding="6" cellspacing="0">
<tr><th>Provider</th><th>Purpose</th><th>Data</th><th>Location</th></tr>
<tr><td>Google Cloud</td><td>Hosting, disk, backups</td><td>All workspace data and backups</td><td>Australia (<strong>[REGION]</strong>)</td></tr>
<tr><td>Cloudflare</td><td>DNS, CDN, WAF, TLS edge</td><td>Request metadata, IP addresses</td><td>Global edge</td></tr>
<tr><td>Brevo</td><td>Transactional email</td><td>Email address, message content</td><td><strong>[BREVO REGION]</strong></td></tr>
<tr><td>Zoho Mail</td><td>Operator mailbox</td><td>Support and security correspondence</td><td><strong>[ZOHO REGION]</strong></td></tr>
<tr><td>Hyperswitch (optional)</td><td>Payment routing</td><td>Payment metadata; no card data in CipherSuite</td><td><strong>[PROVIDER REGION]</strong></td></tr>
<tr><td>Google / Microsoft (optional)</td><td>OAuth sign-in</td><td>Identity claims, email</td><td>Provider infrastructure</td></tr>
<tr><td>AI model provider (optional)</td><td>AI assistance</td><td>Prompts/outputs selected by the customer</td><td><strong>[AI PROVIDER AND REGION]</strong></td></tr>
</table>
<p>We will update this list before adding a new subprocessor that processes customer personal data. Contact <a href="mailto:${CONTACT}">${CONTACT}</a>.</p>`
  );
}

export function renderRetentionPage(): string {
  return shell(
    'Data Retention and Deletion',
    `<p>Retention depends on the data type, the customer's instructions, and legal requirements. The periods below are defaults for the hosted service.</p>
<table border="1" cellpadding="6" cellspacing="0">
<tr><th>Data</th><th>Default retention</th></tr>
<tr><td>Active workspace data</td><td>Until the customer deletes it or the workspace is terminated</td></tr>
<tr><td>Deleted workspace data</td><td>Purged from live systems promptly; remains in backups up to 30 days</td></tr>
<tr><td>Session records</td><td>7 days, or 1 hour when an external identity provider is enforced</td></tr>
<tr><td>Email verification tokens</td><td>24 hours</td></tr>
<tr><td>Password reset tokens</td><td>15 minutes</td></tr>
<tr><td>Application and security logs</td><td>30 days</td></tr>
<tr><td>Audit trail</td><td>24 months <strong>[CONFIRM]</strong></td></tr>
<tr><td>Invoices and tax records</td><td>7 years or the period required by <strong>[JURISDICTION]</strong></td></tr>
<tr><td>Backups</td><td>30 days, encrypted at rest</td></tr>
</table>
<h2>Deletion requests</h2><p>Workspace administrators can delete records in the product. For full erasure, contact <a href="mailto:${CONTACT}">${CONTACT}</a>; we verify authority, export on request, and confirm deletion. Some records may be retained where law requires.</p>`
  );
}
