# 49 — Final CORS Remediation Report (`F-SEC-02`)

**Date:** 2026-12-20  
**Repository:** `d:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`main` @ `e49853bdb2850be11a838feb0159ed73c41ba1f9`)  
**Finding ID:** `F-SEC-02` (Severity: **HIGH**)  
**Status:** **REMEDIATED IN SOURCE & UNIT-TESTED** — Live Edge Function deployment **NOT EXECUTED** (requires owner approval and `ALLOWED_ORIGINS` secret configuration).

---

## 1. Original Vulnerability

1. `supabase/functions/admin-secure-ops/handler.ts` exported a top-level `CORS` object containing `'Access-Control-Allow-Origin': '*'`, which was also spread into `JSON_HEADERS` and applied by `jsonResponse(...)` on every core response.
2. Both `admin-secure-ops/handler.ts` and `payment-gateway/handler.ts` fell back to wildcard `'Access-Control-Allow-Origin': '*'` whenever `ALLOWED_ORIGINS` was unset/empty.
3. When an incoming browser `Origin` did not match `ALLOWED_ORIGINS`, `corsHeadersFor(...)` returned `allowed[0]` instead of omitting `Access-Control-Allow-Origin`.
4. `OPTIONS` preflight responses returned `200 'ok'` without `Access-Control-Allow-Methods: POST, OPTIONS`.
5. `ALLOWED_ORIGINS` parsing did not reject wildcard (`*`) or malformed URL entries (e.g., paths, credentials, `javascript:`).

## 2. Root Cause

Legacy development convenience defaults kept `'Access-Control-Allow-Origin': '*'` in `CORS` / `JSON_HEADERS` and used `if (!allowed.length) return { ...wildcard }` in both Edge Function handlers.

## 3. Exact Files Changed

- [handler.ts](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/supabase/functions/admin-secure-ops/handler.ts)
- [handler.ts](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/supabase/functions/payment-gateway/handler.ts)
- [test_iam.mjs](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_iam.mjs) (updated legacy wildcard assertion to verify fail-closed `403` and `undefined` ACAO)
- [test_security_remediation_sprint.mjs](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_security_remediation_sprint.mjs) (permanent CORS regression suite for both handlers)

Note: `supabase/functions/whatsapp-messaging/handler.ts` was inspected and confirmed to emit zero CORS headers (server-to-server webhook/dispatch only). No changes were required there.

## 4. Remediation Implemented

Both `admin-secure-ops/handler.ts` and `payment-gateway/handler.ts` now share identical, fail-closed CORS semantics:

1. **Removed wildcard completely:** `'Access-Control-Allow-Origin': '*'` was deleted from `CORS`, `JSON_HEADERS`, and `corsHeadersFor(...)`. On final response assembly, `headers.delete('Access-Control-Allow-Origin')` runs before applying validated headers.
2. **Strict origin normalization (`normalizeOrigin` & `parseAllowedOrigins`):**
   - Splits comma-separated `ALLOWED_ORIGINS`, trims whitespace and trailing slashes.
   - Rejects `*`, non-`http:`/`https:` schemes, URLs containing usernames, passwords, paths, query strings, or fragments.
   - Uses canonical `new URL(raw).origin` exact matching.
3. **Browser vs. non-browser behaviour:**
   - **Approved `Origin`:** Echoes canonical `Origin` in `Access-Control-Allow-Origin`, sets `Vary: Origin`, `Access-Control-Allow-Methods: POST, OPTIONS`, and `Access-Control-Allow-Headers: authorization, x-client-info, apikey, content-type`. Continues through full bearer-token auth/authorization (CORS is never treated as auth).
   - **Unapproved, lookalike, or `null` `Origin`:** Returns HTTP `403` (`{ error: 'Origin not allowed.' }`), omits `Access-Control-Allow-Origin`, includes `Vary: Origin`.
   - **Unset/empty/`*` `ALLOWED_ORIGINS` with browser `Origin`:** Fails closed with HTTP `403` and omits `Access-Control-Allow-Origin`.
   - **Missing `Origin` (server-to-server / webhook / non-browser):** Continues to bearer-token auth (no false `403`) and omits `Access-Control-Allow-Origin` entirely (zero wildcard).
4. **`OPTIONS` preflight:**
   - Approved `Origin` → HTTP `204` with strict allowlist headers.
   - Unapproved `Origin` → HTTP `403` with no `Access-Control-Allow-Origin`.
   - Missing `Origin` → HTTP `204` with no `Access-Control-Allow-Origin` and `Vary: Origin`.
5. **Credentials header:** `Access-Control-Allow-Credentials` is intentionally omitted because authentication uses explicit `Authorization: Bearer <token>` headers rather than cookies.

## 5. Test Evidence

- `node scripts/test_security_remediation_sprint.mjs` (`PASS`):
  - Verified approved origin echo, trailing-slash & case normalization, `Vary: Origin`, `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers`, absence of `Access-Control-Allow-Credentials`, and bearer-token auth enforcement (`401`) for **both** `admin-secure-ops` and `payment-gateway`.
  - Verified unapproved, lookalike (`antharikshatrekkers.com.evil.example`), subdomain, scheme-downgrade (`http://`), and `Origin: null` return `403` with no `Access-Control-Allow-Origin`.
  - Verified missing `Origin` proceeds to auth (`401`) with no `Access-Control-Allow-Origin`.
  - Verified `OPTIONS` preflight returns `204` (approved / missing Origin) and `403` (unapproved).
  - Verified unset, empty, `*`, and malformed `ALLOWED_ORIGINS` entries fail closed (`403`, no ACAO).
  - Verified zero wildcard ACAO or `Access-Control-Allow-Credentials` in non-comment code across all 3 Edge Function handlers.
- `node scripts/test_iam.mjs`: **55 passed, 0 failed** (including updated CORS test).
- `node scripts/test_payment_gateway.mjs`: **24 passed, 0 failed**.
- `node scripts/test_sqli_and_rls.mjs`: **6 passed, 0 failed**.

## 6. Remaining Limitations & Pre-Deploy Requirements

- **Edge Secret Required Before Deploy:** Because unset `ALLOWED_ORIGINS` now fails closed for browser requests, the owner **must** configure `ALLOWED_ORIGINS` in Supabase Edge Secrets on Staging (e.g., staging preview origin + `http://localhost:5173` only if needed locally) and Production (`https://antharikshatrekkers.com`) **before** deploying updated Edge Functions.
- **Not Yet Deployed:** No Edge Functions were deployed in this sprint. Live preflight verification against deployed Staging URLs remains **BLOCKED** pending owner deployment approval.
