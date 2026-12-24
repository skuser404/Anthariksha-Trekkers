# 32: Digital growth analytics and KPI dashboard

**Date:** 24 December 2026
**Builds on:** doc 25 (UTM convention, attribution model, analytics gates), doc 14 (original KPI framework), doc 21 §6 (measurement cadence).

## 1. What is measured today (verified)

| Capability | State | Evidence |
|---|---|---|
| Google Search Console | **Live.** Domain property `antharikshatrekkers.com`, verified about 12 Dec 2026; impressions from 13 Dec 2026 | Search Console e-mails in the owner's Gmail (read 24 Dec 2026) |
| Site analytics (GA4, GTM, pixels) | **None installed.** The CSP allows scripts from `'self'` only | `CLAUDE.md` §2; doc 25 §1 (verified 23 Dec 2026) |
| UTM convention | Defined, not yet in use | doc 25 §2 |
| WhatsApp source codes | Proposed; awaiting D-16 | doc 19 §2 |
| Enquiry and booking counts | In Supabase (first-party). Only aggregates may be reported; no customer data leaves Supabase | `CLAUDE.md` §4 |
| Instagram Insights | Available to the owner in the app; not shared yet | — |

**Recommendation (D-17):** for the first 8 weeks, use Search Console, Instagram Insights and first-party weekly enquiry counts. Don't add GA4 or GTM until the doc 25 §4 gates are met: consent banner categories, a CSP change, a Subprocessor Register entry and a privacy-policy update, all owner-approved. **No second analytics system is added.**

## 2. Baseline (historical reference; to be confirmed)

| Metric | Value | Period | Source | Confidence |
|---|---|---|---|---|
| Organic clicks | 34 | 13 Dec 2026 to the report date (at most 11 days) | Owner screenshot | Owner-reported; date range to be confirmed |
| Organic impressions | about 240 (an earlier owner figure was 182, doc 21) | Same | Owner screenshot | Owner-reported |
| CTR | **Not derived.** 34 / 240 ≈ 14 % only if both figures cover the same dates | — | — | — |
| Average position | Not provided | — | — | — |
| Indexed pages | 65 | Report date not shown | Owner screenshot | Owner-reported |
| Not indexed | 193 (154 discovered, 30 duplicate–Google canonical, 5 alternate canonical, 3 redirect, 1 robots) | Same | Owner screenshot | Owner-reported |
| Sitemap URLs | 217 | 24 Dec 2026 | Live `sitemap.xml` | Measured |
| Eligible indexable URLs | 217 (all sitemap URLs pass T-01 to T-07) | 24 Dec 2026 | Live crawl | Measured |
| Social reach, followers, profile visits | **Not measured** | — | Instagram Insights export needed | — |
| Enquiries and bookings by source | **Not measured** by source (no codes yet) | — | D-16 | — |

**The first proper baseline is the four weeks after D-02:** Performance export, last 28 days. Earlier figures are historical reference only.

## 3. KPI definitions

| KPI | Definition | Source | Cadence | Target policy |
|---|---|---|---|---|
| Organic clicks | Clicks, Search results, web, all countries; Domain property | Search Console Performance | Weekly (Mon–Sun) | Outcome target set **after** 4 weeks of baseline. Reported against the previous 4 weeks, never as a promise |
| Organic impressions | Same, impressions | Same | Weekly | Same |
| CTR | Clicks ÷ impressions for the same dates and filters | Same | Weekly | Watch the pages with ≥ 100 impressions and CTR below the site median: snippet work (title and description) |
| Average position | Search Console average position, by query and by page | Same | Weekly | Track the queries in positions 5–20 (the opportunity list, §5) |
| Indexed eligible URLs | Indexed sitemap URLs ÷ 217 | Page indexing report + sitemap | Weekly | **Process target:** every eligible URL technically indexable (already 217/217). Google's decision is tracked, not promised |
| Unexplained exclusions | URLs whose reason has no class in doc 21 §3 | doc 29 join | Weekly | **0** |
| P1 pages submitted | P1 URLs requested in URL Inspection within 7 days of a release that changed them | `gsc_requests` | Per release | **100 %** (8 URLs, doc 29) |
| Organic landing-page clicks | Clicks per page for the 8 P1 pages | Search Console, Pages | Weekly | Trend only |
| Qualified enquiries | Enquiries with a trek and a date, by source code | First-party log (D-16) | Weekly | Trend; then cost per enquiry if ads start |
| Social reach and engagement | Reach, saves, shares, profile visits, link clicks | Instagram Insights | Weekly | Baseline for 4 weeks (doc 24 §5) |
| Website visits from social | Link clicks (Instagram) | Instagram Insights | Weekly | — |
| Enquiry-to-booking rate | Confirmed bookings ÷ qualified enquiries, same weeks | Supabase aggregates | Monthly | Trend |

## 4. Dashboard specification

**Form:** one Google Sheet owned by the owner. Claude has not created it, because that writes to the owner's Drive. The tab templates are in `docs/digital-growth/templates/` as CSV files with headers only; the baseline row in `weekly_gsc.csv` is marked owner-reported.

| Tab (CSV) | One row per | Filled by | Feeds |
|---|---|---|---|
| `weekly_gsc` | Week | Owner pastes the Search Console totals and the Page indexing counts | Chart 1 (clicks and impressions, 12 weeks); chart 2 (indexed vs not indexed) |
| `gsc_urls` | URL | Owner pastes the reason exports; Claude classifies them (doc 29 §5) | Count by class; Unknown = 0 check |
| `gsc_requests` | Indexing request | Owner (in URL Inspection) | P1-submitted KPI; decision tracking |
| `social_log` | Published item | Owner | Creative performance join |
| `social_weekly` | Week × platform | Owner (Insights) | Chart 3 (reach and link clicks) |
| `enquiries` | Week × source code | Staff, from the enquiry log (counts only) | Chart 4 (enquiries by source) |

**Weekly one-page report** (Claude drafts it from the tabs):

1. Four headline numbers with dates: clicks, impressions, CTR and indexed eligible URLs, each against the previous week.
2. Indexing changes by class.
3. The top 10 queries and pages.
4. Positions 5–20 opportunities.
5. Social: the 3 best items by saves, then shares.
6. Enquiries by source.
7. What changed on the site that week (release log).

Every number carries "Source, property or account, date range".

## 5. Search performance analysis (to run on the first export)

| Analysis | Method | Output |
|---|---|---|
| Branded vs non-branded | Queries containing "anthariksha" / "antariksha" / "antharikshatrekkers" vs the rest | Share of clicks that are non-branded (growth signal) |
| High impressions, low CTR | Queries and pages with ≥ 50 impressions and CTR below the site median | Snippet rewrites (title and description) |
| Striking distance | Queries in positions 5–20 with ≥ 20 impressions | Content and internal-link work for the matching page |
| Pages with impressions and 0 clicks | — | Check search intent against the page |
| Destination queries | Queries containing Kudremukh, Netravati, Kyatanamakki and the other treks | Priority destination tracking (doc 28 §5) |
| Device split | Mobile vs desktop clicks and CTR | Mobile UX priorities |

**No search volumes are used.** None are available without a keyword tool. Priorities come from Search Console impressions once they exist.

## 6. Reporting states (always kept separate)

| State | Meaning | Example |
|---|---|---|
| Work completed | Code or content done and tested | Sprint B1 on the branch |
| Work published | Live on the site or posted on the account | — |
| Recrawl pending | Live, but Google has not re-crawled it yet | URL Inspection "last crawl" date before the release |
| Indexing decision pending | Crawled, decision not reported yet | "Discovered" or "Crawled – currently not indexed" |
| Performance change measured | A change in a KPI between two equal periods, with dates | "Clicks +x vs the previous 4 weeks (Search Console, dd–dd)" |
