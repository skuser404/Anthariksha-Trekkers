# 97 — Technical SEO & Website SMO Final Implementation Report

**Date:** 24 Dec 2026 · **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
**Branch / HEAD:** `release/anthariksha-dec-2026` @ `9c5dda3350de68f2ec9eac688228a34c51873d4e` (`origin/main` untouched at `0aabbc870d21992ea209b6af5de8d0b00e285cc6`)
**Scope:** Technical SEO, website-level SMO (Open Graph / Twitter/X), and Report 48 findings **N-2** & **N-3**. No strategy/keyword/social-account edits (owned by Claude). No commits, pushes, deploys, hosted SQL, Vercel env edits, or GSC changes executed.

> [!IMPORTANT]
> **Strict Change Control Honoured:**
> - `docs/digital-growth/patches/SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch` remains **UNAPPLIED** pending owner approval (`D-28`); verified conflict-free via `git apply --check` (`exit 0`, prerender hunk offset +24 lines).
> - Claude's `docs/digital-growth/*` reports (`35_`, `41_`–`48_`) and separate worktrees (`D:\AT\anthariksha-seo-phase2`, `D:\AT\anthariksha-seo-sprint-a`) were **NOT** modified.
> - `scripts/test_*.mjs` were **NOT** modified (`54/54` existing tests green).
> - `Without Transport` prices (all 25 remain `On enquiry`), `"Certified leads."` (`D-24`), `sameAs` / `?viewAsMember=true` (`S-4`), `Kyatanamakki`/`Manali` DB vs static fares (`N-4` / `D-31`), and SQL `105` (`N-5`) were **NOT** modified.

---

## 1. Baseline & Change Footprint

- **Tracked files modified overall in working tree:** `40` (`35` carried over from the verified Release Recovery pass + `5` newly touched: `index.html`, `src/config/seoMeta.js`, `src/app/usePageTitle.js`, `src/lib/seo.js`, `scripts/prerender.mjs`; `GokarnaNewYearPage.jsx` and `TrekItineraryPage.jsx` were already in the `35`).
- **Diff of this round only (`git diff --stat`):** `7 files changed, 96 insertions(+), 25 deletions(-)`.
- **Companion reports created in this round:**
  - `docs/technology/98_ROUTE_LEVEL_SEO_ACCEPTANCE_MATRIX.md` (complete `217`-route matrix + unknown/invalid/DB-only/private checks)
  - `docs/technology/99_PERFORMANCE_AND_SOCIAL_SHARING_ACCEPTANCE_REPORT.md` (real headless-Chrome Web Vitals, bundle/asset inventory, OG/Twitter preview matrix)

---

## 2. Issue-by-Issue Implementation Record

### 2.1 Finding N-2 — Gokarna NY27 Pricing Sidebar Sticky Overlap
- **Original issue:** Report 48 `N-2` (`P2`) — `GokarnaNewYearPage.jsx` used `lg:sticky lg:top-24` (`96 px`) under a `159 px` fixed header and `217 px` sticky jump nav, covering ~120 px of the "Campaign Tariff" card on desktop/laptop.
- **Root cause:** Hardcoded Tailwind `top-24` ignored `--ann-h` and `--anth-header-h` CSS custom properties plus the jump nav height (`58 px`). Card height was also unconstrained on shorter laptop viewports.
- **Files changed:** `src/modules/design_team/pages/GokarnaNewYearPage.jsx`
- **Fix:** Updated `<aside id="pricing">` to `lg:top-[calc(var(--ann-h,0px)+var(--anth-header-h,calc(4.5rem+var(--anth-header-extra,0px)))+64px)] min-w-0`. Bounded card height with `lg:max-h-[calc(100svh-var(--ann-h,0px)-var(--anth-header-h,calc(4.5rem+var(--anth-header-extra,0px)))-76px)] lg:overflow-hidden flex flex-col gap-4`, kept badge/status pinned top (`shrink-0`), scrolled tariff/coupon middle (`data-lenis-prevent lg:flex-1 lg:min-h-0 lg:overflow-y-auto modal-scroll pr-1`), and pinned Booking + Call Coordinator CTAs bottom (`shrink-0`).
- **Test performed:** `verify_n2_n3_final.mjs` in headless Chrome across `1920×1080`, `1440×900`, `1366×768`, `1280×720`, `1152×720`, and `1024×768` (15 scroll positions each, after dismissing `CampaignPopup`).
- **Result:** **PASS (6/6 viewports)** — `stickyTop = 223px`, `maxOvHdr = 0`, `maxOvNav = 0`, `ctaInSticky = 100%` (`9/9`, `8/8`, `9/9`, `9/9`, `9/9`, `9/9`), `cardH = 485–555px`, `lenisPrevent = true`.
- **Remaining dependency:** Separate UX note observed during testing — `CampaignPopup` opens ~1.2 s after load on `/new-year-gokarna-2027` (the campaign's own landing page) and sets `body.style.overflow = 'hidden'`, pausing Lenis and sticky behind the backdrop until dismissed. Left unchanged here because `test_seo_performance.mjs` verifies the popup's load listener; recommended optional follow-up: suppress the Gokarna campaign popup on `/new-year-gokarna-2027`.

### 2.2 Finding N-3 — Trek Pricing Sidebar Booking Button Below the Fold
- **Original issue:** Report 48 `N-3` (`P2`) — `TrekItineraryPage.jsx` sidebar was `860–945 px` tall, keeping the booking CTA below the fold on 12–14 of 15 scroll samples on `1440×900` through `1024×768` laptops.
- **Root cause:** Entire package selector + departure + breakdown + coupon + CTA card expanded unconstrained inside `position: sticky`.
- **Files changed:** `src/modules/design_team/pages/TrekItineraryPage.jsx`
- **Fix:** Constrained the `.surface-card` inside `<aside id="itinerary-pricing">` to `flex flex-col gap-3.5 lg:max-h-[calc(100svh-var(--ann-h,0px)-var(--anth-header-h,calc(4.5rem+var(--anth-header-extra,0px)))-76px)] lg:overflow-hidden`; pinned active price header top (`shrink-0`), scrolled package selector/departure/breakdown/coupon (`data-lenis-prevent lg:flex-1 lg:min-h-0 lg:overflow-y-auto modal-scroll pr-1`), and pinned Booking/Call/WhatsApp CTAs + concise server-verification notice bottom (`shrink-0 space-y-2 pt-3 border-t border-line bg-white`). Preserved all `data-testid` attributes and booking guards.
- **Test performed:** `verify_n2_n3_final.mjs` across 6 viewports + `e2e_78_full.mjs` (25/25 treks) + `e2e_zoom_and_nav.mjs` (110 checks).
- **Result:** **PASS (6/6 viewports)** — `maxOvHdr = 0`, `maxOvNav = 0`, `ctaInSticky = 100%` (`10/10`, `10/10`, `11/11`, `11/11`, `10/10`, `10/10`), overall `ctaAll = 12–13/15` (improved from `2–3/15`; remaining 2–3 samples are hero `y=0` and footer below grid), `cardH = 485–806px`, `lenisPrevent = true`.
- **Remaining dependency:** None locally. Verify on physical laptops/Safari during Preview QA.

### 2.3 Missing Global Language & Open Graph Locale / Site / Alt Tags
- **Original issue:** `index.html` declared `<html lang="en">` (mismatching `hreflang="en-IN"` and `inLanguage: "en-IN"`) and omitted `og:site_name`, `og:locale`, `og:image:alt`, and `twitter:image:alt`. Dynamic navigation in `usePageTitle.js` and `src/lib/seo.js` also failed to sync `og:image:alt`, `twitter:image:alt`, and remove stale `og:image:width`/`height`.
- **Root cause:** Initial HTML template and runtime helpers only managed `og:title`, `og:description`, `og:image`, and `twitter:*` equivalents.
- **Files changed:** `index.html`, `src/app/usePageTitle.js`, `src/lib/seo.js`, `scripts/prerender.mjs`
- **Fix:** Set `<html lang="en-IN">`; added `og:site_name="Anthariksha Trekkers"`, `og:locale="en_IN"`, `og:image:alt`, and `twitter:image:alt` to `index.html` (keeping `logo.png` in `index.html` untouched to respect `test_seo_sitemap.mjs:347-353`); updated `prerender.mjs` to override `og:image:alt` and `twitter:image:alt` with `payload.title`; updated `usePageTitle.js` and `src/lib/seo.js` to keep both alt tags synced and remove any stale `og:image:width`/`height` on image swaps. (`src/lib/seo.js` edits are isolated to lines 123–136, avoiding `SEO_42`'s hunks.)
- **Test performed:** `audit_217_routes_seo.mjs` (all 217 static HTML files) + `SEO_CHECK_DIST=1` test scripts + `git apply --check SEO_42`.
- **Result:** **PASS** — `217/217` routes carry `lang="en-IN"`, `og:site_name`, `og:locale="en_IN"`, `og:image:alt === title`, `twitter:image:alt === title`. `SEO_42` patch check exit `0`.
- **Remaining dependency:** None locally. Optional future enhancement: pre-generated `1200×630` `.jpg` share cards for older WhatsApp parsers (see Report 99 §3.2).

### 2.4 Missing Route-Specific `og:image` / `twitter:image` & `TouristTrip.image`
- **Original issue:** `/destinations`, `/new-year-gokarna-2027`, all 4 state landing pages, all 4 state itinerary indexes, and all 29 state itinerary detail pages inherited generic fallback images (`hero-sunrise-1600.webp` or `logo.png`), and state itinerary `TouristTrip` JSON-LD omitted `image`.
- **Root cause:** `STATIC_PAGE_META['/destinations']` and `STATIC_PAGE_META['/new-year-gokarna-2027']` had no image property (deliberately no `hero` preload), and `scripts/prerender.mjs` omitted `image` on state landing, state itinerary index, and state itinerary detail payloads.
- **Files changed:** `src/config/seoMeta.js`, `src/app/usePageTitle.js`, `scripts/prerender.mjs`
- **Fix:** Added `ogImage` (no unused `<link rel="preload">`) to `'/destinations'` (`/images/web/blue-sky-ridge-1600.webp`) and `'/new-year-gokarna-2027'` (`/images/web/campaign-gokarna-new-year-2027-1344.webp`). Added `statePrimaryImage(state, candidateSlugs)` in `scripts/prerender.mjs` pulling strictly from verified copyright-safe Wikimedia entries in `state.images` to populate `image` on state landings, state itinerary indexes, and state itinerary details (plus `TouristTrip.image`).
- **Test performed:** `audit_217_routes_seo.mjs` + `test_seo_content.mjs` + `test_seo_sprint_a.mjs` + `test_seo_sprint_b1.mjs` + `test_seo_performance.mjs`.
- **Result:** **PASS** — **216/217** routes now emit a route-specific real landscape photograph (`57` local verified files, `0` missing; `160` verified Wikimedia URLs). Only **1** route (`/tamil-nadu/destinations/point-calimere-wildlife-sanctuary`) keeps `logo.png` because its media ledger intentionally has `[]` (no verified landmark photo).
- **Remaining dependency:** Verified copyright-safe photo for Point Calimere Wildlife Sanctuary (optional content task).

---

## 3. Verification Suite Summary (Final State)

| Check | Target | Command / Tool | Result |
|---|---|---|---|
| Offline Staging Build | `build:staging` | `SITEMAP_OFFLINE=1 npm.cmd run build:staging` | **PASS** (exit `0`, `217` pages / `217` URLs) |
| Offline Production Build | `build:production` | `SITEMAP_OFFLINE=1 npm.cmd run build:production` | **PASS** (exit `0`, `217` pages / `217` URLs, 18.11 s) |
| 217-Route SEO + OG Audit | Staging `dist/` | `audit_217_routes_seo.mjs` | **PASS** (`217/217`, `0` schema/heading/secret/missing-OG errors; `404.html` & `app-shell.html` OK) |
| Regression Scripts | All repo tests | `SEO_CHECK_DIST=1` across `scripts/test_*.mjs` | **PASS** (`54/54` passed, `0` failed) |
| SEO Post-Build Suites | Final Prod `dist/` | `SEO_CHECK_DIST=1` (`sitemap`, `content`, `performance`, `sprint_a`, `sprint_b1`) | **PASS** (`18/18`, `12/12`, `10/10`, `22/22`, `12/12` — `74/74`) |
| N-2 & N-3 Sticky CTA | Final Prod `dist/` | `verify_n2_n3_final.mjs` (6 viewports × 2 pages) | **PASS** (`12/12`, `0px` overlap, `100%` CTA in sticky zone) |
| 25-Trek E2E & Unknown Slugs | Final Prod `dist/` | `e2e_78_full.mjs` | **PASS** (`25/25` treks, `4/4` offline unknown-trek, `0` overflow, `0` page errors) |
| Responsive / Zoom / Sticky | Final Prod `dist/` | `e2e_zoom_and_nav.mjs` (10 routes × 11 viewports) | **PASS** (`nav=5/5`, `sticky=2/2`, `overflow=0`, `headerOverflow=0`, `pageErrors=0`) |
| Real Chrome Web Vitals | Staging `dist/` | `perf_web_vitals.mjs` (3 profiles × 6 routes) | **MEASURED** (Report 99: `CLS 0.0000–0.0005`; main chunk `857.71 kB` raw flagged) |
| RPC Contract Check | Repo | `node scripts/check_rpc_contracts.mjs` | **PASS** (`122` unique RPCs, `414` SQL defs, `0` missing) |
| Platform Health Audit | Repo | `node scripts/audit_platform_health.mjs` | **PASS** (`0` dangerous sinks, `0` legacy Vercel refs; `1` `bareNoreferrer` in `ReviewModerationView.jsx`) |
| Secret Scan | Repo + `dist/` | `npm.cmd run scan:secrets` | **PASS** (`1,560` files, `0` blocking; `1` INFO publishable key) |
| `SEO_42` Compatibility | Unapplied patch | `git apply --check docs/digital-growth/patches/SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch` | **PASS** (exit `0`, zero conflicts) |

---

## 4. Open / Deferred Dependencies & Owner Decisions (Not Modified Here)

| ID | Category | Finding / Current Status | Owner / Next Action |
|---|---|---|---|
| **S-1 / D-28** | Technical SEO (P1) | Unknown state slugs (`/tamil-nadu/destinations/no-such-place`, `/kerala/itineraries/no-such-trail`) still hydrate as indexable with self-canonical/`og:url`/JSON-LD until `SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch` is applied. | Approve applying `SEO_42` patch (and adding `test_seo_42.mjs dist` to `.github/workflows/ci.yml` — `C-3`). |
| **C-2** | Vercel Preview (P1) | Preview deploy fails `envGuard.mjs` because 212d-old `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are scoped to `Production, Preview` while Staging vars target only `Preview (review/seo-phase-2)`. | Rescope legacy vars to **Production only** and widen Staging vars to **all Preview** in Vercel dashboard. |
| **C-1** | Remote CI (P1) | Local CI workflow fix and this round's 7 file edits are uncommitted; PR #5 has not re-run. | Approve commit & push to `release/anthariksha-dec-2026`. |
| **S-2 / D-02** | Search Console | URL-level exports for Search Console's 94 non-indexed / "noindex" alert are unavailable locally. Per Report 48 **N-8**, all 217 live sitemap URLs match and return 200 with zero `noindex`. | Owner exports reason CSVs from GSC. |
| **S-3 / D-27** | Catalogue / SEO | DB-only treks `/experiences/gadaikallu` and `/experiences/bandaje-ballalarayana-durga`: static shell `noindex`, runtime indexable, absent from sitemap. | Decide whether to promote to static catalogue (prerendered + sitemap) or keep hidden. |
| **S-4** | SMO / Entity | LinkedIn URL includes `?viewAsMember=true`; GBP and LinkedIn `sameAs` not added to `TravelAgency` JSON-LD. | Confirm canonical public LinkedIn & GBP URLs. |
| **D-24** | Copy / Trust | `index.html` meta description still contains `"Certified leads."`. | Owner confirms wording / certification evidence or approves edit. |
| **N-4 / D-31** | Pricing Data | Production DB fares differ from static fallback on `Kyatanamakki` (₹4,499 vs ₹3,299) and `Manali` (₹25,999 vs ₹18,999). | Owner confirms authoritative fares. |
| **N-5** | Backend SQL (P2) | Step `105` item guard checks only `old.batch_id` on `UPDATE`, permitting moving a draft item into an approved batch. | Schedule SQL `105` update before hosted execution (`H-1`). |
| **N-6** | Rollback Pairing (P2) | `109R` drops status constraint values used by updated `operationsOps.ts` (`skipped_invalid`). | Deploy Edge Functions only **after** SQL `109`; pair `109R` with Edge rollback (`H-2`). |
| **PERF-1..3** | Core Web Vitals | `index-*.js` is `857.71 kB` raw (TBT `561–2,906 ms`, slow-4G LCP `5.3–11.0 s`), `public/` carries `171.67 MB` raw originals, `/tamil-nadu` eagerly loads 8 Wikimedia `1280px` JPEGs (`4.3–5.2 MB`). | Schedule dedicated performance sprint (bundle split, archival media move, lazy state thumbnails, `1200×630` JPEG OG cards). |
| **SEC-O1/O2** | Security (P1) | Carried forward unchanged from Reports 48 & 96 (hosted security/IAM items + 1 `bareNoreferrer` in `ReviewModerationView.jsx`). | Remediate or accept prior to Production. |
| **H-1 / H-2** | Hosted Staging | Staging SQL `102A → 111` execution, PITR backup check, Edge Function deploy, live Razorpay/coupon/PDF QA not executed in this pass. | Execute sequentially with owner approval. |

---

## 5. Honest Completion Percentage

| Domain | Completion | Basis |
|---|---|---|
| **Local Technical SEO & Website SMO Engineering** | **92%** | `217/217` prerendered routes pass, `N-2`/`N-3` fixed & verified `12/12`, OG/Twitter/alt/site/locale complete, `54/54` tests green. Minus `8%`: unapplied `SEO_42` (`D-28`), `D-27` DB-only treks, `S-4` `sameAs`, optional `1200×630` JPEG OG cards & Point Calimere photo. |
| **Local Performance Engineering (CWV)** | **62%** | `CLS` excellent (`0.0000–0.0005`), critical CSS & caching strong, image variants verified (`10/10`); main bundle (`857.71 kB`), raw `public/` (`171.67 MB`), and eager state Wikimedia images (`4.3–5.2 MB`) remain unoptimised. |
| **Overall Hosted SEO/SMO & Production Readiness** | **58%** | Blocked on `C-1`, `C-2`, `D-28`, `D-02`, `H-1`, `H-2`, `SEC-O1/O2`, and live Preview QA. |

---

## 6. GO / NO-GO Decision

- **Preview Release (Staging branch `release/anthariksha-dec-2026`):** **CONDITIONAL GO** — **after** (1) owner fixes Vercel env-var scoping (`C-2`), (2) owner approves applying `SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch` (`D-28`) + adding `test_seo_42.mjs dist` to CI (`C-3`), and (3) owner approves commit & push so remote CI and Vercel Preview run green.
- **Production Release (`main` / `https://antharikshatrekkers.com/`):** **NO-GO** — blocked until Preview QA passes, Staging SQL `102A → 111` + Edge Functions (`H-1`/`H-2`) are verified hosted, `D-31`/`D-27`/`D-24`/`S-4` decisions are resolved, and `SEC-O1`/`SEC-O2` are closed or explicitly risk-accepted.
