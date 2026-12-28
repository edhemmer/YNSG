> October 3 owner directive: required 2FA is removed. Owner login uses verified email with live session, active invitation and stored company permissions. This supersedes prior authenticator requirements; tenant isolation and provider verification still apply.

# Governing baseline and amendments

Build authorization: owner, September 30, 2026; CRM master prompt revision 4.
Authority: latest owner direction → business plan → technology plan → reconciled corpus → specifications → code. The old instruction to stop before coding is superseded. Security, compliance and release gates are not.

## Source register

| Source | SHA-256 | Treatment |
|---|---|---|
| YNSG_CRM_MASTER_BUILD_PROMPT.md | d47a43cdfd5765b1e6a6ffa2141b6a3b522b9519da9550eb8d99bee1628ddbf0 | Full revision 4 read |
| YNSG_MASTER_BUSINESS_PLAN_FINAL_WITH_OFFICIAL_LOGO.pdf | 6b97f4fbf9a66b7876fa7dd3be00304081ec886f03900131af1d5ea45043cd24 | Available matching governing plan, 8 pages |
| YNSG_TECHNOLOGY_PRODUCT_ARCHITECTURE_PLAN_FINAL.pdf | a42a01bad34fd434b1375f6fba46897652469a2bcb9bcc602f56db5a4a6fe8a4 | Available matching governing plan, 14 pages |

The numbered duplicate filenames cited by the prompt were not present in Downloads; matching unnumbered final plans were located. Do not claim byte identity with unavailable duplicates. Private source PDFs and personal family details are not copied into the public Git repository.

## Decisions

- D01: preserve remote `main` at `4f34df9`, not the obsolete local Next.js redesign. Public static pages, original logo, flag, canonical www host and legacy Resend delivery remain the baseline.
- D02: add CRM alongside the site; no DNS changes. CRM gets isolated preview deployment until verified. Public intake uses an explicit flag; never dual send.
- D03: Monday–Friday, 08:00–15:00 starts on half hours, end by 17:00 America/Chicago; duration at least 120 minutes. Buffer/holidays/territory/travel freshness are unresolved activation settings.
- D04 (owner amendment 2026-11-01): standard 6000 cents/person/hour, Community 4500 cents/person/hour. Only the first person has a 120-minute minimum per combined visit; additional people bill actual worked minutes, without a separate minimum. Three people each working one hour at Community total 18000 cents. The owner manages staffing; customer acceptance is scope and financial terms, not crew size. An authorized owner or assigned technician may adjust or waive an individual labor rate with a reason while retaining actual minutes and the approved financial cap. First-person extensions use the retained agreement’s policy; additional-person minutes are actual. Unapproved fractional extension rounding blocks finalization. Community is self-declared and owner-reviewed, hourly labor only. Lawn up to inclusive 1/3 acre starts at 5000 cents.
- D04a (owner amendment 2026-11-30): private job menu (`apps/web/lib/job-menu.ts`). One hour is the base planned time for most tasks, rounded up in 30-minute steps, priced at the saved standard/Community hourly rates. Mowing (mow, blow, trim, edge; standard lot) is a flat 4000 cents per visit for everyone and is not lifted to the visit minimum; snow visits are flat per visit. The 120-minute visit minimum stays for hands-on hourly work. The menu is an owner-only guide: it never appears on the website or customer documents. The owner may price any estimate line by hours or as a project price, waive the visit minimum, and set any estimate total (sent as `totalCents`); invoice amounts stay fully owner-editable. Junk removal is priced by fraction of the 14×6×4 ft trailer (≈12.4 yd³): loading labor + 3500-cent haul fee + landfill disposal by estimated weight, which auto-applies once the DeKalb County Landfill per-ton rate is recorded.
- D05: supplier-prepaid mulch is not a YNSG sale or reimbursable purchase. Pickup labor starts at supplier, combined minimum once. Pre-pickup travel only with written approval. Small authorized purchases reimbursed at documented cost.
- D06: service scope/compliance remains review-gated. No wiring, thermostats, HVAC, structural work, herbicides, work above 5 feet, roofs/gutters/tree work, commercial snow or deicer. Customer-supplied smart locks on compatible existing doors are permitted under the owner’s subsequent non-wired door-hardware scope; hardwired lights and licensed plumbing remain excluded. Concrete patio/water/runoff and yard additions follow owner amendments. Owner-operated farm work follows its separately retained approved day-rate and safety boundaries; recruiting farm crews remains gated by classification, registration/exemption and safety review.
- D07: Gmail OAuth sender is edhemmer@gmail.com; recipient is a separate setting. Legacy Resend owner notification remains until tested replacement. Apps Script authorization is not evidence of Gmail API authorization or inbox access.
- D08: native Expo iOS is required in addition to complete browser workflows. Device/signing/TestFlight gates cannot be replaced by TypeScript checks.
- D09: future companies use configuration, not YNSG constants. AgencySuite pattern only; no source parity claimed, no access to its or BRIX's data.
- D10: public rejected wording remains prohibited; owner's name is limited to About except necessary private/legal records. No fake reviews, social links or credentials.
- D11 (current-state correction 2026-11-01): YNSG has an existing production database and retained customer/financial records; it is not an empty project. No paid services or upgrades are authorized. Required engineering checks and independent recovery, security, sender, business and device acceptance stay tracked in the production completion register; a routine release does not close those gates.

D12 (owner amendment 2026-11-01): leads default to Owner. Owner/admin office controls contacts, delegation, follow-up, estimates, agreements, scheduling, confirmations and tax setup. A current primary assigned technician handles the authorized visit, actual work notes/time, labor charges, invoice issuance under the approved cap and office-reviewed tax, and confirmed cash/Zelle receipt recording. Assignment changes and archival revoke field access; no general office, tax setup, marketing, refund or credit authority is granted. Archival returns assigned leads to Owner.

## Activation checklist (owner inputs, not defaults)

Verified seller/legal identity; service approvals; holidays, territory, resource capacity, travel/buffer and lead-time policy; fractional billing policy; invoice terms and tax treatment; Google OAuth client and calendar selection; auth-mail delivery; independent test mailbox; hosting eligibility; encrypted database/file backup ownership and recovery targets; Apple enrollment/signing; AI provider/budget; review URL and quiet hours (optional activation).

All unresolved values must be visible in setup. Missing settings disable their consequential operation while requests and drafts remain usable.

## October 15 production completion amendment

Ed directed complete production delivery governed by a finite acceptance plan. `docs/production/README.md`, `docs/production/execution.md`, `docs/production/acceptance.md` and `contracts/production-completion.json` now control completion status and execution. Historical setup facts above (including an empty database and preview-only topology) are dated observations, not current state. Current baseline is production merge 56b0a9fec3f7c9e4664c2192c91564b9340b9584 on both domains. Native iOS and multi-company scope remain promised milestones; web acceptance precedes native distribution. Stripe remains excluded; no paid activation, mandatory MFA or service/pricing/brand changes are introduced. An ordinary tested deployment is not whole-product acceptance. Every open item has a gate, accountable role, next action and required evidence; missing promised features must be inventoried and implemented, not waved through by documentation.
\n## October 21 field operating system mandate

YNSG is an **AI-assisted field operating system**, not a data-entry-centric CRM. The owner's phone and iPad experience must center on the next real task and the minimum consequential decision: open job, approve or decline a prepared request, start/pause/resume work, review/issue an accurate invoice, confirm an actual cash/Zelle receipt, and close out. Treat excess scrolling, duplicated data entry, repeated page navigation and unexplained taps as defects. Aim for one or two taps for routine field actions when the canonical saved state allows it; exceptions must remain clear and safe.

Automation and agents should prepare administrative work in the background where connected services and owner-approved budgets allow: categorization, schedule suggestions, visit briefs, route ordering, drafted customer communications, invoice drafts, reminders and exception triage. Auto-preparation is **not** permission to send messages, confirm appointments, agree prices, modify customer records, issue invoices, report work complete, credit money, or make irreversible decisions without the canonical permissions, approvals and saved transaction evidence. AI-derived content must be distinguishable from verified customer or operator facts and must never silently overwrite originals. Unconfigured AI providers must degrade to deterministic, working manual flows; do not claim an agent integration exists until implemented and verified. Keep operations auditable, idempotent and scoped to the correct company.

Use the actual approved logo as the dominant public brand; do not reconstruct it as header text. Display restrained, legible controls on phone and desktop. New UX work requires real responsive and end-to-end behavioral evidence in addition to static source assertions. The production completion register remains authoritative for gate closure.

## October 22 owner field execution directive

The owner workspace serves Ed while doing a job. Today is an operational queue, with ongoing work before upcoming visits and pending decisions. Each record opens the same saved-state job flow. Remove stacked dashboards, slogans, repeated summaries and competing workflow navigation. Marketing copy, draft generation and posting plans belong only in the explicitly selected Marketing destination. Keep reports, learning and office administration available without placing them in the field task.

The job presents its current customer, service, appointment and actual next task once. Confirmation/decline precede agreement; a valid appointment and exact accepted scope precede work; actual reviewed work precedes invoice issue; actual confirmed receipts/credits precede closeout. Keep original notes, files, agreements, corrections and history available. UI simplification never manufactures approval, work, funds, delivery or an activated external AI agent. Existing canonical commands, live permissions, drafts and exact-attempt recovery remain required.


## November 1, 2026 — legal business identity and contact update

The owner confirmed the business now operates as **Your Neighborhood Service Guy LLC**. This is the legal entity name for new agreements, privacy and website terms, invoices and business records. The familiar **Your Neighborhood Service Guy** consumer-facing brand and approved logo remain unchanged. The approved public phone number is **815-680-1775** (`+18156801775`); retire **770-630-2094** across active public and private content. Existing email addresses and their delivery routing remain unchanged. The legal entity's effective formation date, registration details, and any tax or insurance updates must be verified separately; do not invent them. Historical signed documents, issued invoices, and records remain unchanged; new documents use the updated identity after verified company configuration is published. Do not change franchise tenants' legal names, email sender, or contact details.

## November 18, 2026 — owner decisions: website, giveaway and field guide

Recorded from the owner's November 17–18 instructions; details and evidence in [production/website-field-guide-lead-focus-2026-11-18.md](production/website-field-guide-lead-focus-2026-11-18.md).

- **Field guide:** the CRM Learning field guide is a full education and advice center for the jobs a handyman, landscaper or service person handles: drawings, colors, step-by-step instructions, trade tricks, expert advice and best practices. It must stay accurate and sourced. It is owner training material; it never expands approved services, and gas, wiring, garage springs, plumbing beyond inside-the-fixture parts, roofs and gutters stay refer-out.
- **Website reply promise:** "We reply within one business day" (business hours Monday–Friday, 8 AM–5 PM). As of November 30, 2026 it appears on the business page and in the business inquiry email, not on the homepage.
- **Service Saturday:** on December 28, 2026 the owner moved it to March 2027 as a spring prep giveaway (entries close March 14, drawing March 16, service Saturday March 20). There were no entries when it moved. The drawing requires at least 35 eligible entries; if entries close short, the entry period extends in two-week steps until March 28, 2027, after which the promotion ends without a drawing and entrants are emailed. Prize and "No cash value" fine-print rules from November 17 are unchanged.
- **Realtors and property managers:** the page offers help with inspection report fixes ("Do your clients need help with their inspection report fixes? Let us take a look and see how we can help."), limited to everyday non-licensed items; licensed-trade items are flagged to the agent.
- **Seasonal offer:** "Get the house ready for the new year" replaces the holiday-guests offer and runs through January 31, 2027.

## November 30, 2026 — owner decisions: one local company, start to finish

Recorded from the owner's November 30 instructions; details and evidence in [production/website-one-company-2026-11-30.md](production/website-one-company-2026-11-30.md).

- **Not a lead site:** the website must never read like Angi, HomeAdvisor or another contractor platform. It shows that YNSG does the work without saying "no subcontractors".
- **Company voice:** public copy speaks as the company ("we", Your Neighborhood Service Guy), so it stays accurate after hiring. The owner is the quiet backing ("Backed by the owner"), not the hero; no owner portrait in the homepage hero.
- **Welcome audio:** the woman-voiced welcome is presented as the company's welcome, never as a message from Ed.
- **Standards shown:** locally owned and operated, uniformed, our own tools and equipment, written estimate first, and pay us directly.
- **No warranty language in marketing:** no "We stand behind our work", "make it right", "guarantee" or "warranty" in website or promotional copy. The Service Agreement and Terms keep their workmanship-concern clause unless the owner changes it.
- **Vehicle:** no "marked truck" claims until the truck is lettered.

