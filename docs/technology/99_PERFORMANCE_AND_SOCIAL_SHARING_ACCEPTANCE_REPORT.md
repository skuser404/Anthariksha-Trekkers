# 99 — Performance (Core Web Vitals) & Social Sharing Acceptance Report

**Date:** 24 Dec 2026 · **Measured at:** `2026-12-24T15:03:39.340Z`
**Browser:** Headless Google Chrome (`C:/Program Files/Google/Chrome/Application/chrome.exe`) via Playwright Core `PerformanceObserver` & CDP
**Branch / HEAD:** `release/anthariksha-dec-2026` @ `9c5dda3350de68f2ec9eac688228a34c51873d4e`

> [!IMPORTANT]
> **Measurement integrity notice:** `lighthouse` CLI is not installed in this environment. Every figure below comes directly from real headless-Chrome `PerformanceObserver` / CDP measurements against the locally served `dist/` bundle. **Zero Lighthouse scores or field CrUX numbers are fabricated.**
> - Loopback `TTFB` (`3–15 ms`) excludes real WAN/DNS/TLS latency.
> - `clickProbeMs` is a **synthetic** single pointer-event → 2× `rAF` probe, **not** field `INP` (which requires real user interactions from CrUX/RUM).
> - Mobile throttled rows use CDP `4× CPU` slowdown + `~1.6 Mbps down / 750 Kbps up / 150 ms RTT` latency (Fast 4G-like simulation).

## 1. Real Headless-Chrome Web Vitals Measurements

### 1.1 Desktop (`1366×768`, unthrottled local loopback)

| Route | TTFB (ms) | FCP (ms) | LCP (ms) | LCP Element | CLS | TBT (ms) | Load (ms) | Transfer (KB) | Render-blocking | Fonts Loaded | Eager/Lazy `<img>` | Synthetic Click (ms) |
|---|---:|---:|---:|---|---:|---:|---:|---:|---:|---|---|---:|
| `/` | 15 | 736 | 4632 | SPAN:the Holidays in the Himalayas | **0.0004** | 2745 | 3865 | 1948.8 | 2 | Fraunces, Manrope | 3/66 | 27 |
| `/experiences` | 5 | 1092 | 3540 | IMG:ridge-peak-800.webp | **0.0004** | 1213 | 1990 | 2303.4 | 2 | Fraunces, Manrope | 2/30 | 20 |
| `/experiences/kudremukh` | 3 | 784 | 2840 | IMG:ridge-peak-1600.webp | **0.0004** | 1194 | 1565 | 2117.7 | 2 | Fraunces, Manrope | 3/4 | 14 |
| `/new-year-gokarna-2027` | 7 | 4220 | 5192 | IMG:campaign-gokarna-new-year-2027-1344.webp | **0.0005** | 561 | 4554 | 1924.8 | 2 | Fraunces, Manrope | 4/0 | 34 |
| `/destinations/dst-kudremukh` | 9 | 400 | 1880 | IMG:ridge-peak-800.webp | **0.0004** | 657 | 989 | 2349.5 | 2 | Fraunces, Manrope | 3/8 | 28 |
| `/tamil-nadu` | 4 | 588 | 2312 | IMG:1280px-Brihadisvara_Temple_of_Thanjavur_01.jpg | **0.0004** | 791 | 1287 | 4301.8 | 2 | Fraunces, Manrope | 8/29 | 17 |

### 1.2 Mobile (`390×844` DPR 2, unthrottled local loopback)

| Route | TTFB (ms) | FCP (ms) | LCP (ms) | LCP Element | CLS | TBT (ms) | Load (ms) | Transfer (KB) | Render-blocking | Eager/Lazy `<img>` | Synthetic Click (ms) |
|---|---:|---:|---:|---|---:|---:|---:|---:|---:|---|---:|
| `/` | 4 | 384 | n/a | n/a | **0** | 2650 | 3363 | 1819.1 | 2 | 3/66 | 22 |
| `/experiences` | 8 | 468 | 2152 | IMG:ridge-peak-800.webp | **0** | 748 | 1036 | 2340.1 | 2 | 2/34 | 25 |
| `/experiences/kudremukh` | 6 | 436 | 1876 | IMG:ridge-peak-800.webp | **0** | 739 | 1226 | 1850.7 | 2 | 3/4 | 28 |
| `/new-year-gokarna-2027` | 9 | 388 | 1600 | IMG:campaign-gokarna-new-year-2027-800.webp | **0** | 551 | 939 | 1879 | 2 | 4/0 | 23 |
| `/destinations/dst-kudremukh` | 4 | 504 | 1672 | IMG:ridge-peak-800.webp | **0** | 672 | 1052 | 1865.1 | 2 | 3/8 | 21 |
| `/tamil-nadu` | 4 | 428 | 2136 | P:We use essential browser storage | **0** | 886 | 1030 | 5194.9 | 2 | 8/29 | 19 |

### 1.3 Mobile (`390×844` DPR 2, CDP `4× CPU` + Fast 4G-like `1.6 Mbps / 150 ms RTT`)

| Route | TTFB (ms) | FCP (ms) | LCP (ms) | LCP Element | CLS | TBT (ms) | Load (ms) | Transfer (KB) | Render-blocking | Eager/Lazy `<img>` | Synthetic Click (ms) |
|---|---:|---:|---:|---|---:|---:|---:|---:|---:|---|---:|
| `/` | 150 | 5356 | 5356 | P:Guided weekend treks from Bangal | **0.0004** | 2906 | 9412 | 1717.8 | 2 | 3/66 | 88 |
| `/experiences` | 150 | 6004 | 6004 | IMG:ridge-peak-800.webp | **0.0004** | 900 | 9847 | 1791.9 | 2 | 2/30 | 30 |
| `/experiences/kudremukh` | 150 | 5768 | 5768 | IMG:ridge-peak-800.webp | **0.0004** | 1192 | 9958 | 1850.7 | 2 | 3/4 | 100 |
| `/new-year-gokarna-2027` | 150 | 5396 | 11000 | P:Ring in 2027 along the Gokarna c | **0.0004** | 798 | 9537 | 1749.3 | 2 | 4/0 | 18 |
| `/destinations/dst-kudremukh` | 150 | 5800 | 5800 | IMG:ridge-peak-800.webp | **0.0004** | 1534 | 10249 | 1865.1 | 2 | 3/8 | 8 |
| `/tamil-nadu` | 150 | 5532 | 5532 | P:Explore 36 Tamil Nadu destinatio | **0.0004** | 732 | 9429 | 1842.8 | 2 | 3/0 | 49 |

### 1.4 Key Performance Findings (Honest Assessment)

| Area | Observed Status | Evidence / Root Cause | Recommended Next Optimisation (Deferred / Not Changed in This Pass) |
|---|---|---|---|
| **CLS (Visual Stability)** | **GOOD** | **`0.0000`–`0.0005`** across all 18 desktop & mobile runs (well under Google's `0.10` threshold). Pre-rendered critical CSS matches app font/layout metrics. | Maintain aspect-ratio containers on any future CMS hero uploads. |
| **Fonts & Render-Blocking** | **MODERATE** | **2 render-blocking stylesheets** on every route (`index-*.css` `183.4 KB` raw / `30.5 KB` gzip + Google Fonts CSS for `Fraunces` & `Manrope`). Both fonts loaded cleanly (`loaded`). | Consider self-hosting subsetted `.woff2` `Fraunces` + `Manrope` (eliminating external DNS/TLS + external CSS render block) or async-loading non-critical font weights. |
| **JS Bundle & TBT** | **NEEDS WORK** | Main entry chunk `index-*.js` is **`857.71 kB` raw / `252.11 kB` gzip** (Vite warning >800 kB), plus `supabase-vendor` (`210.5 kB`), `react-vendor` (`164.4 kB`), `motion-vendor` (`123.7 kB`). Drives desktop `TBT = 561–2,745 ms` and mobile 4× CPU `TBT = 732–2,906 ms`, `FCP/LCP = 5.3–11.0 s`. | Split static state/catalogue JSON & Framer Motion sections out of the entry chunk; defer non-critical homepage sections; review `anth-boot-splash` (`5s` reveal fallback) which masks early hero paint on slow 4G (`/new-year-gokarna-2027` recorded `11.0 s` LCP on 4× CPU). |
| **Raw `public/` Media Bloat** | **NEEDS WORK** | `public/` totals **`171.67 MB`** (`265` files), copied into `dist/` (**`178.29 MB`**, `578` files). Optimized `public/images/web/` is only **`17.85 MB`** (`135` files). | Move untouched raw originals (`Kudremukh Trek.mp4`, `green_hilltop.mp4`, `images/blue-sky-ridge.jpg`, `tags-background.mp4`, `images/green-ridge.jpg`) out of `public/` into archival storage / CDN so deploys stay lean. |
| **State Guide Initial Image Weight** | **NEEDS WORK** | `/tamil-nadu` transfers **`4,301.8 KB`** on desktop and **`5,194.9 KB`** on unthrottled DPR-2 mobile because **8 eager Wikimedia `1280px` JPEGs** load immediately above/near the fold. | Lower eager image count on state landing pages to 1–2 hero cards and keep remaining grid thumbnails `loading="lazy"` + `500w`/`960w` `sizes`. |
| **Caching Headers (`vercel.json`)** | **GOOD** | `/assets/(.*)` → `public, max-age=31536000, immutable`; `/images/(.*)` & media extensions → `public, max-age=604800, stale-while-revalidate=86400`; staff portals → `no-store, max-age=0`. | Consider increasing immutable hashed or versioned `/images/web/` cache TTL to 30 days once filenames carry hashes. |
| **Field CWV / CrUX / INP** | **NOT AVAILABLE** | No production CrUX/RUM data accessible in local environment. Synthetic click latency probed `14–34 ms` (desktop), `19–28 ms` (mobile unthrottled), `8–100 ms` (mobile 4× CPU). | Review real CrUX / Search Console Core Web Vitals after Production release. |

## 2. Build Bundle & Asset Inventory (Exact)

| Bucket | Files | Size (MB) |
|---|---:|---:|
| `public/` (total, includes untouched raw originals) | 265 | **171.67 MB** |
| `public/images/web/` (optimized WebP copies) | 135 | **17.85 MB** |
| `dist/` (total built output) | 578 | **178.29 MB** |
| `dist/assets/` (all JS & CSS chunks) | 93 | **3.84 MB** |

### Top 5 Largest Files in `public/`

| File | Size |
|---|---:|
| `public/Kudremukh Trek.mp4` | **19.81 MB** |
| `public/green_hilltop.mp4` | **13.36 MB** |
| `public/images/blue-sky-ridge.jpg` | **11.49 MB** |
| `public/tags-background.mp4` | **10.48 MB** |
| `public/images/green-ridge.jpg` | **9.45 MB** |

### Top 10 Largest Chunks in `dist/assets/` (Offline Staging Build)

| Chunk | Raw Size (KB) |
|---|---:|
| `dist/assets/index-C1sMd5Ol.js` | 838.7 KB |
| `dist/assets/andhraPradeshItineraries-DVJv-mok.js` | 378.1 KB |
| `dist/assets/stateTourism-B5PSOgu2.js` | 251.2 KB |
| `dist/assets/supabase-vendor-CwrFKnKJ.js` | 205.6 KB |
| `dist/assets/index-BdF8hr7n.css` | 179.1 KB |
| `dist/assets/ThemeStudioView-CAMPA1q3.js` | 174.0 KB |
| `dist/assets/react-vendor-VvzShFF4.js` | 160.6 KB |
| `dist/assets/motion-vendor-DwLFdmCC.js` | 120.8 KB |
| `dist/assets/AdminRouter-BoZJ-cZC.js` | 107.5 KB |
| `dist/assets/tamilNaduDestinations-BD502bc_.js` | 97.7 KB |

## 3. Social Sharing (Open Graph & Twitter/X) Acceptance Matrix

### 3.1 Tags Verified Across All 217 Prerendered Routes

| Tag | Status | Notes |
|---|---|---|
| `og:type` | **PASS** | `website` on all 217 pages |
| `og:site_name` | **PASS (added)** | `Anthariksha Trekkers` in `index.html` → inherited by all 217 pages |
| `og:locale` | **PASS (added)** | `en_IN` in `index.html` (matches `<html lang="en-IN">` & `hreflang="en-IN"`) |
| `og:url` | **PASS** | Exact canonical production URL on 217/217 pages; removed on `noindex`/private routes |
| `og:title` / `og:description` | **PASS** | Unique, route-specific, synced in `prerender.mjs`, `usePageTitle.js`, and `src/lib/seo.js` |
| `og:image` | **PASS (216/217 real photo)** | 57 local verified photos (0 missing) + 160 verified Wikimedia photos; **1 route** (`/tamil-nadu/destinations/point-calimere-wildlife-sanctuary`) intentionally keeps `logo.png` because its media ledger has `[]` |
| `og:image:alt` | **PASS (added)** | Matches exact route title in both static HTML and dynamic client navigation |
| `twitter:card` | **PASS** | `summary_large_image` on all 217 pages |
| `twitter:title` / `twitter:description` / `twitter:image` | **PASS** | Exact parity with `og:*` tags |
| `twitter:image:alt` | **PASS (added)** | Matches exact route title in both static HTML and dynamic client navigation |
| `og:image:width` / `og:image:height` | **OMITTED INTENTIONALLY** | Avoids emitting inaccurate dimensions across mixed-aspect-ratio 1600w/1344w/1280w photos; stale tags stripped in `src/lib/seo.js` |

### 3.2 Platform Preview Compatibility Notes (WhatsApp / Facebook / LinkedIn / X)

| Platform | Compatibility | Verified Gap / Owner Follow-Up |
|---|---|---|
| **Facebook / LinkedIn / X** | **CONDITIONAL PASS** | All required `og:*` and `twitter:*` tags are present in static prerendered HTML (no JS required). **Note:** 56 local routes (incl. `/`, `/experiences/*`, `/new-year-gokarna-2027`) serve `.webp` `og:image` URLs (`1344w`/`1600w`), which modern crawlers generally accept, though `1200×630` `.jpg` remains the safest universal standard. |
| **WhatsApp Link Preview** | **CONDITIONAL PASS** | WhatsApp crawler reads static `og:title`, `og:description`, `og:image`, and `og:url` without JS. Older WhatsApp preview parsers occasionally reject `.webp` or >300 KB images; generating dedicated `1200×630` JPEG share cards (<200 KB) is recommended as an optional follow-up if live WhatsApp share testing shows missing thumbnails. |
| **`index.html` fallback template** | **KEPT `logo.png`** | `scripts/test_seo_sitemap.mjs:347-353` explicitly asserts `index.html` carries `logo.png` for `og:image`/`twitter:image`. Because all 217 prerendered HTML files override `og:image`/`twitter:image` at build time, public crawlers receive the route's real destination/trek photo (not `logo.png`), except Point Calimere (no verified photo). |
| **Social account / `sameAs` (`S-4`)** | **PENDING OWNER** | Only `https://www.instagram.com/anthariksha_trekkers/` is in `index.html` `TravelAgency.sameAs`. LinkedIn URL (`?viewAsMember=true`) and GBP were NOT altered or guessed; no social accounts were modified and no posts were published. |

### 3.3 Key Route Share-Card Sample

| Route | `og:title` | `og:image` |
|---|---|---|
| `/` | Anthariksha Trekkers: Western Ghats Treks from Bangalore | `https://antharikshatrekkers.com/images/web/hero-sunrise-1600.webp` |
| `/experiences` | All Treks & Trips from Bangalore \| Anthariksha Trekkers | `https://antharikshatrekkers.com/images/web/ridge-peak-1600.webp` |
| `/experiences/kudremukh` | Kudremukh Trek from Bangalore: Itinerary & Price | `https://antharikshatrekkers.com/images/web/ridge-peak-1600.webp` |
| `/experiences/kyatanamakki` | Kyatanamakki Hill Trek from Bangalore: Itinerary & Price | `https://antharikshatrekkers.com/images/web/hanging-bridge-in-kalasa-1-1600.webp` |
| `/new-year-gokarna-2027` | Gokarna Beach New Year 2027 Trip \| Anthariksha Trekkers | `https://antharikshatrekkers.com/images/web/campaign-gokarna-new-year-2027-1344.webp` |
| `/destinations` | Trekking Destinations in India \| Anthariksha Trekkers | `https://antharikshatrekkers.com/images/web/blue-sky-ridge-1600.webp` |
| `/destinations/dst-kudremukh` | Kudremukh Trek Guide: Permit, Season & Grade | `https://antharikshatrekkers.com/images/web/ridge-peak-1600.webp` |
| `/tamil-nadu` | Tamil Nadu Travel Guide & Itineraries \| Anthariksha Trekkers | `https://thumb.wikimedia.org/wikipedia/commons/thumb/4/41/Marina_Beach_in_Chennai.jpg/1280px-Marina_Beach_in_Chennai.jpg` |
| `/tamil-nadu/itineraries` | Tamil Nadu Itineraries \| Anthariksha Trekkers | `https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6a/Shore_Temple_01.jpg/1280px-Shore_Temple_01.jpg` |
| `/kerala` | Kerala Travel Guide & Itineraries \| Anthariksha Trekkers | `https://thumb.wikimedia.org/wikipedia/commons/thumb/3/38/Munnar_tea_gardens.jpg/1280px-Munnar_tea_gardens.jpg` |
| `/maharashtra` | Maharashtra Travel Guide & Itineraries | `https://thumb.wikimedia.org/wikipedia/commons/thumb/5/55/The_Gateway_of_India%2C_Mumbai..jpg/1280px-The_Gateway_of_India%2C_Mumbai..jpg` |
| `/andhra-pradesh` | Andhra Pradesh Travel Guide & Itineraries | `https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/INS_KURSURA_1204.JPG/1280px-INS_KURSURA_1204.JPG?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail` |
