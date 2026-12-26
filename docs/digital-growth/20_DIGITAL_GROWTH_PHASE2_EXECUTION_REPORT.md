# 20: Digital growth Phase 2, reconciliation and execution plan

**Date:** 23 December 2026
**Owner split:** Claude owns SEO, content, brand, local SEO, social, analytics planning and conversion. Antigravity owns engineering: application, database, backend, security, infrastructure, booking and payment.

This report reconciles docs 01–19 with the state verified today, read-only. It then sets the execution order. Reports 21–26 will be written only when they hold new evidence.

## 1. Verified state, 23 Dec 2026

| Item | Evidence | Fact |
|---|---|---|
| Production | Live HTML fetched today | Still the `main` build (`0aabbc8`). It has the homepage picture preload that Phase 2 removes, no Sprint A footer and no brand `@id`. Static H1: "Curated Treks Across the Western Ghats & Beyond". Sitemap 200, 217 URLs, 178 with `lastmod` (22 Dec) |
| `review/seo-phase-2` | `git` | `d778a8e`, pushed, 3 commits ahead of `main`. Its Preview has never passed. Uncommitted: `.gitignore`, SEO_11, the SEO_15 runbook, the SEO_16 plan, `seo_preview_check.mjs` (all unchanged since 22 Dec) |
| `review/seo-sprint-a` | `git` | `d778a8e` plus uncommitted Sprint A work (10 modified, 3 new files). Unchanged since 22 Dec. Not pushed |
| Main checkout (Antigravity) | `git status` | Still on `main`, **no branch of its own**. 81 modified tracked files (61 on 22 Dec) and 50 untracked entries, 0 staged. Reports `docs/technology/01–37` |
| Antigravity's trek pages | `AppRouter.jsx`, `TrekItineraryPage.jsx` (uncommitted), doc `technology/29` | `/experiences/:slug` now renders a full page: one H1, H2 sections (About, gallery, Complete Itinerary, Inclusions & Exclusions, Pickup Points, Things to Carry, **Requirements & Permits**, Cancellation, FAQ), image alt text. URLs unchanged. `ExperienceModalOverlay` removed. Popup suppressed on trek pages |
| Antigravity's `vercel.json` | diff | Adds a media `Cache-Control` rule and a `Referrer-Policy: no-referrer` header that appears **twice** |
| File overlap | `comm` of the file lists | Phase 2 ∩ Antigravity: `CampaignPopup.jsx`, `DestinationExplorerCards.jsx`, `ExperienceCampaignBand.jsx`. Sprint A ∩ Antigravity: `NewYear2027CampaignSection.jsx` (different lines) |
| Search Console, GBP, Instagram insights | — | No access in this session. **No ranking, traffic or follower data exists in any report** |

## 2. Reconciliation table

| Workstream | Previous status (docs) | Current verified status | Remaining work |
|---|---|---|---|
| Technical SEO | SEO_15 audit; Phase 2 built; Sprint A coded (docs 16–18) | Neither is live. **Sprint A's unknown-trek fix (A5) was wired into `ExperiencesPage` and `ExperienceModalOverlay`; Antigravity's new route no longer uses either.** The route-level default still keeps unknown slugs noindex, but database-only trips stay noindex, and a retired static trek stays indexable, until `TrekItineraryPage` reports its verdict | Phase 2 Preview; agree the merge order; one-line A5 call in `TrekItineraryPage` (handover H1); a 217-page scan of the **combined** build; static page text for trek pages to match the new full page (Claude: `prerender.mjs`) |
| Keyword strategy | Doc 04 keyword map, intents, no volumes | Unchanged. No Search Console data | Validate against Search Console queries once verified. Assign one intent per page in doc 22 |
| Content strategy | Docs 05 and 08 (calendar 4 Jan – 4 Apr 2027); nothing published | No guides section exists. The new trek pages already carry itinerary, packing, pickup and FAQ content, so trek-level "how to prepare" articles are lower priority | Claim register first (§4). Editorial review process. First guides, after Sprint C routing |
| Local SEO | Doc 06 | Brand entity (`@id`) coded in Sprint A, not live. **Phone mismatch:** the Gokarna card shows 9187876375, while the site and structured data show +91 99027 04361. GBP known only as a `share.google` link | Owner brand facts (doc 19 §3). Owner-run GBP review with a checklist (doc 23) |
| Social media | Docs 07 and 08 plans; nothing published (by design) | Unchanged | Approval workflow and the first month's content, gated by the claim register |
| Analytics | Doc 10 stages; nothing installed | Verified: no tags. Search Console not verified. WhatsApp code proposal waiting (doc 19 §2). The duplicate `Referrer-Policy` needs fixing; `no-referrer` only affects referrers sent **from** the site (for example to `wa.me`), not visits arriving from Google | Search Console (owner). UTM convention. Code approval. A8 touches files Antigravity changed, so build it after their commit or hand over the spec |
| Conversion | Doc 11 (popup, price clarity, trust, WhatsApp) | Antigravity delivered the trek-page and popup items (F2 partly: no popup on trek pages). Coupon work is theirs | Review the new trek page against doc 11, then a handover spec (doc 25). Price-title question B5 ("Itinerary & Price") to re-check against the new price display |
| Brand positioning | Docs 02 and 06; H1 proposals (doc 19 §1) | Waiting for B4. Live static and rendered H1s still differ | Owner H1 choice, then A3 |
| Sprint A | 5 of 7 coded, 22/22 tests, 18/18 browser checks (docs 17–18) | Unchanged; uncommitted. A5 needs the extra call (above) | Decisions B4, B6 and B7; commit approval; Preview; A3 and A8 |
| Sprint B | SEO_16 as the specification (docs 16–17) | **Partly superseded:** SEO_16 Part C (trek-modal LCP) no longer applies; the popup is gone from trek pages; Antigravity's report 30 lists the media offload and Vite/router upgrades as its own roadmap | Re-measure after the combined build. Rewrite Sprint B as Claude recommendations plus an engineering handover list for Antigravity |
| Sprint C | `/guides` architecture (doc 16 §6) | Not started. Needs a router and `vercel.json` change, which is Antigravity's | Content model and page specifications (Claude). Route implementation (Antigravity, approved) |
| Sprint D | Doc 10 Stage 3 | Not started; blocked by privacy approval | Privacy review before any tag |

## 3. Handover to Antigravity (engineering requirements; Claude makes no change in their files)

| # | Requirement | Why | Priority |
|---|---|---|---|
| H1 | In `TrekItineraryPage.jsx`, after Sprint A merges: `const { experiences, loading, isLive } = useCatalog();` and `useTrekPageSeo(slug, Boolean(detail), isLive);` (from `src/app/useTrekPageSeo.js`) | Keeps unknown and retired trek URLs out of the index, and lets database-only trips be indexed | HIGH |
| H2 | Remove the duplicated `Referrer-Policy` entry in `vercel.json`. Confirm `no-referrer` is intended, versus `strict-origin-when-cross-origin`, the browser default | Duplicate headers; no-referrer hides the site as a referrer for partner links | MEDIUM |
| H3 | Commit the main-checkout work to its own branch before any SEO merge. Agree the merge order (§5) | 81 uncommitted files on `main`'s working tree; 4 files overlap with the SEO branches | HIGH |
| H4 | Keep one H1 and the existing `usePageTitle(trekMeta…)` on trek pages. Don't add a second H1 in the hero or the gallery | Heading parity with the prerendered page | MEDIUM |
| H5 | A8 WhatsApp codes: implement per doc 19 §2 once approved, or let Claude implement after your commit (files: `ContactSection`, `ContactUsFloat`, `MainHeader`, `MainFooter`, `navConfig`, `PlanTrip`, `MyBookingsPage`, `AppRouter`) | Attribution; avoids two editors in the same files | MEDIUM |
| H6 | Wording in "Requirements & Permits" comes from `trekCatalog.js`. Do not add permit, closure or overnight-stay text there without an entry marked verified in the claim register (§4) | Regulated claims are now more prominent | CRITICAL (content) |

## 4. Claim-verification register (created next, as `22_CONTENT_AND_KEYWORD_EXECUTION.md` §1)

Columns: Trek · Claim (exact site text and where it appears) · Source (official first; news only as a lead) · Source date · Verification status · Last checked · Publication approval.

Seed rows: T1–T12 (doc 16 §8, doc 19 §6), plus every permit, guide, camping and timing sentence the new trek pages render. The trek-page sections are read-only for Claude; the text comes from `src/data/trekCatalog.js`.

Rule: nothing marked unverified is used in posts, guides, ads or GBP updates. No promotion of Kudremukh-division departures from mid-January, or of Kumara Parvatha overnight stays, until an official source is recorded.

## 5. Execution plan

| Step | When | Who | Output | Measure of done |
|---|---|---|---|---|
| 0 | Now | Owner + Antigravity | H3: Antigravity's work on its own branch. Merge order agreed (recommended: Phase 2 → Antigravity → Sprint A, each through its own Preview). **No release 24 Dec – 1 Jan** without explicit approval | Branch exists; order written down |
| 1 | This week | Owner | Search Console Domain property (DNS TXT) and sitemap submission (SEO_07 guide); answers to doc 19 §1–4 | Property verified; sitemap "Success"; decisions recorded |
| 2 | This week | Claude | Claim register (doc 22 §1) with sources checked against official portals; editorial review checklist | Every T-claim has a status and a last-checked date |
| 3 | This week | Claude | UTM convention and link set for Instagram bio, GBP website link and WhatsApp broadcast links; staff source log template (doc 24). No code | Links ready for owner approval |
| 4 | After step 0 | Claude | Technical validation of the **combined** build in a scratch worktree: 217-page scan, unknown-trek checks, H1 parity, structured data, links (doc 21). Includes the static trek-page text update in `prerender.mjs` | Scan diff with 0 unexpected changes; tests passing |
| 5 | After step 1 decisions | Claude | Sprint A finish: A3 H1, rest of A4, A8 (or the H5 handover) | Tests and browser checks re-run |
| 6 | After the combined Preview | Claude | CRO review of the new trek page and the enquiry journey, with a handover spec (doc 25); Sprint B rewritten as recommendations and handover | Spec accepted by Antigravity |
| 7 | From 4 Jan, if steps 1–2 are done | Claude drafts, owner publishes | First content from the doc 08 calendar, gated by the register (doc 22) | Each item has register IDs and owner approval |
| 8 | After 28 days of Search Console data | Claude | First real baseline: queries, impressions, clicks, CTR, position (doc 21 or 24) | Figures cited with source and date |

## 6. Not done in this run

No code, configuration or document outside this file was changed. No Antigravity file was opened for editing. Nothing was committed, pushed, merged or deployed. No Search Console, GBP or social account was accessed. No metric was estimated.
