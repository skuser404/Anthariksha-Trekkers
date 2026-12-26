# 21: Search Console and indexing analysis

**Date:** 23 December 2026

**Status:**

- **Production side:** verified by crawl.
- **Search Console side:** not retrieved. This session has no Search Console access, so no Search Console figure in this document was measured by Claude.

## 1. Baseline

| Metric | Value | Source | Reporting period |
|---|---|---|---|
| Clicks | 34 | Owner-reported | **Unknown**, to be confirmed |
| Impressions | 182 | Owner-reported | Unknown |
| CTR | not derivable reliably (34/182 = 18.7 % only if both figures cover the same period) | — | — |
| Average position | not provided | — | — |
| Indexed pages | 65 | Owner-reported | Unknown (date of the Page indexing report) |
| Not indexed | 193 | Owner-reported | Unknown |
| Top queries, top pages, countries, devices, sitemap status | **not available** | Needs an export (§4) | — |

**Arithmetic check:** 65 + 193 = 258 URLs known to Google, while the live sitemap lists 217 (23 Dec 2026). So, if both figures come from the same report, Google knows **at least 41 URLs that are not in the sitemap**. Which ones, and why, can only be told from the export. Nothing below assumes what the 193 are.

## 2. Production facts (crawl of the live site, 23 Dec 2026, read-only)

**Method:** fetched `sitemap.xml`, then every listed URL without following redirects. Recorded status, `X-Robots-Tag`, robots meta, canonical, title, description, H1 count and static word count. Then checked every internal link in the static HTML, and a set of known non-sitemap URL patterns.

| Check | Result |
|---|---|
| Sitemap | 200; 217 `<loc>`; 178 `<lastmod>` |
| Status of the 217 URLs | 217 × 200. One fetch failed with a network error and returned 200 on recheck |
| Canonical | 217/217 self-canonical, production host |
| Robots | 0 of the 217 carry noindex (meta or header) |
| H1 | 217/217 have exactly one |
| Titles / descriptions | 0 duplicate titles, 0 duplicate descriptions |
| Internal links in static HTML | 210 unique internal paths; all are sitemap URLs; **0 broken** |
| `robots.txt` | `Allow: /`; disallows the 4 staff portals only; names the sitemap |
| Static text depth | Median 151 words (static HTML, before the app loads). **199 of 217 pages under 300 words**; 106 under 150 |

Static word count by group:

| Group | Pages | Median | Minimum |
|---|---|---|---|
| Fixed pages | 18 | 206 | 186 |
| Trek pages `/experiences/*` | 25 | 257 | 240 |
| Karnataka explorer guides `/destinations/*` | 11 | 324 | 288 |
| Other-state guides (TN, KL, MH, AP) | 161 | 143 | — |

Word counts measure the static HTML only. The app shows more text after it loads, and Google renders JavaScript, but only on its own schedule.

### URL families outside the sitemap (verified responses)

| URL pattern | Live response | Expected Search Console reason | Should it be indexed? |
|---|---|---|---|
| `http://…`, `www.…`, `anthariksha-trekkers.vercel.app` | 308 → `https://antharikshatrekkers.com/` | Page with redirect | No (by design) |
| Trailing slash, e.g. `/experiences/kudremukh/` | 308 → no slash | Page with redirect | No |
| `/refund-policy`, `/campaigns/gokarna-new-year-2027` | 308 → current page | Page with redirect | No |
| Unknown trek `/experiences/<unknown>` | 200 + `noindex, follow` | Excluded by 'noindex' | No |
| Explorer place without a guide, `/destinations/<other>` | 200 + `noindex, follow` | Excluded by 'noindex' | No (by design) |
| Unknown state destination | 200 + `noindex, follow` | Excluded by 'noindex' | No |
| `/login`, `/register`, `/my-bookings`, `/wishlist`, `/search`, `/review`, `/unsubscribe`, `/account/privacy`, `/verify-certificate` | 200 + `X-Robots-Tag: noindex, nofollow` | Excluded by 'noindex' | No |
| `/control-room` and other staff portals | Disallowed in `robots.txt` (also noindex) | Blocked by robots.txt, or Indexed though blocked | No |
| Query variants: `/destinations?place=…`, `/experiences?filter=…` | 200, canonical to the clean URL | Alternate page with proper canonical tag | No |
| Unknown paths, e.g. `/treks/kudremukh` | 404 + noindex | Not found (404) | No |

All of these are legitimate exclusions if they appear in the report. They should be recorded, not "fixed".

## 3. Classification framework (applied once the export is available)

| Class | Rule | Action |
|---|---|---|
| Indexable and important | In the sitemap, 200, self-canonical, no noindex | Fix the cause of non-indexing (content, links), then request indexing (max ~10/day, priority pages only) |
| Duplicate / canonicalised elsewhere | "Alternate page with proper canonical" or "Duplicate, Google chose different canonical" | Accept if the canonical is ours; investigate if Google picked another URL |
| Redirected | "Page with redirect" | Accept |
| Retired | 404 for a page that once existed | Accept, or 308 if a replacement exists (needs Antigravity: `vercel.json`) |
| Noindex by design | Families in §2 | Accept |
| Crawled / Discovered – currently not indexed | Sitemap URL Google chose not to index yet | Quality and internal links. Decide whether the page earns a place (see §5) |
| Blocked by robots | Staff portals | Accept |
| Soft 404 | 200 but thin or "not found" content | Investigate; likely unknown slugs if Google ignored noindex |
| Server or rendering error | 5xx, timeout | Investigate immediately |
| Unknown | Anything else | Inspect with URL Inspection |

## 4. Export procedure (owner, about 20 minutes; no credentials leave Search Console)

1. **Property:** Search Console → choose the **Domain** property `antharikshatrekkers.com` (or the URL-prefix `https://antharikshatrekkers.com/`). Write down which one.
2. **Performance → Search results:** set the date range to **Last 3 months** and note the exact dates shown. Then Export → Download CSV. That gives Queries, Pages, Countries, Devices and Dates.
3. **Indexing → Pages:** note the date of the report. Open each "Why pages aren't indexed" row → Export → CSV, one file per reason. Export the indexed list too ("View data about indexed pages").
4. **Indexing → Sitemaps:** screenshot the status, last read date and discovered URLs.
5. **URL Inspection, live test** for: `/`, `/experiences`, `/experiences/kudremukh`, `/experiences/netravati`, `/experiences/kyatanamakki`, `/experiences/kumara-parvatha`, `/destinations/dst-kudremukh`, `/tamil-nadu`. Screenshot "Page indexing" and "Crawled as".
6. Put the files in a folder outside the repository and tell Claude the path. They contain no customer data.

**Joining step (Claude, after receipt):** every exported URL is classified by the rules in §3. Sitemap membership comes from the live `sitemap.xml`; the response from a re-fetch. The result is a table with one row per URL (class, reason, action) and the counts per class. Target: **0 URLs left as "Unknown", and 0 fixable defects left open**.

## 5. Working hypotheses (to test with the export; not conclusions)

| # | Hypothesis | Test |
|---|---|---|
| H1 | Many of the 161 other-state guide pages (median 143 static words; outside the Karnataka core offer) are "Crawled/Discovered – currently not indexed" | Count those URLs in the export by prefix |
| H2 | Part of the 193 are the by-design families in §2 (redirect hosts, customer pages, unknown slugs) | Count by reason |
| H3 | The 41+ non-sitemap URLs include old URLs from earlier site versions | Compare against §2 patterns; check the "Last crawled" dates |

If H1 holds, the owner chooses between (a) improving the state guides, (b) keeping them but taking them out of the sitemap and linking them less (narrowing to Karnataka), or (c) leaving them as they are. This is a business decision for the owner, taken after the export. Removing or noindexing pages is never done without approval.

## 6. Recurring measurement

| When | What | Who |
|---|---|---|
| Weekly (Monday) | Clicks, impressions, CTR, position for the last 7 days versus the previous 7. Top 20 queries and pages. New indexing errors | Owner exports, Claude reports |
| Monthly | Page indexing counts by class (§3). Sitemap status. Core Web Vitals report | Claude |
| After each release | URL Inspection of `/` and two trek pages. Sitemap re-read | Claude |

Every figure is reported with its date range and the source "Search Console, <property>".

## 7. Defects found

None on the production side: 0 broken links, 0 wrong canonicals, 0 unintended noindex, 0 duplicate titles. The known code-level issue (unknown trek slugs losing noindex after the app loads) is fixed on `review/seo-sprint-a`, which is not live (doc 17). Content depth (§2) is a quality question, not a defect.
