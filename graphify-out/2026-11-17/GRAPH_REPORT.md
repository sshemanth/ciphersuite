# Graph Report - CipherSuite-main  (2026-11-17)

## Corpus Check
- 293 files · ~492,383 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 24 file(s) not represented in the graph (top: (none) 9, .css 4, .wasm 2)

## Summary
- 2002 nodes · 4951 edges · 103 communities (83 shown, 20 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 63 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `fb29dd36`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- lib/server.ts
- RocketChatFullClient
- verify-all.mjs
- attestation.test.ts
- Contracts & Schema
- createId
- fileeImportService.ts
- runtimeIntegrations.test.ts
- createId
- Model Adaptation & LoRA
- server/app.ts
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
- payment-proof.ts
- invoicing.test.ts
- package.json / express
- contracts.test.ts
- DepartmentWorkbench.tsx
- service.test.ts
- BizIntegrationsView.tsx
- scripts / ai:graph
- assistantWorkbench.ts / assignmentRep...
- Web Client & Edge AI
- tsconfig.json / compilerOptions
- Security & RBAC Controls
- BizAssistantView.tsx
- Workflow Orchestration & Sagas
- orchestrator/package.json
- BizModuleView.tsx
- privacy.ts
- Contracts & Schema
- Contracts & Schema
- saga.ts
- temporal.integration.ts
- Contracts & Schema
- Security & RBAC Controls
- [department]/page.tsx
- Graph Intelligence & Cypher
- Workflow Orchestration & Sagas
- Wasm Agent Sandbox
- orchestrator/src/worker.ts
- Security & RBAC Controls
- dependencies / compression
- SlackWorkspace.tsx
- Wasm Agent Sandbox
- Security & RBAC Controls
- devDependencies / esbuild
- ref_react
- SecurityCentre.tsx
- emailSpamGuard.ts
- Model Adaptation & LoRA
- Security & RBAC Controls
- Graph Intelligence & Cypher
- Security & RBAC Controls
- Security & RBAC Controls
- engine.ts
- Contracts & Schema
- scripts
- ref_node_fs
- layout.tsx
- Model Adaptation & LoRA
- BizVerticalsView.tsx
- vaultExporter.ts
- schema.ts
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
- ref_node_sqlite
- Direct $0-Middleware OAuth 2.0, Passkeys, External Channels & Spam Guard Setup Guide
- db.ts
- Design Spec: Modular 7-Department CRM (Light UI)
- cipherAi.ts
- CIPHERSUITE MULTI-VERTICAL ARCHITECTURE BLUEPRINT (`VERTICAL_BLUEPRINT.md`)
- contact-proof.mts
- bizsuite.ts
- build-classifier.mjs
- verify-light.mjs
- ModuleKey
- test-recovery.ts

## God Nodes (most connected - your core abstractions)
1. `createApp()` - 143 edges
2. `createId()` - 56 edges
3. `RocketChatFullClient` - 54 edges
4. `openDatabase()` - 52 edges
5. `ModuleKey` - 49 edges
6. `UserProfile` - 46 edges
7. `seedDemoData()` - 43 edges
8. `apiRequest()` - 42 edges
9. `PolicyGateError` - 39 edges
10. `lucide-react` - 35 edges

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

## Communities (103 total, 20 thin omitted)

### Community 0 - "lib/server.ts"
Cohesion: 0.32
Nodes (15): GET(), PUT(), POST(), GET(), dynamic, GET(), GET(), assertSameOrigin() (+7 more)

### Community 2 - "verify-all.mjs"
Cohesion: 0.06
Nodes (36): evidence, graph, graphPath, output, raw, root, snapshot, work (+28 more)

### Community 3 - "attestation.test.ts"
Cohesion: 0.18
Nodes (12): AttestationError, AttestationPolicy, AttestationVerifier, Challenge, expectedReportData(), fail(), parseAttestationPolicy(), recipientKey() (+4 more)

### Community 4 - "Contracts & Schema"
Cohesion: 0.09
Nodes (51): assertRedactedText(), CONTRACT_VERSION, DEPARTMENT_ENTITIES, DepartmentListInput, DepartmentResource, fail(), GRAPH_EDGE_TYPES, GRAPH_NODE_TYPES (+43 more)

### Community 5 - "createId"
Cohesion: 0.12
Nodes (23): db, p, rows, db, prod, results, summary, decideAgentesApproval() (+15 more)

### Community 6 - "fileeImportService.ts"
Cohesion: 0.08
Nodes (33): computeInvoiceAmounts(), BulkImportPayload, BulkImportResult, cleanDate(), cleanEnum(), CleaningReport, cleanNumber(), convertWithFileeEngine() (+25 more)

### Community 7 - "runtimeIntegrations.test.ts"
Cohesion: 0.16
Nodes (19): departments, readBusinessConfiguration(), writeBusinessConfiguration(), nouns, routeConversation(), executePlan(), ExecutePlanOptions, scanUntrustedInput() (+11 more)

### Community 8 - "createId"
Cohesion: 0.11
Nodes (31): formatBusinessBrief(), getBusinessBrief(), DESTRUCTIVE_TOOLS, DeterministicPipelineResponse, executeDeterministicAction(), getCategoryAwareFallback(), HitlCheckpoint, matchIntent() (+23 more)

### Community 9 - "Model Adaptation & LoRA"
Cohesion: 0.13
Nodes (16): calculate_memory_budget(), load_tools(), main(), validate_sample(), audit_for_leaks(), build_raw_records(), format_qwen35_chatml(), format_qwen35_tool_call() (+8 more)

### Community 10 - "server/app.ts"
Cohesion: 0.07
Nodes (62): generateLangGraphPythonScript(), generateN8nWorkflowJson(), Role, errors, asyncRoute(), clearSessionCookie(), createApp(), CreateAppOptions (+54 more)

### Community 11 - "Web Client & Edge AI"
Cohesion: 0.08
Nodes (24): dependencies, @mlc-ai/web-llm, next, react, react-dom, server-only, devDependencies, tsx (+16 more)

### Community 12 - "Web Client & Edge AI"
Cohesion: 0.08
Nodes (33): lucide-react, token(), App(), BusinessApp(), CRUD_MODULES, SurfaceMode, BizAnalyticsView(), BizSidebar() (+25 more)

### Community 13 - "Wasm Agent Sandbox"
Cohesion: 0.07
Nodes (42): @extism/extism, dependencies, @extism/extism, devDependencies, tsx, @types/node, typescript, engines (+34 more)

### Community 14 - "Model Adaptation & LoRA"
Cohesion: 0.09
Nodes (26): Deals Pipeline Management, CRM & Sales Operations Interface, Real-time Telemetry & KPIs, Executive Analytics & Reporting Interface, Enterprise Operations Synergy Platform Overview, CipherSuite Enterprise Landing Interface, Finance & Accounting Floor Spec, Finance & Accounting Office Isometric Illustration (+18 more)

### Community 15 - "dekaeMil.test.ts"
Cohesion: 0.06
Nodes (46): BKNode, BKTree, CANONICAL_ENTERPRISE_COLUMNS, defaultColumnBKTree, levenshteinDistance(), CommandDirective, CommandExecutionResult, executeCommandDirective() (+38 more)

### Community 16 - "Deployment & Infrastructure"
Cohesion: 0.09
Nodes (25): Keycloak BackendTLSPolicy, CipherSuite Domain HTTPRoute, Envoy Gateway Edge Routing Manifest, Keycloak Identity HTTPRoute, Keycloak Identity Deployment, Keycloak Kubernetes Identity Resources, Keycloak Isolated Network Policies, PostgreSQL Identity StatefulSet (+17 more)

### Community 17 - "execution.test.ts"
Cohesion: 0.21
Nodes (19): RFC-8785, calculatePlanHash(), canonicalJson(), sha256Hex(), generateStateDiff(), isSecretKey(), maskSecrets(), RFC-6902 (+11 more)

### Community 18 - "authAndChannels.ts"
Cohesion: 0.12
Nodes (32): beginOAuthFlow(), completeOAuthFlow(), createPasskeyLoginOptions(), decodeClientDataJson(), decryptToken(), encryptToken(), generatePkcePair(), getContactTimeline() (+24 more)

### Community 19 - "lucide-react"
Cohesion: 0.23
Nodes (17): ExecutiveCommandDashboard(), COLUMNS, DealItem, SalesDepartmentView(), SAMPLE_DEALS, WorkspaceConfiguratorModal(), ZeroKnowledgeModularCrmPlatform(), useWorkspace() (+9 more)

### Community 20 - "Graph Intelligence & Cypher"
Cohesion: 0.08
Nodes (24): dependencies, express, tsx, devDependencies, @types/express, @types/node, typescript, engines (+16 more)

### Community 21 - "Model Adaptation & LoRA"
Cohesion: 0.09
Nodes (23): Context Resolver Stage, Dialogue State Machine Contracts, Department-Aware Autonomous Execution Architecture Specification, Execution Plan Contract, Five-Stage Execution Pipeline, Local Schema Knowledge Graph, Policy & SkillSpector Gate Stage, Proof Artifact Generator Stage (+15 more)

### Community 23 - "invoicing.test.ts"
Cohesion: 0.12
Nodes (34): password, suffix, tenants, appendInvoiceAuditLog(), AuditRecord, computeAuditHash(), GENESIS_HASH, InvoiceAuditAction (+26 more)

### Community 24 - "package.json / express"
Cohesion: 0.10
Nodes (20): express, react, react-dom, tsx, @types/express, @types/node, @types/react, @types/react-dom (+12 more)

### Community 25 - "contracts.test.ts"
Cohesion: 0.16
Nodes (17): assertEntitled(), Principal, assertWorkflowOwner(), authorizeIntent(), closeInputFor(), workflowIdFor(), connectGateway(), WorkflowGateway (+9 more)

### Community 26 - "DepartmentWorkbench.tsx"
Cohesion: 0.15
Nodes (15): DepartmentWorkbench(), RecordReference, WorkerReply, WorkflowState, EntitlementSettings(), Department(), Department(), Department() (+7 more)

### Community 27 - "service.test.ts"
Cohesion: 0.14
Nodes (15): readGraphConfiguration(), secretFile(), app, configuration, server, migrateGraph(), CypherStatement, GraphTransport (+7 more)

### Community 28 - "BizIntegrationsView.tsx"
Cohesion: 0.29
Nodes (11): AuthScreen(), CLIENT_DISPOSABLE_DOMAINS, isClientDisposableDomain(), normalizeClientCanonicalEmail(), authenticateBrowserPasskey(), base64UrlToBuffer(), bufferToBase64Url(), isWebAuthnSupported() (+3 more)

### Community 29 - "scripts / ai:graph"
Cohesion: 0.11
Nodes (19): scripts, ai:graph, ai:reality-check, ai:ui-check, ai:workbench-ui-check, build, build:runtime, clean (+11 more)

### Community 30 - "assistantWorkbench.ts / assignmentRep..."
Cohesion: 0.16
Nodes (24): assignmentReply(), captureRefs(), contextsFor(), creationReply(), currentUser(), onboardingFields, onboardingForm(), onboardingLabels (+16 more)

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
Nodes (21): AssistantConfiguration, AssistantSettings(), DEPARTMENT_NAMES, BizAssistantView(), Message, TaskForm(), CustomerOnboardingForm(), DocumentVerificationView() (+13 more)

### Community 35 - "Workflow Orchestration & Sagas"
Cohesion: 0.16
Nodes (14): Caddy Reverse Proxy & TLS Service, CipherSuite Enterprise Application Service, Graph Service, Hyperswitch Payment Router Service, Neo4j Database Service, Orchestrator Service, Orchestrator Worker Service, Wasm Sandbox Service (+6 more)

### Community 36 - "orchestrator/package.json"
Cohesion: 0.06
Nodes (32): @temporalio/client, @temporalio/common, dependencies, express, @temporalio/activity, @temporalio/client, @temporalio/common, @temporalio/worker (+24 more)

### Community 37 - "BizModuleView.tsx"
Cohesion: 0.07
Nodes (39): RFC-4180, BizModuleView(), ContactCommunicationItem, formatCellValue(), TicketReply, BizRecordModal(), BizRecordModalProps, ATTENTION (+31 more)

### Community 38 - "privacy.ts"
Cohesion: 0.19
Nodes (8): EdgeInput, hashWord(), LocalRedactionVault, parseLocalIntent(), redactLocally(), vault, Department, @mlc-ai/web-llm

### Community 39 - "Contracts & Schema"
Cohesion: 0.15
Nodes (12): exports, ./json-rpc, ./node, ./openapi, name, private, scripts, build (+4 more)

### Community 40 - "Contracts & Schema"
Cohesion: 0.15
Nodes (12): compilerOptions, declaration, lib, module, moduleResolution, outDir, rootDir, skipLibCheck (+4 more)

### Community 41 - "saga.ts"
Cohesion: 0.18
Nodes (11): DealCloseInput, @temporalio/workflow, CompensationFailure, DealCloseActivities, DealCloseResult, runDealCloseSaga(), SagaFailure, autonomousDealCloseWorkflow() (+3 more)

### Community 42 - "temporal.integration.ts"
Cohesion: 0.11
Nodes (7): @temporalio/testing, @temporalio/worker, repository, secret(), config, health, shutdown()

### Community 43 - "Contracts & Schema"
Cohesion: 0.18
Nodes (10): Domain Documentation Consumption Guide, Ubiquitous Language & Glossary Rule, AI Seal Secret & HMAC Receipt Verification, AI Execute Endpoint (/api/ai/execute), Live Business Attention Briefing (/api/ai/chat), Conversational Customer Onboarding & Assignment (/api/ai/assist), Department-Aware Autonomous Execution Specification, Autonomous Integrations Matrix (Graphify, Ruflo, SkillSpector, OmniRoute) (+2 more)

### Community 44 - "Security & RBAC Controls"
Cohesion: 0.20
Nodes (11): app, attempt(), contactRes, db, demoAgain, leaked, notifyReq, notifyRes (+3 more)

### Community 45 - "[department]/page.tsx"
Cohesion: 0.20
Nodes (11): DepartmentPage(), modules, Home(), WorkspaceShell(), availableModules(), MODULES, requireModule(), nextConfig (+3 more)

### Community 46 - "Graph Intelligence & Cypher"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 47 - "Workflow Orchestration & Sagas"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, esModuleInterop, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 48 - "Wasm Agent Sandbox"
Cohesion: 0.17
Nodes (11): compilerOptions, lib, module, moduleResolution, outDir, rootDir, skipLibCheck, strict (+3 more)

### Community 49 - "orchestrator/src/worker.ts"
Cohesion: 0.29
Nodes (9): ContractError, secretKey(), signPrincipalToken(), TokenOptions, verifyPrincipalToken(), @temporalio/activity, Config, createActivities() (+1 more)

### Community 50 - "Security & RBAC Controls"
Cohesion: 0.18
Nodes (11): Executive Enterprise Color System, Low-Contrast Depth and Soft Geometry, Executive Precision Design System, Enterprise Typographic Hierarchy, Twelve-Control Security Assurance Register (CS-01 to CS-12), CipherSuite HTML Entrypoint, System Font Fallback Policy (No External Fonts), Semgrep Rule: no-eval (+3 more)

### Community 51 - "dependencies / compression"
Cohesion: 0.18
Nodes (11): dependencies, compression, express, lucide-react, motion, react, react-dom, @tailwindcss/vite (+3 more)

### Community 52 - "SlackWorkspace.tsx"
Cohesion: 0.15
Nodes (18): COMMON_EMOJIS, DDPConnectionListener, DDPMessageEvent, DDPMessageListener, DDPPresenceListener, DDPTypingEvent, DDPTypingListener, DDPUserPresenceEvent (+10 more)

### Community 53 - "Wasm Agent Sandbox"
Cohesion: 0.27
Nodes (10): binary, body, func(), imports, names, section(), str(), types (+2 more)

### Community 54 - "Security & RBAC Controls"
Cohesion: 0.20
Nodes (10): Kyverno Release Signature Verification ClusterPolicy, Sigstore Rekor Cosign Verification Rule, Checkov IaC Scanner, Cosign Container Signature & Attestation, Candidate Signing and Publication Job, Security Verification Job, Security Gates CI/CD Pipeline, Semgrep SAST Scanner (+2 more)

### Community 55 - "devDependencies / esbuild"
Cohesion: 0.20
Nodes (10): devDependencies, esbuild, playwright, tailwindcss, @types/compression, @types/express, @types/node, @types/react (+2 more)

### Community 56 - "ref_react"
Cohesion: 0.09
Nodes (25): MatchResult, Props, ACTION_LABELS, AutomationRule, BizAutomationView(), BizAutomationViewProps, TRIGGER_LABELS, BizIntegrationsView() (+17 more)

### Community 57 - "SecurityCentre.tsx"
Cohesion: 0.31
Nodes (8): SECURITY_CONTACT, SECURITY_CONTROLS, SECURITY_METRICS, SECURITY_PILLARS, SECURITY_REVIEW_DATE, SecurityControl, SecurityMetric, SecurityPillar

### Community 58 - "emailSpamGuard.ts"
Cohesion: 0.13
Nodes (22): DISPOSABLE_EMAIL_DOMAINS, EmailGuardValidationResult, extractEmailDomain(), getDomainSuffixes(), getTenantSpamRules(), hasPlusAlias(), INITIAL_DISPOSABLE_DOMAINS, isDisposableEmailDomain() (+14 more)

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

### Community 64 - "engine.ts"
Cohesion: 0.18
Nodes (13): ENTITY_TABLE_MAP, getEntityTableName(), CompensatingAction, executePlanInternal(), executePlanSync(), IdempotencyError, resolveReferences(), resolveStep() (+5 more)

### Community 65 - "Contracts & Schema"
Cohesion: 0.29
Nodes (6): Temporal Activity Compensation Pattern, Autonomous Trust Boundaries, Bounded WebAssembly Agent Sandbox, BizSuite Django Architecture Reference, Generic Views and Module Registry Pattern, Client/Server Intent Privacy Boundary

### Community 66 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, start, test, typecheck, verify:light

### Community 67 - "ref_node_fs"
Cohesion: 0.06
Nodes (32): root, walk(), playwright, app, {baseUrl,unregister}, db, address, app (+24 more)

### Community 69 - "Model Adaptation & LoRA"
Cohesion: 0.40
Nodes (5): GitHub Issue Tracker Operations Guide, Pull Requests Triage Policy, Wayfinding Issue Operations, Canonical Triage Labels Specification, Triage Roles to Labels Mapping

### Community 70 - "BizVerticalsView.tsx"
Cohesion: 0.10
Nodes (39): AgentesAgent, AgentesApproval, AgentesMcpHubView(), AgentesMessage, DEFAULT_TOOL_ARGS, McpToolDef, isExternalRole(), AddBoqModal() (+31 more)

### Community 71 - "vaultExporter.ts"
Cohesion: 0.60
Nodes (4): buildCompanyObsidianVault(), crc32(), CRC_TABLE, createZipArchive()

### Community 72 - "schema.ts"
Cohesion: 0.15
Nodes (23): GRAPH_EDGE_ENDPOINTS, GRAPH_STATUSES, GraphLinkParams, GraphMutationParams, GraphNodeType, GraphTraversalParams, NODE_DEPARTMENTS, createGraphApp() (+15 more)

### Community 75 - "Model Adaptation & LoRA"
Cohesion: 0.67
Nodes (3): Dependabot GitHub Actions Updates, Dependabot Configuration, Dependabot NPM Dependency Updates

### Community 92 - "ref_node_sqlite"
Cohesion: 0.21
Nodes (19): departments, resolveContext(), dateCandidates(), parseSlots(), processDialogue(), extractGroundedSlots(), PolicyGateError, buildSchemaContextGraph() (+11 more)

### Community 93 - "Direct $0-Middleware OAuth 2.0, Passkeys, External Channels & Spam Guard Setup Guide"
Cohesion: 0.20
Nodes (9): 1. Cryptographic Token Vault (`ENCRYPTION_KEY`), 2. Google Cloud Console Setup (Google OAuth 2.0 PKCE + Gmail API + Cloud Pub/Sub), 3. Microsoft Entra ID Setup (OAuth 2.0 PKCE + Microsoft Graph Outlook Webhooks), 4. WebAuthn Passkeys & Zero-Trust Email / Spam Guard, Direct $0-Middleware OAuth 2.0, Passkeys, External Channels & Spam Guard Setup Guide, Step A: Configure OAuth Consent Screen & Credentials, Step A: Register Entra Application, Step B: Enable Gmail API & Configure Cloud Pub/Sub Push (`users.watch`) (+1 more)

### Community 94 - "db.ts"
Cohesion: 0.09
Nodes (47): address, app, db, tcp, db, extended, db, [issuer, subject, userId] (+39 more)

### Community 97 - "Design Spec: Modular 7-Department CRM (Light UI)"
Cohesion: 0.13
Nodes (14): 1. Constraints, 2. Tokens, 3. Departments and gating model, 4.1 Workspace configurator (modal, 960px wide), 4.2 Command dashboard, 4.3 Department view: Sales pipeline + record drawer, 4. Component contracts, 5. Accessibility (+6 more)

### Community 99 - "cipherAi.ts"
Cohesion: 0.21
Nodes (10): answerExecutiveQuestion(), buildDeterministicBriefing(), formatMoney(), CipherAiResponse, CitationItem, VerifiedClaim, MODULE_REGISTRY, AnalyticsSummary (+2 more)

### Community 100 - "CIPHERSUITE MULTI-VERTICAL ARCHITECTURE BLUEPRINT (`VERTICAL_BLUEPRINT.md`)"
Cohesion: 0.14
Nodes (13): 1. System Architecture Overview, 2.1 Core Table Upgrades (`companies` & `users`), 2.2 Real Estate Vertical Extension Tables, 2.3 Construction Vertical Extension Tables, 2.4 Zero-Fork Document Template Engine Table, 2. Database Schema & Migration Contracts (`server/db.ts`), 3. Zero-Trust RBAC Permission & Row-Level Isolation Matrix, 4.1 Vertical Provisioning & Customisation Endpoints (+5 more)

### Community 101 - "contact-proof.mts"
Cohesion: 0.29
Nodes (4): app, codes, db, layer

### Community 102 - "bizsuite.ts"
Cohesion: 0.13
Nodes (24): AuthenticatedContext, AuthenticatedContext, AuthSession, AgentesMcpHubViewProps, AuthScreenProps, Props, Row, stages (+16 more)

### Community 104 - "build-classifier.mjs"
Cohesion: 0.20
Nodes (8): binary, close, directory, instructions, name, section(), transform, uleb()

### Community 105 - "verify-light.mjs"
Cohesion: 0.33
Nodes (5): files, forbidden, root, violations, walk()

### Community 106 - "ModuleKey"
Cohesion: 0.13
Nodes (20): BriefSection, RecordRef, ThreadState, EngineExecutionResult, parseIntent(), splitPromptClauses(), topologicalSort(), Props (+12 more)

### Community 107 - "test-recovery.ts"
Cohesion: 0.14
Nodes (10): companyId, db, input, now, userId, output, report, source (+2 more)

## Knowledge Gaps
- **131 isolated node(s):** `react`, `react-dom`, `@types/node`, `@types/react`, `@types/react-dom` (+126 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 849 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **20 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `UserProfile` connect `bizsuite.ts` to `engine.ts`, `cipherAi.ts`, `BizModuleView.tsx`, `fileeImportService.ts`, `runtimeIntegrations.test.ts`, `createId`, `BizVerticalsView.tsx`, `ModuleKey`, `server/app.ts`, `Web Client & Edge AI`, `BizIntegrationsView.tsx`, `authAndChannels.ts`, `SlackWorkspace.tsx`, `assistantWorkbench.ts / assignmentRep...`, `ref_react`, `ref_node_sqlite`, `db.ts`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._
- **What connects `react`, `react-dom`, `@types/node` to the rest of the system?**
  _131 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `RocketChatFullClient` be split into smaller, more focused modules?**
  _Cohesion score 0.06568832983927324 - nodes in this community are weakly interconnected._
- **Why does `next` connect `[department]/page.tsx` to `lib/server.ts`, `Web Client & Edge AI`, `layout.tsx`?**
  _High betweenness centrality (0.044) - this node is a cross-community bridge._
- **Should `verify-all.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.058279370952821465 - nodes in this community are weakly interconnected._
- **Why does `RocketChatFullClient` connect `RocketChatFullClient` to `SlackWorkspace.tsx`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Should `Contracts & Schema` be split into smaller, more focused modules?**
  _Cohesion score 0.09014675052410902 - nodes in this community are weakly interconnected._