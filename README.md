<p align="center">
  <img src="public/favicon.svg" width="64" height="64" alt="CipherSuite" />
</p>

<h1 align="center">CipherSuite</h1>

<p align="center">
  <strong>Enterprise CRM for customer-driven businesses</strong><br />
  Accounts, pipeline, service, operations, finance, approvals, and AI assistance on one tenant-scoped record.
</p>

<p align="center">
  <a href="https://dealx.ciphersuite.software"><img src="https://img.shields.io/badge/Live-ciphersuite.software-B45309?style=flat-square&logo=googlechrome&logoColor=white" alt="Live site" /></a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.13-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 22.13+" />
  <img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/Astryx-0.7-111827?style=flat-square" alt="Astryx" />
  <img src="https://img.shields.io/badge/SQLite-node%3Asqlite-0F172A?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite" />
</p>

---

CipherSuite is an enterprise CRM for teams that run on relationships and records. It brings accounts, pipeline, customer service, projects, inventory, finance, approvals, and an AI assistant into one tenant-scoped platform. Construction and real estate are optional industry solutions, not the core product.

The application is currently in a private design-partner beta with invite-only signup and email verification.

## Product surface

| Area | Capability |
| --- | --- |
| **CRM** | Accounts, contacts, leads, deal stages, activities, and customer history |
| **Commitment Ledger** | Evidence-native promises linked to deals, projects, invoices, tickets, and AI runs, sealed with hash chains and Ed25519 Merkle checkpoints |
| **Verification & Auditor Portal** | Standalone `/verify` WebCrypto verifier, `scripts/verify-proof.mjs` CLI verifier, and time-bound scoped read-only `/auditor/:token` portal |
| **Finance** | Quotes, invoices, tax lines, settlements, expenses, and audit history |
| **People & HR** | Employees, departments, compensation records, and leave requests |
| **Projects** | Projects, tasks, milestones, timesheets, and delivery tracking |
| **Inventory** | Products, suppliers, purchase orders, and stock movements |
| **Support** | Tickets, replies, priority, and SLA tracking |
| **Recruitment** | Openings, candidates, and hiring handoff to HR |
| **AI workspace** | Context-grounded assistance, Ed25519-signed policy snapshots, proof receipts, and human-approved writes |
| **Automation** | Event-driven rules and approval workflows |
| **Industry solutions** | Construction BOQ/RA bills/DPRs/RFIs; real-estate units/bookings/demand letters |

## Screenshots

| Landing | Dashboard |
| --- | --- |
| ![Landing](docs/screenshots/landing.png) | ![Dashboard](docs/screenshots/dashboard.png) |

| CRM | Finance |
| --- | --- |
| ![CRM](docs/screenshots/crm.png) | ![Finance](docs/screenshots/finance.png) |

| AI Workspace | Sign in |
| --- | --- |
| ![AI](docs/screenshots/ai.png) | ![Auth](docs/screenshots/auth.png) |

## Security model

- **Tenant isolation:** every business table carries `company_id`; reads, writes, imports, exports, portals, auditor grants, and AI context are scoped to the signed-in company.
- **Authentication:** scrypt password hashing, hashed session tokens, HttpOnly cookies, Origin checks, passkeys with RP-ID binding, optional admin TOTP (RFC 6238), and optional SSO/OAuth.
- **Email verification:** signup verification and single-use password recovery through a transactional email provider.
- **Approvals:** role-based gates for finance, imports, agent tools, and AI writes; paused/revoked agents fail closed on queued approvals.
- **Cryptographic proof ledger:** per-company SHA-256 hash-chained `proof_events`, daily binary Merkle root checkpoints signed with Ed25519, signed AI `PolicySnapshot` records created before execution, offline verification via `/verify` and `scripts/verify-proof.mjs` against a customer-held pin (`ciphersuite.proof.pin.<companyId>` or `--pinned-key`), where `/api/proof/:companyId/public-key` provides key discovery only (never a trust source), and scoped read-only auditor grants (`/auditor#token=...` exchanged for an HttpOnly session cookie, stored only as SHA-256 hashes, with the signing key fingerprint shared via a separate channel and confirmed before browser verification).
- **Optional BYOK field encryption:** per-tenant WebCrypto (`RSA-OAEP-256` + `AES-256-GCM`) for sensitive promise and summary fields with customer-held private keys, fingerprint-indexed key rotation history, and client-side backfill of pre-existing commitments (selective field encryption; relational metadata remains server-readable).
- **Payments:** no card data is stored; settlement requires a server-created intent and provider confirmation.
- **Operations:** Cloudflare in front of a single hardened GCP VM, IAP-only SSH, fail2ban/CrowdSec host protection, least-privilege service accounts, encrypted Litestream backups to GCS, tested restores, break-glass procedures, and uptime/auth/5xx alerts.
- **Reporting & mapping:** see [SECURITY.md](SECURITY.md), [docs/security/CONTROL-MAP.md](docs/security/CONTROL-MAP.md), and the [proof bundle verification spec](docs/security/PROOF-BUNDLE-SPEC.md).

The security assessment in [docs/security/ASSESSMENT-2026-11-18.md](docs/security/ASSESSMENT-2026-11-18.md) is an internal baseline, not a substitute for an independent penetration test.

For a plain-language explanation of how the platform works, how it is secured, where data is stored, and who can access it, read **[docs/SOFTWARE-AND-DATA.md](docs/SOFTWARE-AND-DATA.md)**.

## Stack

- Node.js 22.13+ and TypeScript
- Express API with `node:sqlite` (WAL)
- React 19, Vite, Tailwind 4
- Astryx + StyleX design system, industrial steel/amber theme
- Runtime request validation and `node:test` coverage
- Caddy, Docker Compose, Cloudflare, GCP, Litestream

## Local development

```bash
git clone https://github.com/sshemanth/CipherSuite.git
cd CipherSuite
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The development database is seeded with a demo tenant:

- **Email:** `demo@example.com`
- **Password:** `demo-pass-2468`

Local data lives in `data/` and is never committed.

## Commands

| Command | Action |
| --- | --- |
| `npm run dev` | Start the development server with Vite HMR |
| `npm run build` | Build the production client |
| `npm start` | Start the production server |
| `npm run lint` | Type-check with `tsc --noEmit` |
| `npm test` | Run the automated suite (security, tenancy, domain, UI utilities) |

## Configuration

Copy `.env.example` to `.env` for local development. Production requires:

- `PUBLIC_ORIGIN`, `DOMAIN`, `ACME_EMAIL`
- Transactional email: `RESEND_API_KEY` or `BREVO_API_KEY`, plus `EMAIL_FROM`
- `INVOICE_SIGNING_KEY` and `INVOICE_SIGNING_CERT` (operator-managed)
- `PLATFORM_SIGNING_KEY_FILE`
- `ENCRYPTION_KEY`, `AI_SEAL_SECRET`
- Optional OAuth/SSO and payment-provider credentials

Never commit `.env`, signing keys, provider secrets, Terraform state, or generated data. Required production secrets are loaded from GCP Secret Manager.

## Production deployment

The supported deployment is a single hardened GCP VM behind Cloudflare:

1. Provision with [deploy/gcp/terraform](deploy/gcp/terraform).
2. Set DNS to the static IP and enable Cloudflare proxy/WAF.
3. Add secrets to Secret Manager.
4. Run `deploy/gcp/scripts/harden-host.sh`, `render-env.sh`, and `deploy.sh`.
5. Verify `https://<domain>/healthz` and run `verify-backup.sh`.

See [deploy/gcp/README.md](deploy/gcp/README.md) for the complete runbook, migration notes, and the private Hyperswitch network setup. Backup, restore, incident, key-rotation, and go-live procedures are in [docs/operations](docs/operations).

## Repository layout

```
server/        Express API, SQLite schema, auth, domain services, security
src/           React application and Astryx industrial theme
ai/            AI orchestration and tool registry
services/      Sandbox, orchestrator, and graph services
deploy/gcp/    Terraform, hardened Compose, Caddy, Litestream, runbooks
docs/          Operations, legal drafts, security assessment, screenshots
public/        Static assets
```

## Status

- Private beta, invite-only signup, email verification enabled.
- Independent penetration test and counsel review of the legal drafts are outstanding.
- Google/Microsoft OAuth parity in the redesigned auth screen is the next UI item.
- The signed-in shell and remaining legacy screens are being migrated from Tailwind primitives to Astryx components.
