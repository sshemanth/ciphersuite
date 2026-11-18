import type {
  BundleVerificationResult,
  CommitmentEvidenceItem,
  CommitmentRecord,
  MerkleInclusionProof,
  ProofBundle,
  ProofEventItem,
  ProofVerificationError,
} from '../types/evidence';

const GENESIS_HASH = '0'.repeat(64);
const EMPTY_MERKLE_INPUT = 'EMPTY_PROOF_CHECKPOINT';
export const MAX_BUNDLE_EVENTS = 5000;
export const MAX_BUNDLE_CHECKPOINTS = 366;
export const MAX_BUNDLE_COMMITMENTS = 1000;
export const MAX_BUNDLE_EVIDENCE = 5000;
export const MAX_MERKLE_DEPTH = 16;
export const MAX_MERKLE_LEAVES = 65536;

export interface VerifyProofBundleOptions {
  pinnedKeyFingerprint?: string;
  pinnedPublicKeyPem?: string;
}

export function canonicalJson(obj: unknown): string {
  if (obj === null || obj === undefined) return 'null';
  if (typeof obj === 'boolean') return obj ? 'true' : 'false';
  if (typeof obj === 'number') {
    if (!Number.isFinite(obj)) return 'null';
    if (Object.is(obj, -0)) return '0';
    return JSON.stringify(obj);
  }
  if (typeof obj === 'string') return JSON.stringify(obj);
  if (Array.isArray(obj)) {
    return `[${obj.map((item) => canonicalJson(item)).join(',')}]`;
  }
  if (typeof obj === 'object') {
    const record = obj as Record<string, unknown>;
    const keys = Object.keys(record).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const parts: string[] = [];
    for (const key of keys) {
      const val = record[key];
      if (val !== undefined && typeof val !== 'function' && typeof val !== 'symbol') {
        parts.push(`${JSON.stringify(key)}:${canonicalJson(val)}`);
      }
    }
    return `{${parts.join(',')}}`;
  }
  return JSON.stringify(obj);
}

export async function sha256HexBrowser(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const clean = String(b64).replace(/\s+/g, '');
  const bin = globalThis.atob(clean);
  const buffer = new ArrayBuffer(bin.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function spkiPemToDer(pem: string): Uint8Array<ArrayBuffer> {
  const body = String(pem)
    .replace(/-----BEGIN PUBLIC KEY-----/g, '')
    .replace(/-----END PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '');
  return base64ToBytes(body);
}

async function verifyEd25519(
  publicKeyPem: string,
  messageText: string,
  signatureBase64: string
): Promise<boolean> {
  try {
    const der = spkiPemToDer(publicKeyPem);
    const key = await globalThis.crypto.subtle.importKey(
      'spki',
      der,
      { name: 'Ed25519' },
      false,
      ['verify']
    );
    const sigBytes = base64ToBytes(signatureBase64);
    const msgBytes = new TextEncoder().encode(messageText);
    return await globalThis.crypto.subtle.verify({ name: 'Ed25519' }, key, sigBytes, msgBytes);
  } catch {
    return false;
  }
}

async function computeMerkleRootFromHashes(hashes: string[]): Promise<string> {
  if (hashes.length === 0) return sha256HexBrowser(EMPTY_MERKLE_INPUT);
  let level = [...hashes];
  while (level.length > 1) {
    const parents: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] ?? left;
      parents.push(await sha256HexBrowser(`${left}:${right}`));
    }
    level = parents;
  }
  return level[0];
}

async function verifyMerkleInclusionProof(
  proof: MerkleInclusionProof,
  expectedRoot: string
): Promise<boolean> {
  if (!proof || !Array.isArray(proof.steps)) return false;
  if (
    !Number.isInteger(proof.totalLeaves) ||
    proof.totalLeaves < 1 ||
    proof.totalLeaves > MAX_MERKLE_LEAVES
  ) {
    return false;
  }
  const expectedDepth = proof.totalLeaves === 1 ? 0 : Math.ceil(Math.log2(proof.totalLeaves));
  if (proof.steps.length > MAX_MERKLE_DEPTH || proof.steps.length !== expectedDepth) return false;
  if (!/^[a-f0-9]{64}$/.test(proof.leafHash) || !/^[a-f0-9]{64}$/.test(expectedRoot)) {
    return false;
  }
  let current = proof.leafHash;
  for (const step of proof.steps) {
    if (!/^[a-f0-9]{64}$/.test(step.siblingHash)) return false;
    current =
      step.position === 'left'
        ? await sha256HexBrowser(`${step.siblingHash}:${current}`)
        : await sha256HexBrowser(`${current}:${step.siblingHash}`);
  }
  return current === expectedRoot && current === proof.merkleRoot;
}

function commitmentStateSnapshot(row: CommitmentRecord): Record<string, unknown> {
  return {
    id: row.id,
    company_id: row.company_id,
    title: row.title,
    promise_statement: row.promise_statement,
    promised_by_user_id: row.promised_by_user_id,
    promised_by_name: row.promised_by_name,
    promised_to_name: row.promised_to_name,
    promised_to_email: row.promised_to_email,
    owner_user_id: row.owner_user_id,
    owner_name: row.owner_name,
    due_date: row.due_date,
    status: row.status,
    account_name: row.account_name,
    contact_id: row.contact_id ?? null,
    deal_id: row.deal_id ?? null,
    project_id: row.project_id ?? null,
    task_id: row.task_id ?? null,
    invoice_id: row.invoice_id ?? null,
    ticket_id: row.ticket_id ?? null,
    ai_execution_id: row.ai_execution_id ?? null,
    waived_reason: row.waived_reason,
    disputed_reason: row.disputed_reason,
    encrypted_payload: row.encrypted_payload,
    updated_at: row.updated_at,
    created_at: row.created_at,
  };
}

function evidenceStateSnapshot(row: CommitmentEvidenceItem): Record<string, unknown> {
  return {
    id: row.id,
    company_id: row.company_id,
    commitment_id: row.commitment_id,
    evidence_type: row.evidence_type,
    title: row.title,
    summary: row.summary,
    source_table: row.source_table,
    source_record_id: row.source_record_id,
    content_hash: row.content_hash,
    recorded_by_user_id: row.recorded_by_user_id,
    recorded_by_name: row.recorded_by_name,
    created_at: row.created_at,
  };
}

export async function verifyProofBundleInBrowser(
  bundle: ProofBundle,
  options?: VerifyProofBundleOptions | string
): Promise<BundleVerificationResult> {
  const errors: ProofVerificationError[] = [];
  if (!bundle || bundle.bundleVersion !== 'ciphersuite-proof-bundle-v1') {
    return {
      verified: false,
      errors: [
        {
          layer: 'bundle',
          code: 'invalid_bundle_version',
          message: 'Unsupported or missing CipherSuite proof bundle version.',
        },
      ],
      summary: {
        scope: 'unknown',
        companyId: '',
        commitmentsChecked: 0,
        evidenceChecked: 0,
        eventsChecked: 0,
        checkpointsChecked: 0,
        merkleProofsChecked: 0,
      },
    };
  }

  if (bundle.scope !== 'company' && bundle.scope !== 'commitment') {
    return {
      verified: false,
      errors: [
        {
          layer: 'event_chain',
          code: 'invalid_bundle_scope',
          message: 'Proof bundle scope must be "company" or "commitment".',
        },
      ],
      summary: {
        scope: String((bundle as { scope?: unknown }).scope ?? 'unknown'),
        companyId: bundle.company?.id ?? '',
        commitmentsChecked: 0,
        evidenceChecked: 0,
        eventsChecked: 0,
        checkpointsChecked: 0,
        merkleProofsChecked: 0,
      },
    };
  }

  const events = Array.isArray(bundle.events) ? bundle.events : [];
  const checkpoints = Array.isArray(bundle.checkpoints) ? bundle.checkpoints : [];
  const commitments = Array.isArray(bundle.commitments) ? bundle.commitments : [];
  const evidence = Array.isArray(bundle.evidence) ? bundle.evidence : [];
  const merkleProofs =
    bundle.merkleProofs && typeof bundle.merkleProofs === 'object' && !Array.isArray(bundle.merkleProofs)
      ? bundle.merkleProofs
      : {};
  const merkleProofKeys = Object.keys(merkleProofs);

  if (
    events.length > MAX_BUNDLE_EVENTS ||
    checkpoints.length > MAX_BUNDLE_CHECKPOINTS ||
    commitments.length > MAX_BUNDLE_COMMITMENTS ||
    evidence.length > MAX_BUNDLE_EVIDENCE ||
    merkleProofKeys.length > MAX_BUNDLE_EVENTS
  ) {
    return {
      verified: false,
      errors: [
        {
          layer: 'event_chain',
          code: 'bundle_limits_exceeded',
          message: 'Proof bundle exceeds maximum structural limits.',
        },
      ],
      summary: {
        scope: bundle.scope,
        companyId: bundle.company?.id ?? '',
        commitmentsChecked: 0,
        evidenceChecked: 0,
        eventsChecked: 0,
        checkpointsChecked: 0,
        merkleProofsChecked: 0,
      },
    };
  }

  const opts: VerifyProofBundleOptions =
    typeof options === 'string' ? { pinnedKeyFingerprint: options } : (options ?? {});
  const pinnedFp = (opts.pinnedKeyFingerprint || '').trim().toLowerCase();
  const pinnedPem = (opts.pinnedPublicKeyPem || '').trim();
  if (!pinnedFp && !pinnedPem) {
    errors.push({
      layer: 'key_binding',
      code: 'missing_pinned_key',
      message:
        'Out-of-band pinned tenant key fingerprint or public key PEM is required to verify bundle authenticity.',
    });
  }

  const pubPem = String(bundle.signingKey?.publicKeyPem || '').trim();
  const keyFp = await sha256HexBrowser(pubPem);
  if (!pubPem || keyFp !== String(bundle.signingKey?.keyFingerprint || '').trim().toLowerCase()) {
    errors.push({
      layer: 'key_binding',
      code: 'key_fingerprint_mismatch',
      message: 'Signing key fingerprint does not match publicKeyPem.',
    });
  }
  if (pinnedFp && keyFp.toLowerCase() !== pinnedFp) {
    errors.push({
      layer: 'key_binding',
      code: 'untrusted_signing_key',
      message: 'Bundle signing key fingerprint does not match the pinned tenant key fingerprint.',
    });
  }
  if (pinnedPem && (pubPem !== pinnedPem || keyFp !== (await sha256HexBrowser(pinnedPem)))) {
    errors.push({
      layer: 'key_binding',
      code: 'untrusted_signing_key',
      message: 'Bundle signing key does not match the pinned tenant public key.',
    });
  }

  if (bundle.scope === 'commitment' && (commitments.length === 0 || events.length === 0)) {
    errors.push({
      layer: 'commitment_state',
      code: 'missing_commitments',
      message: 'Commitment proof bundle must include commitments and their proof events.',
    });
  }

  const eventById = new Map<string, ProofEventItem>();
  const latestCommitmentEvent = new Map<string, ProofEventItem>();
  const commitmentEventsBySubject = new Map<string, ProofEventItem[]>();
  const commitmentIdSet = new Set(commitments.map((c) => c.id));
  const checkpointById = new Map(checkpoints.map((cp) => [cp.id, cp]));

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    eventById.set(ev.id, ev);

    if (ev.company_id !== bundle.company?.id) {
      errors.push({
        layer: 'event_chain',
        code: 'company_mismatch',
        recordId: ev.id,
        message: `Event ${ev.id} company_id mismatch.`,
      });
    }
    if (
      bundle.scope === 'commitment' &&
      (ev.subject_type !== 'commitment' || !commitmentIdSet.has(ev.subject_id))
    ) {
      errors.push({
        layer: 'event_chain',
        code: 'unexpected_bundle_event',
        recordId: ev.id,
        message: `Commitment bundle contains event ${ev.id} outside commitment scope.`,
      });
    }
    if (ev.sequence_num === 1 && ev.prev_hash !== GENESIS_HASH) {
      errors.push({
        layer: 'event_chain',
        code: 'genesis_prev_hash_mismatch',
        recordId: ev.id,
        message: `Genesis event ${ev.id} prev_hash mismatch.`,
      });
    }
    if (bundle.scope === 'company') {
      if (ev.sequence_num !== i + 1) {
        errors.push({
          layer: 'event_chain',
          code: 'sequence_gap',
          recordId: ev.id,
          message: `Sequence gap at ${ev.id}.`,
        });
      }
      if (i > 0 && ev.prev_hash !== events[i - 1].event_hash) {
        errors.push({
          layer: 'event_chain',
          code: 'prev_hash_mismatch',
          recordId: ev.id,
          message: `Previous hash link broken at ${ev.id}.`,
        });
      }
    } else if (
      i > 0 &&
      ev.sequence_num === events[i - 1].sequence_num + 1 &&
      ev.prev_hash !== events[i - 1].event_hash
    ) {
      errors.push({
        layer: 'event_chain',
        code: 'prev_hash_mismatch',
        recordId: ev.id,
        message: `Adjacent previous hash link broken at ${ev.id}.`,
      });
    }

    let parsedPayload: Record<string, unknown> | null = null;
    try {
      const p = JSON.parse(ev.canonical_payload);
      if (p && typeof p === 'object' && !Array.isArray(p)) {
        parsedPayload = p as Record<string, unknown>;
      }
    } catch {
      parsedPayload = null;
    }

    if (!parsedPayload) {
      errors.push({
        layer: 'event_chain',
        code: 'invalid_payload_json',
        recordId: ev.id,
        message: `Event ${ev.id} canonical_payload is invalid JSON.`,
      });
    } else {
      const recomputedCanonical = canonicalJson(parsedPayload);
      const recomputedPayloadHash = await sha256HexBrowser(recomputedCanonical);
      if (recomputedCanonical !== ev.canonical_payload || recomputedPayloadHash !== ev.payload_hash) {
        errors.push({
          layer: 'event_chain',
          code: 'payload_hash_mismatch',
          recordId: ev.id,
          message: `Event ${ev.id} payload_hash mismatch.`,
        });
      }
    }

    const recomputedEventHash = await sha256HexBrowser(
      canonicalJson({
        actor_name: ev.actor_name,
        actor_role: ev.actor_role,
        actor_user_id: ev.actor_user_id,
        company_id: ev.company_id,
        created_at: ev.created_at,
        event_type: ev.event_type,
        payload_hash: ev.payload_hash,
        prev_hash: ev.prev_hash,
        sequence_num: ev.sequence_num,
        subject_id: ev.subject_id,
        subject_type: ev.subject_type,
      })
    );
    if (recomputedEventHash !== ev.event_hash) {
      errors.push({
        layer: 'event_chain',
        code: 'event_hash_mismatch',
        recordId: ev.id,
        message: `Event ${ev.id} event_hash mismatch.`,
      });
    }

    const cp = checkpointById.get(ev.checkpoint_id);
    const mp = merkleProofs[ev.id];
    if (!cp) {
      errors.push({
        layer: 'checkpoint_signature',
        code: 'missing_event_checkpoint',
        recordId: ev.id,
        message: `Missing checkpoint for event ${ev.id}.`,
      });
    } else if (!mp) {
      errors.push({
        layer: 'merkle_proof',
        code: 'missing_merkle_proof',
        recordId: ev.id,
        message: `Missing Merkle proof for event ${ev.id}.`,
      });
    } else if (
      mp.eventId !== ev.id ||
      mp.checkpointId !== cp.id ||
      mp.leafHash !== ev.event_hash ||
      !(await verifyMerkleInclusionProof(mp, cp.merkle_root))
    ) {
      errors.push({
        layer: 'merkle_proof',
        code: 'invalid_merkle_proof',
        recordId: ev.id,
        message: `Merkle proof verification failed for event ${ev.id}.`,
      });
    }

    if (ev.subject_type === 'commitment') {
      const list = commitmentEventsBySubject.get(ev.subject_id) ?? [];
      list.push(ev);
      commitmentEventsBySubject.set(ev.subject_id, list);
      const curr = latestCommitmentEvent.get(ev.subject_id);
      if (!curr || ev.sequence_num > curr.sequence_num) {
        latestCommitmentEvent.set(ev.subject_id, ev);
      }
    }
  }

  for (const cp of checkpoints) {
    if (cp.company_id !== bundle.company?.id) {
      errors.push({
        layer: 'checkpoint_signature',
        code: 'checkpoint_company_mismatch',
        recordId: cp.id,
        message: `Checkpoint ${cp.id} company_id mismatch.`,
      });
    }
    if (!pubPem || cp.public_key_pem.trim() !== pubPem) {
      errors.push({
        layer: 'key_binding',
        code: 'checkpoint_key_mismatch',
        recordId: cp.id,
        message: `Checkpoint ${cp.id} public_key_pem mismatch.`,
      });
    }
    const msg = canonicalJson({
      checkpoint_date: cp.checkpoint_date,
      company_id: cp.company_id,
      end_sequence: cp.end_sequence,
      event_count: cp.event_count,
      first_event_hash: cp.first_event_hash,
      id: cp.id,
      key_id: cp.key_id,
      last_event_hash: cp.last_event_hash,
      merkle_root: cp.merkle_root,
      start_sequence: cp.start_sequence,
    });
    if (!pubPem || !(await verifyEd25519(pubPem, msg, cp.signature))) {
      errors.push({
        layer: 'checkpoint_signature',
        code: 'invalid_ed25519_signature',
        recordId: cp.id,
        message: `Checkpoint ${cp.id} Ed25519 signature invalid.`,
      });
    }
    if (bundle.scope === 'company') {
      const slice = events.filter(
        (ev) => ev.sequence_num >= cp.start_sequence && ev.sequence_num <= cp.end_sequence
      );
      const computedRoot = await computeMerkleRootFromHashes(slice.map((ev) => ev.event_hash));
      if (slice.length !== cp.event_count || computedRoot !== cp.merkle_root) {
        errors.push({
          layer: 'merkle_proof',
          code: 'checkpoint_merkle_mismatch',
          recordId: cp.id,
          message: `Checkpoint ${cp.id} Merkle root mismatch.`,
        });
      }
    }
  }

  for (const row of commitments) {
    const cmtEvents = (commitmentEventsBySubject.get(row.id) ?? []).sort(
      (a, b) => a.sequence_num - b.sequence_num
    );
    const latestEv = latestCommitmentEvent.get(row.id);
    if (!latestEv || cmtEvents.length === 0) {
      errors.push({
        layer: 'commitment_state',
        code: 'missing_proof_event',
        recordId: row.id,
        message: `Commitment ${row.id} has no proof events.`,
      });
      continue;
    }

    if (bundle.scope === 'commitment') {
      let prevSubjHash = GENESIS_HASH;
      for (let j = 0; j < cmtEvents.length; j++) {
        const subEv = cmtEvents[j];
        let subPayload: Record<string, unknown> | null = null;
        try {
          subPayload = JSON.parse(subEv.canonical_payload) as Record<string, unknown>;
        } catch {
          subPayload = null;
        }
        if (
          !subPayload ||
          subPayload.commitment_event_count !== j + 1 ||
          subPayload.commitment_prev_event_hash !== prevSubjHash
        ) {
          errors.push({
            layer: 'event_chain',
            code: 'commitment_event_omitted',
            recordId: row.id,
            message: `Commitment ${row.id} proof bundle is missing one or more commitment events.`,
          });
          break;
        }
        prevSubjHash = subEv.event_hash;
      }
      let headPayload: Record<string, unknown> | null = null;
      try {
        headPayload = JSON.parse(latestEv.canonical_payload) as Record<string, unknown>;
      } catch {
        headPayload = null;
      }
      if (!headPayload || headPayload.commitment_event_count !== cmtEvents.length) {
        errors.push({
          layer: 'event_chain',
          code: 'commitment_event_omitted',
          recordId: row.id,
          message: `Commitment ${row.id} bundle event count does not match signed head event count.`,
        });
      }
    }
    if (row.latest_event_id !== latestEv.id || row.latest_event_hash !== latestEv.event_hash) {
      errors.push({
        layer: 'commitment_state',
        code: 'latest_event_pointer_mismatch',
        recordId: row.id,
        message: `Commitment ${row.id} latest_event pointer mismatch.`,
      });
    }
    let payload: Record<string, unknown> | null = null;
    try {
      payload = JSON.parse(latestEv.canonical_payload) as Record<string, unknown>;
    } catch {
      payload = null;
    }
    const expectedStateHash = await sha256HexBrowser(canonicalJson(commitmentStateSnapshot(row)));
    if (!payload || payload.state_hash !== expectedStateHash) {
      errors.push({
        layer: 'commitment_state',
        code: 'commitment_state_mismatch',
        recordId: row.id,
        message: `Commitment ${row.id} contents were tampered.`,
      });
    }
  }

  for (const evRow of evidence) {
    const ev = evRow.proof_event_id ? eventById.get(evRow.proof_event_id) : undefined;
    if (!ev) {
      errors.push({
        layer: 'evidence_state',
        code: 'missing_evidence_event',
        recordId: evRow.id,
        message: `Evidence ${evRow.id} proof event missing.`,
      });
      continue;
    }
    let payload: Record<string, unknown> | null = null;
    try {
      payload = JSON.parse(ev.canonical_payload) as Record<string, unknown>;
    } catch {
      payload = null;
    }
    const expectedEvidenceHash = await sha256HexBrowser(canonicalJson(evidenceStateSnapshot(evRow)));
    if (!payload || payload.evidence_id !== evRow.id || payload.evidence_state_hash !== expectedEvidenceHash) {
      errors.push({
        layer: 'evidence_state',
        code: 'evidence_state_mismatch',
        recordId: evRow.id,
        message: `Evidence ${evRow.id} contents were tampered.`,
      });
    }
  }

  return {
    verified: errors.length === 0,
    errors,
    summary: {
      scope: bundle.scope,
      companyId: bundle.company?.id ?? '',
      commitmentsChecked: commitments.length,
      evidenceChecked: evidence.length,
      eventsChecked: events.length,
      checkpointsChecked: checkpoints.length,
      merkleProofsChecked: Object.keys(merkleProofs).length,
    },
  };
}
