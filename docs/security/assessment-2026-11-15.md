# CipherSuite security assessment — 15 November 2026

Implementation follow-up: see [portable-platform.md](portable-platform.md) for local mitigations, regression results and remaining deployment acceptance checks. This report and its proof programs describe the original vulnerable baseline; they are not evidence that the current working tree still has every original flaw.

Assessed local repository baseline `724c1cc21a51f95a8e7ebb2cecca963520a72530`. Three reviewers covered authentication, tenant authorization, and deployment/public attack surface; the lead reproduced payment findings and reran all retained proofs. This is a source and isolated execution assessment, not a certification or a claim that the deployed website was tested. No business data or production endpoints were touched. Application behavior was not changed.

## Threat model

| Asset / boundary | Adversary and threat | Control checked / result |
|---|---|---|
| Browser → public Express API | Anonymous attacker forges paid status, replays events, floods storage or crashes process | Confirm/webhook integrity, quotas and async input handling fail; F1/F2/F6/F8 |
| Public demo → real sales notifications | Demo visitor reads real prospect data | Global first-admin routing fails; F3 |
| Login → authenticated session | Password spraying, session theft or expiry bypass | Identity-only throttle gap F7; random token, hashed storage and expiry observed |
| Tenant session → SQLite business records | Tenant A reads/writes tenant B | Scoped parameterized queries and isolated negative controls passed; no confirmed cross-company CRUD escape |
| Module permissions → notifications | Restricted employee receives forbidden module data | Recipient and read filtering fail; F5 |
| Deployment → optional payment stack | External actor uses shared deployment credentials | Fixed secrets/public bindings verified in configuration; F4, live exploit untested |
| Assistant → optional AI provider | Unauthorized metrics or untrusted generated answers | Summary is filtered by tenant/modules; no confirmed cross-tenant leak. Provider privacy and output factuality need operational review |

STRIDE coverage: spoofing (payment events/demo identity), tampering (paid status), repudiation (replayed success records), information disclosure (inquiries/notifications), denial of service (persistent write abuse/login budgets), elevation of privilege (tenant/module boundaries). Scope includes startup, authentication, API routing, domain services, SQL access, frontend rendering sinks, Caddy/Docker configuration and optional AI integration. Dependency advisory matching, cloud IAM, host access, backups, actual TLS and live provider behavior remain unverified.

## Prioritized findings

P1 means fix before accepting real payments or sensitive customer inquiries; P2 means next remediation cycle. These are practical priorities rather than calculated CVSS scores. Each entry states what was actually proven.

### F1 — P1 / High: client can fabricate and replay successful payment confirmation

Location: `server/app.ts:315` (especially update/insert at 348–366). Public route precedes authentication; supplied payment ID is never checked with the provider or matched against the original intent. A public contact submission returns an inquiry ID usable by this route.

Proof: `evidence/payment-proof.ts` creates a synthetic contact, supplies a fabricated payment ID with no session, observes `succeeded`, repeats the request and asserts two succeeded transaction rows. No payment was taken. This proves local record/receipt forgery, not movement of money or entitlement fulfillment outside this code.

Remediation: make browser confirmation a status query; verify success server-to-server against the saved intent, merchant, amount, currency and inquiry. Finalize atomically with a unique provider transaction/event constraint and an idempotent state transition. Bind inquiry visibility to its owner or an appropriately scoped opaque capability.

Acceptance: fabricated/mismatched/unpaid identifiers never change state; verified payment succeeds once; retries/concurrent callbacks produce one transaction and one notification.

### F2 — P1 / High: unsigned webhook can mark payment records successful

Location: `server/app.ts:399–409`. Arbitrary JSON containing a known payment ID and status is trusted without signature, timestamp or provider verification.

Proof: `evidence/payment-proof.ts` resets an inquiry to pending, submits an unsigned fabricated event, and asserts it becomes succeeded. The attacker must know a matching ID; F1 also lets a caller set one.

Remediation: implement the deployed provider's documented webhook authentication using the original request bytes; reject invalid/stale events, persist event IDs for replay prevention, and independently match expected payment details before atomic finalization. Fail closed when verification configuration is absent.

Acceptance: absent/bad signature, stale timestamp, replay, mismatched merchant/amount/currency and unknown IDs cause no business state change; genuine verified events settle once.

### F3 — P1 / High: real prospect inquiries are readable through the public demo administrator

Locations: `server.ts:19`, `server/seed.ts:6–31`, `server/app.ts:184–197`, `server/app.ts:879–895`; demo access is offered in `src/components/AuthScreen.tsx`.

Proof: `evidence/auth-proof.ts` seeds a fresh in-memory database under production mode, submits synthetic prospect/company/message details, authenticates as the public demo administrator, and executes the notification authorization/handler chain. The response is 200 and includes the submitted details. Selection of the first admin globally also affects payment notifications (`server/app.ts:369`). This does not prove arbitrary access to other tenants' business tables.

Remediation: isolate demo data and accounts in a separate deployment/database. Route platform sales/payment notices to an explicitly configured platform recipient, never a global first tenant admin. Remove sensitive notices already delivered to demo accounts; review deployed data and revoke exposed sessions/access where needed.

Acceptance: submitting a production inquiry/payment event never creates data visible to a demo visitor or unrelated tenant; recipient routing is deterministic and explicit.

### F4 — P1 / High, deployment-conditional: fixed payment secrets and public administration exposure

Locations: `docker-compose.yml:55–79`, `:95–97`, `:111`; `Caddyfile:19–25`. Optional payments/all profiles include fixed admin API/JWT/master encryption/database secrets, published service ports and public reverse-proxy routes. Secret values intentionally omitted here.

Proof: configuration source inspection and successful `docker compose --profile payments config --quiet`. This establishes an accepted insecure deployment configuration, not that the profile is running, the upstream image accepts all settings, or an attacker has reached it.

Remediation: require unique installation secrets from a secret manager or protected runtime configuration; fail on missing/default secrets; rotate any deployed shared values with a provider-supported encryption migration. Remove public host bindings and restrict admin access through VPN/SSO and network policy.

Acceptance: rendered configuration has no bundled reusable secrets, absent secrets fail startup, and external clients cannot reach administration endpoints without approved authentication.

### F5 — P2 / Medium: automation notifications bypass source-module access restrictions

Locations: `server/domainServices.ts:100–108`, `server/app.ts:879–895`. Named notification recipients bypass allowed-module checks; fallback also accepts automation access alone. Notification reads do not recheck source-module access.

Proof: `evidence/notification-proof.mts` restricts the operations user to projects, triggers the existing inventory low-stock rule, and shows the user still receives the SKU and exact stock/reorder values. Source trace confirms the notification read returns those owned rows without a module filter.

Remediation: require current source-module permission for all recipients and reads/unread counts. Suppress old restricted notifications after permission revocation. Define explicit declassification policy for any intentionally shared automation output.

Acceptance: users lacking inventory access receive/read no inventory notification, including named targets and records generated before revocation; repeat for CRM/recruitment events.

### F6 — P2 / Medium: anonymous submissions permit unbounded persistent write abuse

Locations: `server/app.ts:158–198`, middleware at `95–133`. Contact submissions have no request quota or per-field bound beyond the global 1 MB request limit; writes can also generate notifications.

Proof: `evidence/contact-proof.mts` runs the actual handler 35 times with authRateLimit set to 1; all requests return 201 and persist 350,000 message characters. Middleware inspection finds no global/contact limiter. No disk-exhaustion attack was performed.

Remediation: enforce IP/global quotas before writes, bound fields, cap outstanding submissions, apply retention/notification deduplication and bot controls. Apply equivalent budgets to public payment intent creation to protect provider resources.

Acceptance: excess requests return 429 without new database/notification/provider writes; oversize fields return validation errors; distributed traffic respects global capacity limits.

### F7 — P2 / Medium, defense gap: login throttling can be bypassed by changing target identity

Location: `server/app.ts:704`. The only login budget is keyed by IP plus email, permitting password spraying across accounts and distributed attempts against one identity. Password hashing is synchronous (`server/db.ts:13–16`), increasing event-loop cost for known-account attempts.

Proof: `evidence/auth-proof.ts` configures limit 2; one identity yields 401, 401, 429 while another immediately yields 401 from the same IP. This proves missing aggregate limits, not successful guessing or measured server exhaustion.

Remediation: combine IP-wide, account-wide and global budgets with progressive delays and a shared backing store when scaled. Bound concurrent password work and use asynchronous hashing. Avoid account-lockout designs that let attackers permanently deny another user's login.

Acceptance: changing emails cannot reset an IP's budget, changing IP cannot reset an account's budget, and worker concurrency remains bounded.

### F8 — P1 / High: malformed public payment request terminates the server process

Locations: `server/app.ts:211–313`, especially `:291`; authenticated variant at `:854`. Express 4 does not catch rejected async handler promises. Non-string name/email pass initial truthiness checks, and later string operations throw outside the local provider try/catch.

Proof: `evidence/async-crash-proof.mts` invokes the installed Express Layer.handle_request with `{name:123,email:123}`. The handler returns without calling next, then Node exits 1 with `TypeError: name.trim is not a function`. No sockets, provider request or real data are involved. `--assistant` similarly demonstrates an authenticated non-string question crashing before the try block. This proves termination under the tested Node default rejection behavior; live availability impact depends on deployment restarts and process configuration.

Remediation: prioritize alongside payment integrity fixes. Validate complete request schemas/types/lengths before string operations. Wrap every async handler, including validation, with rejection forwarding to error middleware; add a final JSON error handler. A process-wide rejection listener is not a substitute for request-level handling.

Acceptance: malformed public payment and assistant bodies return 400, the process remains alive and a subsequent health request succeeds; all async failure paths return controlled errors.

## Additional hardening and rejected hypotheses

- CSRF helper consults caller-supplied `X-Forwarded-Host` even without trust-proxy validation. The auth proof demonstrates middleware bypass with a spoofed header, but a hostile-browser attack was not established because that header needs CORS preflight. Use a configured canonical origin and validated proxy headers; do not describe this as a demonstrated browser CSRF exploit.
- No confirmed frontend XSS: inspected React rendering had no unsafe HTML/evaluation sink. No confirmed static database/environment download: production static root is dist.
- Missing framing protection is a hardening item; no UI-redress exploit was proven.
- Cross-company stock/hiring attempts were rejected; CRM-only analytics omitted HR/finance/inventory; search excluded foreign-company deals (`evidence/tenant-controls.mts`). Dynamic table/column identifiers came from the fixed registry and inspected data values were parameterized.
- Sessions use random tokens, SHA-256 token storage, explicit expiration and fresh roles/modules. No session prediction or expired-session bypass established.
- Dependency versions were inventoried through package files but not matched to an authoritative advisory database; dependency safety is unknown.

## Verification record and closure

Run each retained proof from the repository root with `node --import tsx docs/security/evidence/<filename>`. They use in-memory SQLite and no production requests. Payment proof asserts outcomes; some reviewer proofs print observations for inspection. Direct route replay does not exercise the HTTP parser, reverse proxy or browser; source order was inspected to confirm public routes precede session authentication.

All five original proof programs ran successfully during lead review. The sixth, async-crash-proof, deliberately exits 1; this expected termination is the evidence, so run it as a separate process. `npm run lint` passed before proof artifacts were added. `npm test` was blocked by tsx IPC socket restrictions. Retrying via `node --import tsx --test server/bizsuite.test.ts src/utils/format.test.ts` ran three tests successfully; ten HTTP tests failed to start because this environment denies `listen` with EPERM. Those are execution restrictions, not ten demonstrated product failures.

Review loop: model boundaries → independent review → reproduce candidates → reject/qualify unsupported claims → prioritize remedies → rerun retained proofs. Findings remain OPEN: remediation was requested as a prioritized plan, not implemented. Close each finding only after its acceptance conditions pass through the full HTTP/proxy stack in an authorized deployment. No assessment can establish that all possible threats have been eliminated.

References: OWASP [payment gateway integration](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Third_Party_Payment_Gateway_Integration_Cheat_Sheet.md), [webhook security](https://cheatsheetseries.owasp.org/cheatsheets/Webhook_Security_Cheat_Sheet.html), and [authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).
