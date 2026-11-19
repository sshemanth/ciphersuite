import { escapeHtml } from './emailService';

function shell(
  title: string,
  body: string,
  options: {kind?: 'doc' | 'form'; eyebrow?: string; lead?: string} = {}
): string {
  const kind = options.kind ?? 'form';
  const eyebrow = options.eyebrow ?? 'DealX';
  const lead = options.lead ? `<p class="lead">${options.lead}</p>` : '';
  const hero =
    kind === 'doc'
      ? `<section class="page-hero"><div class="page-hero-inner"><p class="eyebrow">${eyebrow}</p><h1>${escapeHtml(title)}</h1>${lead}</div></section>`
      : `<section class="form-hero"><p class="eyebrow">${eyebrow}</p><h1>${escapeHtml(title)}</h1>${lead}</section>`;
  const main =
    kind === 'doc'
      ? `<main class="doc-main">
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
<article class="doc-content">${body}</article>
</main>`
      : `<main class="form-main"><article class="form-card">${body}</article></main>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex,nofollow" />
<title>${escapeHtml(title)} · DealX by Cipher Suite Solutions</title>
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
${hero}
${main}
<footer class="site-footer"><div class="site-footer-inner">
<span>DealX — A Cipher Suite Solutions Product</span>
<span><a href="/security">Security</a> · <a href="/status">System status</a> · <a href="/security-disclosure">Security disclosure</a> · <a href="/subprocessors">Subprocessors</a></span>
</div></footer>
</body>
</html>`;
}

export function renderVerifyEmailPage(token: string): string {
  return shell(
    'Verify your email',
    `<p>Confirm this address to activate your DealX workspace.</p>
<form method="POST" action="/api/auth/verify-email">
<input type="hidden" name="token" value="${escapeHtml(token)}" />
<button type="submit">Verify email address</button>
</form>
<p>This link expires in 24 hours. If you did not create this account, close this page.</p>`,
    {kind: 'form', eyebrow: 'Account'}
  );
}

export function renderResetPasswordPage(token: string): string {
  return shell(
    'Choose a new password',
    `<p>Use at least 8 characters. This link works once and expires in 15 minutes.</p>
<form method="POST" action="/api/auth/reset-password">
<input type="hidden" name="token" value="${escapeHtml(token)}" />
<label>New password <input type="password" name="newPassword" minlength="8" required autocomplete="new-password" /></label>
<button type="submit">Set new password</button>
</form>
<p>If you did not request this, close this page; your password is unchanged.</p>`,
    {kind: 'form', eyebrow: 'Account'}
  );
}

export function renderMessagePage(title: string, message: string): string {
  return shell(title, `<p>${escapeHtml(message)}</p><p><a href="/">Return to sign in</a></p>`);
}

export function renderSecurityPage(): string {
  return shell(
    'Security',
    `<div class="status-grid">
<div class="status-card"><span class="status-badge">Verified</span><strong>Internal assessment</strong><p>Source and configuration review, 18 November 2026.</p></div>
<div class="status-card"><span class="status-badge">Verified</span><strong>Automated tests</strong><p>Regression coverage across tenant isolation, authentication, proof chains, auditor scoping, AI gates, and BYOK encryption.</p></div>
<div class="status-card"><span class="status-badge">Verified</span><strong>OWASP ZAP</strong><p>0 failures; informational notices reviewed.</p></div>
<div class="status-card"><span class="status-badge">Verified</span><strong>TLS</strong><p>A+ grade; TLS 1.2 minimum; HSTS enabled.</p></div>
<div class="status-card"><span class="status-badge">Verified</span><strong>Backups &amp; ledger</strong><p>Encrypted GCS backups; restore drill and proof-chain integrity checks verified.</p></div>
</div>
<h2>Controls in place</h2>
<div class="control-grid">
<div><strong>Tenant isolation</strong><p>Every business record is scoped to the signed-in company.</p></div>
<div><strong>Evidence-native proof ledger</strong><p>Commitments, evidence, auditor grants, and AI actions append canonical SHA-256 hash chains signed under daily Ed25519 Merkle checkpoints; verifiable offline at <a href="/verify">/verify</a>.</p></div>
<div><strong>Scoped auditor links</strong><p>Read-only tokens are stored as SHA-256 hashes, restricted to company/account/commitment/date range, revocable immediately, and logged on every access.</p></div>
<div><strong>AI accountability</strong><p>AI plans carry signed Ed25519 policy snapshots, require human approval for writes, and fail closed when agents are paused or revoked.</p></div>
<div><strong>Optional BYOK field encryption</strong><p>Tenants may register browser-generated RSA-OAEP-256/AES-256-GCM keys so selected promise statements and evidence summaries are encrypted client-side before upload (metadata remains readable).</p></div>
<div><strong>Authentication &amp; sessions</strong><p>Passwords use scrypt; sessions are opaque, hashed, and revocable; WebAuthn passkeys and RFC 6238 admin TOTP are supported.</p></div>
</div>
<h2>Report a vulnerability</h2>
<p>Email <a href="mailto:contact@ciphersuite.software">contact@ciphersuite.software</a> with a subject beginning <strong>DealX security disclosure</strong>. Use your own test accounts and synthetic data. Do not access other customers' records, run denial-of-service tests, or publish exploit details before a fix is available. See our <a href="/security-disclosure">Security disclosure policy</a>.</p>
<h2>Our commitment</h2>
<p>Security decisions are documented, tested, and reviewed with every release. DealX does not claim ISO 27001, SOC 2, or full zero-knowledge encryption today; independent penetration testing is planned as the next assurance milestone.</p>
<p>See <a href="/terms">Terms</a>, <a href="/privacy">Privacy</a>, <a href="/dpa">DPA</a>, <a href="/subprocessors">Subprocessors</a>, and <a href="/data-retention">Retention</a>.</p>`,
    {kind: 'doc', eyebrow: 'Trust & security', lead: 'DealX is a commitment CRM by Cipher Suite Solutions. Every account promise becomes a hash-chained record with attached evidence and signed checkpoints your client or auditor can verify offline.'}
  );
}
