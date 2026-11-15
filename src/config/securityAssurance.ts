// Public, curated assurance summary. Detailed vulnerability reports stay private.
// A local test or operator observation is not an independent audit or full control verification.
export const SECURITY_REVIEW_DATE = '15 November 2026';
export const SECURITY_CONTACT = 'contact@ciphersuite.software';
export const SECURITY_CONTROLS = [
  { id: 'CS-01', title: 'HTTPS and TLS', status: 'Partial', evidence: 'Operator supplied a successful public HTTPS health check on 15 November 2026.', next: 'Protocol, cipher, certificate-renewal and redirect testing remains to be recorded.' },
  { id: 'CS-02', title: 'HTTP security headers', status: 'Partial', evidence: 'Operator supplied CSP frame restrictions, nosniff and framing headers from the deployed health endpoint.', next: 'Review all page types, CSP coverage and HSTS before claiming a configuration grade.' },
  { id: 'CS-03', title: 'Website vulnerability testing', status: 'Pending', evidence: 'A ZAP baseline step is defined for a disposable test deployment.', next: 'Retain a completed report. Authenticated staging and business-logic testing remain outstanding.' },
  { id: 'CS-04', title: 'Dependency vulnerabilities', status: 'Pending', evidence: 'Trivy dependency and image scan commands are defined in CI.', next: 'Record a successful scan with database freshness, dependency scope and triaged findings.' },
  { id: 'CS-05', title: 'Source-code review', status: 'Partial', evidence: 'An internal source assessment and targeted Semgrep rules exist.', next: 'Retain scanner output and extend review beyond the small local rule set.' },
  { id: 'CS-06', title: 'Dependency alerts', status: 'Pending', evidence: 'Dependabot update configuration is maintained with the source.', next: 'Repository owner must verify alert availability and enablement in GitHub settings.' },
  { id: 'CS-07', title: 'Secret exposure', status: 'Partial', evidence: 'Bundled payment-service secrets were removed and secret scanning is defined.', next: 'Verify deployed rotation, historical exposure and completed scan results privately.' },
  { id: 'CS-08', title: 'Company isolation', status: 'Partial', evidence: 'Automated tests exercise cross-company reads, edits, deletes, search and selected workflows using isolated data.', next: 'Extend the endpoint matrix and repeat against two staging tenants.' },
  { id: 'CS-09', title: 'Role and module permissions', status: 'Partial', evidence: 'Automated tests cover selected restricted-role actions and notification permission revocation.', next: 'Complete the role × endpoint matrix and test privileged-account removal.' },
  { id: 'CS-10', title: 'Authentication and sessions', status: 'Partial', evidence: 'Tests exercise hashed session storage, expiry, production demo denial and forged SSO-header rejection.', next: 'Password recovery and deployed MFA/identity lifecycle testing are not complete. SSO is not claimed as live.' },
  { id: 'CS-11', title: 'API abuse and uploads', status: 'Partial', evidence: 'Tests exercise public request quotas and malformed-input handling.', next: 'Inventory upload routes and test applicable file controls. Test sustained/distributed abuse only in staging.' },
  { id: 'CS-12', title: 'Recovery and audit evidence', status: 'Partial', evidence: 'Audit-writing behavior has selected regression coverage; encrypted backup/restore utilities exist.', next: 'A real restore rehearsal, audit coverage review and incident exercise remain outstanding.' },
] as const;
