---
name: web-performance
description: Web performance for antharikshatrekkers.com — Core Web Vitals (LCP, CLS, INP), Lighthouse audits, Vite bundle and chunk analysis, code splitting and lazy loading in React, image and video optimisation, fonts, Framer Motion/Lenis cost, Vercel caching headers and the campaign popup's impact. Use when pages are slow, before releases that add heavy media or dependencies, or when Search Console reports poor Core Web Vitals.
---

# Web Performance — Anthariksha Trekkers

## Purpose

Keep the site fast on mid-range Android phones and Indian mobile networks, measured honestly, without changing the React + Vite + Vercel architecture.

## Project context

- Build: Vite 5, `esbuild` minify, no source maps, manual vendor chunks in `vite.config.js` (`react-vendor`, `motion-vendor`, `lenis-vendor`, `supabase-vendor`, `icons-vendor`), `chunkSizeWarningLimit: 800`.
- Static SEO HTML per URL from `scripts/prerender.mjs`; responsive image variants via `localVariants` / `HERO_SIZES` in `src/lib/media.js`.
- Heavy assets: trek videos in `public/*.mp4` (`VideoStory.jsx`, `Hero.jsx`, `TrekSlideshow.jsx`), large PNG/JPG images in `public/` and `public/images/`, Google Drive images via `src/components/DriveImage.jsx` / `src/lib/drive.js`.
- Animation/scroll: Framer Motion, Lenis smooth scroll, custom `Cursor.jsx`, seasonal animations (`src/config/seasonalAnimationConfig.js`).
- Fonts: Google Fonts allowed by CSP (`fonts.googleapis.com`, `fonts.gstatic.com`).
- Baseline and known issues: `docs/seo/SEO_06_PERFORMANCE_AND_CORE_WEB_VITALS.md` — e.g. campaign popup as LCP element on some pages, trek details opening in a dialog after app load, main-thread blocking on the homepage, INP not yet known.
- Targets (Google "good"): LCP ≤ 2.5 s, CLS ≤ 0.1, INP ≤ 200 ms at the 75th percentile of real users.

## Hard limits

- **Never fabricate scores.** Report only measurements taken in this session or supplied by the owner, with tool, device/throttling profile, URL, build (local preview vs Production) and date. Lab (Lighthouse) and field (CrUX/Search Console) data must be labelled separately.
- Do not remove features, consent banners, security headers or accessibility to gain speed. Do not relax the CSP.
- Do not replace the framework, bundler or host. New dependencies need justification (size, maintenance) and approval.
- Do not deploy to measure. Measure locally (`npm run build:staging && npm run preview`) or on an owner-approved Preview; Production measurement is read-only (PageSpeed Insights on public URLs).
- UX decisions (e.g. popup behaviour) are the owner's; present options with trade-offs.

## Workflow

1. **Scope** — pages to test: home, a trek page, a destination page, a state guide, a campaign page, booking flow.
2. **Measure baseline**
   - Lab: Lighthouse mobile (simulated throttling) on the local preview build, 3 runs, report the median.
   - Field: owner-supplied Search Console Core Web Vitals report or PageSpeed Insights field data, if available.
   - Bundle: `npm run build:staging` output sizes; inspect chunk composition (e.g. `npx vite-bundle-visualizer` only with approval to run a new tool).
3. **Diagnose** per metric:
   - LCP: identify the LCP element; check image size/format, `fetchpriority="high"`, preload, lazy loading wrongly applied above the fold, render blocked by JS, popup/modals.
   - CLS: missing width/height or aspect-ratio on media, late-loading banners (`AnnouncementBanner`, `CookieConsent`), font swaps.
   - INP: long tasks from hydration of large sections, animation libraries, scroll handlers, heavy re-renders; use the Performance panel.
4. **Fix with minimal diffs** — candidates:
   - `React.lazy`/dynamic `import()` for below-the-fold sections and admin/lead portals (keep portals out of the public bundle).
   - Responsive images (`srcset`/`sizes`), WebP/AVIF variants, explicit dimensions; `loading="lazy"` below the fold only.
   - Videos: `preload="none"` or `metadata`, poster images, no autoplay on mobile data where possible, compressed renditions.
   - Defer non-critical animations; respect `prefers-reduced-motion`.
   - Cache headers for hashed assets (`immutable`) in `vercel.json` — verify current headers first.
5. **Re-measure** with the same method and compare like for like.
6. **Regression checks** — `npm run test:site`, `npm run test:seo` (prerender must still produce content), visual check on mobile and desktop.

## Quality checklist

- [ ] Every metric labelled lab/field, with tool, profile, URL, build and date
- [ ] Before/after measured with the same method (median of ≥ 3 lab runs)
- [ ] LCP element identified per page tested
- [ ] No feature, consent, accessibility or security regression
- [ ] No new dependency without approval
- [ ] Prerendered SEO HTML still complete; tests reported exactly
- [ ] Owner decisions (popup, media strategy) listed separately
- [ ] Nothing deployed or committed without approval
