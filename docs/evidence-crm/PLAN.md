# CipherSuite Evidence-Native CRM — Implementation Plan

## 1. Product Goal & Architecture

CipherSuite's next layer turns the CRM from a mutable record system into an **evidence-native CRM**: every customer commitment, approval, invoice, payment, and AI action carries a cryptographic receipt that a customer or auditor can verify independently without trusting the platform operator.

The end-to-end Deal-to-Cash trace connects:

```text
sales promise → project task → approval → invoice → payment → support outcome
```

All existing security controls, `company_id` tenant isolation boundaries, authentication flows, invoice PKI signatures, AI execution approval gates, and automated tests are preserved. Every new product surface is gated by explicit environment feature flags:

- `EVIDENCE_CRM_ENABLED` (Phase 1 — Commitment Ledger & Offline Proof Verification)
- `AUDITOR_PORTAL_ENABLED` (Phase 2 — Time-Bound, Read-Only Scoped Auditor Portal)
- `AI_RECEIPTS_ENABLED` (Phase 3 — Signed AI Policy Snapshots, Tool Proof Events & Pause Fail-Closed)
- `BYOK_ENABLED` (Phase 4 — Per-Tenant Operator-Blind Field Encryption via Browser WebCrypto)

---

## 2. Conflicts Identified with Existing Tenant / Auth / AI / Invoicing Code

| Area | Existing Behaviour | Potential Conflict | Resolution |
| --- | --- | --- | --- |
| **AI Proof Receipts** | `server/execution/proofGenerator.ts` seals `ai_proof_receipts` with HMAC-SHA256 (`AI_SEAL_SECRET`) and `server/execution/securitySchema.ts` installs SQLite `BEFORE UPDATE`/`BEFORE DELETE` abort triggers (`ai_proof_no_update`, `ai_proof_no_delete`). | HMAC-SHA256 requires the server's secret key (`AI_SEAL_SECRET`), so a customer cannot verify receipts offline. | Keep `ai_proof_receipts` and its immutability triggers intact so `server/executionSecurity.test.ts` remains green. Introduce per-tenant asymmetric `Ed25519` keys in `tenant_keys` and append-only `proof_events` + signed `proof_checkpoints` verifiable offline using only `public_key_pem`. |
| **Invoicing Audit Chain** | `server/invoicing/auditTrail.ts` maintains a per-invoice SHA-256 chain (`fin_invoice_audit_logs`) and `server/invoicing/cryptoSigner.ts` signs invoices with RSA-SHA256. | Duplicating invoice audit logic could diverge from `server/invoicing.test.ts`. | Keep invoicing audit and RSA signatures untouched; link `commitments.invoice_id` to `fin_invoices.id` and surface the invoice's `signature_digest`, `signed_pdf_hash`, and `fin_payment_transactions` inside the Deal-to-Cash trace and commitment evidence. |
| **Strict CSP & Origin CSRF** | `server/security.ts` enforces `script-src 'self'`, `script-src-attr 'none'`, `object-src 'none'`, `frame-ancestors 'none'`; `server/app.ts` rejects cross-origin `POST`/`PUT`/`PATCH`/`DELETE` calls to `/api`. | Inline `<script>` tags or `onclick=` handlers on a public `/verify` page would violate `CSP_STRICT=1`. | Serve `/verify` with external same-origin script `/verify-proof.js` (and Astryx SPA route `/verify` in `src/App.tsx`), zero inline scripts/event attributes, performing SHA-256 + Ed25519 verification via `window.crypto.subtle`. |
| **Production Demo Tenant Guard** | `server/app.ts` `loadSession` and `/api/auth/login` reject `comp-meridian` and `comp-nordic` when `NODE_ENV === 'production'`. | Public verification or auditor routes must never accidentally expose demo companies in production or leak tenant data across companies. | Scope every internal API to `req.auth!.company.id` (rejecting mismatched `:companyId` path params with `403`), and make `/verify` verify user-supplied proof bundles client-side without querying tenant DB rows. |
| **Dual AI Execution Engines** | Both `server/execution/engine.ts` (`ai_execution_plans`) and `server/agentesMcpService.ts` (`agentes_agents`, `agentes_approvals`) execute AI plans/tools. | Integrating only one engine would leave the other un-receipted or allow paused agents to bypass proof/fail-closed gates. | Phase 1 adds `commitments.ai_execution_id` linking to `ai_execution_plans` and reads both `ai_proof_receipts` and `agentes_approvals` in the Deal-to-Cash trace. Phase 3 instruments both engines with signed policy snapshots, `proof_events`, and pause/revocation fail-closed checks. |
| **Astryx Design System Rules** | `AGENTS.md` prohibits raw `<div>`/`<span>` wrappers, `style={{}}`, and arbitrary hex/px values in new UI surfaces. | Building custom Tailwind `<div>` layouts violates Astryx rules. | Use Astryx layout and input components (`AppShell`, `TopNav`, `Layout`, `VStack`, `HStack`, `Grid`, `Card`, `Section`, `Heading`, `Text`, `Button`, `Badge`, `Divider`, `List`, `ListItem`, `TextInput`, `Selector`, `TextArea`, `Banner`) exclusively in all new UI components. |

---

## 3. SQLite Schema & Migrations (`server/evidence/evidenceSchema.ts`)

Invoked idempotently from `initializeSchema(db)` in `server/db.ts`. Every table carries `id TEXT PRIMARY KEY`, `company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE`, `created_at TEXT NOT NULL`, and `(company_id, created_at)` + lookup indexes.

1. **`commitments`**
   - Columns: `id`, `company_id`, `title`, `promise_statement`, `promised_by_user_id`, `promised_by_name`, `promised_to_name`, `promised_to_email`, `owner_user_id`, `owner_name`, `due_date`, `status` (`promised`, `in_progress`, `kept`, `late`, `broken`, `waived`, `disputed`), `account_name`, `contact_id`, `deal_id`, `project_id`, `task_id`, `invoice_id`, `ticket_id`, `ai_execution_id`, `waived_reason`, `disputed_reason`, `latest_event_id`, `latest_event_hash`, `encrypted_payload`, `updated_at`, `created_at`.
   - Indexes: `(company_id, created_at)`, `(company_id, status, due_date)`, `(company_id, account_name)`, `(company_id, deal_id)`, `(company_id, invoice_id)`.

2. **`commitment_evidence`**
   - Columns: `id`, `company_id`, `commitment_id` (FK `commitments(id) ON DELETE CASCADE`), `evidence_type` (`document`, `message`, `approval`, `delivery_note`, `payment`), `title`, `summary`, `source_table`, `source_record_id`, `content_hash`, `recorded_by_user_id`, `recorded_by_name`, `proof_event_id`, `created_at`.
   - Indexes: `(company_id, created_at)`, `(company_id, commitment_id, created_at)`.

3. **`proof_events`**
   - Columns: `id`, `company_id`, `sequence_num`, `event_type`, `subject_type`, `subject_id`, `actor_user_id`, `actor_name`, `actor_role`, `canonical_payload`, `payload_hash`, `prev_hash`, `event_hash`, `checkpoint_id`, `created_at`.
   - Constraints & Indexes: `UNIQUE(company_id, sequence_num)`, `UNIQUE(company_id, event_hash)`, `(company_id, created_at)`, `(company_id, sequence_num)`, `(company_id, subject_type, subject_id, sequence_num)`, `(company_id, checkpoint_id)`.

4. **`proof_checkpoints`**
   - Columns: `id`, `company_id`, `checkpoint_date`, `start_sequence`, `end_sequence`, `event_count`, `first_event_hash`, `last_event_hash`, `merkle_root`, `key_id`, `public_key_pem`, `signature`, `created_at`.
   - Indexes: `(company_id, created_at)`, `(company_id, checkpoint_date, end_sequence)`.

5. **`auditor_grants`**
   - Columns: `id`, `company_id`, `auditor_email`, `scope_json`, `token_hash` (`UNIQUE`), `granted_by_user_id`, `expires_at`, `revoked_at`, `created_at`.
   - Indexes: `(company_id, created_at)`, `(token_hash)`.

6. **`tenant_keys`**
   - Columns: `id`, `company_id`, `key_purpose` (`proof_signing_ed25519`, `byok_encryption_x25519`, `byok_encryption_rsa`, `byok_wrapped_dek`), `algorithm`, `public_key_pem`, `encrypted_private_key`, `wrapped_dek`, `key_fingerprint`, `status` (`active`, `rotated`, `revoked`), `rotated_at`, `created_at`.
   - Indexes: `(company_id, created_at)`, `(company_id, key_purpose, status)`.

---

## 4. Phased Delivery Roadmap

### Phase 1 — Commitment Ledger (Current Scope)

**Backend Files:**
- `server/evidence/evidenceSchema.ts` — Idempotent creation of all 6 tables and indexes.
- `server/evidence/proofEngine.ts` — RFC 8785 canonical JSON, per-company `Ed25519` key generation/encryption (`tenant_keys`), SHA-256 hash chain (`proof_events`), binary SHA-256 Merkle tree & inclusion proofs (`proof_checkpoints`), full DB tamper verification (`verifyCompanyProofChain`), and portable bundle export/verification (`exportProofBundle`, `verifyProofBundle`).
- `server/evidence/commitmentEngine.ts` — Tenant-validated commitment CRUD, lifecycle transitions (`promised`, `in_progress`, `kept`, `late`, `broken`, `waived`, `disputed`), evidence attachment, 6-stage Deal-to-Cash trace builder, and demo seed helper (`seedDemoCommitments`).
- `server/evidence/evidenceRoutes.ts` — Express routes gated by `EVIDENCE_CRM_ENABLED`, `requireAuth`, `requireModule('crm')`, `requireManagerOrAdmin`, and strict `:companyId` matching, plus CSP-compliant public `/verify` + `/verify-proof.js`.
- `server/db.ts` — Call `ensureEvidenceSchema(db)` from `initializeSchema(db)`.
- `server/seed.ts` — Call `seedDemoCommitments(db)` from `seedDemoData(db)`.
- `server/app.ts` — Expose feature flags (`CreateAppOptions` + `/api/auth/config` + `/api/evidence/config`) and register `registerEvidenceRoutes`.
- `scripts/verify-proof.mjs` — Zero-dependency Node `crypto` CLI verifier (`verifyBundleObject` + CLI exit status 0/1).

**Routes Added in Phase 1:**
- `GET /api/evidence/config`
- `GET /api/commitments`
- `POST /api/commitments`
- `GET /api/commitments/:id`
- `PUT /api/commitments/:id`
- `PATCH /api/commitments/:id/status`
- `POST /api/commitments/:id/evidence`
- `POST /api/commitments/:id/waive`
- `POST /api/commitments/:id/dispute`
- `GET /api/commitments/:id/bundle`
- `GET /api/proof/:companyId/checkpoints`
- `GET /api/proof/:companyId/events/:eventId`
- `GET /api/proof/:companyId/verify`
- `GET /api/proof/:companyId/bundle`
- `POST /api/proof/verify-bundle`
- `GET /verify` & `GET /verify-proof.js`

**Frontend Files:**
- `src/types/evidence.ts` — TypeScript contracts for commitments, evidence, proof events, checkpoints, Merkle proofs, Deal-to-Cash trace, and proof bundles.
- `src/utils/proofVerifier.ts` — Browser WebCrypto (`crypto.subtle`) canonical JSON + SHA-256 + Ed25519 + Merkle proof verifier.
- `src/components/CommitmentsSection.tsx` — Astryx UI for account/company Commitments list, creation form, lifecycle actions, evidence attachment, 6-stage Deal-to-Cash trace, and proof verification/bundle download.
- `src/components/ProofVerifierPage.tsx` — Astryx UI for `/verify` public offline proof bundle verification.
- `src/components/SalesCrmView.tsx` — Add `Commitments` tab at Sales/CRM module level and inside the Account/Deal detail drawer.
- `src/App.tsx` — Route `/verify` to `<ProofVerifierPage />`.

**Phase 1 Tests (`server/evidenceCrm.test.ts` + `server/tenantIsolation.test.ts`):**
- Existing DB migration with real rows preserves data and adds all 6 tables + indexes.
- Commitment create, status transitions, evidence attachment, waive (manager/admin gate), dispute, and 6-stage Deal-to-Cash trace.
- Cross-tenant reads/writes/links/proof lookups fail closed (`403`/`404`).
- Tampering with any `commitments`, `commitment_evidence`, `proof_events`, or `proof_checkpoints` row makes `GET /api/proof/:companyId/verify` fail.
- Merkle inclusion proof and Ed25519 checkpoint verification passes on valid bundles and fails on altered bundles in both `verifyProofBundleInBrowser` and `scripts/verify-proof.mjs`.
- Feature flag `EVIDENCE_CRM_ENABLED=0` disables commitment/proof endpoints (`503`).

---

### Phase 2 — Auditor Portal (`AUDITOR_PORTAL_ENABLED`)

- **Backend**: `server/evidence/auditorService.ts` + routes in `server/evidence/evidenceRoutes.ts`.
- **Tables used**: `auditor_grants`, `audit_logs`, `commitments`, `commitment_evidence`, `proof_events`, `proof_checkpoints`.
- **Routes**:
  - `POST /api/auditor/grants` (admin/manager, generates random token, stores SHA-256 `token_hash` + `scope_json` + `expires_at`, returns one-time `/auditor/:token` URL).
  - `GET /api/auditor/grants` (admin/manager, lists company grants without raw token).
  - `POST /api/auditor/grants/:id/revoke` (admin/manager, sets `revoked_at` immediately).
  - `GET /api/auditor/portal/:token` (public token-authenticated read-only JSON scoped to `company`, `account`, `commitment`, or `date_range`; logs every access in `audit_logs` and rejects expired/revoked tokens with `403`).
  - `GET /auditor/:token` (read-only Astryx UI showing only granted records and verification status, with zero workspace settings, user lists, or write controls).
- **Tests**: Scope enforcement (company/account/commitment/date range), immediate revocation, expiry rejection, audit log entry per access, and zero cross-tenant or out-of-scope leakage.

---

### Phase 3 — AI Accountability (`AI_RECEIPTS_ENABLED`)

- **Backend**: Extend `server/execution/policyGate.ts`, `server/execution/engine.ts`, `server/execution/proofGenerator.ts`, and `server/agentesMcpService.ts`.
- **Capabilities**:
  - Sign an immutable policy snapshot (`user`, `company`, `role`, `allowedModules`, `toolNames`, `limits`, `issuedAt`, `ed25519` or HMAC + `proof_events` record) on every AI plan and MCP approval request.
  - Emit a `proof_events` record for every AI plan, tool call, approval decision, and state mutation.
  - Mandatory human approval gate for all AI/MCP writes; pausing or revoking an agent or user permissions makes queued approvals fail closed (`403`/`409`).
  - Deterministic execution path remains fully functional without any external AI API or paid provider (optional local Ollama remains opt-in).
- **Frontend**: Add a `"Proof"` tab on `src/components/ExecutionReceiptCard.tsx` showing proposed plan, signed policy snapshot, human approver, executed tool calls, pre/post diffs, and proof verification status.
- **Tests**: Signed policy snapshot verification, proof event per tool call, mandatory approval for writes, paused agent fail-closed on queued approvals, deterministic execution with no model configured.

---

### Phase 4 — Operator-Blind / BYOK Mode (`BYOK_ENABLED`)

- **Backend**: `server/evidence/byokService.ts` + routes `POST /api/byok/keys`, `GET /api/byok/keys`, `POST /api/byok/rotate` using `tenant_keys`.
- **Client WebCrypto (`src/utils/byokCrypto.ts`)**:
  - Per-tenant X25519 or RSA-OAEP public key generated in the browser; customer exports and holds the private key (`PKCS#8` JWK/PEM). Server stores only `public_key_pem`, `key_fingerprint`, and wrapped data-encryption keys (`wrapped_dek`).
  - Selected sensitive fields (specifically `commitments.promise_statement` and `commitment_evidence.summary` stored in `commitments.encrypted_payload` when BYOK is active) are encrypted in the browser via `AES-256-GCM` before upload, storing `{ ciphertext, iv, keyId, alg }` while clearing plaintext fields.
  - Clear UI/documentation disclosures stating exactly which fields are client-encrypted and which relational metadata fields (`company_id`, `status`, `due_date`, `account_name`, `created_at`, linked IDs, hashes) remain readable on the server. No "zero-knowledge" claims.
- **Tests**: Verify encrypted payload round-trip in browser WebCrypto flow, key rotation/export metadata, and confirm plaintext sensitive string never appears in SQLite DB rows, server logs, or SQLite backup snapshots.

---

### Phase 5 — Free Security & Operations Hardening

- **Admin TOTP**: `server/auth/totp.ts` implementing RFC 6238 TOTP (`node:crypto` HMAC-SHA1, encrypted secret storage via existing `AES-256-GCM` vault helper, backup/enrollment flow for admin accounts).
- **Host & Monitoring Hardening**:
  - Update `deploy/gcp/scripts/harden-host.sh` with free/open-source CrowdSec + fail2ban setup instructions/configuration for SSH/Caddy.
  - Add Uptime Kuma Compose optional profile / existing GCP uptime check documentation for `/healthz` and `/api/proof/:companyId/verify`.
- **Control Map & Break-Glass Runbook**:
  - `docs/security/CONTROL-MAP.md` mapping implemented, tested controls to NIST 800-53 / CIS Controls v8 without claiming ISO 27001 or SOC 2 certification.
  - `docs/operations/BREAK-GLASS.md` documenting time-bounded emergency break-glass access with mandatory audit trail entries and credential rotation.
  - Execute post-migration SQLite backup & `PRAGMA integrity_check` restore drill and update `docs/SOFTWARE-AND-DATA.md`, `README.md`, and `server/authPages.ts` with strictly verified claims only.
