import type { BundleVerificationResult, ProofBundle } from '../types/evidence';
import { verifyProofBundleInBrowser } from './proofVerifier';

const KEY = (companyId: string) => `ciphersuite.proof.pin.${companyId}`;

// The pin is local trust state, not a server-authenticated fact. localStorage is only
// as trustworthy as this browser profile; malware, extensions, or same-origin XSS can
// alter it. For high-assurance checks, compare the fingerprint out of band.
const memoryPinStore = new Map<string, string>();

function getStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null {
  try {
    if (
      typeof globalThis !== 'undefined' &&
      'localStorage' in globalThis &&
      globalThis.localStorage &&
      typeof globalThis.localStorage.getItem === 'function' &&
      typeof globalThis.localStorage.setItem === 'function' &&
      typeof globalThis.localStorage.removeItem === 'function'
    ) {
      return globalThis.localStorage;
    }
  } catch {
    // Fall back to in-memory store when storage is unavailable
  }
  return null;
}

export function getStoredProofPin(companyId: string): string {
  const id = String(companyId || '').trim();
  if (!id) return '';
  const storage = getStorage();
  if (storage) {
    return storage.getItem(KEY(id))?.trim() ?? '';
  }
  return memoryPinStore.get(KEY(id))?.trim() ?? '';
}

export function storeProofPin(companyId: string, fingerprintOrPem: string): void {
  const id = String(companyId || '').trim();
  const value = String(fingerprintOrPem || '').trim();
  if (!id || !value) {
    throw new Error('Company ID and proof key pin are required.');
  }
  const storage = getStorage();
  if (storage) {
    storage.setItem(KEY(id), value);
    return;
  }
  memoryPinStore.set(KEY(id), value);
}

export function clearProofPin(companyId: string): void {
  const id = String(companyId || '').trim();
  if (!id) return;
  const storage = getStorage();
  if (storage) {
    storage.removeItem(KEY(id));
    return;
  }
  memoryPinStore.delete(KEY(id));
}

export async function verifyBundleWithStoredPin(
  companyId: string,
  bundle: ProofBundle
): Promise<BundleVerificationResult> {
  const pin = getStoredProofPin(companyId);
  if (!pin) {
    return {
      verified: false,
      errors: [
        {
          layer: 'key_binding',
          code: 'missing_pinned_key',
          message: 'Pin the company proof key before verifying this record.',
        },
      ],
      summary: {
        scope: bundle.scope,
        companyId: bundle.company?.id ?? companyId,
        commitmentsChecked: 0,
        evidenceChecked: 0,
        eventsChecked: 0,
        checkpointsChecked: 0,
        merkleProofsChecked: 0,
      },
    };
  }
  return verifyProofBundleInBrowser(
    bundle,
    pin.includes('BEGIN PUBLIC KEY')
      ? { pinnedPublicKeyPem: pin }
      : { pinnedKeyFingerprint: pin }
  );
}

export function resolveCompanyBannerState(params: {
  storedPin: string;
  companyCheck: BundleVerificationResult | null;
}): { status: 'warning' | 'success' | 'error'; title: string; description: string } {
  if (!params.storedPin.trim()) {
    return {
      status: 'warning',
      title: 'Not pinned — authenticity cannot be verified.',
      description:
        'Pin your company proof key after saving the fingerprint outside CipherSuite so verified badges reflect an independent trust anchor.',
    };
  }
  if (!params.companyCheck) {
    return {
      status: 'warning',
      title: 'Verifying company proof bundle in browser…',
      description: 'Checking company proof bundle against your locally pinned key.',
    };
  }
  if (params.companyCheck.verified) {
    return {
      status: 'success',
      title: 'Company proof ledger verified in browser (Pinned)',
      description: `${params.companyCheck.summary.eventsChecked} proof events across ${params.companyCheck.summary.checkpointsChecked} signed Ed25519 checkpoint(s) verified locally.`,
    };
  }
  return {
    status: 'error',
    title: 'Proof ledger verification failure detected',
    description: params.companyCheck.errors.map((e) => e.message).join(' '),
  };
}

export async function verifyCompanyBundleWithStoredPin(
  companyId: string,
  fetchBundle: () => Promise<ProofBundle>
): Promise<{
  companyCheck: BundleVerificationResult | null;
  banner: { status: 'warning' | 'success' | 'error'; title: string; description: string };
}> {
  const storedPin = getStoredProofPin(companyId);
  if (!storedPin) {
    return {
      companyCheck: null,
      banner: resolveCompanyBannerState({
        storedPin: '',
        companyCheck: null,
      }),
    };
  }
  const bundle = await fetchBundle();
  const companyCheck = await verifyBundleWithStoredPin(companyId, bundle);
  return {
    companyCheck,
    banner: resolveCompanyBannerState({
      storedPin,
      companyCheck,
    }),
  };
}
