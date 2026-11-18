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

1. The person opens `https://ciphersuite.software`.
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

The operator runs the server, database, and backups. Because CipherSuite uses a shared SQLite database and does not use customer-held encryption keys, the operator can technically access tenant data through infrastructure access (server shell, database file, or backups).

That access is intended for:

- Operating and supporting the service
- Restoring backups
- Investigating abuse or a security incident
- Meeting legal obligations

It is not a feature exposed inside the product: there is no global "read every tenant" screen in the normal application. Infrastructure access is restricted to Google Cloud IAP, the VM's OS, and the database/backup permissions.

If you need a stronger separation between tenants or between customers and the operator, the options are dedicated databases per tenant, customer-managed encryption keys, or single-tenant deployments. The current beta uses logical isolation, not physical isolation or zero-knowledge encryption.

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
- New accounts require email verification.
- Workspace creation is invite-only in the current beta.
- Password recovery uses single-use, expiring emailed links.

### Roles and approvals

- Company roles are enforced on the server, not only in the browser.
- Finance, imports, destructive actions, agent tools, and AI writes have explicit role or approval gates.
- AI actions can prepare work, but writes require human approval and are attributed to a user.

### Encryption

- Public traffic uses TLS 1.2 or TLS 1.3. TLS 1.0/1.1 are disabled at Cloudflare. The TLS grade is A+.
- HSTS is enabled for 180 days.
- Sensitive stored credentials (for example integration tokens) are encrypted with AES-256-GCM.
- Google Cloud encrypts the VM disk and backup bucket at rest by default.
- Backup files are private and require the platform's Google Cloud permissions.

### Network and server

- The origin firewall allows HTTP/HTTPS only from Cloudflare address ranges.
- SSH is available only through Google Cloud IAP, not from the public internet.
- Database, Redis, and internal service ports are not exposed publicly.
- The application runs in containers with dropped Linux capabilities, read-only root filesystems, and resource limits.
- The payment router is on a private VPC peering connection and is not publicly reachable.

### Audit and operations

- Financial mutations and approval actions are recorded with a hash-chained audit trail and a named actor.
- Uptime, authentication-failure, and 5xx alerts are configured.
- Backups are verified with a restore drill that checks SQLite integrity.
- Production secrets are held in Google Cloud Secret Manager, not in the repository.

---

## 7. What has been verified so far

| Check | Result |
| --- | --- |
| Internal source and configuration assessment | Completed 18 November 2026 |
| Automated regression suite | 228 tests passing, including tenant-isolation and authentication tests |
| OWASP ZAP baseline | 0 failures; informational notices reviewed |
| TLS | A+ grade; TLS 1.2/1.3; HSTS 180 days |
| Backup restore | Encrypted GCS backup restored and SQLite integrity check passed |

CipherSuite does not claim ISO 27001, SOC 2, or an independent penetration test. An independent third-party assessment is the next assurance milestone.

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
- It does not use customer-held encryption keys or a zero-knowledge model. The operator has infrastructure-level access to tenant data and backups.
- It does not store card numbers. Payments are disabled in the current production configuration.
- It does not currently enable Google or Microsoft sign-in in production; email/password and passkeys are active.
- It has not completed an independent penetration test.

---

## 10. Questions an owner usually asks

**Can another company see my data?**  
Not through the product. Every query is scoped to the signed-in company, and automated tests attempt cross-tenant access. The operator can access the shared database and backups at the infrastructure level, as described above.

**Can the website owner see my data?**  
Yes, technically, through server or backup access. CipherSuite is logically isolated, not zero-knowledge. Access is restricted to Google Cloud IAP and the operating team; it is not exposed as a normal product screen.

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
