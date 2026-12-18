# Sitemap and indexing audit

Date: 2026-12-15. Files: `scripts/sitemap.mjs`, `scripts/sitemapPlugin.mjs`, `src/config/seoRoutes.js`, `public/robots.txt`, `vercel.json`, `scripts/test_seo_sitemap.mjs`.
Gemini's report with the same name: `docs/enterprise/SITEMAP_AND_INDEXING_AUDIT.md`.

**This audit says what the sitemap contains. It cannot say what Google has indexed.** Only the owner's Search Console shows that, and I have no access to it. Submitting a URL in a sitemap does not mean Google will index it.

## 1. Status

| Category | Items |
|---|---|
| Implemented locally | **This brief:** automatic split into `sitemap-1.xml … sitemap-N.xml` plus a sitemap index when there are more than 45,000 URLs (the protocol limit is 50,000), with a test. **Earlier, uncommitted (report 88):** hidden and Coming Soon trips are left out; customer pages get `noindex` instead of robots.txt blocks; real 404s; host and trailing-slash redirects. |
| Existing functionality preserved | Every URL in the live sitemap is still in the new one. `/sitemap.xml` stays the single address to submit. |
| Migration prepared but not executed | — |
| Configuration missing | — |
| Owner approval required | Committing and deploying the sitemap and SEO changes |
| Deferred for QA | Checking the deployed sitemap and headers on the live site |
| Deferred for production | Deployment |

## 2. How the sitemap is made

- Written to `dist/sitemap.xml` at the end of every build by the Vite plugin.
- **Sources:**
  - the static catalogue in the code;
  - plus the production database, read with the public (anon) key for published trips, hidden trips, state destinations and itineraries.
  - If the database cannot be reached, the build uses the static catalogue and prints a warning. It does not fail silently.
- **Inclusion rules** (one list, `src/config/seoRoutes.js`, shared with the canonical links):
  - only public pages, at their canonical URL on `https://antharikshatrekkers.com`;
  - trips only when active, published, not hidden and **not Coming Soon**;
  - explorer places only when they hold at least one listed trip;
  - never: staff portals, login, account, bookings, wishlist, search, unsubscribe.
- `lastmod` comes only from a real database `updated_at`. Pages without one have no `lastmod`; no date is made up.
- **Checks during the build:** every URL must be on the production host, the home page must be first, and slugs must match a safe pattern. A failed check stops the build.

## 3. Contents

| Section | Live (deployed 5387d89) | Local build (today) |
|---|---|---|
| Fixed pages | 17 | 20 (adds `/booking-policy`, `/homestays`, `/new-year-gokarna-2027`) |
| Trip pages `/experiences/…` | 25 | 25 |
| Explorer places `/destinations/…` | 44 | 44 |
| State guides and itinerary lists | 8 | 8 |
| State destinations | 124 | 124 |
| State itineraries | 29 | 29 |
| **Total** | **247** (178 with `lastmod`) | **250** (178 with `lastmod`) |

The local fixed-page count is from the generator. The live per-section counts are taken from the local counts minus the three new pages, because the live file is otherwise identical: a URL-by-URL comparison found exactly those three differences.

**Priority products are listed in both:**
- `/experiences/gokarna`
- `/new-year-gokarna-2027` (local build)
- `/experiences/kudremukh`
- `/experiences/netravati`
- their explorer places

## 4. Indexing signals (local code vs live)

| Signal | Local code | Live today |
|---|---|---|
| Canonical link per page | Yes (`SeoManager.jsx`) | Yes |
| Unknown URL | 404 | 200 (soft 404) |
| `vercel.app` host | 308 → `.com` | 200 (duplicate) |
| Customer pages | Crawlable, `X-Robots-Tag: noindex` | Blocked in robots.txt, no header |
| Staff portals | Blocked in robots.txt and `noindex` | Blocked in robots.txt |
| Trailing slash | 308 to the no-slash URL | — |

## 5. Large catalogues (this brief)

- **The rule.** The sitemap protocol allows 50,000 URLs or 50 MB per file. `writeSitemap` now splits the URLs into files of at most 45,000 when the total is larger. It writes them as `sitemap-1.xml`, `sitemap-2.xml`, …, and makes `sitemap.xml` a **sitemap index** listing them. The address to submit stays `/sitemap.xml`.
- **Today.** With 250 URLs nothing changes: one plain sitemap.
- **Test.** "large catalogues: sitemap.xml becomes a sitemap index over numbered files; small ones stay one file" in `scripts/test_seo_sitemap.mjs` checks:
  - the limit (45,000) and that today's catalogue fits one file;
  - the number of URLs in each part, the part names and the index entries;
  - that every URL is in exactly one part.

  It counts URLs, not bytes. At about 120 bytes per entry, 45,000 URLs is roughly 5 MB, well under the 50 MB limit.

## 6. Checks run

| Check | Result |
|---|---|
| `npm run test:seo` (16 tests: route classification against the router, sitemap content, robots, headers, redirects, the split) | 16/16 |
| URL-by-URL comparison, live sitemap vs local build | Only the 3 new pages differ |
| Anonymous HEAD requests to the live site | See the Search Console report §2 |

## 7. How the owner can check indexing (after deployment)

1. In Search Console, open **Sitemaps** and check that the status is "Success" and the discovered URL count is 250.
2. Open **Pages** (indexing report) and read the reasons for pages that are not indexed. "Excluded by noindex" is expected for customer pages.
3. Use **URL Inspection** on the four priority pages.
4. Re-check after two to four weeks. Indexing takes time and is Google's decision.
