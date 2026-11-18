import crypto from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const derivedTotpKeyCache = new Map<string, Buffer>();

function getTotpEncryptionKey(): Buffer {
  const raw =
    process.env.ENCRYPTION_KEY ||
    process.env.PROOF_SIGNING_MASTER_KEY ||
    process.env.AI_SEAL_SECRET ||
    '';
  let secret = raw;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('ENCRYPTION_KEY or PROOF_SIGNING_MASTER_KEY is required in production.');
    }
    secret = 'ciphersuite-dev-totp-key-material';
  }
  const cached = derivedTotpKeyCache.get(secret);
  if (cached) return cached;
  const key = crypto.scryptSync(secret, 'ciphersuite-admin-totp-v1', 32);
  derivedTotpKeyCache.set(secret, key);
  return key;
}

export function encodeBase32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(input: string): Buffer {
  const clean = String(input ?? '')
    .toUpperCase()
    .replace(/=+$/g, '')
    .replace(/\s+/g, '');
  if (!clean || !/^[A-Z2-7]+$/.test(clean)) {
    throw new Error('Invalid Base32 TOTP secret.');
  }
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpSecret(byteLength = 20): string {
  return encodeBase32(crypto.randomBytes(byteLength));
}

/**
 * Computes RFC 6238 HMAC-SHA1 6-digit TOTP code for a given Base32 secret and timestamp.
 */
export function computeTotpCode(
  secretBase32: string,
  timestampMs = Date.now(),
  stepSeconds = 30,
  digits = 6
): string {
  const key = decodeBase32(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const mod = 10 ** digits;
  return String(binary % mod).padStart(digits, '0');
}

export function verifyAndConsumeTotpStep(
  secretBase32: string,
  code: string,
  lastUsedStep = 0,
  timestampMs = Date.now(),
  windowSteps = 1,
  stepSeconds = 30
): { valid: boolean; matchedStep: number } {
  const normalized = String(code ?? '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) {
    return { valid: false, matchedStep: 0 };
  }
  const providedBuf = Buffer.from(normalized, 'utf8');
  const baseStep = Math.floor(timestampMs / 1000 / stepSeconds);
  for (let offset = -windowSteps; offset <= windowSteps; offset++) {
    const candidateStep = baseStep + offset;
    const candidate = computeTotpCode(
      secretBase32,
      candidateStep * stepSeconds * 1000,
      stepSeconds,
      6
    );
    const candidateBuf = Buffer.from(candidate, 'utf8');
    if (
      candidateBuf.length === providedBuf.length &&
      crypto.timingSafeEqual(candidateBuf, providedBuf)
    ) {
      if (lastUsedStep > 0 && candidateStep <= lastUsedStep) {
        return { valid: false, matchedStep: candidateStep };
      }
      return { valid: true, matchedStep: candidateStep };
    }
  }
  return { valid: false, matchedStep: 0 };
}

export function verifyTotpCode(
  secretBase32: string,
  code: string,
  timestampMs = Date.now(),
  windowSteps = 1,
  stepSeconds = 30
): boolean {
  return verifyAndConsumeTotpStep(secretBase32, code, 0, timestampMs, windowSteps, stepSeconds).valid;
}

export function encryptTotpSecret(secretBase32: string): string {
  const key = getTotpEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(secretBase32, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${ciphertext.toString('hex')}`;
}

export function decryptTotpSecret(encrypted: string): string {
  const parts = String(encrypted ?? '').split(':');
  if (parts.length !== 3) {
    throw new Error('Stored TOTP secret format is invalid.');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getTotpEncryptionKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]).toString('utf8');
}

export function buildOtpAuthUri(params: {
  secret: string;
  email: string;
  issuer?: string;
}): string {
  const issuer = params.issuer || 'CipherSuite';
  const label = encodeURIComponent(`${issuer}:${params.email}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(params.secret)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}
