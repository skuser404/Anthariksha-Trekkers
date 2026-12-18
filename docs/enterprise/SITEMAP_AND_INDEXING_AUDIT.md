# XML Sitemap & Search Indexing Audit

**Date:** 2026-12-15  
**Production Origin:** `https://antharikshatrekkers.com`  
**Build Generator:** `scripts/sitemap.mjs` via `scripts/sitemapPlugin.mjs` -> `dist/sitemap.xml`  
**Route Classification Config:** `src/config/seoRoutes.js`

## 1. Current Build Output Metrics

| Metric | Observed Build Output (`build:production` & `build:staging`) |
|---|---|
| **Total Sitemap URLs** | `250` |
| Fixed public pages (`INDEXABLE_STATIC_PATHS`) | `20` (includes `/new-year-gokarna-2027`, `/homestays`, fixed info & 7 legal routes) |
| Trek pages (`/experiences/<slug>`) | `25` |
| Explorer destination pages (`/destinations/<place>`) | `44` |
| State guides (`/<state>` + `/<state>/itineraries`) | `8` |
| State destination pages (`/<state>/destinations/<slug>`) | `124` |
| State itinerary pages (`/<state>/itineraries/<slug>`) | `29` |
| Excluded inactive/unpublished treks | `0` (in current static/public snapshot; dynamic DB drops hidden IDs) |
| Coming Soon / draft exclusions | Dynamic (`available_status = 'coming_soon'` or unpublished excluded automatically from `dist/sitemap.xml`) |
| Duplicate URLs / Non-production hosts | `0` (verified by `npm run test:seo` 15/15) |

## 2. Included vs Excluded URL Categories

- **Included (Indexable, Canonical HTTPS `antharikshatrekkers.com`):** Public landing pages, public category/listing routes, published treks (`is_active` & published), published state guides/destinations/itineraries, and legal disclosures.
- **Excluded (Never in `sitemap.xml`):**
  - Admin routes (`/control-room`, `/antariksha-control-panel`) — `noindex, nofollow` + `robots.txt` Disallow.
  - Trek Lead portals (`/trek-lead`, `/lead-portal`) — `noindex, nofollow` + `robots.txt` Disallow.
  - Customer auth & private account routes (`/login`, `/register`, `/profile`, `/my-bookings`, `/account/*`, `/privacy-dashboard`) — `noindex, nofollow` (kept crawlable in `robots.txt` so search engines observe `noindex`).
  - Utility / duplicate paths (`/wishlist`, `/unsubscribe`, `/search`, query-string variants, `/refund-policy` 308 redirect, inactive/draft/`coming_soon` treks, `vercel.app` staging hostnames).

## 3. Last Modification & Indexing Caveat

- `<lastmod>` timestamps come strictly from verified database `updated_at` columns where present; static pages omit artificial dates.
- **Important:** Generating `dist/sitemap.xml` and submitting it in Google Search Console is a **crawl discovery signal only** and never guarantees Google has indexed all submitted URLs.
