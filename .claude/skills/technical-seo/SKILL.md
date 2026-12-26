---
name: technical-seo
description: Technical SEO for antharikshatrekkers.com — crawling, indexing, canonical URLs, sitemap.xml, build-time prerendering, robots rules, redirects, hreflang and Schema.org structured data in the React/Vite SPA on Vercel. Use when pages are not indexed, adding or renaming routes, changing seoRoutes.js / seoMeta.js / SeoManager.jsx / prerender.mjs / sitemap.mjs / vercel.json redirects, auditing Search Console coverage, or validating JSON-LD.
---

# Technical SEO — Anthariksha Trekkers

## Purpose

Keep every public page of https://antharikshatrekkers.com crawlable, indexable once, and correctly described to search engines — without changing the React + Vite + Vercel architecture.

## Project context

The site is a single-page app. Search visibility depends on a build-time pipeline, not on server rendering:

| Piece | File | Role |
|---|---|---|
| Route classification | `src/config/seoRoutes.js` | Single source of truth: `SITE_ORIGIN`, `ALTERNATE_ORIGINS`, `INDEXABLE_STATIC_PATHS`, state guides, `routeSeo()` |
| Page metadata | `src/config/seoMeta.js` | `STATIC_PAGE_META`, `brandTitle`, `clampDescription`, `trekMeta`, `placeMeta`, `breadcrumbLd` |
| Sitemap | `scripts/sitemap.mjs` via `scripts/sitemapPlugin.mjs` | Writes `dist/sitemap.xml`; production builds read the public catalogue with the anon key and fall back to static data |
| Prerender | `scripts/prerender.mjs` | Writes static HTML per sitemap URL: unique title/description, canonical, hreflang, JSON-LD, semantic `<main>` with H1 and internal links |
| Runtime head | `src/app/SeoManager.jsx`, `src/lib/seo.js` | Canonical, `hreflang="en-IN"`, robots meta, breadcrumb JSON-LD on client navigation |
| Crawl rules | `public/robots.txt` | Disallows staff portals; customer pages send `X-Robots-Tag: noindex` |
| Hosting rules | `vercel.json` | `cleanUrls`, no trailing slash, 301s, SPA rewrites to `/app-shell`, headers |
| Tests | `scripts/test_seo_sitemap.mjs`, `scripts/test_seo_content.mjs` | `npm run test:seo` keeps routes, sitemap and router in step |
| Reference | `docs/seo/SEO_01`, `SEO_03`, `SEO_05`, `SEO_07`, `SEO_08` | Audit, implementation, structured-data validation, Search Console guide, acceptance |

Staff and lead portals (`/control-room`, `/antariksha-control-panel`, `/trek-lead`, `/lead-portal`) must never be indexed.

## Hard limits

- Do not switch to SSR/Next.js, add a router, or replace the prerender pipeline without owner approval.
- Do not submit sitemaps, request indexing, or change Search Console / DNS settings — prepare instructions for the owner.
- Do not fabricate index counts, impressions, rankings or crawl stats. Only report numbers the owner pasted from Search Console or that you measured in this session, with date and source.
- Do not deploy. Do not edit environment files. Do not commit without approval.

## Workflow

### A. Audit

1. Read `seoRoutes.js`, `seoMeta.js`, `SeoManager.jsx`, `robots.txt`, `vercel.json` redirects/rewrites.
2. Build locally: `npm run build:staging` (static catalogue) and inspect `dist/sitemap.xml` and a sample of prerendered `dist/**/index.html`.
3. For each sampled URL check: one `<title>`, one meta description (≈120–160 chars), self-referencing absolute canonical on `SITE_ORIGIN`, `hreflang="en-IN"`, one H1, non-empty `<main>`, valid JSON-LD, real `<a href>` links.
4. Check the route is in the Vercel rewrite list (otherwise a direct visit 404s) and in `AppRouter.jsx`.
5. Run `npm run test:seo` and record the exact result.
6. If the owner supplies Search Console exports, map each "not indexed" reason to a cause (duplicate canonical, soft 404, noindex, redirect, crawled-not-indexed).

### B. Add or change a public route

1. Add the path to `seoRoutes.js` (indexable list or the right generated group) — not only to the router.
2. Add metadata in `seoMeta.js`; no duplicate titles or descriptions.
3. Add the path to the `vercel.json` rewrite pattern if it is a new top-level SPA path.
4. Renamed/removed URL → add a permanent redirect in `vercel.json` to the closest equivalent; never leave a 404 for a previously indexed URL.
5. Confirm the prerendered file exists and the sitemap lists it once.
6. Update `test_seo_sitemap.mjs` expectations only when the change is intentional — never to hide a failure.

### C. Structured data

- Use types that match the content: `TravelAgency` (site), `TouristTrip` (treks), `TouristDestination` (places), `FAQPage` (only with visible Q&A), `BreadcrumbList`.
- Only include facts visible on the page and true: no invented `aggregateRating`, `review`, `offers.price` or availability.
- Validate with the Schema.org validator / Rich Results Test (owner or local copy of the HTML) and record the result.

### D. Domains and duplicates

- `SITE_ORIGIN` is the only canonical host. `.in` and `vercel.app` must 301 to it.
- Query-string and filter variants must canonicalise to the clean URL and stay out of the sitemap.
- Preview deployments must not be indexable (check `X-Robots-Tag` on preview).

## Quality checklist

- [ ] Route present in `seoRoutes.js`, `AppRouter.jsx`, `vercel.json` rewrites (if top-level) and sitemap — consistently
- [ ] Unique title and description; description length within limits
- [ ] Absolute canonical on `https://antharikshatrekkers.com`, no trailing slash
- [ ] Exactly one H1; prerendered `<main>` is non-empty
- [ ] JSON-LD parses and contains only verifiable facts
- [ ] Staff/customer pages remain disallowed or `noindex`
- [ ] Old URLs redirect with 301; no redirect chains longer than one hop
- [ ] `npm run test:seo` result reported exactly
- [ ] No metrics claimed without a dated source
- [ ] No deployment, Search Console action or commit performed without approval
