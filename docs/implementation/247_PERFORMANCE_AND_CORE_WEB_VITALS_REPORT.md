# 247 — Performance and Core Web Vitals Report

- **Date:** 2026-12-26 IST
- **Measurement Method:** Headless Edge CDP (`PerformanceObserver`) against **local `dist/` loopback** (`412 × 823`, `dpr: 2`, `4×` CPU throttle on mobile; `1440 × 900`, `1×` CPU on desktop; cache disabled).
- **Important Caveat:** These are **local lab measurements** without simulated 1.6 Mbps network throttling — real-world mobile data savings from eliminating the 267 KB double fetch will be substantially larger than loopback delta. Live field CWV (CrUX / PageSpeed Insights) remain **unverified** until deployed.

---

## 1. Before-and-After Results (`EH-05` Fix in `TrekItineraryPage.jsx:310`)

**Root Cause Found:** `scripts/prerender.mjs` preloaded `/images/web/ridge-peak-800.webp` (65 KB) via `HERO_SIZES` (`(max-width: 640px) 260px, ...`), whereas `src/modules/design_team/pages/TrekItineraryPage.jsx:310` rendered `<DriveImage sizes="100vw" />`. Because `"100vw"` lacks a `(max-width: ...)` prefix, `capPhoneSizes()` did not match it — so mobile `412px @2x` discarded the preloaded `800w` file and **double-downloaded `ridge-peak-1600.webp` (267 KB)** (332 KB total!).

**Fix Applied:** Changed `sizes="100vw"` → **`sizes="(max-width: 640px) 260px, 100vw"`** in `TrekItineraryPage.jsx:310`. Mobile matches `heroPreload` (800w); desktop keeps crisp 1600w.

| Route & Profile | Metric | BEFORE | AFTER | Delta |
| --- | --- | :---: | :---: | :---: |
| `/experiences/kudremukh` (`mobile-412`) | Hero image(s) fetched | `ridge-peak-1600.webp` (267 KB) + `800.webp` (65 KB) = **332 KB** | **`ridge-peak-800.webp` (65 KB) ONLY** | **−267 KB (−80%)** |
| `/experiences/kudremukh` (`mobile-412`) | Total transfer | `2,149 KB` (44 req) | **`1,882 KB` (43 req)** | **−267 KB** |
| `/experiences/kudremukh` (`mobile-412`) | Local LCP | `1,756 ms` | **`1,636 ms`** | **−120 ms** |
| `/experiences/kudremukh` (`mobile-412`) | FCP / CLS | `632 ms` / `0` | `736 ms` / **`0`** | CLS `0` |
| `/experiences/kudremukh` (`desktop-1440`) | Hero image fetched | `ridge-peak-1600.webp` (267 KB, `1440×959`) | `ridge-peak-1600.webp` (267 KB, `1440×959`) | Preserved crisp |
| `/experiences/kudremukh` (`desktop-1440`) | Local LCP / CLS | `1,448 ms` / `0.0012` | **`732 ms` / `0.0012`** | Faster local paint |
| `/experiences/skandagiri` (`mobile-412`) | Hero image fetched | `sunset-trekker-1600.webp` (135 KB) | **`sunset-trekker-800.webp` (36 KB)** | **−99 KB (−73%)** |
| `/experiences/skandagiri` (`mobile-412`) | Total transfer | `1,952 KB` | **`1,853 KB`** | **−99 KB** |
| `/` (`mobile-412`) | Total transfer / CLS | `1,929 KB` / `0` | `1,930 KB` / **`0`** | Unchanged |
| `/experiences` (`mobile-412`) | CLS | `0` | `0` | Unchanged |

---

## 2. JavaScript & CSS Bundle Breakdown (`dist/assets/`)

- **Total JS across all lazy chunks:** `3,963 KB` (gzipped much smaller; initial main entry `index-BBjwubAH.js` is **`731.27 KB` raw / `218.01 KB` gzip**).
- **Total CSS:** `194.38 KB` raw / **`32.26 KB` gzip**.
- **Largest chunks:** `index` (`716 KB`), `andhraPradeshItineraries` (`378 KB` — lazy route), `stateTourism` (`252 KB` — lazy), `supabase-vendor` (`206 KB`), `ThemeStudioView` (`188 KB` — admin lazy), `react-vendor` (`161 KB`).
- **Optimization note:** Vite reports `CustomerAuthModal.jsx` and `BookingModal.jsx` are both dynamically and statically imported, preventing them from splitting into separate chunks — moving modal consumers to dynamic lazy loading can trim the initial bundle further.

---

## 3. Remaining Verified Performance Opportunities (Not Changed in This Pass)

| ID | Area | Measured Evidence | Recommendation |
| --- | --- | --- | --- |
| `PERF-MEDIA-01` | Oversized files in `public/` | `Kudremukh Trek.mp4` (`20,283 KB`), `green_hilltop.mp4` (`13,679 KB`), `blue-sky-ridge.jpg` (`11,765 KB`), `tags-background.mp4` (`10,735 KB`), `green-ridge.jpg` (`9,680 KB`), `forest-stream.jpg` (`7,322 KB`), `Horanadu GOD VIEW.webp` (`6,958 KB`), `logo.png` (`1,526 KB`), `pongal-harvest-hero.jpg` (`1,062 KB`). | Move unused source originals out of `public/` (so Vercel deploys don't carry ~80+ MB of unserved raw originals) and compress videos/festival heroes. |
| `PERF-TS36` | Root Supabase fetch | `CmsProvider` (`src/lib/cms.js:169`) fetches `destinations.select('*')` + 11 other queries on every page mount. | Defer `destinations` fetch until routes that need it and select minimal columns. |
| `PERF-TS35` | Google Fonts | Single external request per page (`fonts.googleapis.com` / `fonts.gstatic.com`). | Optional self-hosted subset `.woff2` (requires CSP update review). |
| `PERF-TBT-01` | Mobile TBT (`4×` CPU) | Local `4×` CPU loop shows high TBT (`982–6685 ms`) driven by Framer Motion + main chunk hydration + background route prefetch on `4×` CPU. | Verify against real Lighthouse/PSI post-Staging deploy and lazy-split `BookingModal`/`CustomerAuthModal`. |
| `PERF-CACHE` | Caching headers | `vercel.json` already sets `immutable` (`max-age=31536000`) on `/assets/*` and `max-age=604800, stale-while-revalidate=86400` on media. | Good baseline. |
