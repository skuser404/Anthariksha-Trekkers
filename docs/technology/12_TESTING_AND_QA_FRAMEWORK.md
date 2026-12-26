# 12 — Testing and QA Framework

**Date:** 2026-12-22 · **Mode:** Truthful classification of static, unit, mock, PGlite, Staging, and E2E layers.

## 1. Test Pyramid Reality

| Layer | Present Today | Honest Assessment |
| --- | :---: | --- |
| **Static source/regex scripts** (`scripts/test_*.mjs`) | `~21` scripts | Helpful regression guards (`test_e2e_platform.mjs`, `test_sqli_and_rls.mjs`), **NOT** live DB/browser E2E |
| **Node unit / mocked-handler scripts** | `~19` scripts (incl. `test_tech_completion_fixes.mjs`, `test_cto_remediation.mjs`) | Exercises real JS logic, deflate zip-bomb, PDF output, redirect validator, mocked Edge handlers |
| **Contract & health audits** | `check_rpc_contracts.mjs`, `audit_platform_health.mjs` | Verifies 71/71 RPC definitions & static security/media/SQL hygiene |
| **Isolated PGlite SQL sims** | `sim_105_106.mjs` (+ prior `76`/`77` harnesses) | Tests real SQL DDL/triggers/RLS denials (`42501`/`22023`), single-conn PG `19.0` WASM != live PG `17.11`/`17.12` concurrency |
| **SQL parser gate (`validate:sql`)** | **SKIPPED (`EXIT=0`)** | `@libpg-query/parser` missing from `package.json` |
| **Lint / Format / Typecheck** | **NONE** | No ESLint, Prettier, TypeScript, or `deno check` |
| **Browser E2E (Playwright / Cypress)** | **NONE** | Chrome/Edge exist locally, no `@playwright/test` installed (`package.json` protected) |
| **Live Staging / Concurrency tests** | **NONE** | No automated multi-account API/Storage/race tests against `uygidabjpzbcmmgwnrku` |

## 2. Live Execution Ledger (This CTO Programme, 2026-12-22)

- **27 of 27 core + CTO suites exited `0` cleanly** *(re-verified `test_cto_remediation.mjs` `9/9`)*:
  - `test_cto_remediation`: `9 passed, 0 failed` (`0`)
  - `test_tech_completion_fixes`: `13 passed, 0 failed` (`0`)
  - `check_rpc_contracts`: `71` unique RPCs / `406` defined / `105` Prod / `53` Staging-only (`0`)
  - `test:p0`: `33/33` (`0`) · `test:iam`: `55/55` (`0`) · `test:security`: `7/7` (`0`) · `test:auth`: `19/19` (`0`)
  - `test:site`: `24/24` (`0`) · `test:festival`: `16/16` (`0`) · `test:destinations`: `22/22` (`0`) · `test:catalogue`: `44/44` (`0`)
  - `test:reviews`: `14/14, 1 skipped` (`0`) · `test:hardening`: `13/13, 1 skipped` (`0`)
  - `test_payment_gateway`: `24/24` (`0`) · `test_whatsapp_messaging`: `17/17` (`0`) · `test_booking_ticketing`: `6/6` (`0`) · `test_operations_extension`: `4/4` (`0`)
  - `test_consolidated_remediation`: `16/16` (`0`) · `test_security_remediation_sprint`: `14/14` (`0`)
  - `test_phase4_open_reviews`: `5/5` (`0`) · `test_phase5_trek_lead_suite`: `9/9` (`0`) · `test_phase6_group_email_booking_invoices`: `6/6` (`0`) · `test_phase7_certificate_batches`: `6/6` (`0`)
  - `test_admin_control_room_scroll`: `7/7` (`0`) · `test_e2e_platform`: `7/7` (`0`) · `test_email_and_leads`: `4/4` (`0`) · `test_enterprise_review_system`: `6/6` (`0`)
- **Pre-existing failure (untouched):** `test_ny27_static_availability.mjs` — `13 passed, 1 failed` (`EXIT=1`, `U-1` baseline drift on `trekCatalog.js`).
- **Skipped:** `npm.cmd run validate:sql` (`@libpg-query/parser` not installed).
- **Prior PGlite simulation:** `sim_105_106.mjs` — `12 passed, 0 failed` (`EXIT=0`).
- **Dual builds & secret scan:** `build:staging` (`EXIT=0`, `28.00s`), offline `build:production` (`EXIT=0`, `16.59s`), `scan:secrets` (`1,382` files, `0` blocking, `1` `INFO`), `git diff --check` (`EXIT=0`).

## 3. Recommended Playwright E2E Matrix (Once Owner Approves Installing `@playwright/test`)

1. **Roles:** Unauthenticated visitor, Unauthorized customer, Authorized customer, Trek Lead, MFA-verified Admin.
2. **Viewports:** `375×812` (mobile), `768×1024` (tablet), `1280×800` (desktop), `1440×900` (wide) across Chromium, Firefox, WebKit.
3. **Scenarios:** Stacked modals (`TrekModal` → `BookingModal` → `TermsModal` Escape/scroll-lock), login/signup/reset/OAuth error states, variant booking + DPDP consent persistence (`106`), `/review` submission + JPG upload + `.svg` reject, `MyBookingsPage` null payment, Admin lazy tab load + campaign dry-run + cert batch lock (`105`), Trek Lead participant switching + magic-byte reject.
4. **Strict Rule:** Staging preview only — never run write E2E or real payments against Production.
