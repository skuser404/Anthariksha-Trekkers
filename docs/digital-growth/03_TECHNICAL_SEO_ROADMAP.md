# 03 — Technical SEO roadmap

**Prepared:** 22 December 2026 · **Baseline:** `docs/seo/SEO_15_PHASE1_COMPREHENSIVE_AUDIT.md` (finding IDs C1–C3, H1–H7, M1–M7, L1–L4 refer to it)
**Rule:** no database schema change, no migration, no RLS or edge-function change, no deployment without approval.

## 1. Evaluation summary

### A. Technical foundations

| Area | State (22 Dec 2026) | Evidence | Action |
|---|---|---|---|
| robots.txt | Good: public open, staff portals blocked, sitemap named | Live | None |
| XML sitemap | 217 URLs, valid; **`lastmod` on 178/217 live (corrected 22 Dec 2026 — earlier "no `lastmod`" was a staging build)**; sitemap-index logic already exists for large catalogues | Live (re-checked 22 Dec); `test:seo` | Done; optional date for the 39 static URLs (LOW) |
| Canonicals | 217/217 match sitemap; one per page | Build scan | Keep |
| Redirects | Single-hop 308s for `www`, `http`, `vercel.app`, trailing slash, legacy URLs | Live | Keep |
| `antharikshatrekkers.in` | Listed as an alias in `seoRoutes.js` but **does not resolve** | DNS lookup | Register and redirect, or remove from config (H5) |
| Status codes | Unknown paths 404; unknown `/experiences/<slug>` 200 + static noindex | Live | M1 |
| HTTPS / HSTS | Enforced, HSTS preload header | `vercel.json` | Keep |
| Indexability | Customer/utility pages noindex via header and meta | Live | Keep |
| Duplicates | No duplicate titles/descriptions in 217 pages | Build scan | Keep |
| Pagination | None needed (lists render in full) | Code | None |
| URL structure | Clean, lowercase, hyphenated; explorer ids (`dst-`, `ka-`) not descriptive | `seoRoutes.js` | Defer; changing needs redirects |
| Crawl depth / orphans | No orphans in static HTML (test passes); 10 trek pages have only 1–4 inbound links | Build scan | H7 |
| Breadcrumbs | `BreadcrumbList` on 216 pages | Build scan | Keep |

### B. On-page

| Area | State | Action |
|---|---|---|
| Titles | Unique; 27 state-guide titles 61–65 chars | M5 |
| Descriptions | Unique; 31 > 160 chars, 13 < 120 chars (raw) | M5 |
| H1 | One per page; homepage rendered H1 is the slogan, without location terms; static and rendered H1 differ | H4 |
| H2/H3 | No skipped levels (SEO_09, reported) | Keep |
| Image alt | 258/258 static images have alt and width | Keep; new images must follow |
| Image filenames | 19 public files with spaces/capitals; several unreferenced multi-MB files | M4 |
| Semantic HTML | `<main>`, `<nav>`, skip link present | Keep |
| Open Graph / X | Present on all pages, page-specific images on trek pages | Keep; replace 1.5 MB logo default |
| Search-intent alignment | Trek pages titled "<Trek> from Bangalore: Itinerary & Price" — page shows no price | Owner decision: show verified price or retitle (avoid mismatch) |

### C. Structured data plan

| Type | Use | Status | Rule |
|---|---|---|---|
| Organization / TravelAgency | Site-wide | Present; add `alternateName`, `sameAs` (Instagram, LinkedIn, GBP), optimised `logo`, `contactPoint` (published phone) | No address beyond locality unless owner confirms a public address |
| WebSite | Homepage | Present | Keep; no SearchAction needed |
| BreadcrumbList | All public pages | Present | Keep |
| TouristTrip | Trek pages | Present (name, description, url, image, provider) | Add `itinerary`, `touristType` only from verified data |
| TouristDestination | Guides | Present | Keep |
| Article | New `/guides/*` | Not yet | Add with real author name and dates |
| FAQPage | — | Not used | **Not recommended for rich results**: Google limited FAQ rich results in Aug 2023 to authoritative government/health sites and later reports say they no longer appear at all. Visible FAQ content is still useful |
| Product / Offer | — | Not used | Only if a current, verified price and availability are shown on the page and the owner approves |
| Event | — | Not used | Only for a real, dated public event with location and organiser details |
| LocalBusiness | — | TravelAgency already used | Only with GBP-consistent, owner-confirmed details |
| AggregateRating / Review | — | Not used | Never until genuine, visible first-party reviews exist and policy is checked |

### D. Mobile and performance

| Area | State | Source |
|---|---|---|
| LCP (lab, phone) | `/` 1.7 s; `/experiences` 7.3 s; `/experiences/kudremukh` 7.8 s; `/destinations/ka-chikkamagaluru` 7.3 s (Phase 2 branch) | Reported — SEO_10, 21 Dec 2026 |
| CLS (lab) | ≤ 0.034 phone after Phase 2 | Reported — SEO_10 |
| INP | **Unknown** (needs field data) | — |
| Field Core Web Vitals | **Unknown** (Search Console not confirmed) | — |
| JS | Entry 830.6 kB / 244.7 kB gzip + vendor chunks preloaded on every page; modals eagerly imported | Verified, local build 22 Dec 2026 |
| Third-party scripts | None (CSP `script-src 'self'`) | Verified |
| Fonts | Google Fonts with preconnect | Verified |
| Lazy loading | Routes lazy; modals and overlays eager | Verified |
| Popup | Auto-opens 1.6 s after load | Verified |
| Mobile navigation | Logo no-op on `/` | Verified (H1) |

## 2. Roadmap

Sprints run only after approval, on a branch from the approved base (after the Phase 2 decision).

### Sprint 0 — owner actions (no code)
Search Console verification and sitemap submission; Phase 2 decision; popup and loading-screen decisions; homepage H1 wording; `.in` domain decision; approval to delete unused media.

### Sprint A — navigation and signals (low risk, ~small diffs)

| Item | Finding | Files |
|---|---|---|
| Logo/brand click on `/` scrolls to top; drawer closes | H1 | `src/modules/design_team/header/BrandLogo.jsx` (+ `MainHeader.jsx` if needed) |
| Banner logo uses `tone="light"` | H1b | `src/modules/design_team/home/GokarnaNewYearCampaignBanner.jsx` |
| Descriptive homepage H1, same in static and rendered HTML; CMS cannot override SEO title | H4 | `src/config/seoMeta.js`, `src/modules/design_team/home/HomeHero.jsx`*, `src/app/usePageTitle.js` |
| Organization schema: `alternateName`, `sameAs`, logo, `contactPoint` | H5 | `index.html`, `scripts/prerender.mjs`*, new optimised logo in `public/images/web/` |
| Unknown trek/destination slugs stay noindex after load | M1 | `src/config/seoRoutes.js`, `ExperiencesPage.jsx`, `DestinationsRoutePage.jsx` |
| ~~Sitemap `lastmod`~~ already live on 178/217 URLs (corrected 22 Dec 2026); optional static-page date only | M2 | `scripts/sitemap.mjs` |
| Legal links in static footer | L1 | `scripts/prerender.mjs`* |

\* also changed by Phase 2 — must start from the Phase 2 decision.

### Sprint B — performance

| Item | Finding | Files |
|---|---|---|
| Lazy-load `BookingModal`, `CampaignPopup`, `CustomerAuthModal`, theme overlays | H2 | `src/app/AppRouter.jsx` |
| Trek details in-page on direct visits | H2 | `ExperiencesPage.jsx`, `ExperienceModalOverlay.jsx` |
| Popup behaviour per owner decision | H3 | `src/components/CampaignPopup.jsx`* |
| Media clean-up (approved deletions only), 512 px logo | M4 | `public/` |

### Sprint C — content structure

| Item | Finding | Files |
|---|---|---|
| `/guides` hub and `/guides/<slug>` (static data, Article schema, sitemap, prerender, tests) | M6 | `src/config/seoRoutes.js`, `src/app/AppRouter.jsx`, `vercel.json` (rewrite pattern), `scripts/sitemap.mjs`, `scripts/prerender.mjs`, new `src/data/guides.js`, new page component |
| Visible FAQ in static HTML | H6 | `scripts/prerender.mjs`, `src/config/seoMeta.js`, FAQ page component |
| Trek page enrichment with verified facts, internal links for weak treks | H6, H7 | `src/data/trekCatalog.js`, `src/data/destinationGuides.js`, `scripts/prerender.mjs` |
| Shorter state-guide titles | M5 | state data files / `seoMeta.js` |

`vercel.json` is listed because a new top-level SPA path needs a rewrite entry — a configuration change requiring explicit approval.

### Backlog (not scheduled)
Descriptive explorer URLs with redirects; 1200 px image size; dead legacy components removal (H1c).

## 3. Validation per sprint

`npm run test:seo`, `node scripts/test_seo_content.mjs`, `npm run test:site`, `npm run test:security`; build-scan of all sitemap pages compared with the 22 Dec baseline; rendered check on phone/desktop; lab performance with the SEO_10 method; Rich Results Test on the Vercel Preview. Details in `13_IMPLEMENTATION_ROADMAP.md`.

## Sources
- Google, "Changes to HowTo and FAQ rich results" (Aug 2023): https://developers.google.com/search/blog/2023/08/howto-faq-changes
- Google, FAQPage structured data documentation: https://developers.google.com/search/docs/appearance/structured-data/faqpage
- Search Engine Journal, report that FAQ rich results no longer appear (undated in search result; treat as reported): https://www.searchenginejournal.com/google-drops-faq-rich-results/574429/
- Google, "Avoid intrusive interstitials": https://developers.google.com/search/docs/appearance/avoid-intrusive-interstitials
