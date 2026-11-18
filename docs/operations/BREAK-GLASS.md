# Break-Glass Emergency Access Procedure

This document defines the time-bounded emergency ("break-glass") procedure for CipherSuite infrastructure and tenant administration.

## 1. When Break-Glass Access Is Permitted
Break-glass access may be used **only** during active P1 incidents where standard authenticated workflows are unavailable:
- Total lockout of all workspace `admin` accounts due to lost authenticator devices or broken IdP configuration.
- Active security containment requiring immediate session invalidation, agent revocation, or IP blocking.
- Database corruption or emergency Litestream restore recovery on the host VM.

Break-glass access must **never** be used for routine support, feature debugging, or reading customer plaintext records.

## 2. Hard Time Limits
- **Maximum session window:** **60 minutes** per authorization.
- **Renewal:** Requires a fresh written incident ticket entry and a second operator confirmation.
- **Automatic cleanup:** All temporary credentials, IAP firewall exceptions, and issued recovery tokens must be revoked immediately upon incident mitigation.

## 3. Mandatory Steps During Activation
1. **Open an incident record** noting operator identity, start UTC timestamp, justification, and affected component or `company_id`.
2. **Connect strictly via Google Cloud IAP** (`gcloud compute ssh ciphersuite-prod --zone australia-southeast1-a --tunnel-through-iap`). Public SSH remains disabled.
3. **Preserve forensic evidence** before modifying state:
   - Export active `audit_logs` and `proof_events` checkpoints.
   - If BYOK is enabled for an affected tenant, note that operator break-glass access **cannot decrypt** `v1:byok:` browser-encrypted fields because customer private keys are never stored on the server.
4. **Execute least-privilege remediation**:
   - To contain a compromised AI agent: set `status = 'revoked'` via admin API or database update and append an `audit_logs` record (`action = 'break_glass_agent_revocation'`).
   - To recover a locked admin with TOTP enabled: require verified out-of-band identity proof, clear `totp_enabled = 0, totp_secret_encrypted = ''`, invalidate all active sessions in `sessions`, and require immediate re-enrollment.
   - To revoke an external auditor portal link: call `POST /api/auditor/grants/:id/revoke` (sets `revoked_at` immediately).

## 4. Mandatory Audit Logging & Post-Incident Actions
Every break-glass intervention must leave an immutable record:
1. Ensure `audit_logs` contains an explicit `break_glass_*` entry with operator name, UTC timestamp, scope, and reason.
2. Invalidate all sessions created during the break-glass window.
3. Run `node scripts/verify-proof.mjs` on exported tenant bundles to confirm ledger integrity was preserved.
4. Rotate any touched secrets (`ENCRYPTION_KEY`, `AI_SEAL_SECRET`, `PROOF_SIGNING_MASTER_KEY`, or OAuth client secrets) in Google Cloud Secret Manager within 24 hours.
5. Publish an internal post-incident review within 48 hours.
