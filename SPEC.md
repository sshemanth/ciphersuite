# Department-aware autonomous execution architecture

Status: architecture and security contracts merged and accepted before application implementation. The final implementation and deployment boundaries are documented in `docs/autonomous-engine.md`; verification findings are recorded in `VERIFICATION_AUDIT.md`.

## Existing boundaries

CipherSuite runs Express and React against `node:sqlite`. Authentication resolves a stored user and company; `users.allowed_modules` controls access. Sales maps to `crm`; other existing operational keys are `inventory`, `finance`, `support`, `hr`, `projects`, and `recruitment`. Marketing has no existing module or write entities and must remain unavailable until explicitly provisioned. `companies.industry` is available, but currency, SaaS plans/catalogs, and warehouses are not currently modeled. They require explicit schema/configuration additions; never fabricate a catalog or warehouse hint.

Existing parser, policy, transaction/saga code, and receipt UI are reusable implementation assets, not trusted correctness guarantees. In particular, parser defaults must not satisfy conversationally required slots.

## Five-stage pipeline

1. **Context Resolver:** read company business settings, authenticated user permissions, and local schema graph. Resolve the requested active department only if it is permitted. Client tenant IDs, roles, business types, and unlock lists are never authoritative.
2. **Conversational Slot-Filling Gate:** parse a supported intent into typed slots. Scope the registry by intent, business type, and active department. Persist dialogue under `(company_id, user_id, dialogue_id)`. Missing data produces `INCOMPLETE`; conflicting values or multiple database matches produce `AMBIGUOUS`. Both return concise questions and live, tenant-filtered, read-only hint chips. No write plan exists until all required values are validated.
3. **Policy & SkillSpector Gate:** inspect raw input, restored dialogue, hint values, worker/skill names, and final resolved payloads. Enforce authenticated tenant ownership, active department, role, entity/column allowlists, identifiers, field types, graph freshness, and explicit idempotency. Revalidate permissions immediately before mutation.
4. **Ruflo Transactional Worker:** route the validated immutable plan to its department worker. The server, never a model or external worker, owns database capabilities. Local database effects use one SQLite transaction/savepoint. External effects require a transactional outbox and provider idempotency; compensation cannot be represented as guaranteed atomic rollback. Repeated identical requests return the actor-scoped stored receipt; mismatched reuse is rejected.
5. **Proof Artifact Generator:** produce a receipt bound to the entire canonical receipt payload and plan hash, store it append-only alongside execution completion, and return it with business/department stamps. A failed transaction produces a truthful rollback receipt and no surviving business writes. Verification checks the canonical content hash and server seal rather than displaying an unconditional verified badge.

`READY` transitions immediately to execution in the same API handling path, without a confirmation click. Readiness alone never bypasses policy or schema validation.

## Strict TypeScript contracts

```ts
type Department = 'crm' | 'inventory' | 'finance' | 'support' | 'hr' | 'projects' | 'recruitment';
type BusinessType = 'saas' | 'retail' | 'general';
type SlotValue = string | number | boolean;
interface SessionContext {
  tenantId: string;
  userId: string;
  businessType: BusinessType;
  currency: string; // configured ISO 4217 code; never inferred from "$"
  unlockedDepartments: readonly Department[];
  activeDepartment: Department;
  schemaVersion: string;
}
interface HintChip {
  slot: string;
  label: string;
  value: SlotValue; // stable ID for entity references
}
interface DialogueBase {
  dialogueId: string;
  context: SessionContext;
  intent: string;
  slots: Readonly<Record<string, SlotValue>>;
  revision: number;
}
type DialogueState =
  | (DialogueBase & { status: 'INCOMPLETE'; missingSlots: string[]; question: string; hints: HintChip[] })
  | (DialogueBase & { status: 'AMBIGUOUS'; ambiguousSlots: string[]; question: string; hints: HintChip[] })
  | (DialogueBase & { status: 'READY'; plan: ExecutionPlan });
interface ExecutionPlan {
  id: string;
  idempotencyKey: string;
  context: SessionContext;
  prompt: string;
  intent: string;
  steps: readonly {
    stepId: string;
    moduleKey: Department;
    entityKey: string;
    action: 'create' | 'update' | 'delete' | 'stock_movement' | 'notify';
    targetId?: string;
    payload: Readonly<Record<string, SlotValue | null>>;
    dependsOn?: readonly string[];
  }[];
}
interface ProofReceipt {
  receiptId: string;
  executionId: string;
  idempotencyKey: string;
  companyId: string;
  actorUserId: string;
  businessType: BusinessType;
  department: Department;
  status: 'COMPLETED' | 'ROLLED_BACK' | 'FAILED';
  timestamp: string;
  planHash: string;
  stepProofs: readonly {
    stepId: string;
    targetId: string;
    beforeHash: string;
    afterHash: string;
    diff: readonly { op: 'add' | 'replace' | 'remove'; path: string; oldValue?: unknown; newValue?: unknown }[];
    externalProof?: { type: 'notification' | 'webhook'; id: string };
  }[];
  receiptHash: string; // SHA-256(canonical receipt excluding receiptHash/verificationSeal)
  verificationSeal: string; // authenticated server seal over contentHash
  keyId?: string; // reserved; deployed key rotation is not implemented in this revision
}
```

Runtime validation is required at every request and adapter boundary; TypeScript types do not validate JSON. Existing execution types may be extended compatibly, but a caller cannot supply a server-authoritative context or `READY` state.

## Initial scoped intent registry

| Intent | Business / department | User-required slots | Database hints |
| --- | --- | --- | --- |
| `create_product` | SaaS / Sales (`crm`) | plan name, price, billing cycle, catalog | provisioned SaaS catalogs |
| `create_product` | Retail / Inventory | item name, SKU, stock quantity, warehouse, unit price, category | provisioned warehouses, existing categories |
| Additional create/update intents | supported department | schema-required fields plus domain rules | authorized existing references only |

The exact `$499/mo` syntax supplies price and monthly billing, while `to SaaS Tier` supplies a catalog name only after a unique tenant-scoped match. Missing currency configuration, missing catalog, duplicate match, unsupported business type, or unsupported intent must yield clarification or a precise unavailable response. Never fall back to generic product creation with invented values. Database technical defaults may be used only for declared nonbusiness fields such as generated IDs and timestamps.

## Local knowledge graph

Build a deterministic local schema graph from trusted `moduleRegistry.ts`, the server entity map, SQLite schema introspection, and reviewed rule definitions. Record schema/version hashes and the source of every field. AST indexing through an installed Graphify/Codegraph adapter can enrich this graph; generated graph files are not executable policy and are not assumed trustworthy. Do not include tenant rows or secrets in a source graph. A stale or missing entity blocks that intent. No embeddings or remote indexing are necessary.

## Integration boundaries and honest availability

| Technology | Capability boundary | Unavailable behavior |
| --- | --- | --- |
| Ruflo | department routing, restricted MCP tool execution, trajectory IDs | explicit local deterministic transactional runner; report runtime as local |
| Graphify / Codegraph | local AST graph export/import with version/source validation | local schema registry; do not call it Graphify indexing |
| SkillSpector | scanner verdict with policy/version metadata | conservative local validation; external-required mode fails closed |
| Claude-Mem / AgentMemory | tenant-and-user scoped compressed trajectories/preferences | local tenant-filtered memory store; no shared global recall |
| OmniRoute / caveman | allowlisted model routing and lossless context minimization | deterministic parser and minimal local payloads; no claimed external token savings |
| ToolJet / React | JSON dialogue/receipt rendering | native light React components; no ToolJet dependency required |

Do not shell out using natural language or arbitrary skill names. Adapters require documented, pinned interfaces and dedicated configuration; package names alone are not integrations. External runtimes must not receive session credentials, receipt signing keys, or unrestricted SQL. Compression must preserve tenant, authorization, required slots, monetary precision, and plan hashes; compressed model text never replaces the canonical execution plan.

## API and UI behavior

Extend the authenticated AI execution endpoint with an active department, optional dialogue ID/revision, and typed slot answers. Require an explicit idempotency key for execution. Return a discriminated dialogue response for incomplete/ambiguous requests; return the completed receipt immediately when ready. Tenant/actor ownership and revision checks protect continuation. Existing direct execution routes must pass the same gate rather than retaining a bypass through the legacy parser.

React renders the question, missing field labels, and real hint chips on white/slate surfaces. Chip selection submits a typed slot value, not executable natural language. Disable duplicate submits while retaining the same idempotency key on retry. Receipt cards show authentic verification state, business/department, record IDs, expandable diffs, a SHA-256 content check, and server-backed authenticity verification. A content digest alone does not prove server origin.

## Acceptance gates

Tests must prove missing inputs cause zero business writes; READY causes exactly one execution; same-key retries do not duplicate; different payload reuse fails; context/tenant/actor tampering fails; locked departments disclose no hints; injected input/tool payloads fail; graph/schema mismatches fail; step failure leaves no business side effects; and changing any receipt field fails verification. Run lint, full suite, production build, and API sessions for SaaS Sales and Retail Inventory. Audit output distinguishes verified behavior, unavailable external integrations, and untested guarantees. Do not claim absolute security, perfect detection, or zero hallucination from regex screening or finite tests.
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
