# CipherSuite shared contracts

Version 1 freezes seven independently entitled departments: Sales, Support, Inventory, Billing, HR, Analytics, and Security. Administrators still require an explicit department entitlement. Browser-safe types and runtime parsers live in `src/index.ts`; HMAC-signed session verification is isolated in `src/node.ts` and must never enter a client bundle.

`openapi.json` describes REST payloads and authentication requirements. `json-rpc.schema.json` describes the JSON-RPC envelope and allowed methods. `proto/ciphersuite.proto` describes gRPC interfaces for department reads, sanitized intents, graph traversal, durable workflow submission, and sandbox transformations. The protobuf source defines interfaces; it is not a claim that a gRPC listener is enabled. Runtime transports explicitly advertise which interfaces they implement.

## Privacy boundary

Raw prompt text does not cross the browser/server boundary. `SanitizedIntent.text` is one of seven canonical commands. Slot keys are allowlisted; identity fields are opaque IDs, quantity and traversal bounds are integers, and sensitive slots are redaction tokens such as `[PII_EMAIL_1]`. An arbitrary customer name cannot be reliably recognized by regex alone, so the contract rejects arbitrary free text instead of asserting that a detector can discover every kind of PII. Token mappings remain client-side. Generic graph and resource parsers are data contracts for trusted service responses and must not be used to accept arbitrary client properties; public graph RPCs expose smaller tenant-free parameter objects.

`DealCloseInput` is an internal workflow contract. Its tenant and actor fields are inserted from the verified principal by the gateway; accepting those fields from an unauthenticated browser would violate the boundary. No contact details or financial amounts are carried in a workflow invocation.

## Sessions

Use at least 32 random key bytes from a secret provider. HS256 tokens bind issuer, audience, actor, tenant, entitlements, and expiry. Tokens live for at most one hour. Verification rejects expired sessions, unsigned or algorithm-confused tokens, and issuer/audience mismatches. Services must recheck department and role with `assertEntitled` before database access; possession of an internal service URL is not authorization.

## Checks

From the repository root:

```sh
node --import tsx --test packages/contracts/test/contracts.test.ts
./node_modules/.bin/tsc -p packages/contracts/tsconfig.json --noEmit
```

Contract tests cover canonical commands, PII and money rejection, explicit entitlements, tenant-field injection, graph bounds, and JWT signature/expiry/issuer/audience validation. The package has no external runtime dependency.
