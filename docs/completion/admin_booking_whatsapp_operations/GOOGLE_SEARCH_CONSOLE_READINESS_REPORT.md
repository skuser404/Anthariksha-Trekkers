# Google Search Console readiness report

Date: 2026-12-15. Site: `https://antharikshatrekkers.com`.
Gemini's report with the same name: `docs/enterprise/GOOGLE_SEARCH_CONSOLE_READINESS_REPORT.md`. Earlier SEO work: `docs/enterprise/84_SITEMAP_AND_SEO_REPORT.md`, `88_CATALOGUE_LIFECYCLE_AND_SEO_INDEXING_REPORT.md`.

**I have not accessed the owner's Search Console account and cannot see what Google has indexed.** Everything below comes from the code and from anonymous, read-only requests to the public site made today.

## 1. Status

| Category | Items |
|---|---|
| Implemented locally | Sitemap generator with automatic split into a sitemap index above 45,000 URLs (this brief); earlier, uncommitted: real 404s for unknown URLs, permanent redirects from the `vercel.app` host and trailing slashes, `noindex` headers for customer pages instead of robots.txt blocks, hidden and Coming Soon trips left out of the sitemap |
| Existing functionality preserved | All public URLs, canonical links (`SeoManager.jsx`), `hreflang="en-IN"`, breadcrumb data, the TravelAgency data in `index.html` |
| Migration prepared but not executed | — (no SQL) |
| Configuration missing | A Search Console property and its verification (owner) |
| Owner approval required | Deploying the SEO fixes in §3; adding the property; submitting the sitemap |
| Deferred for QA | URL Inspection of the priority pages after deployment |
| Deferred for production | The deployment itself |

## 2. What the live site shows today (anonymous checks, 2026-12-15)

| Request | Result | Meaning |
|---|---|---|
| `https://antharikshatrekkers.com/` | 200 | OK |
| `https://www.…` and `http://…` | 308 → `https://antharikshatrekkers.com/` | OK: one host |
| `https://antharikshatrekkers.in/` | no response | The alias domain does not resolve. `seoRoutes.js` lists it as an alias. |
| `https://anthariksha-trekkers.vercel.app/experiences/gokarna` | **200** | Duplicate host still served. The redirect is fixed locally, **not deployed**. |
| `https://antharikshatrekkers.com/no-such-page` | **200** | Unknown pages still answer 200 (soft 404). Fixed locally, **not deployed**. |
| `https://antharikshatrekkers.com/my-bookings` | 200, no `X-Robots-Tag` | Live robots.txt still blocks customer pages. Search Console can then report "Indexed, though blocked by robots.txt". Fixed locally, **not deployed**. |
| `/sitemap.xml` | 200, 247 URLs, 178 with `lastmod` | The local build has 250: it adds `/booking-policy`, `/homestays`, `/new-year-gokarna-2027` |
| `/robots.txt` | 200, names the sitemap | OK |

## 3. Before adding the property — deploy the pending SEO fixes

If the property is added before these are deployed, its first reports will show problems that are already fixed in the code:

1. Unknown URLs return 404 → no "Soft 404".
2. The `vercel.app` host redirects → no "Duplicate, Google chose different canonical".
3. Customer pages send `noindex` and are no longer blocked in robots.txt → no "Indexed, though blocked by robots.txt".
4. The new sitemap with 250 URLs.

These are in the uncommitted working tree (reports 84 and 88) and need the owner's approval to commit and deploy. Run `npm run test:seo` first; it passed 16/16 today.

## 4. Owner steps in Search Console

1. Open <https://search.google.com/search-console> with the business Google account.
2. **Add property → Domain** → `antharikshatrekkers.com`. A Domain property covers `www`, `http` and `https` together.
3. **Verify** with the DNS TXT record Google shows, added at the domain registrar. The record is public and is not a secret. No token is stored in this repository; none was invented.
   - If DNS access is not possible, use the URL-prefix property `https://antharikshatrekkers.com/` with the HTML-tag method. The `<meta name="google-site-verification" …>` tag would then be added to `index.html` in a reviewed commit.
4. **Sitemaps** → submit `https://antharikshatrekkers.com/sitemap.xml`. It is also listed in robots.txt.
5. **URL Inspection** → test the live URL of the priority pages, then **Request indexing**:
   - `/experiences/gokarna`
   - `/new-year-gokarna-2027`
   - `/experiences/kudremukh`
   - `/experiences/netravati`
6. **Settings → Users**: add a second owner from the business, so that access does not depend on one person.
7. Optional: Bing Webmaster Tools can import the property from Search Console.

## 5. What to expect, honestly

- Submitting a sitemap tells Google the URLs exist. **It does not mean they will be indexed**, or when. "Discovered – currently not indexed" and "Crawled – currently not indexed" are normal for a new or small site.
- Customer and staff pages should appear under "Excluded by noindex". That is intended.
- Core Web Vitals and query data appear only after enough real traffic.

## 6. Gaps found (recommendations, not done)

| Gap | Effect | Suggested fix |
|---|---|---|
| Every page has the same meta description (`index.html`). `SeoManager.jsx` sets canonical, robots and breadcrumbs, but not the description. Titles are set in the browser (`usePageTitle`). | Google may write its own snippets; the first HTML of every page looks the same | Set a page-specific description in `SeoManager` from the trip, destination or guide data. Shared file: agree with Gemini first. |
| The site is a single-page app. Content appears only after JavaScript runs. | Google renders JavaScript, but later and with less certainty than plain HTML | Check with URL Inspection → "View crawled page". If content is missing, pre-render the priority pages at build time. |
| Trip pages have no trip-level structured data | No rich results | Add structured data only from real catalogue data: no invented prices, ratings or reviews |
| `BUSINESS_IDENTITY.websiteUrl` in `complianceConfig.js` and the "My Bookings" link in `src/lib/groupTemplates.js` use the `vercel.app` host | Links to the duplicate host | Use `https://antharikshatrekkers.com` (frontend files) |
| Alias domain `antharikshatrekkers.in` does not resolve | — | If the owner holds it, point it at Vercel and redirect it to `.com`. Otherwise remove it from `ALTERNATE_ORIGINS`. |
| Future `/verify-ticket` page (step 70 QR) | Must never be indexed | Add to `PRIVATE_PATH_PREFIXES` and the noindex headers when the route is built; `npm run test:seo` fails until it is classified |
