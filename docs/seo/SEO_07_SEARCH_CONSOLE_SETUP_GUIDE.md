# SEO 07: Search Console and analytics setup

This is work for the site owner. It needs your Google account and domain login. No verification token or analytics ID is stored in the repository.

## 1. Verify the domain

1. Open [Google Search Console](https://search.google.com/search-console) and choose **Add property**, then **Domain**.
2. Enter `antharikshatrekkers.com`. A domain property covers `www`, `http` and `https` together.
3. Google shows a TXT record. Add it where the domain's DNS is managed, then select **Verify**. DNS changes can take a few hours.

Use the DNS method. Do not paste the token into the website code.

## 2. Submit the sitemap

After the new version is live:

1. Open **Sitemaps**, enter `sitemap.xml` and submit.
2. Check that the status is **Success**. The number of discovered pages should be close to 217 (it can differ if treks are hidden or coming soon in the database).

A successful sitemap means Google can read the list. It does not mean the pages are indexed.

## 3. Check that Google sees the pages

Use **URL Inspection** on each address below, then **Test live URL** and **View tested page**.

| Address | What to confirm |
|---|---|
| `/` | Indexing allowed, canonical is the homepage |
| `/experiences/kudremukh` | The heading is the trek name |
| `/destinations/dst-kudremukh` | The guide text is in the HTML |
| `/destinations/dst-tadiandamol` | "Excluded by noindex" (intended) |
| `/login` | "Excluded by noindex" (intended) |
| `/no-such-page` | Not found (404) |

Request indexing for the homepage, the 11 guide pages and your five most important treks. There is a daily limit.

## 4. Reports to review

| Report | How often | What to look for |
|---|---|---|
| Page indexing | Weekly for two months, then monthly | "Crawled, currently not indexed" and "Duplicate" on pages you care about |
| Performance | Monthly | Queries with many impressions and few clicks: improve the title or description |
| Core Web Vitals | Monthly | Real-visitor LCP, INP and CLS. It stays empty until there is enough traffic |
| Crawl stats | Monthly | A rise in 404 or 5xx responses |
| Manual actions, Security issues | Monthly | Both should be empty |

Google retired the separate Mobile Usability report. Use [PageSpeed Insights](https://pagespeed.web.dev/) for mobile checks.

## 5. Check structured data

Run these in the [Rich Results Test](https://search.google.com/test/rich-results) and the [Schema Markup Validator](https://validator.schema.org/): the homepage, one trek, one destination guide and one state guide. Breadcrumbs are the only rich result to expect.

## 6. Google Analytics 4

Analytics is not installed, and the cookie and privacy pages describe the site without it. Installing it is a decision for you, because it changes what you tell visitors. If you want it:

1. Create a GA4 property and web data stream.
2. Ask for the integration to load only after a visitor accepts optional cookies, using the site's existing consent controls.
3. Update the cookie policy, privacy policy and subprocessor register before it goes live.
4. Exclude the Control Room, Trek Lead portal and account pages. Never send names, emails, phone numbers or booking references.

The measurement ID is public by design. API secrets and service account keys must never be in the website code.

Search Console gives search queries and clicks without any tracking script, so start there.
