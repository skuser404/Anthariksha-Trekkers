# 44 — Search Console Indexing Recovery Status

**Date:** 2026-12-24  
**Data Integrity Rule:** Reporting periods are strictly separated. Zero missing CSV exports, URLs, click counts, CTRs, or per-reason totals have been fabricated.

## 1. Exact Search Console Figures by Source & Period

| Source | Exact Period / Date | Indexed | Not Indexed | Per-Reason Counts | Clicks / Impressions | Verification Level |
|---|---|---:|---:|---|---|---|
| **S-1:** `antharikshatrekkers.com-Coverage-2026-12-23.xlsx` (not in repo; cited in `doc 35:17`, `doc 40:13-15`, `templates/weekly_gsc.csv:3`) | Chart runs to **18 Dec 2026**; overlay impressions **13–18 Dec 2026** | **65** | **193** (`258` known) | Discovered – not indexed: **154**; Duplicate, Google chose different canonical: **30**; Alternate page with proper canonical: **5**; Page with redirect: **3**; Blocked by robots.txt: **1**; Crawled – not indexed: **0**; Indexed though blocked: **0** | Impressions (13–18 Dec chart overlay): **123**. Clicks not in export. | Measured (per cited xlsx) |
| **Legacy screenshot baseline** (`doc 21:13-19`, `weekly_gsc.csv:2`) | Start `2026-12-13`; **end date NOT confirmed** | **65** | **193** (`258` known) | Repeats `154 / 0 / 30 / 5 / 3 / 1` | Clicks: **34**. Impressions **conflict** (`182` in doc 21 vs `~240` in CSV/doc 35/doc 40). **CTR cannot be derived.** | Owner-reported, unverified |
| **S-2:** Owner report in 74-hour brief (`doc 35:18`, `doc 40:16`, `weekly_gsc.csv:4`) | **Period NOT stated** | **167** | **94** (`261` known) | **7 reasons reported** (6 named: R1–R5 above + *"Excluded by 'noindex' tag"*; **7th reason UNKNOWN**). **Zero per-reason counts or URL exports in repo.** | Not attached to S-2 | Owner-reported, **no export in repo** |
| **S-3:** GSC Gmail (`doc 35:19`) | **20 Dec 2026 22:46 UTC** | — | — | Validation passed for *"Crawled – currently not indexed"* (`14` pages) | — | Gmail (per doc 35) |
| **S-4:** GSC Gmail (`doc 35:20`) | **24 Dec 2026 02:36 UTC** | — | — | New reason: *"Excluded by 'noindex' tag"* (*"New reasons prevent pages in a sitemap from being indexed"*). **No URLs or counts.** | — | Gmail (per doc 35) |

## 2. Repository CSV Export Check

Recursive scan of all `*.csv`, `*.tsv`, `*.xlsx`, `*.xls` files in the repository confirms **NO real Search Console per-reason URL exports exist in `D:\AT`**. Only empty/header-only templates (`gsc_requests.csv`, `gsc_urls.csv`, `gsc_94_tracker.csv` with 34 expected unconfirmed rows, `weekly_gsc.csv`) exist.

## 3. Audit of `docs/digital-growth/tools/gsc_classify.mjs`

| Line | Observation | Impact |
|---|---|---|
| `60-61, 68-69` | If input CSV lacks a `URL` column (`iu === -1`), `r[iu].trim()` throws `TypeError`. | Minor CLI UX defect; add clear missing-column error message. |
| `84-85` | Parses `<loc>` from `sitemap.xml` directly; does not follow `<sitemapindex>`. | Fine while `< 45,000` URLs (`217` today). |
| `107-108` | Compares trailing-slash-stripped canonical vs URL. | Acceptable for canonical-match checks; keep redirect checks separate. |
| `47` | CSV escaper omits `\r`. | Minor edge case on CRLF cells. |
| `124, 126, 128` | Hardcodes workflow labels (`E-14`, `Sprint B1`, `Antigravity`, `Claude`). | Cosmetic. |

## 4. Exact Export Instructions for the Owner (To Classify All 94 URLs)

1. Open **Google Search Console → Indexing → Pages** for `https://antharikshatrekkers.com/`.
2. Record the **"Last updated"** date at the top of the report (do not mix with 18 Dec).
3. Under **"Why pages aren't indexed"**, click **every reason row** (including the unknown 7th reason and *"Excluded by 'noindex' tag"*).
4. Click **Export → Download CSV** inside each reason view, saving each unzipped folder (`Table.csv` + `Metadata.csv`) into a local directory outside Git (or into `gsc_exports/` before sharing).
5. Run:
   ```powershell
   node docs/digital-growth/tools/gsc_classify.mjs --in <exports-dir> --out docs/digital-growth/gsc_out
   ```
6. Review every classified URL before changing any `noindex`, canonical, or redirect rule.

## 5. Safe Actions Already Taken Without Exports

- Built and verified `217/217` static prerendered pages and `217` sitemap URLs locally (`build:staging` and `build:production` offline).
- Verified `0` `noindex` pages in the static sitemap, `4/4` offline unknown-trek `noindex, follow` protections in headless Chrome.
- Preserved `docs/digital-growth/patches/SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch` (adds DB-only URL sitemap guard + state-guide unknown-slug `noindex` guard) for review and application before next release.
- **94-URL classification status:** **PENDING / BLOCKED ON OWNER CSV EXPORTS.** No indexing outcome is guaranteed.
