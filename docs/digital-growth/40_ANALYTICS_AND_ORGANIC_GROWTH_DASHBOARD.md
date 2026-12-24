# 40: Analytics and organic growth dashboard

| | |
|---|---|
| Prepared | 24 Dec 2026 |
| Builds on | doc 32 (KPI definitions §3, dashboard tabs §4, analyses §5, reporting states §6) and doc 25 (UTMs and the analytics gates). **Both still apply.** This document adds the verified baseline, the conversion measurement plan and the monthly view |
| Tracking | **No new scripts, and no change to consent or the CSP.** Anything that would need one is listed as a decision in §5 |

## 1. Baseline, corrected with the export

| Metric | Value | Period | Source | Confidence |
|---|---|---|---|---|
| Indexed | **65** | Chart ends 18 Dec 2026 | Coverage export (xlsx, saved 23 Dec) | **Measured** (from the owner's file) |
| Not indexed | **193**: Discovered 154, Duplicate (Google canonical) 30, Alternate canonical 5, Redirect 3, Blocked by robots 1 | Same | Same | Measured |
| Impressions (Page indexing chart overlay) | **123**: 4, 11, 37, 22, 18 and 31 a day | 13–18 Dec 2026 | Same | Measured |
| Indexed / not indexed (latest) | 167 / 94, with 7 reasons | **Period not stated** | Owner report | Owner-reported |
| Clicks | 34 | Not stated | Owner report | Owner-reported |
| Impressions (Performance) | about 240 | Not stated | Owner report | Owner-reported |
| CTR | **Not derived**: the clicks and impressions periods are unknown | — | — | — |
| Sitemap URLs / technically indexable | 217 / 217 (static and rendered) | 24 Dec 2026 | Live crawl and render | Measured |

These rows are now in [templates/weekly_gsc.csv](templates/weekly_gsc.csv). The owner's original row is kept.

**The first real baseline** is the Performance report for the last 28 days, exported with dates, plus the Page indexing per-reason exports (doc 35 §2). Ask for both on the same day.

## 2. Weekly dashboard (doc 32 §4, unchanged), with two additions

| Tab | Change | Why |
|---|---|---|
| `weekly_gsc` | Put the count of the new reason **Excluded by 'noindex' tag** in the notes column until it is clear whether the reason stays. If it does, add a column | Started 24 Dec |
| `gsc_94_tracker` (**new**) | The output of [tools/gsc_classify.mjs](tools/gsc_classify.mjs), one row per not-indexed URL | Replaces the hand-built `gsc_urls` for each export |

## 3. Organic growth KPIs (adds to doc 32 §3)

| KPI | Definition | Source | Cadence | How it is judged |
|---|---|---|---|---|
| Indexed share of the sitemap | Indexed sitemap URLs ÷ sitemap URLs | Page indexing, filtered to the sitemap | Weekly | Trend; Google's decision is never promised |
| Not-indexed URLs that should be indexed | Rows with "Should be indexed = Yes" in the tracker | `gsc_94_tracker` | Weekly | Falling; every row has an action and an owner |
| Non-branded click share | Clicks on queries without the brand terms ÷ all clicks | Performance → Queries | Monthly | Rising = discovery growth |
| Priority destination impressions | Impressions on queries containing Kudremukh, Netravati or Kyatanamakki | Performance → Queries (regex filter) | Weekly | Trend per destination |
| Guide pages' first impressions | Days from publication to first impressions for each new `/guides/*` page | Performance → Pages | Per page | Information only |
| Bing indexed pages | Pages indexed in Bing | Bing Webmaster Tools (once D-26 is approved) | Monthly | Trend |

## 4. Monthly view (organic + social + local)

One page, from the first Monday of each month. Each number shows its source and period.

| Block | Metrics | Source |
|---|---|---|
| Search | Clicks, impressions, CTR, average position (28 days vs the previous 28); top 10 queries and pages; striking-distance list (positions 5–20) | Search Console |
| Indexing | Indexed vs not indexed; counts per reason; "should index" rows open | Page indexing + tracker |
| Local | GBP: searches (direct vs discovery), calls, website clicks, direction requests; number of reviews and the average, **as GBP shows them** | GBP Insights (owner export) |
| Social | Per platform: followers at month end, posts, reach, saves, shares, profile visits, link clicks | Instagram Insights, Meta Business Suite, YouTube Studio, LinkedIn page analytics |
| Enquiries | Enquiries by source (WhatsApp code and "How did you hear?"), qualified enquiries, confirmed bookings | First-party, from the Supabase aggregates (counts only) |
| Changes | Releases, new pages, profile changes, posts | Release log + `social_log` |

**Privacy:** only counts leave Supabase. No names, phone numbers or messages appear in any dashboard.

## 5. Conversion measurement plan

| Step | What | Needs | Owner of the decision | Status |
|---|---|---|---|---|
| C-1 | WhatsApp source codes in every social and GBP link (doc 38 §6 M-2) | Links only | Owner (D-16) | Awaiting approval |
| C-2 | "How did you hear about us?" on the enquiry and booking forms (M-1) | Form field + column; **booking-flow change by Antigravity after its current fixes** | Owner + Antigravity (E-21) | Awaiting approval |
| C-3 | Keep `utm_*` from the landing URL in `sessionStorage` and save it with the enquiry (M-3) | Code change + privacy-policy wording | Owner + Antigravity (E-21) | Awaiting approval |
| C-4 | Site analytics (GA4 or an equivalent) | Consent categories, a CSP change and a privacy-policy update: the doc 25 §4 gates. **Not recommended before C-1 to C-3 run for 8 weeks** | Owner (D-17) | Awaiting decision |
| C-5 | Search Console ↔ enquiry join | Monthly: organic landing-page clicks vs enquiries tagged "Google search" | Claude, from the tabs | Not started (needs C-1/C-2 data) |

## 6. Reporting rules

- The states in doc 32 §6 stay separate: **completed / published / recrawl pending / indexing decision pending / performance change measured**.
- Compare equal periods only (7 vs 7 days, 28 vs 28 days), with dates.
- Never report a forecast as a result. With no measured volumes, no traffic forecasts are made.

## 7. Status

| Item | Status |
|---|---|
| Baseline from the export | **Completed** (§1; template rows added) |
| Per-reason classification tool | **Completed** (tested on a synthetic export) |
| Weekly and monthly dashboard spec | **Completed** (doc 32 §4 + §4 here) |
| Google Sheet created | **Not started, by design**: it writes to the owner's Drive; the owner creates it from the CSV templates, or approves Claude creating it |
| Conversion measurement C-1 to C-3 | **Awaiting approval** |
| Site analytics C-4 | **Awaiting decision** (D-17) |
