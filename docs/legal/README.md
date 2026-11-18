# Legal documents

The customer-facing drafts are rendered from `server/legalPages.ts` at `/terms`, `/privacy`, `/dpa`, `/subprocessors`, and `/data-retention`. They are **templates, not legal advice**. A draft banner is shown unless `LEGAL_DRAFT=0` is set in the environment.

## Before removing the draft banner

- [x] Legal entity name set to **Cipher Suite Solutions**.
- [ ] Replace `[REGISTERED ADDRESS]`, `[GOVERNING LAW]`, and `[JURISDICTION]` after entity registration.
- [ ] Confirm the contracting entity matches the payment recipient and the privacy controller.
- [ ] Set the region/location for Google Cloud, Brevo, Zoho, Hyperswitch, the AI provider, and any OAuth provider.
- [ ] Confirm whether you act as controller or processor for each data category, and whether a DPA is required for your customers.
- [ ] Choose international-transfer safeguards (SCCs, IDTA, or adequacy) and attach the annex.
- [ ] Confirm retention periods against local tax, employment, construction, and real-estate law. Invoice retention is often 7–10 years.
- [ ] Document lawful bases and consent for analytics/marketing cookies if you add them.
- [ ] Add pricing, refunds, SLA, support, and liability caps to the Terms.
- [ ] Add the AI provider's data-use terms: no training on customer data where available, retention, and subprocessor disclosure.
- [ ] Confirm breach-notification timelines for your jurisdiction (for example 72 hours under GDPR where applicable).
- [ ] Publish a cookie notice if you use anything beyond strictly necessary cookies.
- [ ] Have qualified counsel review the final text; then set `LEGAL_DRAFT=0` and redeploy.

## Zero-budget launch posture

Until you can fund counsel and an independent pen test:

- Keep the product in an invite-only/design-partner beta and do not charge customers.
- Do not enable card payments or process sensitive categories of personal data.
- Keep the draft banner on the legal pages; do not claim certifications, compliance, or completed pen testing.
- Use the free automated baseline in `docs/security/ASSESSMENT-2026-11-18.md`, keep `security.txt` and coordinated disclosure active, and offer credit rather than a paid bounty.
- Ask a startup incubator, law school clinic, or accountant for a free review before removing the draft banner.
- Revisit the independent pen test before a funding round, enterprise customer, or any paid plan.

## Operational commitments to keep true

- Export and deletion are available; some records may be legally retained.
- Backups are encrypted and retained for 30 days.
- Customer data is hosted in the region stated.
- AI writes require human approval where configured.
- The security page does not claim certifications you do not hold.

## Subprocessors

Update `/subprocessors` before enabling a new provider that processes customer personal data. Keep the list consistent with the DPA and the privacy policy.
