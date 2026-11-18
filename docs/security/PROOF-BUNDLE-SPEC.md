# CipherSuite proof bundle verification spec

Version: `ciphersuite-proof-bundle-v1`

This document defines what a CipherSuite proof bundle contains, how it is verified, and what verification does **not** prove. It is the format an external auditor or developer can inspect without trusting CipherSuite's database.

## Trust model

A bundle is a signed assertion by a company signing key:

- The bundle contains the company's Ed25519 public key and its SHA-256 fingerprint.
- The verifier must receive the fingerprint or public key through a separate, trusted channel. A key discovered from the same server or bundle is not a trust source.
- The verifier checks the key fingerprint, every event hash, every payload hash, every commitment and evidence state hash, every Merkle inclusion proof, and every Ed25519 checkpoint signature.
- If the verifier has no pinned key, the result is `missing_pinned_key`. If the pin does not match, the result is `untrusted_signing_key`.
- The browser pin is stored in `localStorage`; it is only as trustworthy as that browser profile. For high-assurance verification, compare the fingerprint out of band.

The bundle does **not** prove:

- that a promise was true or fair;
- that a person actually held the role recorded in the event;
- that the record is legally admissible;
- that a signature is a qualified electronic signature;
- that a company exported every record if the verifier only receives a commitment-scoped bundle.

It proves that the exported record is internally consistent, was signed by the key matching the pinned fingerprint, and has not changed since the signed checkpoint.

## Bundle shape

```json
{
  "bundleVersion": "ciphersuite-proof-bundle-v1",
  "scope": "company",
  "exportedAt": "2026-11-18T08:00:00.000Z",
  "company": { "id": "comp-...", "name": "..." },
  "signingKey": {
    "keyId": "tkey-...",
    "algorithm": "Ed25519",
    "publicKeyPem": "-----BEGIN PUBLIC KEY-----...",
    "keyFingerprint": "<sha256 hex of publicKeyPem.trim()>"
  },
  "commitments": [],
  "evidence": [],
  "events": [],
  "checkpoints": [],
  "merkleProofs": {}
}
```

`scope` is `company` or `commitment`. A commitment bundle contains only that commitment, its evidence, the events whose subject is that commitment, and the checkpoints covering those events.

## Canonical JSON

Every hash is SHA-256 over a canonical JSON string:

- object keys sorted lexicographically;
- no whitespace;
- `null`, booleans, numbers, strings, arrays, and objects serialized deterministically;
- `undefined`, functions, and symbols omitted;
- non-finite numbers become `null`;
- negative zero becomes `0`;
- strings JSON-escaped.

The verifier recomputes `canonicalJson(JSON.parse(event.canonical_payload))` and requires it to equal `event.canonical_payload` exactly.

## Event hash

For each event:

```
payload_hash = sha256(canonicalJson(payload))

event_hash = sha256(canonicalJson({
  actor_name,
  actor_role,
  actor_user_id,
  company_id,
  created_at,
  event_type,
  payload_hash,
  prev_hash,
  sequence_num,
  subject_id,
  subject_type
}))
```

Rules:

- Sequence 1 must have `prev_hash = "000...000"` (64 zeros).
- In a company bundle, `sequence_num` must be continuous from 1, and each event's `prev_hash` must equal the previous event's `event_hash`.
- In a commitment bundle, adjacent commitment events must link by `prev_hash` when their sequence numbers are adjacent.
- `company_id` must match the bundle company.
- A commitment bundle must not contain an event outside the commitment scope.

## Payload state binding

A commitment event payload binds the current commitment state:

```
state_hash = sha256(canonicalJson(commitmentStateSnapshot))
```

The snapshot includes the commitment's business fields, status, links, reasons, encrypted payload, and timestamps, but not the `latest_event_id` or `latest_event_hash` pointers. The verifier recomputes the hash and compares it to `payload.state_hash`. A mismatch is `commitment_state_mismatch`.

An evidence event payload binds the evidence state:

```
evidence_state_hash = sha256(canonicalJson(evidenceStateSnapshot))
```

The verifier requires `payload.evidence_id` to match the evidence row and recomputes `evidence_state_hash`. A mismatch is `evidence_state_mismatch`.

For commitment-scoped bundles, the payload also carries:

- `commitment_event_count`: the number of events for this commitment;
- `commitment_prev_event_hash`: the previous commitment event hash, starting at 64 zeros.

The verifier checks consecutive counts and hashes. A gap is `commitment_event_omitted`.

## Checkpoints and Merkle proofs

A checkpoint covers an inclusive event sequence range:

```
checkpoint_message = canonicalJson({
  checkpoint_date,
  company_id,
  end_sequence,
  event_count,
  first_event_hash,
  id,
  key_id,
  last_event_hash,
  merkle_root,
  start_sequence
})

signature = Ed25519(private_key, checkpoint_message)
```

`public_key_pem` in the checkpoint must equal the bundle signing key. The verifier checks the signature and, for a company bundle, recomputes the Merkle root from the covered event hashes.

The Merkle tree:

- leaves are `event_hash` values in sequence order;
- a lone node is duplicated to pair with itself;
- parent = `sha256(left + ":" + right)`;
- the tree is built level by level until one root remains.

An inclusion proof contains the leaf hash, index, total leaves, root, and sibling steps. A one-event checkpoint has zero steps. The verifier checks every step, the final root, and that the proof's `merkleRoot` equals the checkpoint's `merkle_root`.

## Verification order and failure codes

1. `invalid_bundle_version` — missing or unsupported `bundleVersion`.
2. `invalid_bundle_scope` — scope is not `company` or `commitment`.
3. `bundle_limits_exceeded` — structural limits exceeded.
4. `missing_pinned_key` — no fingerprint or public key supplied.
5. `key_fingerprint_mismatch` — bundle fingerprint does not match its public key.
6. `untrusted_signing_key` — pinned key does not match.
7. `missing_commitments` — commitment scope with no commitments or events.
8. Per event: `company_mismatch`, `unexpected_bundle_event`, `genesis_prev_hash_mismatch`, `sequence_gap`, `prev_hash_mismatch`, `invalid_payload_json`, `payload_hash_mismatch`, `event_hash_mismatch`.
9. Per event: `missing_event_checkpoint`, `missing_merkle_proof`, `invalid_merkle_proof`.
10. Per checkpoint: `checkpoint_company_mismatch`, `checkpoint_key_mismatch`, `invalid_ed25519_signature`, `checkpoint_merkle_mismatch`.
11. Per commitment: `missing_proof_event`, `commitment_event_omitted`, `latest_event_pointer_mismatch`, `commitment_state_mismatch`.
12. Per evidence: `missing_evidence_event`, `evidence_state_mismatch`.

A bundle is verified only when the error list is empty. Warnings are not used; any error fails the bundle.

## Limits

- Maximum events: 5,000.
- Maximum checkpoints: 366.
- Maximum commitments: 1,000.
- Maximum evidence items: 5,000.
- Maximum Merkle leaves: 65,536.
- Maximum Merkle depth: 16.

The verifier rejects a bundle that exceeds these limits before checking hashes.

## Key rotation and revocation

A bundle is verified against the key that signed its checkpoints. If a company rotates its proof signing key, old bundles remain verifiable with the old public key and fingerprint. A verifier must know which key applies; do not silently accept the newest discovered key.

Grant revocation is separate from proof verification. Revoking an auditor grant stops future portal access; it does not invalidate a bundle the auditor already downloaded. Treat downloaded bundles as evidence with their own retention and access rules.

## Published sample

`public/demo-proof-bundle.json` is a public sample signed with a demo key. It exists to show the full verification loop in the browser. The sample key is published with the bundle and is **not** a customer trust anchor. The sample verifies only because the page supplies its published fingerprint; a real audit must compare the fingerprint out of band.

## What a verifier must not do

- Do not trust a public key fetched from the same server as the bundle.
- Do not accept a bundle with any verification error.
- Do not treat a green browser result as legal advice or proof that the underlying promise was true.
- Do not claim an auditor accepted the format until an auditor has reviewed it.
