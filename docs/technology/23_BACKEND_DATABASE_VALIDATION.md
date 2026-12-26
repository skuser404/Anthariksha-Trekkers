# 23 — Backend and Database Validation

**Date:** 2026-12-22 · **Mode:** PG `17.8.0` parser, PGlite simulation, RPC contract check, live read-only Staging advisors.

## 1. SQL Parsing Validation (`@libpg-query/parser@17.8.0` — `15 OK, 0 FAIL`)

All 15 files across Staging pending packages `103`–`107` (forward, verification, rollback) parsed cleanly under the real PostgreSQL 17 grammar:
- `103`, `103V`, `103R` — **OK**
- `104`, `104V`, `104R` — **OK**
- `105`, `105V`, `105R` — **OK** *(+ PGlite `sim_105_106.mjs`: `42501` direct-`UPDATE` block, `22023` blank email reject, `105R` clean, Prod gate aborts)*
- `106`, `106V`, `106R` — **OK** *(+ PGlite `sim_105_106.mjs`: `42501` cross-user deny, `22023` consent check, `whatsapp_consents` logging, `106R` clean, Prod gate aborts)*
- `107`, `107V`, `107R` — **OK** *(pins `search_path = pg_catalog, pg_temp` on `public._mask_email_safe(text)` + adds 7 covering FK indexes; Prod gate aborts)*

*Tooling note:* Repository `npm.cmd run validate:sql` still silently skips because `@libpg-query/parser` is not yet in `package.json` (protected file).

## 2. RPC Contract Validation (`scripts/check_rpc_contracts.mjs`)

- `330` code files and `296` SQL files scanned.
- `71` unique RPCs called; `406` SQL functions defined; `105` in Production SQL; **`53` Staging-only RPCs**; **`0` missing across repository**.

## 3. Live Hosted Staging DB Verification (`uygidabjpzbcmmgwnrku`)

- Confirmed `ACTIVE_HEALTHY`, PostgreSQL `17.12.0.002` (`ap-southeast-2`).
- Confirmed live Production `nyeuhreixmpajemmhhwb` is `ACTIVE_HEALTHY`, PostgreSQL `17.11.0.003` (`ap-southeast-2`) — **untouched** (shared DB with 7 other-app marker tables).
- Live Staging Advisors captured (`5` security lint categories, `4` performance lint categories — details in [21_SECURITY_EXECUTION_REPORT.md](./21_SECURITY_EXECUTION_REPORT.md)).

## 4. Edge Function Backend Validation Summary

- `admin-secure-ops`: `test_tech_completion_fixes` `13/13`, `test_cto_remediation` `9/9`, `backup_verify_local` `5/5`, `test:p0` `33/33`.
- `payment-gateway`: `test_payment_gateway` `24/24`, `test_booking_payment_journey` `7/7`.
- `whatsapp-messaging`: `test_whatsapp_messaging` `17/17`, `test_booking_payment_journey` #6 PASS.
- *Pending:* `deno check` (Deno CLI not installed locally), live Staging Edge deploy, live concurrency/multi-connection PG 17 tests.
