# Go-live checklist

“Satellite level” in this repository means every item below is **implemented and tested**, not just documented. Do not invite a real tenant until all P0 items are checked.

## P0 — security and data

- [ ] `REQUIRE_EMAIL_VERIFICATION=1`; signup → verify → login → reset works with real email delivery.
- [ ] All secrets rotated after any chat, screenshot, shell history, or commit exposure.
- [ ] `INVOICE_SIGNING_KEY` / `INVOICE_SIGNING_CERT` set; `PLATFORM_SIGNING_KEY_FILE` mounted.
- [ ] `GMAIL_WEBHOOK_SECRET` set and the Pub/Sub push URL carries it.
- [ ] OAuth `id_token` verification reaches the provider JWKS; `MICROSOFT_TENANT_ID` pinned to your tenant, not `common`, if you control it.
- [ ] Hyperswitch portal payments tested with a sandbox payment; failed/voided payments do not settle.
- [ ] `npm test` (including `tenantIsolation`) and `npm run lint` pass on the deployed commit.
- [ ] Independent pen test completed; critical/high findings fixed or explicitly accepted with owner and date.
- [ ] Cross-tenant tests pass against a production-like database with two real test tenants.
- [ ] Demo/seeding endpoints are not reachable for real tenants; demo tenant is separate.
- [ ] All external-role links (buyer, broker, vendor, architect) are revocable and audited.

## P0 — operations

- [ ] Cloudflare proxy on, origin IP not published, WAF/bot rules on, TLS Full (strict).
- [ ] No public SSH; IAP or Tailscale only; OS Login enforced.
- [ ] `harden-host.sh` run; `DOCKER-USER` rules confirmed with `iptables -L DOCKER-USER -n`.
- [ ] Litestream replicating to GCS; `verify-backup.sh` passes; a destructive restore was rehearsed on a copy.
- [ ] Daily disk snapshots exist and retention is visible in GCP.
- [ ] Uptime check, error tracking, and log-based alerting for 5xx, auth failures, and backup lag.
- [ ] Status page and incident contact are published.
- [ ] Disk, memory, and process limits set; restart policy verified after reboot.
- [ ] Time synchronization and automatic security updates enabled.

## P1 — legal and business

- [ ] Terms of Service, Privacy Policy, DPA, subprocessor list, retention and deletion policy.
- [ ] Data residency statement matches where the VM and backups actually live.
- [ ] Support channel, response targets, and escalation path.
- [ ] Pricing and founding-customer agreement.
- [ ] Security page with assessment scope and date; no “unhackable” claims.
- [ ] `/.well-known/security.txt` reachable over HTTPS.

## P1 — product

- [ ] Onboarding for one vertical: company, tax details, first project, BOQ import, vendors, approvals.
- [ ] Mobile/PWA capture for site engineers (DPR, snags, photos) or a documented workaround.
- [ ] Accounting export reviewed by a real accountant for your first jurisdiction.
- [ ] AI budgets and human-approval gates demonstrated to the pilot customer.
- [ ] Export and delete a tenant's data end to end.
- [ ] Known limitations and roadmap published.

## Launch gate

If any P0 item is unchecked, launch to design partners with manual onboarding only, not self-serve.
