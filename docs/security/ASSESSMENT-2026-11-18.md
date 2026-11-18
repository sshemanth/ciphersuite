# Internal baseline security assessment

- **Target:** `https://ciphersuite.software` (Cloudflare edge → Caddy → CipherSuite on GCP, `australia-southeast1-a`)
- **Date:** 18 November 2026
- **Source:** working tree at assessment time; deployed image built on the VM
- **Status:** internal baseline, **not** an independent penetration test. It does not replace a scoped third-party assessment.

## Scope and method

- Automated regression suite: 226 tests, including `server/tenantIsolation.test.ts` and `server/securityAuditRemediation.test.ts`.
- OWASP ZAP baseline against the origin (bypassing Cloudflare) with a 2-minute spider.
- `testssl.sh` against the public Cloudflare edge.
- Manual review of authentication, tenant scoping, invoice portal, webhook producer authentication, and AI approval paths from the source audit.
- Deployment review: Cloudflare proxy/WAF, firewall rules, container isolation, backups, and secret handling.

Out of scope: Cloudflare WAF bypass testing, host/kernel exploitation, payment-provider internals, identity-provider internals, AI-provider internals, social engineering, and load/DoS testing.

## Results

### ZAP baseline (origin)

- **0 failures**, 6 warnings, 62 passing checks.
- Passing checks include CSP, HSTS, anti-clickjacking, HttpOnly/Secure cookies, no vulnerable JS libraries, no obvious XSS/redirect/parameter-override issues.
- Warnings:
  - `Re-examine Cache-control Directives` on `/.well-known/security.txt`.
  - `Non-Storable Content` on the SPA shell and favicon.
  - `Timestamp Disclosure - Unix` in the hashed JS bundle.
  - `Modern Web Application` (informational).
  - `Sub Resource Integrity Attribute Missing` on hashed Vite assets.
  - `Cross-Origin-Embedder-Policy Header Missing or Invalid`.

### TLS (`testssl.sh`, public edge)

- Certificate: Let's Encrypt, CN `ciphersuite.software`, valid 2026-11-18 to 2027-02-16.
- TLS 1.2 and TLS 1.3 are offered; SSLv2, SSLv3, TLS 1.0, and TLS 1.1 are **not** offered.
- Overall grade: **A+** after the Cloudflare minimum TLS version was set to 1.2.
- POODLE, LOGJAM, and LUCKY13 checks pass; LUCKY13 is not vulnerable.
- OCSP stapling is not offered (minor).
- HSTS is served at the origin as `max-age=15552000` without `includeSubDomains` or `preload`; `X-Content-Type-Options: nosniff` is present.

### Application controls

- Verification, password reset, session revocation, passkey RP-ID binding, OAuth state/ID-token verification, webhook producer authentication, import tenant binding, portal revocation, provider-verified settlement, finance role gates, and approval rechecks are implemented with regression coverage.
- One mailbox can belong to one workspace; legacy duplicates fail closed.
- AI writes require approval, and queued approvals re-check the agent's current status and allowlist.

## Findings

| Severity | Finding | Recommendation |
|---|---|---|
| ~~Medium~~ Resolved | TLS 1.0/1.1 were enabled at the edge | Minimum TLS 1.2 applied at Cloudflare; `testssl.sh` now reports **A+**, with TLS 1.0/1.1 not offered. |
| Low | `Cross-Origin-Embedder-Policy` missing | Add `Cross-Origin-Embedder-Policy: require-corp` only after verifying that external images/fonts/iframes still load. |
| Low | No Subresource Integrity on hashed Vite assets | Optional; same-origin hashed bundles already limit tampering. Consider a build-time SRI plugin if third-party assets are added. |
| Low | Unix timestamp disclosed in the JS bundle | Optional; remove build-time timestamps from client code if you do not need them. |
| Low | Cache headers on `security.txt` / static shell | Set explicit short `Cache-Control` values at Caddy if operational requirements demand them. |
| Info | Modern web application fingerprint | No action; ensure WAF/bot rules stay enabled. |

No confirmed cross-tenant, authentication-bypass, or invoice-tampering issue was found in this pass. Absence of findings is not proof of absence.

## Required before real invoices

1. ~~Set Cloudflare minimum TLS to 1.2 and re-test.~~ Done: grade A+.
2. Commission an independent, scoped pen test covering auth, tenant isolation, portal links, webhooks, imports, AI approvals, and payment settlement.
3. Verify the monitoring channel email and confirm the uptime/auth/5xx alerts fire.
4. Complete and counsel-review the legal drafts, then set `LEGAL_DRAFT=0`.
5. Commit and deploy the signed CI image rather than the locally built image.
6. Rehearse a destructive restore on a copy and record the RTO.

## Evidence

Raw reports are retained on the production VM under `/opt/ciphersuite/security/` (`zap-origin.txt`, `testssl.txt`) and are available to the operator. They contain no customer data.
