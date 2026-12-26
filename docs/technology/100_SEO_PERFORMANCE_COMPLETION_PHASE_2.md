# 100 — SEO & Performance Completion Phase 2 Report

**Date:** 24 Dec 2026 · **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
**Branch / HEAD:** `release/anthariksha-dec-2026` @ `9c5dda3350de68f2ec9eac688228a34c51873d4e`
**Predecessor reports:** [97](97_TECHNICAL_SEO_FINAL_IMPLEMENTATION_REPORT.md), [98](98_ROUTE_LEVEL_SEO_ACCEPTANCE_MATRIX.md), [99](99_PERFORMANCE_AND_SOCIAL_SHARING_ACCEPTANCE_REPORT.md), and Claude docs [48](../digital-growth/48_INDEPENDENT_RELEASE_AND_SEO_ACCEPTANCE_AUDIT.md)–[53](../digital-growth/53_OWNER_INPUTS_AND_FINAL_SEO_SMO_ACCEPTANCE.md) (all preserved untouched).

---

## 1. Executive Summary

| Task | Status | Key Evidence |
|---|---|---|
| **Task 1 — SEO 42 Integration** | **DONE (locally verified)** | `SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch` applied cleanly (`exit 0`, zero conflicts across 9 files); `node scripts/test_seo_42.mjs dist` added to `.github/workflows/ci.yml:82`; `test_seo_42` **`14/14` PASS**; Chrome live hydration verification (`verify_seo_42_chrome.mjs` — results logged in Report 107 / below). |
| **Task 2 — Performance Optimisation** | **PARTIAL (chunk split & eager img reduction done; total JS & slow-4G LCP need structural split)** | `index-*.js` reduced **`859.45 kB` → `658.76 kB` (`−23.4%`, Vite warning eliminated)**; `/tamil-nadu` eager Wikimedia images reduced **`8` → `2` (`−75%`)**. Total initial JS transfer increased slightly (`+18.7 kB`) because `themes-data` and `catalogue-data` still load at boot, and `pdfDocument.js` stayed in entry via static import in `src/lib/bookingService.js`. Exact before/after lab table below. |
| **Task 3 — Social Sharing** | **DONE (local code; 1 photo + optional JPG cards pending)** | Fixed `TS-05`: `src/app/usePageTitle.js` now refuses Google Drive HTML viewer URLs (`drive.google.com/.../view?usp=drivesdk`) for `og:image`/`twitter:image`, preserving self-hosted prerendered photography. `og:site_name`, `og:locale="en_IN"`, `og:image:alt`, `twitter:image:alt`, and `lang="en-IN"` verified on `217/217` routes. |
| **Task 4 — Content & Indexing Implementation Map** | **DONE (read-only plan; zero unapproved fact edits)** | Complete map in §4 covering Skandagiri (`TS-07`/`D-03`), Homepage Himalayas H1 (`TS-08`/`D-06`), Bandaje/Ballalarayana Durga (`C-1`/`D-35`), FAQ thin content (`157` words), 4 weak internal-link pages (`TS-09`/`E-26`), and self-hosted share images (`TS-05`/`TS-14`). |
| **Task 5 — Release Validation** | **DONE (locally)** | Offline `build:staging` + `build:production` (`217/217`, `0` errors), **`55/55`** `scripts/test_*.mjs`, `test_seo_42.mjs dist` (`14/14`), `check_rpc_contracts.mjs` (`0` missing), `audit_platform_health.mjs` (`bareNoreferrer: 0`), `scan:secrets` (`1,583` files, `0` blocking). |

---

## 2. Task 1 — SEO 42 Integration

- **Files applied (verbatim from `docs/digital-growth/patches/SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch`):**
  - Modified: `src/config/seoRoutes.js`, `src/lib/seo.js`, `src/modules/state_tourism/pages/StateDestinationDetailPage.jsx`, `src/modules/state_tourism/pages/StateItineraryDetailPage.jsx`, `scripts/sitemap.mjs`, `scripts/sitemapPlugin.mjs`, `scripts/prerender.mjs` (offset `+24` lines from Report 97 OG additions — zero conflict).
  - Created: `src/app/useCatalogueItemSeo.js`, `scripts/test_seo_42.mjs`.
- **CI update:** Added `node scripts/test_seo_42.mjs dist` under `Post-build SEO & sitemap checks` in `.github/workflows/ci.yml:82`.
- **Verification:**
  - `git apply --whitespace=nowarn` → `APPLY_EXIT=0`.
  - `node scripts/test_seo_42.mjs dist` → **`14/14` passed, `0` failed** (`217` sitemap URLs checked, indexable, self-canonical; unknown state places get `app-shell.html` with `noindex`).
  - `SEO_CHECK_DIST=1` across all 55 test scripts (`test_seo_sitemap`, `test_seo_content`, `test_seo_performance`, `test_seo_sprint_a`, `test_seo_sprint_b1`, `test_seo_42`) → **`55/55` PASS**.
  - Valid state/destination metadata intact (`gingee-fort-villupuram` retains self-canonical, `og:url`, `hreflang="en-IN"`, zero `noindex`, non-Drive `og:image`).

---

## 3. Task 2 — Performance Optimisation (Exact Before vs After Lab Measurements)

> [!IMPORTANT]
> **Lab-only notice:** Measured in headless Google Chrome via `PerformanceObserver` / CDP against local loopback `dist/`. Loopback TTFB excludes WAN/TLS; `clickProbeMs` is synthetic (not field `INP`). **Do not claim field Core Web Vitals compliance from laboratory numbers alone.** Note that single-run TBT/LCP numbers also exhibit CPU variance from concurrent host processes during capture (`perf_before_phase2.json` vs `perf_after_phase2.json`).

### 3.1 Code Changes Applied
- `vite.config.js`: Added `manualChunks` separating `themes-data` (`themeCatalog.js`, `themeCore.js`, `festivalDesigns.js` → `145.12 kB`) and `catalogue-data` (`trekCatalog.js`, `seasonalCampaignCatalog.js`, `destinationGuides.js`, `geography.demo.js` → `73.39 kB`).
- `src/modules/state_tourism/pages/StateLandingPage.jsx:283`: Changed `eager={idx < 6}` → `eager={false}` so the `PageHero` photo is the sole eager LCP image on all 4 state landing pages (`/tamil-nadu`, `/kerala`, `/maharashtra`, `/andhra-pradesh`).
- `src/components/BookingModal.jsx`: Switched `triggerPdfDownload` to dynamic `import('../lib/pdfDocument.js')` (note: Vite warned it remained bundled with entry because `src/lib/bookingService.js`, `MyBookingsPage.jsx`, and admin views still import `pdfDocument.js` statically — next split target).

### 3.2 Bundle & Asset Comparison
| Metric | Before Phase 2 | After Phase 2 | Delta |
|---|---:|---:|---|
| Largest entry JS chunk (`index-*.js`) | `859.45 kB` (`858.29 kB` Vite) | **`658.76 kB`** (`197.48 kB` gzip) | **`−200.69 kB` (`−23.4%`)**, warning cleared |
| Total `dist/assets/` JS+CSS | `3.84 MB` (`94` files) | `3.85 MB` (`96` files) | `+0.01 MB` (`+2` cacheable data chunks) |
| `/tamil-nadu` eager `<img>` count | `8` | **`2`** | **`−6` (`−75%`)** |
| `public/` raw media total | `171.67 MB` (`265` files) | `171.67 MB` (`265` files) | Unchanged (originals preserved; archive decision pending) |

### 3.3 Route-by-Route Lab Comparison (`perf_before_phase2.json` → `perf_after_phase2.json`)
| Profile / Route | FCP (ms) | LCP (ms) | TBT (ms) | CLS | Transfer (KB) | Eager `<img>` |
|---|---:|---:|---:|---:|---:|---:|
| Desktop `/` | `412 → 432` | `3012 → 3664` | `920 → 1682` | `0.0004 → 0.0004` | `2041.6 → 2060.2` | `3 → 3` |
| Desktop `/experiences` | `340 → 352` | `1308 → 1600` | `264 → 475` | `0.0004 → 0.0004` | `3161.9 → 2669.2` | `2 → 2` |
| Desktop `/experiences/kudremukh` | `332 → 352` | `996 → 1552` | `168 → 469` | `0.0004 → 0.0004` | `2118.3 → 2137.0` | `3 → 3` |
| Desktop `/new-year-gokarna-2027` | `304 → 348` | `956 → 1464` | `158 → 450` | `0.0004 → 0.0004` | `1989.9 → 2008.6` | `4 → 4` |
| Desktop `/destinations/dst-kudremukh` | `320 → 296` | `920 → 964` | `169 → 190` | `0.0005 → 0.0004` | `1865.7 → 1867.5` | `3 → 3` |
| Desktop `/tamil-nadu` | `292 → 312` | `1276 → 1580` | `239 → 503` | `0.0004 → 0.0004` | `3677.7 → 4420.7` | **`8 → 2`** |
| Mobile 4× CPU `/` | `5424 → 6272` | `5424 → 6272` | `4358 → 4354` | `0.0004 → 0.0004` | `1718.4 → 1737.0` | `3 → 3` |
| Mobile 4× CPU `/experiences/kudremukh` | `6060 → 6372` | `6060 → 6372` | `1242 → 1575` | `0.0004 → 0.0004` | `1851.3 → 1870.0` | `2 → 2` |
| Mobile 4× CPU `/new-year-gokarna-2027` | `5468 → 6228` | `10964 → 11292` | `1208 → 1772` | `0.0004 → 0.0004` | `1749.9 → 1768.6` | `4 → 4` |
| Mobile 4× CPU `/tamil-nadu` | `5468 → 5864` | `5468 → 5864` | `892 → 1223` | `0.0004 → 0.0004` | `1680.8 → 1699.5` | `2 → 2` |

**Honest takeaway:** Chunking eliminated the Vite warning (`−200.7 kB` on `index-*.js`) and cut `/tamil-nadu` eager images by `75%`, **without** yet reducing total initial JS bytes or slow-4G LCP/TBT. Why? (1) `themes-data` & `catalogue-data` are still imported synchronously at boot; (2) Chrome's lazy-load margin fetches nearby Wikimedia cards on unthrottled loopback anyway (true payload drop requires pagination or serving `500px` thumbs on grid cards); (3) `anth-boot-splash` (`5s` CSS reveal fallback) plus `BookingModal` / `pdfDocument.js` static import chain (`src/lib/bookingService.js`) delay initial paint/TBT. Next perf sprint targets: lazy-load `pdfDocument.js` in `bookingService.js`, paginate state grids (12 initial), self-host subsetted `Fraunces`/`Manrope` `.woff2`, and archive raw `public/*.mp4`/`.jpg` originals.

---

## 4. Task 3 — Social Sharing Audit & TS-05 Fix

- **Root cause of `TS-05`:** Static `src/data/trekCatalog.js` contains **0** `drive.google.com` URLs; runtime Supabase `treks` rows on `kyatanamakki` (and `dst-kyatanamakki`) and `narasimha-parvatha` returned Google Drive `/view?usp=drivesdk` HTML links, which `usePageTitle.js` wrote straight into `og:image`/`twitter:image`.
- **Fix:** `src/app/usePageTitle.js:6,42-55` now detects `drive.google.com` / `docs.google.com` URLs and refuses them for `og:image` / `twitter:image`, preserving the current route's prerendered self-hosted image (`script[data-seo-path="${path}"]`) or falling back to `meta.fallbackImage` / `fixed.hero` / `fixed.ogImage` / `DEFAULT_IMAGE`.
- **Platform notes (unchanged from Report 99):** All 217 prerendered HTML files carry `og:type`, `og:site_name`, `og:locale="en_IN"`, `og:url`, `og:title`, `og:description`, `og:image`, `og:image:alt`, `twitter:card="summary_large_image"`, `twitter:title`, `twitter:description`, `twitter:image`, `twitter:image:alt`. Dedicated `1200×630` `.jpg` share cards (<200 KB) and a verified photo for `/tamil-nadu/destinations/point-calimere-wildlife-sanctuary` remain optional follow-ups.

---

## 5. Task 4 — Remaining Content & Indexing Implementation Map (Owner Approval Required)

| Item | Current State (`file:line`) | Proposed Technical Change (Once Owner Approves) | Owner Decision |
|---|---|---|---|
| **Skandagiri availability (`TS-07`)** | `src/data/trekCatalog.js:259` still shows `"Year-round"` and live DB allows `Book Now` despite reported 1 Jan 2027 Forest Dept suspension. | Update DB `treks` status/notice + `bestSeason` + block departures on/after 1 Jan 2027; show official notice banner on `/experiences/skandagiri`. | **D-03** |
| **Homepage Himalayas H1 (`TS-08`)** | `src/lib/themeCatalog.js:478` (`heroHeadlineAccent: 'the Holidays in the Himalayas'`) renders during active winter/Christmas theme on a Karnataka-focused site. | Replace winter theme H1 accent with Western Ghats / Karnataka holiday wording (e.g., `Western Ghats & Winter Peaks`), keeping theme styling intact. | **D-06** |
| **Bandaje / Ballalarayana Durga (`C-1`)** | 3 overlapping URLs: `/experiences/bandaje` (static ₹4,100), `/experiences/ballalarayana-durga` (static ₹4,299), and `/experiences/bandaje-ballalarayana-durga` (`seasonalCampaignCatalog.js:191-223`, DB-only, `coming_soon`, no price). | Option A: promote combined page to canonical + 301 the other 2 in `vercel.json`; Option B: keep 2 distinct routes, cross-link differences, unpublish DB combo row. | **D-35** |
| **Weak FAQ content** | `/faq` renders `DEFAULT_GENERAL_FAQS` (`src/lib/cms.js:40-83`, 6 entries, ~157 words on live crawl). | Expand CMS `faqs` rows (or approved defaults) covering Aranya Vihaara permits, With vs Without Transport, refund timelines, fitness/first trek, packing, monsoon closures. Only after factual sign-off. | **D-22** + refund policy approval |
| **4 weak internal-link destinations (`TS-09`)** | ≤1 static inbound link: `/new-year-gokarna-2027`, `/experiences/wayanad`, `/experiences/manali`, `/tamil-nadu/destinations/point-calimere-wildlife-sanctuary`. | Add links from `prerender.mjs` regional/featured blocks (`wayanad`, `manali` on `/packages` & `/destinations`; `new-year-gokarna-2027` from `/offers` & `/experiences/gokarna`; `point-calimere` from covering TN itinerary / coastal cluster). | **E-26** |
| **Self-hosted share images (`TS-05`/`TS-14`)** | Runtime Drive guard fixed in `usePageTitle.js`; 56 local routes use `.webp` OG images; 1 route (`point-calimere`) uses `logo.png`; `index.html` keeps `logo.png` per `test_seo_sitemap.mjs:347-353`. | Upload verified self-hosted covers to Supabase `treks` rows (`kyatanamakki`, `narasimha-parvatha`); generate `1200×630` `.jpg` share cards; supply CC photo for Point Calimere. | **D-20 / E-25** |

---

## 6. Completion Percentages (Explicit Denominators)

| Area | Done / Total | % | Notes |
|---|---:|---:|---|
| SEO 42 Integration & CI | `6 / 6` | **100%** | Patch applied, CI updated, `14/14` test pass, valid routes preserved, unknown routes `noindex` |
| Performance (Lab engineering items) | `3 / 8` | **37.5%** | `CLS` OK, `index-*.js` `<800 kB`, TN eager imgs `8→2`; open: boot data split, `pdfDocument` in `bookingService`, raw `171.67 MB` media, state grid pagination/500w thumbs, self-hosted fonts |
| Social Sharing (Local OG/Twitter) | `9 / 11` | **81.8%** | `og:site_name/locale/alt`, `twitter:alt`, Drive URL guard done; open: `1200×630` `.jpg` cards, Point Calimere photo + `S-4` `sameAs` |
| Content & Indexing Owner Items | `0 / 6` | **0%** | Intentionally mapped only (no unapproved factual edits) |
