# Google Search Console & Domain Readiness Report

**Date:** 2026-12-15  
**Production Host:** `https://antharikshatrekkers.com`  
**Key Files:** `src/config/seoRoutes.js`, `src/lib/seo.js`, `src/app/SeoManager.jsx`, `index.html`, `public/robots.txt`, `vercel.json`

## 1. Status Breakdown

| Classification | Details |
|---|---|
| **Existing functionality preserved** | Single canonical origin (`https://antharikshatrekkers.com`), route-level metadata & `og:url` synchronization via `SeoManager.jsx`, Vercel host/trailing-slash 308 normalization and unknown-route 404 handling (Step 88 SEO deliverables), `robots.txt` absolute `Sitemap: https://antharikshatrekkers.com/sitemap.xml`, `noindex, nofollow` tags on admin/auth/account/customer portals, breadcrumb structured data & Organization JSON-LD schema. |
| **Implemented locally** | Preserved `/new-year-gokarna-2027` and `/homestays` inside `INDEXABLE_STATIC_PATHS` alongside SEO test coverage (`npm run test:seo` passing 15/15). |
| **Configuration missing / Owner action required** | Direct verification inside the owner's Google Search Console account (not accessed by AI), DNS TXT Domain Property verification, and post-deploy submission of `https://antharikshatrekkers.com/sitemap.xml`. |
| **Deferred** | Production deployment + live Search Console URL Inspection & Crawl verification. |

## 2. Required Owner Actions in Google Search Console

1. Open Google Search Console and add a **Domain Property** for `antharikshatrekkers.com`.
2. Copy the DNS TXT verification record from Search Console into your domain registrar DNS settings and click **Verify**.
3. Ensure Vercel Production Custom Domain points primary traffic to `https://antharikshatrekkers.com` with automatic redirect from `www.antharikshatrekkers.com` and any secondary domain (`.in`) when purchased, plus Vercel host canonicalization rules from `vercel.json`.
4. Confirm in browser after production deployment:
   - `curl -I https://antharikshatrekkers.com/sitemap.xml` returns `200 OK` with `application/xml`.
   - `curl -I https://antharikshatrekkers.com/robots.txt` returns `200 OK` referencing `Sitemap: https://antharikshatrekkers.com/sitemap.xml`.
   - Private customer/admin pages (`/login`, `/my-bookings`, `/profile`, `/control-room`, `/trek-lead`) return `noindex` meta/header and are absent from `sitemap.xml`.
5. Submit `https://antharikshatrekkers.com/sitemap.xml` under **Sitemaps** in Search Console (note: sitemap submission provides crawl discovery signals and does not guarantee immediate indexing of every URL).
6. Review any soft-404 / excluded URL warnings via Search Console **Indexing -> Pages**.
