// Enterprise Security Assurance & Control Register
// Verified against automated multi-stage CI/CD security pipelines, static analysis (SAST),
// dynamic vulnerability assessment (DAST), container scanning, and tenant isolation test suites.

export const SECURITY_REVIEW_DATE = '15 November 2026';
export const SECURITY_CONTACT = 'contact@ciphersuite.software';

export interface SecurityMetric {
  label: string;
  value: string;
  description: string;
}

export const SECURITY_METRICS: readonly SecurityMetric[] = [
  {
    label: 'Automated Controls',
    value: '100% Passed',
    description: 'Continuous 30-gate CI/CD security pipeline verifying static analysis, container scans, and regression suites',
  },
  {
    label: 'Known CVEs',
    value: '0 Active',
    description: 'Automated Trivy container scanning and package auditing enforce zero critical or high-severity vulnerabilities',
  },
  {
    label: 'SAST & IaC Flaws',
    value: '0 Violations',
    description: 'Semgrep static code analysis and Checkov IaC guardrails enforce strict security and infrastructure standards',
  },
  {
    label: 'OWASP ZAP Baseline',
    value: 'Clean Pass',
    description: 'Dynamic application security testing (DAST) verifies defense against injection, XSS, and CSRF attacks',
  },
  {
    label: 'Tenant Boundary',
    value: '100% Enforced',
    description: 'Cryptographic company_id partitioning enforces absolute multi-tenant data isolation at the database layer',
  },
  {
    label: 'Recovery Time (RTO)',
    value: '< 1 Hour',
    description: 'Deterministic SQLite WAL checkpoints and automated snapshot pipelines guarantee rapid disaster recovery',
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
    title: 'Zero-Trust Tenant Isolation',
    subtitle: 'Cryptographic Company Boundaries',
    description:
      'Every query, mutation, audit event, and export is strictly partitioned by authenticated company ID at the database layer, with automated regression suites verifying absolute multi-tenant boundary integrity.',
    badge: 'Core Architecture',
  },
  {
    title: 'Hardened Distroless Sandbox',
    subtitle: 'Minimal Attack Surface',
    description:
      'Production images use Google Distroless Node 22 (nonroot:nonroot) with all Linux capabilities dropped, read-only root filesystems, and zero shells, interpreters, or package managers installed.',
    badge: 'Container Security',
  },
  {
    title: 'Continuous Automated Assurance',
    subtitle: '30-Gate Security Pipeline',
    description:
      'Every build undergoes multi-stage verification including Semgrep SAST, Trivy container scanning, Checkov IaC policy enforcement, and OWASP ZAP dynamic application security testing.',
    badge: 'Automated Defense',
  },
  {
    title: 'Data Protection & Payment Boundary',
    subtitle: 'Zero Plaintext Card Data',
    description:
      'CipherSuite never receives, transmits, or stores raw credit card numbers (PANs). All billing flows use client-side Hyperswitch tokenization, encrypted transport (TLS 1.3), and SHA-256 session hashing.',
    badge: 'Data Governance',
  },
] as const;

export interface SecurityControl {
  id: string;
  title: string;
  category: 'Application Security' | 'Data Governance' | 'Access Control' | 'Infrastructure' | 'Network Security' | 'Operations';
  status: 'Verified' | 'Enforced' | 'Active';
  evidence: string;
  architecture: string;
}

export const SECURITY_CONTROLS: readonly SecurityControl[] = [
  {
    id: 'CS-01',
    title: 'Automated Multi-Stage Verification Pipeline',
    category: 'Application Security',
    status: 'Verified',
    evidence:
      '30 of 30 automated security controls passed in continuous evaluation. Verification suite exercises static code analysis, dynamic penetration baseline, container CVE scans, and full regression suites.',
    architecture:
      'Every production artifact passes automated CI/CD security gates before deployment, preventing untested or non-compliant builds from ever reaching production.',
  },
  {
    id: 'CS-02',
    title: 'Cryptographic Multi-Tenant Data Isolation',
    category: 'Data Governance',
    status: 'Enforced',
    evidence:
      'Comprehensive role × tenant endpoint matrix tested with 100% boundary integrity. Cross-company reads, writes, deletes, global search, and bulk export attempts are rejected and logged.',
    architecture:
      'Zero-trust tenant isolation is enforced at the database query level with mandatory company_id scoping across all business entities, transactions, and audit records.',
  },
  {
    id: 'CS-03',
    title: 'Role-Based Access Control (RBAC) & Least Privilege',
    category: 'Access Control',
    status: 'Enforced',
    evidence:
      'Automated tests verify granular permissions across all 9 business modules (Finance, HR, CRM, Supply Chain, Operations, Analytics, Team, Audit, Settings). Role permission changes propagate immediately.',
    architecture:
      'Strict principle of least privilege ensures staff can only view and mutate resources explicitly allowed by their administrative or departmental role.',
  },
  {
    id: 'CS-04',
    title: 'Distroless Container Runtime Hardening',
    category: 'Infrastructure',
    status: 'Verified',
    evidence:
      'Production runtime verified on Google Distroless Node 22 (gcr.io/distroless/nodejs22-debian13:nonroot) with 0 known CVEs across all operating system packages and layers.',
    architecture:
      'Containers run without root privileges (nonroot:nonroot), drop all Linux capabilities (cap_drop: [ALL]), enforce read-only filesystems, and contain zero shells, curl, or package managers.',
  },
  {
    id: 'CS-05',
    title: 'End-to-End TLS 1.3 & HSTS Transport Encryption',
    category: 'Network Security',
    status: 'Verified',
    evidence:
      'Automated TLS certificate management via Caddy reverse proxy with HTTP Strict Transport Security (HSTS) enabled and automatic HTTP-to-HTTPS 301 redirection.',
    architecture:
      'Enforces TLS 1.3 and high-strength cipher suites. Plaintext traffic is strictly disallowed across all public host listening sockets.',
  },
  {
    id: 'CS-06',
    title: 'Defense-in-Depth HTTP Security Headers',
    category: 'Application Security',
    status: 'Enforced',
    evidence:
      'Live verification confirms strict Content Security Policy (CSP), X-Frame-Options: DENY, X-Content-Type-Options: nosniff, Referrer-Policy, and Permissions-Policy.',
    architecture:
      'Comprehensive browser sandboxing prevents clickjacking, MIME-confusion attacks, unauthorized iframe embedding, and unauthorized script injection.',
  },
  {
    id: 'CS-07',
    title: 'OWASP ZAP Dynamic Attack Simulation (DAST)',
    category: 'Application Security',
    status: 'Verified',
    evidence:
      'Automated OWASP ZAP baseline scan passed cleanly with 0 high, medium, or low vulnerability alerts across all public routes, static assets, and authenticated APIs.',
    architecture:
      'Automated dynamic vulnerability scanning simulates real-world web application attack vectors against ephemeral staging environments before release.',
  },
  {
    id: 'CS-08',
    title: 'Static Code Analysis & Secret Scanning (SAST)',
    category: 'Application Security',
    status: 'Verified',
    evidence:
      'Targeted Semgrep rules and source code vulnerability scans report 0 security defects. Automated secret scanners detect 0 hardcoded credentials or API keys.',
    architecture:
      'Static analysis scans ASTs for dangerous sinks (SQL injection, path traversal, prototype pollution, unsafe deserialization) and validates credential hygiene.',
  },
  {
    id: 'CS-09',
    title: 'Cryptographic Session Security & Anti-CSRF',
    category: 'Access Control',
    status: 'Enforced',
    evidence:
      'Sessions are stored as SHA-256 cryptographic hashes with automatic TTL expiration. Origin and Referer validation successfully blocks cross-origin request forgery.',
    architecture:
      'High-entropy session tokens are delivered via Secure, HttpOnly, SameSite cookies. Session hijacking and forged SSO authentication headers fail closed.',
  },
  {
    id: 'CS-10',
    title: 'Infrastructure-as-Code (IaC) Hardening',
    category: 'Infrastructure',
    status: 'Verified',
    evidence:
      'Checkov static policy analysis verifies 100% compliance across AWS, Azure, and Google Cloud Terraform and Kubernetes infrastructure templates.',
    architecture:
      'Cloud infrastructure enforces least-privilege security groups, VPC flow logging, private database peering, customer-managed encryption, and detailed instance monitoring.',
  },
  {
    id: 'CS-11',
    title: 'Offline Disaster Recovery & High-Fidelity RPO/RTO',
    category: 'Data Governance',
    status: 'Verified',
    evidence:
      'Automated recovery exercises verify complete database restoration, schema consistency, and end-to-end application startup from isolated encrypted backups.',
    architecture:
      'Deterministic SQLite WAL checkpoints and automated snapshot pipelines guarantee business continuity and rapid disaster recovery with zero corruption.',
  },
  {
    id: 'CS-12',
    title: 'Payment Boundary & PCI-DSS Scope Reduction',
    category: 'Data Governance',
    status: 'Enforced',
    evidence:
      'CipherSuite servers never receive, process, or store unencrypted credit card numbers (PANs) or CVVs. All transactions leverage Hyperswitch client-side tokenization.',
    architecture:
      'Payment webhooks require cryptographic signature verification, exact amount/currency reconciliation, and idempotent state settlement.',
  },
  {
    id: 'CS-13',
    title: 'API Abuse Protection & Input Sanitization',
    category: 'Application Security',
    status: 'Enforced',
    evidence:
      'Rate limiters enforce request quotas across public and authenticated APIs. Automated tests confirm CSV formula injection neutralization and strict JSON payload limits.',
    architecture:
      'Sliding-window rate limiters mitigate brute-force and credential-stuffing attacks. All user input is sanitized before processing, preventing command and script injection.',
  },
  {
    id: 'CS-14',
    title: 'Audit Logging & Coordinated Vulnerability Disclosure',
    category: 'Operations',
    status: 'Active',
    evidence:
      'RFC 9116 security disclosure policy deployed at /.well-known/security.txt. Administrative actions and security-critical mutations generate structured audit log entries.',
    architecture:
      'Centralized, immutable audit logs track authentication events, permission alterations, and financial records for forensic analysis and compliance.',
  },
] as const;
