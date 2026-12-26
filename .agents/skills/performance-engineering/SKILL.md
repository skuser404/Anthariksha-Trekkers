---
name: performance-engineering
description: >-
  Use this skill when profiling or optimizing bundle sizes, code splitting, lazy
  loading, Realtime subscriptions, database query volume, media caching, or
  rendering performance in Anthariksha Trekkers (excluding SEO strategy).
---

# Performance Engineering

## Purpose
Achieve fast load times, low mobile JS parse cost, bounded Realtime/DB traffic, and smooth interaction responsiveness without regressing functionality or visual design.

## When to Activate
- Modifying `vite.config.js`, `src/admin/Dashboard.jsx`, heavy data modules (`src/data/`), Realtime subscriptions, media loading, or `vercel.json` caching.

## Required Inspection Steps
1. Measure current `dist/assets/` top chunks (KiB, exact bytes, gzip) before making any change.
2. Check Realtime listeners (`Dashboard.jsx`) and concurrent mount queries (`TicketBookingManagementView.jsx`, `TrekLeadPortal.jsx`).
3. Measure `public/` media sizes before recommending CDN/compression offload.

## Engineering Standards
- Keep admin views lazy-loaded via `React.lazy()` + `<Suspense>` (`AdminRouter` target `< 250 KiB`).
- Scope Realtime listeners to explicit tables and debounce refreshes (`>= 1000ms`).
- Compare every optimization with measured before-and-after byte/chunk/query counts.
- Do not modify Claude-owned SEO strategy, content, or sitemap decisions while optimizing runtime performance.

## Security Requirements
- Preserve SRI/CSP compatibility, `vite:preloadError` single-reload guard, and cache-busting on hashed assets.
- Do not cache private/authenticated API responses or `/control-room` HTML at CDN edges.

## Validation Procedures
1. `npm.cmd run build:staging` and offline `build:production`; record top 12 chunk sizes and gzip bytes.
2. Run `test_admin_control_room_scroll.mjs`, `test:site`, and `test_tech_completion_fixes.mjs`.
3. Once Playwright/Lighthouse CI is approved, verify mobile LCP/INP/CLS budgets.

## Common Failure Patterns
- Eagerly importing all ~38 admin modules inside `Dashboard.jsx` (previously bloated `AdminRouter` to `1,009.6 KiB`).
- Wildcard `{ event: '*', schema: 'public' }` Realtime listeners triggering 8-query storms per mutation.
- Shipping `164.39 MB` of unoptimized `.mp4`/`.jpg` media inside `public/`/`dist/`.

## Acceptance Criteria
- Measurable before-and-after delta documented for every change.
- No functional regressions or unapproved visual redesigns.

## References to Official Documentation
- Vite Build Optimization: https://vite.dev/guide/build.html
- web.dev Core Web Vitals (engineering): https://web.dev/articles/vitals
- React `lazy` & `Suspense`: https://react.dev/reference/react/lazy
