<p align="center">
  <img src="public/favicon.png" width="72" height="72" alt="DealX — A Cipher Suite Solutions Product" />
</p>

<h1 align="center">DealX</h1>

<p align="center">
  <strong>Commitment CRM by Cipher Suite Solutions</strong><br />
  Your CRM remembers the promise. DealX proves it.
</p>

<p align="center">
  <a href="https://dealx.ciphersuite.software"><img src="https://img.shields.io/badge/Live-dealx.ciphersuite.software-0B5CAB?style=flat-square&logo=googlechrome&logoColor=white" alt="Live site" /></a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.13-0A2857?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 22.13+" />
  <img src="https://img.shields.io/badge/TypeScript-7.x-0B5CAB?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/React-19-14B8E6?style=flat-square&logo=react&logoColor=0B1F3A" alt="React 19" />
  <img src="https://img.shields.io/badge/Astryx-0.7.16-0B1F3A?style=flat-square" alt="Astryx 0.7.16" />
  <img src="https://img.shields.io/badge/SQLite-node%3Asqlite-0F766E?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite" />
</p>

---

**DealX** is a commitment CRM built by **Cipher Suite Solutions** for 20–200 person B2B service firms — agencies, consultancies, IT and managed-service providers, and professional-services teams facing scope disputes, unpaid invoices, missed SLAs, client audits, or procurement reviews.

Every account promise, scope change, and piece of supporting evidence becomes one tamper-evident record that a client or auditor can verify offline — without trusting your database or buying a seat. DealX can sit alongside an existing CRM or run accounts, pipeline, delivery, finance, support, and approvals on one tenant-scoped workspace.

DealX is currently in a **private design-partner beta** with invite-only signup and email verification.

## Core capabilities

| Area | Capability |
| --- | --- |
| **Promise Ledger** | First-class commitment records capturing who promised what, to whom, when, and what changed — linked to accounts, deals, projects, invoices, tickets, and AI runs |
| **Evidence Chain** | Supporting documents, approvals, messages, delivery notes, and payments hashed with SHA-256 and attached directly to the commitment |
| **Signed Proof Checkpoints** | Per-company hash-chained `proof_events` sealed with Ed25519-signed binary Merkle root checkpoints |
| **Offline Proof Verifier** | Standalone browser WebCrypto verifier at `/verify` and Node.js CLI verifier at `scripts/verify-proof.mjs` — no login required |
| **Client & Auditor Portal** | Time-bound, scoped, read-only `/auditor` portal grants and client invoice portals — no paid recipient seat required |
| **Customer-Held Keys (BYOK)** | Optional tenant-managed key encryption (`RSA-OAEP-256` + `AES-256-GCM`) for selected promise and evidence fields |
| **CRM & Operations** | Accounts, contacts, leads, deal pipeline, projects, tasks, support tickets, inventory, HR, recruitment, and finance/invoicing |
| **AI Workspace** | Context-grounded assistance with Ed25519-signed `PolicySnapshot` records, execution receipts, and human-approved writes |
| **Automation** | Event-driven rules, approval workflows, and company-scoped exports |
| **Industry Solutions** | Optional vertical modules for Construction (BOQ, RA bills, DPRs, RFIs) and Real Estate (units, bookings, demand letters) |

## How verification works

1. **Promise** — Record who promised what, to whom, and when, linked to the underlying deal, project, invoice, or ticket.
2. **Evidence** — Attach the signed change order, approval, message, delivery note, or payment record, hashed with SHA-256.
3. **Proof** — Events chain by SHA-256 hash and seal into Ed25519-signed Merkle checkpoints exportable as portable JSON proof bundles.

Verify a proof bundle offline in the browser at `/verify` or via the CLI against an out-of-band pinned signing key:

```bash
node scripts/verify-proof.mjs public/demo-proof-bundle.json --pinned-key <fingerprint-or-pem>
```

## Security & trust model

- **Tenant isolation:** Every business table carries `company_id`. Reads, writes, imports, exports, portals, auditor grants, and AI context are strictly scoped to the signed-in company.
- **Verify without trusting the database:** `/verify` and `scripts/verify-proof.mjs` check canonical JSON payloads, SHA-256 hash chains, Merkle inclusion proofs, and Ed25519 checkpoint signatures against a customer-pinned key (`ciphersuite.proof.pin.<companyId>` or `--pinned-key`). `/api/proof/:companyId/public-key` is for key discovery only, never a trust anchor.
- **Scoped auditor access:** Read-only auditor grants are stored only as SHA-256 hashes, exchanged for an `HttpOnly` session cookie via `/auditor#token=...`, and revocable on demand.
- **Selective BYOK encryption:** Customer-held keys protect selected promise and evidence fields in browser WebCrypto (`RSA-OAEP-256` + `AES-256-GCM`). DealX is **not** full zero-knowledge encryption — relational metadata and unencrypted fields remain server-readable for indexing and operations.
- **Authentication & approvals:** `scrypt` password hashing, hashed session tokens, `HttpOnly` cookies, Origin/CSRF checks, WebAuthn passkeys with RP-ID binding, optional admin TOTP (RFC 6238), optional Google/Microsoft OAuth & OIDC, and role-based approval gates.
- **Operations & disclosures:** Single hardened GCP VM behind Cloudflare, IAP-only SSH, fail2ban/CrowdSec, least-privilege service accounts, encrypted Litestream backups to GCS, and coordinated disclosure policy at `/security-disclosure` and `/.well-known/security.txt`.
- **Documentation:** See [SECURITY.md](SECURITY.md), [docs/security/CONTROL-MAP.md](docs/security/CONTROL-MAP.md), [docs/security/PROOF-BUNDLE-SPEC.md](docs/security/PROOF-BUNDLE-SPEC.md), and [docs/SOFTWARE-AND-DATA.md](docs/SOFTWARE-AND-DATA.md).

> Note: [docs/security/ASSESSMENT-2026-11-18.md](docs/security/ASSESSMENT-2026-11-18.md) is an internal engineering baseline, not a substitute for an independent penetration test, compliance certification, or legal opinion.

## Cipher Suite Solutions product family

Both products are built by **Cipher Suite Solutions**:

- **DealX** (`Active`) — Commitment CRM with verifiable promises and an external proof portal: [dealx.ciphersuite.software](https://dealx.ciphersuite.software)
- **Tallyx** (`Available`) — Cloud accounting, GST, inventory, payroll, and modular business operations for Indian SMBs and Chartered Accountants: [tallyx.ciphersuite.software](https://tallyx.ciphersuite.software)

## Public & operational routes

| Route | Purpose |
| --- | --- |
| `/` | DealX public site & application entry |
| `/verify` | Standalone offline proof bundle verifier |
| `/security` | Security architecture overview |
| `/auditor` | Scoped read-only client & auditor portal |
| `/status` | Live HTML system status page (`/healthz` for JSON probes) |
| `/security-disclosure` | Coordinated vulnerability disclosure page (`/.well-known/security.txt` for RFC 9116 text) |
| `/company` | Cipher Suite Solutions overview & product family |
| `/terms`, `/privacy`, `/dpa`, `/subprocessors`, `/data-retention` | Legal & data handling documentation |

## Tech stack

- **Runtime & Backend:** Node.js `>=22.13`, TypeScript, Express, `node:sqlite` (WAL mode)
- **Frontend:** React 19, Vite 8, Tailwind CSS 4, Astryx (`@astryxdesign/core` v0.7.16) + StyleX
- **Design System:** Custom compiled DealX Astryx theme (`themes/dealx/`), self-hosted `@fontsource/plus-jakarta-sans`, `@fontsource/inter`, and `@fontsource/jetbrains-mono`
- **Testing & Tooling:** `node:test` (247 automated tests), Playwright verification scripts, `tsc --noEmit`, `npx astryx doctor`
- **Infrastructure:** Caddy, Docker Compose, Cloudflare, GCP, Litestream

## Local development

```bash
git clone https://github.com/sshemanth/CipherSuite.git
cd CipherSuite
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). In development mode, the local SQLite database (`data/bizsuite.db`, never committed) is seeded with a demo tenant:

- **Email:** `demo@example.com`
- **Password:** `demo-pass-2468`

## Scripts

| Command | Action |
| --- | --- |
| `npm run dev` | Start the Express + Vite HMR dev server on `http://localhost:3000` |
| `npm run build` | Build the production frontend into `dist/` |
| `npm start` | Start the production server (`tsx server.ts --production`) |
| `npm run lint` | Run TypeScript type checks (`tsc --noEmit`) |
| `npm test` | Build runtime inventory and run the 247-test automated suite |
| `npx astryx doctor --built dist` | Validate Astryx setup, theme build freshness, and component usage |

## Configuration

Copy `.env.example` to `.env` for local development. Key production environment variables (managed via GCP Secret Manager in production):

- `PUBLIC_ORIGIN`, `DOMAIN`, `ACME_EMAIL`
- `RESEND_API_KEY` or `BREVO_API_KEY`, plus `EMAIL_FROM`
- `ENCRYPTION_KEY`, `AI_SEAL_SECRET`
- `INVOICE_SIGNING_KEY`, `INVOICE_SIGNING_CERT`, `PLATFORM_SIGNING_KEY_FILE`
- Optional: `REQUIRE_EMAIL_VERIFICATION`, `SIGNUP_INVITE_CODE`, Google/Microsoft OAuth, OIDC, and Hyperswitch payment settings
- Feature flags: `EVIDENCE_CRM_ENABLED`, `AUDITOR_PORTAL_ENABLED`, `BYOK_ENABLED`, `AI_RECEIPTS_ENABLED`

Never commit `.env`, signing keys, provider secrets, Terraform state, or database files.

## Production deployment

The supported deployment is a single hardened GCP VM behind Cloudflare:

1. Provision infrastructure with [deploy/gcp/terraform](deploy/gcp/terraform).
2. Point DNS to the static IP and enable Cloudflare proxy/WAF.
3. Populate required secrets in GCP Secret Manager.
4. Run `deploy/gcp/scripts/harden-host.sh`, `render-env.sh`, and `deploy.sh`.
5. Verify `https://<domain>/status`, `https://<domain>/healthz`, and run `verify-backup.sh`.

See [deploy/gcp/README.md](deploy/gcp/README.md) and [docs/operations](docs/operations) for full deployment, backup, restore, key-rotation, and incident runbooks.

## Repository layout

```text
server/        Express API, node:sqlite schema, auth, evidence ledger, legal/status pages
src/           React 19 frontend, Astryx DealX pages, workspace modules, and theme runtime
themes/dealx/  DealX Astryx theme source and compiled outputs
ai/            AI orchestration and tool registry
services/      Sandbox, orchestrator, and graph services
scripts/       Offline proof verifier, demo bundle generator, and security verification checks
deploy/gcp/    Terraform, Docker Compose, Caddy, Litestream, and operational runbooks
docs/          Architecture, security control map, proof bundle spec, legal drafts, and runbooks
public/        DealX logo, favicons, legal stylesheet, sample proof bundle, security.txt
```

## Status

- Private design-partner beta (invite-only signup, email verification enabled).
- Independent penetration testing and external legal counsel review of legal drafts remain upcoming milestones.
- Remaining legacy workspace views are progressively migrating from Tailwind primitives to Astryx components.
