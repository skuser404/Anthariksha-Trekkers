# 02 — Master SEO strategy

**Prepared:** 22 December 2026 · **Status:** strategy for approval · Labels as defined in `01_PROJECT_BASELINE.md`

## 1. Strategic position

Anthariksha Trekkers competes in a crowded Bengaluru market (see `09_COMPETITOR_ANALYSIS.md`): national aggregators hold most commercial result slots, media lists hold "treks near Bangalore" lists, clubs and meet-up groups compete on community, and Indiahikes leads on documentation depth.

The defensible position, consistent with the business and with what the site can prove:

> **"The Bengaluru trekking organiser that gets the facts right."** Small guided groups to Western Ghats treks, with current permit, guide and closure information, clear pickup points and honest difficulty grades — written by the people who lead the treks.

Why this position (evidence):
- Karnataka's trekking rules changed repeatedly in 2024–2026: online permits via Aranya Vihaara, certified nature guides mandatory on all official routes, booking windows and anti-resale rules revised July 2026, closures for fire risk (Verified, sources in `05_CONTENT_STRATEGY.md` §6).
- Competing listings disagree with each other and with official notices (Verified in search results 22 Dec 2026). Accurate, dated information is a real differentiator and is what Google's helpful-content and trust guidance rewards.
- The site already has strong technical foundations (SEO_15) but thin and unverified trek content (SEO_09, SEO_15 H6).

## 2. Objectives (business first)

| Objective | Primary measure | Baseline |
|---|---|---|
| Qualified enquiries from organic search | Organic-sourced booking requests per month | **Unknown** — no attribution today (doc 10) |
| Organic visibility for Bengaluru trek queries | Non-brand clicks and impressions (Search Console) | **Unknown** — Search Console not confirmed |
| Brand findability | Brand-query impressions; site appears for "Anthariksha Trekkers" | Not found in one web search (22 Dec 2026) |
| Trust | Published genuine reviews; GBP reviews | 0 published on site; GBP unknown |

Targets are set only after a 4–6 week baseline (doc 14).

## 3. Five strategic pillars

| # | Pillar | What it means here | Detail |
|---|---|---|---|
| 1 | **Measure first** | Search Console + first-party enquiry attribution before any spend or big content push | Docs 10, 14 |
| 2 | **Fix the foundations** | Resolve SEO_15 Critical/High items: brand entity, homepage heading, logo navigation, mobile speed, popup, thin pages, internal links | Doc 03 |
| 3 | **Own Karnataka trek intent from Bengaluru** | Strong trek pages for the 25 catalogue trips, Karnataka region guides, and a new `/guides/` section answering permits, seasons, preparation and safety | Docs 04, 05 |
| 4 | **Be a real local business online** | Verified Google Business Profile, consistent NAP, genuine reviews, community and partner citations | Doc 06 |
| 5 | **Earn authority honestly** | Social content from real trips, digital PR to travel editors, partnerships with homestays and outdoor communities; no bought links | Docs 07, 09 |

## 4. Site architecture decision (adapting the proposed `/treks/` structure)

The brief proposed `/treks/<slug>/` and `/guides/<slug>/`. The site already has indexed-ready trek URLs at **`/experiences/<slug>`** (25 treks, in the sitemap, with breadcrumbs and JSON-LD) and destination guides at **`/destinations/<place-id>`**.

**Recommendation:** keep `/experiences/<slug>` as the trek URL. Do **not** create `/treks/*` duplicates. Reasons: duplicate URLs would split signals; redirects would reset any accumulated signals; the route set is wired into `seoRoutes.js`, the sitemap, prerender, Vercel rewrites and tests.

| Proposed | Adopted | Notes |
|---|---|---|
| `/treks/` | `/experiences` (existing) | Optional label change in navigation to "Treks" — no URL change |
| `/treks/kudremukh/` | `/experiences/kudremukh` (existing) | |
| `/treks/netravati-peak/` | `/experiences/netravati` (existing) | Slug kept |
| `/treks/kodachadri/` | `/experiences/kodachadri` (existing) | |
| `/treks/gokarna/` | `/experiences/gokarna` (existing) | |
| `/guides/` | **New** `/guides` hub | Needs routing, sitemap, prerender and tests (doc 03, Sprint C) |
| `/guides/trekking-preparation/` etc. | **New** `/guides/<slug>` | Content in a static data file first (no database change) |

Destination guides remain at `/destinations/<place-id>`; the place ids (`dst-kudremukh`, `ka-chikkamagaluru`) are not ideal but changing them would need redirects — defer (doc 03 backlog).

## 5. Scope boundaries

- State guides (Tamil Nadu, Kerala, Maharashtra, Andhra Pradesh — 161 URLs) are kept, but **not** a growth priority until the Karnataka core is strong. They should not be expanded further now.
- Manali and Wayanad trips: keep pages; low priority for Bengaluru-local SEO.
- No new pages for trips the business does not run (e.g. day treks that appear in competitor lists) — owner decision first.

## 6. Guardrails

From `CLAUDE.md` and the skills: no fabricated metrics, reviews, ratings, prices or trek facts; schema only for visible, true facts; approval before deployment, publishing or spend; preserve architecture and the five modified files.

## 7. Success definition for the first 90 days

1. Search Console verified, sitemap read, baseline captured (week 1–2).
2. SEO_15 Critical items closed; High items shipped through Preview with approval.
3. All promoted trek pages carry verified, dated permit/closure/guide information.
4. `/guides/` live with the first verified articles.
5. GBP verified and consistent; review requests running for every completed trip.
6. Enquiries attributable by source (at least channel level).

Sources for factual claims are listed in documents 05, 06 and 09.
