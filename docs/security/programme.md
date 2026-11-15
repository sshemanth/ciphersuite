# CipherSuite security assurance programme

Effective: 15 November 2026. Accountable owner: CipherSuite business owner/maintainer. Budget: A$0 upfront certification expenditure; no certification purchase or paid security suite is required. Existing hosting, bandwidth, operator time and any GitHub usage beyond included allowances are not made free by this programme.

## Scope and assurance boundary

Current operational scope is the Google Cloud-hosted Node/Express/React application, SQLite business database, PM2/Caddy deployment, application source and delivery process. Optional identity, Kubernetes and multi-cloud configuration is design/preparation evidence only until actually deployed and tested. Customer payment collection stays disabled until product completion and payment acceptance testing. Internal finance records are not payment processing.

The repository is private (confirmed through the GitHub connector on 15 November 2026). Publish only the curated /security summary. Do not make exploit reports, scanner logs, source, customer records, hostnames/IP inventories, private keys or raw incident material public to create a badge. No ISO certification, SOC 2 report, independent penetration test, completed ASVS verification, absolute isolation or zero-hallucination guarantee is claimed.

## Roles, cadence and gates

| Activity | Accountable role | Trigger / frequency | Required record |
|---|---|---|---|
| Security triage | Owner or delegated maintainer | Each report/alert; review inbox each business day | Private finding with severity, proof, owner, due date and state |
| Release verification | Release maintainer | Every release; after security fixes | Commit + source/image digest, actual tests/scans, accepted exceptions and rollback plan |
| Dependency updates | Maintainer | Weekly review of Dependabot PRs and alerts | Triage decisions, applied updates and retest |
| Public evidence review | Owner | Monthly and after material changes | Dated claims review and updated public scope/limitations |
| Recovery exercise | Operator | Before sensitive-data onboarding, then quarterly and after storage changes | Restore into a new destination, integrity/business checks, measured RPO/RTO |
| Incident exercise | Owner + operator | Before production customer onboarding, then quarterly | Timeline, containment decisions, communication draft and lessons |
| Access / supplier review | Owner | Monthly and after joiner/leaver/provider changes | Account/role review, enabled processors and evidence of revocation |

These are programme procedures, not claims that exercises occurred. No recurring task, cloud VM or paid scanner subscription was created. The owner must assign a backup contact and confirm mailbox monitoring. When only one maintainer is available, document self-review honestly rather than claiming independent review.

## Twelve-control register

Public status lives in src/config/securityAssurance.ts and is reviewed manually; a workflow file never changes it to Passed automatically. Each full control needs scope-appropriate evidence and retesting, not just one unit test. The original 0/12 checklist has been replaced with partial/pending states; none is yet represented as fully verified end to end.

| Control | Existing evidence | Next acceptance evidence |
|---|---|---|
| CS-01 TLS | Operator supplied public HTTPS health response | Certificate chain/expiry/renewal, redirects and protocol/cipher assessment for actual host |
| CS-02 Headers | Operator supplied health-endpoint headers | Representative HTML/API/error routes, CSP, HSTS and browser compatibility review |
| CS-03 DAST | Disposable ZAP baseline defined | Completed output + triage; authenticated staging accounts and business-logic cases |
| CS-04 Dependencies | Trivy commands defined | Tool version, advisory DB freshness, lockfile/image digest, findings and retest |
| CS-05 SAST | Internal assessment + three local Semgrep rules | Actual scan output, rule revision, reviewed exceptions and broader source review |
| CS-06 Alerts | Dependabot update config added | Owner screenshot/private record that alerts/security updates are available and enabled |
| CS-07 Secrets | Embedded deployment defaults removed | Current/history scan, deployed rotation proof and secret custody review |
| CS-08 Tenants | Selected isolated cross-company tests pass | Two synthetic staging tenants across the complete API/export/notification/assistant matrix |
| CS-09 RBAC | Selected role/module tests pass | Role × endpoint allow/deny matrix, revocation and privilege-change tests |
| CS-10 Auth | Session expiry/hash/demo-denial/SSO-forgery tests | Deployed recovery lifecycle; MFA/SSO only when enabled; logout/revocation and CSRF testing |
| CS-11 Uploads/abuse | Malformed input and quota tests | Upload inventory; N/A only with documented route review; staging abuse/concurrency tests |
| CS-12 Recovery/logs | Backup tools and selected audit tests | Real encrypted restore, audit completeness/tamper/access review and incident exercise |

## Evidence collection

Run `npm run security:evidence`. It runs the actual regression suite, type check and build; stores timestamps, exit codes, source digest and logs under the ignored .security-evidence directory. It reports failures as failures. Local Git metadata may lag remotely created commits, so use the working-tree digest and attach the deployed GitHub commit separately. The record is first-party, unsigned evidence, not an attestation from an auditor.

Run `npm run security:headers -- https://ciphersuite.software/healthz` for a passive HEAD observation. It records selected headers without cookies. It does not grade TLS, invoke Observatory or perform an active vulnerability scan. Also inspect actual HTML/login/error endpoints. Do not publish raw responses without redaction review.

Container scanners in .github/workflows/security.yml require a working Docker daemon and advisory downloads. They were defined earlier but not executed locally in this environment. No completed ZAP/Trivy/Semgrep/Checkov report or clean advisory result is claimed. Evidence from a passing build is not evidence those scanners passed. Lighthouse is supplementary website-quality tooling, not a penetration test; Dependency-Check is optional and need not duplicate the existing npm/Trivy inventory without a useful coverage reason.

For every scanner/report retain: target/environment and authorization, start/end UTC time, deployed commit/image digest, tool and rule/database versions, command/configuration, authenticated scope and exclusions, raw internal report checksum, triage decisions, finding owner/due date, remediation commit, retest and reviewed public summary. A blocked run is BLOCKED, not PASSED. Store reports encrypted in restricted storage or private workflow artifacts with a short reviewed retention period; never in the public web root.

## GitHub setup with no certification spend

Dependabot update PR configuration is committed. This does not prove Dependabot alerts, security updates, branch protection, secret scanning, private reporting or Actions are enabled. In the private repository the owner should verify which protections are included in their account plan; do not enable a paid trial or assume public-repository entitlements apply.

- Check Settings → Code security/Advanced Security for dependency graph, included Dependabot alerts and security updates. Record actual enablement. Checkov/Trivy scans remain usable locally without paid code-security features.
- Protect main with required reviewed checks where the current plan supports it. If unavailable, use a documented maintainer release checklist; do not claim enforced branch protection.
- Review Actions billing/usage budgets and artifact retention before enabling long scans. GitHub Free allowances are limited for private repositories. No recurring Actions schedule is added here.
- GitHub private vulnerability reporting is documented for public repositories. Keep this repository private; use the maintained contact mailbox for initial reports rather than publishing source just to obtain that feature.
- OpenSSF Scorecard is a repository-practice assessment. Run locally if useful/authorized, keep results internal for a private repository, and publish no score until a real run and limitations review exist.

## ASVS verification plan

Baseline: official OWASP ASVS 5.0.0. Target Level 1 first, with risk-driven higher-level controls for multi-tenancy, privileged access and sensitive business data. This is a target, not a completion or compliance claim. Import the official versioned requirements and record exact IDs/text/version before claiming coverage; the twelve programme controls above are not ASVS requirement IDs.

For each applicable requirement record implementation, method, actual proof, environment, result (pass/fail/partial/not tested/not applicable), reviewer/date and remediation. N/A requires a rationale and review. Reassess after authentication, tenancy, storage or deployment changes. Do not calculate an ASVS completion percentage until the versioned requirement inventory and applicability decisions are complete.

## Finding triage and remediation

Use templates/finding.md privately. Priorities are operating targets:

| Priority | Examples | Response / remediation target |
|---|---|---|
| P0 critical | Active cross-tenant disclosure, administrative compromise, exposed live signing credentials | Contain immediately; owner-led incident response; no routine release proceeds |
| P1 high | Verified unauthenticated state manipulation or serious access bypass | Triage within one business day; mitigate within 24 hours where feasible; fix/retest within 7 days |
| P2 medium | Bounded data exposure, abuse weaknesses, material configuration defects | Triage within 5 business days; fix/retest within 30 days |
| P3 low | Lower-impact hardening issues | Review within 10 business days; address within 90 days or documented accepted risk |

Targets are not customer SLAs. Adjust severity using exposure, affected data, exploit prerequisites and business impact; retain reasons. Overdue findings escalate to the owner. A risk exception needs a named approver, compensating controls, expiry and review date; critical/high residual risks block a release unless the owner documents a specific justified decision. Do not close a finding solely because a scanner disappears: reproduce the original case and verify the intended protection.

The previous eight findings have local mitigations/containment and regression evidence, but full deployed acceptance, credential rotation, and operational checks remain necessary. Disabled webhooks are containment, not a finished authenticated webhook integration.

## Incident response

1. Record discovery time, reporter, affected systems and evidence location; open a restricted incident record. Do not post exploit/customer details in public Issues.
2. Assess whether customer/tenant boundaries, credentials or payment state are affected. Preserve relevant logs and hashes with access controls. Avoid destroying evidence by blindly clearing logs/rebuilding databases.
3. Contain the minimum necessary surface: disable collection/integration, fence a writer, revoke affected sessions/keys and restrict access. Document who did what and when.
4. Determine scope and root cause using a staging reproduction; rotate credentials with a migration plan, patch and retest. Restore only from a verified known-good backup into an isolated destination.
5. Validate integrity, company isolation, authentication and business workflows before reopening. Monitor for recurrence and maintain a rollback/reconciliation plan.
6. Owner assesses affected-person/customer/provider/regulator communication with qualified advice as needed. Record the factual basis and deadlines; do not assume a generic notification rule fits every incident.
7. Complete a post-incident review within 5 business days of stabilization: timeline, impact, evidence, root cause, corrective owners/dates and public-summary decision. Run a follow-up test and track closure.

## Privacy and publication gates

The public page discloses current uncertainty; it is not a complete privacy notice. Complete templates/privacy-inventory.md before onboarding sensitive customer data: controller/contact, categories/purposes, enabled providers and regions, retention/deletion/export, backups, authorized support access, optional AI processing and contractual/notification responsibilities. Do not invent a retention period, residency guarantee, encryption claim or legal compliance badge.

Mailbox delivery/monitoring, data retention, subprocessors, backup restoration and any customer-facing SLA need owner validation. Publish only factual, dated claims that link to retained evidence. Review /security and security.txt at least monthly; security.txt expires 15 February 2027 and must be refreshed before then. Detailed findings remain private; provide customers a redacted evidence pack on request.

## Initial review record — 15 November 2026

- Owner-supplied live evidence: application commit 3ad5d93, public/local health, selected headers and authentication config with SSO false/password login true/demo false.
- Payment-pause commit 1912f88 was pushed; production rollout confirmation has not been supplied. Do not claim that new switch was observed live.
- Current local suite/type-check/build results: see the generated evidence record. Scanners, actual encrypted restore, incident tabletop, alert enablement and full ASVS verification remain pending.
- Security contact uses the existing project email; mailbox receipt and operator monitoring remain to be confirmed.
- CI execution and public-page deployment must be separately verified. Adding this programme does not itself certify or audit CipherSuite.

## Official references

- OWASP ASVS baseline: https://asvs.owasp.org/ and https://github.com/OWASP/ASVS/releases
- ZAP: https://www.zaproxy.org/
- Trivy: https://trivy.dev/
- Semgrep Community Edition: https://semgrep.dev/docs/semgrep-ce-languages
- Observatory scope/limits: https://developer.mozilla.org/en-US/observatory/docs/faq
- GitHub private-reporting scope: https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository
- Actions usage limits: https://docs.github.com/en/billing/concepts/product-billing/github-actions
- OpenSSF Scorecard: https://scorecard.dev/


## Recovery exercise update — 15 November 2026

The operator created an age-encrypted consistent SQLite snapshot on the running GCP host. The encrypted backup's SHA-256 was verified after transfer to the Mac, and the restore utility completed decryption, SQLite integrity and foreign-key checks and session removal. Private keys remained on the Mac.

The assistant then directly accessed the offline restored file and ran scripts/security/test-recovery.ts against a separate private temporary copy. Synthetic companies/admin/manager/staff accounts exercised health, unauthorized access, login/Secure cookies, CRM create/edit/delete, tenant separation, role/module denial, CSV export, analytics, deterministic assistant, audit persistence, payment pause and logout. Original restored-file digest and pre-existing business table row counts remained unchanged; no external fetch was attempted. Temporary test databases/accounts were removed after testing. Detailed data and original account credentials were not printed or published.

There were no non-demo companies in this backup; existing customer record readability was not exercised. This result is first-party, in-process application recovery evidence, not browser/network/TLS recovery or independent assurance. End-to-end RPO/RTO was not measured. Audit completeness, other configuration/uploads/secrets recovery, off-device retention, full customer workload restoration and incident exercises remain pending. The 12th control remains Partial.

Run `node --import tsx scripts/security/test-recovery.ts PATH_TO_OFFLINE_RESTORED_DB` to repeat on an offline restore. The script refuses a source WAL, does not load .env, disables provider configuration and payment collection, blocks external fetch, and keeps its redacted report under .security-evidence. It never starts a network listener. Use an appropriate isolated environment for any browser-based continuation.


## One-command automated batch

Run `npm run security:verify` from the application checkout as the normal contact user, not root. The runner copies only reviewed source/configuration paths into a private temporary directory; excludes .env, production databases/backups and .git; uses installed dependencies for isolated tests; builds frontend assets outside live dist; and never restarts PM2 or changes firewall/IAM settings. Live website requests are unauthenticated read-only HTTPS observations.

On Ubuntu with more than 10 GiB free temporary storage, more than 3 GiB available memory and a working existing Docker daemon, the runner executes resource-limited Trivy, targeted Semgrep and Checkov scans, builds/scans a candidate image, creates an internal Docker network and an empty tmpfs-backed staging database, and runs selected two-company/three-role real HTTP smoke tests and a ZAP passive baseline. No host ports, production mounts or provider credentials are given to staging. It removes its own container, network, image tag and temporary working copy after the run. Downloaded scanner images/build caches can remain; it never prunes unrelated Docker resources. Large downloads, CPU, disk and existing cloud/network use are not free infrastructure or certification.

Private per-check logs and a redacted summary.json remain under .security-evidence. Scanner nonzero exits are not clean results; confirmed structured findings are separated from tool/download/permission failures. A successful inventory command does not prove the inventory's configuration is secure. VM gcloud scope restrictions will normally block firewall inventory, which must then be completed from an authorized operator environment. No private-key upload is needed. Set RECOVERY_DB only to an offline restored file to include the separate-copy recovery exercise; never point it at the live production database.

The command exits 2 and prints ALL CONTROLS VERIFIED: NO while the programme has outstanding controls. Full ASVS, exhaustive role/endpoint coverage, identity/recovery/browser lifecycles, incident/privacy/retention exercises, GitHub settings, effective firewall/TLS/patch review and measured recovery objectives cannot be inferred from the batch. Review every finding, fix/retest and attach missing evidence; do not turn blocked checks into passes. `npm run security:verify -- --quick` omits containers and is useful for a dry run, not full verification.

Runner validation in this restricted local session: syntax check, isolated application regressions, type check and disposable frontend build passed; unreachable live endpoints, unavailable Ubuntu/Docker checks and missing manual evidence were marked blocked. Full scanner/container execution still requires the server run; no completed new scanner report is claimed.

## Batch-run correction — 15 November 2026

The server run recorded missing HSTS and exposed two verifier bugs, not two additional application vulnerabilities: source filtering omitted the root server.ts entrypoint, and restrictive umask/private source-directory modes prevented non-root Semgrep from reading its bind mount. The context builder now explicitly includes required entrypoints, fails before Docker if they are absent, and normalizes only the sanitized disposable source tree to directory mode 0755 and source files to 0644/0755 inside a private 0700 parent. Production checkout, keys, database, backups and report permissions are not widened. Regression tests cover umask 077, preservation of original directory modes, exclusion of environment/database material and missing-entrypoint failure.

HTTPS responses now carry an initial host-only HSTS policy of max-age=300. Express must see HTTPS directly or through the correctly configured trusted Caddy proxy (TRUST_PROXY=1 on this deployment); arbitrary forwarded headers are not trusted when that setting is absent. The policy intentionally omits includeSubDomains/preload and should be increased only after validating certificate renewal and all relevant HTTPS routes. Deploy/restart and a live header retest are required; the local regression result is not proof the live finding is closed.

Local checks: 26 tests, type check and production build pass; restrictive-umask disposable-context dry run succeeds. Real Semgrep/image build and subsequent staging/ZAP results require a fresh server run. The earlier firewall/recovery/manual blocked items remain separate evidence gaps, not silently passed by these fixes.

## Archive/report correction and template triage — 15 November 2026

The next server run passed source SAST, image build and real HTTP synthetic-company/role tests. Its image-vulnerability scan could not read the saved archive. The runner now makes only that archive readable inside the private 0700 disposable workspace, with a symlink/permission regression test. Production files, backups and keys are not chmodded. Scanner stdout/stderr are now retained separately; a compact `npm run security:diagnose -- REPORT_DIRECTORY` command reads both new reports and legacy combined JSON-plus-download logs, extracts IDs/titles/severity without secret matches or raw source, and exposes ZAP alert totals instead of ending at image download output. ZAP exits are classified as findings only when completed alert totals exist.

See template-findings.md for all 17 reported Terraform controls, priorities, safe template corrections and still-open design/cost/key-custody gates. No cloud changes were applied, paid logging/monitoring enabled, or exceptions approved. Kubernetes and ZAP alert details remain unverified until the diagnostic summary is extracted. Local validation: 30 tests and type checking pass; full container/scanner retest must run on the authorized server.

## Kubernetes and ZAP follow-up — 15 November 2026

The extracted report identifies KSV-0014 in the prepared Keycloak deployment and ZAP notices 10055 (missing CSP directive without fallback), 90003 (external subresource missing integrity) and 10109 (Modern Web Application). These are distinct from actual current-host IAM/firewall configuration. The 17 Terraform entries shown by diagnostics are the old run's snapshot; corrective source changes require a new scan before any closure.

Keycloak now requires a pre-optimized image built from deploy/identity/Dockerfile with PostgreSQL and health build options, then starts with --optimized. The manifest uses readOnlyRootFilesystem=true, separate bounded writable data/tmp volumes and read-only imported realm/certificates. The release-required image placeholder must be replaced with a built, scanned, signed immutable image before deployment. No Keycloak runtime deployment/startup has been verified by this change; a passing manifest scan alone would not establish that it starts or authenticates correctly.

The application's CSP now explicitly restricts form-action to self. This remedies a missing no-fallback directive without imposing an untested blanket script/style policy. The external Google Fonts stylesheet/preconnects are removed; existing system-font fallbacks are used instead, removing that mutable external CSS/font dependency and its associated SRI requirement. Typography may change slightly. Other resource integrity and full browser CSP behavior still require verification after deployment. No scanner alert is suppressed.

ZAP 10109 is informational according to the official rule and recommends a client/browser spider for modern applications; it is not itself a vulnerability or a reason to remove React. Retain the observation and add authorized browser/authenticated coverage, rather than hiding it to obtain a zero-warning result. Rules: https://www.zaproxy.org/docs/alerts/10109/ and https://www.zaproxy.org/docs/alerts/90003/. Keycloak optimized container guidance: https://www.keycloak.org/server/containers.

Local checks: 30 tests, type checking, frontend build and identity manifest rendering pass. Full image/scanner rerun is still required. The archive permission fix is already in source but the diagnostic command intentionally reads historical output; it cannot retroactively change that run's blocked status. A blocked cloud inventory with an empty parsed findings array is not a clean firewall assessment; diagnostics now explicitly preserve that distinction.

## Restrictive CSP candidate and browser gate — 15 November 2026

The fresh ZAP scan still reports CSP Wildcard Directive (10055). The previous framing/form/base/object policy did not constrain general resource loading. A candidate production policy now explicitly restricts default/script/style/image/font/connect/manifest sources to self and disallows inline script/event attributes, inline style attributes, frames, workers and media; it contains no wildcard, unsafe-inline or unsafe-eval. Development keeps its separate Vite-compatible boundary policy.

Do not activate by scanner score alone: CSP_STRICT defaults to 0. In production the restrictive candidate is sent as Content-Security-Policy-Report-Only while the existing enforced policy remains in place. Set CSP_STRICT=1 only after browser compatibility and representative workflows have passed, then restart and repeat live/header/ZAP checks. Report-only is not remediation completion and does not clear the enforced-policy warning. The server can revert to report-only by clearing CSP_STRICT and restarting if required.

`npm run security:csp-browser` builds the frontend and exercises landing, security and login rendering in Chromium with the enforced candidate. It intercepts all requests to an isolated test origin, uses stubbed unauthenticated configuration (no real authentication/database/provider), checks resource-load violations, validates property-based dynamic styling and confirms an injected inline script is blocked. It does not establish real login/session/tenant/browser recovery or live proxy correctness. React property styles can remain permitted while CSP disallows untrusted style attributes; reference: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/style-src-attr.

Local application validation: 31 tests, type checking and build pass. The browser test could not launch in the restricted assistant environment (Chromium Mach port permission denial), so it is BLOCKED here and must run in an authorized local/browser environment before strict policy activation. No browser pass is claimed. Image-vulnerability IDs/fixed versions from the latest run were not included in the supplied excerpt; those findings remain open pending diagnostics. No warning or dependency vulnerability is suppressed by this change.

## Capacity and staging-policy preflight — 15 November 2026

A subsequent owner-supplied run skipped containers at the resource guard; no fresh vulnerability-scan clearance follows from its zero-findings count. The guard now records actual free disk and available memory alongside its unchanged >10 GiB disk / >3 GiB RAM limits. `npm run security:preflight` performs only a fast read-only resource, Docker inventory and live enforced/report-only CSP observation. It does not download images, build, prune, restart or scan. Use this diagnostic before repeating expensive batches when capacity is uncertain.

The verifier's synthetic container now explicitly receives CSP_STRICT=1 and its real-HTTP smoke test asserts that the enforced policy has the strict default and is not report-only. Previously the live PM2 setting was not inherited by the disposable container, so a later ZAP result could assess the older permissive staging policy even after production enforcement was activated. This correction does not retroactively clear historical ZAP results or establish a browser/authentication audit. The owner supplied a passing isolated Chromium CSP rendering/enforcement test on the Mac; actual production authenticated workflows still need observation.

Local preflight/script syntax checks pass. This session cannot observe the live site or run Docker, so those preflight entries remain blocked locally; the authoritative server resource/policy observations must come from its run. No limits were lowered and no images/containers/volumes were pruned automatically.


## Image finding reduction and informational ZAP triage — 15 November 2026

The owner supplied 49 package/CVE matches in the Debian 12 candidate image, not 49 independently verified exploitable application vulnerabilities. Many Node-package entries may originate in npm/Yarn bundled with the base image; their location/version was absent from the earlier redacted report. Diagnostics now retain installed version, package path, advisory status/source and public reference, alongside fixed versions, for proper reachability/vendor triage. No vulnerability is automatically suppressed.

The final production image is redesigned as a Node 22 Debian 13 distroless runtime with a bundled production entrypoint, actual bundled-dependency lock inventory and licences. Build/package-manager tools and unrelated OS administration packages are excluded by constructing the runtime, not by deleting scanner results. Local bundle tests verify static frontend serving, health, authentication and representative business operations; esbuild output fails if it leaves unexpected non-builtin external imports. The real Docker image must still build, pass real HTTP tests and be scanned before asserting remediation. The live PM2 host and its Ubuntu packages are not updated or assessed by changing this Docker recipe.

Official references: https://github.com/GoogleContainerTools/distroless/blob/main/nodejs/README.md and https://github.com/nodejs/docker-node. The Debian tracker notes CVE-2023-45853 concerns contrib/minizip and records an ignored status for the bookworm zlib source because that contribution was not built there: https://security-tracker.debian.org/tracker/CVE-2023-45853. This is a vendor applicability lead, not permission to dismiss unrelated zlib CVEs or the whole critical result without verifying package/build details. Missing fixedVersion does not mean a finding is harmless.

ZAP 10109-only completed reports are now labelled informational, with raw evidence retained. The parser requires complete zero-failure totals, exact warning counts and only ID 10109; mixed security alerts, failed runs or missing completion totals cannot receive that label. It follows the official rule description https://www.zaproxy.org/docs/alerts/10109/, not an ignore configuration. Overall verification remains incomplete and manual gates remain blocked.

Local validation: 34 tests including bundled production and scanner classification tests, type check, frontend/runtime builds, Compose parsing and Kubernetes rendering pass. Docker is unavailable in this session, so the reduced-image scan/startup remains a server retest gate. The 10 future-template checks and operational/ASVS gaps remain open; no cloud resource or paid monitoring/logging was enabled.
