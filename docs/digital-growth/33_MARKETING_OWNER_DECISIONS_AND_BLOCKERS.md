# 33: Marketing owner decisions, engineering handoffs and blockers

> **Correction, 24 Dec 2026 (doc 34 §4).** The Aranya Vihaara homepage notice dated 19 Dec 2026 reads: "Due to administrative reason, trekking at Skandagiri and Kaiwara is temporarily suspended **on** 01-01-2027." It names one date and gives no end date. It does not say "from 1 Jan 2027". Wherever this document says Skandagiri is suspended "from 1 Jan 2027", read it as "on 1 Jan 2027", and keep "Year-round" off the page until the owner confirms the position. Do not publish post B-1 in its current wording. The replacement is in doc 39 §2. The text below is kept unchanged.

**Date:** 24 December 2026
**Replaces as the single open list:** the decision lists in docs 19 §7, 20 §6 and 23 §3, and the doc 27 §5 handovers. Those documents stay as the detailed background, and every item there is carried here.

**How to answer:** reply with the ID and your choice (for example "D-03: pause from 1 Jan, keep the page"). Claude prepares every change. Antigravity changes application code and data. The owner publishes, approves and runs anything hosted.

## 1. Owner decisions, by priority

### Urgent (before 31 Dec 2026)

| ID | Decision | Why it matters | Evidence | Recommendation | Unblocks |
|---|---|---|---|---|---|
| **D-03** | **Skandagiri from 1 Jan 2027:** pause dates and change the page? | The Forest Department portal notice of 19 Dec 2026 suspends Skandagiri (and Kaiwara) trekking from 01-01-2027. Our live page and meta description still say "best season (Year-round)" | doc 23 C-05; live page 24 Dec 2026 | Pause departures from 1 Jan. Keep the page live with a "temporarily suspended by the Forest Department from 1 Jan 2027; check the portal" notice, and remove "Year-round". Do not promote it on social media | E-10; social calendar |
| **D-01** | **Approve the SEO release path:** commit and push Phase 2 → Sprint A → Sprint B1 for a Vercel Preview, then validate, then release | **No SEO code written since 21 Dec is live.** That covers Phase 2 (titles, performance), Sprint A (unknown-slug noindex, static footer links, brand entity) and Sprint B1 (state-guide consistency, priority-trek links). The indexing fixes in doc 29 depend on it | docs 17, 18, 19 §7 items 12–15; doc 29 §3 | Approve in that order, named files only, Preview first. Production promotion is a separate approval after the Preview check | All P1 indexing requests |
| **D-02** | **Search Console export** (about 20 minutes, doc 21 §4). Also: (a) the exact date range on the screenshot; (b) did the Page indexing screenshot show every reason row? | Without the per-URL export, the 193 URLs can only be classified by hypothesis (doc 29 §2) | doc 29 §0 | Export the 5 reason lists, the indexed list and the Performance CSV (last 3 months), and save them outside the repository | doc 29 recovery; doc 32 baseline |

### High (first week of January)

| ID | Decision | Evidence | Recommendation | Unblocks |
|---|---|---|---|---|
| **D-04** | **Kyatanamakki facts.** The static catalogue says "1 Day, easy grade, 5 km, Kalasa, Chikmagalur". The live database (shown after the page loads) says "**2 Day, moderate grade, 14 km**". Which is the regular trek today? | Live meta description and JSON-LD on `/experiences/kyatanamakki` disagree with each other (24 Dec 2026). The New Year 2027 Kyatanamakki campaign is a separate trip | Confirm the duration, grade, distance and base village. Antigravity then makes one source (E-04) | Kyatanamakki SEO (doc 28 §5); social posts |
| **D-05** | **Netravati base:** Samse (static catalogue) or Charmadi (live database)? | Same mismatch on `/experiences/netravati` | Confirm the base village. Claude has not verified either name in this session and does not choose between them | Netravati SEO |
| **D-06** | **Homepage H1.** After the app loads it reads "Trek • Explore • Celebrate the Holidays in the Himalayas" (the seasonal hero scene). The static H1 is "Curated Treks Across the Western Ghats & Beyond" | Live render, 24 Dec 2026; doc 19 §1 has 3 proposals | Pick one of doc 19 §1's proposals. Let the seasonal scene carry a sub-heading, not the page H1 | Homepage relevance |
| **D-07** | **Gokarna phone 9187876375:** a deliberate on-ground contact, or an error? | `src/data/seasonalCampaignCatalog.js:374–375`; doc 24 §6.2 | If deliberate, label it "Gokarna on-ground coordinator". If an error, Antigravity replaces it with +91 99027 04361 | GBP/NAP citations |
| **D-08** | **`antharikshatrekkers.in`:** keep it, renew it, or drop it? | **The domain does not resolve.** The `.in` registry returns NXDOMAIN (24 Dec 2026), yet the repository lists it as an alias (`src/config/seoRoutes.js:15`, `CLAUDE.md`) | Check the registrar account. If it lapsed and you want it, re-register it and point it at Vercel with a 308 to `.com`. Otherwise Antigravity removes it from `ALTERNATE_ORIGINS` (E-11). An unowned brand domain can be registered by anyone | Brand protection |
| **D-11** | **Staff-portal address in Google** ("Indexed, though blocked by robots.txt", Search Console e-mail of 14 Dec 2026) | doc 29 §3 E | (1) Search Console → Removals → temporary removal of the reported URL now. (2) Approve E-05 so Google can see the noindex header | Index hygiene |
| **D-12** | **What each trek includes** (meals, stay, permits, transport, guide) for the current season | The booking page shows a generic default ("meals, stay & permits listed for this package") on every trek: doc 77 B5, doc 23 C-17 | Send one line per trek. Until then, Antigravity shows "Inclusions confirmed on enquiry" instead of the default | Trek pages, ads, GBP services |
| **D-10** | **Kumara Parvatha overnight:** where does our batch sleep? | Reports of an overnight ban inside the sanctuary (doc 23 C-08, T3 sources) | Confirm with the Forest Department or the portal. Then fix the itinerary text (E-10) | KP page, social |

### Normal (January)

| ID | Decision | Recommendation |
|---|---|---|
| D-09 | **Scope of the 161 Tamil Nadu, Kerala, Maharashtra and Andhra Pradesh guide pages:** they are the likely bulk of "Discovered – currently not indexed" | Keep them. Sprint B1 improves their links. Decide after 8 weeks of Search Console data whether to improve them further or narrow the sitemap to Karnataka |
| D-13 | Swim stops and Gokarna cliff jumping in the trek copy (C-15) | Remove cliff jumping from marketing. Keep "swim" only where a designated, permitted spot and a safety briefing exist |
| D-14 | **Which social accounts exist:** Facebook page, YouTube channel, LinkedIn page? Who holds admin access? | Instagram stays primary. Create YouTube (Shorts reuse) only if you will post twice a week. LinkedIn only if you sell corporate outings |
| D-15 | **Google Business Profile:** access, categories, address or service area, hours (doc 24 §6.1) | Send screenshots of the profile's edit screens; Claude drafts every field |
| D-16 | WhatsApp source codes (doc 19 §2) | Approve the code scheme so enquiries can be attributed |
| D-17 | **Analytics:** keep Search Console plus first-party Supabase counts only, or add GA4 behind consent? (doc 25 §4) | Start with Search Console plus first-party counts. Revisit GA4 after the consent banner and CSP plan are approved |
| D-18 | Paid ads: budget and go/no-go (doc 26 §1 gates) | **Not yet.** Ads stay off until D-01, D-04, D-12 and conversion tracking are done |
| D-19 | Brand facts for structured data: `alternateName`, `sameAs` profiles, logo file, founding date (doc 19 §3) | Send the official profile URLs and the founding year |
| D-20 | Media for the first 30 days (doc 27 §4 shoot list) | Share the real footage folder. No stock footage is presented as our batches |
| D-21 | Season windows wording (C-14) | "Post-monsoon, subject to Forest Department closures (check the portal)" until each window is confirmed |
| D-22 | **Booking policy facts for marketing copy:** (a) do we book Aranya Vihaara permits for customers, or do customers book them? (b) what happens to our fee when the Forest Department closes a trail (refund, reschedule, credit)? | Needed before any FAQ, GBP Q&A or ad copy mentions permits or refunds |
| D-23 | Review requests (doc 24 §6.3): adopt the process (ask every participant, no incentives, no gating)? | Yes; it is the only legitimate way to grow Google reviews |

## 2. Engineering handoffs (Antigravity)

Claude has not changed any file listed in this section. Each item gives the file, the current behaviour, the expected behaviour, the business impact, acceptance criteria and the test required.

| ID | File(s) | Current behaviour | Expected behaviour | Business impact | Acceptance | Test |
|---|---|---|---|---|---|---|
| **E-01** | `src/modules/design_team/pages/ExperiencesPage.jsx` (changed both by Antigravity and by Sprint A); the unknown-slug mechanism (Antigravity's guard in `TrekItineraryPage.jsx` vs Sprint A's `src/app/useTrekPageSeo.js`) | Two parallel edits | **One** mechanism. Merge order: Antigravity's change set committed to its own branch; then Phase 2; then Sprint A (resolve the two files); then B1 | Avoids a broken or duplicated noindex | `test_seo_sprint_a`, `test_seo_sprint_b1`, `test_modal_nav_and_catalogue`, `test_reviews_routes_transport` all pass on the merged tree | Full suite + 25-route browser check (doc 77 method) |
| **E-02** | Same as E-01 | **Live:** `/experiences/<unknown>` shows the listing page with a self-canonical and no noindex after the app loads | It stays `noindex, follow` with no canonical, whether the backend is reachable or not (doc 77 B4) | Possible "Duplicate, Google chose different canonical" (doc 29 H-D2) | Rendered check of an unknown slug, online and with Supabase blocked | Browser test in `test_seo_sprint_a` A5 + live re-crawl |
| **E-03** | Production database objects and their callers | Every live page requests `rpc/get_live_campaigns`, `rpc/get_campaign_popup`, `rpc/get_hidden_trek_ids` and `catalogue_states` on the Production project; **all four return 404** (24 Dec 2026) | Either the objects exist on Production (owner-run SQL, with the usual preflight and rollback), or the client stops calling them | Hidden-trek and campaign features silently fall back; wasted requests on every page view | 0 failed Supabase requests on `/`, `/faq`, `/explore` in a live browser check | Live browser check (method in doc 29 §0) |
| **E-04** | Trek facts: `src/data/trekCatalog.js` (static; used by the prerender and JSON-LD) and the database catalogue (used for the runtime meta description) | Kyatanamakki and Netravati facts differ between the two; the same rendered page carries both | One source of truth after the owner confirms (D-04, D-05). The static catalogue and the database agree | Contradictory facts in search snippets and rich results | For all 25 treks, the rendered meta description equals the static one (method `treks_rendered.json`: currently 23 of 25 equal) | Re-run the 25-trek render comparison |
| **E-05** | `public/robots.txt` (static file; its comment says it mirrors the lists in `src/config/seoRoutes.js`), after D-11 | Staff portals are disallowed, so Google never sees their noindex header | Remove the 4 `Disallow` lines; keep `X-Robots-Tag: noindex, nofollow` on those paths; keep login, MFA and the session registry unchanged | Removes a staff URL from Google's index for good | `test_seo_sitemap` and `test_route_crawler` updated deliberately; live header check | `test_seo_sitemap`, `test_route_crawler`, `test_security` |
| **E-06** | Prerender for fixed pages (`scripts/prerender.mjs` fixed-page branch) | `/faq`, `/about`, `/contact` and the others differ in static HTML only by an H1 and two sentences (similarity 0.64–0.80) | Page-specific static content: FAQ questions and answers from the CMS in production builds (as `sitemap.mjs` already reads the database), policy section headings, contact methods | Hypothesis H-D1 (Duplicate, Google chose different canonical) | Static-HTML near-duplicate score below 0.4 for every fixed page | Re-run the shingle check (doc 29 §6 method) |
| **E-07** | Page heroes in `PublicCmsPages.jsx`, `InfoPages`, `HomePage.jsx`, `StateLandingPage.jsx` (Antigravity has the first three open) | Static H1 ≠ rendered H1 on 12 fixed pages, e.g. `/contact` "Contact & Plan Your Next Trek" → "Plan a trip, or just say hello" | One H1 per page, used by both. Wording from the owner (D-06 for the homepage) | Clear topic signal | `STATIC_PAGE_META[path].h1 === rendered H1` for every fixed page | Browser check |
| **E-08** | `scripts/sitemap.mjs` | 39 sitemap URLs have no `<lastmod>` (fixed pages, Karnataka guides, state landing pages) | A real last-content-change date, or leave it out deliberately (never the build date) | Crawl scheduling | `test_seo_sitemap` | `test_seo_sitemap` |
| **E-09** | Image components | 2–7 images per rendered page have an empty `alt` (decorative, or missing?) | Meaningful `alt` text on content images; `alt=""` only for decorative ones | Accessibility, image search | Audit list attached to the PR | Rendered check |
| **E-10** | Trek catalogue and CMS data | Skandagiri "Year-round" (C-05); Kumara Parvatha overnight (C-08); Gokarna phone (D-07); season windows (C-14); swim and cliff-jump copy (C-15); generic inclusions default (D-12, doc 77 B5) | As the owner decides | Wrong or unsafe claims | Claim register rows marked "done" with a date | `test_seo_content`; render check |
| **E-11** | `src/config/seoRoutes.js:15`, `CLAUDE.md`, `.claude/skills/telecom-infrastructure` | `.in` is listed as an alias but does not resolve | Follows D-08 | Correct documentation; no dead host in redirects | — | `test_seo_sitemap` |
| **E-13** | `src/modules/design_team/pages/TrekItineraryPage.jsx` (open in Antigravity's change set), `ExperiencesPage.jsx`, `PublicCmsPages.jsx` (`PricingPage`) | After the app loads, trek pages have an H1 and then only H3 trek cards: "Trek Highlights", "Itinerary Overview" and "Plan Your Trip" are not headings. Same on `/experiences` and `/pricing` | Section titles are H2 (or H2 then H3), in the same order as the static HTML; related-trek cards stay H3 under an H2 such as "More Guided Treks" | Clear page structure for the 25 most important pages | Rendered heading outline of each trek page: H1, then at least 3 H2s, no H3 before the first H2 | Browser outline check for all 25 trek routes |
| **E-12** | Conversion items from doc 27 §5 (A1–A7) and doc 11 | Unchanged | As listed there; **no change to booking, pricing or payment logic until the report 78 remediation is independently accepted** | — | — | — |

## 3. Blockers outside Claude's access

| Blocker | Needed from | Effect until resolved |
|---|---|---|
| No Search Console API or UI access in this session | Owner export (D-02), or a Search Console connector the owner authorises | URL-level reasons are hypotheses; no indexing requests by Claude |
| No Google Business Profile access | Owner screenshots (D-15) | GBP audit is a checklist, not an audit |
| No Instagram, Facebook, YouTube or LinkedIn access | Owner (D-14). Claude never logs in to social accounts | Profile copy is drafted, not applied; no publishing |
| SEO branches not committed or deployed | Owner approval (D-01) | **No SEO improvement since 21 Dec reaches Google** |
| Antigravity's 151 uncommitted files in the main checkout | Antigravity / owner (doc 19 §7 item 14) | Merge order risk (E-01) |
| No keyword-volume tool | Owner (Google Ads Keyword Planner access, or a paid tool) | Keyword priorities use intent and Search Console data only; **no search volumes are quoted anywhere** |
