<div align="center">

<img src="public/favicon.png" width="72" height="72" alt="DealX" />

# DealX

**A commitment CRM with a tamper-evident promise ledger.**

Your CRM remembers the promise. DealX proves it.

[![Node](https://img.shields.io/badge/Node.js-%E2%89%A522.13-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?logo=sqlite&logoColor=white)](https://nodejs.org/api/sqlite.html)
[![Tests](https://img.shields.io/badge/tests-247%20passing-brightgreen)](#testing)
[![License](https://img.shields.io/badge/license-proprietary-lightgrey)](#license)

[Security](SECURITY.md) · [Control map](docs/security/CONTROL-MAP.md) · [Proof bundle spec](docs/security/PROOF-BUNDLE-SPEC.md) · [Architecture](ARCHITECTURE_SPEC.md)

</div>

---

## Screenshots

| Dashboard | Finance |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Finance](docs/screenshots/finance.png) |

| CRM | AI workspace |
|---|---|
| ![CRM](docs/screenshots/crm.png) | ![AI](docs/screenshots/ai.png) |

---

## What it is

DealX is a commitment CRM for 20–200 person B2B service firms — agencies, consultancies, IT and managed-service providers, and professional-services teams that face scope disputes, unpaid invoices, missed SLAs, client audits or procurement reviews.

Every account promise, scope change and piece of supporting evidence becomes one tamper-evident record that a client or auditor can verify offline, without trusting your database and without buying a seat. DealX can sit alongside an existing CRM, or run accounts, pipeline, delivery, finance, support and approvals on one tenant-scoped workspace.

Currently in a **private design-partner beta** with invite-only signup and email verification.

## The problem it solves

Service firms lose disputes for a boring reason: the promise was made in a call, the scope change was agreed in an email, and the evidence is scattered across five systems nobody can produce three months later.

DealX makes the promise a first-class record, attaches the evidence to it, and seals the sequence so a third party can check it later without access to your systems.

## How verification works

1. **Promise** — record who promised what, to whom, and when, linked to the underlying deal, project, invoice or ticket.
2. **Evidence** — attach the signed change order, approval, message, delivery note or payment record, hashed with SHA-256.
3. **Proof** — events chain by SHA-256 hash and seal into Ed25519-signed Merkle checkpoints, exportable as portable JSON proof bundles.

Verify a bundle offline in the browser at `/verify`, or from the command line against an out-of-band pinned key:

```bash
node scripts/verify-proof.mjs public/demo-proof-bundle.json --pinned-key <fingerprint-or-pem>
```

The verifier checks canonical JSON payloads, SHA-256 hash chains, Merkle inclusion proofs and Ed25519 checkpoint signatures. `/api/proof/:companyId/public-key` is for key discovery only and is never a trust anchor.

## Core capabilities

| Area | Capability |
|---|---|
| **Promise Ledger** | Commitment records capturing who promised what, to whom, when, and what changed — linked to accounts, deals, projects, invoices, tickets and AI runs |
| **Evidence Chain** | Documents, approvals, messages, delivery notes and payments hashed with SHA-256 and attached to the commitment |
| **Signed Proof Checkpoints** | Per-company hash-chained `proof_events` sealed with Ed25519-signed binary Merkle root checkpoints |
| **Offline Proof Verifier** | Standalone browser WebCrypto verifier at `/verify` and a Node CLI verifier — no login required |
| **Client & Auditor Portal** | Time-bound, scoped, read-only `/auditor` grants and client invoice portals, with no paid recipient seat |
| **Customer-Held Keys (BYOK)** | Optional tenant-managed encryption (`RSA-OAEP-256` + `AES-256-GCM`) for selected promise and evidence fields |
| **CRM & Operations** | Accounts, contacts, leads, pipeline, projects, tasks, tickets, inventory, HR, recruitment, finance and invoicing |
| **AI Workspace** | Context-grounded assistance with Ed25519-signed `PolicySnapshot` records, execution receipts and human-approved writes |
| **Automation** | Event-driven rules, approval workflows and company-scoped exports |
| **Industry Modules** | Optional verticals for Construction (BOQ, RA bills, DPRs, RFIs) and Real Estate (units, bookings, demand letters) |

## Quick start

```bash
git clone https://github.com/sshemanth/ciphersuite.git
cd ciphersuite
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

In development the local SQLite database (`data/bizsuite.db`, never committed) is seeded with a demo tenant:

- **Email:** `demo@example.com`
- **Password:** `demo-pass-2468`

Copy `.env.example` to `.env` for local configuration. Production secrets are managed in GCP Secret Manager.

## Security and trust model

- **Tenant isolation** — every business table carries `company_id`. Reads, writes, imports, exports, portals, auditor grants and AI context are strictly scoped to the signed-in company.
- **Verify without trusting the database** — `/verify` and `scripts/verify-proof.mjs` check canonical payloads, hash chains, Merkle proofs and Ed25519 signatures against a customer-pinned key.
- **Scoped auditor access** — read-only grants are stored only as SHA-256 hashes, exchanged for an `HttpOnly` session cookie via `/auditor#token=...`, and revocable on demand.
- **Selective BYOK** — customer-held keys protect selected fields in browser WebCrypto. DealX is **not** full zero-knowledge: relational metadata and unencrypted fields remain server-readable for indexing and operations.
- **Authentication** — `scrypt` password hashing, hashed session tokens, `HttpOnly` cookies, Origin/CSRF checks, WebAuthn passkeys with RP-ID binding, optional admin TOTP (RFC 6238), optional Google/Microsoft OAuth & OIDC, and role-based approval gates.
- **Operations** — single hardened GCP VM behind Cloudflare, IAP-only SSH, fail2ban/CrowdSec, least-privilege service accounts, encrypted Litestream backups to GCS, and a coordinated disclosure policy at `/security-disclosure` and `/.well-known/security.txt`.

Read [SECURITY.md](SECURITY.md), the [control map](docs/security/CONTROL-MAP.md), the [proof bundle spec](docs/security/PROOF-BUNDLE-SPEC.md) and [SOFTWARE-AND-DATA.md](docs/SOFTWARE-AND-DATA.md).

> [docs/security/ASSESSMENT-2026-11-18.md](docs/security/ASSESSMENT-2026-11-18.md) is an internal engineering baseline. It is not a substitute for an independent penetration test, compliance certification or legal opinion.

## Tech stack

- **Runtime & backend** — Node.js `>=22.13`, TypeScript, Express, `node:sqlite` (WAL mode)
- **Frontend** — React 19, Vite 8, Tailwind CSS 4, Astryx (`@astryxdesign/core` v0.7.16) + StyleX
- **Design system** — custom compiled DealX Astryx theme (`themes/dealx/`), self-hosted `@fontsource` Plus Jakarta Sans, Inter and JetBrains Mono
- **Testing** — `node:test` (247 tests across 29 files), Playwright verification scripts, `tsc --noEmit`, `npx astryx doctor`
- **Infrastructure** — Caddy, Docker Compose, Cloudflare, GCP, Litestream

## Testing

```bash
npm test              # build runtime inventory, then 247 tests
npm run lint          # tsc --noEmit
npm run security:verify
```

The suite covers tenant isolation, authentication and channel spam handling, invoicing, evidence CRM, proof bundles, execution security, the deterministic pipeline, verticals, and production hardening.

## Scripts

| Command | Action |
|---|---|
| `npm run dev` | Express + Vite HMR dev server on `:3000` |
| `npm run build` | Production frontend build into `dist/` |
| `npm start` | Production server (`tsx server.ts --production`) |
| `npm run lint` | TypeScript type check |
| `npm test` | Runtime inventory build plus the 247-test suite |
| `npm run security:verify` | Run the security verification suite |
| `npx astryx doctor --built dist` | Validate Astryx setup, theme freshness and component usage |

## Repository layout

```
server/        Express API, node:sqlite schema, auth, evidence ledger, legal/status pages
src/           React 19 frontend, Astryx pages, workspace modules, theme runtime
themes/dealx/  Astryx theme source and compiled outputs
ai/            AI orchestration and tool registry
services/      Sandbox, orchestrator and graph services
scripts/       Offline proof verifier, demo bundle generator, security checks
deploy/gcp/    Terraform, Docker Compose, Caddy, Litestream, runbooks
docs/          Architecture, security control map, proof bundle spec, legal drafts, ADRs
public/        Logo, favicons, legal stylesheet, sample proof bundle, security.txt
```

## Deployment

The supported deployment is a single hardened GCP VM behind Cloudflare.

1. Provision infrastructure with [`deploy/gcp/terraform`](deploy/gcp/terraform).
2. Point DNS at the static IP and enable the Cloudflare proxy and WAF.
3. Populate the required secrets in GCP Secret Manager.
4. Run `deploy/gcp/scripts/harden-host.sh`, `render-env.sh` and `deploy.sh`.
5. Verify `/status` and `/healthz`, then run `verify-backup.sh`.

See [`deploy/gcp/README.md`](deploy/gcp/README.md) and [`docs/operations`](docs/operations) for deployment, backup, restore, key-rotation and incident runbooks.

## Public routes

| Route | Purpose |
|---|---|
| `/` | Public site and application entry |
| `/verify` | Standalone offline proof bundle verifier |
| `/security` | Security architecture overview |
| `/auditor` | Scoped read-only client and auditor portal |
| `/status` | Live HTML status page (`/healthz` for JSON probes) |
| `/security-disclosure` | Coordinated disclosure (`/.well-known/security.txt` for RFC 9116) |
| `/company` | Cipher Suite Solutions overview and product family |
| `/terms`, `/privacy`, `/dpa`, `/subprocessors`, `/data-retention` | Legal and data-handling documentation |

## Status

- Private design-partner beta, invite-only signup with email verification.
- Independent penetration testing and external legal review of the legal drafts are upcoming milestones.
- Remaining legacy workspace views are progressively migrating from Tailwind primitives to Astryx components.

## Contributing

This is a proprietary product repository and is not open to external contribution. Bug reports and security issues are welcome:

- Security issues: follow [SECURITY.md](SECURITY.md), do not open a public issue.
- Everything else: open an issue.

## License

Proprietary. Copyright © 2026 Cipher Suite Solutions. All rights reserved. No license is granted for reuse, modification or distribution.

## Related

- **Tallyx** — cloud accounting, GST, inventory and payroll for Indian SMBs and Chartered Accountants: [tallyx.ciphersuite.software](https://tallyx.ciphersuite.software)
