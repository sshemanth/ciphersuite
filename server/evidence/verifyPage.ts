export function renderPublicVerifyPageHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex,nofollow" />
<title>Offline Proof Verifier · DealX by Cipher Suite Solutions</title>
<link rel="shortcut icon" href="/favicon.ico?v=3" />
<link rel="icon" type="image/png" sizes="64x64" href="/favicon.png?v=3" />
<link rel="icon" type="image/svg+xml" href="/favicon.svg?v=3" />
<link rel="apple-touch-icon" sizes="192x192" href="/assets/dealx-mark.png?v=3" />
<link rel="stylesheet" href="/legal.css" />
</head>
<body>
<header class="site-header"><div class="site-header-inner">
<a class="site-brand" href="/"><img src="/assets/dealx-logo.png" alt="DealX — A Cipher Suite Solutions Product" height="40" /></a>
<nav class="site-nav" aria-label="Site">
<a href="/">Platform</a>
<a href="/security">Security</a>
<a href="/verify">Proof verifier</a>
<a href="/status">Status</a>
</nav>
<a class="site-cta" href="/">Open DealX</a>
</div></header>
<section class="page-hero"><div class="page-hero-inner">
<p class="eyebrow">Cryptographic Verification</p>
<h1>Verify a CipherSuite proof bundle</h1>
<p class="lead">Inspect customer commitment receipts, SHA-256 hash chains, Merkle inclusion proofs, and Ed25519 daily checkpoint signatures directly in your browser using WebCrypto.</p>
</div></section>
<main class="form-main">
<article class="form-card">
<h2>Proof bundle input</h2>
<p>Paste a downloaded CipherSuite proof bundle JSON or choose a <code>.json</code> file, together with the tenant's out-of-band pinned signing key fingerprint (or SPKI public key PEM). Verification runs locally in your browser without trusting the server.</p>
<form id="verify-form">
<label for="pinned-key">Pinned tenant key fingerprint or public key PEM (required)
<textarea id="pinned-key" rows="2" placeholder="64-character SHA-256 fingerprint or -----BEGIN PUBLIC KEY-----..."></textarea>
</label>
<label for="bundle-file">Upload proof bundle (.json)
<input id="bundle-file" type="file" accept=".json,application/json" />
</label>
<label for="bundle-json">Proof bundle JSON
<textarea id="bundle-json" rows="10" placeholder='{"bundleVersion":"ciphersuite-proof-bundle-v1",...}'></textarea>
</label>
<button id="verify-submit" type="submit">Verify proof bundle</button>
</form>
<section id="verify-result" aria-live="polite"></section>
</article>
</main>
<footer class="site-footer"><div class="site-footer-inner">
<span>DealX — A Cipher Suite Solutions Product</span>
<span><a href="/security">Security</a> · <a href="/status">System status</a> · <a href="/verify">Verifier</a></span>
</div></footer>
<script type="module" src="/verify-proof.js"></script>
</body>
</html>`;
}

export const PUBLIC_VERIFY_SCRIPT_JS = `
const GENESIS_HASH = '0'.repeat(64);
const EMPTY_MERKLE_ROOT_INPUT = 'EMPTY_PROOF_CHECKPOINT';
const MAX_BUNDLE_EVENTS = 5000;
const MAX_BUNDLE_CHECKPOINTS = 366;
const MAX_BUNDLE_COMMITMENTS = 1000;
const MAX_BUNDLE_EVIDENCE = 5000;
const MAX_MERKLE_DEPTH = 16;
const MAX_MERKLE_LEAVES = 65536;

export function canonicalJson(obj) {
  if (obj === null || obj === undefined) return 'null';
  if (typeof obj === 'boolean') return obj ? 'true' : 'false';
  if (typeof obj === 'number') {
    if (!Number.isFinite(obj)) return 'null';
    if (Object.is(obj, -0)) return '0';
    return JSON.stringify(obj);
  }
  if (typeof obj === 'string') return JSON.stringify(obj);
  if (Array.isArray(obj)) {
    return '[' + obj.map((item) => canonicalJson(item)).join(',') + ']';
  }
  if (typeof obj === 'object') {
    const keys = Object.keys(obj).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const parts = [];
    for (const key of keys) {
      const val = obj[key];
      if (val !== undefined && typeof val !== 'function' && typeof val !== 'symbol') {
        parts.push(JSON.stringify(key) + ':' + canonicalJson(val));
      }
    }
    return '{' + parts.join(',') + '}';
  }
  return JSON.stringify(obj);
}

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function base64ToBytes(b64) {
  const clean = String(b64).replace(/\\s+/g, '');
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return Uint8Array.from(Buffer.from(clean, 'base64'));
}

function spkiPemToDer(pem) {
  const body = String(pem)
    .replace(/-----BEGIN PUBLIC KEY-----/g, '')
    .replace(/-----END PUBLIC KEY-----/g, '')
    .replace(/\\s+/g, '');
  return base64ToBytes(body);
}

async function verifyEd25519(publicKeyPem, messageText, signatureBase64) {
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

async function computeMerkleRootFromHashes(hashes) {
  if (hashes.length === 0) return sha256Hex(EMPTY_MERKLE_ROOT_INPUT);
  let level = [...hashes];
  while (level.length > 1) {
    const parents = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] ?? left;
      parents.push(await sha256Hex(left + ':' + right));
    }
    level = parents;
  }
  return level[0];
}

async function verifyMerkleInclusionProof(proof, expectedRoot) {
  if (!proof || !Array.isArray(proof.steps)) return false;
  if (!Number.isInteger(proof.totalLeaves) || proof.totalLeaves < 1 || proof.totalLeaves > MAX_MERKLE_LEAVES) return false;
  const expectedDepth = proof.totalLeaves === 1 ? 0 : Math.ceil(Math.log2(proof.totalLeaves));
  if (proof.steps.length > MAX_MERKLE_DEPTH || proof.steps.length !== expectedDepth) return false;
  if (!/^[a-f0-9]{64}$/.test(proof.leafHash) || !/^[a-f0-9]{64}$/.test(expectedRoot)) return false;
  let current = proof.leafHash;
  for (const step of proof.steps) {
    if (!/^[a-f0-9]{64}$/.test(step.siblingHash)) return false;
    current =
      step.position === 'left'
        ? await sha256Hex(step.siblingHash + ':' + current)
        : await sha256Hex(current + ':' + step.siblingHash);
  }
  return current === expectedRoot && current === proof.merkleRoot;
}

function commitmentStateSnapshot(row) {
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

function evidenceStateSnapshot(row) {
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

export async function verifyProofBundleInBrowser(bundle, options = {}) {
  const errors = [];
  if (!bundle || bundle.bundleVersion !== 'ciphersuite-proof-bundle-v1') {
    return {
      verified: false,
      errors: [{ layer: 'bundle', code: 'invalid_bundle_version', message: 'Unsupported or missing CipherSuite proof bundle version.' }],
      summary: { scope: 'unknown', companyId: '', commitmentsChecked: 0, evidenceChecked: 0, eventsChecked: 0, checkpointsChecked: 0, merkleProofsChecked: 0 },
    };
  }

  if (bundle.scope !== 'company' && bundle.scope !== 'commitment') {
    return {
      verified: false,
      errors: [{ layer: 'event_chain', code: 'invalid_bundle_scope', message: 'Proof bundle scope must be "company" or "commitment".' }],
      summary: { scope: String(bundle.scope ?? 'unknown'), companyId: bundle.company?.id || '', commitmentsChecked: 0, evidenceChecked: 0, eventsChecked: 0, checkpointsChecked: 0, merkleProofsChecked: 0 },
    };
  }

  const events = Array.isArray(bundle.events) ? bundle.events : [];
  const checkpoints = Array.isArray(bundle.checkpoints) ? bundle.checkpoints : [];
  const commitments = Array.isArray(bundle.commitments) ? bundle.commitments : [];
  const evidence = Array.isArray(bundle.evidence) ? bundle.evidence : [];
  const merkleProofs = bundle.merkleProofs && typeof bundle.merkleProofs === 'object' && !Array.isArray(bundle.merkleProofs) ? bundle.merkleProofs : {};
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
      errors: [{ layer: 'event_chain', code: 'bundle_limits_exceeded', message: 'Proof bundle exceeds maximum structural limits.' }],
      summary: { scope: bundle.scope, companyId: bundle.company?.id || '', commitmentsChecked: 0, evidenceChecked: 0, eventsChecked: 0, checkpointsChecked: 0, merkleProofsChecked: 0 },
    };
  }

  const opts = typeof options === 'string' ? { pinnedKeyFingerprint: options } : (options || {});
  const pinnedFp = String(opts.pinnedKeyFingerprint || '').trim().toLowerCase();
  const pinnedPem = String(opts.pinnedPublicKeyPem || '').trim();
  if (!pinnedFp && !pinnedPem) {
    errors.push({ layer: 'key_binding', code: 'missing_pinned_key', message: 'Out-of-band pinned tenant key fingerprint or public key PEM is required.' });
  }

  const pubPem = String(bundle.signingKey?.publicKeyPem || '').trim();
  const keyFp = await sha256Hex(pubPem);
  if (!pubPem || keyFp !== String(bundle.signingKey?.keyFingerprint || '').trim().toLowerCase()) {
    errors.push({ layer: 'key_binding', code: 'key_fingerprint_mismatch', message: 'Signing key fingerprint does not match publicKeyPem.' });
  }
  if (pinnedFp && keyFp.toLowerCase() !== pinnedFp) {
    errors.push({ layer: 'key_binding', code: 'untrusted_signing_key', message: 'Bundle signing key fingerprint does not match the pinned tenant key.' });
  }
  if (pinnedPem && (pubPem !== pinnedPem || keyFp !== (await sha256Hex(pinnedPem)))) {
    errors.push({ layer: 'key_binding', code: 'untrusted_signing_key', message: 'Bundle signing key does not match the pinned tenant public key.' });
  }

  if (bundle.scope === 'commitment' && (commitments.length === 0 || events.length === 0)) {
    errors.push({ layer: 'commitment_state', code: 'missing_commitments', message: 'Commitment proof bundle must include commitments and their proof events.' });
  }

  const eventById = new Map();
  const latestCommitmentEvent = new Map();
  const commitmentEventsBySubject = new Map();
  const commitmentIdSet = new Set(commitments.map((c) => c.id));
  const checkpointById = new Map(checkpoints.map((cp) => [cp.id, cp]));

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    eventById.set(ev.id, ev);

    if (ev.company_id !== bundle.company?.id) {
      errors.push({ layer: 'event_chain', code: 'company_mismatch', recordId: ev.id, message: 'Event company_id does not match bundle company.' });
    }
    if (bundle.scope === 'commitment' && (ev.subject_type !== 'commitment' || !commitmentIdSet.has(ev.subject_id))) {
      errors.push({ layer: 'event_chain', code: 'unexpected_bundle_event', recordId: ev.id, message: 'Commitment bundle contains event outside commitment scope.' });
    }
    if (ev.sequence_num === 1 && ev.prev_hash !== GENESIS_HASH) {
      errors.push({ layer: 'event_chain', code: 'genesis_prev_hash_mismatch', recordId: ev.id, message: 'Genesis event prev_hash mismatch.' });
    }
    if (bundle.scope === 'company') {
      if (ev.sequence_num !== i + 1) {
        errors.push({ layer: 'event_chain', code: 'sequence_gap', recordId: ev.id, message: 'Sequence gap detected in proof_events.' });
      }
      if (i > 0 && ev.prev_hash !== events[i - 1].event_hash) {
        errors.push({ layer: 'event_chain', code: 'prev_hash_mismatch', recordId: ev.id, message: 'Previous hash link broken.' });
      }
    } else if (i > 0 && ev.sequence_num === events[i - 1].sequence_num + 1 && ev.prev_hash !== events[i - 1].event_hash) {
      errors.push({ layer: 'event_chain', code: 'prev_hash_mismatch', recordId: ev.id, message: 'Adjacent previous hash link broken.' });
    }

    let parsedPayload = null;
    try {
      const p = JSON.parse(ev.canonical_payload);
      if (p && typeof p === 'object' && !Array.isArray(p)) parsedPayload = p;
    } catch {}

    if (!parsedPayload) {
      errors.push({ layer: 'event_chain', code: 'invalid_payload_json', recordId: ev.id, message: 'Invalid JSON in event canonical_payload.' });
    } else {
      const recomputedCanonical = canonicalJson(parsedPayload);
      const recomputedPayloadHash = await sha256Hex(recomputedCanonical);
      if (recomputedCanonical !== ev.canonical_payload || recomputedPayloadHash !== ev.payload_hash) {
        errors.push({ layer: 'event_chain', code: 'payload_hash_mismatch', recordId: ev.id, message: 'Event payload_hash does not match canonical payload.' });
      }
    }

    const recomputedEventHash = await sha256Hex(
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
      errors.push({ layer: 'event_chain', code: 'event_hash_mismatch', recordId: ev.id, message: 'Event hash does not match event metadata.' });
    }

    const cp = checkpointById.get(ev.checkpoint_id);
    const mp = merkleProofs[ev.id];
    if (!cp) {
      errors.push({ layer: 'checkpoint_signature', code: 'missing_event_checkpoint', recordId: ev.id, message: 'Missing checkpoint for proof event.' });
    } else if (!mp) {
      errors.push({ layer: 'merkle_proof', code: 'missing_merkle_proof', recordId: ev.id, message: 'Missing Merkle inclusion proof for event.' });
    } else if (
      mp.eventId !== ev.id ||
      mp.checkpointId !== cp.id ||
      mp.leafHash !== ev.event_hash ||
      !(await verifyMerkleInclusionProof(mp, cp.merkle_root))
    ) {
      errors.push({ layer: 'merkle_proof', code: 'invalid_merkle_proof', recordId: ev.id, message: 'Merkle inclusion proof verification failed.' });
    }

    if (ev.subject_type === 'commitment') {
      const list = commitmentEventsBySubject.get(ev.subject_id) || [];
      list.push(ev);
      commitmentEventsBySubject.set(ev.subject_id, list);
      const curr = latestCommitmentEvent.get(ev.subject_id);
      if (!curr || ev.sequence_num > curr.sequence_num) latestCommitmentEvent.set(ev.subject_id, ev);
    }
  }

  for (const cp of checkpoints) {
    if (cp.company_id !== bundle.company?.id) {
      errors.push({ layer: 'checkpoint_signature', code: 'checkpoint_company_mismatch', recordId: cp.id, message: 'Checkpoint company_id mismatch.' });
    }
    if (!pubPem || cp.public_key_pem.trim() !== pubPem) {
      errors.push({ layer: 'key_binding', code: 'checkpoint_key_mismatch', recordId: cp.id, message: 'Checkpoint public key does not match bundle signing key.' });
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
      errors.push({ layer: 'checkpoint_signature', code: 'invalid_ed25519_signature', recordId: cp.id, message: 'Ed25519 checkpoint signature invalid.' });
    }
    if (bundle.scope === 'company') {
      const slice = events.filter((ev) => ev.sequence_num >= cp.start_sequence && ev.sequence_num <= cp.end_sequence);
      const computedRoot = await computeMerkleRootFromHashes(slice.map((ev) => ev.event_hash));
      if (slice.length !== cp.event_count || computedRoot !== cp.merkle_root) {
        errors.push({ layer: 'merkle_proof', code: 'checkpoint_merkle_mismatch', recordId: cp.id, message: 'Checkpoint Merkle root mismatch.' });
      }
    }
  }

  for (const row of commitments) {
    const cmtEvents = (commitmentEventsBySubject.get(row.id) || []).sort((a, b) => a.sequence_num - b.sequence_num);
    const latestEv = latestCommitmentEvent.get(row.id);
    if (!latestEv || cmtEvents.length === 0) {
      errors.push({ layer: 'commitment_state', code: 'missing_proof_event', recordId: row.id, message: 'Commitment has no proof events in bundle.' });
      continue;
    }
    if (bundle.scope === 'commitment') {
      let prevSubjHash = GENESIS_HASH;
      for (let j = 0; j < cmtEvents.length; j++) {
        const subEv = cmtEvents[j];
        let subPayload = null;
        try { subPayload = JSON.parse(subEv.canonical_payload); } catch {}
        if (!subPayload || subPayload.commitment_event_count !== j + 1 || subPayload.commitment_prev_event_hash !== prevSubjHash) {
          errors.push({ layer: 'event_chain', code: 'commitment_event_omitted', recordId: row.id, message: 'Commitment proof bundle is missing one or more commitment events.' });
          break;
        }
        prevSubjHash = subEv.event_hash;
      }
      let headPayload = null;
      try { headPayload = JSON.parse(latestEv.canonical_payload); } catch {}
      if (!headPayload || headPayload.commitment_event_count !== cmtEvents.length) {
        errors.push({ layer: 'event_chain', code: 'commitment_event_omitted', recordId: row.id, message: 'Commitment bundle event count does not match signed head event count.' });
      }
    }
    if (row.latest_event_id !== latestEv.id || row.latest_event_hash !== latestEv.event_hash) {
      errors.push({ layer: 'commitment_state', code: 'latest_event_pointer_mismatch', recordId: row.id, message: 'Commitment latest_event pointer mismatch.' });
    }
    let payload = null;
    try { payload = JSON.parse(latestEv.canonical_payload); } catch {}
    const expectedStateHash = await sha256Hex(canonicalJson(commitmentStateSnapshot(row)));
    if (!payload || payload.state_hash !== expectedStateHash) {
      errors.push({ layer: 'commitment_state', code: 'commitment_state_mismatch', recordId: row.id, message: 'Commitment row contents do not match signed state_hash.' });
    }
  }

  for (const evRow of evidence) {
    const ev = evRow.proof_event_id ? eventById.get(evRow.proof_event_id) : undefined;
    if (!ev) {
      errors.push({ layer: 'evidence_state', code: 'missing_evidence_event', recordId: evRow.id, message: 'Evidence proof event missing.' });
      continue;
    }
    let payload = null;
    try { payload = JSON.parse(ev.canonical_payload); } catch {}
    const expectedEvidenceHash = await sha256Hex(canonicalJson(evidenceStateSnapshot(evRow)));
    if (!payload || payload.evidence_id !== evRow.id || payload.evidence_state_hash !== expectedEvidenceHash) {
      errors.push({ layer: 'evidence_state', code: 'evidence_state_mismatch', recordId: evRow.id, message: 'Evidence contents do not match signed evidence_state_hash.' });
    }
  }

  return {
    verified: errors.length === 0,
    errors,
    summary: {
      scope: bundle.scope,
      companyId: bundle.company?.id || '',
      commitmentsChecked: commitments.length,
      evidenceChecked: evidence.length,
      eventsChecked: events.length,
      checkpointsChecked: checkpoints.length,
      merkleProofsChecked: Object.keys(merkleProofs).length,
    },
  };
}

function renderResult(container, result) {
  container.replaceChildren();
  const box = document.createElement('div');
  box.className = 'status-card';

  const badge = document.createElement('span');
  badge.className = 'status-badge';
  badge.textContent = result.verified ? 'VERIFIED' : 'TAMPER OR INVALID PROOF';
  box.appendChild(badge);

  const heading = document.createElement('strong');
  heading.textContent = result.verified
    ? 'Cryptographic receipt verified offline'
    : 'Verification failed (' + result.errors.length + ' issue(s))';
  box.appendChild(heading);

  const summary = document.createElement('p');
  summary.textContent =
    'Company: ' + (result.summary.companyId || 'unknown') +
    ' · Commitments: ' + result.summary.commitmentsChecked +
    ' · Evidence: ' + result.summary.evidenceChecked +
    ' · Events: ' + result.summary.eventsChecked +
    ' · Checkpoints: ' + result.summary.checkpointsChecked +
    ' · Merkle proofs: ' + result.summary.merkleProofsChecked;
  box.appendChild(summary);

  if (!result.verified && result.errors.length > 0) {
    const ul = document.createElement('ul');
    for (const err of result.errors) {
      const li = document.createElement('li');
      li.textContent = '[' + err.layer + ':' + err.code + '] ' + err.message;
      ul.appendChild(li);
    }
    box.appendChild(ul);
  }
  container.appendChild(box);
}

if (typeof document !== 'undefined') {
  const initVerifierPage = () => {
    const form = document.getElementById('verify-form');
    const pinInput = document.getElementById('pinned-key');
    const fileInput = document.getElementById('bundle-file');
    const textarea = document.getElementById('bundle-json');
    const resultEl = document.getElementById('verify-result');
    if (!form || !textarea || !resultEl) return;

    const getPinOptions = () => {
      const rawPin = pinInput ? pinInput.value.trim() : '';
      if (!rawPin) return {};
      if (rawPin.includes('BEGIN PUBLIC KEY')) return { pinnedPublicKeyPem: rawPin };
      return { pinnedKeyFingerprint: rawPin };
    };

    const runVerification = async () => {
      const raw = textarea.value.trim();
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        const result = await verifyProofBundleInBrowser(parsed, getPinOptions());
        renderResult(resultEl, result);
      } catch (err) {
        renderResult(resultEl, {
          verified: false,
          errors: [{ layer: 'bundle', code: 'invalid_json', message: err instanceof Error ? err.message : 'Invalid JSON' }],
          summary: { scope: 'unknown', companyId: '', commitmentsChecked: 0, evidenceChecked: 0, eventsChecked: 0, checkpointsChecked: 0, merkleProofsChecked: 0 },
        });
      }
    };

    if (fileInput) {
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;
        textarea.value = await file.text();
        await runVerification();
      });
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void runVerification();
    });

  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initVerifierPage);
  } else {
    initVerifierPage();
  }
}
`;

export function renderAuditorPortalPageHtml(errorMessage?: string): string {
  const body = errorMessage
    ? `<article class="form-card">
<div class="status-card">
<span class="status-badge">ACCESS DENIED</span>
<strong>Auditor access unavailable</strong>
<p>${escapeInlineHtml(errorMessage)}</p>
</div>
</article>`
    : `<article class="form-card" id="auditor-root">
<p>Loading read-only auditor grant and verifying cryptographic proof ledger…</p>
</article>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex,nofollow" />
<title>Read-Only Auditor Portal · CipherSuite</title>
<link rel="stylesheet" href="/legal.css" />
</head>
<body>
<header class="site-header"><div class="site-header-inner">
<a class="site-brand" href="/"><img src="/favicon.svg?v=2" alt="" width="32" height="32" /><span>CipherSuite</span></a>
<nav class="site-nav" aria-label="Site">
<a href="/verify">Proof verifier</a>
<a href="/security">Security</a>
</nav>
</div></header>
<section class="page-hero"><div class="page-hero-inner">
<p class="eyebrow">Read-Only Auditor Portal</p>
<h1>Scoped Commitment Evidence &amp; Proof Status</h1>
<p class="lead">External read-only view scoped strictly to the authorized company, account, commitment, or date window. Every access is recorded in the tenant audit trail.</p>
</div></section>
<main class="form-main">
${body}
</main>
<footer class="site-footer"><div class="site-footer-inner">
<span>CipherSuite</span>
<span>Read-only cryptographic inspection · No write permissions granted</span>
</div></footer>
${errorMessage ? '' : '<script type="module" src="/auditor-portal.js"></script>'}
</body>
</html>`;
}

function escapeInlineHtml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const AUDITOR_PORTAL_SCRIPT_JS = `
import { verifyProofBundleInBrowser } from '/verify-proof.js';

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

async function loadAuditorPortal() {
  const root = document.getElementById('auditor-root');
  if (!root) return;

  const hashParams = new URLSearchParams(window.location.hash ? window.location.hash.slice(1) : '');
  let token = (hashParams.get('token') || '').trim();

  if (token) {
    try {
      window.history.replaceState(null, '', '/auditor');
    } catch {}
  }

  try {
    if (token) {
      const sessRes = await fetch('/api/auditor/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      if (!sessRes.ok) {
        const sessErr = await sessRes.json().catch(() => ({}));
        const card = el('div', '', 'status-card');
        card.appendChild(el('span', 'ACCESS DENIED', 'status-badge'));
        card.appendChild(el('strong', 'Auditor token rejected'));
        card.appendChild(el('p', sessErr.error || 'Invalid, expired, or revoked auditor token.'));
        root.replaceChildren(card);
        return;
      }
    }

    const res = await fetch('/api/auditor/portal');
    const data = await res.json();
    if (!res.ok) {
      const card = el('div', '', 'status-card');
      card.appendChild(el('span', 'ACCESS DENIED', 'status-badge'));
      card.appendChild(el('strong', 'Auditor token rejected'));
      card.appendChild(el('p', data.error || 'Invalid, expired, or revoked auditor token.'));
      root.replaceChildren(card);
      return;
    }

    const container = el('div');

    const headerCard = el('div', '', 'status-card');
    headerCard.appendChild(el('span', 'READ-ONLY SCOPE: ' + String(data.grant.scope.type).toUpperCase(), 'status-badge'));
    headerCard.appendChild(el('strong', data.company.name + ' (' + data.company.id + ')'));
    headerCard.appendChild(el('p', 'Granted to ' + data.grant.auditorEmail + ' · Expires ' + data.grant.expiresAt));
    container.appendChild(headerCard);

    const proofCard = el('div', '', 'status-card');
    const proofBadge = el('span', 'UNVERIFIED — PIN REQUIRED', 'status-badge');
    const proofTitle = el('strong', 'Enter the out-of-band tenant key fingerprint from your company contact to verify in browser');
    const proofMeta = el('p', 'Commitments in scope: ' + data.commitments.length + ' · Evidence artifacts: ' + data.evidence.length + ' · Proof events: ' + data.proofEvents.length);
    proofCard.appendChild(proofBadge);
    proofCard.appendChild(proofTitle);
    proofCard.appendChild(proofMeta);

    const pinRow = el('div', '', 'field-row');
    const pinInput = document.createElement('input');
    pinInput.type = 'text';
    pinInput.placeholder = '64-character SHA-256 fingerprint or PEM public key';
    pinInput.setAttribute('aria-label', 'Pinned tenant key fingerprint');
    const pinButton = document.createElement('button');
    pinButton.type = 'button';
    pinButton.textContent = 'Confirm & verify bundle';
    pinButton.addEventListener('click', async () => {
      const pinVal = (pinInput.value || '').trim();
      if (!pinVal || !data.proofBundle) {
        proofBadge.textContent = 'MISSING PIN';
        proofTitle.textContent = 'Out-of-band pinned tenant key fingerprint is required before verification';
        return;
      }
      const opts = pinVal.includes('BEGIN PUBLIC KEY')
        ? { pinnedPublicKeyPem: pinVal }
        : { pinnedKeyFingerprint: pinVal };
      const clientVerified = await verifyProofBundleInBrowser(data.proofBundle, opts);
      proofBadge.textContent = clientVerified.verified ? 'PROOF VERIFIED' : 'VERIFICATION FAILED';
      proofTitle.textContent = clientVerified.verified
        ? 'Hash chain, Merkle root, and Ed25519 checkpoint verified in browser against confirmed pin'
        : (clientVerified.errors.map((e) => e.message).join(' ') || 'Proof ledger verification failure');
    });
    pinRow.appendChild(pinInput);
    pinRow.appendChild(pinButton);
    proofCard.appendChild(pinRow);
    container.appendChild(proofCard);

    const listTitle = el('h2', 'Authorized commitments (' + data.commitments.length + ')');
    container.appendChild(listTitle);

    if (data.commitments.length === 0) {
      container.appendChild(el('p', 'No commitments fall inside this grant scope.'));
    } else {
      for (const c of data.commitments) {
        const card = el('div', '', 'status-card');
        card.appendChild(el('span', String(c.status).toUpperCase(), 'status-badge'));
        card.appendChild(el('strong', c.title + ' (' + c.id + ')'));
        card.appendChild(el('p', 'Account: ' + (c.account_name || c.promised_to_name) + ' · Owner: ' + c.owner_name + ' · Due: ' + c.due_date));
        card.appendChild(el('p', c.promise_statement || ''));
        card.appendChild(el('p', 'Latest event hash: ' + (c.latest_event_hash || 'n/a')));
        container.appendChild(card);
      }
    }

    root.replaceChildren(container);
  } catch (err) {
    root.replaceChildren(el('p', err instanceof Error ? err.message : 'Unable to load auditor portal.'));
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { void loadAuditorPortal(); });
} else {
  void loadAuditorPortal();
}
`;
