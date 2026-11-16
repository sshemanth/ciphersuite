# Autonomous execution security contract

This contract covers the authenticated CRM execution boundary. Local deterministic enforcement remains authoritative even when an optional external scanner or orchestration runtime is configured. Pattern matching is defense in depth; it cannot prove that arbitrary natural language is safe.

## Trust boundaries and mandatory gates

1. Resolve tenant, actor, business configuration, currency and unlocked modules from the authenticated session and current database records. Client fields and model output cannot grant access or change tenant. Reauthorize on every dialogue turn, replay and receipt retrieval.
2. Natural language, CRM hint labels, memory summaries, graph files and provider responses are untrusted data. Bound sizes, reject control instructions/exfiltration attempts, and never interpolate them into SQL identifiers, shell commands, module names or provider credentials.
3. Only `READY` dialogue states may produce executable plans. Required business fields cannot be synthesized by parser defaults, past memory or model confidence. Unknown/ambiguous entity names require explicit resolution using authorized, tenant-scoped read-only hints.
4. Validate intent, business/department mapping, module entitlement, role, operation, allowed field names, value types, foreign-key tenant ownership, numeric bounds and dependency references before the first write. Reject identity fields (`id`, `company_id`, actor IDs) in tool payloads. Revalidate resolved step payloads after dependency substitution.
5. Workers execute only registered tools with explicit capabilities. No arbitrary shell, SQL, filesystem, network URLs or dynamically supplied skill code is accepted from a conversation. Cross-department workflows require authorization for every affected department and any side-effect tools.

## SkillSpector boundary

The application must expose an explicit scanner adapter and deployment status. A local injection guard must not be named or reported as the upstream SkillSpector runtime. Scanner inputs include original intent, follow-up values, graph/memory-derived text and final tool payloads. Block instruction override, credential extraction, attempts to change tenant/role, hidden tool invocations and unapproved external destinations. Record only rule identifiers and safe summaries. A configured external scanner failure must fail closed for writes. An unconfigured external adapter must be visibly disabled; local validation remains available without claiming equivalence or perfect detection.

## Threat/control matrix

| Threat | Required control | Verification |
| --- | --- | --- |
| Tenant spoofing or cross-tenant record reference | Server-owned tenant; `company_id` predicate on every business query; validate related records in same tenant | Foreign tenant IDs, forged payload identity, hint and memory isolation tests |
| Department escalation | Intersect current user permission with company unlocks; whitelist intent-to-department; reauthorize cached results and reads | Sales-only actor cannot mutate or read Inventory/HR proofs |
| Prompt injection in hints or memory | Treat text as data; no evaluator; allowlisted tools; bounded scanner and post-parse policy | Override-system, exfiltration and tool-call-shaped inputs blocked |
| Replay or duplicate submission | Required bounded idempotency key, actor binding, canonical semantic plan fingerprint and unique DB constraint | Same key/plan returns original; changed plan or actor conflicts |
| Arbitrary payload or identifier injection | Registry/DB-schema allowlist; SQL value bindings; reject protected keys | Direct engine payload and invalid field tests |
| Partial write or process failure | One local SQLite transaction/savepoint for all domain mutations, dependent side effects and final receipt; durable execution lifecycle | Failure after first write leaves no business changes |
| Misleading rollback evidence | Count confirmed reversals only; report `FAILED`/recovery-required if compensation fails | Inject compensation failure; never label unverified recovery successful |
| Receipt tampering | Canonical digest and authenticated seal cover the entire receipt except seal/digest fields | Mutate status, tenant, actor, diff, record ID and rollback reason |
| Memory leakage or poisoning | Partition by tenant + actor + department; current authorization on read/write; no secrets; size/retention limits | Same text in different tenant cannot retrieve prior trajectory |
| Cloud leakage | Local default; external provider requires explicit deployment enablement and minimized approved fields | Disabled providers receive no request or customer payload |

## Idempotency and crash consistency

An execution key is required before any mutation and persists across retries of the completed dialogue. Bind it to authenticated tenant, actor and canonical validated plan content, including business/department scope. Same key with changed semantic content is a conflict. Replays must pass current authorization before returning the original receipt. Reserve keys atomically using a unique constraint; do not rely on a read-then-insert check alone. Pending incomplete turns may update dialogue state but cannot reserve a different executable plan silently. Never globally prune another tenant's business records during a tenant request.

Local writes must be atomic; SQLite transactions are preferable to a hand-written saga for SQLite-only effects. Domain service writes, stock movement logs and onboarding must be covered too. For genuine external tools, use an outbox with stable provider idempotency keys and durable compensation records; network delivery cannot be described as atomically rolled back by SQLite. An external message ID is proof of provider acceptance only when actually returned by that provider. A local notification must be labeled local, never fabricated as external delivery.

## Proof integrity and access

Seal all receipt content, including tenant/actor, context, execution and idempotency identifiers, status, full step proofs/diffs, before/after hashes, external IDs, timing and rollback summary. Deterministic SHA-256 digest provides independently reproducible integrity checking; HMAC verification authenticates origin only to holders of the server key. Do not describe HMAC as a public digital signature. Configure a dedicated high-entropy production key without a public fallback, key identifier and rotation procedure; missing production configuration must fail startup or disable writes. Constant-time comparison is required for seals. A digest that the client recomputes from a modified receipt does not establish authenticity without the trusted server seal or published signature.

Append-only receipt persistence must prevent application-level UPDATE/DELETE and must not rely only on UI convention. Database owner compromise remains outside SQLite append-only guarantees; external WORM/checkpoint storage would be required for stronger administrative immutability. Retrieval requires tenant and actor/role/department authorization, not tenant membership alone. Redact confidential fields before exposing receipts to users; do not invalidate a sealed artifact by silently editing it.

## Encryption and client scope

All production HTTP traffic requires TLS. Never expose seal keys, tenant encryption keys, OAuth tokens or memory secrets to browsers, graph artifacts, prompts or logs. Browser verification uses public digest material and authenticated verification endpoints. Sensitive persistent memory requires authenticated encryption (for example AES-256-GCM), fresh nonces and additional authenticated data binding tenant, actor, department and schema version. Keys belong in an external secret manager with rotation; default SQLite storage is not encryption at rest and must not be marketed as such. Client-scoped zero trust means server-side authorization of each operation and tenant-bound encryption where deployed, not acceptance of client-selected tenant keys.

## Existing baseline gaps to close

Inspection found parser-generated business defaults, arbitrary tool payload columns, spoofable create identity keys, replay-before-policy checks, company-wide proof reads, a public fallback seal secret, partial receipt seal coverage and rollback success claimed even when compensation errors occur. These are implementation acceptance criteria rather than claims that the current baseline already satisfies this contract. Upstream Ruflo, SkillSpector, Claude-Mem and model-router packages are not installed by the existing package manifest; adapters must report their real configured state.
