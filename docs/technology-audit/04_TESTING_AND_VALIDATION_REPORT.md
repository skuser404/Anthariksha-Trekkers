# 04 — Testing and Validation Report (Anthariksha Trekkers)

**Audit Date:** 2026-12-22
**Executed Mode:** Read-only Node test suites, `validate:sql`, `scan:secrets`, and `npm audit --json`. Zero builds, DB writes, deployments, or browser mutations executed in this pass.
**Exclusions:** `test_seo_content.mjs` and `test_seo_sitemap.mjs` intentionally excluded per audit scope.

---

## 1. Testing Architecture Reality

| Layer | Config / Tooling Present? | Exact Count | Honest Assessment |
| --- | --- | ---: | --- |
| **Test framework (Vitest / Jest / Mocha)** | **NO** | `0` | Raw Node `.mjs` assertion scripts only; no unified runner or coverage reports. |
| **Static source/regex inspection scripts** | Node `.mjs` | **21** | Checks file strings/patterns only (e.g., `test_e2e_platform.mjs`, `test_sqli_and_rls.mjs`, `test_email_and_leads.mjs`, `test_phase5_trek_lead_suite.mjs` — **not** real DB/network/browser E2E!). |
| **Node unit / mocked-handler scripts** | Node `.mjs` | **17** | Real JS logic tests with mocked deps (no live Supabase, SMTP, Razorpay, Meta, or DOM). |
| **Unit/static + optional external PGlite harness** | Node `.mjs` + gitignored harness | **6** | Default runs **SKIP** SQL simulations unless env vars (`REVIEW_SQL_SIM`, `HARDENING_SQL_SIM`, `CATALOGUE_SQL_SIM`, `THEME_SQL_SIM`) are supplied. |
| **Scripts wired in `package.json`** | `package.json:13-25` | **13 / 44** | **31 scripts are orphaned** from npm scripts; zero CI execution. |
| **Automated browser E2E (Playwright / Cypress)** | **NO** | **0** | Zero automated Chromium/Firefox/WebKit/mobile-viewport tests in repo. |
| **Live Staging API / DB integration tests** | **NO** | **0** | No automated test suite runs against `uygidabjpzbcmmgwnrku`. |
| **Lint / Format / Typecheck** | **NO** | **0** | No ESLint, Prettier, or TypeScript/`jsconfig.json`. |
| **Load / Concurrency / DAST / Fuzzing** | **NO** | **0** | Zero concurrency tests (missed `operationsOps.ts` double-send race!). |

---

## 2. Live Execution Ledger (This Audit Session, 2026-12-22)

### A. Tooling & Security Checks

| Command | Result | Details |
| --- | --- | --- |
| `npm.cmd audit --json` (read-only) | **4 vulnerabilities** | `1` Critical (`vite`), `1` High (`react-router`), `2` Moderate (`react-router-dom`, `esbuild`). Full GHSAs in [03_SECURITY_AND_RELIABILITY_AUDIT.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/technology-audit/03_SECURITY_AND_RELIABILITY_AUDIT.md). |
| `npm.cmd run validate:sql` | **SKIPPED (`EXIT=0` false green)** | `@libpg-query/parser` not installed in repo; script only validates step prefixes `15_`–`22_`. |
| `npm.cmd run scan:secrets` | **PASS (`EXIT=0`)** | `1,293` files scanned; **`0` blocking (CRITICAL/HIGH)**; `1` `INFO` (`supabase_publishable_key` fp=`97428b2529`). Skips files `> 5 MB` and git-ignored paths. |

### B. Automated Non-SEO Test Scripts (**42 executed: 41 exited `0`, 1 exited `1`**)

| Script / npm command | Exit | Reported Outcome | Type Note |
| --- | :---: | --- | --- |
| `test:p0` (`test_p0_remediation.mjs`) | `0` | `33 passed, 0 failed` | Unit + static + mock Edge |
| `test:iam` (`test_iam.mjs`) | `0` | `55 passed, 0 failed` | Unit + mock + SQL inspection |
| `test:security` (`test_security.mjs`) | `0` | `7 passed, 0 failed` | Unit + static |
| `test:auth` (`test_customer_auth.mjs`) | `0` | `19 passed, 0 failed` | Unit + static |
| `test:site` (`test_site.mjs`) | `0` | `24 passed, 0 failed` | Unit + static |
| `test:festival` (`test_festival_scenes.mjs`) | `0` | `16 passed, 0 failed` | Unit + SSR smoke |
| `test:destinations` (`test_destination_explorer.mjs`) | `0` | `22 passed, 0 failed` | Unit + envGuard |
| `test:catalogue` (`test_catalogue_coupons_campaigns.mjs`) | `0` | `44 passed, 0 failed` (`1` PGlite skip) | Static + unit |
| `test:reviews` (`test_review_moderation.mjs`) | `0` | `14 passed, 0 failed, 1 skipped` | Unit + static |
| `test:hardening` (`test_booking_consent_hardening.mjs`) | `0` | `13 passed, 0 failed, 1 skipped` | Static + unit |
| `test_phase4_open_reviews.mjs` | `0` | `5 passed, 0 failed` | Unit + static |
| `test_enterprise_review_system.mjs` | `0` | `6 passed, 0 failed` | Unit (QR/PDF/CSV) + static |
| **`test_ny27_static_availability.mjs`** | **`1`** | **`13 passed, 1 failed`** (`U-1`) | Static baseline drift (`trekCatalog.js` `kalasaBridge` / wording vs historical HEAD expectation) |
| `test_e2e_platform.mjs` | `0` | `7 passed, 0 failed` | **Static `readFileSync` checks (not browser E2E)** |
| `test_email_and_leads.mjs` | `0` | `4 passed, 0 failed` | Template render + static |
| `test_phase5_trek_lead_suite.mjs` | `0` | `9 passed, 0 failed` | Static + SSR smoke |
| `test_payment_gateway.mjs` | `0` | `24 passed, 0 failed` | Mocked handler + static |
| `test_booking_ticketing.mjs` | `0` | `6 passed, 0 failed` | Unit + static |
| `test_operations_extension.mjs` | `0` | `4 passed, 0 failed` | Unit + static |
| `test_operations_whatsapp_campaign.mjs` | `0` | `7 passed, 0 failed` | Static |
| `test_whatsapp_messaging.mjs` | `0` | `17 passed, 0 failed` | Mocked handler + static |
| `test_sqli_and_rls.mjs` | `0` | `6 passed, 0 failed` | **Static regex (no DB)** |
| `test_security_remediation_sprint.mjs` | `0` | `14 passed, 0 failed` | Unit + static |
| `test_security_mascot_seasonal_protection.mjs` | `0` | `13 passed, 0 failed` | Unit + static |
| `test_route_crawler.mjs` | `0` | `7 passed, 0 failed` | Static route/link scan |
| `test_admin_catalogue_and_pricing.mjs` | `0` | `9 passed, 0 failed` | Static |
| `test_admin_control_room_scroll.mjs` | `0` | `7 passed, 0 failed` | Static |
| `test_backend_steps_58_64.mjs` | `0` | `10 passed, 0 failed` (`1` PGlite skip) | Static |
| `test_backend_steps_66_76.mjs` | `0` | `16 passed, 0 failed` | Unit + static |
| `test_campaign_packages.mjs` | `0` | `19 passed` | Static |
| `test_consolidated_remediation.mjs` | `0` | `16 passed, 0 failed` | Static + rollback order |
| `test_mobile_and_ui_redesign.mjs` | `0` | `10 passed, 0 failed` | Static |
| `test_modal_nav_and_catalogue.mjs` | `0` | `8 passed, 0 failed` | Static |
| `test_ny27_variants_certificates_batches.mjs` | `0` | `9 passed, 0 failed` | Static |
| `test_phase2_trek_discovery.mjs` | `0` | `4 passed, 0 failed` | Static |
| `test_phase6_group_email_booking_invoices.mjs` | `0` | `6 passed, 0 failed` | Static + SSR smoke |
| `test_phase7_certificate_batches.mjs` | `0` | `6 passed, 0 failed` | Static + SSR smoke |
| `test_seasonal_experience_engine.mjs` | `0` | `8 passed, 0 failed` | Static |
| `test_supabase_remediation.mjs` | `0` | `13 passed, 0 failed` | Static |
| `test_theme_scheduler.mjs` | `0` | `27 passed, 0 failed, 1 skipped` | Unit + static |
| `test_trending_gokarna_campaign.mjs` | `0` | `9 passed, 0 failed` | Static |
| `test_kyatanamakki_ny27_static.mjs` | `0` | `12 passed, 0 failed` | Static |

### C. Referenced Prior Evidence (Not Re-Run Against Live Hosts Today)
- `[PRIOR-DOC]` Report 76 (`2026-12-20`): PG `17` parser `13/13` review SQL files; isolated PGlite `PG 19.0 WASM` 8-role review simulation `71/71`; `build:staging` & offline `build:production` PASS.
- `[PRIOR-DOC]` Report 77 (`2026-12-21`): Isolated PGlite `PG 17` copy matching Production fingerprint: `00_PROD` `25/25`, `01_PROD` commit, `01V` `33/33` (with 1 moderator), `70/70` behavior tests, `13/13` moderation E2E, `8/8` photo upload tests, `00S` byte-identical snapshot restore. *(Single-connection PGlite cannot test real concurrency or Supabase PostgREST/Storage API.)*

---

## 3. Critical Validation Blind Spots (Why Bugs Escaped Existing Tests)

1. **`operationsOps.ts` `.catch()` crashes & `adminClient.rpc()` `42501`:** Static scripts didn't typecheck Deno TS or execute `operationsOps.ts` against a faithful `PostgrestBuilder` mock (which lacks `.catch`).
2. **`reviews.js:424-427` photo upload double-nesting:** Unit tests didn't wire `uploadReviewPhoto` to real `supabaseAdapter.uploadImage`.
3. **`bookingService.js:235-258` variant consent drop & `GroupUpdatesView.jsx:115` missing `trek_id`:** Static string checks missed cross-file data-contract mismatches.
4. **Live Production schema drift:** No pre-deploy compatibility check verifies target DB RPC signatures exist before Vercel promotes frontend builds.
5. **Untested live integrations:** Real Razorpay checkout + webhooks, live SMTP/Resend delivery + bounces, Meta WhatsApp Cloud API + STOP opt-out, Google OAuth PKCE + TOTP MFA enrollment/challenge, live multi-account Storage RLS (`review-photos`, `ops-evidence`, `group-pictures`, `booking-documents`).
6. **Zero cross-browser / mobile viewport E2E** (Chrome, Safari/WebKit, Firefox; `375×812`, `768×1024`, `1280×800`, `1440×900`).
7. **Zero concurrency / race-condition tests** (campaign batch worker double-send, booking `email_events` `23505` race).
8. **Zero restore drills / backup verification tests.**

---

## 4. Required Testing Matrix to Reach Production Grade

1. **Type/Lint Gate:** Add ESLint (React/Hooks/JSX-a11y) + Deno `deno check` for `supabase/functions/**`.
2. **Real Unit & Contract Tests (Vitest):** Replace mocked-string checks for `operationsOps.ts` (using real `@supabase/postgrest-js` builder shape), `bookingService.js`, `reviews.js` + `supabaseAdapter.js`, `spreadsheetImport.js` (zip-bomb fuzz test), `GroupUpdatesView` merge helper, `WhatsAppCommunicationView` filter, `ProfilePage` password policy.
3. **Database Policy & Migration CI:** Install `@libpg-query/parser`, expand `validate_sql.mjs` to all migrations, run PGlite PG 17 simulation in CI (including `101` direct-UPDATE denial, `01_PROD`–`03_PROD`, `104`, concurrency via local Postgres container in CI).
4. **Playwright E2E Suite (against Staging preview):** Customer signup/login/OAuth/reset/profile, trek browsing & variant booking + DPDP consent persistence, `/review` submission + JPG upload + `.svg` reject, `MyBookingsPage` null-payment edge case, Admin Control Room login + MFA + editorial add + QR + campaign dry-run + certificate batch approval, Trek Lead portal login + participant selection + evidence upload, mobile `375×812` & cross-browser matrix.
5. **Pre-Deploy RPC Contract Gate:** Script checking every `.rpc('...')` and Edge action called by the frontend exists in the target Supabase project schema before Vercel Production promotion.
6. **Live Integration Smoke Tests (Staging only):** SMTP/Resend test email + bounce, Razorpay test-mode webhook/checkout (once approved), Meta test webhook (once approved), multi-account Storage API isolation on `review-photos` & `ops-evidence`.
7. **Performance & Accessibility Checks:** Lighthouse engineering budgets (bundle size, LCP/INP/CLS) + axe-core checks on key routes.
