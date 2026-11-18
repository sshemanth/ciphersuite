import { escapeHtml } from './emailService';

function shell(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex,nofollow" />
<title>${escapeHtml(title)} · CipherSuite</title>
<link rel="stylesheet" href="/legal.css" />
</head>
<body>
<header class="legal-header">
<a class="legal-brand" href="/"><img src="/favicon.svg" alt="" width="28" height="28" /><span>CipherSuite</span></a>
<nav class="legal-nav" aria-label="Site">
<a href="/">Platform</a>
<a href="/security">Security</a>
<a href="/terms">Terms</a>
<a href="/privacy">Privacy</a>
</nav>
</header>
<main class="legal-main">
<article class="legal-card">
<h1>${escapeHtml(title)}</h1>
${body}
</article>
</main>
<footer class="legal-footer">
<span>CipherSuite by Cipher Suite Solutions</span>
<span><a href="/security">Security</a> · <a href="/subprocessors">Subprocessors</a> · <a href="/.well-known/security.txt">security.txt</a></span>
</footer>
</body>
</html>`;
}

export function renderVerifyEmailPage(token: string): string {
  return shell(
    'Verify your email',
    `<p>Confirm this address to activate your CipherSuite workspace.</p>
<form method="POST" action="/api/auth/verify-email">
<input type="hidden" name="token" value="${escapeHtml(token)}" />
<button type="submit">Verify email address</button>
</form>
<p>This link expires in 24 hours. If you did not create this account, close this page.</p>`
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
<p>If you did not request this, close this page; your password is unchanged.</p>`
  );
}

export function renderMessagePage(title: string, message: string): string {
  return shell(title, `<p>${escapeHtml(message)}</p><p><a href="/">Return to sign in</a></p>`);
}

export function renderSecurityPage(): string {
  return shell(
    'Security',
    `<p class="legal-eyebrow">Trust &amp; security</p>
<p class="legal-lead">CipherSuite is an enterprise CRM with optional construction and real-estate packs. This page lists only the controls and checks we can support today.</p>
<div class="status-grid">
<div class="status-card"><span class="status-badge">Completed</span><strong>Internal assessment</strong><p>Source and configuration review, 18 November 2026.</p></div>
<div class="status-card"><span class="status-badge">Completed</span><strong>Automated tests</strong><p>228 regression tests, including tenant isolation and authentication.</p></div>
<div class="status-card"><span class="status-badge">Completed</span><strong>OWASP ZAP</strong><p>0 failures; informational notices reviewed.</p></div>
<div class="status-card"><span class="status-badge">Completed</span><strong>TLS</strong><p>A+ grade; TLS 1.2/1.3; HSTS max-age 180 days.</p></div>
<div class="status-card"><span class="status-badge">Completed</span><strong>Backups</strong><p>Encrypted GCS backups; restore drill passed.</p></div>
<div class="status-card"><span class="status-badge pending">Pending</span><strong>Independent pen test</strong><p>Third-party assessment not yet completed.</p></div>
</div>
<h2>Controls in place</h2>
<div class="control-grid">
<div><strong>Tenant isolation</strong><p>Every business record is scoped to the signed-in company.</p></div>
<div><strong>Stakeholder links</strong><p>Token-scoped, expiring, and revoked when the token or invoice lifecycle ends.</p></div>
<div><strong>Role gates</strong><p>Administrative and destructive actions require explicit roles.</p></div>
<div><strong>AI approval</strong><p>AI-assisted writes require human approval and are recorded in an audit trail.</p></div>
<div><strong>Sessions</strong><p>Passwords use scrypt; sessions are opaque, hashed, and revocable.</p></div>
<div><strong>Backups</strong><p>Encrypted at rest and restore-tested.</p></div>
</div>
<h2>Report a vulnerability</h2>
<p>Email <a href="mailto:contact@ciphersuite.software">contact@ciphersuite.software</a> with a subject beginning <strong>CipherSuite security disclosure</strong>. Use your own test accounts and synthetic data. Do not access other customers' records, run denial-of-service tests, or publish exploit details before a fix is available.</p>
<h2>Claims</h2>
<p>We do not claim ISO 27001, SOC 2, or an independent penetration test. We will publish the date and scope of an independent assessment when it is completed.</p>
<p>See <a href="/terms">Terms</a>, <a href="/privacy">Privacy</a>, <a href="/dpa">DPA</a>, <a href="/subprocessors">Subprocessors</a>, and <a href="/data-retention">Retention</a>. The machine-readable contact is at <a href="/.well-known/security.txt">/.well-known/security.txt</a>.</p>`
  );
}
