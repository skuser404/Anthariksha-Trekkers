# 27 — Automated QA Results (Phase 1 Execution)

**Date:** 2026-12-22 · **Mode:** Offline local builds, real headless Chrome E2E (`playwright-core@1.66.1` in isolated scratch dir — repo `package.json` untouched), mocked/handler suites, PG `17.8.0` parser, HKDF backup verifier, synthetic health probe, secret scan.

## 1. Real Headless Chrome Playwright E2E (`scratch/pw-qa/e2e_chrome.mjs` — `10 passed, 0 failed`, `EXIT=0`)

| # | Browser Test (Google Chrome, offline-isolated) | Result |
| ---: | --- | :---: |
| 1 | Desktop `1280×800` homepage loads with zero horizontal overflow | **PASS** |
| 2 | Mobile `375×812` homepage loads with zero horizontal overflow | **PASS** |
| 3 | Tablet `768×1024` homepage loads with zero horizontal overflow | **PASS** |
| 4 | `11` key public routes (`/experiences`, `/experiences/kudremukh`, `/destinations`, `/review`, `/verify-certificate`, `/unsubscribe`, `/privacy-policy`, `/terms-and-conditions`, `/contact`, `/faq`, `/register`) render without ErrorBoundary or blank screen | **PASS** |
| 5 | Protected `/my-bookings?tab=payments#inv-1` redirects unauthenticated user to `/login` with password input | **PASS** |
| 6 | Admin Control Room (`/control-room`) fails closed cleanly (`Backend unreachable` + `Retry`) when network-isolated | **PASS** |
| 7 | Trek Lead Portal (`/trek-lead`) renders dedicated portal without Control Room crash text | **PASS** |
| 8 | XSS & open-redirect query probes (`/verify-certificate?ref=<script>...`, `/search?q=<img...>`, `/login?next=//evil.example/phish`) execute zero scripts/dialogs and stay on origin | **PASS** |
| 9 | Missing `/assets/missing-e2e.js` returns HTTP `404` (no SPA fallback) | **PASS** |
| 10 | Zero uncaught JS `pageerror` exceptions across entire browser suite | **PASS** |

*Note:* `359` console errors were strictly from intentionally aborted external requests (fonts/Supabase/media) during offline isolation. Multi-account **authenticated** Staging Playwright E2E (customer vs Trek Lead vs Admin + MFA + real uploads) remains **NOT RUN** pending Staging accounts & deploy approval.

## 2. Newly Executed Security, Backup, Journey & Parser Checks

| Command / Tool | Exit | Exact Result |
| --- | :---: | --- |
| `node scripts/backup_verify_local.mjs` | `0` | **`5 passed, 0 failed`** (HKDF-SHA256 + AES-256-GCM v2 round-trip, unique salt/IV, wrong-key/ciphertext/salt tamper rejection) |
| `node scripts/test_booking_payment_journey.mjs` | `0` | **`7 passed, 0 failed`** (CORS, JWT, chunked cap, tampered amount ignored, forged sig/cross-user/null amount rejected, webhook replay dedup, WA Bearer/cap, cancellation PDF) |
| `scratch/test_health_probe.mjs` → `scripts/health_probe.mjs --check-headers` | `0` | **`14/14` route/header checks PASS** (Supabase RPC probe skipped — no hosted URL passed) |
| `@libpg-query/parser@17.8.0` on SQL `103`–`107` (`PENDING_EXECUTION/` + `ROLLBACKS/`) | `0` | **`15 OK, 0 FAIL`** |
| `node scripts/test_payment_gateway.mjs` (post-`razorpay.ts:89` fix) | `0` | **`24 passed, 0 failed`** |
| `node scripts/test_whatsapp_messaging.mjs` (post-dispatch byte cap) | `0` | **`17 passed, 0 failed`** |
| `npm.cmd run test:p0` (post-HKDF v2 upgrade) | `0` | **`33/33` PASS** |
| `node scripts/test_tech_completion_fixes.mjs` | `0` | **`13 passed, 0 failed`** |
| `node scripts/test_cto_remediation.mjs` | `0` | **`9 passed, 0 failed`** |
| `node scripts/check_rpc_contracts.mjs` | `0` | **`PASS`** (`71/71` RPCs defined; `53` Staging-only) |
| `node scripts/audit_platform_health.mjs` | `0` | **`PASS`** (`0` dangerous sinks, `0` legacy vercel refs, `1` `bareNoreferrer` in protected file only) |
| `npm.cmd run build:staging` | `0` | `✓ built in 15.47s`, `217` static pages / `217` sitemap URLs |
| `build:production` (`SITEMAP_OFFLINE=1`) | `0` | `✓ built in 16.58s`, `217` static pages / `217` sitemap URLs |
| `npm.cmd run scan:secrets` | `0` | **`1,417` files scanned, `0` blocking** (`1` `INFO` publishable key) |
| `git diff --check` | `0` | Clean |

## 3. Previously Executed Baseline Suites (Also Passed Earlier in Session)
All remaining core suites passed `EXIT=0` earlier (`test:iam` `55/55`, `test:security` `7/7`, `test:auth` `19/19`, `test:site` `24/24`, `test:festival` `16/16`, `test:destinations` `22/22`, `test:catalogue` `44/44`, `test:reviews` `14/14, 1 skip`, `test:hardening` `13/13, 1 skip`, `test_booking_ticketing` `6/6`, `test_operations_extension` `4/4`, `test_consolidated_remediation` `16/16`, `test_phase4` `5/5`, `test_phase5` `9/9`, `test_phase6` `6/6`, `test_phase7` `6/6`, `test_admin_control_room_scroll` `7/7`, `test_e2e_platform` `7/7`, `test_security_remediation_sprint` `14/14`, `test_email_and_leads` `4/4`, `test_enterprise_review_system` `6/6`, PGlite `sim_105_106` `12/12`).

## 4. Failed, Skipped & Not Run
- `test_ny27_static_availability.mjs`: **`13 passed, 1 failed` (`EXIT=1`, `U-1` pre-existing drift, untouched)**.
- `npm.cmd run validate:sql`: **SKIPPED** (`@libpg-query/parser` absent from repo `package.json`).
- **NOT RUN:** ESLint/Prettier/TypeScript/`deno check`, Firefox/WebKit cross-browser E2E, authenticated live Staging E2E (customer/Lead/Admin/MFA/Storage), live Razorpay sandbox webhook HTTPS test, live PG 17 multi-connection concurrency test, real isolated DB restore drill.
