function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
  }
  return Buffer.from(bytes).toString('base64');
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const clean = String(b64).replace(/\s+/g, '');
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const out = new Uint8Array(new ArrayBuffer(bin.length));
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }
  const buf = Buffer.from(clean, 'base64');
  const out = new Uint8Array(new ArrayBuffer(buf.length));
  out.set(buf);
  return out;
}

function formatPem(label: 'PUBLIC KEY' | 'PRIVATE KEY', derBytes: ArrayBuffer): string {
  const b64 = bytesToBase64(new Uint8Array(derBytes));
  const lines = b64.match(/.{1,64}/g) ?? [b64];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----`;
}

function pemToDer(pem: string, label: 'PUBLIC KEY' | 'PRIVATE KEY'): Uint8Array<ArrayBuffer> {
  const re = new RegExp(`-----BEGIN ${label}-----|-----END ${label}-----|\\s+`, 'g');
  return base64ToBytes(String(pem).replace(re, ''));
}

async function sha256HexString(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface GeneratedByokBundle {
  algorithm: 'RSA-OAEP-256';
  publicKeyPem: string;
  privateKeyPem: string;
  wrappedDek: string;
  keyFingerprint: string;
}

export interface ByokPlaintextPayload {
  promiseStatement: string;
  notes?: string;
}

export interface ByokKeyHistoryEntry {
  keyFingerprint: string;
  wrappedDek: string;
}

export interface DecryptByokOptions {
  wrappedDek?: string;
  privateKeyPem?: string;
  keyHistory?: ByokKeyHistoryEntry[];
  privateKeysByFingerprint?: Record<string, string>;
}

export function extractByokEnvelopeKeyFingerprint(envelope: string): string | null {
  const parts = String(envelope ?? '').split(':');
  if (parts.length !== 5 || parts[0] !== 'v1' || parts[1] !== 'byok' || !parts[2]) {
    return null;
  }
  return parts[2];
}

/**
 * Generates an RSA-OAEP 2048-bit (SHA-256) keypair and a 256-bit AES-GCM DEK in browser/WebCrypto.
 * Only publicKeyPem and wrappedDek are ever uploaded; privateKeyPem remains on the customer side.
 */
export async function generateByokKeyBundle(options?: {
  preserveFrom?: { wrappedDek: string; privateKeyPem: string };
}): Promise<GeneratedByokBundle> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('WebCrypto subtle API is unavailable in this environment.');
  }

  const rsaPair = await subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['wrapKey', 'unwrapKey']
  );

  let dek: CryptoKey;
  if (options?.preserveFrom?.wrappedDek && options?.preserveFrom?.privateKeyPem) {
    dek = await unwrapTenantDek(
      options.preserveFrom.wrappedDek,
      options.preserveFrom.privateKeyPem,
      true
    );
  } else {
    dek = await subtle.generateKey(
      {
        name: 'AES-GCM',
        length: 256,
      },
      true,
      ['encrypt', 'decrypt']
    );
  }

  const wrappedDekBuf = await subtle.wrapKey('raw', dek, rsaPair.publicKey, {
    name: 'RSA-OAEP',
  });
  const spki = await subtle.exportKey('spki', rsaPair.publicKey);
  const pkcs8 = await subtle.exportKey('pkcs8', rsaPair.privateKey);

  const publicKeyPem = formatPem('PUBLIC KEY', spki);
  const privateKeyPem = formatPem('PRIVATE KEY', pkcs8);
  const wrappedDek = bytesToBase64(new Uint8Array(wrappedDekBuf));
  const keyFingerprint = (await sha256HexString(publicKeyPem.trim())).slice(0, 32);

  return {
    algorithm: 'RSA-OAEP-256',
    publicKeyPem,
    privateKeyPem,
    wrappedDek,
    keyFingerprint,
  };
}

export async function unwrapTenantDek(
  wrappedDekBase64: string,
  privateKeyPem: string,
  extractable = false
): Promise<CryptoKey> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('WebCrypto subtle API is unavailable.');
  }
  const pkcs8Der = pemToDer(privateKeyPem, 'PRIVATE KEY');
  const rsaPrivateKey = await subtle.importKey(
    'pkcs8',
    pkcs8Der,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['unwrapKey']
  );
  const wrappedBytes = base64ToBytes(wrappedDekBase64);
  return subtle.unwrapKey(
    'raw',
    wrappedBytes,
    rsaPrivateKey,
    { name: 'RSA-OAEP' },
    { name: 'AES-GCM', length: 256 },
    extractable,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts sensitive commitment fields client-side before sending to CipherSuite.
 * Envelope format: v1:byok:<keyFingerprint>:<ivBase64>:<ciphertextBase64>
 */
export async function encryptByokPayload(
  plaintext: ByokPlaintextPayload | string,
  options: {
    keyFingerprint: string;
    wrappedDek: string;
    privateKeyPem: string;
  }
): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('WebCrypto subtle API is unavailable.');
  }
  const dek = await unwrapTenantDek(options.wrappedDek, options.privateKeyPem);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(new ArrayBuffer(12)));
  const jsonText =
    typeof plaintext === 'string'
      ? JSON.stringify({ promiseStatement: plaintext })
      : JSON.stringify(plaintext);
  const ciphertext = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    dek,
    new TextEncoder().encode(jsonText)
  );
  return `v1:byok:${options.keyFingerprint}:${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(ciphertext))}`;
}

export async function decryptByokPayload(
  envelope: string,
  options: DecryptByokOptions
): Promise<ByokPlaintextPayload> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('WebCrypto subtle API is unavailable.');
  }
  const parts = String(envelope ?? '').split(':');
  if (parts.length !== 5 || parts[0] !== 'v1' || parts[1] !== 'byok') {
    throw new Error('Invalid BYOK ciphertext envelope format.');
  }
  const envFingerprint = parts[2];
  const matchedHistory = options.keyHistory?.find(
    (entry) => entry.keyFingerprint === envFingerprint
  );
  const wrappedDek = matchedHistory?.wrappedDek || options.wrappedDek || '';
  const privateKeyPem =
    options.privateKeysByFingerprint?.[envFingerprint] || options.privateKeyPem || '';
  if (!wrappedDek) {
    throw new Error(`No wrapped DEK found for BYOK key fingerprint ${envFingerprint}.`);
  }
  if (!privateKeyPem) {
    throw new Error(`Customer private key for fingerprint ${envFingerprint} is not loaded.`);
  }
  const iv = base64ToBytes(parts[3]);
  const ciphertext = base64ToBytes(parts[4]);
  const dek = await unwrapTenantDek(wrappedDek, privateKeyPem);
  const decrypted = await subtle.decrypt({ name: 'AES-GCM', iv }, dek, ciphertext);
  const text = new TextDecoder().decode(decrypted);
  const parsed = JSON.parse(text) as ByokPlaintextPayload;
  return {
    promiseStatement: String(parsed.promiseStatement ?? ''),
    notes: parsed.notes,
  };
}
