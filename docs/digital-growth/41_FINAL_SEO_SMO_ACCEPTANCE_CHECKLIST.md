# 41: Final SEO and SMO acceptance checklist

| | |
|---|---|
| Prepared | 24 Dec 2026 |
| Builds on | doc 30 (SEO checklist T/I/O/C/L items and the release gate §6). This list adds the 74-hour brief's items and the release tests for the new trek page |
| Status labels | **Completed** · **Implemented but not published** · **Awaiting approval** · **Blocked** · **Not started** |
| "Live" | Verified on https://antharikshatrekkers.com on 24 Dec 2026 |

## 1. Technical SEO

| # | Item | Acceptance test | Status | Evidence |
|---|---|---|---|---|
| A-T1 | All sitemap URLs 200, self-canonical, indexable (static) | Crawl: 217/217 pass | **Completed** (live) | doc 35 §3 |
| A-T2 | All sitemap URLs indexable **after JavaScript** | Render: 0 noindex, 0 foreign canonicals | **Completed** (live): 216/216; 1 timed out, then rendered | doc 35 §3 |
| A-T3 | Static title and description = runtime | 0 differences | **Implemented but not published** (B1): 160 differ live | doc 30; doc 35 §3 |
| A-T4 | State pages get static inbound links | Median static inbound > 1 | **Implemented but not published** (B1: 1 → 5) | `test_seo_sprint_b1` built-page check |
| A-T5 | Priority treks linked from the fixed pages | Kudremukh, Netravati and Kyatanamakki in the static trek list | **Implemented but not published** (B1) | `featuredTreks()` |
| A-T6 | `lastmod` on every sitemap URL | 0 missing | **Awaiting approval** (E-08): 39 missing | doc 35 §3 |
| A-T7 | Unknown slugs not indexable | Static **and** rendered noindex, or a 404 | Treks: **Implemented but not published** by Antigravity (`TrekItineraryPage.jsx` guard; main checkout, uncommitted). Destinations and states: **Awaiting approval** (E-14) | §5 R-3 |
| A-T8 | Redirect variants | `http`, `www`, `vercel.app`, trailing slash → 308 to the canonical | **Completed** (live). Antigravity adds trailing-slash variants for two legacy redirects (uncommitted) | doc 35 §5 |
| A-T9 | H2 structure on trek and listing pages | ≥ 1 H2 on each of the 28 pages | **Awaiting approval** (E-20) | doc 35 §3 |
| A-T10 | Structured data only where eligible | No `AggregateRating`; `TravelAgency`, `BreadcrumbList`, `TouristTrip` and `TouristDestination` valid | **Completed** (live) | doc 37 T-7 |
| A-T11 | Page loads when the database is down | Sitemap pages reach `load` in under 15 s with Supabase blocked | **Not started** (E-15): 7 of 14 sampled timed out at 45 s | doc 35 §3 |
| A-T12 | Production RPC 404s fixed | 0 failing Supabase calls on a page load | **Awaiting approval** (E-03; SQL is for the owner to run) | doc 28 |

## 2. Indexing

| # | Item | Acceptance test | Status | Evidence |
|---|---|---|---|---|
| A-I1 | Latest Search Console data obtained, with dates | Performance (28 days) + per-reason exports dated the same day | **Blocked**: owner (D-02). The xlsx of 18 Dec has been read | doc 35 §1–2 |
| A-I2 | All not-indexed URLs classified by Google's reason | Every row in the tracker has reason, should-index, action, agent and validation | **Blocked** on A-I1; the tool and template are ready | `tools/gsc_classify.mjs`, `templates/gsc_94_tracker.csv` |
| A-I3 | "Excluded by noindex (in a sitemap)" explained | Each R6 URL is labelled H-N1 to H-N4 | **Blocked** on A-I1; the live evidence says the sitemap is clean | doc 35 §3.1 |
| A-I4 | Sitemap resubmitted after the release | Sitemaps report: read date after the release | **Not started** (after the release) | doc 35 §6 |
| A-I5 | P0/P1 URLs requested | 9 URLs, ≤ 10 a day, logged in `gsc_requests.csv` | **Not started** (after the release) | doc 35 §5 |
| A-I6 | Claims of indexing success | Only with a Search Console status | **Completed** (rule applied in every doc) | — |

## 3. Content, keywords and trust

| # | Item | Acceptance test | Status | Evidence |
|---|---|---|---|---|
| A-C1 | Keyword clusters, editable | Commercial, destination and additional intents mapped to one URL each; no volumes | **Completed** | doc 36 |
| A-C2 | Seven new guide types briefed | Each has a distinct job, required facts and schema rules | **Completed** (briefs); pages **Awaiting approval** (E-16) | doc 36 §3 |
| A-C3 | Destination audit | Skandagiri, Kyatanamakki, Netravati, Kumara Parvatha, Gokarna phone, swim and cliff claims all have an action | **Completed** (audit); fixes **Awaiting approval** or **Blocked: owner** | doc 36 §4 |
| A-C4 | Skandagiri re-verified | Quoted from the portal with the date | **Completed** (24 Dec): "suspended **on** 01-01-2027" | doc 34 §4 |
| A-C5 | Swim and cliff-jump promises removed | 0 occurrences in the catalogue copy | **Awaiting approval** (C-15) | doc 36 A-6 to A-9 |
| A-C6 | Trust and E-E-A-T | E-1 to E-11 each has an owner and a status | **Completed** (audit) | doc 37 §2 |
| A-C7 | AI search: eligibility only | No promise of selection anywhere | **Completed** | doc 37 §1 |

## 4. Local and SMO

| # | Item | Acceptance test | Status | Evidence |
|---|---|---|---|---|
| A-L1 | GBP: existing profile found or confirmed absent; never a duplicate | Owner check | **Awaiting approval** (D-15) | doc 37 L-1 |
| A-L2 | NAP identical on site, GBP and social | Same name, phone and site | Partly done; Gokarna phone open (D-07) | doc 37 L-3 |
| A-S1 | Profiles for six platforms | Copy ready, within platform limits | **Implemented but not published** | doc 31 §2 |
| A-S2 | 30-day calendar | Every day has a platform, format, pillar, link, UTM, facts dependency and status | **Completed** (plan) | doc 39 |
| A-S3 | Skandagiri post corrected | B-1R replaces B-1 | **Completed** (copy); **Awaiting** the owner's portal check | doc 39 §2 |
| A-S4 | 90-day roadmap | Phases with exit checks | **Completed** | doc 38 §3 |
| A-S5 | Testimonials with consent | Written consent per item | **Completed** (process); none collected | doc 38 §5 |
| A-S6 | Social conversion tracking | Source captured for ≥ 50 % of enquiries | **Awaiting approval** (M-1 to M-3) | doc 38 §6 |
| A-S7 | Monthly dashboard | Template with sources | **Completed** (template) | doc 40 §4 |
| A-S8 | Nothing published, no accounts created, no spend | — | **Completed** (by design) | — |

## 5. Release tests for the next deployment

These run on the **preview deployment** before the owner approves production. Claude can run R-1 to R-4 read-only against a preview URL.

| # | Test | Pass |
|---|---|---|
| R-1 | Render every sitemap URL (`scratchpad/pw/dg34_renderall.mjs`, pointed at the preview) | 0 noindex, 0 foreign canonicals, 1 H1 |
| R-2 | Static vs runtime title and description | 0 differences (after B1) |
| R-3 | **Trek guard:** for every trek in the sitemap, the rendered page has **no** `data-trek-guard` robots tag, including a trek that the database marks hidden or coming soon | 0 sitemap treks carry the guard. A hidden trek must be **out of the sitemap** as well as noindex |
| R-4 | Unknown slugs (`/experiences/x`, `/destinations/x`, `/tamil-nadu/destinations/x`) | noindex in the static **and** rendered HTML |
| R-5 | `npm test` suites of doc 30 §5 + `test_seo_sprint_b1` | All pass |
| R-6 | `npm run scan:secrets` | 0 blocking |

## 6. Merge state (read-only check, 24 Dec ~10:00 IST)

- The SEO stack (Phase 2 → Sprint A → B1) sits on `review/seo-phase-2` (`d778a8e`), three commits ahead of `main` (`0aabbc8`).
- Against Antigravity's **current working tree** in the main checkout, the text changes of the whole stack apply cleanly except for **two files**:
  - `src/modules/design_team/pages/ExperiencesPage.jsx`: Antigravity moved trek detail to a dedicated `TrekItineraryPage`, and Sprint A's trek-SEO change in this file must move with it.
  - `scripts/test_ny27_static_availability.mjs`.
- Antigravity's edits to `scripts/prerender.mjs`, `src/lib/seo.js` and `vercel.json` do **not** conflict.
- Merging is **not** done and needs approval (E-22).

## 7. Update, 24 Dec 2026 afternoon (doc 42)

| # | Change | New status |
|---|---|---|
| §6 merge state | Antigravity has integrated Phase 2 + Sprint A + B1 into main's working tree (Report 82), with trek SEO on `TrekItineraryPage` | E-22 **done by Antigravity** (uncommitted) |
| A-T7 | Unknown **state** slugs: runtime noindex kept, no canonical | **Implemented but not published** (patch E-24, `test_seo_42` T-03) |
| A-T6 | `lastmod`: the 8 state hubs and indexes take their newest item's date in production builds | Partly implemented (T-05); 31 remain undated on purpose |
| A-T9 | Static H2 on the 4 itinerary indexes | Implemented (T-06); rendered trek H2 still E-20 |
| New A-T13 | Sitemap = prerendered pages only (build guard) | **Implemented but not published** (T-04) |
| New R-7 | `node scripts/test_seo_42.mjs dist` passes on the preview build | Add to the release tests |

## 8. Update, 25 Dec 2026 (docs 49–53)

This checklist is superseded for programme acceptance by [53_OWNER_INPUTS_AND_FINAL_SEO_SMO_ACCEPTANCE.md](53_OWNER_INPUTS_AND_FINAL_SEO_SMO_ACCEPTANCE.md) and its requirement-level register, [templates/seo_smo_acceptance_register.csv](templates/seo_smo_acceptance_register.csv). That register shows 39 of 69 requirements verified completed (56.5%) and 0 changes live. The rows above are kept as history.
