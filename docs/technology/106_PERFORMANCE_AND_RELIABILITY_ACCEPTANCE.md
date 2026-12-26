# 106 — Performance, Infrastructure & Reliability Acceptance Report

**Date:** 24 Dec 2026 · **Scope:** Parts 8 (Performance) & 9 (Infrastructure & Reliability).

---

## 1. Performance Engineering Summary (Lab Only — Zero Fabricated Field Scores)
- **Largest JS chunk (`index-*.js`):** **`859.45 kB` → `658.76 kB`** (`197.48 kB` gzip; **`−23.4%`**, Vite >800 kB warning eliminated) via `manualChunks` in `vite.config.js` (`themes-data` `145.12 kB`, `catalogue-data` `73.39 kB`).
- **State guide eager images (`/tamil-nadu`):** **`8` → `2`** (`−75%`) via `StateLandingPage.jsx:283` `eager={false}`.
- **Visual stability (`CLS`):** **`0.0000`–`0.0005`** across all desktop & mobile runs (well below `0.10`).
- **Full before/after Chrome `PerformanceObserver`/CDP table:** See [100_SEO_PERFORMANCE_COMPLETION_PHASE_2.md §3](100_SEO_PERFORMANCE_COMPLETION_PHASE_2.md#3-task-2--performance-optimisation-exact-before-vs-after-lab-measurements).
- **Remaining performance blockers:**
  1. Boot data chunks (`themes-data`, `catalogue-data`) still load synchronously at initial render; `pdfDocument.js` remains bundled because `src/lib/bookingService.js` and admin modules import it statically.
  2. `public/` contains **`171.67 MB`** (`265` files; raw originals like `Kudremukh Trek.mp4` `19.81 MB`, `green_hilltop.mp4` `13.36 MB`, `images/blue-sky-ridge.jpg` `11.49 MB`). Optimized `public/images/web/` is `17.85 MB` (`135` files).
  3. `/tamil-nadu` unthrottled transfer remains `4.4–5.1 MB` because Chrome's lazy-load threshold fetches nearby `1280px` Wikimedia thumbnails on fast links; requires `500px` card sizing or pagination.
  4. **2 render-blocking stylesheets** (`index-*.css` `183.43 kB` raw / `30.48 kB` gzip + Google Fonts CSS).
  5. Slow-4G 4× CPU simulated LCP `5.86–11.29 s`, TBT `1.22–4.35 s`. **No field CrUX/RUM data available.**

---

## 2. Infrastructure & Reliability Matrix

| Area | Status | Verified Finding / Blocker |
|---|---|---|
| **Vercel Env Isolation (`envGuard.mjs`)** | **PASS (guard) / BLOCKED (`C-2`)** | Fails closed as designed. Preview builds on `release/anthariksha-dec-2026` fail because 212d-old Production `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` are scoped to `Production, Preview`, while Staging vars target only `Preview (review/seo-phase-2)`. |
| **GitHub CI (`.github/workflows/ci.yml`)** | **PARTIAL (`C-1` + gaps)** | Added `node scripts/test_seo_42.mjs dist` (`:82`) alongside `build_production_sql.mjs` (`:42`) & `node24` `@v7` actions. **Open gaps:** triggers on `main` only; `build:staging` lacks `VITE_SUPABASE_*` env/secrets on clean runners; `validate:sql` prints `SKIPPED` (`@libpg-query/parser` not in `package.json`, only checks steps `15_`–`22_`); runs `27/55` test scripts (`28` excluded, incl. `test_sqli_and_rls.mjs`, `test_security_remediation_sprint.mjs`, `test_admin_control_room_scroll.mjs`); `npm audit` is `continue-on-error: true`. |
| **Caching Headers (`vercel.json`)** | **PASS** | `/assets/*` `max-age=31536000, immutable`; `/images/*` & media `max-age=604800, stale-while-revalidate=86400`; staff portals `no-store, max-age=0`. |
| **Backup & Restore** | **LOCAL CRYPTO PASS / HOSTED BLOCKED** | `scripts/backup_verify_local.mjs` verifies HKDF-SHA256 + AES-256-GCM v2 crypto round-trip & tamper detection (synthetic JSON — **not** a live DB dump/restore). Hosted Staging previously reported `pitr_enabled: false`, `backups: []`. `ANTHARIKSHA_BACKUP_TABLES` (`handler.ts:35-63`) covers only `27` tables (cap `50,000` rows/table). |
| **Monitoring & Error Reporting** | **MISSING** | Zero APM / Sentry / OTel / RUM / uptime monitor config exists in `package.json` or `src/`. Edge handlers emit JSON logs with `correlationId` (`handler.ts:283-299`). |
| **Background Queue Retry Safety** | **PARTIAL** | `bookingOps.ts` `retry_booking_email` caps at 5 attempts; `operationsOps.ts` `ops_send_certificate_batch_emails` now marks invalid emails `'skipped_invalid'`. **Still open:** `ops_process_lead_outbox` lacks atomic `'processing'` claim; `ops_process_campaign_batch` uses non-atomic counters (`camp.sent_count + batchSent`) and lacks stale `'processing'` claim recovery. |
