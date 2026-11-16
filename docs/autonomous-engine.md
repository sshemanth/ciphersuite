# Department-aware autonomous execution

The authenticated `/api/ai/execute` path always resolves stored business settings and current user permissions, fills explicit slots, checks policy, and executes a complete plan immediately. Incomplete or ambiguous requests return questions with read-only hints. There is no confirmation step after `READY`.

## Configure and run

1. Use Node 22.13 or newer and install the repository dependencies.
2. Set a stable, randomly generated `AI_SEAL_SECRET` with at least 32 characters before production execution. Development uses an ephemeral process key when no secret is configured; those development receipts cannot authenticate after restart. Keep the production key outside source control.
3. Start the application with the existing development or production command.
4. In Business Assistant, an administrator opens the **Company settings** gear, selects the business type, currency and enabled departments, adds actual catalogs/warehouses, and saves. Settings live in a separate dialog. Existing companies are not silently classified or assigned a currency.
5. Use the single chat input for questions and actions. A read-only authenticated routing endpoint selects a currently permitted department for explicit supported create requests. `Add a product` asks stock product versus subscription plan only when both destinations are enabled. Locked destinations return guidance without changing permissions or business settings. There are no mode tabs or department selector.
6. Follow-up text fills the field being asked; chips submit typed field values. Questions during slot filling use the read-only query endpoint and preserve the pending dialogue. A different create request asks the user to start a new conversation. Every execution turn retains its idempotency key and revision. Unconfirmed requests offer an exact retry. Bare create requests skip model extraction because they contain no slot values.
7. Completion shows a plain result and a link to the corresponding department table. Expand **Receipt and verification** for diffs and SHA-256/HMAC verification. Cryptographic details and infrastructure labels stay out of the primary conversation. Browser SHA-256 checks content; the authenticated server verifies the HMAC seal. This is not a public-key digital signature.

Finance invoices/expenses, Support tickets, HR employees/departments, Sales contacts/deals, Projects tasks, and Recruitment candidates use their required form fields. Initial generic commands can supply explicit `field=value; field=value` assignments; otherwise the assistant asks each required field. Technical IDs/timestamps are server-generated. The conversational layer does not yet expose arbitrary update/delete, external email delivery, or multi-step natural-language workflows. Trusted engine tests exercise multi-step transactional rollback separately. Marketing has no repository module and cannot be unlocked by the assistant.

## API

Inventory product creation also supports General and SaaS businesses through the existing
product form registry: SKU, name, category, stock quantity, reorder threshold and unit price
are all required. Retail retains its warehouse-aware product workflow. Products cannot be
created in Finance; the assistant explains which enabled department to select or asks an
administrator to enable Inventory. Input-correction errors do not offer an identical retry.

- `GET /api/ai/context`: returns the authenticated actor's business scope and permitted reference hints, plus configured integration status.
- `POST /api/ai/route`: read-only routing for a `prompt`, returning query, execution destination, product disambiguation, setup or guidance. Routing never writes business records. Execution still uses the fully authorized dialogue and policy gates.
- `PUT /api/ai/context`: administrator-only explicit business configuration. Fields are `businessType`, `currency`, `unlockedDepartments`, optional `catalogs` and `warehouses` (objects with `name` and optional owned `id`). Existing references are preserved; this is not a destructive replace API.
- `POST /api/ai/execute`: requires an `X-Idempotency-Key` (8–160 permitted characters). Body: `prompt`, `activeDepartment`, optional `dialogueId`, `revision`, `answers`, and boolean `dryRun`. Tenant, actor, roles and permissions cannot be supplied by the client. Incomplete responses contain `dialogue`; completed responses also contain `receipt`.
- `GET /api/ai/proofs/:receiptId`: actor-owned, tenant-bound, currently permitted receipt plus server `verified` result.
- `GET /api/ai/executions/:executionId`: same actor/permission requirements for plan history.

All local domain mutations, side effects, receipt and audit writes commit atomically. Failure rolls back the business savepoint before persisting a truthful rollback receipt. SQLite triggers reject application UPDATE/DELETE of receipts. A database administrator can still alter the database; this is not external WORM storage.

## Integrations and deployment boundaries

| Component | Implemented behavior | Deployment requirement |
| --- | --- | --- |
| Graphify | Actual local code-only AST extraction through `npm run ai:graph`; source hashes and graph digest in `build/context-index/manifest.json` | Install Graphify CLI separately. No model extraction or tenant rows are indexed. Terraform extraction needs its optional parser. |
| Runtime schema graph | Live SQLite columns/relationships joined to trusted entity mappings; its hash invalidates stale dialogue | Built in; this is the authorization/schema authority, not an untrusted AST artifact. |
| Ruflo | Optional Streamable HTTP MCP coordination/trajectory adapter with one session per execution; local transactional workers retain write authority | Set `AI_RUFLO_MCP_URL` and optional token; endpoint must support the allowlisted tools. Real Ruflo service smoke verification remains required. This is not a connected production swarm by default. |
| SkillSpector | Optional upstream CLI invoked on a temporary request artifact with static JSON output, no LLM, strict findings/coverage gates | Set absolute `AI_SKILLSPECTOR_BIN`. `AI_REQUIRE_SKILLSPECTOR=true` blocks when missing. Upstream scan success has not been tested against an installed scanner here. Local injection rules remain defense in depth. |
| Persistent memory | Gzip-compressed AES-256-GCM trajectories, tenant/actor/department derived keys and authenticated scope; successful reference preferences reorder only current live hints | Set a 64-hex-character `AI_MEMORY_KEY`; unset disables memory. This is local memory, not a Claude-Mem connection. Plain SQLite dialogue/business storage is not encrypted at rest by this option. |
| OmniRoute | Optional OpenAI-compatible source-span extractor with minimal slot schema, explicit model, deadlines and strict response validation | Set `AI_ALLOW_MODEL_ROUTING=true`, URL, model and optional key. Unconfigured execution uses no model tokens. Actual provider behavior needs smoke verification. |
| Compression | Lossless minimal model context and compressed stored trajectories | No caveman package or claimed measured token savings. Exact execution payloads and proofs are never lossy-compressed. |
| UI | Native light React conversation, hint chips, business setup and receipt verification | No ToolJet dependency; JSON API can be consumed by another frontend. |

The external scanner and router are optional deployment integrations, not dependencies installed by `npm install`. Configured service failures block new execution before business writes; post-commit telemetry failure never causes re-execution. No SQL, shell command, model-selected tool, unrestricted network destination or signing key is passed to an external worker. The scanner subprocess receives no receipt/memory keys or model API credentials.

See `.env.example` for configuration names. Use TLS in production and a secret manager for keys. Key rotation/backup policies and external provider operational checks belong to deployment. Regex screening and finite tests do not prove perfect injection detection or zero hallucination.

Model extraction defaults to `AI_MODEL_MAX_TOKENS=400` and `AI_MODEL_TIMEOUT_MS=5000`.
Providers may count reasoning against the output budget. For reasoning models, start with
2048 tokens and 30000 milliseconds, then verify with `node --import tsx scripts/check-model-extraction.ts`.
Allowed limits are 400–8192 tokens and 1000–60000 milliseconds. Larger budgets can increase
latency and provider charges. Truncated responses are rejected even if their partial JSON parses;
all source-span and slot validation still applies. The diagnostic uses an in-memory database.

## Verification

```sh
npm run lint
npm test
npm run build
npm run ai:graph
npm run ai:reality-check
npm run ai:reality-check -- --tcp
npm run ai:ui-check
```

The default reality check exercises real Express middleware in-process. `--tcp` exercises two authenticated business scenarios against an ephemeral loopback HTTP listener and isolated in-memory database. Neither mode contacts deployed production services or proves TLS/reverse-proxy behavior. Automated external-adapter tests use protocol fixtures, not real service deployments.

## Live business attention briefing

The assistant supports these commands through `/api/ai/chat` without requiring MLX:

- `Summarize my business` or `What needs my attention?`
- `Show overdue invoices`
- `Show low stock`
- `Show urgent support tickets`
- `Show overdue tasks`
- `Show delayed deals`

`business_get_brief` reads only the signed-in company's permitted departments. Each section reports the full matching count, up to five live record labels and IDs, and a suggested action. Suggestions do not execute changes. Invoice and task deadlines use the current UTC date; paid/draft/void invoices and completed tasks are excluded. Low stock means quantity at or below reorder level. The support section covers high/critical unresolved tickets. Delayed deals exclude Won/Lost stages. No model-generated risk scores, currency assumptions, or scheduled background checks are involved.

Tool execution now validates required fields, argument types, enums, finite numbers and non-negative values (except stock deltas), and rejects mismatched company scope. Optional search queries are honored by list tools. The registered CRM update tool now implements tenant-scoped title, stage and value updates. Destructive model calls cannot supply their own confirmation. Model batches are limited to eight calls and checked for tool authorization before execution; this chat path does not guarantee transactionality across multiple writes. Transactional workflows remain the responsibility of the execution engine.

## Customer onboarding, published knowledge, and conversational assignments

The assistant UI now calls `/api/ai/assist` for server-owned conversation turns. Existing single-record creation still uses the department dialogue engine.

- **Onboard a customer:** opens a labelled form for contact, account, email, deal title/value/close date, project name/code/due date, and owner. The owner must be one unambiguous company user with CRM and Projects access. Both departments must be unlocked. A preview lists four steps: contact, Qualified deal, active project, and standard-priority onboarding task. Confirmation runs all four through the transactional execution engine with a sealed receipt. Missing values are requested; existing email/project-code matches stop the workflow instead of silently merging or duplicating records.
- **Find our support SLA policy:** searches published company documents and returns relevant verbatim excerpts, document IDs, titles, departments, and update dates. The assistant does not synthesize missing policy details. Department mappings constrain retrieval (Sales → CRM, Engineering → Projects, Customer Support → Support); Executive documents require an administrator. Unknown department names fail closed. Source documents remain editable in SOP & Knowledge Wiki.
- **Show deals**, then **Assign that to Full Name:** records are referenced by server-held IDs. Multiple records and duplicate colleague names produce choices. Tasks/tickets update assignee; deals/contacts update owner. A preview shows the old and proposed owner. Confirmation rechecks the target snapshot, recipient eligibility, business settings, and current actor permissions. Acknowledgments preserve actionable references; unrelated knowledge searches clear them to avoid stale pronoun resolution. IDs from another company or actor cannot be supplied as conversation context.

Each turn uses `X-Idempotency-Key` and a server revision. Conversation state contains references and pending workflow details, not full query-result datasets. Thread and replay entries have a 30-minute expiry; expired entries are deleted on subsequent requests by that actor. Responses are temporarily persisted for retry recovery. This is not a zero-retention design. Business writes, conversation advancement, and replay results commit together; failures in persistence cannot leave a completed but unrecoverable workflow.

The conversational model receives read-only tools. Only reviewed server-built onboarding/assignment plans can mutate through this endpoint. Clients cannot submit arbitrary plans, tenant IDs, roles, or executable SQL. This release supports customer onboarding and assignment follow-ups; arbitrary cross-department workflow generation, background scheduling, and external messages are not implemented.

Validation: `npm test`, `npm run lint`, and `npm run build`. `npm run ai:workbench-ui-check` uses a synthetic in-memory app and Playwright to check the form, preview, completion, source citations, choices, and mobile overflow. Browser execution requires an environment that permits Chromium processes.
