# 68 — Google Indexing Remediation Matrix

**Date:** `2026-12-23` · **Baseline GSC Numbers (Owner-Supplied, Date Range Unconfirmed):** `34` clicks · `182` impressions · `65` indexed · **`193` not-indexed**.

> [!IMPORTANT]
> **Data Honesty Gate:** **Zero Google Search Console URL export CSVs exist anywhere in `D:\AT\`.** Therefore, this matrix **does NOT fabricate individual URLs for the 193 excluded rows**. Below are: (1) every live-verified URL class and HTTP/robots behaviour, (2) the **fixed** technical soft-404 bug in `TrekItineraryPage.jsx`, and (3) the exact owner export checklist needed to classify all 193 rows 1-by-1.

---

## 1. Live Probe Verification & Indexing Classification

| Probe URL | HTTP | `X-Robots-Tag` | Static `<meta robots>` | Canonical | Classification | Action |
|---|---:|---|---|---|---|---|
| `https://antharikshatrekkers.com/` (and all `217` sitemap URLs) | `200` | *(none)* | *(none)* | Self-canonical | **Indexable and important** | Keep in sitemap; request indexing for priority Karnataka treks once GSC export reviewed |
| `/experiences/kudremukh?utm_source=test` | `200` | *(none)* | *(none)* | `/experiences/kudremukh` | **Canonicalised elsewhere** (query-stripped) | Correct by design; do **not** index |
| `/experiences/kudremukh/` | `308` | *(none)* | *(none)* | *(redirect → `/experiences/kudremukh`)* | **Redirected** | Correct (`trailingSlash: false`) |
| `/refund-policy` | `308` | *(none)* | *(none)* | *(redirect → `/cancellation-refund-policy`)* | **Redirected** | Correct permanent 308 |
| `/campaigns/gokarna-new-year-2027` | `308` | *(none)* | *(none)* | *(redirect → `/new-year-gokarna-2027`)* | **Redirected** | Correct permanent 308 |
| `/login`, `/register`, `/search`, `/wishlist`, `/verify-certificate` | `200` | `noindex, nofollow` | `noindex, follow` | *(none)* | **Noindex by design** | Correct — crawlable so Google obeys `X-Robots-Tag` |
| `/review` | `200` | `noindex, nofollow` | `noindex, follow` | *(none)* | **Noindex by design** | Correct (`Referrer-Policy: no-referrer`) |
| `/control-room`, `/trek-lead`, `/antariksha-control-panel` | `200` | `noindex, nofollow, noarchive, nosnippet` | `noindex, follow` | *(none)* | **Noindex by design + robots-disallowed** | Correct (`Cache-Control: no-store`) |
| `/sitemap-1.xml` | `404` | *(none)* | `noindex` | *(none)* | **Retired / Not Found** | Correct (`404`) |
| **`/experiences/nonexistent-trek-seo-probe`** | `200` | *(none)* | `noindex, follow` | *(none)* | **Soft 404 (SPA shell)** | **FIXED locally in `TrekItineraryPage.jsx`** (see §2) |
| **`/destinations/nonexistent-place-seo-probe`** | `200` | *(none)* | `noindex, follow` | *(none)* | **Soft 404 (SPA shell)** | Sprint A `DestinationsRoutePage` / `seoRoutes` follow-up |

---

## 2. Unknown-Trek Guard Integrated into Full-Page Itinerary Route

**Defect found:** On old live `main`, `/experiences/nonexistent-trek-seo-probe` served static `app-shell` with `<meta name="robots" content="noindex, follow">`, **but** once React hydrated, `SeoManager.jsx` → `applyRouteSeo()` treated *any* slug matching `SLUG_PATTERN` as indexable and replaced `noindex` with a self-canonical.

**Fix applied (`src/modules/design_team/pages/TrekItineraryPage.jsx`):**
- Destructured `isLive` from `useCatalog()` (no Sprint A shared file modified — **zero merge conflict**).
- When `!loading && !detail && isLive` (live catalogue loaded and slug is neither static nor database-only), the page immediately:
  - Enforces `<meta name="robots" content="noindex, follow">`.
  - Removes `link[rel="canonical"]`, `link[rel="alternate"][hreflang="en-IN"]`, `meta[property="og:url"]`, and stale `script[type="application/ld+json"][data-seo-path]`.
- When navigating from a missing slug to a real trek, `markedNoindexRef` triggers `applyRouteSeo(document, pathname, search, ...)` cleanly.
- Verified: `test_itinerary_and_coupon.mjs` **`15/15 PASS`**, `test_seo_sitemap.mjs` **`16/16 PASS`**, `test_seo_content.mjs` **`12/12 PASS`**.
- **Handover note for Sprint A merge:** When `review/seo-sprint-a` merges, swap this local `useEffect` in `TrekItineraryPage.jsx` for Sprint A's shared `useTrekPageSeo(slug, Boolean(detail), isLive)` helper so one central mechanism handles both routes and modals.

---

## 3. Classification Framework for Owner's 193 Excluded GSC URLs

Once the owner exports **Search Console → Indexing → Pages → Export** (each exclusion reason CSV) into a git-ignored folder outside `docs/`, map every row into these exact 12 buckets:

1. Indexable and important *(target: fix & resubmit)*
2. Duplicate *(expected if `?utm_*`, `http://`, `www.`)*
3. Canonicalised elsewhere *(expected if query/alias)*
4. Redirected *(expected for trailing-slash / `vercel.app` / legacy 308s)*
5. Retired *(confirm 404/410)*
6. Noindex by design *(expected for customer/auth/review/admin)*
7. Crawled — currently not indexed *(prioritise thin content & `…`-truncated meta fixes)*
8. Discovered — currently not indexed *(improve internal links from `/` & Karnataka hub)*
9. Blocked by `robots.txt` *(verify only staff portals appear here)*
10. Soft 404 *(verify `/experiences/<bad>` stays `noindex, follow` after deploy)*
11. Server or rendering error (`5xx` / JS exception)
12. Unknown — requires individual URL Inspection

**External-outcome note:** Google's crawl/index decisions happen outside our codebase; submission dates and post-crawl status must be recorded separately after deploying the integrated build.
