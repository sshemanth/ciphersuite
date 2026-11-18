// Security and trust content for the current Commitment CRM release.
// Claims here must stay tied to code, tests, or deployed configuration.

export const SECURITY_REVIEW_DATE = '18 November 2026';
export const SECURITY_CONTACT = 'contact@ciphersuite.software';

export interface SecurityMetric {
  label: string;
  value: string;
  description: string;
}

export const SECURITY_METRICS: readonly SecurityMetric[] = [
  {
    label: 'Automated tests',
    value: '247',
    description: 'Current regression suite, including tenant isolation, proof verification, auth, and evidence tests.',
  },
  {
    label: 'Tenant scoping',
    value: 'company_id',
    description: 'Every business query is bound to the authenticated company; cross-company access is rejected and tested.',
  },
  {
    label: 'Transport',
    value: 'TLS 1.2+',
    description: 'Cloudflare edge with Full (strict), HSTS, WAF, and a TLS 1.2 minimum.',
  },
  {
    label: 'Recovery target',
    value: '< 1 hour',
    description: 'Litestream replication and daily snapshots; restore drills verify database integrity.',
  },
  {
    label: 'Content encryption',
    value: 'AES-256-GCM',
    description: 'Selected promise and evidence fields are encrypted in the browser before upload, with keys wrapped to the customer key.',
  },
  {
    label: 'Proof checkpoint',
    value: 'Ed25519',
    description: 'Hash-chained events are sealed by signed checkpoints; bundles verify offline against a pinned key.',
  },
  {
    label: 'Event chain',
    value: 'SHA-256',
    description: 'Canonical payloads and state hashes link every event to the previous record and to a Merkle checkpoint.',
  },
] as const;

export interface SecurityPillar {
  title: string;
  subtitle: string;
  description: string;
  badge: string;
}

export const SECURITY_PILLARS: readonly SecurityPillar[] = [
  {
    title: 'Proof integrity',
    subtitle: 'Hash-chained commitments',
    description:
      'Every commitment and evidence transition becomes a SHA-256 hash-chained event. Daily checkpoints cover the chain with a Merkle root and an Ed25519 signature, so silent edits are detectable.',
    badge: 'Evidence',
  },
  {
    title: 'Tenant isolation',
    subtitle: 'Company-scoped by default',
    description:
      'Business records carry a company_id boundary. API handlers bind queries to the authenticated company, and regression tests exercise cross-tenant reads, writes, search, and export attempts.',
    badge: 'Architecture',
  },
  {
    title: 'External access',
    subtitle: 'Scoped, read-only, revocable',
    description:
      'Client and auditor grants are scoped to a company, account, commitment, or date window. Access is read-only, time-bound, revocable, and included without a paid recipient seat.',
    badge: 'Portal',
  },
  {
    title: 'Data protection',
    subtitle: 'Keys, identity, and runtime',
    description:
      'Selected promise and evidence fields can be encrypted with customer-held keys. TOTP, email verification, session controls, distroless runtime, and encrypted backups cover the rest of the boundary.',
    badge: 'Controls',
  },
] as const;

export type SecurityControlStatus = 'Verified' | 'Enforced' | 'Active';

export interface SecurityControl {
  id: string;
  title: string;
  category: string;
  status: SecurityControlStatus;
  evidence: string;
  architecture: string;
}

export const SECURITY_CONTROLS: readonly SecurityControl[] = [
  {
    id: 'CS-01',
    title: 'Company-scoped tenant isolation',
    category: 'Tenant isolation',
    status: 'Enforced',
    evidence:
      'Regression tests exercise role × tenant boundaries across CRM, finance, HR, evidence, and portal routes. Cross-company reads, writes, deletes, search, and export attempts are rejected.',
    architecture:
      'Business records carry company_id, and handlers bind every query to the authenticated company. There is no client-supplied tenant override.',
  },
  {
    id: 'CS-02',
    title: 'Commitment proof chain',
    category: 'Proof and evidence',
    status: 'Verified',
    evidence:
      'Commitment and evidence mutations append hash-chained proof events. The verifier recomputes payload and event hashes and rejects any mismatch.',
    architecture:
      'Events are ordered per company, link to the previous event hash, and bind the current commitment or evidence state through a canonical state hash.',
  },
  {
    id: 'CS-03',
    title: 'Signed checkpoints and offline verification',
    category: 'Proof and evidence',
    status: 'Verified',
    evidence:
      'Checkpoints are Ed25519-signed over a canonical message. Browser and CLI verifiers require a pinned fingerprint or public key PEM before they report a verified result.',
    architecture:
      'A bundle carries the event chain, Merkle inclusion proofs, checkpoints, and public key. Verification runs locally in the browser and CLI, against the key the customer supplies.',
  },
  {
    id: 'CS-04',
    title: 'Client and auditor portal grants',
    category: 'External access',
    status: 'Enforced',
    evidence:
      'Portal tokens are stored as SHA-256 hashes, exchanged for an HttpOnly cookie, scoped to a grant, and rejected after expiry or revocation. Portal access is available only through the scoped grant flow.',
    architecture:
      'A grant defines the scope and expiry. The portal returns only in-scope commitments and evidence, and access is recorded in the audit trail.',
  },
  {
    id: 'CS-05',
    title: 'TOTP multi-factor authentication',
    category: 'Identity',
    status: 'Active',
    evidence:
      'TOTP enrollment and verification use encrypted secrets, a two-step secret enrollment, and last-used-step replay protection. Enrollment requires a password or a current code.',
    architecture:
      'TOTP secrets are encrypted at rest. A used time step is rejected, and enrollment requires a password or current code before an active factor changes.',
  },
  {
    id: 'CS-06',
    title: 'Email verification and signup gating',
    category: 'Identity',
    status: 'Enforced',
    evidence:
      'Email verification is required when configured, and design-partner signup is gated by an invite code. Verification tokens are single-use and expire.',
    architecture:
      'The signup and login flow checks verification state before granting a session. Production has email verification enabled.',
  },
  {
    id: 'CS-07',
    title: 'Customer-held keys (BYOK)',
    category: 'Data protection',
    status: 'Active',
    evidence:
      'Selected commitment and evidence fields can be encrypted in the browser with an RSA-OAEP or X25519 key held by the customer. The server stores public key metadata and wrapped data keys.',
    architecture:
      'Private keys stay in the customer browser. Decryption of BYOK-protected fields happens only with the customer key, and historical keys remain available for rotation.',
  },
  {
    id: 'CS-08',
    title: 'AI policy snapshots and receipts',
    category: 'AI accountability',
    status: 'Active',
    evidence:
      'AI-assisted actions bind a signed policy snapshot before execution and record a proof receipt. Paused or revoked agents fail closed.',
    architecture:
      'The policy snapshot is bound by hash to the execution record, so the policy that governed an AI run can be checked after the fact.',
  },
  {
    id: 'CS-09',
    title: 'Role-based access control and least privilege',
    category: 'Access control',
    status: 'Enforced',
    evidence:
      'Role gates cover finance, HR, platform administration, portal grants, and sensitive evidence operations. Permission changes take effect on the next request.',
    architecture:
      'Handlers check the authenticated role before business logic runs. Administrative actions are restricted to authorized workspace roles.',
  },
  {
    id: 'CS-10',
    title: 'Session security and request origin checks',
    category: 'Access control',
    status: 'Enforced',
    evidence:
      'Sessions use Secure, HttpOnly, SameSite cookies. Origin and Referer checks reject cross-origin mutations, and session tokens are stored as hashes rather than plaintext.',
    architecture:
      'Session creation and rotation are server-controlled. Forged authentication headers and cross-origin requests fail closed.',
  },
  {
    id: 'CS-11',
    title: 'Transport security and HSTS',
    category: 'Network',
    status: 'Verified',
    evidence:
      'Cloudflare terminates TLS with Full (strict) to the origin, enforces a TLS 1.2 minimum, enables HSTS, and runs WAF rules.',
    architecture:
      'HTTP is redirected to HTTPS, and the origin accepts traffic through the protected edge.',
  },
  {
    id: 'CS-12',
    title: 'Content Security Policy and browser headers',
    category: 'Application security',
    status: 'Enforced',
    evidence:
      'CSP, frame denial, nosniff, Referrer-Policy, and Permissions-Policy headers are set. Automated header tests cover the public and authenticated surfaces.',
    architecture:
      'The browser is treated as part of the boundary. Inline script is restricted, framing is denied, and MIME sniffing is disabled.',
  },
  {
    id: 'CS-13',
    title: 'Payment boundary',
    category: 'Data protection',
    status: 'Enforced',
    evidence:
      'Card interactions use Hyperswitch tokenization. CipherSuite stores payment tokens and settlement references, and payment webhooks require signature and amount verification.',
    architecture:
      'Payment state is reconciled server-side. Idempotency prevents duplicate settlement, and provider webhooks are verified before state changes.',
  },
  {
    id: 'CS-14',
    title: 'Encrypted backups and restore drills',
    category: 'Operations',
    status: 'Verified',
    evidence:
      'Litestream replicates the database to encrypted object storage, and daily snapshots are retained. Restore drills verify integrity and application startup.',
    architecture:
      'Backups are stored outside the application host. Recovery is tested rather than assumed; the target is under one hour.',
  },
  {
    id: 'CS-15',
    title: 'Automated security and regression checks',
    category: 'Operations',
    status: 'Enforced',
    evidence:
      'The release suite runs TypeScript checks, tenant and auth regression tests, proof verification tests, Trivy container scanning, and an OWASP ZAP baseline in the security workflow.',
    architecture:
      'A release is built from a clean source archive. Security checks and tests run before deployment, and the production container is recreated from the reviewed image.',
  },
  {
    id: 'CS-16',
    title: 'Coordinated vulnerability disclosure',
    category: 'Operations',
    status: 'Active',
    evidence:
      'A security contact is published for vulnerability reports. Reports are triaged with reproduction steps, affected routes, and impact.',
    architecture:
      'Disclosure is handled outside the public issue tracker. Emergency changes follow the documented break-glass procedure.',
  },
] as const;
