# Incident response

## Severity

- **SEV1:** confirmed cross-tenant access, credential compromise, payment fraud, or data loss.
- **SEV2:** authentication outage, invoice/approval integrity failure, or sustained 5xx.
- **SEV3:** degraded feature, single-tenant issue, or suspicious activity without confirmed impact.

## First 15 minutes

1. Name an incident commander and a scribe.
2. Open a private channel; keep customer data out of it.
3. Preserve evidence: application logs, Cloudflare logs, GCP audit logs, and a copy of the database before changes.
4. Contain with the least destructive action: revoke sessions/keys, disable a provider, block an IP range, or put the app in maintenance.
5. Record timestamps and every action.

## Containment playbook

- **Suspected session theft:** `DELETE FROM sessions WHERE user_id = ?`; rotate the affected user's passkeys; require password reset.
- **Suspected webhook abuse:** unset `GMAIL_WEBHOOK_SECRET`, stop the Pub/Sub subscription, and inspect `communications` rows by `created_at`.
- **Suspected invoice/payment manipulation:** disable `PAYMENTS_ENABLED`, pause dunning, and verify `fin_invoice_audit_logs` and provider records.
- **AI/agent abuse:** pause the agent (`agentes_agents.status='paused'`), lower its budget, and revoke provider keys.
- **Host compromise:** isolate the VM (remove firewall allow rules), snapshot the disk for forensics, rebuild from Terraform, restore the last known-good database, and rotate every secret.

## Communication

- Internal update every 30 minutes for SEV1, 2 hours for SEV2.
- Customer notice: what happened, what data was involved, what you did, what they should do, and when the next update is. Do not speculate.
- Regulatory notice: follow the legal advice for your jurisdiction (for example GDPR 72-hour notification).

## Recovery

- Fix the root cause, add a regression test, and deploy through CI.
- Verify tenant isolation and audit-chain integrity before reopening.
- Rotate credentials created or exposed during the incident.
- Hold a blameless review within 5 business days; publish a customer-facing summary when appropriate.

## Contacts

Maintain an out-of-band contact list (phone, email) outside the production database and repository.
