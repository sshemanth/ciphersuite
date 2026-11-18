import { escapeHtml } from './emailService';

function shell(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex,nofollow" />
<title>${escapeHtml(title)} · CipherSuite</title>
</head>
<body>
<main>
<h1>${escapeHtml(title)}</h1>
${body}
</main>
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
    `<p>CipherSuite is an enterprise CRM with optional construction and real-estate packs. Security issues are handled through a coordinated disclosure process.</p>
<h2>Report a vulnerability</h2>
<p>Email <a href="mailto:contact@ciphersuite.software">contact@ciphersuite.software</a> with a subject beginning <strong>CipherSuite security disclosure</strong>. Use your own test accounts and synthetic data. Do not access other customers' records, run denial-of-service tests, or publish exploit details before a fix is available.</p>
<h2>Controls</h2>
<ul>
<li>Every business record is scoped to the signed-in company.</li>
<li>External stakeholder links are token-scoped, expiring, and revocable.</li>
<li>Administrative and destructive actions require explicit roles.</li>
<li>AI-assisted writes require human approval and are recorded in an audit trail.</li>
<li>Passwords use scrypt; sessions are opaque, hashed, and revocable.</li>
<li>Backups are encrypted at rest and restore-tested.</li>
</ul>
<h2>Claims</h2>
<p>We do not claim ISO 27001, SOC 2, or that any system is unhackable. The date and scope of an independent assessment will be published here when completed.</p>
<p>See <a href="/terms">Terms</a>, <a href="/privacy">Privacy</a>, <a href="/dpa">DPA</a>, <a href="/subprocessors">Subprocessors</a>, and <a href="/data-retention">Retention</a>.</p>
<p>See the repository <code>SECURITY.md</code> for the reporting policy and <code>/.well-known/security.txt</code> for the machine-readable contact.</p>`
  );
}
