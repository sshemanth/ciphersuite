# Department-aware autonomous execution architecture

Status: implementation contract proposed from the current repository. Merge with the security contract into `SPEC.md` before changing application code.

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
  version: 1;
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
  contentHash: string; // SHA-256(canonical receipt excluding hash/seal)
  verificationSeal: string; // authenticated server seal over contentHash
  keyId: string;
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
