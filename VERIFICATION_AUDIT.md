# Autonomous execution verification audit

Review date: 15 November 2026. Scope: the implementation in this workspace and the bounded workflows documented in `docs/autonomous-engine.md`.

## Assessment

Single-chat redesign verification on 16 November 2026: all 90 tests, TypeScript checks and
the production build pass. New API coverage verifies question/action routing, current actor
and company department restrictions, ambiguous product selection, injection/authentication
rejection, and a routed Inventory product executed with a valid proof. Bare commands skip
model extraction. The browser script now covers the single input, questions during slot
filling, the company-settings dialog and expandable receipts, but could not be executed here:
the environment denies Chromium's macOS MachPortRendezvous bootstrap. Visual QA and live
external workflow checks remain outstanding; no browser pass is claimed.

Continuation on 16 November 2026: all 86 automated tests, TypeScript checks and the frontend
build pass. Regression coverage includes Finance-only department access, expense date
normalization and ambiguous-date recovery, bounded reasoning-model budgets with truncation
rejection, and actual local product execution for General/SaaS Inventory through required
registry fields. Department selector and suggestion UI changes have not been browser-verified
in this restricted environment. The user supplied successful live scanner and model extraction
outputs and a Ruflo initialization result; a full live Ruflo workflow remains unverified.

The supported local execution core passes its automated acceptance gates: business/department context resolution, targeted multi-turn slot filling, live tenant-scoped suggestion chips, immediate execution after `READY`, atomic SQLite rollback, actor-bound idempotency, and full-content cryptographic receipts. No unresolved release blocker was found in that bounded scope after the corrections below.

This is **not** certification that the entire requested third-party autonomous stack is deployed or production-ready. External services, deployment security, unsupported conversational operations, and the limits below remain outside the verified result. Pattern screening and finite tests do not establish perfect injection detection or zero hallucination.

## Executed checks

| Check | Observed result | Coverage and limit |
| --- | --- | --- |
| `npm run lint` | Passed, exit 0 | TypeScript checks |
| `npm test` | 80 passed, 0 failed; exit 0 | Existing application/security/production tests plus dialogue, execution security, runtime adapter, and API acceptance regressions |
| `npm run build` | Passed, exit 0; Vite processed 1,682 modules | Production frontend build, not a deployed environment |
| `npm run ai:graph` | Actual code-only local Graphify extraction; 564 nodes, 1,591 edges | No LLM extraction. Three Terraform files lack an optional parser. AST graph supplements the trusted live schema graph; it does not authorize execution. |
| Two-scenario in-process API check | Passed, exit 0 | `npm run ai:reality-check`: SaaS Sales and Retail Inventory both ask scoped follow-ups, execute at READY, and return verified receipts. The complete SaaS command executes without a follow-up. |
| Live two-scenario API check | Blocked by environment | `npm run ai:reality-check -- --tcp` fails before serving requests with `listen EPERM` on `127.0.0.1`. Live TCP verification remains outstanding. |
| Browser workflow check | Blocked by environment | `npm run ai:ui-check` builds successfully but fails to start its loopback fixture with `listen EPERM`. Browser behavior and visual layout remain unverified in this continuation. |

The full suite includes 17 dialogue tests, 7 execution-security tests and 5 runtime-integration tests. Runtime integrations use fixtures or unavailable-service checks; those tests do not prove compatibility with real external deployments.

Continuation verification on 15 November 2026 reran TypeScript checks, all 80 tests, the production frontend build, both in-process business scenarios, and `git diff --check` successfully. The two loopback checks above were attempted and blocked by the execution environment; no claim of successful browser or live TCP verification is made.

## Independently reviewed corrections

| Finding | Implemented correction and evidence |
| --- | --- |
| A lost final-turn response made an exact retry stale | Initial and final-turn request fingerprints recover the stored dialogue/plan; changed requests and stale unrelated turns remain rejected. Execution replays return the original receipt. |
| Scanner/model/coordinator awaits could leave authorization stale | The transactional policy gate rereads current actor role/modules and resolves current stored business, currency, department and schema context before writing. |
| Complete Support tickets omitted a required technical timestamp | Server-generated `created_at` is added when the trusted mapped schema declares it; no business slot is fabricated. |
| Price/quantity parsing silently accepted malformed numeric prefixes | Entire numeric tokens are validated and conflicting values remain ambiguous. Independent reproduction of `stock 12abc` and `price 1.2e3` now returns `AMBIGUOUS`, preserves the original invalid slot, and produces no executable plan. Currency minor units are validated, including JPY and KWD. |
| Receipt verification accepted malformed hexadecimal suffixes | Strict canonical 64-character lowercase hex checks occur before decoding. Full receipt digest and HMAC bind actor, tenant, status, context stamps, plan hash, records, diffs and rollback details. |
| Historical artifact reads ignored company department locks | Proof and execution reads require the owning actor, current user permission and current company department unlocks. |
| Ruflo trajectory calls used separate sessions and unparsed MCP envelopes | The adapter maintains one MCP session, decodes structured/text results, requires a trajectory ID and closes the session. A protocol fixture checks this behavior; real Ruflo remains unverified. |

Business changes, dependent local service effects, proof persistence and audit persistence are covered by SQLite savepoints. Mid-workflow failure rolls back the business savepoint; tests cover onboarding and automation side effects. Receipt UPDATE/DELETE triggers provide application-level append-only protection. These are local database guarantees, not distributed rollback or database-administrator-proof immutability.

## Actual integration status

| Requested technology | Verified implementation | Remaining boundary |
| --- | --- | --- |
| Ruflo | Optional allowlisted MCP coordination/trajectory adapter; trusted local workers own writes | Real server/tools and operational behavior have not been smoke-tested. No production swarm is connected by default. |
| Graphify / Codegraph | Actual Graphify code-only extraction plus source/graph digest manifest; live SQLite schema graph drives validation | Partial Terraform parser coverage; generated AST artifacts are not policy authority. |
| SkillSpector | Optional absolute-path upstream CLI adapter with static JSON scan and strict findings/coverage gates; missing-required scanner fails closed | No installed upstream scanner success run was verified. Local rules are explicitly a local guard. |
| Claude-Mem / AgentMemory | Compressed, AES-256-GCM local trajectory/reference memory with tenant/actor/department scope | Claude-Mem and AgentMemory are not connected. Memory requires an explicit key and otherwise stays disabled. |
| OmniRoute / caveman | Optional OpenAI-compatible grounded source-span extraction; minimal schema context; local default uses no model calls | Actual provider not smoke-tested; no caveman package or measured token-savings claim. |
| ToolJet / React | Native light React conversation, business setup, suggestion chips and receipt verification | No ToolJet deployment or integration was exercised. React is the implemented UI alternative. |

## Remaining feature and operational limits

- Conversational execution supports SaaS plan and Retail product creation plus the documented registry-driven create workflows. Arbitrary conversational update/delete, multi-step natural-language workflows and external message delivery are not exposed. Multi-step rollback is verified through the trusted execution API in tests.
- Marketing has no repository module and remains unavailable. The assistant cannot grant access or unlock a nonexistent department.
- Administrators must explicitly configure business type, currency, unlocked departments and real catalogs/warehouses. No company is silently classified or assigned a currency.
- Production requires a stable high-entropy `AI_SEAL_SECRET`. Development's ephemeral key cannot authenticate old receipts after a restart. HMAC verification authenticates through the trusted server, not a public-key signature.
- Database-owner compromise, WORM storage, deployment TLS/reverse-proxy behavior, provider availability, key rotation/history, backup restoration, load behavior and external distributed compensation were not established by these checks.
- Encrypted optional trajectory memory does not encrypt the rest of the SQLite database or dialogue/business records at rest.
- No production deployment, external email or other person-directed action was performed during verification.

The implementation and acceptance evidence support the documented local workflows. They do not support a blanket claim that every technology and capability in the original mission is complete or deployed.
