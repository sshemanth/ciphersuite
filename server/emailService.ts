/**
 * Transactional email via an HTTP provider, so no SMTP dependency is needed.
 * Supported providers: Resend (`RESEND_API_KEY`) and Brevo (`BREVO_API_KEY`).
 * In development an unconfigured provider logs the message instead of sending.
 */

export interface TransactionalEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export type EmailProvider = 'resend' | 'brevo';

export function configuredEmailProvider(): EmailProvider | null {
  if (process.env.RESEND_API_KEY) return 'resend';
  if (process.env.BREVO_API_KEY) return 'brevo';
  return null;
}

export function isEmailConfigured(): boolean {
  return configuredEmailProvider() !== null && Boolean(emailFrom());
}

function emailFrom(): string {
  return (process.env.EMAIL_FROM || '').trim();
}

function parseFrom(value: string): { name?: string; email: string } {
  const match = value.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>\s*$/);
  if (match) return { name: match[1].trim() || undefined, email: match[2].trim() };
  return { email: value.trim() };
}

export async function sendTransactionalEmail(message: TransactionalEmail): Promise<boolean> {
  const provider = configuredEmailProvider();
  const from = emailFrom();
  if (!provider || !from) {
    console.warn(
      `[email] provider not configured; message to ${message.to} was not sent (${message.subject}).`
    );
    return false;
  }

  try {
    if (provider === 'resend') {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
          html: message.html,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        console.error(`[email] Resend rejected the message (${response.status}).`);
        return false;
      }
      return true;
    }

    const sender = parseFrom(from);
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY as string,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: sender.name ? { name: sender.name, email: sender.email } : { email: sender.email },
        to: [{ email: message.to }],
        subject: message.subject,
        textContent: message.text,
        htmlContent: message.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.error(`[email] Brevo rejected the message (${response.status}).`);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`[email] delivery failed: ${(err as Error).message}`);
    return false;
  }
}

export function publicOrigin(fallbackHost: string, secure: boolean): string {
  const configured = process.env.PUBLIC_ORIGIN?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  return `${secure ? 'https' : 'http'}://${fallbackHost}`;
}

export function verificationEmail(link: string, name: string): Omit<TransactionalEmail, 'to'> {
  return {
    subject: 'Verify your CipherSuite email address',
    text: `Hello ${name},\n\nConfirm your work email to activate your CipherSuite workspace:\n${link}\n\nThis link expires in 24 hours. If you did not create this account, ignore this message.\n`,
    html: `<p>Hello ${escapeHtml(name)},</p><p>Confirm your work email to activate your CipherSuite workspace.</p><p><a href="${escapeHtml(link)}">Verify email address</a></p><p>This link expires in 24 hours. If you did not create this account, ignore this message.</p>`,
  };
}

export function passwordResetEmail(link: string, name: string): Omit<TransactionalEmail, 'to'> {
  return {
    subject: 'Reset your CipherSuite password',
    text: `Hello ${name},\n\nUse this single-use link to choose a new password:\n${link}\n\nThis link expires in 15 minutes. If you did not request it, ignore this message; your password is unchanged.\n`,
    html: `<p>Hello ${escapeHtml(name)},</p><p><a href="${escapeHtml(link)}">Choose a new password</a></p><p>This link expires in 15 minutes. If you did not request it, ignore this message; your password is unchanged.</p>`,
  };
}

export function escapeHtml(value: string): string {
  return String(value).replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      default: return '&#39;';
    }
  });
}
