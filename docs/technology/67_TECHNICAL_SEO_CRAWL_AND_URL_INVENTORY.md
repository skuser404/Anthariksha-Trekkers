# 67 — Technical SEO Crawl & URL Inventory

**Date:** `2026-12-23` (`2026-12-22 20:09 UTC` live crawl) · **Production:** `https://antharikshatrekkers.com/` (old `main` @ `0aabbc8`)
**Owner:** Antigravity (Technical SEO & Website Growth Engineering Lead) · **Mode:** Read-only live crawl + multi-worktree repository audit (no commits, pushes, merges, or deployments).

---

## 1. Worktree & Shared-File Safety Audit

| Worktree | Branch @ Commit | Working Tree |
|---|---|---|
| `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` | `main` @ `0aabbc8` | Substantial uncommitted engineering work (incl. `TrekItineraryPage.jsx`, `vercel.json`, `AppRouter.jsx`, protected 5 files) |
| `D:\AT\anthariksha-seo-phase2` | `review/seo-phase-2` @ `d778a8e` | Uncommitted `.gitignore`, `SEO_11`, `SEO_15`, `SEO_16`, `seo_preview_check.mjs` (Preview failed) |
| `D:\AT\anthariksha-seo-sprint-a` | `review/seo-sprint-a` @ `d778a8e` | Uncommitted Sprint A changes (10 tracked + 3 new files incl. `useTrekPageSeo.js`, `test_seo_sprint_a.mjs`) |

**Verified `git diff --name-only` overlaps (handover required before merging):**
- **Main vs Phase 2:** `scripts/test_ny27_static_availability.mjs`, `src/components/CampaignPopup.jsx`, `src/modules/design_team/home/DestinationExplorerCards.jsx`, `src/modules/themes/ExperienceCampaignBand.jsx`
- **Main vs Sprint A:** `src/modules/design_team/home/NewYear2027CampaignSection.jsx`
- **Phase 2 vs Sprint A:** `index.html`, `scripts/prerender.mjs`
- **Unconflicted Main SEO fix applied this session:** `src/modules/design_team/pages/TrekItineraryPage.jsx` (exists only in main checkout; Sprint A files untouched).

---

## 2. Live Production Crawl Summary (`217 / 217` Sitemap URLs + `16` Probes = `233` URLs)

Full raw output: `scratch/seo-audit/live_crawl_results.json`.

| Metric | Live Production Result | Status |
|---|---|:---:|
| **`/sitemap.xml`** | `HTTP 200`, `27,622 B`, **`217` URLs**, **`178` with `<lastmod>`** | **PASS** |
| **`/robots.txt`** | `HTTP 200`, staff portals disallowed; customer pages crawlable (`X-Robots-Tag: noindex`) | **PASS** |
| **HTTP Status (`217` sitemap URLs)** | **`217 / 217` = `HTTP 200`** (`0` failures/redirects/4xx/5xx) | **PASS** |
| **Prerendered HTML** | **`217 / 217` prerendered** (avg `11,189 B`, avg TTFB `107 ms`, max `1,386 ms`) | **PASS** |
| **Canonical Self-Consistency** | **`217 / 217` exact self-canonical** on `https://antharikshatrekkers.com` | **PASS** |
| **Noindex in Sitemap** | **`0`** | **PASS** |
| **Missing / Duplicate `<title>`** | `0` missing · `0` duplicate · `0` short (`< 25` chars) · **`7` long (`> 65` chars)** | **WARN** |
| **Missing / Duplicate `<meta description>`** | `0` missing · `0` duplicate · **`176 / 217` (`81.1%`) truncated with trailing `…`** | **WARN** |
| **`<h1>` Structure** | `0` missing · `0` multiple `<h1>` (`217 / 217` exactly 1 `<h1>`) | **PASS** |
| **Prerendered `<img>` Alt Text** | `0` images missing `alt` | **PASS** |
| **JSON-LD Syntax** | **`0` parse errors** · `0` pages without JSON-LD | **PASS** |
| **Lowest Internal Link Count** | `17` links (Tamil Nadu destination pages) — **zero orphan URLs** | **PASS** |

---

## 3. URL Inventory Breakdown (`217` Canonical Sitemap URLs vs React Routes)

| Route Group | Count | Indexable? | Prerendered? |
|---|---:|:---:|:---:|
| `/` + 19 static core/info/legal pages | `20` | Yes | Yes (`20/20`) |
| `/experiences/:slug` (25 static treks) | `25` | Yes | Yes (`25/25`) |
| `/destinations/:placeId` (11 written guides) | `11` | Yes | Yes (`11/11`) |
| `/tamil-nadu` (hub, itineraries hub, dests, itins) | `48` | Yes | Yes (`48/48`) |
| `/kerala` (hub, itineraries hub, dests, itins) | `36` | Yes | Yes (`36/36`) |
| `/maharashtra` (hub, itineraries hub, dests, itins) | `39` | Yes | Yes (`39/39`) |
| `/andhra-pradesh` (hub, itineraries hub, dests, itins) | `38` | Yes | Yes (`38/38`) |
| **Total Sitemap URLs** | **`217`** | **Yes** | **`217/217`** |
| Utility HTML (`app-shell.html`, `404.html`) | `2` | No (`noindex`) | Yes (`dist/` = `219` HTML files) |
| Private / Portal / Utility Routes (`login`, `register`, `profile`, `my-bookings`, `account/privacy`, `wishlist`, `unsubscribe`, `search`, `verify-certificate`, `review`, `control-room`, `antariksha-control-panel`, `trek-lead`, `lead-portal`) | `14+` | No (`noindex` header/meta) | SPA `app-shell` |
| Legacy 308 Redirects (`/refund-policy`, `/campaigns/gokarna-new-year-2027`) | `2` | No (`308`) | Vercel edge redirect |

---

## 4. Seven Long Titles (`> 65` chars) — Remediation Queue

1. `68` chars — `/kerala/destinations/padmanabhaswamy-temple-thiruvananthapuram`
2. `69` chars — `/maharashtra/destinations/ajanta-caves-sambhajinagar`
3. `70` chars — `/maharashtra/destinations/daulatabad-devagiri-fort`
4. `71` chars — `/andhra-pradesh/destinations/araku-valley-coffee-eastern-ghats`
5. `75` chars — `/andhra-pradesh/destinations/maredumilli-eco-forest-waterfalls`
6. `71` chars — `/andhra-pradesh/destinations/konaseema-godavari-delta`
7. `68` chars — `/andhra-pradesh/itineraries/vijayawada-kondapalli-undavalli-amaravati-ethipothala-loop`

## 5. Key Findings Summary (Task 8 Items)

- **`vercel.json` `Referrer-Policy`:** Verified live via `curl -D -` — **Vercel sends exactly `1` `Referrer-Policy` header per route** (`no-referrer` on `/review`, `strict-origin-when-cross-origin` on `/` and `/experiences/kudremukh`). The uncommitted main `vercel.json` adds `no-referrer` overrides on `/trek-lead` and `/lead-portal` — intentional override, **not** duplicate HTTP response headers.
- **`antharikshatrekkers.in`:** Listed in `ALTERNATE_ORIGINS` (`src/config/seoRoutes.js`) — verify domain ownership/DNS redirect or remove if unregistered (owner decision).
- **Unknown-trek SEO soft-404 guard:** Integrated into `TrekItineraryPage.jsx` (see `68_INDEXING_REMEDIATION_MATRIX.md`).
