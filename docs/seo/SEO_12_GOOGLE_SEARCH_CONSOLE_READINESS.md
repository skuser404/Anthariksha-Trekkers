# SEO 12: Google Search Console readiness

Date: 21 December 2026. This is for the site owner and replaces the order of work in [SEO_07](SEO_07_SEARCH_CONSOLE_SETUP_GUIDE.md).

**Not connected yet.** Nothing in this document has been run against Google. We have not seen Search Console, so we cannot say which pages are indexed.

## What is ready

| Item | State | How it was checked |
|---|---|---|
| Sitemap at `/sitemap.xml` | Ready, 217 addresses | Read from the live site |
| `robots.txt` names the sitemap and allows public pages | Ready | Read from the live site |
| Listed pages answer 200 with one correct canonical | Ready, 217 of 217 | Live site and local build |
| Private pages send noindex | Ready | Live response headers |
| Unknown addresses answer 404 | Ready | Live site |
| Domain verified with Google | **Owner action** | Needs your Google account and DNS login |
| Google Analytics 4 | **Not installed** | No analytics code in the site |

## 1. Add the domain property

1. Open [Search Console](https://search.google.com/search-console), then **Add property**, then **Domain**.
2. Enter `antharikshatrekkers.com`. This covers `www`, `http` and `https`.
3. Copy the TXT value Google shows.
4. Where your domain's DNS is managed, add a record:

| Field | Value |
|---|---|
| Type | TXT |
| Name or host | `@` (some providers want it left empty) |
| Value | The full `google-site-verification=...` text |
| TTL | Default |

5. Wait, then select **Verify**. It can take minutes or up to a day or two.

Keep existing TXT records, because email may depend on them. Leave the new record in place after verification; removing it removes your access. Do not put the value in the website code.

If you also own `antharikshatrekkers.in`, add it as a second property so you can see whether Google still lists it.

## 2. Submit the sitemap

Open **Sitemaps**, enter `sitemap.xml`, and submit. Expect "Success" and about 217 discovered pages. The number changes when treks are added or hidden.

"Success" means Google read the list. It does not mean any page is indexed.

## 3. Inspect these addresses

Use **URL Inspection**, then **Test live URL**.

| Address | Expected |
|---|---|
| `/` | Can be indexed; Google-selected canonical is the homepage |
| `/experiences/kudremukh` | Can be indexed |
| `/destinations/dst-kudremukh` | Can be indexed; the guide text appears in the tested HTML |
| `/destinations/ka-chikkamagaluru` | Can be indexed |
| `/tamil-nadu/destinations/shore-temple-mahabalipuram` | Can be indexed |
| `/destinations/dst-tadiandamol` | Excluded by noindex, on purpose |
| `/login` | Excluded by noindex, on purpose |
| `/no-such-page` | Not found (404) |

Request indexing for the homepage, the 11 guides and your five most important treks. Requests are limited each day and do not guarantee indexing.

## 4. How to tell that a page is indexed

Only this counts: URL Inspection says **"URL is on Google"**. A page that opens in a browser, returns 200 or sits in the sitemap may still not be indexed. A `site:` search is only a rough hint.

## 5. Read the Page indexing report

Check it weekly for two months, then monthly. Filter by the submitted sitemap first, because those are the pages you want.

| Reason shown | Meaning here | Action |
|---|---|---|
| Excluded by "noindex" | Expected for 33 place pages, sign-in and account pages | None, unless the page is in the sitemap |
| Discovered, currently not indexed | Google knows the page but has not visited | Wait four weeks, then add internal links |
| Crawled, currently not indexed | Google visited and chose not to list it | Improve the page. Most likely for short state-guide pages |
| Duplicate, Google chose different canonical | Two pages look the same | Compare them and report to the developer |
| Page with redirect | Expected for `/refund-policy` and old addresses | None |
| Soft 404 | The page looks empty to Google | Report to the developer with the address |
| Not found (404) | A deleted or mistyped address | Redirect it only if a real replacement exists |
| Server error (5xx) | The site failed to answer | Report at once |
| Indexed, though blocked by robots.txt | A staff address was linked somewhere | Report to the developer |

After a fix, use **Validate fix** once. It can take two weeks or more.

Expect some state-guide pages to stay out at first. The middle page in the static HTML has about 150 words, which is short.

## 6. Core Web Vitals

This report uses real Chrome visitors over 28 days and stays empty until enough people visit. Google's "good" limits, at the 75th percentile of visits:

| Measure | Good |
|---|---|
| Largest Contentful Paint (LCP) | 2.5 s or less |
| Interaction to Next Paint (INP) | 200 ms or less |
| Cumulative Layout Shift (CLS) | 0.1 or less |

The figures in [SEO_10](SEO_10_PERFORMANCE_OPTIMIZATION.md) are laboratory tests on one computer. They do not show a pass or a fail here.

## 7. Google Analytics 4

GA4 is not installed, and the cookie and privacy pages describe the site without it. Search Console needs no tracking script, so start with that.

If you decide to add GA4, check all of this before it goes live:

1. The cookie policy, privacy policy and subprocessor page name Google Analytics.
2. With optional cookies refused, the browser sends nothing to `google-analytics.com` or `googletagmanager.com`.
3. After acceptance, one `page_view` appears in **Realtime**, and one more for each page opened inside the site. Two per page means double counting.
4. Nothing is sent from the Control Room, the Trek Lead portal, sign-in or account pages.
5. No name, email, phone number or booking reference appears in any address or event.
6. Enquiry and booking events fire once, only after success.
7. Search Console is linked under **Admin, Product links**.

## 8. Measuring organic traffic

Record a starting point in the first week after verification, then compare whole months.

| Number | Where |
|---|---|
| Impressions, clicks, average position | Search Console, Performance |
| Clicks from searches that do not include "Anthariksha" | Performance, query filter "does not contain" |
| Clicks per guide and trek page | Performance, Pages tab |
| Submitted pages that are indexed | Page indexing, filtered by sitemap |
| Enquiries that began with a Google search | Ask "How did you find us?" until GA4 exists |

No starting figures are given here because none have been collected. Do not judge progress before about three months.

## Calendar

| When | Task | Who |
|---|---|---|
| Day 1 | Verify the domain, submit the sitemap, inspect the eight addresses | Owner |
| Day 1 | [Rich Results Test](https://search.google.com/test/rich-results) on the homepage, one trek and one guide | Owner or developer |
| Weekly, two months | Page indexing report | Owner |
| Monthly | Performance, Core Web Vitals, Crawl stats, Manual actions, Security issues | Owner |
