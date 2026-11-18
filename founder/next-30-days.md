# Next 30 days

The board's conditions, turned into actions. Dates assume a start on 19 November 2026.

## Week 1 (19–25 Nov): buyer and auditor truth

- [ ] List 20 commercial/industrial contractors with 50–500 employees. Use the founder's network, LinkedIn, local contractor associations, and subcontractor recommendations. No scraped lists.
- [ ] Book 10 interviews with commercial managers, contracts managers, or CFOs. Ask one question first: "Walk me through the last change order or pay application that was disputed or delayed."
- [ ] Book 2 conversations with external auditors, lenders' examiners, or claims consultants. Ask what evidence they accept today and what they reject.
- [ ] Record exact words. Do not pitch in the first 10 minutes.
- [ ] Replace the hypotheses in `founder/offer.md` with what the interviews actually say.

**Decision gate:** if fewer than three buyers describe a forced event with a real cost, stop and change the beachhead before building or pricing further.

## Week 2 (26 Nov–2 Dec): make the proof visible

- [ ] Publish the verification spec: bundle format, key handling, revocation, what a verifier must check, and what the format does not prove.
- [ ] Add a public sample bundle to `/verify` with a sample key, so a stranger can see the full loop in under five minutes without importing data.
- [ ] Put the one sentence on the landing page and in the README. Keep the suite in the product; remove it from the hero.
- [ ] Audit every module that can write evidence. Mark each as "signed write path" or "outside the trusted boundary" in the spec.
- [ ] Freeze new modules until the pilot is signed.

## Week 3 (3–9 Dec): price and sign

- [ ] Run three conversations at $1,500/month and three at $2,500/month, same scope.
- [ ] Offer the five-slot Verified Payment Pilot. Do not discount below $1,500 without writing down why.
- [ ] Ask for a signed pilot, not a verbal yes. A free pilot does not count.
- [ ] Start security review materials: control map, data-flow document, penetration-test scope. Book the pen test.
- [ ] Send the legal drafts for counsel review.

**Decision gate:** at least one signed paid pilot and one auditor willing to review a real bundle. If not, the price or the buyer is wrong.

## Week 4 (10–16 Dec): prove the outcome

- [ ] Onboard one project: import the change-order log and evidence index.
- [ ] Run the auditor walkthrough with a real bundle and the customer's key.
- [ ] Measure before and after: time to assemble the evidence package, audit preparation time, or days to resolve the dispute.
- [ ] Ask the auditor one question in writing: "Would you accept this format, and what would you require?"
- [ ] Re-run the board with the real numbers and words. Do not use the simulated panel as proof.

## What not to do

- Do not add CRM, finance, HR, or inventory modules to the pilot scope.
- Do not publish a fake countdown, fake customer count, or "audit-approved" claim.
- Do not claim legal admissibility.
- Do not price per seat; it recreates the complaint the reviews surface.
- Do not run the consumer panel for this B2B purchase and present it as demand proof.

## Board checklist status

| Condition | Status |
|---|---|
| One beachhead named | Working assumption: commercial/industrial contractors, CFO/commercial manager, change orders + pay apps. Not buyer-confirmed. |
| Five firms with budget and deadline | Not done |
| 3–5 design partners with a real auditor | Not done |
| Price chosen and charged | Hypothesis: $1,500 pilot / $2,500 standard. Not charged. |
| Smallest proof-only entry offer | Drafted in `founder/offer.md` |
| First five minutes without migration | Not built |
| Verification spec published | Not written |
| Signed writes or boundary marked | Not audited |
| AI assistant cut from v1 or signed | Not decided |
| Pen test and legal review | Outstanding |
| Auditor/certifier acceptance in writing | Not tested |
| First 100 customers and CAC | Not documented |
