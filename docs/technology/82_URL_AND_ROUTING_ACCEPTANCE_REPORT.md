# 82 — URL & Routing Acceptance Report (with Claude SEO Coordination)

**Date:** `2026-12-24` · **Method:** Full static audit of `AppRouter.jsx` (`51` unique routes), `vercel.json`, `public/robots.txt`, `scripts/prerender.mjs`, `scripts/sitemap.mjs`, `src/lib/seo.js`, `src/app/SeoManager.jsx`, `src/app/ScrollManager.jsx`, `src/config/seoRoutes.js`, all internal links across `src/`, read-only comparison against `anthariksha-seo-phase2` & `anthariksha-seo-sprint-a`, plus headless Chrome E2E (`25/25` treks + `4/4` offline unknown-trek checks).

---

## 1. Routing & Hygiene Verification Summary

| Check | Status | Evidence |
|---|:---:|---|
| Duplicate `<Route>` definitions in `AppRouter.jsx` | **PASS** | `0` duplicates across all `51` routes |
| All `25/25` static trek URLs direct load, single H1, self-canonical, refresh | **PASS (local)** | Chrome `e2e_78_full.mjs`: `25/25`, `0px` mobile overflow (`375×812`), `0` pageErrors |
| Unknown & removed trek URLs offline (`noindex, follow`, no canonical/hreflang/og:url/JSON-LD) | **PASS (local)** | `unknown_direct_offline`, `unknown_refresh_offline`, `removed_slug_offline` all PASS; `unknown_to_valid_client_nav` restores canonical & H1 |
| Sitemap (`dist/sitemap.xml`) hygiene | **PASS** | `217` URLs (`pages 20, treks 25, explorer 11, state guides 8, state destinations 124, itineraries 29`), all `https://antharikshatrekkers.com`, zero trailing slashes except `/`, zero staff/private/redirect URLs |
| Admin / Staff / Private route exposure | **PASS** | `/control-room`, `/antariksha-control-panel`, `/trek-lead`, `/lead-portal` disallowed in `robots.txt`, `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet`, `Cache-Control: no-store`, `Referrer-Policy: no-referrer` (**added to admin portals & `/review/:rest` in 79!**) |
| Legacy redirects (`/refund-policy`, `/campaigns/gokarna-new-year-2027`) | **PASS** | 308 permanent redirects in `vercel.json` (both bare & trailing-slash variants added in 79) + client `Navigate replace`; zero internal links point to legacy URLs |
| `localhost` / stale domain leakage in production | **PASS** | `localhost`/`127.0.0.1` confined to dev tooling & `theme.js:118` preview guard; zero production leakage |
| `test_route_crawler.mjs` & `test_seo_sitemap.mjs` | **PASS** | Both pass inside `51/51` post-edit suite |

---

## 2. Routing, Header & Link Fixes Implemented (79)

| Issue | File | Fix |
|---|---|---|
| Stale `og:url` leaked onto `noindex`/404/private routes on client-side nav | [seo.js:64](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/seo.js#L64) | Removes `meta[property="og:url"]` in `else` branch of `if (seo.canonical)` |
| `/experiences` ⇄ `/experiences/:slug` skipped scroll-to-top | [ScrollManager.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/app/ScrollManager.jsx) | Removed obsolete `isExpModalTransition` |
| Wrong `modulepreload` chunk on all 25 prerendered trek pages | [prerender.mjs:248](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/prerender.mjs#L248) | Changed `'ExperiencesPage'` → `'TrekItineraryPage'` (**verified in built `dist/experiences/kudremukh.html`**) |
| Broken `/explore#pickups` hash anchor | [MobileHomeDiscovery.jsx:18](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/MobileHomeDiscovery.jsx#L18) | Pointed to valid `/explore#guidelines` |
| Dead `/experiences/meghalaya` fallback in footer | [MainFooter.jsx:34](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/footer/MainFooter.jsx#L34) | Changed to `/contact?destination=Meghalaya#plan` |
| `findExperience()` matched only `slug` (missed `id` if DB `slug !== id`) | [catalog.js:223](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/catalog.js#L223) | Matches `e.slug === slug \|\| e.id === slug` |
| Unsanitized CMS `link_url`/`cta_url` schemes | [AnnouncementBanner.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/AnnouncementBanner.jsx), [TrendingSeasonalTreks.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/TrendingSeasonalTreks.jsx) | Allow only relative `/` (non-`//`) or `https://`; external uses `<a rel="noopener noreferrer">` |
| Portal prefix check missed `/` boundary (`/control-room-foo`) | [App.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/App.jsx) | Uses `pathname === p \|\| pathname.startsWith(p + '/')` |
| `/antariksha-control-panel` missed in setup & password-reset return | [AdminRouter.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/AdminRouter.jsx), [AccountPages.jsx:73](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/AccountPages.jsx#L73) | Added full support for both admin portal URLs |
| `CampaignPopup` `SUPPRESSED_PREFIXES` stale (`/admin`, `/privacy-dashboard`) | [CampaignPopup.jsx:22](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/CampaignPopup.jsx#L22) | Updated to actual portal & customer utility routes |
| `vercel.json` missing `Referrer-Policy: no-referrer` on admin portals & `/review/:rest`, cache rule after `/assets/`, trailing-slash legacy hop | [vercel.json](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/vercel.json) | Added `no-referrer`, moved media cache rule above `/assets/(.*)`, added `/refund-policy/` & `/campaigns/gokarna-new-year-2027/` 308 rules |

---

## 3. Open Items & Coordination With Claude (SEO / SMO Worktrees)

> [!WARNING]
> **Do NOT blindly merge `anthariksha-seo-sprint-a` over `main`.** Claude is actively working inside `D:\AT\anthariksha-seo-sprint-a` (`19` dirty entries including new `scripts/test_seo_sprint_b1.mjs` and 4 `state_tourism/pages/*` files as of `2026-12-24 09:30 IST`).

| Coordination Item | `main` State | Claude Worktree State | Recommended Integration |
|---|---|---|---|
| **Unknown-trek `noindex` mechanism** | `TrekItineraryPage.jsx` (`data-trek-guard="1"`, offline-safe, `setTimeout(0)` workaround for child→parent `SeoManager` race) | `sprint-a`: `useTrekPageSeo.js` + `SeoManager.jsx` + `seo.js` (`resolveRouteSeo` / `syncRouteSeo`), wired to `ExperiencesPage.jsx:55` (which no longer serves `/experiences/:slug` on `main`!) | **Adopt ONE writer:** Merge `sprint-a`'s centralized `resolveRouteSeo`/`syncRouteSeo` into `src/lib/seo.js` (keeping our `og:url` removal fix!), wire `useTrekPageSeo` into **`TrekItineraryPage.jsx`** (NOT `ExperiencesPage.jsx`), remove `data-trek-guard`/`setTimeout(0)`, and ensure `!isLive` keeps non-static/non-prerendered slugs `noindex, follow` |
| **`ExperiencesPage.jsx` & `AppRouter.jsx`** | Standalone `TrekItineraryPage.jsx` (no `TrekModal`) | `sprint-a` & `phase2` retain `TrekModal` / `ExperienceModalOverlay` | Preserve `main`'s standalone `TrekItineraryPage` route during merge |
| **`vercel.json` & `scripts/prerender.mjs`** | `main` has latest `Referrer-Policy`, cache ordering, trailing-slash 308s, AND `TrekItineraryPage` chunk preload | `phase2`/`sprint-a` have older `vercel.json` & still preload `ExperiencesPage` | Keep `main`'s `vercel.json` and `chunk: 'TrekItineraryPage'`; fold in `phase2` CLS/font fixes and `sprint-a` schema `@id`s / Kyatanamakki cross-links |
| **Open non-breaking SEO/routing items** | — | — | (1) Decide indexing for `gadaikallu` & `bandaje-ballalarayana-durga` (currently `app-shell`/`noindex`); (2) Handle `/destinations?state=<slug>` or point fallback to `/contact?destination=...#plan`; (3) Switch internal `?place=` links in footer/home/search directly to `/destinations/<id>`; (4) Add `homestay-enquiry` / `?destination=` handling on `/contact`; (5) Verify `.in` and `www.` 308 redirects in Vercel Domains dashboard; (6) Remove unused legacy `ParallaxBreak.jsx` (`genspark.ai`), `Navbar.jsx`, `Footer.jsx`, and stale Netlify `public/_headers`/`_redirects` when approved |
