# Graph Report - CipherSuite-main  (2026-11-18)

## Corpus Check
- 299 files · ~502,406 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 23 file(s) not represented in the graph (top: (none) 9, .css 4, .wasm 2)

## Summary
- 2038 nodes · 5107 edges · 112 communities (94 shown, 18 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 64 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `6aca910e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- bizsuite.ts
- RocketChatFullClient
- verify-all.mjs
- attestation.test.ts
- Contracts & Schema
- engine.ts
- fileeImportService.ts
- PolicyGateError
- createId
- Model Adaptation & LoRA
- createApp
- Web Client & Edge AI
- Web Client & Edge AI
- Wasm Agent Sandbox
- Model Adaptation & LoRA
- dekaeMil.test.ts
- Deployment & Infrastructure
- execution.test.ts
- authAndChannels.ts
- lucide-react
- Graph Intelligence & Cypher
- Model Adaptation & LoRA
- ref_node_assert
- invoicing.test.ts
- package.json / express
- contracts.test.ts
- DepartmentWorkbench.tsx
- lib/server.ts
- BizIntegrationsView.tsx
- scripts / ai:graph
- server/app.ts
- Web Client & Edge AI
- tsconfig.json / compilerOptions
- Security & RBAC Controls
- BizAssistantView.tsx
- Workflow Orchestration & Sagas
- orchestrator/package.json
- BizModuleView.tsx
- assistant-workbench-ui-check.ts
- Contracts & Schema
- Contracts & Schema
- saga.ts
- privacy.ts
- Contracts & Schema
- Security & RBAC Controls
- ref_node_crypto
- Graph Intelligence & Cypher
- Workflow Orchestration & Sagas
- Wasm Agent Sandbox
- execution/assistantWorkbench.ts
- Security & RBAC Controls
- dependencies / compression
- ModuleKey
- Wasm Agent Sandbox
- Security & RBAC Controls
- devDependencies / esbuild
- BizIntegrationsView.tsx
- temporal.integration.ts
- ExecutionReceiptCard.tsx
- Model Adaptation & LoRA
- Security & RBAC Controls
- Graph Intelligence & Cypher
- Security & RBAC Controls
- Security & RBAC Controls
- [department]/page.tsx
- Contracts & Schema
- schema.ts
- ref_node_assert
- layout.tsx
- Model Adaptation & LoRA
- BizVerticalsView.tsx
- testFetch
- schema.ts
- Deployment & Infrastructure
- Model Adaptation & LoRA
- Model Adaptation & LoRA
- Model Adaptation & LoRA
- Model Adaptation & LoRA
- backup.sh / backup.sh script
- Workflow Orchestration & Sagas
- GSTInvoiceWorkspace.tsx
- Model Adaptation & LoRA
- Model Adaptation & LoRA
- Security & RBAC Controls
- Security & RBAC Controls
- Model Adaptation & LoRA
- Model Adaptation & LoRA
- Deployment & Infrastructure
- Deployment & Infrastructure
- db.ts
- vaultExporter.ts
- Direct $0-Middleware OAuth 2.0, Passkeys, External Channels & Spam Guard Setup Guide
- db.ts
- testSupport.ts
- cipherAi.ts
- Design Spec: Modular 7-Department CRM (Light UI)
- dekaeRoutes.ts
- SecurityCentre.tsx
- CIPHERSUITE MULTI-VERTICAL ARCHITECTURE BLUEPRINT (`VERTICAL_BLUEPRINT.md`)
- contact-proof.mts
- bizsuite.ts
- bkTree.ts
- build-classifier.mjs
- datalogEngine.ts
- scripts
- wasmSandbox.ts
- formalGrammarParser.ts
- souffleDatalog.ts
- zkProver.ts
- MerkleDAG

## God Nodes (most connected - your core abstractions)
1. `createApp()` - 154 edges
2. `createId()` - 58 edges
3. `openDatabase()` - 55 edges
4. `ModuleKey` - 49 edges
5. `seedDemoData()` - 46 edges
6. `UserProfile` - 46 edges
7. `apiRequest()` - 46 edges
8. `PolicyGateError` - 39 edges
9. `lucide-react` - 36 edges
10. `testFetch()` - 35 edges

## Surprising Connections (you probably didn't know these)
- `3. Departments and gating model` --references--> `effectiveDepartments()`  [INFERRED]
  docs/design/DESIGN_SPEC.md → server/platform/bridge.ts
- `2.1 Core Table Upgrades (`companies` & `users`)` --references--> `initializeSchema()`  [INFERRED]
  VERTICAL_BLUEPRINT.md → server/db.ts
- `5. Frontend & Portal Architecture (`src/`)` --references--> `UserRole`  [INFERRED]
  VERTICAL_BLUEPRINT.md → src/types/bizsuite.ts
- `5. Frontend & Portal Architecture (`src/`)` --references--> `Company`  [INFERRED]
  VERTICAL_BLUEPRINT.md → src/types/bizsuite.ts
- `HS256 Short-Lived Service Tokens` --semantically_similar_to--> `AI Seal Secret & HMAC Receipt Verification`  [INFERRED] [semantically similar]
  packages/contracts/README.md → docs/autonomous-engine.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Autonomous Deal Close & Durable Compensation Pattern** — docker_compose_service_orchestrator, docker_compose_service_temporal, packages_contracts_readme_privacy_boundary, docs_adr_0001_modular_autonomous_services_activity_compensation [EXTRACTED 1.00]
- **Autonomous Execution Architecture, Security and Verification Loop** — architecture_spec_five_stage_pipeline, security_spec_threat_control_matrix, spec_acceptance_gates, verification_audit_report [EXTRACTED 1.00]
- **CI/CD Container Build, Signing, and Admission Verification Pipeline** — github_workflows_security_job_publish, github_workflows_security_cosign_signing, deploy_kubernetes_admission_policy [EXTRACTED 1.00]
- **Security Assessment, Remediation, and Assurance Governance Lifecycle** — docs_security_assessment_2026_11_15_security_assessment, docs_security_portable_platform_portable_security_platform, docs_security_programme_security_assurance_programme, docs_security_template_findings_deployment_template_findings [EXTRACTED 1.00]
- **Multi-Tenant Enterprise Isolation and Privacy Boundary Architecture** — docs_django_version_notes_tenant_model_isolation, packages_contracts_readme_privacy_boundary, docs_autonomous_engine_api_ai_execute, docs_adr_0001_modular_autonomous_services_trust_boundaries [INFERRED 0.85]
- **Multi-Tenant Isolation and Defense-in-Depth Mechanisms** — agents_multi_tenant_company_filter, readme_zero_trust_multi_tenant, security_spec_threat_control_matrix [INFERRED 0.85]

## Communities (112 total, 18 thin omitted)

### Community 0 - "bizsuite.ts"
Cohesion: 0.16
Nodes (22): ThreadState, departments, resolveContext(), dateCandidates(), parseSlots(), processDialogue(), extractGroundedSlots(), buildSchemaContextGraph() (+14 more)

### Community 1 - "RocketChatFullClient"
Cohesion: 0.07
Nodes (18): COMMON_EMOJIS, DDPConnectionListener, DDPMessageEvent, DDPMessageListener, DDPPresenceListener, DDPTypingEvent, DDPTypingListener, DDPUserPresenceEvent (+10 more)

### Community 2 - "verify-all.mjs"
Cohesion: 0.11
Nodes (22): flagged, report, root, docker, report, scanResources(), parseScannerJson(), structuredFindings() (+14 more)

### Community 3 - "attestation.test.ts"
Cohesion: 0.18
Nodes (12): AttestationError, AttestationPolicy, AttestationVerifier, Challenge, expectedReportData(), fail(), parseAttestationPolicy(), recipientKey() (+4 more)

### Community 4 - "Contracts & Schema"
Cohesion: 0.10
Nodes (49): assertRedactedText(), CONTRACT_VERSION, DEPARTMENT_ENTITIES, DepartmentListInput, DepartmentResource, fail(), GRAPH_EDGE_TYPES, GRAPH_NODE_TYPES (+41 more)

### Community 5 - "engine.ts"
Cohesion: 0.13
Nodes (22): computeInvoiceAmounts(), executeStockMovement(), generateAccountingExport(), getCompanyAuditLogs(), getGstBasSummary(), GstBasSummary, hireCandidateToHr(), searchCompanyRecords() (+14 more)

### Community 6 - "fileeImportService.ts"
Cohesion: 0.09
Nodes (30): BulkImportPayload, BulkImportResult, cleanDate(), cleanEnum(), CleaningReport, cleanNumber(), convertWithFileeEngine(), escapeDelimitedCell() (+22 more)

### Community 7 - "PolicyGateError"
Cohesion: 0.17
Nodes (19): departments, readBusinessConfiguration(), writeBusinessConfiguration(), nouns, routeConversation(), PolicyGateError, scanUntrustedInput(), executeReadyDialogue() (+11 more)

### Community 8 - "createId"
Cohesion: 0.12
Nodes (30): formatBusinessBrief(), getBusinessBrief(), DESTRUCTIVE_TOOLS, DeterministicPipelineResponse, executeDeterministicAction(), getCategoryAwareFallback(), HitlCheckpoint, matchIntent() (+22 more)

### Community 9 - "Model Adaptation & LoRA"
Cohesion: 0.13
Nodes (16): calculate_memory_budget(), load_tools(), main(), validate_sample(), audit_for_leaks(), build_raw_records(), format_qwen35_chatml(), format_qwen35_tool_call() (+8 more)

### Community 10 - "createApp"
Cohesion: 0.13
Nodes (22): errors, asyncRoute(), clearSessionCookie(), createApp(), CreateAppOptions, getClientIp(), parseCookies(), parseJsonSafe() (+14 more)

### Community 11 - "Web Client & Edge AI"
Cohesion: 0.08
Nodes (24): dependencies, @mlc-ai/web-llm, next, react, react-dom, server-only, devDependencies, tsx (+16 more)

### Community 12 - "Web Client & Edge AI"
Cohesion: 0.09
Nodes (33): token(), App(), BusinessApp(), CRUD_MODULES, SurfaceMode, BizAnalyticsView(), BizSidebar(), isExternalRole() (+25 more)

### Community 13 - "Wasm Agent Sandbox"
Cohesion: 0.07
Nodes (42): @extism/extism, dependencies, @extism/extism, devDependencies, tsx, @types/node, typescript, engines (+34 more)

### Community 14 - "Model Adaptation & LoRA"
Cohesion: 0.09
Nodes (26): Deals Pipeline Management, CRM & Sales Operations Interface, Real-time Telemetry & KPIs, Executive Analytics & Reporting Interface, Enterprise Operations Synergy Platform Overview, CipherSuite Enterprise Landing Interface, Finance & Accounting Floor Spec, Finance & Accounting Office Isometric Illustration (+18 more)

### Community 15 - "dekaeMil.test.ts"
Cohesion: 0.29
Nodes (9): CommandDirective, CommandExecutionResult, executeCommandDirective(), parseDirective(), buildMerkleTree(), canonicalizeJson(), hashBytes(), MerkleNode (+1 more)

### Community 16 - "Deployment & Infrastructure"
Cohesion: 0.09
Nodes (25): Keycloak BackendTLSPolicy, CipherSuite Domain HTTPRoute, Envoy Gateway Edge Routing Manifest, Keycloak Identity HTTPRoute, Keycloak Identity Deployment, Keycloak Kubernetes Identity Resources, Keycloak Isolated Network Policies, PostgreSQL Identity StatefulSet (+17 more)

### Community 17 - "execution.test.ts"
Cohesion: 0.16
Nodes (24): RFC-8785, calculatePlanHash(), canonicalJson(), hashState(), sha256Hex(), generateStateDiff(), isSecretKey(), maskSecrets() (+16 more)

### Community 18 - "authAndChannels.ts"
Cohesion: 0.06
Nodes (59): beginOAuthFlow(), completeOAuthFlow(), createPasskeyLoginOptions(), decodeClientDataJson(), decryptToken(), deleteUserPasskey(), disconnectIntegrationConnection(), encryptToken() (+51 more)

### Community 19 - "lucide-react"
Cohesion: 0.22
Nodes (19): lucide-react, ExecutiveCommandDashboard(), COLUMNS, DealItem, SalesDepartmentView(), SAMPLE_DEALS, WorkspaceConfiguratorModal(), WorkspaceConfiguratorModalProps (+11 more)

### Community 20 - "Graph Intelligence & Cypher"
Cohesion: 0.08
Nodes (24): dependencies, express, tsx, devDependencies, @types/express, @types/node, typescript, engines (+16 more)

### Community 21 - "Model Adaptation & LoRA"
Cohesion: 0.09
Nodes (23): Context Resolver Stage, Dialogue State Machine Contracts, Department-Aware Autonomous Execution Architecture Specification, Execution Plan Contract, Five-Stage Execution Pipeline, Local Schema Knowledge Graph, Policy & SkillSpector Gate Stage, Proof Artifact Generator Stage (+15 more)

### Community 22 - "ref_node_assert"
Cohesion: 0.11
Nodes (11): root, walk(), app, db, db, prod, results, summary (+3 more)

### Community 23 - "invoicing.test.ts"
Cohesion: 0.15
Nodes (33): appendInvoiceAuditLog(), AuditRecord, computeAuditHash(), GENESIS_HASH, InvoiceAuditAction, verifyAuditChain(), CanonicalInvoicePayload, canonicalizeInvoice() (+25 more)

### Community 24 - "package.json / express"
Cohesion: 0.08
Nodes (24): engines, node, express, react, react-dom, tsx, @types/express, @types/node (+16 more)

### Community 25 - "contracts.test.ts"
Cohesion: 0.14
Nodes (22): assertEntitled(), ContractError, Principal, secretKey(), signPrincipalToken(), TokenOptions, verifyPrincipalToken(), assertWorkflowOwner() (+14 more)

### Community 26 - "DepartmentWorkbench.tsx"
Cohesion: 0.16
Nodes (14): DepartmentWorkbench(), RecordReference, WorkerReply, WorkflowState, EntitlementSettings(), Department(), Department(), Department() (+6 more)

### Community 27 - "lib/server.ts"
Cohesion: 0.32
Nodes (15): GET(), PUT(), POST(), GET(), dynamic, GET(), GET(), assertSameOrigin() (+7 more)

### Community 28 - "BizIntegrationsView.tsx"
Cohesion: 0.33
Nodes (10): AuthScreen(), CLIENT_DISPOSABLE_DOMAINS, isClientDisposableDomain(), normalizeClientCanonicalEmail(), authenticateBrowserPasskey(), base64UrlToBuffer(), bufferToBase64Url(), isWebAuthnSupported() (+2 more)

### Community 29 - "scripts / ai:graph"
Cohesion: 0.11
Nodes (19): scripts, ai:graph, ai:reality-check, ai:ui-check, ai:workbench-ui-check, build, build:runtime, clean (+11 more)

### Community 30 - "server/app.ts"
Cohesion: 0.10
Nodes (41): Role, decideAgentesApproval(), DecideApprovalResult, ensureDefaultAgentes(), invokeAgentesMcpTool(), InvokeMcpToolParams, McpInvocationResult, McpToolDefinition (+33 more)

### Community 31 - "Web Client & Edge AI"
Cohesion: 0.11
Nodes (17): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+9 more)

### Community 32 - "tsconfig.json / compilerOptions"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, allowJs, experimentalDecorators, isolatedModules, jsx, lib, module (+9 more)

### Community 33 - "Security & RBAC Controls"
Cohesion: 0.14
Nodes (14): CipherSuite Runtime ConfigMap, Finding F1: Payment Confirmation Forgery & Replay, Finding F2: Unsigned Webhook Status Manipulation, Finding F3: Public Demo Admin Prospect Disclosure, Finding F5: Notification Cross-Module Restriction Bypass, Finding F6: Unbounded Anonymous Contact Write Abuse, Finding F7: Login Rate Limit Bypass via Target Rotation, Finding F8: Malformed Public Payment Process Termination (+6 more)

### Community 34 - "BizAssistantView.tsx"
Cohesion: 0.11
Nodes (21): MatchResult, ToolMetadata, AssistantConfiguration, AssistantSettings(), DEPARTMENT_NAMES, BizAssistantView(), Message, Props (+13 more)

### Community 35 - "Workflow Orchestration & Sagas"
Cohesion: 0.16
Nodes (14): Caddy Reverse Proxy & TLS Service, CipherSuite Enterprise Application Service, Graph Service, Hyperswitch Payment Router Service, Neo4j Database Service, Orchestrator Service, Orchestrator Worker Service, Wasm Sandbox Service (+6 more)

### Community 36 - "orchestrator/package.json"
Cohesion: 0.06
Nodes (32): @temporalio/client, @temporalio/common, dependencies, express, @temporalio/activity, @temporalio/client, @temporalio/common, @temporalio/worker (+24 more)

### Community 37 - "BizModuleView.tsx"
Cohesion: 0.07
Nodes (40): RFC-4180, BizModuleView(), ContactCommunicationItem, formatCellValue(), TicketReply, BizRecordModal(), BizRecordModalProps, ATTENTION (+32 more)

### Community 38 - "assistant-workbench-ui-check.ts"
Cohesion: 0.22
Nodes (6): playwright, address, app, db, server, SCREENSHOT_DIR

### Community 39 - "Contracts & Schema"
Cohesion: 0.15
Nodes (12): exports, ./json-rpc, ./node, ./openapi, name, private, scripts, build (+4 more)

### Community 40 - "Contracts & Schema"
Cohesion: 0.15
Nodes (12): compilerOptions, declaration, lib, module, moduleResolution, outDir, rootDir, skipLibCheck (+4 more)

### Community 41 - "saga.ts"
Cohesion: 0.18
Nodes (11): DealCloseInput, @temporalio/workflow, CompensationFailure, DealCloseActivities, DealCloseResult, runDealCloseSaga(), SagaFailure, autonomousDealCloseWorkflow() (+3 more)

### Community 42 - "privacy.ts"
Cohesion: 0.19
Nodes (9): EdgeInput, hashWord(), LocalRedactionVault, parseLocalIntent(), redactLocally(), vault, Department, SanitizedIntent (+1 more)

### Community 43 - "Contracts & Schema"
Cohesion: 0.18
Nodes (10): Domain Documentation Consumption Guide, Ubiquitous Language & Glossary Rule, AI Seal Secret & HMAC Receipt Verification, AI Execute Endpoint (/api/ai/execute), Live Business Attention Briefing (/api/ai/chat), Conversational Customer Onboarding & Assignment (/api/ai/assist), Department-Aware Autonomous Execution Specification, Autonomous Integrations Matrix (Graphify, Ruflo, SkillSpector, OmniRoute) (+2 more)

### Community 44 - "Security & RBAC Controls"
Cohesion: 0.20
Nodes (11): app, attempt(), contactRes, db, demoAgain, leaked, notifyReq, notifyRes (+3 more)

### Community 45 - "ref_node_crypto"
Cohesion: 0.14
Nodes (9): base, digest, files, list, output, report, password, suffix (+1 more)

### Community 46 - "Graph Intelligence & Cypher"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 47 - "Workflow Orchestration & Sagas"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, esModuleInterop, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 48 - "Wasm Agent Sandbox"
Cohesion: 0.17
Nodes (11): compilerOptions, lib, module, moduleResolution, outDir, rootDir, skipLibCheck, strict (+3 more)

### Community 49 - "execution/assistantWorkbench.ts"
Cohesion: 0.16
Nodes (23): assignmentReply(), captureRefs(), contextsFor(), creationReply(), currentUser(), onboardingFields, onboardingForm(), onboardingLabels (+15 more)

### Community 50 - "Security & RBAC Controls"
Cohesion: 0.18
Nodes (11): Executive Enterprise Color System, Low-Contrast Depth and Soft Geometry, Executive Precision Design System, Enterprise Typographic Hierarchy, Twelve-Control Security Assurance Register (CS-01 to CS-12), CipherSuite HTML Entrypoint, System Font Fallback Policy (No External Fonts), Semgrep Rule: no-eval (+3 more)

### Community 51 - "dependencies / compression"
Cohesion: 0.17
Nodes (12): dependencies, compression, express, lucide-react, motion, qrcode, react, react-dom (+4 more)

### Community 52 - "ModuleKey"
Cohesion: 0.14
Nodes (16): BriefSection, RecordRef, EngineExecutionResult, DEPARTMENT_VISUALS, DepartmentVisualSpec, LANDING_FLOOR_ORDER, OVERVIEW_VISUALS, ModuleKey (+8 more)

### Community 53 - "Wasm Agent Sandbox"
Cohesion: 0.27
Nodes (10): binary, body, func(), imports, names, section(), str(), types (+2 more)

### Community 54 - "Security & RBAC Controls"
Cohesion: 0.20
Nodes (10): Kyverno Release Signature Verification ClusterPolicy, Sigstore Rekor Cosign Verification Rule, Checkov IaC Scanner, Cosign Container Signature & Attestation, Candidate Signing and Publication Job, Security Verification Job, Security Gates CI/CD Pipeline, Semgrep SAST Scanner (+2 more)

### Community 55 - "devDependencies / esbuild"
Cohesion: 0.18
Nodes (11): devDependencies, esbuild, playwright, tailwindcss, @types/compression, @types/express, @types/node, @types/qrcode (+3 more)

### Community 56 - "BizIntegrationsView.tsx"
Cohesion: 0.13
Nodes (18): ACTION_LABELS, AutomationRule, BizAutomationView(), TRIGGER_LABELS, BizIntegrationsView(), BizIntegrationsViewProps, CHANNEL_CATALOG, IntegrationConnection (+10 more)

### Community 57 - "temporal.integration.ts"
Cohesion: 0.07
Nodes (16): files, forbidden, root, violations, walk(), @temporalio/activity, @temporalio/testing, @temporalio/worker (+8 more)

### Community 58 - "ExecutionReceiptCard.tsx"
Cohesion: 0.31
Nodes (9): ACTION_STYLES, canonicalReceiptValue(), ExecutionReceiptCard(), ExecutionReceiptCardProps, formatIsoTimestamp(), isSensitivePath(), MODULE_STYLES, sanitizeObject() (+1 more)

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

### Community 64 - "[department]/page.tsx"
Cohesion: 0.20
Nodes (11): DepartmentPage(), modules, Home(), WorkspaceShell(), availableModules(), MODULES, requireModule(), nextConfig (+3 more)

### Community 65 - "Contracts & Schema"
Cohesion: 0.29
Nodes (6): Temporal Activity Compensation Pattern, Autonomous Trust Boundaries, Bounded WebAssembly Agent Sandbox, BizSuite Django Architecture Reference, Generic Views and Module Registry Pattern, Client/Server Intent Privacy Boundary

### Community 66 - "schema.ts"
Cohesion: 0.12
Nodes (19): GRAPH_EDGE_ENDPOINTS, GRAPH_STATUSES, GraphLinkParams, GraphMutationParams, GraphNodeType, GraphReference, GraphTraversalParams, GraphUpsertParams (+11 more)

### Community 67 - "ref_node_assert"
Cohesion: 0.07
Nodes (28): evidence, graph, graphPath, output, raw, root, snapshot, work (+20 more)

### Community 69 - "Model Adaptation & LoRA"
Cohesion: 0.40
Nodes (5): GitHub Issue Tracker Operations Guide, Pull Requests Triage Policy, Wayfinding Issue Operations, Canonical Triage Labels Specification, Triage Roles to Labels Mapping

### Community 70 - "BizVerticalsView.tsx"
Cohesion: 0.10
Nodes (38): AgentesAgent, AgentesApproval, AgentesMcpHubView(), AgentesMessage, DEFAULT_TOOL_ARGS, McpToolDef, AddBoqModal(), AddUnitModal() (+30 more)

### Community 71 - "testFetch"
Cohesion: 0.22
Nodes (14): fixture(), login(), turn(), loginAs(), fixture(), execute(), login(), setup() (+6 more)

### Community 72 - "schema.ts"
Cohesion: 0.12
Nodes (23): createGraphApp(), readGraphConfiguration(), secretFile(), app, configuration, server, migrateGraph(), GraphInputError (+15 more)

### Community 75 - "Model Adaptation & LoRA"
Cohesion: 0.67
Nodes (3): Dependabot GitHub Actions Updates, Dependabot Configuration, Dependabot NPM Dependency Updates

### Community 81 - "GSTInvoiceWorkspace.tsx"
Cohesion: 0.09
Nodes (38): createDefaultDetails(), EMPTY_PROFILE, fieldClass(), GSTInvoicePrintDocument(), GSTInvoiceWorkspace(), GSTInvoiceWorkspaceProps, InputField(), PartyKey (+30 more)

### Community 91 - "db.ts"
Cohesion: 0.11
Nodes (22): generateLangGraphPythonScript(), generateN8nWorkflowJson(), db, p, rows, db, extended, db (+14 more)

### Community 92 - "vaultExporter.ts"
Cohesion: 0.60
Nodes (4): buildCompanyObsidianVault(), crc32(), CRC_TABLE, createZipArchive()

### Community 93 - "Direct $0-Middleware OAuth 2.0, Passkeys, External Channels & Spam Guard Setup Guide"
Cohesion: 0.20
Nodes (9): 1. Cryptographic Token Vault (`ENCRYPTION_KEY`), 2. Google Cloud Console Setup (Google OAuth 2.0 PKCE + Gmail API + Cloud Pub/Sub), 3. Microsoft Entra ID Setup (OAuth 2.0 PKCE + Microsoft Graph Outlook Webhooks), 4. WebAuthn Passkeys & Zero-Trust Email / Spam Guard, Direct $0-Middleware OAuth 2.0, Passkeys, External Channels & Spam Guard Setup Guide, Step A: Configure OAuth Consent Screen & Credentials, Step A: Register Entra Application, Step B: Enable Gmail API & Configure Cloud Pub/Sub Push (`users.watch`) (+1 more)

### Community 94 - "db.ts"
Cohesion: 0.22
Nodes (20): startAuthChannelsTestServer(), startTestServer(), openDatabase(), createTestFixture(), startPipelineServer(), startTestServer(), fixture(), startFileeTestServer() (+12 more)

### Community 95 - "testSupport.ts"
Cohesion: 0.09
Nodes (14): app, {baseUrl,unregister}, db, address, app, db, tcp, app (+6 more)

### Community 96 - "cipherAi.ts"
Cohesion: 0.27
Nodes (9): answerExecutiveQuestion(), buildDeterministicBriefing(), formatMoney(), CipherAiResponse, CitationItem, processZeroHallucinationQuery(), VerifiedClaim, getCompanyAnalytics() (+1 more)

### Community 97 - "Design Spec: Modular 7-Department CRM (Light UI)"
Cohesion: 0.13
Nodes (14): 1. Constraints, 2. Tokens, 3. Departments and gating model, 4.1 Workspace configurator (modal, 960px wide), 4.2 Command dashboard, 4.3 Department view: Sales pipeline + record drawer, 4. Component contracts, 5. Accessibility (+6 more)

### Community 98 - "dekaeRoutes.ts"
Cohesion: 0.29
Nodes (8): registerDekaeMilRoutes(), generateInclusionProof(), globalMerkleDAG, MerkleDAGNode, MerkleInclusionProof, proveDocumentInvariants(), SMTProofWitness, mintCapabilityToken()

### Community 99 - "SecurityCentre.tsx"
Cohesion: 0.31
Nodes (8): SECURITY_CONTACT, SECURITY_CONTROLS, SECURITY_METRICS, SECURITY_PILLARS, SECURITY_REVIEW_DATE, SecurityControl, SecurityMetric, SecurityPillar

### Community 100 - "CIPHERSUITE MULTI-VERTICAL ARCHITECTURE BLUEPRINT (`VERTICAL_BLUEPRINT.md`)"
Cohesion: 0.14
Nodes (13): 1. System Architecture Overview, 2.1 Core Table Upgrades (`companies` & `users`), 2.2 Real Estate Vertical Extension Tables, 2.3 Construction Vertical Extension Tables, 2.4 Zero-Fork Document Template Engine Table, 2. Database Schema & Migration Contracts (`server/db.ts`), 3. Zero-Trust RBAC Permission & Row-Level Isolation Matrix, 4.1 Vertical Provisioning & Customisation Endpoints (+5 more)

### Community 101 - "contact-proof.mts"
Cohesion: 0.29
Nodes (4): app, codes, db, layer

### Community 102 - "bizsuite.ts"
Cohesion: 0.13
Nodes (24): AuthenticatedContext, AuthenticatedContext, AuthSession, AgentesMcpHubViewProps, AuthScreenProps, Props, Row, stages (+16 more)

### Community 103 - "bkTree.ts"
Cohesion: 0.31
Nodes (5): BKNode, BKTree, CANONICAL_ENTERPRISE_COLUMNS, defaultColumnBKTree, levenshteinDistance()

### Community 104 - "build-classifier.mjs"
Cohesion: 0.20
Nodes (8): binary, close, directory, instructions, name, section(), transform, uleb()

### Community 105 - "datalogEngine.ts"
Cohesion: 0.36
Nodes (6): applyDatalogInference(), NormalizedCellDiagnostic, NormalizedRecord, RawTabularRecord, InvariantResult, verifyTabularInvariants()

### Community 106 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, start, test, typecheck, verify:light

### Community 107 - "wasmSandbox.ts"
Cohesion: 0.40
Nodes (5): CapabilityRight, CapabilityToken, runInWasmSandbox(), SandboxExecutionResult, verifyCapabilityToken()

### Community 108 - "formalGrammarParser.ts"
Cohesion: 0.40
Nodes (4): ASTNode, ASTNodeType, parseDocumentCFG(), ParseResult

### Community 109 - "souffleDatalog.ts"
Cohesion: 0.40
Nodes (4): DatalogEvaluationResult, DatalogFact, DatalogRule, evaluateDatalogFixpoint()

### Community 110 - "zkProver.ts"
Cohesion: 0.40
Nodes (4): BN254_SCALAR_FIELD, generatePlonky3ZKProof(), Plonky3ProofCertificate, ZkCircuitGate

## Knowledge Gaps
- **132 isolated node(s):** `react`, `react-dom`, `@types/node`, `@types/react`, `@types/react-dom` (+127 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 855 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **18 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `[department]/page.tsx` to `Web Client & Edge AI`, `lib/server.ts`, `layout.tsx`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **What connects `react`, `react-dom`, `@types/node` to the rest of the system?**
  _132 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `RocketChatFullClient` be split into smaller, more focused modules?**
  _Cohesion score 0.07142857142857142 - nodes in this community are weakly interconnected._
- **Why does `ModuleKey` connect `ModuleKey` to `cipherAi.ts`, `bizsuite.ts`, `BizAssistantView.tsx`, `engine.ts`, `fileeImportService.ts`, `PolicyGateError`, `createId`, `bizsuite.ts`, `BizModuleView.tsx`, `Web Client & Edge AI`, `execution/assistantWorkbench.ts`, `authAndChannels.ts`, `execution.test.ts`, `lucide-react`, `BizIntegrationsView.tsx`, `server/app.ts`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Should `verify-all.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.10837438423645321 - nodes in this community are weakly interconnected._
- **Should `Contracts & Schema` be split into smaller, more focused modules?**
  _Cohesion score 0.09502262443438914 - nodes in this community are weakly interconnected._
- **Should `engine.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12698412698412698 - nodes in this community are weakly interconnected._