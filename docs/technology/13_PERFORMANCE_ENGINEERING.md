# 13 — Performance Engineering

**Date:** 2026-12-22 · **Scope:** Bundle size, code splitting, Realtime/API efficiency, media delivery, caching (SEO strategy excluded).

## 1. Measured Before-and-After Bundle Deltas (`build:production`, `SITEMAP_OFFLINE=1`)

| Chunk | Audit Baseline | Final Build (`task-5488`) | Gzip | Delta |
| --- | ---: | ---: | ---: | ---: |
| **`AdminRouter`** | `1,009.6 KiB` | **`106.9 KiB`** (`109,513 B`) | `33.06 kB` | **`-89.4%`** (`React.lazy()` on ~38 admin views) |
| **`andhraPradeshItineraries`** | `475.8 KiB` | **`378.1 KiB`** (`387,193 B`) | `79.09 kB` | **`-20.5%`** (cleaner chunk boundaries) |
| **`stateTourism`** | `~251 KiB` | **`251.2 KiB`** (`257,254 B`) | `73.78 kB` | Stable |
| **`supabase-vendor`** | `~205 KiB` | **`205.6 KiB`** (`210,497 B`) | `54.55 kB` | Stable |
| **`index` (CSS)** | `~177 KiB` | **`176.9 KiB`** (`181,146 B`) | `30.04 kB` | Stable |
| **`ThemeStudioView`** (lazy) | Inside `AdminRouter` | **`174.0 KiB`** (`178,137 B`) | `50.09 kB` | Split out of initial admin load |
| **`react-vendor`** | `~161 KiB` | **`160.6 KiB`** (`164,423 B`) | `53.64 kB` | Stable |
| **`motion-vendor`** | `~121 KiB` | **`120.8 KiB`** (`123,675 B`) | `41.28 kB` | Stable |
| **`index` (JS)** | `812.2 KiB` | **`814.7 KiB`** (`834,253 B`) | `245.50 kB` | `+2.5 KiB` (boundaries, preload guard, consent chain, error sanitizers) |

*Build speed:* Staging `28.00s`; Production offline `16.59s` (`217` prerendered static pages).

## 2. Database, Realtime & Network Optimisations Completed

- **Dashboard Realtime Storm (`GAP-M01`):** Replaced wildcard `{ event: '*', schema: 'public' }` (8 queries per mutation) with 4 explicit tables (`treks`, `bookings`, `gallery_images`, `announcements`) debounced at `1000ms`.
- **Trek Lead Refetch Loop (`GAP-M04`):** Removed `selectedParticipantId` from fetch `useCallback` dependencies (eliminated 15+ queries per participant click).
- **Root Media Caching (`GAP-M03` partial):** Added `Cache-Control: public, max-age=604800, stale-while-revalidate=86400` in `vercel.json` for root `.mp4/.webm/.png/.jpg/.jpeg/.webp/.svg/.ico` media.

## 3. Highest-Impact Remaining Performance Backlog (`audit_platform_health.mjs`)

1. **`public/` Media Footprint (`197` files, `164.39 MB`, `17` filenames with spaces):**
   - Top 5 largest: `public/Kudremukh Trek.mp4` (`19.81 MB`), `public/green_hilltop.mp4` (`13.36 MB`), `public/images/blue-sky-ridge.jpg` (`11.49 MB`), `public/tags-background.mp4` (`10.48 MB`), `public/images/green-ridge.jpg` (`9.45 MB`).
   - **Action (owner approval required for CDN/Storage host):** Stream `.mp4` videos from CDN/Storage (HLS/compressed MP4), convert multi-MB `.jpg`/`.png` to WebP/AVIF `< 300 KB`, normalize spaced filenames.
2. **Main `index` JS Chunk (`814.7 KiB`):** Lazy-load homepage festival scene engine and `pdfDocument.js` to push `index` below `350 KiB`.
3. **Itinerary Bundle (`andhraPradeshItineraries` `378.1 KiB`):** Split per-route itinerary payloads.
4. **Admin Query Pagination (`TicketBookingManagementView.jsx`):** Replace mount-time concurrent `limit(200..500)` reads with lazy per-tab server-side pagination.
5. **Lighthouse CI / Real Web Vitals:** Measure mobile LCP/INP/CLS once Playwright/Lighthouse CI is approved.
