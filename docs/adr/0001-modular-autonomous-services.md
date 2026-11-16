# Modular autonomous services with an authenticated CipherSuite bridge

Status: implemented source; hardware and external-service deployment acceptance required.

## Decision

Retain CipherSuite's existing SQLite business store and sessions. Add independently built services under `apps/web` and `services/`, sharing browser-safe TypeScript contracts from `packages/contracts`. An explicit Docker Compose profile enables these services without changing the default production ingress. Each component owns its dependency manifest and build, avoiding an implicit replacement of the existing application.

The canonical departments are Sales, Support, Inventory, Billing, HR, Analytics and Security. Company selection narrows each user's existing permissions on every authenticated request. Administrators do not bypass company selection. Sales maps to existing CRM/Projects, Billing to Finance, HR to HR/Recruitment, and Security includes administrator-only audit/access management. Next routes and navigation independently enforce the same canonical entitlements. Direct legacy API calls also respect company selection.

## Trust boundaries

- The client local pipeline accepts business commands, tokenizes sensitive slots and emits only canonical command literals, opaque record IDs, bounded quantities and redaction tokens. The local reidentification map is never transmitted. Unrecognized prose cannot be sent as a sanitized command.
- The browser receives a minimal principal. The Next server proves possession of the service key with a timestamped HMAC before the existing authenticated session endpoint returns a short-lived signed service token. Service tokens are never returned by the Next browser API. Current session and entitlement checks occur on every server route.
- Temporal history contains tenant/actor IDs, request IDs and entity IDs, not customer names, financial figures, cookies or service credentials. Activities mint fresh, expiring service credentials. Actual invoice amounts come from the existing ERP deal snapshot; a company administrator must configure the tax rate explicitly.
- Activity state binds request IDs to exact tenant/actor/input fingerprints. Forward activities recheck live access. Compensations can undo only that actor's recorded effects, even after forward access is revoked. Compensation tombstones block late forward retries. Paid invoices and independently changed deal state require reconciliation instead of destructive rollback.
- Graph requests expose allowlisted, parameterized tools, never arbitrary Cypher. Every node and relationship traversal is tenant-scoped. The graph contains opaque references and bounded business status values. Account–supplier links must be explicitly imported; they cannot be inferred from a legacy schema that does not contain that relationship.
- Untrusted agent transforms run as bounded WebAssembly with no ambient filesystem, environment or arbitrary JavaScript execution. Network access is default deny. Worker termination provides a host-side execution deadline in addition to Wasm memory limits.

## Confidentiality limits

Client redaction and confidential computing address different threats. Redacted requests reduce backend disclosure; a confidential VM protects runtime memory from the infrastructure under the vendor's threat model. Neither automatically establishes a zero-knowledge system or protects a compromised application running inside an enclave.

The existing ERP still processes authorized PII and billing amounts. Existing legacy forms and authentication are not retroactively a zero-knowledge protocol. New client business-intent requests are privacy restricted. Confidential deployments require supported hardware, approved measurements, authenticated attestation, attestation-bound key release and encrypted storage. Ordinary local Docker is explicitly non-confidential. Encryption-in-use must not be claimed from environment variables or container settings.

WebLLM uses WebGPU. Its Wasm runtime is not a general CPU-model fallback. When GPU inference is unavailable, the separate deterministic Wasm parser remains usable. A sub-50ms measurement applies only to warmed deterministic intent/redaction processing, not model loading or general LLM generation.

## Verification

Run the legacy test/build suite and the platform verification commands described in `docs/platform-operations.md`. Dependency-independent unit tests do not prove a Temporal server, Neo4j deployment, Next production build, Extism runtime, or hardware attestation is operational. Such checks must be reported separately and block production promotion until successful. Pin and commit transitive dependency lockfiles before claiming reproducible builds for newly added services.
