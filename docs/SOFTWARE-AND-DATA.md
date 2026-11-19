# CipherSuite — how it works, how it is secured, and where your data lives

This document explains CipherSuite in plain language. It is written for the owner, administrators, and anyone evaluating the platform.

---

## 1. In one minute

CipherSuite is a web-based **enterprise CRM**. A company signs in, and its team works inside one shared workspace containing:

- Customer accounts, contacts, leads, pipeline, and activity history
- Finance records, invoices, expenses, and settlement history
- People/HR, projects, tasks, inventory, support tickets, and recruitment
- Optional **industry solutions** for construction and real estate
- An AI workspace that helps prepare work, with human approval for writes

Each company is a **tenant**. Every business record belongs to one company. The application checks the signed-in user's company on every read and write, so one customer's workspace is not visible to another customer through the product.

The platform is operated on Google Cloud in Sydney, Australia, behind Cloudflare. The current production configuration is a private, invite-only beta with email verification.

---

## 2. The simple architecture

```text
Your browser
    │  HTTPS
    ▼
Cloudflare (DNS, WAF, bot protection, TLS edge)
    │  HTTPS
    ▼
Caddy (TLS, security headers, reverse proxy)
    │
    ▼
CipherSuite application (Node.js + Express)
    ├── React web app (served to the browser)
    ├── API and authentication
    ├── Business logic and role checks
    ├── AI/tool orchestration (human approval for writes)
    └── SQLite database on the server disk
            │
            ├── Litestream → encrypted Google Cloud Storage backups
            └── Daily Google Cloud disk snapshots
```

There is no separate database server exposed to the internet. The production database is a SQLite file on the application server's encrypted Google Cloud disk. Backups are streamed to a private Google Cloud Storage bucket.

---

## 3. What happens when someone uses the product

1. The person opens `https://dealx.ciphersuite.software`.
2. Cloudflare terminates the public TLS connection and forwards the request to the origin server.
3. The CipherSuite server checks the session cookie or bearer token.
4. The server loads the user, their company, their role, and their allowed modules.
5. Every database query is filtered by the user's `company_id`.
6. If the action is destructive, financial, or AI-assisted, additional role and approval checks apply.
7. The result is returned to the browser. Financial and approval actions can add an audit entry.

Sign-in options today:

- Work email and password
- Passkeys (WebAuthn)
- Email verification for new accounts
- Invite-only workspace creation

Google and Microsoft sign-in can be enabled through configuration; the current production configuration does not enable them.

---

## 4. Where the data is located

| Data | Where it is stored | Notes |
| --- | --- | --- |
| Primary business database | Google Cloud VM in **Sydney, Australia** (`australia-southeast1-a`) | SQLite file on the VM's encrypted disk |
| Continuous backups | Google Cloud Storage bucket in **Sydney, Australia** | Litestream replication; versioned; 30-day lifecycle |
| Disk snapshots | Google Cloud snapshots for the VM disk | Daily, retained for 14 days |
| Web traffic and security events | Cloudflare global edge | TLS, WAF, bot protection, request metadata |
| Transactional email | Brevo, **European Union** | Recipient address and message content |
| Payment routing | Self-hosted Hyperswitch on a separate Google Cloud VM in **Sydney** | Payment metadata only; CipherSuite does not store card numbers. Payments are disabled in the current production configuration. |
| AI model calls | No external AI model is enabled in the current production configuration | If a model provider is enabled later, the prompts and selected content sent to it are processed by that provider under its terms |
| Support email | Operator mailbox | Only the content a person chooses to send by email |

The application server and backup bucket are in Australia. Cloudflare and Brevo are international service providers; their processing is described in the subprocessor list at `/subprocessors`.

---

## 5. Who can see what

### Company administrator / workspace owner

A company administrator can see and manage the business records of **their own company**, subject to the modules and records available to that role. They can:

- View and edit company records
- Invite or remove team members
- Assign roles and module access
- Export records where the product provides an export
- See audit entries available in the product

They cannot see another company's records through the application.

### Manager and staff

Managers and staff see the records allowed by their role and module access. Destructive and financial actions have additional role gates.

### External users

Buyers, brokers, vendors, site engineers, and architects are external roles. They see only the records and portal links intended for them, not the company's internal workspace.

### The platform operator (the owner of the website)

The operator runs the server, database, and backups. Because CipherSuite uses a shared SQLite database, the operator can access unencrypted operational metadata and unencrypted tenant records through infrastructure access (server shell, database file, or backups). When a tenant enables optional BYOK field encryption, the customer holds their private key locally and encrypts selected promise statements and evidence summaries in the browser before upload (and can backfill existing plaintext commitments via `/api/byok/backfill`), so plaintext for those encrypted and backfilled fields is absent from the server database and backups. Existing unbackfilled records created before BYOK activation remain unencrypted until backfilled.

Infrastructure operator access is intended for:

- Operating and supporting the service
- Restoring backups
- Investigating abuse or a security incident
- Meeting legal obligations

It is not a feature exposed inside the product: there is no global "read every tenant" screen in the normal application. Infrastructure access is restricted to Google Cloud IAP, the VM's OS, and the database/backup permissions. Break-glass emergency procedures are documented in [docs/operations/BREAK-GLASS.md](operations/BREAK-GLASS.md).

Even with optional BYOK enabled on selected fields, relational metadata (titles, statuses, due dates, account names, foreign keys, and verification hashes) remains server-readable. This is selective client-side field encryption, not full zero-knowledge encryption. If you need full physical isolation, dedicated single-tenant deployments are required.

### Service providers

- **Google Cloud** hosts the VM, disk, and backups.
- **Cloudflare** processes web requests at the edge.
- **Brevo** sends transactional email.
- **Hyperswitch** is self-hosted on a separate VM for payment routing when enabled.

CipherSuite does not sell customer data.

---

## 6. How security is implemented

### Tenant isolation

- Every business table has a `company_id`.
- Reads, writes, updates, deletes, imports, exports, portal links, and AI context are filtered by the signed-in company.
- Automated tests specifically attempt cross-tenant reads and writes.
- External-role portal links are token-scoped, expire, and are revoked when the link or invoice lifecycle ends.

### Sign-in and sessions

- Passwords use scrypt with a per-user salt and constant-time comparison.
- Session tokens are random, stored only as SHA-256 hashes, and sent to the browser in HttpOnly, SameSite cookies.
- Cross-origin state-changing requests are checked against the expected origin.
- Passkeys are bound to the relying-party ID and the authenticator counter.
- Administrators can enable RFC 6238 TOTP multi-factor authentication with timestep replay protection and current-factor verification before re-enrolling or disabling MFA (TOTP secrets encrypted with AES-256-GCM).
- New accounts require email verification.
- Workspace creation is invite-only in the current beta.
- Password recovery uses single-use, expiring emailed links.

### Roles and approvals

- Company roles are enforced on the server, not only in the browser.
- Finance, imports, destructive actions, agent tools, and AI writes have explicit role or approval gates.
- AI plans carry an Ed25519-signed policy snapshot (user, company, role, modules, tools, and step limits) and record proof events for tool calls and mutations. Writes require human approval, and pausing or revoking an agent fails closed on queued approvals.

### Encryption & Evidence-Native Verification

- Public traffic uses TLS 1.2 or TLS 1.3. TLS 1.0/1.1 are disabled at Cloudflare. The TLS grade is A+.
- HSTS is enabled for 180 days.
- Sensitive stored credentials (for example integration tokens and admin TOTP secrets) are encrypted with AES-256-GCM.
- Customer commitments, evidence artifacts, auditor grants, and AI actions append canonical JSON events into per-company SHA-256 hash chains (`proof_events`) sealed under daily Ed25519-signed Merkle roots (`proof_checkpoints`), with per-commitment event counters to detect omitted events in scoped exports.
- Anyone holding an exported proof bundle together with an independent customer-held pin (recorded during onboarding or Company Settings in `ciphersuite.proof.pin.<companyId>`, or supplied via `--pinned-key <fingerprint>`) can verify signatures, event completeness, and hashes offline at `/verify` or using `scripts/verify-proof.mjs --pinned-key <fingerprint>`. The `/api/proof/:companyId/public-key` endpoint provides key discovery only; the trust source is always the customer's locally stored or out-of-band pinned key.

The in-browser pin is stored in `localStorage`, so it is only as trustworthy as the browser profile that holds it: malware, a malicious extension, or same-origin XSS could change it. For high-assurance verification, compare the key fingerprint through an out-of-band channel (for example the value printed at onboarding) rather than relying on a pin already present in the browser.
- Optional per-tenant BYOK mode allows customers to generate RSA-OAEP-256 keypairs and wrapped AES-256-GCM DEKs in the browser and encrypt sensitive commitment promise statements and evidence summaries client-side while retaining customer private keys off the server, with fingerprint-indexed rotation history so prior ciphertext remains readable.
- Google Cloud encrypts the VM disk and backup bucket at rest by default.
- Backup files are private and require the platform's Google Cloud permissions.

### Network and server

- The origin firewall allows HTTP/HTTPS only from Cloudflare address ranges.
- SSH is available only through Google Cloud IAP, not from the public internet.
- Host intrusion protection combines `ufw`, `DOCKER-USER` iptables filtering, `fail2ban` SSH/HTTP jails, `auditd`, and optional CrowdSec bouncers.
- Database, Redis, and internal service ports are not exposed publicly.
- The application runs in containers with dropped Linux capabilities, read-only root filesystems, and resource limits.
- The payment router is on a private VPC peering connection and is not publicly reachable.

### Audit and operations

- Financial mutations, commitment lifecycles, auditor portal accesses, BYOK key events, and AI approval actions are recorded with immutable hashes and named actors.
- Uptime, authentication-failure, and 5xx alerts are configured.
- Backups are verified with a restore drill that checks SQLite integrity and proof-chain verification.
- Production secrets are held in Google Cloud Secret Manager, not in the repository.

---

## 7. What has been verified so far

| Check | Result |
| --- | --- |
| Internal source and configuration assessment | Completed 18 November 2026 |
| Automated regression suite | Tenant isolation, authentication/TOTP, tamper-evident proof chain & Merkle verification, scoped auditor portal, AI fail-closed gates, BYOK field encryption, and restore drills passing |
| OWASP ZAP baseline | 0 failures; informational notices reviewed |
| TLS | A+ grade; TLS 1.2/1.3; HSTS 180 days |
| Backup restore | Encrypted backup restored, SQLite integrity check passed, and proof ledger verified |

CipherSuite does not claim ISO 27001, SOC 2, full zero-knowledge encryption, or an independent penetration test. An independent third-party assessment is the next assurance milestone.

---

## 8. Data retention and deletion

| Data | Default retention |
| --- | --- |
| Active workspace records | Until the customer deletes them or the workspace is closed |
| Deleted records | Removed from live systems promptly; may remain in backups for up to 30 days |
| Sessions | 7 days, or 1 hour when an external identity provider is enforced |
| Email verification links | 24 hours |
| Password-reset links | 15 minutes |
| Security/application logs | 30 days |
| Audit trail | 24 months |
| Invoices and tax records | 7 years or the period required by applicable law |
| Backups | 30 days, encrypted at rest |

Workspace administrators can delete records in the product. For a full export or erasure request, contact `contact@ciphersuite.software`. Some records may be retained where law requires it.

---

## 9. What the platform does not do today

- It is a single-region deployment (Sydney) with a single SQLite writer. It is not multi-region or horizontally scaled.
- Optional BYOK encrypts selected promise statements and evidence summaries client-side, while relational metadata (titles, statuses, due dates, account names, and hashes) remains server-readable. The default non-BYOK configuration uses server-readable storage. It is not full zero-knowledge encryption.
- It does not store card numbers. Payments are disabled in the current production configuration.
- It does not currently enable Google or Microsoft sign-in in production; email/password, passkeys, and optional admin TOTP are active.
- It has not completed an independent penetration test.

---

## 10. Questions an owner usually asks

**Can another company see my data?**  
Not through the product. Every query is scoped to the signed-in company, and automated tests attempt cross-tenant access. External auditor links are token-hashed, read-only, time-bounded, and strictly limited to their granted scope.

**Can the website owner see my data?**  
In the default mode, yes, technically through infrastructure access. When a tenant enables optional BYOK field encryption, sensitive promise statements and evidence summaries are encrypted in the browser with a customer-held key before transmission, while relational metadata remains readable by the server. Access to infrastructure is restricted to Google Cloud IAP and logged under the break-glass procedure.

**Where is my data?**  
The primary database and backups are in Google Cloud Sydney, Australia. Cloudflare processes web traffic at its global edge, and Brevo processes transactional email in the European Union.

**What happens if I delete a record?**  
It leaves the live database promptly. A copy may remain in encrypted backups for up to 30 days as backups rotate.

**How do I export or delete my workspace?**  
Use the product's exports, or contact `contact@ciphersuite.software` for a full export or erasure request.

**Is the AI reading my data?**  
AI actions are scoped to the signed-in company and require human approval for writes. No external AI model is enabled in the current production configuration. If a model provider is enabled later, only the content sent to it is processed by that provider.

**Who do I contact for a security issue?**  
`contact@ciphersuite.software` with the subject "CipherSuite security disclosure".
