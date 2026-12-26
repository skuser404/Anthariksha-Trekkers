# 282 — Final SEO Engineering Validation

- **Date / Time (IST):** 2026-12-26 12:46 IST
- **Ownership:** Technical SEO engineering (Antigravity) implementing Claude's handover (`SEO-P1`, `SEO-P2`, `EH-01..EH-19`); strategy/copy remain Claude's domain (`D:\AT\anthariksha-marketing-drafts`, untouched).

## 1. Fresh `dist/` Build Validation (`217` Pages / `217` Sitemap URLs)
- **Exact breakdown (`sitemap.xml`):** `pages: 20` · `treks: 25` · `explorer: 11` · `state guides: 8` · `state destinations: 124` · `itineraries: 29` · `excluded: 0` · `coming soon: 0` = **`217` canonical URLs & `217` prerendered HTML files**.
- **Automated SEO suites (all `PASS` inside `72/72` `quality:gate`):** `test_seo_42.mjs`, `test_seo_sitemap.mjs` (`SEO_CHECK_DIST=1`), `test_seo_content.mjs`, `test_seo_performance.mjs`, `test_seo_sprint_a.mjs`, `test_seo_sprint_b1.mjs`, `test_route_crawler.mjs`.
- **URL-level audit metrics (verified from built `dist/`):**
  - Truncated meta descriptions (`…`): **`0`** (reduced from `176` via `SEO-P1` + `SEO-P2`).
  - Duplicate `<title>` / `<meta name="description">`: **`0` / `0`**.
  - Missing image `alt` / `<h1> != 1` / `logo.png` fallback `og:image`: **`0` / `0` / `0`**.
  - `dist/index.html` JSON-LD `TravelAgency`: `"telephone": "+91-9187876375"`, `sameAs` includes Instagram + LinkedIn.
  - `dist/experiences/skandagiri.html`: `<title>Skandagiri Sunrise Trek from Bangalore: Coming Soon</title>`, zero `1,899`, zero `Book Now`, zero `Year-round`.
  - `dist/robots.txt`: allows public pages/assets, disallows only staff portals, declares single `https://antharikshatrekkers.com/sitemap.xml`.
  - `404.html` & `app-shell.html`: both emit `noindex`.

## 2. Open Technical & Content SEO Items (No Fabrication)
- **`EH-03` (P2):** Unknown top-level routes return true HTTP `404`; single-segment unknown slugs under `/experiences/*`, `/destinations/*`, `/:state/(itineraries|destinations)/*` return HTTP `200` `/app-shell` with client `noindex` (post-Staging Edge Middleware or slug allow-list).
- **`EH-04` (P3):** Exact `10` unescaped state itinerary titles `61–68` chars (`5` AP, `3` KL, `2` TN; `0` core treks — full list in Report `255`).
- **`EH-06` (P3):** `160` state pages reference copyright-safe `thumb.wikimedia.org` `og:image` URLs (external CDN dependency).
- **`EH-18` (External):** Vercel `http://www.antharikshatrekkers.com` → apex HTTPS redirect (configure in Vercel Domains UI).
- **`EH-19` (`Bandaje`):** `dist/experiences/bandaje.html` links to `/destinations/ka-dakshina-kannada` and `/destinations/in-ka` (consistent with Ujire/Belthangady base); missing `/experiences/ettina-bhuja` nearby link — owner/trek lead must confirm border attribution before changing.
- **`D-M16` (Scheduled):** Retire `/new-year-gokarna-2027` → 301 `/experiences/gokarna` **after 2 Jan 2027** (code already auto-expires booking CTA & offer after 30 Dec 23:59:59 IST!).

*(No search-ranking improvement is claimed without live Google Search Console data.)*
