# 70 — Initial Page Render Flash Fix

**Date:** 2026-12-20
**Status:** Implemented and verified locally against freshly built `dist/index.html` (fresh session with JS pending, full fresh mount, and returning reload). Not committed, pushed, or deployed.

## Root Cause

Two factors caused visitors opening `https://antharikshatrekkers.com/` on a fresh session to see raw unstyled text/navigation links before React mounted:

1. **Raw prerendered HTML painted visibly inside `#root`:** `scripts/prerender.mjs` (line 513) injected unstyled `<main><nav><ul><li><a href="/">Home</a>...` links, `<h1>`, and SEO guide/trek link lists directly into `<div id="root">` with minimal wrapper inline CSS. During JavaScript download/parse on a fresh session, browsers rendered that raw sitemap-like link list directly to visitors.
2. **Dark legacy body flash before React mount:** `index.html` had `<body class="bg-base text-cream antialiased">` (`#0E120F`), and `public-site` was toggled only after React ran its `useEffect` in `App.jsx`, causing a dark frame flash around the light prerender container.

No service worker existed in `src/`, `index.html`, or `vite.config.js`.

## Files Changed

- `scripts/prerender.mjs`
  - Added critical inline CSS (`<style id="anth-prerender-style">`) strictly to prerendered public SEO pages (never to `404.html` or `app-shell.html`, keeping those empty `<div id="root"></div>` and `noindex`).
  - Added a CSP-safe (zero inline `<script>`) warm-ivory (`#FAF8F4`) branded loading screen (`.anth-boot-splash`) displaying `/images/web/logo-192.png`, Fraunces wordmark (`Anthariksha Trekkers`), exact tagline (`Born to Trek, Built to Explore`), and a thin sliding champagne-gold/forest progress bar.
  - Preserved `@media (prefers-reduced-motion: reduce)` (static calm bar), `@media (scripting: none)` (splash hidden so no-JS clients immediately see styled semantic content), and a 5-second CSS reveal fallback (`anthSplashReveal`) so visitors are never stuck if JS stalls.
  - Styled `.anth-prerender` semantic content cleanly in editorial warm ivory (pill-styled links instead of default blue bulleted browser lists) while preserving 100% of SEO `<h1>`, overview, JSON-LD, `<title>`, `<meta name="description">`, canonical, hreflang, and internal links.
- `index.html`
  - Updated `<body class="bg-base text-cream antialiased">` to `<body class="bg-mist-50 text-charcoal antialiased">`.
- `src/main.jsx`
  - Applied `document.body.classList.toggle('public-site', !isPortal)` synchronously before `ReactDOM.createRoot(...).render(...)`, keeping `/control-room`, `/antariksha-control-panel`, `/trek-lead`, and `/lead-portal` dark.

## CSP & SEO Safety

- **Zero inline `<script>` added:** Fully compliant with `vercel.json` CSP (`script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`).
- **`dist/404.html` & `dist/app-shell.html` unchanged contracts:** Both retain `<meta name="robots" content="noindex...`, empty `<div id="root"></div>`, and zero canonical/`data-prerender` content.
- **217 static SEO HTML pages & 217 sitemap URLs preserved:** `SEO_CHECK_DIST=1 node scripts/test_seo_sitemap.mjs` and `node scripts/test_seo_content.mjs` both pass.

## Verification (Edge CDP against `dist/` preview)

- **Fresh session with `/assets/*.js` blocked (simulating slow JS load):**
  - `hasSplash`: `true`
  - `splashCoversViewport`: `true`
  - `bodyBg`: `rgb(247, 248, 245)` (`#F7F8F5`)
  - `splashBg`: `rgb(250, 248, 244)` (`#FAF8F4`)
  - `hasPrerenderH1`: `true` (semantic SEO HTML remains present in DOM)
  - `textVisibleInSplash`: `"Anthariksha Trekkers Born to Trek, Built to Explore"`
- **Normal fresh session & returning session reload:**
  - `returningSessionMounted`: `true` (splash completely replaced by React homepage upon mount)
  - Console errors: `0`; page errors: `0`

## Screenshot Evidence

- `C:\Users\sk903\.gemini\antigravity\brain\a4471444-18a7-4347-ae33-2756932c5a03\task56_evidence\after_splash_js_pending_1440.png`
