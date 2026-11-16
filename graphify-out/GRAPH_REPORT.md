# Graph Report - CipherSuite-main  (2026-11-17)

## Corpus Check
- 244 files · ~274,594 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 21 file(s) not represented in the graph (top: (none) 9, .css 2, .wasm 2)

## Summary
- 1590 nodes · 3891 edges · 108 communities (87 shown, 21 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 58 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0fbd30f3`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- DepartmentWorkbench.tsx
- db.ts
- verify-all.mjs
- attestation.test.ts
- Contracts & Schema
- engine.ts
- lib/server.ts
- PolicyGateError
- createId
- Model Adaptation & LoRA
- server/app.ts
- Web Client & Edge AI
- Web Client & Edge AI
- Wasm Agent Sandbox
- Model Adaptation & LoRA
- dependencies
- Deployment & Infrastructure
- execution.test.ts
- bridge.ts
- ProofReceipt
- Graph Intelligence & Cypher
- Model Adaptation & LoRA
- DealCloseInput
- BizAssistantView.tsx
- package.json / express
- contracts.test.ts
- ref_node_assert
- ExecutionReceiptCard.tsx
- Web Client & Edge AI
- scripts / ai:graph
- assistantWorkbench.ts / assignmentRep...
- Web Client & Edge AI
- tsconfig.json / compilerOptions
- Security & RBAC Controls
- BizAnalyticsView.tsx
- Workflow Orchestration & Sagas
- orchestrator/package.json
- bizsuite.ts
- contracts.test.ts
- Contracts & Schema
- Contracts & Schema
- DealCloseInput
- build-context-graph.mjs
- Contracts & Schema
- Security & RBAC Controls
- temporal.integration.ts
- Graph Intelligence & Cypher
- Workflow Orchestration & Sagas
- Wasm Agent Sandbox
- ref_node_sqlite
- Security & RBAC Controls
- dependencies / compression
- ref_node_fs
- Wasm Agent Sandbox
- Security & RBAC Controls
- devDependencies / esbuild
- payment-proof.ts
- [department]/page.tsx
- Web Client & Edge AI
- Model Adaptation & LoRA
- Security & RBAC Controls
- Graph Intelligence & Cypher
- Security & RBAC Controls
- Security & RBAC Controls
- scripts
- Contracts & Schema
- Security & RBAC Controls
- Security & RBAC Controls
- devDependencies
- Model Adaptation & LoRA
- BizVerticalsView.tsx
- vaultExporter.ts / buildCompanyObsidi...
- CIPHERSUITE MULTI-VERTICAL ARCHITECTURE BLUEPRINT (`VERTICAL_BLUEPRINT.md`)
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
- createId
- server.ts
- schema.ts
- testFetch
- neo4j.integration.ts
- provision-company.ts
- build-classifier.mjs
- autonomous-ui-check.ts
- activities.ts
- verify-light.mjs
- mineruService.ts
- UserProfile
- link-identity.ts
- privacy.ts
- cipherAi.ts
- scripts
- layout.tsx

## God Nodes (most connected - your core abstractions)
1. `createApp()` - 108 edges
2. `openDatabase()` - 45 edges
3. `createId()` - 44 edges
4. `ModuleKey` - 40 edges
5. `UserProfile` - 40 edges
6. `PolicyGateError` - 38 edges
7. `seedDemoData()` - 36 edges
8. `apiRequest()` - 36 edges
9. `testFetch()` - 27 edges
10. `registerTestApp()` - 24 edges

## Surprising Connections (you probably didn't know these)
- `2.1 Core Table Upgrades (`companies` & `users`)` --references--> `initializeSchema()`  [INFERRED]
  VERTICAL_BLUEPRINT.md → server/db.ts
- `5. Frontend & Portal Architecture (`src/`)` --references--> `Company`  [INFERRED]
  VERTICAL_BLUEPRINT.md → src/types/bizsuite.ts
- `5. Frontend & Portal Architecture (`src/`)` --references--> `UserRole`  [INFERRED]
  VERTICAL_BLUEPRINT.md → src/types/bizsuite.ts
- `HS256 Short-Lived Service Tokens` --semantically_similar_to--> `AI Seal Secret & HMAC Receipt Verification`  [INFERRED] [semantically similar]
  packages/contracts/README.md → docs/autonomous-engine.md
- `TenantModel Multi-Company Isolation Pattern` --semantically_similar_to--> `Client/Server Intent Privacy Boundary`  [INFERRED] [semantically similar]
  docs/django-version-notes.md → packages/contracts/README.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Autonomous Deal Close & Durable Compensation Pattern** — docker_compose_service_orchestrator, docker_compose_service_temporal, packages_contracts_readme_privacy_boundary, docs_adr_0001_modular_autonomous_services_activity_compensation [EXTRACTED 1.00]
- **Autonomous Execution Architecture, Security and Verification Loop** — architecture_spec_five_stage_pipeline, security_spec_threat_control_matrix, spec_acceptance_gates, verification_audit_report [EXTRACTED 1.00]
- **CI/CD Container Build, Signing, and Admission Verification Pipeline** — github_workflows_security_job_publish, github_workflows_security_cosign_signing, deploy_kubernetes_admission_policy [EXTRACTED 1.00]
- **Security Assessment, Remediation, and Assurance Governance Lifecycle** — docs_security_assessment_2026_11_15_security_assessment, docs_security_portable_platform_portable_security_platform, docs_security_programme_security_assurance_programme, docs_security_template_findings_deployment_template_findings [EXTRACTED 1.00]
- **Multi-Tenant Enterprise Isolation and Privacy Boundary Architecture** — docs_django_version_notes_tenant_model_isolation, packages_contracts_readme_privacy_boundary, docs_autonomous_engine_api_ai_execute, docs_adr_0001_modular_autonomous_services_trust_boundaries [INFERRED 0.85]
- **Multi-Tenant Isolation and Defense-in-Depth Mechanisms** — agents_multi_tenant_company_filter, readme_zero_trust_multi_tenant, security_spec_threat_control_matrix [INFERRED 0.85]

## Communities (108 total, 21 thin omitted)

### Community 0 - "DepartmentWorkbench.tsx"
Cohesion: 0.15
Nodes (15): DepartmentWorkbench(), RecordReference, WorkerReply, WorkflowState, EntitlementSettings(), Department(), Department(), Department() (+7 more)

### Community 1 - "db.ts"
Cohesion: 0.24
Nodes (18): db, p, rows, startTestServer(), hashPassword(), initializeSchema(), openDatabase(), createTestFixture() (+10 more)

### Community 2 - "verify-all.mjs"
Cohesion: 0.11
Nodes (22): flagged, report, root, docker, report, scanResources(), parseScannerJson(), structuredFindings() (+14 more)

### Community 3 - "attestation.test.ts"
Cohesion: 0.16
Nodes (13): AttestationError, AttestationPolicy, AttestationVerifier, Challenge, expectedReportData(), fail(), parseAttestationPolicy(), recipientKey() (+5 more)

### Community 4 - "Contracts & Schema"
Cohesion: 0.09
Nodes (47): assertRedactedText(), CONTRACT_VERSION, DEPARTMENT_ENTITIES, DepartmentListInput, DepartmentResource, fail(), GRAPH_EDGE_TYPES, GRAPH_NODE_TYPES (+39 more)

### Community 5 - "engine.ts"
Cohesion: 0.15
Nodes (14): CompensatingAction, ExecutePlanOptions, executePlanSync(), IdempotencyError, parseIntent(), resolveReferences(), resolveStep(), splitPromptClauses() (+6 more)

### Community 6 - "lib/server.ts"
Cohesion: 0.32
Nodes (15): GET(), PUT(), POST(), GET(), dynamic, GET(), GET(), assertSameOrigin() (+7 more)

### Community 7 - "PolicyGateError"
Cohesion: 0.16
Nodes (19): departments, readBusinessConfiguration(), writeBusinessConfiguration(), nouns, routeConversation(), executePlan(), scanUntrustedInput(), executeReadyDialogue() (+11 more)

### Community 8 - "createId"
Cohesion: 0.10
Nodes (33): BriefSection, formatBusinessBrief(), getBusinessBrief(), DESTRUCTIVE_TOOLS, DeterministicPipelineResponse, executeDeterministicAction(), generateLangGraphPythonScript(), generateN8nWorkflowJson() (+25 more)

### Community 9 - "Model Adaptation & LoRA"
Cohesion: 0.13
Nodes (16): calculate_memory_budget(), load_tools(), main(), validate_sample(), audit_for_leaks(), build_raw_records(), format_qwen35_chatml(), format_qwen35_tool_call() (+8 more)

### Community 10 - "server/app.ts"
Cohesion: 0.12
Nodes (31): asyncRoute(), clearSessionCookie(), createApp(), CreateAppOptions, Express, getClientIp(), isInternalRole(), parseCookies() (+23 more)

### Community 11 - "Web Client & Edge AI"
Cohesion: 0.08
Nodes (24): dependencies, @mlc-ai/web-llm, next, react, react-dom, server-only, devDependencies, tsx (+16 more)

### Community 12 - "Web Client & Edge AI"
Cohesion: 0.17
Nodes (17): App(), BusinessApp(), CRUD_MODULES, SurfaceMode, AuthScreen(), BizAutomationView(), BizSidebar(), isExternalRole() (+9 more)

### Community 13 - "Wasm Agent Sandbox"
Cohesion: 0.07
Nodes (42): @extism/extism, dependencies, @extism/extism, devDependencies, tsx, @types/node, typescript, engines (+34 more)

### Community 14 - "Model Adaptation & LoRA"
Cohesion: 0.09
Nodes (26): Deals Pipeline Management, CRM & Sales Operations Interface, Real-time Telemetry & KPIs, Executive Analytics & Reporting Interface, Enterprise Operations Synergy Platform Overview, CipherSuite Enterprise Landing Interface, Finance & Accounting Floor Spec, Finance & Accounting Office Isometric Illustration (+18 more)

### Community 15 - "dependencies"
Cohesion: 0.25
Nodes (8): dependencies, express, @temporalio/activity, @temporalio/client, @temporalio/common, @temporalio/worker, @temporalio/workflow, tsx

### Community 16 - "Deployment & Infrastructure"
Cohesion: 0.09
Nodes (25): Keycloak BackendTLSPolicy, CipherSuite Domain HTTPRoute, Envoy Gateway Edge Routing Manifest, Keycloak Identity HTTPRoute, Keycloak Identity Deployment, Keycloak Kubernetes Identity Resources, Keycloak Isolated Network Policies, PostgreSQL Identity StatefulSet (+17 more)

### Community 17 - "execution.test.ts"
Cohesion: 0.20
Nodes (20): RFC-8785, calculatePlanHash(), canonicalJson(), sha256Hex(), generateStateDiff(), isSecretKey(), maskSecrets(), RFC-6902 (+12 more)

### Community 18 - "bridge.ts"
Cohesion: 0.18
Nodes (20): ActivityRecord, backwards, configurePlatform(), DEPARTMENT_MODULES, effectiveDepartments(), ensurePlatformSchema(), forwards, gateLegacyModules() (+12 more)

### Community 19 - "ProofReceipt"
Cohesion: 0.33
Nodes (7): EngineExecutionResult, Message, Props, WorkbenchResponse, AssistantRoute, DialogueState, ProofReceipt

### Community 20 - "Graph Intelligence & Cypher"
Cohesion: 0.08
Nodes (24): dependencies, express, tsx, devDependencies, @types/express, @types/node, typescript, engines (+16 more)

### Community 21 - "Model Adaptation & LoRA"
Cohesion: 0.09
Nodes (23): Context Resolver Stage, Dialogue State Machine Contracts, Department-Aware Autonomous Execution Architecture Specification, Execution Plan Contract, Five-Stage Execution Pipeline, Local Schema Knowledge Graph, Policy & SkillSpector Gate Stage, Proof Artifact Generator Stage (+15 more)

### Community 22 - "DealCloseInput"
Cohesion: 0.44
Nodes (3): DealCloseInput, DealCloseActivities, runDealCloseSaga()

### Community 23 - "BizAssistantView.tsx"
Cohesion: 0.15
Nodes (17): MatchResult, ToolMetadata, AssistantConfiguration, AssistantSettings(), DEPARTMENT_NAMES, BizAssistantView(), ENTITY_NAMES, FRIENDLY_NODE_LABELS (+9 more)

### Community 24 - "package.json / express"
Cohesion: 0.10
Nodes (20): express, react, react-dom, tsx, @types/express, @types/node, @types/react, @types/react-dom (+12 more)

### Community 25 - "contracts.test.ts"
Cohesion: 0.21
Nodes (13): assertEntitled(), Principal, assertWorkflowOwner(), authorizeIntent(), closeInputFor(), workflowIdFor(), connectGateway(), WorkflowGateway (+5 more)

### Community 26 - "ref_node_assert"
Cohesion: 0.14
Nodes (11): root, walk(), address, app, db, tcp, db, extended (+3 more)

### Community 27 - "ExecutionReceiptCard.tsx"
Cohesion: 0.24
Nodes (11): ACTION_STYLES, canonicalReceiptValue(), ExecutionReceiptCard(), ExecutionReceiptCardProps, formatIsoTimestamp(), isSensitivePath(), MODULE_STYLES, sanitizeObject() (+3 more)

### Community 28 - "Web Client & Edge AI"
Cohesion: 0.22
Nodes (11): BizModuleView(), formatCellValue(), TicketReply, BizRecordModal(), BizRecordModalProps, ATTENTION, BAD, BizStatusBadge() (+3 more)

### Community 29 - "scripts / ai:graph"
Cohesion: 0.11
Nodes (19): scripts, ai:graph, ai:reality-check, ai:ui-check, ai:workbench-ui-check, build, build:runtime, clean (+11 more)

### Community 30 - "assistantWorkbench.ts / assignmentRep..."
Cohesion: 0.16
Nodes (21): assignmentReply(), captureRefs(), currentUser(), onboardingFields, onboardingForm(), onboardingLabels, onboardingReply(), PendingAssignment (+13 more)

### Community 31 - "Web Client & Edge AI"
Cohesion: 0.11
Nodes (17): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+9 more)

### Community 32 - "tsconfig.json / compilerOptions"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, allowJs, experimentalDecorators, isolatedModules, jsx, lib, module (+9 more)

### Community 33 - "Security & RBAC Controls"
Cohesion: 0.14
Nodes (14): CipherSuite Runtime ConfigMap, Finding F1: Payment Confirmation Forgery & Replay, Finding F2: Unsigned Webhook Status Manipulation, Finding F3: Public Demo Admin Prospect Disclosure, Finding F5: Notification Cross-Module Restriction Bypass, Finding F6: Unbounded Anonymous Contact Write Abuse, Finding F7: Login Rate Limit Bypass via Target Rotation, Finding F8: Malformed Public Payment Process Termination (+6 more)

### Community 34 - "BizAnalyticsView.tsx"
Cohesion: 0.15
Nodes (14): ACTION_LABELS, AutomationRule, BizAutomationViewProps, TRIGGER_LABELS, IsometricImageProps, CURRENCY_CONVERSION, LandingPageProps, LandingPageTab (+6 more)

### Community 35 - "Workflow Orchestration & Sagas"
Cohesion: 0.16
Nodes (14): Caddy Reverse Proxy & TLS Service, CipherSuite Enterprise Application Service, Graph Service, Hyperswitch Payment Router Service, Neo4j Database Service, Orchestrator Service, Orchestrator Worker Service, Wasm Sandbox Service (+6 more)

### Community 36 - "orchestrator/package.json"
Cohesion: 0.14
Nodes (13): @temporalio/client, @temporalio/common, engines, node, express, tsx, @types/express, @types/node (+5 more)

### Community 37 - "bizsuite.ts"
Cohesion: 0.15
Nodes (19): lucide-react, DEAL_STAGES, ROLE_DESCRIPTIONS, EXTERNAL_ROLE_LABELS, MODULE_ICONS, WorkspaceView, BizTeamViewProps, BizTopBar() (+11 more)

### Community 38 - "contracts.test.ts"
Cohesion: 0.18
Nodes (11): ContractError, parseGraphRpcRequest(), parseJsonRpcRequest(), parsePrincipal(), secretKey(), signPrincipalToken(), TokenOptions, verifyPrincipalToken() (+3 more)

### Community 39 - "Contracts & Schema"
Cohesion: 0.15
Nodes (12): exports, ./json-rpc, ./node, ./openapi, name, private, scripts, build (+4 more)

### Community 40 - "Contracts & Schema"
Cohesion: 0.15
Nodes (12): compilerOptions, declaration, lib, module, moduleResolution, outDir, rootDir, skipLibCheck (+4 more)

### Community 41 - "DealCloseInput"
Cohesion: 0.19
Nodes (8): @temporalio/workflow, CompensationFailure, DealCloseResult, SagaFailure, autonomousDealCloseWorkflow(), forward, rollback, input

### Community 42 - "build-context-graph.mjs"
Cohesion: 0.29
Nodes (6): evidence, graph, graphPath, output, raw, root

### Community 43 - "Contracts & Schema"
Cohesion: 0.18
Nodes (10): Domain Documentation Consumption Guide, Ubiquitous Language & Glossary Rule, AI Seal Secret & HMAC Receipt Verification, AI Execute Endpoint (/api/ai/execute), Live Business Attention Briefing (/api/ai/chat), Conversational Customer Onboarding & Assignment (/api/ai/assist), Department-Aware Autonomous Execution Specification, Autonomous Integrations Matrix (Graphify, Ruflo, SkillSpector, OmniRoute) (+2 more)

### Community 44 - "Security & RBAC Controls"
Cohesion: 0.20
Nodes (11): app, attempt(), contactRes, db, demoAgain, leaked, notifyReq, notifyRes (+3 more)

### Community 46 - "Graph Intelligence & Cypher"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 47 - "Workflow Orchestration & Sagas"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, esModuleInterop, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 48 - "Wasm Agent Sandbox"
Cohesion: 0.17
Nodes (11): compilerOptions, lib, module, moduleResolution, outDir, rootDir, skipLibCheck, strict (+3 more)

### Community 49 - "ref_node_sqlite"
Cohesion: 0.16
Nodes (23): ENTITY_TABLE_MAP, contextsFor(), preview(), ThreadState, hashState(), departments, resolveContext(), dateCandidates() (+15 more)

### Community 50 - "Security & RBAC Controls"
Cohesion: 0.18
Nodes (11): Executive Enterprise Color System, Low-Contrast Depth and Soft Geometry, Executive Precision Design System, Enterprise Typographic Hierarchy, Twelve-Control Security Assurance Register (CS-01 to CS-12), CipherSuite HTML Entrypoint, System Font Fallback Policy (No External Fonts), Semgrep Rule: no-eval (+3 more)

### Community 51 - "dependencies / compression"
Cohesion: 0.18
Nodes (11): dependencies, compression, express, lucide-react, motion, react, react-dom, @tailwindcss/vite (+3 more)

### Community 52 - "ref_node_fs"
Cohesion: 0.07
Nodes (24): playwright, SCREENSHOT_DIR, snapshot, work, names, output, report, target (+16 more)

### Community 53 - "Wasm Agent Sandbox"
Cohesion: 0.27
Nodes (10): binary, body, func(), imports, names, section(), str(), types (+2 more)

### Community 54 - "Security & RBAC Controls"
Cohesion: 0.20
Nodes (10): Kyverno Release Signature Verification ClusterPolicy, Sigstore Rekor Cosign Verification Rule, Checkov IaC Scanner, Cosign Container Signature & Attestation, Candidate Signing and Publication Job, Security Verification Job, Security Gates CI/CD Pipeline, Semgrep SAST Scanner (+2 more)

### Community 55 - "devDependencies / esbuild"
Cohesion: 0.20
Nodes (10): devDependencies, esbuild, playwright, tailwindcss, @types/compression, @types/express, @types/node, @types/react (+2 more)

### Community 57 - "[department]/page.tsx"
Cohesion: 0.20
Nodes (11): DepartmentPage(), modules, Home(), WorkspaceShell(), availableModules(), MODULES, requireModule(), nextConfig (+3 more)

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

### Community 64 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, start, test, test:temporal, typecheck, worker

### Community 65 - "Contracts & Schema"
Cohesion: 0.29
Nodes (6): Temporal Activity Compensation Pattern, Autonomous Trust Boundaries, Bounded WebAssembly Agent Sandbox, BizSuite Django Architecture Reference, Generic Views and Module Registry Pattern, Client/Server Intent Privacy Boundary

### Community 66 - "Security & RBAC Controls"
Cohesion: 0.29
Nodes (4): app, codes, db, layer

### Community 67 - "Security & RBAC Controls"
Cohesion: 0.33
Nodes (3): password, suffix, tenants

### Community 68 - "devDependencies"
Cohesion: 0.40
Nodes (5): devDependencies, @temporalio/testing, @types/express, @types/node, typescript

### Community 69 - "Model Adaptation & LoRA"
Cohesion: 0.40
Nodes (5): GitHub Issue Tracker Operations Guide, Pull Requests Triage Policy, Wayfinding Issue Operations, Canonical Triage Labels Specification, Triage Roles to Labels Mapping

### Community 70 - "BizVerticalsView.tsx"
Cohesion: 0.13
Nodes (34): AgentesMcpHubView(), BizAnalyticsView(), AddBoqModal(), AddUnitModal(), ArchitectRfiManager(), BizVerticalsView(), BrokerLeadsManager(), BuyerSnagDesk() (+26 more)

### Community 71 - "vaultExporter.ts / buildCompanyObsidi..."
Cohesion: 0.60
Nodes (4): buildCompanyObsidianVault(), crc32(), CRC_TABLE, createZipArchive()

### Community 72 - "CIPHERSUITE MULTI-VERTICAL ARCHITECTURE BLUEPRINT (`VERTICAL_BLUEPRINT.md`)"
Cohesion: 0.15
Nodes (12): 1. System Architecture Overview, 2.1 Core Table Upgrades (`companies` & `users`), 2.2 Real Estate Vertical Extension Tables, 2.3 Construction Vertical Extension Tables, 2.4 Zero-Fork Document Template Engine Table, 2. Database Schema & Migration Contracts (`server/db.ts`), 3. Zero-Trust RBAC Permission & Row-Level Isolation Matrix, 4.1 Vertical Provisioning & Customisation Endpoints (+4 more)

### Community 75 - "Model Adaptation & LoRA"
Cohesion: 0.67
Nodes (3): Dependabot GitHub Actions Updates, Dependabot Configuration, Dependabot NPM Dependency Updates

### Community 91 - "createId"
Cohesion: 0.11
Nodes (27): db, prod, results, summary, decideAgentesApproval(), DecideApprovalResult, ensureDefaultAgentes(), invokeAgentesMcpTool() (+19 more)

### Community 92 - "server.ts"
Cohesion: 0.15
Nodes (10): app, {baseUrl,unregister}, db, PORT, app, db, port, server (+2 more)

### Community 93 - "schema.ts"
Cohesion: 0.15
Nodes (23): GRAPH_EDGE_ENDPOINTS, GRAPH_STATUSES, GraphLinkParams, GraphMutationParams, GraphNodeType, GraphTraversalParams, NODE_DEPARTMENTS, createGraphApp() (+15 more)

### Community 94 - "testFetch"
Cohesion: 0.18
Nodes (13): fixture(), login(), turn(), fixture(), execute(), login(), loginAdmin(), loginAs() (+5 more)

### Community 95 - "neo4j.integration.ts"
Cohesion: 0.14
Nodes (15): readGraphConfiguration(), secretFile(), app, configuration, server, migrateGraph(), CypherStatement, GraphTransport (+7 more)

### Community 96 - "provision-company.ts"
Cohesion: 0.33
Nodes (5): companyId, db, input, now, userId

### Community 97 - "build-classifier.mjs"
Cohesion: 0.20
Nodes (8): binary, close, directory, instructions, name, section(), transform, uleb()

### Community 98 - "autonomous-ui-check.ts"
Cohesion: 0.40
Nodes (4): address, app, db, server

### Community 99 - "activities.ts"
Cohesion: 0.17
Nodes (13): parseDealCloseInput(), @temporalio/activity, @temporalio/worker, Config, createActivities(), endpoint(), OrchestratorConfig, port() (+5 more)

### Community 100 - "verify-light.mjs"
Cohesion: 0.33
Nodes (5): files, forbidden, root, violations, walk()

### Community 101 - "mineruService.ts"
Cohesion: 0.32
Nodes (7): AuthenticatedContext, DocCategory, isAllowedMineruUrl(), ParsedDocumentResult, ParseDocumentPayload, parseDocumentWithMinerU(), sanitizeFileName()

### Community 102 - "UserProfile"
Cohesion: 0.15
Nodes (18): AuthSession, AgentesAgent, AgentesApproval, AgentesMcpHubViewProps, AgentesMessage, DEFAULT_TOOL_ARGS, McpToolDef, AuthScreenProps (+10 more)

### Community 104 - "privacy.ts"
Cohesion: 0.19
Nodes (8): EdgeInput, hashWord(), LocalRedactionVault, parseLocalIntent(), redactLocally(), vault, Department, @mlc-ai/web-llm

### Community 105 - "cipherAi.ts"
Cohesion: 0.31
Nodes (8): answerExecutiveQuestion(), buildDeterministicBriefing(), formatMoney(), CipherAiResponse, CitationItem, processZeroHallucinationQuery(), VerifiedClaim, getCompanyAnalytics()

### Community 106 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, start, test, typecheck, verify:light

## Knowledge Gaps
- **130 isolated node(s):** `react`, `react-dom`, `@types/node`, `@types/react`, `@types/react-dom` (+125 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 712 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `[department]/page.tsx` to `Web Client & Edge AI`, `layout.tsx`, `lib/server.ts`?**
  _High betweenness centrality (0.046) - this node is a cross-community bridge._
- **What connects `react`, `react-dom`, `@types/node` to the rest of the system?**
  _130 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `DepartmentWorkbench.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.14855072463768115 - nodes in this community are weakly interconnected._
- **Why does `compression` connect `package.json / express` to `server/app.ts`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `verify-all.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.10837438423645321 - nodes in this community are weakly interconnected._
- **Why does `dependencies` connect `dependencies / compression` to `package.json / express`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **Should `Contracts & Schema` be split into smaller, more focused modules?**
  _Cohesion score 0.08776595744680851 - nodes in this community are weakly interconnected._