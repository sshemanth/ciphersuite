import crypto from 'node:crypto';
import { Request } from 'express';

// Only the private gateway can assert identity after oauth2-proxy validates OIDC.
// Never trust identity headers from public clients, even when a user is logged in.
export function trustedSsoSubject(req: Request): string | null {
  const expected = process.env.SSO_GATEWAY_SECRET;
  const supplied = req.headers['x-ciphersuite-gateway'];
  const subject = req.headers['x-ciphersuite-subject'];
  if (!expected || expected.length < 32 || typeof supplied !== 'string' ||
      typeof subject !== 'string' || !subject || subject.length > 255) return null;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? subject : null;
}
