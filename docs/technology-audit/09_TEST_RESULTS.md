# 09 — Test Results Ledger (Anthariksha Trekkers)

**Date:** 2026-12-22
**Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`main` @ `0aabbc870d21992ea209b6af5de8d0b00e285cc6`)
**Mode:** Local Node/unit/mock/static suites, dual Vite builds, secret scan, isolated PGlite simulation, and static RPC contract check. **Zero** live hosted DB writes, **zero** browser Playwright E2E runs, **zero** SEO suites executed.

---

## 1. Executive Summary

- **24 core regression suites:** **`24 / 24` PASS (`EXIT=0`)** after fixing 3 regressions caught on the first pass (`test:site`, `test_consolidated_remediation`, `test_operations_extension`).
- **New tech-completion regression suite (`test_tech_completion_fixes.mjs`):** **`13 passed, 0 failed` (`EXIT=0`)** — includes a real deflate zip-bomb attack test against `spreadsheetImport.js`.
- **Static RPC contract check (`check_rpc_contracts.mjs`):** **`PASS` (`EXIT=0`)** — `330` code files / `296` SQL files scanned; `71` unique RPCs called, `406` SQL functions defined, `105` in Production SQL, **`53` Staging-only RPCs**, `0` missing everywhere.
- **Isolated PGlite SQL verification (`sim_105_106.mjs`):** **`12 passed, 0 failed` (`EXIT=0`)**. *(Note: PGlite runs single-connection PG `19.0` WASM — does not substitute for live multi-connection PG `17.11`/`17.12` concurrency or Supabase Storage API testing.)*
- **PG 17 Parser on SQL `105`/`105V`/`105R`/`106`/`106V`/`106R` (prior verification pass in scratch tool):** **`6 / 6` OK**. *(Note: repo's `npm.cmd run validate:sql` still silently skips because `@libpg-query/parser` is not installed in repo `package.json`.)*
- **Post-final-edit `build:staging`:** **`PASS` (`EXIT=0`)** — `2,165` modules, `✓ built in 1m 11s`, `217` static SEO pages / `217` sitemap URLs.
- **Post-final-edit `build:production` (`SITEMAP_OFFLINE=1`):** **`PASS` (`EXIT=0`)** — `2,165` modules, `✓ built in 23.38s`, `217` static SEO pages / `217` sitemap URLs.
- **Post-final-edit `scan:secrets`:** **`PASS` (`EXIT=0`)** — `1,356` files scanned, `1` distinct `INFO` finding (`supabase_publishable_key`), **`0` blocking (CRITICAL/HIGH)**.
- **`git diff --check`:** **`PASS` (`EXIT=0`)**.
- **Pre-existing failing script (intentionally untouched):** `test_ny27_static_availability.mjs` — **`13 passed, 1 failed` (`EXIT=1`, test `U-1` baseline drift on `trekCatalog.js` `kalasaBridge` / wording)**.

---

## 2. Full Test Execution Ledger

### A. Initial 24-Suite Run + Re-Verification of 3 Fixed Suites

| Suite / Command | First Pass | Re-Run After Fix | Final Status |
| --- | :---: | :---: | :---: |
| `test:p0` | `33 passed, 0 failed` (`0`) | — | **PASS** |
| `test:iam` | `55 passed, 0 failed` (`0`) | — | **PASS** |
| `test:security` | `7 passed, 0 failed` (`0`) | — | **PASS** |
| `test:auth` | `19 passed, 0 failed` (`0`) | — | **PASS** |
| `test:site` | `23 passed, 1 failed` (`1`) — `BookingModal` legal-acceptance order contract | **`24 passed, 0 failed` (`0`)** *(restored `recordLegalAcceptances` before submit)* | **PASS** |
| `test:festival` | `16 passed, 0 failed` (`0`) | — | **PASS** |
| `test:destinations` | `22 passed, 0 failed` (`0`) | — | **PASS** |
| `test:catalogue` | `44 passed, 0 failed` (`0`) | — | **PASS** |
| `test:reviews` | `14 passed, 0 failed, 1 skipped` (`0`) | — | **PASS** |
| `test:hardening` | `13 passed, 0 failed, 1 skipped` (`0`) | — | **PASS** |
| `test_phase4_open_reviews` | `5 passed, 0 failed` (`0`) | — | **PASS** |
| `test_enterprise_review_system` | `6 passed, 0 failed` (`0`) | — | **PASS** |
| `test_payment_gateway` | `24 passed, 0 failed` (`0`) | — | **PASS** |
| `test_whatsapp_messaging` | `17 passed, 0 failed` (`0`) | — | **PASS** |
| `test_email_and_leads` | `4 passed, 0 failed` (`0`) | — | **PASS** |
| `test_phase5_trek_lead_suite` | `9 passed, 0 failed` (`0`) | — | **PASS** |
| `test_phase6_group_email_booking_invoices` | `6 passed, 0 failed` (`0`) | — | **PASS** |
| `test_phase7_certificate_batches` | `6 passed, 0 failed` (`0`) | — | **PASS** |
| `test_admin_control_room_scroll` | `7 passed, 0 failed` (`0`) | — | **PASS** |
| `test_e2e_platform` *(static checks)* | `7 passed, 0 failed` (`0`) | — | **PASS** |
| `test_consolidated_remediation` | `15 passed, 1 failed` (`1`) — regex vs `contactSaved` flag | **`16 passed, 0 failed` (`0`)** *(renamed `variantSubmitted`/`submitted`, honest `contactSaved: structured`)* | **PASS** |
| `test_booking_ticketing` | `6 passed, 0 failed` (`0`) | — | **PASS** |
| `test_operations_extension` | `3 passed, 1 failed` (`1`) — mock `update()` lacked `.in()/.select()/.maybeSingle()` | **`4 passed, 0 failed` (`0`)** *(updated mock builder to match `@supabase/postgrest-js`)* | **PASS** |
| `test_security_remediation_sprint` | `14 passed, 0 failed` (`0`) | — | **PASS** |

### B. New Tech-Completion Suite (`scripts/test_tech_completion_fixes.mjs`)

| # | Check | Result |
| ---: | --- | :---: |
| 1 | `operationsOps.ts` has zero `.catch()` calls on PostgREST builders | **PASS** |
| 2 | `operationsOps.ts` routes `auth.uid()`-gated RPCs through `userClient` (fails closed without `userClient`) | **PASS** |
| 3 | `operationsOps.ts` enforces expiry, `user_id` email match, sender verification & canonical URLs | **PASS** |
| 4 | `operationsOps.ts` campaign batch worker claims atomically & ignores caller `body.is_marketing` | **PASS** |
| 5 | `bookingOps.ts` hardens idempotency, `23505` race, `booking_id` ownership, PDF base64 & canonical domain | **PASS** |
| 6 | Edge `index.ts` upgrades `nodemailer`, evicts expired rate buckets & checks chunked body caps | **PASS** |
| 7 | `payment-gateway` verifies `getUser()` on `config` and guards null `amount` | **PASS** |
| 8 | `whatsapp-messaging` enforces strict Bearer prefix and byte-length cap | **PASS** |
| 9 | `reviews.js` `uploadReviewPhoto` uses `uploadToPath` to prevent double-nested paths | **PASS** |
| 10 | `spreadsheetImport.js` enforces streaming zip-bomb byte cap (real deflate test) | **PASS** |
| 11 | `markdown.jsx` blocks `//` protocol-relative URLs; `groupTemplates` escapes apostrophe & uses canonical URL | **PASS** |
| 12 | Frontend stability, auth, consent, privacy & accessibility fixes present | **PASS** |
| 13 | Staging SQL `105` & `106` enforce Production identity gate & expected security invariants | **PASS** |

**Summary:** `13 passed, 0 failed` (`EXIT=0`).

### C. Isolated PGlite Simulation (`sim_105_106.mjs` — `12 passed, 0 failed`, `EXIT=0`)
- `105V` passes `5/5` checks.
- Direct `UPDATE` on `certificate_batches.status` blocked (`42501: permission denied for table certificate_batches`).
- Approve RPC rejects blank `recipient_email` (`22023`).
- Approve RPC succeeds with valid `recipient_email`.
- `106V` passes `2/2` checks.
- Cross-user contact channel update denied (`42501`).
- WhatsApp without service consent rejected (`22023`).
- Owner persists WhatsApp channel & consents; `whatsapp_consents` logged service + marketing rows.
- `105R` & `106R` rollback cleanly.
- `105` refuses Production DB (`P0001: detected 7 Production-only marker tables`).
- `106` refuses Production DB (`P0001: detected 7 Production-only marker tables`).

### D. Pre-Existing Failure & Unrun / Skipped Checks

| Check | Status | Exact Detail |
| --- | :---: | --- |
| `scripts/test_ny27_static_availability.mjs` | **FAIL (`EXIT=1`)** | `13 passed, 1 failed` — `U-1` fails because `trekCatalog.js` differs from `HEAD` beyond the historical single-image assertion (`kalasaBridge` / wording drift). Untouched as pre-existing baseline drift. |
| `npm.cmd run validate:sql` | **SKIP (`0` false green)** | `@libpg-query/parser` is not installed in repo `package.json`; scratch PG 17 parser checked `105`/`106` `6/6 OK` outside repo. |
| ESLint / Prettier / TypeScript / `deno check` | **NOT INSTALLED** | Zero lint/typecheck tooling configured in repository. |
| Playwright / Cypress / Cross-Browser E2E | **NOT RUN** | Zero automated browser E2E runner installed in repository. |
| Live Staging & Production smoke / concurrency / Storage API tests | **NOT RUN** | No hosted mutations or deployments performed in this task. |

---

## 3. Final Production Build Top 12 Chunks (`dist/assets/`)

| Chunk | Size (KiB) | Exact Bytes |
| --- | ---: | ---: |
| `index-CxphBmP2.js` | `813.7` | `833,238` |
| `andhraPradeshItineraries-DVJv-mok.js` | `378.1` | `387,193` |
| `stateTourism-DEkeTZea.js` | `251.2` | `257,254` |
| `supabase-vendor-CwrFKnKJ.js` | `205.6` | `210,497` |
| `index-BHpAL2B4.css` | `176.9` | `181,146` |
| `ThemeStudioView-BmLD_0xC.js` | `174.0` | `178,137` |
| `react-vendor-VvzShFF4.js` | `160.6` | `164,423` |
| `motion-vendor-DwLFdmCC.js` | `120.8` | `123,675` |
| `AdminRouter-DwTvOzkK.js` | `106.9` | `109,504` |
| `tamilNaduDestinations-BD502bc_.js` | `97.7` | `100,016` |
| `DestinationsRoutePage-qh6yldlu.js` | `76.4` | `78,266` |
| `icons-vendor-6nGESe6U.js` | `73.2` | `74,948` |
