# 71 — Page Performance & Mobile SEO Acceptance

**Date:** `2026-12-23` · **Sources:** Real Google Chrome headless QA (`perf_and_device_qa.mjs`, Report `44_`), live Production crawl TTFB, and local `dist/` / `public/` measurements (`13_PERFORMANCE_ENGINEERING.md`).

## 1. Real Chrome Multi-Device Performance Measurements (`12 / 12` Zero Overflow, `0` `pageerror`s)

| Viewport | Route | `loadMs` | `fcpMs` | `lcpMs` | `cls` | Overflow? |
|---|---|---:|---:|---:|---:|:---:|
| Desktop (`1440×900`) | `/` | `1605` | `488` | `1812` | `0.0006` | `false` |
| Desktop (`1440×900`) | `/experiences` | `146` | `208` | `256` | `0` | `false` |
| Desktop (`1440×900`) | `/experiences/kudremukh` | `115` | `120` | `584` | `0` | `false` |
| Desktop (`1440×900`) | `/review` | `166` | `228` | `452` | `0` | `false` |
| Tablet (`768×1024`) | `/` | `1473` | `540` | `1608` | `0.0001` | `false` |
| Tablet (`768×1024`) | `/experiences` | `139` | `152` | `228` | `0` | `false` |
| Tablet (`768×1024`) | `/experiences/kudremukh` | `136` | `144` | `420` | `0` | `false` |
| Tablet (`768×1024`) | `/review` | `162` | `148` | `344` | `0` | `false` |
| Mobile (`375×812`) | `/` | `2985` | `2108` | `0*` | `0.0002` | `false` |
| Mobile (`375×812`) | `/experiences` | `143` | `144` | `236` | `0` | `false` |
| Mobile (`375×812`) | `/experiences/kudremukh` | `164` | `148` | `556` | `0` | `false` |
| Mobile (`375×812`) | `/review` | `126` | `124` | `188` | `0` | `false` |

*\*Offline headless observer closed before mobile `/` LCP finalized; field `LCP`, `INP`, and `CrUX` CWV are **NOT TESTED** until live Preview/Production Lighthouse & field measurement run.*

## 2. Live Production HTML Response & Caching

- **Avg TTFB across `217` sitemap URLs:** `107 ms` (max `1,386 ms`, avg HTML `11,189 B`).
- **Headers (`vercel.json`):** `HSTS` (2yr + preload), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `/assets/*` `immutable` 1yr, `/images/*` 7d + SWR 1d, uncommitted main `vercel.json` adds 7d cache for root media extensions (`.mp4/.webm/.png/.jpg/.jpeg/.webp/.svg/.ico`).

## 3. Largest Remaining Performance Bottlenecks (Prioritised Backlog)

| Priority | Bottleneck | Measured Size | Recommended Fix (Approval Needed) |
|:---:|---|---|---|
| **P1** | **`public/` media footprint** | **`164.39 MB`** across `197` files (`Kudremukh Trek.mp4` `19.81 MB`, `green_hilltop.mp4` `13.36 MB`, `blue-sky-ridge.jpg` `11.49 MB`, `tags-background.mp4` `10.48 MB`, `green-ridge.jpg` `9.45 MB`, `Horanadu GOD VIEW.webp` `6.79 MB`) | Move MP4s to compressed CDN/Storage streaming; convert multi-MB JPG/WebP to `< 300 KB` responsive WebP; normalize spaced filenames |
| **P1** | **Main entry JS bundle** | **`index` = `817.5 KB`** uncompressed (~`246 kB` gzip) | Merge Phase 2 + Sprint A; lazy-load festival scene engine & PDF generator (`< 350 KB` target) |
| **P2** | **State itinerary chunk** | `andhraPradeshItineraries` **`378.1 KB`** | Split per-route itinerary payloads |
| **P2** | **Duplicate preload on inner pages (`main`)** | `index.html` line 43 preloads `hero-sunrise-1600.webp` globally | **Already fixed in `review/seo-phase-2`** (removes global preload, inserts per-page preload before Google Fonts) |
| **P3** | **External Wikimedia URLs** | `andhraPradeshImages.js` hotlinks `wikimedia.org` (incl. `?utm_source=commons.wikimedia.org`) | Strip stray query params; consider self-hosted responsive WebP copies with attribution |
| **P3** | **Field CWV / Mobile `INP`** | `NOT TESTED` (no live Lighthouse/CrUX run yet) | Run PageSpeed Insights / Lighthouse CI on Preview after Phase 2 + Sprint A deploy |
