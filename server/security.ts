import crypto from 'node:crypto';

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Prevent CSV formula injection in spreadsheet software
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildCsvDocument(headers: string[], rows: Array<Array<unknown>>): string {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(',');
  const bodyLines = rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(','));
  return [headerLine, ...bodyLines].join('\r\n');
}

export function isSafeSameOrigin(
  originHeader: string | undefined,
  hostHeader: string | undefined
): boolean {
  // Non-browser / curl / server-to-server calls without an Origin header are allowed;
  // browsers always send Origin on cross-origin or same-origin fetch POST/PUT/DELETE.
  if (!originHeader) return true;
  if (!hostHeader) return false;
  try {
    const parsedOrigin = new URL(originHeader);
    return parsedOrigin.host.toLowerCase() === hostHeader.trim().toLowerCase();
  } catch {
    return false;
  }
}

export function isLoopbackOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  try {
    const parsed = new URL(originHeader);
    const hostname = parsed.hostname.toLowerCase();
    return (
      (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]') &&
      (parsed.protocol === 'http:' || parsed.protocol === 'https:')
    );
  } catch {
    return false;
  }
}

export function isLoopbackHost(hostHeader: string | undefined): boolean {
  if (!hostHeader) return false;
  const clean = hostHeader.split(':')[0].trim().toLowerCase();
  return ['localhost', '127.0.0.1', '::1', '[::1]', 'ciphersuite', 'ciphersuite-app'].includes(clean);
}

export function validatePasswordStrength(password: string): string | null {
  if (!password || password.length < 8) {
    return 'Password must be at least 8 characters.';
  }
  if (password.length > 128) {
    return 'Password cannot exceed 128 characters.';
  }
  if (/^(.)\1+$/.test(password)) {
    return 'Choose a stronger password with varied characters.';
  }
  const commonWeak = new Set([
    'password', 'password1', 'password123', 'admin123', '12345678', '123456789',
    '1234567890', 'qwerty123', 'welcome123', 'letmein123', 'iloveyou123',
    'ciphersuite123', 'abcdefgh', 'pass1234', 'testing123'
  ]);
  if (commonWeak.has(password.toLowerCase())) {
    return 'This password is too common and easily guessed. Please choose a stronger password.';
  }
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasDigitOrSymbol = /[0-9!@#$%^&*(),.?":{}|<>\-_]/.test(password);
  if (!hasLetter || !hasDigitOrSymbol) {
    return 'Password must include both letters and numbers or symbols.';
  }
  return null;
}

interface RateBucket {
  timestamps: number[];
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, RateBucket>();

  consume(
    key: string,
    limit: number,
    windowMs: number,
    now = Date.now()
  ): { allowed: boolean; remaining: number; retryAfterSec: number } {
    const cutoff = now - windowMs;
    // Fail closed under unique-key floods rather than growing without a bound.
    if (!this.buckets.has(key) && this.buckets.size >= 10000) {
      for (const [k, bucket] of this.buckets) {
        if (bucket.timestamps.every((ts) => ts <= cutoff)) this.buckets.delete(k);
      }
      if (this.buckets.size >= 10000) return { allowed: false, remaining: 0, retryAfterSec: Math.ceil(windowMs / 1000) };
    }
    const bucket = this.buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

    if (bucket.timestamps.length >= limit) {
      const oldest = bucket.timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      this.buckets.set(key, bucket);
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    bucket.timestamps.push(now);
    this.buckets.set(key, bucket);

    // Occasional cleanup to bound memory
    if (this.buckets.size > 2000) {
      for (const [k, b] of this.buckets.entries()) {
        if (b.timestamps.every((ts) => ts <= cutoff)) {
          this.buckets.delete(k);
        }
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, limit - bucket.timestamps.length),
      retryAfterSec: 0,
    };
  }
}

export function buildContentSecurityPolicy(strict: boolean, isProduction = true): string {
  const boundaries = ["frame-ancestors 'none'", "form-action 'self'", "base-uri 'self'", "object-src 'none'"];
  if (!isProduction) return boundaries.join('; '); // Vite's development runtime uses inline scripts/styles and HMR.
  if (!strict) {
    // Enforce script isolation even without the full strict policy; inline styles
    // remain permitted for React's style attributes.
    return [...boundaries, "script-src 'self'", "script-src-attr 'none'"].join('; ');
  }
  return [
    "default-src 'self'", "script-src 'self'", "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "style-src-attr 'unsafe-inline'", "img-src 'self' data:",
    "font-src 'self' https://fonts.gstatic.com data:",
    "connect-src 'self'", "frame-src 'none'", "worker-src 'none'", "media-src 'none'",
    "manifest-src 'self'", ...boundaries,
  ].join('; ');
}
