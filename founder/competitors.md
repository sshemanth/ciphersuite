# Competitors: construction change orders, pay applications, and evidence

Beachhead: commercial/industrial construction contractors. Buyer: commercial manager, contracts manager, or CFO. Forced event: a payment dispute, audit, or delayed approval.

All facts below come from public vendor pages and public review pages accessed 2026-11-18. Direct and indirect prices are quote-only unless a number is shown. Review counts are counts of reviews actually read, not the vendor's total. Full sources: `founder/competitors.csv`, `founder/research/direct.md`, `founder/research/indirect.md`, `founder/research/reviews.md`.

## 1. Who is there

| Name | Type | What it sells | Comparable item | Public price | Source |
|---|---|---|---|---|---|
| Procore Financial Management / Pay | Direct | Commitments, change events/orders, invoices/pay apps, payments, lien waivers | Commitment-and-change ledger plus pay-app evidence | Quote only; priced by product and Annual Construction Volume | https://www.procore.com/financial-management ; https://www.procore.com/pricing |
| Oracle Textura Payment Management | Direct | G702/703 pay apps tied to SOV, approvals, owner billing, lien waivers, ACH | Pay-app and payment evidence | Quote only; pay as deployed across active projects | https://www.oracle.com/construction-engineering/textura-construction-payment-management/ |
| GCPay | Direct | Pay apps, SOV, change orders, owner billings, lien waivers, compliance, payments | Pay-app plus change-order evidence | Quote only; custom commercial package | https://gcpay.com/ ; https://ww3.gcpay.com/pricing-for-general-contractors/ |
| Siteline | Direct, subcontractor side | GC-specific pay apps, change-order tracking, lien waivers, A/R, collections | Pay-app evidence for the sub side | Quote only | https://www.siteline.com/ ; https://www.siteline.com/pricing |
| Trimble Pay (formerly Flashtract) | Direct | AIA pay-app collection, accuracy checks, lien waivers in escrow, approvals, ACH | Pay-app and waiver evidence | Quote only; subcontractors free when invited | https://www.trimble.com/en/products/trimble-pay |
| Oracle Aconex | Indirect | Document/correspondence control, workflows, RFIs, contract/change management, project archive | Project record and audit trail around changes | Quote only | https://www.oracle.com/construction-engineering/aconex/ |
| Kahua | Indirect | Cost, change/contract, budget/cashflow, audit/compliance, eDiscovery | Change/contract record and audit-ready project record | Quote only | https://www.kahua.com/ ; https://kahua.com/pricing/ |
| CMiC | Direct, ERP | Job costing, project controls, change-order management, financials | Change order through subcontract and billing | Quote only | https://www.cmicglobal.com/ ; https://www.cmicglobal.com/pricing |
| Viewpoint Vista | Indirect, ERP | Job-cost accounting, budgets, change-order import, billing; pay apps via Trimble Pay | Change order to job cost and billing | Quote only | https://www.trimble.com/en/products/viewpoint/vista |
| e-Builder / Trimble Unity Construct | Indirect, owner side | Capital planning, bidding, cost management, change-order visibility, documents | Owner-side change record and audit | Quote only; subscription tiers, no prices shown | https://www.e-builder.net/ ; https://www.trimble.com/en/products/trimble-unity/compare-subscriptions |
| Autodesk Forma Build | Indirect | Project/cost management, change management, payment applications, document control | Change and pay-app workflow, vendor-hosted | $117/user/month billed annually; $175 month-to-month; unlimited quote only | https://www.autodesk.com/products/forma-build/overview ; https://www.autodesk.com/products/forma-build/buy |
| Autodesk Forma Data Management | Indirect | Common data environment, version control, reviews/approvals | Evidence repository and approval record | Starting at $45/month; unit not stated | https://www.autodesk.com/products/forma-data-management/overview |
| Bluebeam Revu + Studio | Indirect | PDF markup, measurement, collaboration, signature fields | Marked-up drawing or submittal used as evidence | $260–$590/user/year introductory | https://www.bluebeam.com/pricing/ |
| Fieldwire by Hilti | Indirect | Plans, tasks, RFIs, submittals, change orders, budget | Change-order approval plus in-app activity feed | $0–$89/user/month billed annually; change orders only on $89 tier | https://www.fieldwire.com/pricing/ |
| SharePoint / Microsoft 365 | Substitute | Document libraries, versioning, approvals, sharing | Evidence folder and version history | $7.00/user/month displayed for Business Standard, paid yearly | https://www.microsoft.com/en-us/microsoft-365/business/microsoft-365-plans-and-pricing |
| DocuSign | Substitute | E-signature envelopes, identity checks, certificate of completion | Signed change order with an envelope audit trail | AU$15–AU$59/month depending on plan (AU pricing shown) | https://www.docusign.com/pricing |
| Adobe Acrobat Sign / Acrobat | Substitute | PDF editing, e-signature, tracking, audit report | Signed PDF plus Adobe-generated audit report | US$16.99–US$29.99/license/month; Enterprise Sign quote only | https://www.adobe.com/acrobat/plans.html?tab=compare-plans-2 |
| Email + PDF | Substitute | Notice/transmittal, attached backup, email thread | The default record | Bundled in Microsoft 365 at $7.00/user/month displayed | https://www.microsoft.com/en-us/microsoft-365/business/microsoft-365-plans-and-pricing |
| Spreadsheets | Substitute | Change-order log, pay-app schedule, evidence index | Working log, not counterparty proof | Bundled in Microsoft 365 at $7.00/user/month displayed; Google Workspace Starter A$9.90/user/month | https://workspace.google.com/pricing.html |

## 2. Price range

- **Direct construction payment/commitment tools:** every one is quote-only: Procore, Textura, GCPay, Siteline, Trimble Pay. None publishes a comparable price.
- **Indirect construction platforms:** the only public numbers found were Autodesk Forma Build at **$117/user/month billed annually ($175 month-to-month)**, Forma Data Management from **$45/month**, Bluebeam at **$260–$590/user/year**, and Fieldwire at **$0–$89/user/month**.
- **Substitutes:** **$0** for email and spreadsheets already owned, up to about **$59/user/month** for e-signature plans.
- **Working range for a comparable paid seat:** **$7–$175 per user per month**, with the workflow tools clustering at the high end and the evidence tools at the low end. This is a range of public list prices, not a verified market price: enterprise contracts are negotiated and none of the direct vendors discloses one.
- **Pricing basis matters:** Procore prices by Annual Construction Volume, GCPay by annual subcontracted volume and commercial package, Textura by projects deployed. A per-seat comparison understates what a contractor actually pays.

## 3. Positioning map

Two axes that matter to this buyer: **workflow coverage** (one narrow proof object versus a full construction suite/ERP) and **proof independence** (the vendor hosts and can alter the record versus an outside party can verify it without trusting the vendor).

```
High independent proof
        |
        |                         CipherSuite (target position)
        |                         narrow entry: promise -> evidence -> auditor
        |
        |   Bluebeam        DocuSign/Adobe
        |   (signature/markup) (signature only)
        |
        |   SharePoint/email/spreadsheets
        |
Low ----+-------------------------------------------------- High
        |                                                   workflow coverage
        |   Forma Build   Procore   Textura   GCPay
        |   Fieldwire     Aconex    Kahua     CMiC/Vista/e-Builder
        |
Low independent proof
```

- **Bottom right:** full workflow, vendor-hosted record. This is where Procore, Autodesk Forma Build, Textura, GCPay, Aconex, Kahua, CMiC, Vista, and e-Builder sit.
- **Bottom left:** narrow tools whose record is still vendor-hosted: Bluebeam, DocuSign, Adobe, SharePoint, email, spreadsheets.
- **Top left:** the open position: a narrow proof object that an external party can verify independently, without a vendor login.
- **Top right:** empty in the public sources reviewed. A full suite with independent, counterparty-verifiable proof is not advertised by any vendor found.

## 4. What their customers complain about

From 86 public reviews read across Procore, Autodesk, GCPay, Textura, and CMiC. Low-star reviews were read first, but they are only about 1–5% of each review population; these are signals, not shares of voice.

1. **Implementation and process rigidity — 20 of 86, all five products.** CMiC: "The learning curve is steep. If your processes aren't perfectly clean, CMiC can feel rigid and unforgiving." (4/5, Apr 2026, https://www.softwareadvice.com/construction/cmic-profile/reviews/). Procore: "It can be bit overwelming to leverage due to resource contraints of smaller constructors." (9/10, 2026-09-22, https://www.trustradius.com/reviews/procore-2026-09-21-15-18-54-179).
2. **Performance, offline use, large files — 16 of 86, concentrated in Procore and Autodesk.** Procore: "Mobile performance is horrible. Synced drawings don't stay synced, and the app is painfully slow to even log in on Android." (3/10, 2026-08-30, https://www.trustradius.com/reviews/procore-2026-08-26-10-42-46).
3. **Pricing, renewals, and cost pushed downstream — 13 of 86.** Procore: "They are aggressive on pricing and renewals; my #1 complaint about Procore. Without 'renewal anxiety', I would rate Procore a 10." (9/10, 2026-08-29, https://www.trustradius.com/reviews/procore-2026-08-26-08-35-53). GCPay subcontractor: "I resent being billed to collect our money" (3/5, Mar 2026, https://www.softwareadvice.com/construction/gcpay-profile/reviews/).
4. **Reporting and data access limits — 10 of 86.** The complaint is often "I cannot get my own data out." Textura cons: "Permissioning granularity / Integration interface / Reporting and data access" (9/10, 2026-03-09, https://www.trustradius.com/reviews/oracle-textura-payment-management-2026-02-27-10-48-21).
5. **External, guest, and non-licensed access — 4 of 86, thin but directly on-thesis.** Autodesk: "External Users: The ability to have external users review and respond to items or even just distribute items like invoices for example would be beneficial." (10/10, 2025-12-29, https://www.trustradius.com/reviews/autodesk-construction-cloud-2025-12-10-11-34-03). PlanGrid: "It would be good to create guest access." (10/10, https://www.trustradius.com/reviews/plangrid-2017-08-24-08-07-18).
6. **Evidence attached to a submission, and what happened when — 3 of 86, thinnest and highest strategic value.** Textura finance manager: "If our authorized signer inadvertently fails to execute the application and the GC closes the draw period, it appears as though the pay application was never submitted. From what I can see, there is no clear audit trail reflecting that it had been prepared or pending signature prior to the draw closing." (10/10, 2026-02-19, https://www.trustradius.com/reviews/oracle-textura-payment-management-2026-02-18-15-04-29).

Caveats: G2, Capterra, Gartner Peer Insights, Trustpilot, and GetApp blocked access, so no data from them is used. No reviewed customer confirmed a payment dispute or audit; the forced event remains an assumption. Most reviewers are PMs, coordinators, accountants, or IT staff, not the named buyer.

## 5. The gap

The evidence supports three gaps, in order of defensibility:

1. **No competitor advertises a scoped, read-only external auditor portal.** Every vendor sells an audit trail or audit reports inside the customer's own login. Procore says its audit trail "shows who reviewed and approved each disbursement" (https://www.procore.com/pay); Textura keeps documents "for auditing purposes" (https://www.oracle.com/construction-engineering/textura-construction-payment-management/); Aconex claims an "unalterable audit trail" (https://www.oracle.com/construction-engineering/aconex/); Kahua sells "audit-ready records" (https://www.kahua.com/). None describes an outside auditor, lender examiner, or opposing expert logging in without buying a seat. CipherSuite already has this.
2. **The proof still depends on trusting the vendor's database.** The strongest archival offer found is Aconex's on-premises Project Archive, which "downloads your organization's project data" — an export, not independent verification. No vendor page found advertises offline verification or customer-held keys. Even Aconex's "data ownership model" is a permission model inside Oracle, not customer-held encryption. CipherSuite's signed checkpoints, offline bundle, and BYOK mode answer this directly.
3. **The commitment → change order → pay app → evidence chain is stitched across vendors, and the seams are the dispute surface.** GCPay says owner billing does not sync to the ERP (https://ww3.gcpay.com/features/keep-change-orders-and-owner-billings-aligned/); Siteline says GC portals are for the GC side and Siteline is for subcontractors (https://www.siteline.com/pricing); Procore says Project Financials "is not an accounting solution" (https://www.procore.com/project-financials); Vista hands pay apps to Trimble Pay (https://www.trimble.com/en/products/trimble-pay). No page found claims one record ties the promise, change, pay app, and evidence together across both sides.

The defensible combination is **auditor access + evidence tied to a specific promise + no seat required for the auditor**. Incumbent licensing models and module boundaries push against all three.

Honest limit: "not found publicly" is not proof a feature does not exist. Before betting the company, ask five contractors and two auditors what they use today and whether an external verifier would accept a CipherSuite bundle.

## 6. The threat

- **Fastest copycat: Autodesk Forma Build.** It already sells change management and payment applications at a published per-user price. Adding a read-only guest proof view is a product and packaging decision, not a new trust model. Its distribution and existing construction data make it the most dangerous fast follower.
- **Strongest brand/default: Procore.** It is the category default and already claims an audit trail on payments. It could bundle a "free auditor view" into a renewal and neutralize the auditor-access wedge without changing its architecture.
- **Closest workflow: GCPay and Textura.** Both already own the pay-app transaction. Turning on an external, read-only grant is technically smaller for them than for CipherSuite, though it conflicts with their per-seat and per-transaction pricing.
- **The part they cannot copy quickly:** a neutral, cross-party proof object that the contractor, the owner, and an outside auditor can verify without trusting either party's vendor. That requires a different trust model, not another feature. But it only becomes a moat if auditors actually accept the format. That is the one thing no competitor page and no review can answer; it needs a design partner and an auditor in the same room.

## 7. What this changes before pricing or the consumer panel

- The entry offer should be the **auditor-verifiable commitment record**, not the full suite.
- The pricing hypothesis to test is **company/project pricing with unlimited auditor seats**, not per-seat. Per-seat pricing would recreate the exact complaint the reviews surface.
- The first sales proof is not a feature demo. It is one real change order or pay app, an outside auditor, and a before/after: how long the evidence package took to assemble and whether the auditor accepted it.
- Do not claim offline verification is a mass-market need. It is real pain in the reviews, but it is the heaviest promise and the thinnest evidence. Sell it only after a design partner pays for it.
