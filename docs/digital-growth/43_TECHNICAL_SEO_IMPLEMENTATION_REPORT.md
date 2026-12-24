# 43 — Technical SEO Implementation Report

**Date:** 2026-12-24  
**Scope:** Safe, non-duplicative technical SEO & accessibility fixes verified against `HEAD 9c5dda3` + remaining items awaiting owner approval.  
**Preserved Work:** Docs `34`–`41`, Claude's `42_MASTER_SEO_AI_SEARCH_SMO_EXECUTION_AND_ACCEPTANCE_REPORT.md`, `drafts/`, `templates/social_calendar_30d.csv`, and untracked `docs/digital-growth/patches/SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch` were **NOT** modified or overwritten.

## 1. Fixes Applied & Locally Verified in This Pass

| File | Fix |
|---|---|
| `src/components/Gallery.jsx` | Preserved `alt_text` separately as `shot.alt` and bound `<img alt={shot.alt \|\| shot.caption} />` instead of discarding `alt_text` into `caption`. |
| `src/modules/design_team/home/HomepageSections.jsx:524` | Added `aria-hidden="true"` to decorative background `cta-mist-1600.webp` `<img>`. |
| `src/modules/design_team/pages/ExperiencesPage.jsx` | Added semantic `<h2 className="sr-only">Catalogue listings</h2>` (fixes zero-`<h2>` page structure). |
| `src/modules/design_team/pages/PublicCmsPages.jsx` | Added semantic `<h2 className="sr-only">` headings on `FaqPage` and `PricingPage`. |
| `src/modules/design_team/pages/InfoPages.jsx:238` | Converted `Founder & Team Structure` heading label from `<div>` to `<h2>` on `ContactPage`. |
| `src/modules/design_team/pages/AccountPages.jsx:32` | Updated stale wishlist copy to honest current state (*"Saved on this browser device only. Signed-in cross-device wishlist syncing is not enabled yet."*). |
| `src/index.css:33` + `MainHeader.jsx` + `TrekItineraryPage.jsx` + `GokarnaNewYearPage.jsx` | Fixed `overflow-x: clip` (restoring `position: sticky` sitewide) and dynamic `--anth-header-h` sticky offset + fixed broken `--header-offset` variable. |

*(All `217` prerendered pages and `217` sitemap URLs build cleanly in both `build:staging` and `build:production` with `SITEMAP_OFFLINE=1`.)*

## 2. Untouched Patch Ready for Review

- **`docs/digital-growth/patches/SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch`** (created by parallel SEO session, left untouched):
  - Adds runtime `noindex` verdict guard for unknown `/<state>/destinations/<slug>` and `/<state>/itineraries/<slug>`.
  - Adds `partitionByPrerenderedPage()` guard so `sitemap.xml` never lists DB-only slugs lacking a prerendered HTML file (directly addresses Search Console *"Excluded by 'noindex' tag in a sitemap"*).
  - Derives state hub/index `lastmod` from newest child `lastmod` without inventing dates.
  - Review and apply cleanly before the next Preview build once coordinated with the SEO workstream.

## 3. Verified Remaining Technical SEO Items (Not Altered Without Owner Sign-Off)

| Priority | Item | Exact Location | Status |
|---|---|---|---|
| **High** | Remove `?viewAsMember=true` query param from public LinkedIn URL | `src/lib/socialLinks.js:30`, `src/config/complianceConfig.js:42` | Owner confirmation needed that canonical slug resolves logged-out. |
| **High** | Add LinkedIn & Google Business URLs to `TravelAgency.sameAs` | `index.html:32` | Owner confirmation needed that both URLs are official/live. |
| **High** | `noindex` untouched / legal `[PENDING]` placeholders | `src/config/complianceConfig.js:21`, `LegalPages.jsx` | Awaiting owner legal entity, support email, street address, sign-off. |
| **Medium** | Dedicated 1200×630 `og:image` / `twitter:image` (currently square 1254×1254 `logo.png` with `summary_large_image`), state-page `image` in `prerender.mjs`, `og:site_name`, `og:locale`, `og:image:alt` | `index.html`, `scripts/prerender.mjs`, `src/lib/seo.js` | Pending brand OG asset creation. |
| **Medium** | `trekMeta` `region` parity (`detail.location` vs `trek.region`) | `TrekItineraryPage.jsx:97` vs `scripts/prerender.mjs:265` | Deferred — confirm canonical region naming. |
| **Low** | `<html lang="en">` vs `hreflang="en-IN"`; animated counters initializing to `0` (`Intro.jsx`, `StatsCounters.jsx`); unused legacy `src/components/Footer.jsx`; tagline punctuation consistency (`Born to Trek. Built to Explore.` vs comma variant) | `index.html:2`, `Intro.jsx`, `StatsCounters.jsx`, `Footer.jsx` | Low priority polish. |
| **Low** | `171.67 MB` raw `public/` media compression | `public/` | Separate media-optimization pass. |

## 4. Clean Checks Confirmed

- `public/robots.txt` matches `ROBOTS_DISALLOW_PREFIXES` (`seoRoutes.js:90`) exactly; customer routes remain crawlable so `X-Robots-Tag: noindex` works.
- Zero fabricated `AggregateRating`, `Event`, or `Product` review schema found in `index.html`, `prerender.mjs`, or `seo.js`.
- All `vercel.json` redirects and `X-Robots-Tag` headers verified intact.
- `noindex` directives were **not** blanket-removed.
