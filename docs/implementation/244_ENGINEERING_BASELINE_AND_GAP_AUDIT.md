# 244 — Engineering Baseline and Gap Audit

- **Date:** 2026-12-26 02:44 IST
- **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
- **Branch / HEAD:** `release/anthariksha-dec-2026` @ `28923aa6d8218eb6f59729a9a0d4c5e5bfb398ac`
- **Working Tree (Verified Live):** `46` modified tracked files, `37` untracked files/dirs (`83` total before this pass's new Reports `244–251` and `DUAL_MODEL_EXECUTION_STATUS.md`).
- **Supabase Link State (`supabase projects list`, read-only):**
  - Staging `uygidabjpzbcmmgwnrku` — `ACTIVE_HEALTHY`, PG `17.12.0.002`, `linked: true`
  - Production `nyeuhreixmpajemmhhwb` — `ACTIVE_HEALTHY`, PG `17.11.0.003`, `linked: false` (**strictly untouched**)
- **Supabase CLI:** `v3.7.0`
- **Marketing Handover Source:** `D:\AT\anthariksha-marketing-drafts\docs\marketing\` (read-only; Claude's workspace untouched).

---

## 1. Completed Baseline (Verified Against Current Source)

| Area | Status | Verified Evidence |
| --- | --- | --- |
| Explore Navigation (zero Explore popups) | Complete (Local) | `src/lib/explorePlaces.js` clean vs `HEAD`; `test_explore_navigation_e2e.mjs` (`8/8`). |
| Trek & State Itinerary Approval Workflow | Complete (Local) | `ItineraryApprovalAlert.jsx`, `treks.js`, `stateTourism.js`, `unifiedCatalog.js`, `StateItineraryDetailPage.jsx`, `ItineraryEditor.jsx`, SQL `120`/`120V`/`120R`. |
| Mobile `ContactUsFloat` & `CountdownPill` (`VD-10a`) | Complete (Local) | `44×44` circular mobile FAB (`md:+` pill), `0 px²` overlap across `320`–`1440` px. |
| Overlay & Popup Sequencing (`VD-10b`) | Complete (Local) | `PROMO_MODAL_SHOWN_SESSION_KEY` + `PROMO_MODAL_VISIBILITY_EVENT` in `AnnouncementBanner.jsx`, `CampaignPopup.jsx`, `CookieConsent.jsx`. |
| Regional Festival Engine & Admin DB Sync | Complete (Local) | `42` festivals / `14` regions + `ALL_INDIA` neutral default; `RegionalFestivalPanel.jsx` loads/reloads `site_regional_festivals` (SQL `119`), honest origin badges, `29 Feb`/duplicate/slug validation. |
| Admin RBAC (`TamilNaduTourismView`, `PlanningRequestsView`, `MessagesView`) | Complete (Local) | Scoped `cms.publish` and `bookings.update` guards enforced; zero raw zero-arg `canMutate()` calls. |
| Skandagiri Release Protection (`EH-14`) | Complete (Local) / Pending Deploy | `src/data/trekCatalog.js:259` sets `availabilityStatus: 'coming_soon'`, `isOpen: false`, `bookable: false`, `bestSeason: 'Upcoming — Dates TBA'`. `dist/experiences/skandagiri.html` has `hasBookNow=false`, `has1899=false`, `hasYearRound=false`. |

---

## 2. Gaps Identified During This Baseline Audit

| ID | Category | Finding | Severity | Disposition |
| --- | --- | --- | :---: | --- |
| `ADM-RBAC-03` | Admin RBAC | `AnnouncementManager.jsx` lacked client-side `cms.create` / `cms.edit` / `cms.publish` guards (relied on RLS only). | Low | **FIXED in this pass** |
| `PERF-EH05` | Performance | `TrekItineraryPage.jsx:310` rendered `sizes="100vw"` (bypassing `capPhoneSizes`), causing mobile `412px @2x` to throw away preloaded `ridge-peak-800.webp` (65 KB) and double-download `ridge-peak-1600.webp` (267 KB = 332 KB total). | Medium | **FIXED in this pass** (`sizes="(max-width: 640px) 260px, 100vw"`) |
| `SEC-DEP-01` | Dependencies | `npm audit --omit=dev`: `react-router` / `react-router-dom` (1 High ReDoS `GHSA-x8j4-g9rr-8j87`, 3 Moderate; requires major v7 upgrade). | High (Prod dep) | **Open — Owner Approval / Dedicated Branch Upgrade** |
| `SEC-DEP-02` | Dependencies | `npm audit` (dev only): `vite` (1 Critical dev-server RCE `GHSA-p4f5-76q4-ffq7`, multiple `launch-editor` Windows advisories; requires major v8), `esbuild` (Moderate). | Critical (Dev only) | **Open — Owner Approval / Dedicated Branch Upgrade** |
| `SEO-EH01/02` | SEO Metadata | Verified `176/217` descriptions end in `…` (`23` trek, `124` stateDest, `29` stateItn). `SEO-P1_trek_metadata.patch` dry-runs cleanly (`exit 0`). | Medium | **Pending Owner Approval (`D-M17`, `D-M19`)** |
| `SEO-EH03` | Routing / 404 | `vercel.json` catch-all rewrites return HTTP `200` for unknown `/experiences/<slug>` and `/destinations/<slug>` (soft 404). | Medium | **Pending Owner Routing Approval** |
| `SEO-EH04` | SEO Titles | `10/217` state itinerary titles are `61–68` chars (`>60`). | Low | **Pending Owner (`D-M19`)** |
| `SEO-EH06` | Social Metadata | `160/217` state pages reference Wikimedia `og:image` URLs. | Medium | **Pending (build-time crop pipeline)** |
| `SEO-EH07` | Content Depth | Trek pages carry median `249` static words (`min 232 kurinjal`, `max 408 netravati`). | Medium | **Pending Verified Facts (`D-M21`)** |
| `CNT-EH13` | Content Safety | `trekCatalog.js` holds `4` swim mentions, `1` `"dangerously awesome"`, `1` Shesha overnight line; `cms.js:53` lists Netravati as `Easy-Moderate` while `trekCatalog.js:153` lists `Difficult`. | High (Safety/Trust) | **Pending Owner Copy/Fact Approval (`D-M7`, `D-M21`, `D-M27`)** |
| `DATA-EH16` | Admin Data | Second phone `+91 91878 76375` is NOT in source code (`+91 99027 04361` only) — confirmed coming from hosted DB campaign data. | Medium | **Pending Owner (`D-M29`)** |
| `ENV-CMP-01` | Compliance | `src/config/complianceConfig.js:39` still holds `[PENDING BUSINESS CONFIRMATION — grievance email]`. | Medium | **Pending Owner Email Confirmation** |
| `PERF-MEDIA-01` | Asset Hygiene | `public/` contains ~20 MB `Kudremukh Trek.mp4`, ~13.7 MB `green_hilltop.mp4`, ~11.8 MB `blue-sky-ridge.jpg`, ~1.5 MB `logo.png`, ~1 MB `pongal-harvest-hero.jpg`. | Medium | **Pending Asset Optimization Decision** |
| `PERF-TS36` | Network Payload | `CmsProvider` (`src/lib/cms.js:169`) fetches `destinations.select('*')` on every page mount. | Medium | **Planned follow-up optimization** |
| `ENV-LIVE-01` | Live Staging | Preview not deployed; SQL `117`/`118`/`119`/`120` not executed/verified live; OAuth/email not live-tested. | Gate | **Owner Approval Gate** |

---

## 3. Claude Handover Classification Summary (`FINAL_HANDOVER_FOR_ANTIGRAVITY.md`, 26 Dec 2026)

- **Already Fixed in Release Branch (`28923aa` + local tree, pending deploy):** `EH-14` (code side — DB values must still be verified live), `EH-17` (`sameAs` already includes LinkedIn), `EH-19` (state landings already link to `/itineraries`; Bandaje district mapping differs — see Report 249), `TS-38` (`0` pages use `logo.png` as `og:image`).
- **Fixed in This Pass:** `EH-05` mobile hero preload mismatch (`TrekItineraryPage.jsx:310`), `ADM-RBAC-03` (`AnnouncementManager.jsx`).
- **Pending Owner Decision / Approval:** `EH-01`, `EH-02`, `EH-04`, `EH-08`, `EH-10`, `EH-11`, `EH-12`, `EH-13`, `EH-16`, `EH-18` (Vercel domain setting).
- **Pending Future Engineering Sprint:** `EH-03` (build-time slug rewrites for true 404), `EH-06` (self-hosted 1200×630 `og:image`), `EH-07` (full static trek content once facts approved), `EH-09` (after GBP verification `D-19`), `EH-15` (already visible at `331px` first screen on release branch — verify post-deploy).
