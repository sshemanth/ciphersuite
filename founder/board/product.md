# Product lens
Score: 5/10 | Vote: FUND IF

## What is strong

The evidence-native commitment ledger is real craft, and it is craft in the parts nobody sees: hash-chained records, daily Merkle checkpoints signed with Ed25519, a proof bundle a customer can verify offline, a scoped time-bound auditor link, customer-held keys, and signed policy snapshots for AI runs. Most software claims trust; this one can be checked. That is the rare thing a product lens rewards.

There is also one describable moment hiding in the brief: an auditor opens a link, and instead of asking for exports and screenshots, verifies the record themselves without trusting the vendor. A business could be built on that moment alone. The beta is small and controlled (invite-only, email verification, a single hardened VM), and small surfaces are where quality survives.

## What would kill it (the top 3, most dangerous first)

1. **It is eleven products dressed as one.** Accounts, contacts, pipeline, service, projects, inventory, finance, people/HR, recruitment, approvals, automation, an AI assistant, plus two industry solutions. Focus means saying no, and nothing has been said no to. The ledger is buried inside a suite, so a buyer shopping for a CRM compares breadth and loses, while the buyer who needs proof never finds the feature. The one thing is not the product; the ledger is a component of a suite.

2. **The first five minutes are the wrong five minutes.** The distinctive value only appears after promises, deals, projects, invoices and tickets have been moved in. That is a long lift before the payoff, and the proof only impresses once there is something to prove. Nowhere in the brief is there a moment where a new user, or their auditor, gets the payoff on day one with no migration. Ask what the demo actually is. If the answer is "we import your data," the product is a six-week project, not an experience.

3. **The whole experience is seams, and the seam is the trust claim.** Every module is a place where a record can be written out of band, migrated, clock-skewed or duplicated — and one break in the chain voids the promise the entire product rests on. The AI assistant makes this sharper: it writes to the ledger, so a probabilistic component now sits inside an attestation chain. On top of that, a product whose pitch is "trust our attestation" is in beta before its penetration test and legal review. Cutting corners where the customer cannot look is exactly what this lens says to distrust, and "we will get audited later" is that corner.

## The questions I would ask the founder

- Give me the one sentence. The brief's description of the product needs a paragraph; that is a product problem, not a copy problem.
- Which module would you delete tomorrow if you had to keep only one? If the answer is "none, they're integrated," then the ledger is a feature and the suite is the product — and the suite is not differentiated.
- What exactly does the customer see in the first five minutes, with no data imported and no implementation call? Is there a single screen that shows a promise, its evidence, and a verification a stranger can perform?
- Who is the one buyer whose job genuinely cannot be done without the offline proof bundle — the audited contractor, the regulated firm, the supplier in a dispute? Name the role and the recurring event that makes them need it. This is unconfirmed in the brief; buyer and segment validation is the open question for **founder-marketing**, and what they would pay is **founder-pricing**.
- What happens the first time the chain breaks in production — a module writes outside the chain, a migration runs, a key is lost? What does the customer see, who tells them, and what is the recovery story? A ledger with no failure mode documented is not yet a ledger you can sell.
- Is the AI assistant in the first release? If it can write evidence, it has to be as trustworthy as the chain on day one; if it cannot, cut it from v1.
- When is the penetration test and the legal review, and does the invite-only beta stop before both land?
- What is the one competitor alternative you lose to most often, and what does the customer do today instead? **founder-competitors** answers this. How customers are reached and at what cost is **founder-launch**; what the company can spend to find out is **founder-cfo**.

## If FUND IF: the conditions

1. **Pick the wedge and say no out loud.** One buyer, one moment (promise → proof → verify), one flagship module around it. Everything else is marked "later," including the second industry vertical. A narrowed product with a public roadmap of what is excluded is the condition, not a promise to be focused.
2. **Prove the first five minutes.** A demo a stranger can run with an empty tenant in under five minutes, ending in a verification performed by someone who does not trust you. If the proof cannot be demonstrated without a migration, the product is not done.
3. **No unsigned writes.** Either every module that touches evidence has a signed write path and a documented failure/recovery story, or that module ships outside the trusted boundary and the customer is told which records are attested and which are not. The AI assistant is cut from v1 unless it meets the same bar.
4. **Finish the trust work before selling trust.** Penetration test and legal review complete, and the verification spec published (bundle format, key handling, revocation, what a verifier must check) so the craft is inspectable rather than asserted.
5. **One sentence.** Written on the site, spoken by a salesperson, understood by the buyer's auditor. If it still needs a paragraph, the product is not clear yet.
