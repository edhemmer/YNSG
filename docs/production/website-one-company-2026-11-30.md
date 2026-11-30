# November 30, 2026: website presents one local company, start to finish

A dated record of the November 30, 2026 session (PRs #359 and #360, both merged into `codex/crm-workflow`). Current completion authority stays with [the production charter](README.md) and `contracts/production-completion.json`. The rules below are in [governance](../governance.md).

## Why

A real neighbor read the homepage as a lead site like Angi or HomeAdvisor: you request work and another contractor shows up. Two things caused this. A grid of service tiles with "Choose service →" buttons and a "Choose your jobs" panel matched the marketplace pattern, and the copy never showed who does the work. The owner's direction:

- Show that YNSG does the work, without stating "no subcontractors" (that wording reads as cheesy).
- Keep it subtle and trustworthy: not "it's just me" in the visitor's face.
- Stay accurate after the owner hires: all copy speaks as the company ("we", YNSG), never as one person.
- Do not imply a marked truck. The truck has no lettering yet.
- The welcome audio uses a woman's voice, so it must read as the company's welcome, not a message from Ed.

## Research basis

Established home-service companies put the brand and its standards first: they arrive on time, in uniform, with their own tools, and they stand behind their work. The owner appears as backing (an About page or owner note), not as the hero. Trust guidance for home-service sites ranks real team photos, reviews and guarantees above design flourishes.

## Shipped

| PR | What changed |
| --- | --- |
| #359 (merged) | **How it works, "One local business, start to finish":** four steps: tell us what you need, we send a written estimate, you approve and we do the work, you pay us directly. Real job photos moved directly under the steps, with three shown without a tap. Service tiles say "Add to my visit →" and the picker says "Plan your visit: pick the jobs, and we'll put them into one estimate." New FAQ "Who will do the work? We do." Customer sign in moved from the main menu to the footer and the request page. |
| #360 (merged) | Hero H1 is "Dependable home and yard help across the DeKalb area." Hero checks: Locally owned and operated in DeKalb; Uniformed, with our own tools and equipment; Written estimate before any work begins; Community Rate ("We stand behind our work" shipped here and was removed the same day, see below). Hero welcome card reads "Welcome to Your Neighborhood Service Guy" (owner portrait and "Hi, I'm Ed" removed; the 44-second welcome button stays). Closing band adds "Locally owned: Backed by the owner" with a small photo and an About link (the 7-day make-it-right line shipped here and was removed the same day). The Google rating count went to 2 reviews. |

## Copy rules this work established

- **Company voice everywhere:** "we", "our", Your Neighborhood Service Guy. The owner is named only in the "Backed by the owner" note, the About page and alt text.
- **Never on the public site:** "no subcontractors", "not a lead service", or any comparison to Angi, HomeAdvisor or Thumbtack.
- **The quiet signals are:**
  - locally owned and operated
  - uniformed
  - our own tools and equipment
  - written estimate before any work begins
  - you pay us directly
  - real job photos
  - one phone number and one company name
- **No warranty language in marketing (owner decision, November 30):** no "We stand behind our work", "make it right", "guarantee" or "warranty" on the homepage or other promotional copy. The Service Agreement and Terms keep their workmanship-concern clause until the owner decides otherwise.
- **Vehicle:** no "marked truck" or "marked van" until the truck is lettered. "Our truck" in a photo caption is fine.
- **Insurance:** unchanged. Never "fully insured"; "Properly insured" only once the general liability policy is active.

## Verification

- `npm test`: 1283 pass, 0 fail (both PRs).
- `npm run verify:seo`: all checks pass (30 pages, 1066 local links, nine-town local SEO, business schema). The H1 keeps "DeKalb" and "home and yard help". The title and meta description are unchanged.
- Desktop (1280px) and phone (390px) screenshots reviewed. The production deployment for #359 was confirmed serving the new homepage.

## Open

- **Owner check:** ask the neighbor who was confused to look again.
- **Reply promise:** the homepage no longer shows "We reply within one business day". It still appears on the business page and in the business inquiry email. Re-adding it to the homepage is the owner's call.
- **When the truck is lettered:** add it back to the hero standard ("our own marked truck and tools").
