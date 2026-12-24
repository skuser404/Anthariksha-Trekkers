# 72 — Trek Landing Page SEO Acceptance

**Date:** `2026-12-23` · **Audited:** All **`25 / 25`** static treks in `src/data/trekCatalog.js` + `src/modules/design_team/pages/TrekItineraryPage.jsx`.

## 1. Full-Page Itinerary Route Acceptance (`TrekItineraryPage.jsx`)

| Requirement | Status | Evidence |
|---|:---:|---|
| Dedicated shareable full-page route (`/experiences/:slug`) | **PASS** | `AppRouter.jsx` renders `TrekItineraryPage` directly (all 11 modal callers removed) |
| Unique `<title>` & `<meta description>` | **PASS** | `trekMeta(...)` via `usePageTitle` + live crawl (`0` missing, `0` duplicate) |
| Exactly 1 primary `<h1>` | **PASS** | Live `217/217` + `TrekItineraryPage.jsx:322` (`<h1>{detail.title}</h1>`) |
| Accessible breadcrumb & internal links | **PASS** | `<nav aria-label="Breadcrumb">` (`Home / Experiences / {title}`) + `NearbyExplore` + jump links |
| Hero image eager + `fetchpriority="high"` | **PASS** | `TrekItineraryPage.jsx:288-295` |
| Booking CTA, Call, WhatsApp & coupon preview | **PASS** | `Book Now` → `BookingModal`, server-verified coupon preview, configured `useContactChannels()` |
| Unknown-trek `noindex, follow` guard | **PASS** | Integrated locally into `TrekItineraryPage.jsx` (strips canonical/og:url/hreflang/JSON-LD when `!loading && !detail && isLive`) |
| Pop-up suppression on trek pages | **PASS** | `AppRouter.jsx` suppresses `CampaignPopup` on `/experiences/:slug` |
| Chrome E2E verification (`25/25` static treks) | **PASS** | `e2e_itinerary.mjs`: `10/10 PASS` (0 dialogs, lightbox, Back/Forward, mobile `375×812`) |

## 2. Static Trek Catalogue Completeness Audit (`25` Published Static Treks)

| Field | Populated (of 25) | Owner Content Needed? |
|---|---:|---|
| `id`, `name`, `tag`, `region`, `difficulty`, `duration`, `distance`, `altitude`, `bestSeason`, `fromBangalore`, `highlights`, `itinerary`, `image` | **`25 / 25`** | Review regulated claims (Forest Dept/Aranya Vihaara) |
| `story` (rich overview narrative) | **`1 / 25`** (`kudremukh` only) | **Yes — 24 treks missing** |
| `included` | **`1 / 25`** (`netravati` only) | **Yes — 24 treks missing** |
| `pickupPoints` | **`1 / 25`** (`netravati` only) | **Yes — 24 treks missing** |
| `thingsToCarry` | **`1 / 25`** (`netravati` only) | **Yes — 24 treks missing** |
| `knowBeforeYouGo` | **`1 / 25`** (`netravati` only) | **Yes — 24 treks missing** |
| `faqs` | **`1 / 25`** (`netravati` only — 3 FAQs) | **Yes — 24 treks missing** |
| `policies` | **`1 / 25`** (`netravati` only) | **Yes — 24 treks missing** |
| `excluded` / `exclusions` | **`0 / 25`** | **Yes — all 25 missing** |
| `price` | **`0 / 25`** (loaded from `TREK_PRICES` / live DB `treks`) | Managed in Admin Control Room (intentional) |

*Note: Priority treks **Kudremukh**, **Netravati**, **Kyatanamakki**, and **Kumara Parvatha** all have live `HTTP 200`, self-canonical, 1 `<h1>`, and `TouristTrip` + `BreadcrumbList` JSON-LD. Only **Netravati** currently carries full static FAQs/pickup/packing/included/policies; the other 24 rely on Admin DB overrides or need owner-supplied content.*

## 3. Meta Description Truncation & Regulated Claims

- **Meta ellipsis:** All top treks (`kudremukh`, `kodachadri`, `tadiandamol`, `kumara-parvatha`, `netravati`, `skandagiri`, etc.) currently end with `…` in live `<meta name="description">`. Reword generator template in `src/config/seoMeta.js` to finish cleanly within `155` chars without trailing ellipsis.
- **Regulated facts (owner confirmation required — DO NOT invent or auto-edit):** Overnight rest-house/camp stays on Kumara Parvatha, permit-handling wording on Netravati/Gangadikal, night-trek/camping permissions, and seasonal closures must be verified against official Forest Department / Karnataka Tourism orders via the Admin panel.
