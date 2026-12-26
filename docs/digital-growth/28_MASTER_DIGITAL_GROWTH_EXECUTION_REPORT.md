# 28: Master digital growth execution report

> **Correction, 24 Dec 2026 (doc 34 §4).** The Aranya Vihaara homepage notice dated 19 Dec 2026 reads: "Due to administrative reason, trekking at Skandagiri and Kaiwara is temporarily suspended **on** 01-01-2027." It names one date and gives no end date. It does not say "from 1 Jan 2027". Wherever this document says Skandagiri is suspended "from 1 Jan 2027", read it as "on 1 Jan 2027", and keep "Year-round" off the page until the owner confirms the position. Do not publish post B-1 in its current wording. The replacement is in doc 39 §2. The text below is kept unchanged.

**Date:** 24 December 2026
**Scope:** SEO, indexing, social media, content, local SEO, analytics, conversion and paid-ads readiness for antharikshatrekkers.com.
**Companion documents:**

- 29: URL-level recovery tracker.
- 30: SEO checklist and scores.
- 31: social content, ready to publish.
- 32: KPIs and dashboard.
- 33: owner decisions and engineering handoffs.

## 1. Summary

**Status:** no SEO change made since 21 December is live yet.

- **What was done in this run:**
  - A fresh crawl of the live site (static and rendered).
  - Search Console evidence from the owner's Gmail.
  - A per-URL classification of all 217 sitemap URLs.
  - A reason-by-reason diagnosis of the 193 non-indexed pages.
  - One more SEO code increment (**Sprint B1**, on the SEO branch, tested locally).
  - Ready-to-publish social media and profile copy.
  - A KPI dashboard specification with templates.
  - One consolidated decision and handoff list.
- **What this run found on the live site** (not known before):
  1. An unknown trek address turns into a copy of `/experiences` with a self-canonical once the app loads.
  2. A staff-portal URL may be in Google's index ("Indexed, though blocked by robots.txt").
  3. **`antharikshatrekkers.in` does not resolve** (NXDOMAIN).
  4. Kyatanamakki and Netravati facts contradict between the website's two data sources.
  5. The homepage H1 after loading is about the Himalayas.
  6. Trek pages have no H2 headings after loading.
  7. Four Production Supabase requests fail with 404 on every page.
  8. The priority trek Kyatanamakki had only 4 static inbound links.
- **What is not possible yet:**
  - Confirming which URLs Google excluded. That needs the Search Console export (D-02).
  - Requesting indexing. That needs the fixes to be live (D-01) and Search Console access.
  - Publishing anything. Only the owner publishes.
- **Search Console reporting window:** impressions started on **13 Dec 2026**, so the reported 34 clicks and about 240 impressions cover at most 11 days. A large "Discovered – currently not indexed" backlog is normal at this age.

## 2. Status register of the existing marketing documents (01–27)

Checked against the live site and the repository on 24 Dec 2026.

| Doc | Subject | Status | Note |
|---|---|---|---|
| 01 | Project baseline | Completed | Live figures refreshed in doc 29 |
| 02 | Master SEO strategy | Completed | Still valid |
| 03 | Technical SEO roadmap | Partially completed | Items done on branches, not live (doc 30) |
| 04 | Keyword research | Completed as a plan | **Search volumes not measured** (no tool); intent-based only |
| 05 | Content strategy | Completed as a plan | Execution in doc 27 |
| 06 | Local SEO strategy | Completed as a plan | Execution blocked (GBP access, D-15; phone, D-07) |
| 07 | SMO strategy | Completed | Execution in docs 24 and 31 |
| 08 | 90-day calendar | Superseded | By docs 24 and 31 (creative IDs kept) |
| 09 | Competitor analysis | Superseded | By doc 22 §4 |
| 10 | Analytics tracking plan | Superseded | By docs 25 and 32 |
| 11 | Conversion optimisation | Requires engineering | Booking logic is frozen while doc 77 remediation is open |
| 12 | SEM readiness | Superseded | By doc 26; **not ready** (§13) |
| 13 | Implementation roadmap | Superseded | By §17 below |
| 14 | KPI framework | Superseded | By doc 32 |
| 15 | Risk register | Partially superseded | By doc 33 |
| 16 | Phase 2 reconciliation | Completed | Phase 2 code is committed on `review/seo-phase-2` but **not merged or deployed** |
| 17–19 | Sprint A | Code complete on the branch; requires owner input | Not committed (D-01); decisions B4, B6, B7 open (now D-06, D-19, D-16) |
| 20 | Phase 2 digital growth execution | Completed | — |
| 21 | Search Console analysis | Completed; extended by doc 29 | — |
| 22 | Keyword and competitor map | Completed | Used in §5 |
| 23 | Official claim register | Completed; **recheck due 30 Dec** (Skandagiri, weekly) | — |
| 24 | Social media 90-day plan | Completed (drafts) | Ready-to-publish copy in doc 31 |
| 25 | UTM and attribution | Completed | Not in use until posts go out |
| 26 | Paid advertising plan | Completed; blocked by its own launch gates | §13 |
| 27 | Content and editorial plan | Completed as a plan | Guide pages need routes (E-12) and owner facts |

## 3. Search Console indexing analysis (detail in doc 29)

| Reason | Count | Diagnosis | Action | Status |
|---|---|---|---|---|
| Discovered – currently not indexed | 154 | Most likely the 157 other-state guide pages: 1 static inbound link each, about 139 static words. Also normal backlog for an 11-day-old property | Sprint B1 adds related links (median 1 → 5). Owner decides scope (D-09). No bulk indexing requests | Partially complete (branch) |
| Duplicate, Google chose different canonical | 30 | (H-D1) fixed pages whose static HTML is about 70 % shared; (H-D2) unknown trek addresses that show the listing with a self-canonical (live defect). **At least 32 known URLs are outside the sitemap** | E-02 (Sprint A A5 fix), E-06, E-07. Confirm with the export | Pending engineering / owner |
| Alternate page with proper canonical | 5 | Query and UTM variants, correctly canonicalised | None; expect it to grow with UTM links | Complete (intentional) |
| Page with redirect | 3 | `http`, `www`, trailing slash, old paths: all single 308s | None | Complete (intentional) |
| Blocked by robots.txt | 1 | Staff portal; Search Console also reported "Indexed, though blocked" | D-11 removal, E-05 | Pending owner |
| Crawled – currently not indexed | 0 | 14 pages validated as fixed by Google on 20 Dec 2026 | — | Complete |

The 65 + 193 = 258 URLs Google knows include at least 41 outside the sitemap; only 9 of them are accounted for by the redirect, alternate and robots reasons. Target: **0 URLs without a class** once the export is joined (doc 29 §5).

## 4. Technical and on-page SEO findings

**Passing live (24 Dec 2026), across the 217 sitemap URLs:**

- 217/217 return 200, are self-canonical, carry no noindex and have exactly one static H1.
- 0 duplicate titles; 0 duplicate descriptions.
- Open Graph and Twitter tags on every page; breadcrumb JSON-LD on every non-home page.
- Redirects are single 308s; `robots.txt` is correct for public pages.

**New findings (owner decisions D-xx and handoffs E-xx are in doc 33):**

| # | Finding | Evidence | Impact | Owner |
|---|---|---|---|---|
| F-1 | Unknown `/experiences/<slug>`: noindex removed, self-canonical and listing content after the app loads | Rendered check | Soft duplicate of `/experiences` (H-D2) | E-01, E-02 (fixed on Sprint A, not live) |
| F-2 | A staff URL reported "Indexed, though blocked by robots.txt" | Search Console e-mail, 14 Dec 2026 | A staff address in search | D-11, E-05 |
| F-3 | `antharikshatrekkers.in` returns NXDOMAIN | Public DNS (Google, Cloudflare) | Brand-protection risk; config lists a dead alias | D-08, E-11 |
| F-4 | Kyatanamakki: "1 Day, easy, 5 km, Kalasa" (static and JSON-LD) vs "2 Day, moderate, 14 km" (runtime description). Netravati: Samse vs Charmadi | All 25 trek pages rendered; 23 consistent, 2 not | Contradictory snippets for priority treks | D-04, D-05, E-04 |
| F-5 | Homepage rendered H1: "Trek • Explore • Celebrate the Holidays in the Himalayas" | Rendered check | Off-topic H1 on the most important page | D-06 |
| F-6 | Trek pages, `/experiences` and `/pricing`: no H2 after the app loads | Rendered heading outline | Weak structure on the 25 key pages | E-13 |
| F-7 | Static H1 ≠ rendered H1 on 12 fixed pages | Rendered vs static comparison | Mixed topic signals | D-06, E-07 |
| F-8 | 4 Production Supabase requests return 404 on every page (`get_live_campaigns`, `get_campaign_popup`, `get_hidden_trek_ids`, `catalogue_states`) | Network log, `/`, `/faq`, `/explore` | Campaign and hidden-trek features fall back silently; wasted requests | E-03 |
| F-9 | Kyatanamakki trek page: 4 static inbound links (Kudremukh and Netravati: 47) | Static link graph | Priority page under-linked | **Fixed in Sprint B1** (4 → 23, local build) |
| F-10 | State guides: different title and description before and after the app loads; 16 titles repeat the district | Static vs rendered comparison | Inconsistent snippets | **Fixed in Sprint B1** (titles also on Phase 2) |
| F-11 | 39 sitemap URLs without `<lastmod>` | Live `sitemap.xml` | Weaker crawl scheduling | E-08 |
| F-12 | 2–7 images per rendered page without `alt` | Rendered check | Accessibility, image search | E-09 |
| F-13 | Skandagiri still "Year-round", 8 days before the Forest Department suspension | Live trek page and meta | Wrong claim; bookings at risk | **D-03 (urgent)**, E-10 |

## 5. Priority destination strategy: Kudremukh, Netravati, Kyatanamakki

**Shared rules:**

- One trek page plus one explorer guide per destination. No new keyword-variant pages.
- Facts only from the claim register (doc 23) or owner-verified data.
- **No search volumes are quoted:** none are measured.
- Priorities move once Search Console query data exists (doc 32 §5).

### 5.1 Keyword map (intent clusters from doc 22 §2)

| Cluster (intent) | Kudremukh | Netravati | Kyatanamakki | Page that answers it |
|---|---|---|---|---|
| A. Transactional ("trek from bangalore", "package") | kudremukh trek from bangalore; kudremukh trek package | netravati trek from bangalore; netravati peak trek package | kyatanamakki trek; kyatanamakki trek from bangalore | `/experiences/<id>` |
| B. Commercial investigation ("difficulty", "distance", "best time") | kudremukh trek difficulty, distance, best time | netravati trek difficulty, best time | kyatanamakki trek distance, how hard | Trek page FAQ, then guide |
| C. Informational, rules ("booking", "permit", "open now") | kudremukh trek booking aranya vihaara | netravati trek booking, permit | — (portal status to be confirmed) | Guide section "How booking works", with a checked date |
| D. Local and logistics ("how to reach", "stay") | how to reach kudremukh from bangalore; mullodi homestay | how to reach samse/netravati base (after D-05) | how to reach kalasa / kyatanamakki (after D-04) | Guide |
| E. Comparison | kudremukh vs netravati | kudremukh vs netravati | kyatanamakki vs mullayanagiri (beginner) | One comparison guide, not one per pair |
| F. Branded | anthariksha trekkers kudremukh | anthariksha trekkers netravati | — | Trek page, GBP |

### 5.2 Competition (doc 22 §4, web results 23 Dec 2026; not re-run today)

- **Kudremukh and Netravati:** dense competition from marketplaces (Thrillophilia, listing platforms) and many Bengaluru operators. Their facts conflict: distances and heights differ between listings.
  - The honest openings are dated rule clarity, consistent figures from our own GPS tracks, and real batch proof.
- **Kyatanamakki:** few results (one operator page seen). That is the lowest competition of the three, as **an estimate from the result count, not a measured score**. It's the best near-term opportunity, but the facts must be settled first (D-04).

### 5.3 Landing-page content requirements

| Requirement | Kudremukh | Netravati | Kyatanamakki |
|---|---|---|---|
| H1 / title | Keep: "Kudremukh Trek" / "Kudremukh Trek from Bangalore: Itinerary & Price" | Keep | Keep |
| Rendered H2 sections (E-13) | Highlights · Day-wise itinerary · What's included · How booking works · Before you go · FAQ · More treks | Same | Same |
| Facts that need the owner | Distance and grade from our GPS; inclusions (D-12); return time | **Base village (D-05)**; inclusions; GPS figures | **Duration, grade, distance and base (D-04)**; inclusions |
| Rules block | C-01 to C-04 with "checked <date>"; fire-season note worded generically (C-07) | Same; **no daily cap figure** (C-10, C-11) | Portal status to be confirmed |
| Trust | Real batch photos, leader name (with consent), Google reviews link (no fabricated ratings; no review schema until real, consented reviews exist on the page) | Same | Same |
| CTA | "Check dates on WhatsApp" (code `W-…` after D-16), plus the booking request | Same | Same |
| Schema | TouristTrip (exists) + BreadcrumbList (exists). **No Offer/price** in markup (prices change). FAQ markup optional: Google shows FAQ rich results only for well-known government and health sites since 2023 | Same | Same |

### 5.4 FAQ drafts (claim-register "Publish" rows only; owner fills the rest)

1. **How do I book the official trek permit?** Official Forest Department treks are booked online on the Aranya Vihaara portal, at least 1 day and at most 30 days ahead. Carry the original photo ID used for the booking, and report at least 10 minutes before your slot. (C-01, C-03, C-04, checked `<date>`.) `<D-22: who books it>`.
2. **What if I cancel?** Our own policy: `/cancellation-refund-policy`. The Forest Department's permit refund is 50 % if you cancel at least 7 days before, and nothing after that. (C-02.)
3. **Is the trail open in January–March?** Some Western Ghats trails have been closed by the Forest Department during the fire season in past years. Check the portal; we confirm every batch before you pay. (C-07, worded generically; no 2027 date.)
4. **How difficult is it? How long?** `<owner: verified figures>`. Not published until confirmed.
5. **Where do we stay?** `<owner: current stay>`. The catalogue says "Homestay night in Mullodi village" for Kudremukh; owner to confirm.
6. **What's included?** `<owner, D-12>`.

### 5.5 Supporting articles (from doc 27; each needs a `/guides/*` route, E-12)

| Article | Destination | Intent | Blocked by |
|---|---|---|---|
| How official trek booking works in Karnataka (Aranya Vihaara) | All three | C | D-22 |
| Kudremukh vs Netravati: which weekend trek suits you | Kudremukh, Netravati | E | D-05, GPS figures |
| First trek from Bengaluru: easy-grade options | Kyatanamakki and others | B/E | D-04 |
| What to pack for a Western Ghats weekend | All | B | — (ready) |

### 5.6 Internal links

- Each trek page links its explorer guide, and the guide links the trek page. Both exist (live).
- Sprint B1 adds the three priority treks to every fixed page's static trek list (Kyatanamakki: 4 → 23 static inbound links).
- The comparison guide will link both treks.
- **Not done:** links from other-state pages to Karnataka treks. They are off-topic, so we leave them out.

### 5.7 Search Console tracking

- Pages: the 6 trek and guide URLs.
- Queries containing the destination name.
- Weekly: clicks, impressions, CTR, position (doc 32 §3).
- Index status: URL Inspection after each release.

## 6. Content marketing

- **Status:** the plan is complete (doc 27); FAQ drafts are partially complete (§5.4).
- **New pages:** none written. Guide routes don't exist yet (E-12), and the facts they need are open (D-04, D-05, D-12, D-22).
- **Pages with no blockers:** the packing guide and the Leave No Trace guide (doc 27 W-series). They can be drafted as soon as the route exists.
- **No articles were bulk-generated** to raise the page count.

## 7. Social media execution (detail in doc 31)

| Item | Status |
|---|---|
| Strategy and 90-day plan (doc 24) | Complete |
| Profile copy: Instagram, Facebook, YouTube, LinkedIn, WhatsApp Business, GBP description | Complete (drafts); **not applied** (no access) |
| Days 1–30 ready-to-publish copy: captions, hooks, slides, scripts, shot lists, Stories | Partially complete. The copy is done; media and the `<owner>` facts are pending |
| Bridge posts: Skandagiri notice (B-1); Gokarna recap (B-2) | Complete (drafts). **B-1 is time-sensitive (26–28 Dec)** |
| Account audit (current Instagram profile, followers, Insights) | Blocked: no access; owner screenshots needed |
| Facebook, YouTube, LinkedIn existence | Pending owner (D-14) |
| Publishing | Pending owner: **0 items published** |

## 8. Local SEO and Google Business Profile

- **Done:** the field checklist (doc 24 §6.1), the GBP description (doc 31 §2.6) and the review process (doc 24 §6.3).
- **Blocked:** auditing the real profile (D-15) and citations (D-07, D-15).
- **NAP on the website:** consistent (+91 99027 04361) except the Gokarna campaign number (D-07).
- **No address, hours or categories have been invented.**

## 9. Analytics and attribution (detail in doc 32)

- Search Console is live (Domain property).
- No site analytics are installed, and none are recommended yet (D-17).
- The UTM convention is ready (doc 25).
- KPI definitions, the dashboard specification and CSV templates are done (`docs/digital-growth/templates/`).
- The baseline is owner-reported; the first measured baseline comes from the export (D-02).

## 10. Conversion optimisation

**Journey checked (live):** search result → trek page → booking request or WhatsApp.

- Pages render on mobile without horizontal overflow (local checks).
- WhatsApp contact is present.
- Without Transport shows "quote on enquiry" (doc 77).

**Blocked:** booking, pricing and payment logic is under engineering remediation (doc 77: rejected, remediation required). **No CRO change touches it.**

**Update:** Antigravity wrote `docs/technology/78_COMPLETE_ENGINEERING_REMEDIATION_AND_RELEASE_READINESS.md` at 01:12 today. It reports a "CONDITIONAL PASS" (local work complete; hosted and owner gates remain). **It has not been independently reviewed in this run.** Until it is accepted, this report treats the booking flow as not release-ready.

**Safe items, owner or engineering:**

- Inclusions shown per trek instead of the generic default (D-12).
- WhatsApp source codes (D-16).
- One "check dates" CTA wording across trek pages.
- Real review links once reviews exist.
- Doc 11 items stay in E-12.

## 11. Paid advertising readiness

**Not ready.** Doc 26 §1 launch gates that fail today:

1. No conversion tracking (D-16, D-17).
2. Landing-page facts unsettled (D-04, D-05, D-12).
3. The booking flow is not yet accepted: doc 77 rejected it, and the remediation in report 78 awaits independent review.
4. SEO fixes are not live (D-01).

Campaign architecture, keywords, audiences, UTMs and budget scenarios are ready in doc 26. **No campaign has been created and no money spent.**

## 12. Operational fact validation (claim register, doc 23)

| Topic | State | Decision |
|---|---|---|
| Skandagiri availability | Suspended from 1 Jan 2027 (portal notice 19 Dec 2026); the site still says "Year-round" | **D-03, urgent** |
| Kumara Parvatha overnight | Reported ban (T3 sources) | D-10 |
| Gokarna phone | Different number in the campaign | D-07 |
| Actual bookability of each trek | Unknown per week (fire season) | Owner confirms before each promotion (doc 24 rule 4) |
| Booking, cancellation, forest-closure refund or reschedule; who books permits | Our policy pages exist; the forest-closure case is not stated in marketing | D-22 |
| Water activities, cliff jumping | Safety-sensitive | D-13 |
| Analytics and consent | No tag; consent banner exists | D-17 |
| Social platform ownership | Instagram confirmed; others unknown | D-14 |

## 13. Owner decisions and engineering handoffs

Doc 33 holds them all:

- **Urgent:** D-03 (Skandagiri), D-01 (release path), D-02 (Search Console export).
- **High:** D-04 to D-08, D-10 to D-12.
- **Engineering:** E-01 to E-13.

## 14. KPI baseline

Doc 32 §2: 34 clicks and about 240 impressions (owner-reported, from 13 Dec 2026 to the report date); 65 indexed / 193 not indexed; 217 eligible sitemap URLs (measured). Social and enquiry baselines are not measured.

## 15. Work completed in this run (24 Dec 2026)

| Work | Kind | Where |
|---|---|---|
| Live crawl of 217 sitemap URLs plus 31 other URLs, with near-duplicate scoring | Analysis | doc 29 |
| Rendered (headless Chrome) checks: 23 sample pages, all 25 trek pages, heading outlines, network errors | Analysis | docs 28 §4, 29 |
| Search Console evidence from 5 e-mails (verification date, impressions start, new reasons, validation) | Evidence | doc 29 §0 |
| Per-URL classification (217 rows) and reason-level diagnosis | Analysis | doc 29 |
| **Sprint B1 code:** one title/description builder for state guides used by both the prerender and the app; no repeated district; static related links (median inbound 1 → 5); destination H1 = app heading; priority treks on every fixed page (Kyatanamakki 4 → 23) | **Implementation (branch)** | `D:\AT\anthariksha-seo-sprint-a`, 6 files + `scripts/test_seo_sprint_b1.mjs`; patch `docs/digital-growth/patches/SEO_SPRINT_B1_ONLY.patch` |
| Sprint B1 verification | Test | See below |
| Ready-to-publish social media and profile copy | Content | doc 31 |
| KPI definitions, dashboard specification, 6 CSV templates | Measurement | doc 32, `templates/` |
| Consolidated decisions (D-01 to D-23) and handoffs (E-01 to E-13) | Governance | doc 33 |

**Sprint B1 verification (local, 24 Dec 2026):**

- **New test:** `test_seo_sprint_b1` 12/12, plus its built-page check. It fails on the pre-change build: median 1.
- **Existing tests:**
  - `test_seo_sprint_a`: 22/22.
  - `test_seo_sitemap`: 16/16.
  - `test_seo_content`: 12/12.
  - `test_destination_explorer`: 22/22.
  - `test_route_crawler`: 7/7.
  - `test_security`: 7/7.
  - `test_modal_nav_and_catalogue`: 8/8.
  - `test_kyatanamakki_ny27_static`: 12/12.
  - `test_site`: 23/24. The one failure is the known Step 22 CRLF failure, which also fails on the Phase 2 baseline (doc 18).
- **Build and scan:** the staging build passes (217 pages, 217 sitemap URLs). `scan:secrets`: 0 blocking.
- **Browser:** a local browser check on 7 pages shows static title and description = runtime ones, no page errors, mobile overflow 0.

**Not changed:**

- the main checkout's code;
- any of Antigravity's files;
- SQL, Supabase, Vercel and environment files;
- the Phase 2 worktree;
- docs 01–27.

## 16. Completion, scored honestly

**Method:** each item in the checklists scores 1 for COMPLETE, 0.5 for PARTIALLY COMPLETE and 0 for any pending or blocked status. Checklists: doc 30 for SEO, indexing, content and local; the two tables below for social and analytics.

"Live" counts only effects visible on the website or accounts today.

| Area | Items | Done, any form (code on a branch, documents, drafts) | Live on the site or accounts |
|---|---|---|---|
| SEO (technical + on-page, doc 30 T and O) | 34 | **53 %** (18/34) | **35 %** (12/34) |
| Indexing remediation (doc 30 I, plus T-08, T-12, T-13, T-14, T-16) | 12 | **42 %** (5/12) | **8 %** (1/12: Google's 20 Dec validation) |
| Content marketing (doc 30 C) | 4 | **50 %** | **0 %** (nothing new published) |
| Local SEO (doc 30 L) | 6 | **42 %** | **8 %** (website NAP only) |
| Social media (table below) | 9 | **50 %** | **0 %** |
| Analytics (table below) | 8 | **44 %** | **13 %** (Search Console only) |
| **Overall digital growth** | **68** | **50 %** (34/68) | **21 %** (14.5/68) |

**Social checklist:**

| Item | Status |
|---|---|
| S-01 Strategy and 90-day plan | COMPLETE |
| S-02 Profile copy, all platforms | COMPLETE (draft) |
| S-03 Days 1–30 copy | PARTIALLY COMPLETE |
| S-04 Account audit | BLOCKED |
| S-05 Publishing | PENDING OWNER |
| S-06 Facebook, YouTube, LinkedIn decision | PENDING OWNER |
| S-07 WhatsApp Business replies | COMPLETE (draft) |
| S-08 UTMs | COMPLETE |
| S-09 Insights baseline | PENDING OWNER |

**Analytics checklist:**

| Item | Status |
|---|---|
| A-01 Search Console | COMPLETE |
| A-02 UTM convention | COMPLETE |
| A-03 KPI definitions | COMPLETE |
| A-04 Dashboard | PARTIALLY COMPLETE (templates; sheet not created) |
| A-05 WhatsApp codes | PENDING OWNER |
| A-06 GA4 decision | PENDING OWNER |
| A-07 Measured baseline | PENDING OWNER |
| A-08 Enquiry source logging | PENDING OWNER |

**Not claimed:**

- any ranking, traffic or indexing change;
- 100 % of anything;
- that Google will index the 154 discovered pages.

Google decides indexing. Rankings take time and are not guaranteed.

## 17. Next execution priorities

1. **By 28 Dec (owner):** D-03 Skandagiri (page change via E-10, plus post B-1). Re-check the portal notice first.
2. **By 31 Dec (owner):** D-01 release path (Phase 2 → Sprint A → Sprint B1 Preview) and D-02 Search Console export.
3. **On receipt of the export (Claude):** join it with doc 29 §6, with 0 Unknown left, and revise the hypotheses.
4. **After the Preview passes doc 30 §6 (owner):** promote it. Then request indexing for the 8 P1 URLs, about 10 a day at most.
5. **First week of January (owner → Antigravity):** D-04, D-05, D-06, D-12 → E-04, E-07, E-10, E-13. Antigravity also handles E-02 and E-03 with its remediation.
6. **From 4 Jan (owner):** publish from doc 31 after the fact checks; log each post in `social_log`.
7. **Weekly from 11 Jan (Claude):** a report from doc 32 tabs, with every figure dated and sourced.
8. **Week 8 (owner + Claude):** decide the state-guide scope (D-09) and set outcome targets from 8 weeks of data.
