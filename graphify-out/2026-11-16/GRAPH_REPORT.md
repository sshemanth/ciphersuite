# Graph Report - CipherSuite-main  (2026-11-16)

## Corpus Check
- 232 files · ~207,155 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 21 file(s) not represented in the graph (top: (none) 9, .css 2, .wasm 2)

## Summary
- 1470 nodes · 3488 edges · 97 communities (80 shown, 17 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 55 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `fbb3106f`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Contracts & Schema
- openDatabase
- Graph Intelligence & Cypher
- attestation.test.ts
- Contracts & Schema
- Graph Intelligence & Cypher
- autonomous-ui-check.ts
- dialogueManager.ts
- orchestrator.ts
- Model Adaptation & LoRA
- Security & RBAC Controls
- Web Client & Edge AI
- Web Client & Edge AI
- Wasm Agent Sandbox
- Model Adaptation & LoRA
- Workflow Orchestration & Sagas
- Deployment & Infrastructure
- RFC-8785 / canonical.ts
- schema.ts
- BizAssistantView.tsx
- Graph Intelligence & Cypher
- Model Adaptation & LoRA
- ref_node_fs
- Wasm Agent Sandbox
- package.json / express
- Contracts & Schema
- ModuleKey
- Model Adaptation & LoRA
- Web Client & Edge AI
- scripts / ai:graph
- assistantWorkbench.ts / assignmentRep...
- Web Client & Edge AI
- tsconfig.json / compilerOptions
- Security & RBAC Controls
- LandingPage.tsx
- Workflow Orchestration & Sagas
- orchestrator/package.json
- BizAnalyticsView.tsx
- engine.ts
- Contracts & Schema
- Contracts & Schema
- Workflow Orchestration & Sagas
- contracts.test.ts
- Contracts & Schema
- Security & RBAC Controls
- temporal.integration.ts
- Graph Intelligence & Cypher
- Workflow Orchestration & Sagas
- Wasm Agent Sandbox
- Web Client & Edge AI
- Security & RBAC Controls
- dependencies / compression
- service.ts
- Wasm Agent Sandbox
- Security & RBAC Controls
- devDependencies / esbuild
- BizAutomationView.tsx
- orchestrator/src/main.ts
- Web Client & Edge AI
- Model Adaptation & LoRA
- Security & RBAC Controls
- Graph Intelligence & Cypher
- Security & RBAC Controls
- Security & RBAC Controls
- node.ts
- Contracts & Schema
- Security & RBAC Controls
- Security & RBAC Controls
- autonomous-reality-check.ts
- Model Adaptation & LoRA
- server/app.ts
- vaultExporter.ts / buildCompanyObsidi...
- test-recovery.ts
- Deployment & Infrastructure
- Model Adaptation & LoRA
- Model Adaptation & LoRA
- Model Adaptation & LoRA
- Model Adaptation & LoRA
- backup.sh / backup.sh script
- Workflow Orchestration & Sagas
- engines / node
- Model Adaptation & LoRA
- Model Adaptation & LoRA
- Security & RBAC Controls
- Security & RBAC Controls
- Model Adaptation & LoRA
- Model Adaptation & LoRA
- Deployment & Infrastructure
- Deployment & Infrastructure
- UserProfile
- assistant-workbench-ui-check.ts
- build-classifier.mjs
- verify-light.mjs
- db.ts
- ref_node_assert

## God Nodes (most connected - your core abstractions)
1. `createApp()` - 86 edges
2. `openDatabase()` - 38 edges
3. `PolicyGateError` - 38 edges
4. `ModuleKey` - 38 edges
5. `createId()` - 32 edges
6. `UserProfile` - 32 edges
7. `seedDemoData()` - 29 edges
8. `apiRequest()` - 22 edges
9. `readSession()` - 21 edges
10. `fail()` - 21 edges

## Surprising Connections (you probably didn't know these)
- `HS256 Short-Lived Service Tokens` --semantically_similar_to--> `AI Seal Secret & HMAC Receipt Verification`  [INFERRED] [semantically similar]
  packages/contracts/README.md → docs/autonomous-engine.md
- `TenantModel Multi-Company Isolation Pattern` --semantically_similar_to--> `Client/Server Intent Privacy Boundary`  [INFERRED] [semantically similar]
  docs/django-version-notes.md → packages/contracts/README.md
- `PUT()` --indirect_call--> `parseDepartment()`  [INFERRED]
  apps/web/app/api/config/route.ts → packages/contracts/src/index.ts
- `graphId()` --indirect_call--> `parseOpaqueId()`  [INFERRED]
  services/graph/src/schema.ts → packages/contracts/src/index.ts
- `configurePlatform()` --indirect_call--> `parseDepartment()`  [INFERRED]
  server/platform/bridge.ts → packages/contracts/src/index.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Autonomous Deal Close & Durable Compensation Pattern** — docker_compose_service_orchestrator, docker_compose_service_temporal, packages_contracts_readme_privacy_boundary, docs_adr_0001_modular_autonomous_services_activity_compensation [EXTRACTED 1.00]
- **Autonomous Execution Architecture, Security and Verification Loop** — architecture_spec_five_stage_pipeline, security_spec_threat_control_matrix, spec_acceptance_gates, verification_audit_report [EXTRACTED 1.00]
- **CI/CD Container Build, Signing, and Admission Verification Pipeline** — github_workflows_security_job_publish, github_workflows_security_cosign_signing, deploy_kubernetes_admission_policy [EXTRACTED 1.00]
- **Security Assessment, Remediation, and Assurance Governance Lifecycle** — docs_security_assessment_2026_11_15_security_assessment, docs_security_portable_platform_portable_security_platform, docs_security_programme_security_assurance_programme, docs_security_template_findings_deployment_template_findings [EXTRACTED 1.00]
- **Multi-Tenant Enterprise Isolation and Privacy Boundary Architecture** — docs_django_version_notes_tenant_model_isolation, packages_contracts_readme_privacy_boundary, docs_autonomous_engine_api_ai_execute, docs_adr_0001_modular_autonomous_services_trust_boundaries [INFERRED 0.85]
- **Multi-Tenant Isolation and Defense-in-Depth Mechanisms** — agents_multi_tenant_company_filter, readme_zero_trust_multi_tenant, security_spec_threat_control_matrix [INFERRED 0.85]

## Communities (97 total, 17 thin omitted)

### Community 0 - "Contracts & Schema"
Cohesion: 0.06
Nodes (51): GET(), PUT(), POST(), GET(), dynamic, GET(), GET(), DepartmentPage() (+43 more)

### Community 1 - "openDatabase"
Cohesion: 0.17
Nodes (24): db, extended, fixture(), login(), turn(), fixture(), execute(), login() (+16 more)

### Community 2 - "Graph Intelligence & Cypher"
Cohesion: 0.11
Nodes (22): flagged, report, root, docker, report, scanResources(), parseScannerJson(), structuredFindings() (+14 more)

### Community 3 - "attestation.test.ts"
Cohesion: 0.16
Nodes (13): AttestationError, AttestationPolicy, AttestationVerifier, Challenge, expectedReportData(), fail(), parseAttestationPolicy(), recipientKey() (+5 more)

### Community 4 - "Contracts & Schema"
Cohesion: 0.07
Nodes (29): CONTRACT_VERSION, DEPARTMENT_ENTITIES, DepartmentListInput, DepartmentResource, GRAPH_EDGE_TYPES, GRAPH_NODE_TYPES, GRAPH_RPC_METHODS, GraphDealCloseResult (+21 more)

### Community 5 - "Graph Intelligence & Cypher"
Cohesion: 0.18
Nodes (10): readGraphConfiguration(), secretFile(), app, configuration, server, migrateGraph(), Neo4jHttpTransport, principal (+2 more)

### Community 6 - "autonomous-ui-check.ts"
Cohesion: 0.22
Nodes (6): playwright, address, app, db, server, SCREENSHOT_DIR

### Community 7 - "dialogueManager.ts"
Cohesion: 0.23
Nodes (15): ENTITY_TABLE_MAP, contextsFor(), hashState(), departments, resolveContext(), dateCandidates(), parseSlots(), processDialogue() (+7 more)

### Community 8 - "orchestrator.ts"
Cohesion: 0.22
Nodes (17): formatBusinessBrief(), getBusinessBrief(), callLocalMlxServer(), ChatMessage, executeScopedTool(), filterToolRows(), formatToolResultSummary(), getFilteredToolRegistry() (+9 more)

### Community 9 - "Model Adaptation & LoRA"
Cohesion: 0.13
Nodes (16): calculate_memory_budget(), load_tools(), main(), validate_sample(), audit_for_leaks(), build_raw_records(), format_qwen35_chatml(), format_qwen35_tool_call() (+8 more)

### Community 10 - "Security & RBAC Controls"
Cohesion: 0.14
Nodes (20): errors, asyncRoute(), clearSessionCookie(), createApp(), CreateAppOptions, getClientIp(), parseCookies(), setSessionCookie() (+12 more)

### Community 11 - "Web Client & Edge AI"
Cohesion: 0.06
Nodes (31): dependencies, @mlc-ai/web-llm, next, react, react-dom, server-only, devDependencies, tsx (+23 more)

### Community 12 - "Web Client & Edge AI"
Cohesion: 0.19
Nodes (15): App(), BusinessApp(), CRUD_MODULES, SurfaceMode, AuthScreen(), BizAutomationView(), BizSidebar(), BizTeamView() (+7 more)

### Community 13 - "Wasm Agent Sandbox"
Cohesion: 0.18
Nodes (20): @extism/extism, DEFAULT_LIMITS, inspectGuestMemories(), MAX_INPUT_BYTES, MAX_PLUGIN_BYTES, readUnsigned(), SandboxLimits, SandboxPolicyError (+12 more)

### Community 14 - "Model Adaptation & LoRA"
Cohesion: 0.09
Nodes (26): Deals Pipeline Management, CRM & Sales Operations Interface, Real-time Telemetry & KPIs, Executive Analytics & Reporting Interface, Enterprise Operations Synergy Platform Overview, CipherSuite Enterprise Landing Interface, Finance & Accounting Floor Spec, Finance & Accounting Office Isometric Illustration (+18 more)

### Community 15 - "Workflow Orchestration & Sagas"
Cohesion: 0.25
Nodes (8): BizTeamViewProps, BizTopBar(), ALL_MODULE_KEYS, getModuleDefinition(), MODULE_REGISTRY, AuditLogItem, ModuleDefinition, NotificationItem

### Community 16 - "Deployment & Infrastructure"
Cohesion: 0.09
Nodes (25): Keycloak BackendTLSPolicy, CipherSuite Domain HTTPRoute, Envoy Gateway Edge Routing Manifest, Keycloak Identity HTTPRoute, Keycloak Identity Deployment, Keycloak Kubernetes Identity Resources, Keycloak Isolated Network Policies, PostgreSQL Identity StatefulSet (+17 more)

### Community 17 - "RFC-8785 / canonical.ts"
Cohesion: 0.21
Nodes (18): RFC-8785, calculatePlanHash(), canonicalJson(), sha256Hex(), generateStateDiff(), isSecretKey(), maskSecrets(), RFC-6902 (+10 more)

### Community 18 - "schema.ts"
Cohesion: 0.15
Nodes (16): GRAPH_EDGE_ENDPOINTS, GRAPH_STATUSES, GraphLinkParams, GraphMutationParams, GraphNodeType, GraphTraversalParams, EDGE_ENDPOINTS, EdgeType (+8 more)

### Community 19 - "BizAssistantView.tsx"
Cohesion: 0.21
Nodes (12): AssistantConfiguration, AssistantSettings(), DEPARTMENT_NAMES, BizAssistantView(), ENTITY_NAMES, ExecutionRequest, CustomerOnboardingForm(), Props (+4 more)

### Community 20 - "Graph Intelligence & Cypher"
Cohesion: 0.08
Nodes (24): dependencies, express, tsx, devDependencies, @types/express, @types/node, typescript, engines (+16 more)

### Community 21 - "Model Adaptation & LoRA"
Cohesion: 0.09
Nodes (23): Context Resolver Stage, Dialogue State Machine Contracts, Department-Aware Autonomous Execution Architecture Specification, Execution Plan Contract, Five-Stage Execution Pipeline, Local Schema Knowledge Graph, Policy & SkillSpector Gate Stage, Proof Artifact Generator Stage (+15 more)

### Community 22 - "ref_node_fs"
Cohesion: 0.08
Nodes (24): evidence, graph, graphPath, output, raw, root, snapshot, work (+16 more)

### Community 23 - "Wasm Agent Sandbox"
Cohesion: 0.09
Nodes (22): dependencies, @extism/extism, devDependencies, tsx, @types/node, typescript, engines, node (+14 more)

### Community 24 - "package.json / express"
Cohesion: 0.10
Nodes (20): express, react, react-dom, tsx, @types/express, @types/node, @types/react, @types/react-dom (+12 more)

### Community 25 - "Contracts & Schema"
Cohesion: 0.26
Nodes (11): assertEntitled(), Principal, assertWorkflowOwner(), authorizeIntent(), closeInputFor(), workflowIdFor(), connectGateway(), WorkflowGateway (+3 more)

### Community 26 - "ModuleKey"
Cohesion: 0.11
Nodes (27): BriefSection, RecordRef, ThreadState, EngineExecutionResult, executePlan(), ExecutePlanOptions, executeReadyDialogue(), createRufloSession() (+19 more)

### Community 27 - "Model Adaptation & LoRA"
Cohesion: 0.18
Nodes (19): ActivityRecord, backwards, configurePlatform(), DEPARTMENT_MODULES, effectiveDepartments(), ensurePlatformSchema(), forwards, gateLegacyModules() (+11 more)

### Community 28 - "Web Client & Edge AI"
Cohesion: 0.19
Nodes (13): lucide-react, BizModuleView(), formatCellValue(), TicketReply, BizRecordModal(), BizRecordModalProps, ATTENTION, BAD (+5 more)

### Community 29 - "scripts / ai:graph"
Cohesion: 0.11
Nodes (19): scripts, ai:graph, ai:reality-check, ai:ui-check, ai:workbench-ui-check, build, build:runtime, clean (+11 more)

### Community 30 - "assistantWorkbench.ts / assignmentRep..."
Cohesion: 0.15
Nodes (25): assignmentReply(), captureRefs(), currentUser(), onboardingFields, onboardingForm(), onboardingLabels, onboardingReply(), PendingAssignment (+17 more)

### Community 31 - "Web Client & Edge AI"
Cohesion: 0.11
Nodes (17): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+9 more)

### Community 32 - "tsconfig.json / compilerOptions"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, allowJs, experimentalDecorators, isolatedModules, jsx, lib, module (+9 more)

### Community 33 - "Security & RBAC Controls"
Cohesion: 0.14
Nodes (14): CipherSuite Runtime ConfigMap, Finding F1: Payment Confirmation Forgery & Replay, Finding F2: Unsigned Webhook Status Manipulation, Finding F3: Public Demo Admin Prospect Disclosure, Finding F5: Notification Cross-Module Restriction Bypass, Finding F6: Unbounded Anonymous Contact Write Abuse, Finding F7: Login Rate Limit Bypass via Target Rotation, Finding F8: Malformed Public Payment Process Termination (+6 more)

### Community 34 - "LandingPage.tsx"
Cohesion: 0.27
Nodes (8): LandingPageProps, SECURITY_PILLARS, STACK_COMPARISON, WORKFLOW_STEPS, DEPARTMENT_VISUALS, DepartmentVisualSpec, LANDING_FLOOR_ORDER, OVERVIEW_VISUALS

### Community 35 - "Workflow Orchestration & Sagas"
Cohesion: 0.16
Nodes (14): Caddy Reverse Proxy & TLS Service, CipherSuite Enterprise Application Service, Graph Service, Hyperswitch Payment Router Service, Neo4j Database Service, Orchestrator Service, Orchestrator Worker Service, Wasm Sandbox Service (+6 more)

### Community 36 - "orchestrator/package.json"
Cohesion: 0.06
Nodes (32): @temporalio/client, @temporalio/common, dependencies, express, @temporalio/activity, @temporalio/client, @temporalio/common, @temporalio/worker (+24 more)

### Community 37 - "BizAnalyticsView.tsx"
Cohesion: 0.18
Nodes (14): AuthSession, AuthScreenProps, BizAnalyticsView(), BizAnalyticsViewProps, DEAL_STAGES, ROLE_DESCRIPTIONS, BizSidebarProps, MODULE_ICONS (+6 more)

### Community 38 - "engine.ts"
Cohesion: 0.18
Nodes (17): createId(), executeStockMovement(), hireCandidateToHr(), triggerAutomation(), CompensatingAction, executePlanInternal(), executePlanSync(), IdempotencyError (+9 more)

### Community 39 - "Contracts & Schema"
Cohesion: 0.15
Nodes (12): exports, ./json-rpc, ./node, ./openapi, name, private, scripts, build (+4 more)

### Community 40 - "Contracts & Schema"
Cohesion: 0.15
Nodes (12): compilerOptions, declaration, lib, module, moduleResolution, outDir, rootDir, skipLibCheck (+4 more)

### Community 41 - "Workflow Orchestration & Sagas"
Cohesion: 0.17
Nodes (11): DealCloseInput, @temporalio/workflow, CompensationFailure, DealCloseActivities, DealCloseResult, runDealCloseSaga(), SagaFailure, autonomousDealCloseWorkflow() (+3 more)

### Community 42 - "contracts.test.ts"
Cohesion: 0.25
Nodes (23): assertRedactedText(), fail(), nodeType(), object(), parseDealCloseInput(), parseDepartment(), parseDepartmentList(), parseDepartmentResource() (+15 more)

### Community 43 - "Contracts & Schema"
Cohesion: 0.18
Nodes (10): Domain Documentation Consumption Guide, Ubiquitous Language & Glossary Rule, AI Seal Secret & HMAC Receipt Verification, AI Execute Endpoint (/api/ai/execute), Live Business Attention Briefing (/api/ai/chat), Conversational Customer Onboarding & Assignment (/api/ai/assist), Department-Aware Autonomous Execution Specification, Autonomous Integrations Matrix (Graphify, Ruflo, SkillSpector, OmniRoute) (+2 more)

### Community 44 - "Security & RBAC Controls"
Cohesion: 0.20
Nodes (11): app, attempt(), contactRes, db, demoAgain, leaked, notifyReq, notifyRes (+3 more)

### Community 45 - "temporal.integration.ts"
Cohesion: 0.12
Nodes (9): @temporalio/activity, @temporalio/testing, @temporalio/worker, Config, createActivities(), endpoint(), config, health (+1 more)

### Community 46 - "Graph Intelligence & Cypher"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 47 - "Workflow Orchestration & Sagas"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, esModuleInterop, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 48 - "Wasm Agent Sandbox"
Cohesion: 0.17
Nodes (11): compilerOptions, lib, module, moduleResolution, outDir, rootDir, skipLibCheck, strict (+3 more)

### Community 49 - "Web Client & Edge AI"
Cohesion: 0.31
Nodes (9): ACTION_STYLES, canonicalReceiptValue(), ExecutionReceiptCard(), ExecutionReceiptCardProps, formatIsoTimestamp(), isSensitivePath(), MODULE_STYLES, sanitizeObject() (+1 more)

### Community 50 - "Security & RBAC Controls"
Cohesion: 0.18
Nodes (11): Executive Enterprise Color System, Low-Contrast Depth and Soft Geometry, Executive Precision Design System, Enterprise Typographic Hierarchy, Twelve-Control Security Assurance Register (CS-01 to CS-12), CipherSuite HTML Entrypoint, System Font Fallback Policy (No External Fonts), Semgrep Rule: no-eval (+3 more)

### Community 51 - "dependencies / compression"
Cohesion: 0.18
Nodes (11): dependencies, compression, express, lucide-react, motion, react, react-dom, @tailwindcss/vite (+3 more)

### Community 52 - "service.ts"
Cohesion: 0.26
Nodes (12): NODE_DEPARTMENTS, createGraphApp(), GraphInputError, mutationInput, GraphConflictError, GraphToolService, CypherStatement, firstRow() (+4 more)

### Community 53 - "Wasm Agent Sandbox"
Cohesion: 0.27
Nodes (10): binary, body, func(), imports, names, section(), str(), types (+2 more)

### Community 54 - "Security & RBAC Controls"
Cohesion: 0.20
Nodes (10): Kyverno Release Signature Verification ClusterPolicy, Sigstore Rekor Cosign Verification Rule, Checkov IaC Scanner, Cosign Container Signature & Attestation, Candidate Signing and Publication Job, Security Verification Job, Security Gates CI/CD Pipeline, Semgrep SAST Scanner (+2 more)

### Community 55 - "devDependencies / esbuild"
Cohesion: 0.20
Nodes (10): devDependencies, esbuild, playwright, tailwindcss, @types/compression, @types/express, @types/node, @types/react (+2 more)

### Community 56 - "BizAutomationView.tsx"
Cohesion: 0.25
Nodes (8): ToolMetadata, Props, ACTION_LABELS, AutomationRule, BizAutomationViewProps, TRIGGER_LABELS, BizModuleViewProps, UserRole

### Community 57 - "orchestrator/src/main.ts"
Cohesion: 0.31
Nodes (6): OrchestratorConfig, port(), readConfig(), serviceUrl(), config, server

### Community 58 - "Web Client & Edge AI"
Cohesion: 0.31
Nodes (8): SECURITY_CONTACT, SECURITY_CONTROLS, SECURITY_METRICS, SECURITY_PILLARS, SECURITY_REVIEW_DATE, SecurityControl, SecurityMetric, SecurityPillar

### Community 59 - "Model Adaptation & LoRA"
Cohesion: 0.22
Nodes (7): Agent Architecture and Development Guide, Issue Tracker Triage Label System, CipherSuite Enterprise Platform Overview, Core Operational Business Modules Registry, Spreadsheet Formula Injection Defense in CSV Exports, Salted scrypt Password Security with Constant-Time Verification, SHA-256 Tamper-Proof Sessions with Secure Cookies

### Community 60 - "Security & RBAC Controls"
Cohesion: 0.22
Nodes (7): esbuild, builtins, components, licenses, lock, output, packages

### Community 61 - "Graph Intelligence & Cypher"
Cohesion: 0.31
Nodes (3): DealGraphState, GraphClient, GraphRollback

### Community 62 - "Security & RBAC Controls"
Cohesion: 0.25
Nodes (4): app, assistant, db, layer

### Community 63 - "Security & RBAC Controls"
Cohesion: 0.25
Nodes (8): OWASP ASVS 5.0.0 Target Plan, Incident Response and Post-Mortem Process, Security Assurance Programme Specification, Automated Security Verification Runner (npm run security:verify), Checkov Cloud IaC Triage Matrix, Checkov Deployment Template Findings Document, Private Security Finding Template, Privacy and Data Processing Inventory Template

### Community 64 - "node.ts"
Cohesion: 0.52
Nodes (5): ContractError, secretKey(), signPrincipalToken(), TokenOptions, verifyPrincipalToken()

### Community 65 - "Contracts & Schema"
Cohesion: 0.29
Nodes (6): Temporal Activity Compensation Pattern, Autonomous Trust Boundaries, Bounded WebAssembly Agent Sandbox, BizSuite Django Architecture Reference, Generic Views and Module Registry Pattern, Client/Server Intent Privacy Boundary

### Community 66 - "Security & RBAC Controls"
Cohesion: 0.29
Nodes (4): app, codes, db, layer

### Community 67 - "Security & RBAC Controls"
Cohesion: 0.33
Nodes (3): password, suffix, tenants

### Community 68 - "autonomous-reality-check.ts"
Cohesion: 0.29
Nodes (4): address, app, db, tcp

### Community 69 - "Model Adaptation & LoRA"
Cohesion: 0.40
Nodes (5): GitHub Issue Tracker Operations Guide, Pull Requests Triage Policy, Wayfinding Issue Operations, Canonical Triage Labels Specification, Triage Roles to Labels Mapping

### Community 70 - "server/app.ts"
Cohesion: 0.13
Nodes (22): Express, Request, answerExecutiveQuestion(), buildDeterministicBriefing(), formatMoney(), CipherAiResponse, CitationItem, processZeroHallucinationQuery() (+14 more)

### Community 71 - "vaultExporter.ts / buildCompanyObsidi..."
Cohesion: 0.60
Nodes (4): buildCompanyObsidianVault(), crc32(), CRC_TABLE, createZipArchive()

### Community 72 - "test-recovery.ts"
Cohesion: 0.29
Nodes (4): output, report, source, work

### Community 75 - "Model Adaptation & LoRA"
Cohesion: 0.67
Nodes (3): Dependabot GitHub Actions Updates, Dependabot Configuration, Dependabot NPM Dependency Updates

### Community 91 - "UserProfile"
Cohesion: 0.35
Nodes (8): AuthenticatedContext, departments, readBusinessConfiguration(), writeBusinessConfiguration(), nouns, routeConversation(), integrationStatus(), UserProfile

### Community 92 - "assistant-workbench-ui-check.ts"
Cohesion: 0.13
Nodes (10): app, {baseUrl,unregister}, db, app, db, port, server, createProductionApp() (+2 more)

### Community 93 - "build-classifier.mjs"
Cohesion: 0.20
Nodes (8): binary, close, directory, instructions, name, section(), transform, uleb()

### Community 94 - "verify-light.mjs"
Cohesion: 0.18
Nodes (7): files, forbidden, root, violations, walk(), repository, secret()

### Community 96 - "db.ts"
Cohesion: 0.11
Nodes (16): db, p, rows, db, prod, results, summary, db (+8 more)

### Community 97 - "ref_node_assert"
Cohesion: 0.14
Nodes (7): root, walk(), app, db, { createProductionApp }, key, principal

## Knowledge Gaps
- **130 isolated node(s):** `react`, `react-dom`, `@types/node`, `@types/react`, `@types/react-dom` (+125 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 664 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **17 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `Contracts & Schema` to `Web Client & Edge AI`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **What connects `react`, `react-dom`, `@types/node` to the rest of the system?**
  _130 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Contracts & Schema` be split into smaller, more focused modules?**
  _Cohesion score 0.056687565308254965 - nodes in this community are weakly interconnected._
- **Why does `compression` connect `package.json / express` to `server/app.ts`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._
- **Should `Graph Intelligence & Cypher` be split into smaller, more focused modules?**
  _Cohesion score 0.10837438423645321 - nodes in this community are weakly interconnected._
- **Why does `ModuleKey` connect `ModuleKey` to `LandingPage.tsx`, `BizAnalyticsView.tsx`, `server/app.ts`, `dialogueManager.ts`, `orchestrator.ts`, `engine.ts`, `Model Adaptation & LoRA`, `Web Client & Edge AI`, `Workflow Orchestration & Sagas`, `BizAssistantView.tsx`, `BizAutomationView.tsx`, `UserProfile`, `Web Client & Edge AI`, `assistantWorkbench.ts / assignmentRep...`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `Contracts & Schema` be split into smaller, more focused modules?**
  _Cohesion score 0.06896551724137931 - nodes in this community are weakly interconnected._