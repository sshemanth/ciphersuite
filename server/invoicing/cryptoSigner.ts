import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// Cached keypair for zero-friction out-of-the-box operation
let defaultKeyPair: { privateKey: string; publicKey: string } | null = null;

function getOrCreateSigningKeyPair(): { privateKey: string; publicKey: string } {
  const decodeKey = (value: string | undefined): string => {
    if (!value) return '';
    if (value.includes('-----BEGIN')) return value;
    try {
      const decoded = Buffer.from(value, 'base64').toString('utf8');
      return decoded.includes('-----BEGIN') ? decoded : value;
    } catch {
      return value;
    }
  };
  const envPrivateKey = decodeKey(process.env.INVOICE_SIGNING_KEY);
  const envPublicKey = decodeKey(process.env.INVOICE_SIGNING_CERT);
  if (envPrivateKey && envPublicKey) {
    return { privateKey: envPrivateKey, publicKey: envPublicKey };
  }

  // Production must supply an operator-managed key pair. Generating one on first
  // use would let each instance sign invoices with a key it also trusts.
  if (process.env.NODE_ENV === 'production') {
    throw new Error('INVOICE_SIGNING_KEY and INVOICE_SIGNING_CERT are required in production.');
  }

  const keyDir = path.resolve(process.cwd(), 'data');
  const privPath = path.join(keyDir, 'invoice-signing-key.pem');
  const pubPath = path.join(keyDir, 'invoice-signing-pub.pem');

  try {
    if (fs.existsSync(privPath) && fs.existsSync(pubPath)) {
      const privateKey = fs.readFileSync(privPath, 'utf8');
      const publicKey = fs.readFileSync(pubPath, 'utf8');
      defaultKeyPair = { privateKey, publicKey };
      return defaultKeyPair;
    }
  } catch {
    // fallback to generation
  }

  if (defaultKeyPair) {
    return defaultKeyPair;
  }

  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  try {
    if (!fs.existsSync(keyDir)) {
      fs.mkdirSync(keyDir, { recursive: true });
    }
    fs.writeFileSync(privPath, privateKey, { mode: 0o600 });
    fs.writeFileSync(pubPath, publicKey, { mode: 0o644 });
  } catch {
    // in-memory fallback
  }

  defaultKeyPair = { privateKey, publicKey };
  return defaultKeyPair;
}

export interface CanonicalInvoicePayload {
  invoiceNumber: string;
  companyId: string;
  clientName: string;
  netAmount: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  dueDate: string;
  poNumber?: string;
  lineItems: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    taxRatePct: number;
    lineTotal: number;
  }>;
}

/**
 * Deterministically canonicalize the invoice into a stable JSON byte stream
 */
export function canonicalizeInvoice(payload: CanonicalInvoicePayload): string {
  const normalized = {
    invoiceNumber: String(payload.invoiceNumber).trim(),
    companyId: String(payload.companyId).trim(),
    clientName: String(payload.clientName).trim(),
    netAmount: Number(payload.netAmount).toFixed(2),
    taxAmount: Number(payload.taxAmount).toFixed(2),
    totalAmount: Number(payload.totalAmount).toFixed(2),
    currency: String(payload.currency).trim().toUpperCase(),
    dueDate: String(payload.dueDate).trim(),
    poNumber: payload.poNumber ? String(payload.poNumber).trim() : '',
    lineItems: (payload.lineItems || []).map((item) => ({
      description: String(item.description).trim(),
      quantity: Number(item.quantity).toFixed(4),
      unitPrice: Number(item.unitPrice).toFixed(2),
      taxRatePct: Number(item.taxRatePct).toFixed(2),
      lineTotal: Number(item.lineTotal).toFixed(2),
    })),
  };
  return JSON.stringify(normalized);
}

/**
 * Sign invoice with PKI RSA-SHA256 digital signature
 */
export function signInvoiceDocument(payload: CanonicalInvoicePayload): {
  documentHash: string;
  signatureDigest: string;
  publicKey: string;
  algorithm: string;
  signedAt: string;
} {
  const { privateKey, publicKey } = getOrCreateSigningKeyPair();
  const canonicalStr = canonicalizeInvoice(payload);

  // Compute SHA-256 document hash
  const documentHash = crypto.createHash('sha256').update(canonicalStr, 'utf8').digest('hex');

  // Sign using RSA-SHA256
  const signer = crypto.createSign('SHA256');
  signer.update(canonicalStr, 'utf8');
  signer.end();
  const signatureDigest = signer.sign(privateKey, 'base64');

  return {
    documentHash,
    signatureDigest,
    publicKey,
    algorithm: 'RSA-SHA256 (PKCS#1 v1.5)',
    signedAt: new Date().toISOString(),
  };
}

/**
 * Verify digital signature against canonical invoice representation
 */
export function verifyInvoiceDocumentSignature(
  payload: CanonicalInvoicePayload,
  signatureDigest: string,
  providedPublicKey?: string
): {
  verified: boolean;
  documentHash: string;
  expectedHash: string;
  algorithm: string;
  message: string;
} {
  const { publicKey: systemKey } = getOrCreateSigningKeyPair();
  const keyToUse = providedPublicKey || systemKey;
  const canonicalStr = canonicalizeInvoice(payload);
  const expectedHash = crypto.createHash('sha256').update(canonicalStr, 'utf8').digest('hex');

  try {
    const verifier = crypto.createVerify('SHA256');
    verifier.update(canonicalStr, 'utf8');
    verifier.end();
    const verified = verifier.verify(keyToUse, signatureDigest, 'base64');

    return {
      verified,
      documentHash: expectedHash,
      expectedHash,
      algorithm: 'RSA-SHA256',
      message: verified
        ? 'Digital signature authentic and document unaltered.'
        : 'Tamper detected: signature does not match canonical document bytes.',
    };
  } catch (err) {
    return {
      verified: false,
      documentHash: expectedHash,
      expectedHash,
      algorithm: 'RSA-SHA256',
      message: `Verification error: ${(err as Error).message}`,
    };
  }
}
