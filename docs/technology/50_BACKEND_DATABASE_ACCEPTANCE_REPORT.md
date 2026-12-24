# 50 — Backend & Database Acceptance Report

**Scope:** All 3 Supabase Edge Functions (`14` files), `scripts/check_rpc_contracts.mjs`, Staging SQL sequence (`102A`, `104`–`109`), and live read-only Staging fingerprint.
**Final Status:** **`PARTIALLY COMPLETE`** *(local code, SQL parsing, PGlite sims, and RPC contracts verified; hosted Staging SQL execution & Edge redeploys are owner-gated `BLOCKED`).*

## Files Changed in Final Sprint
- `supabase/functions/admin-secure-ops/bookingOps.ts`: closed `customer_enquiry_notify` caller-supplied PDF relay phishing vector (attaches caller PDF & sends to `enquiry.customer_email` **only** when matching verified `actorEmail`); allowlisted `ALLOWED_BOOKING_TEMPLATES` in `send_booking_email`.
- `supabase/functions/admin-secure-ops/operationsOps.ts`: null-safe `String(report.collection_method || 'unknown').toUpperCase()`; `sanitizeHeaderText` on certificate batch email subject.
- `supabase/functions/admin-secure-ops/iam.ts`: moved `iam:invite-target` durable limit **after** `admin_refresh_invitation` authorization succeeds (prevents pre-authz target rate-limit DoS).
- `supabase/functions/admin-secure-ops/handler.ts`: validated/capped `X-Correlation-ID` (`/^[A-Za-z0-9._-]{1,64}$/`).
- `supabase/functions/admin-secure-ops/index.ts`: closed SMTP `transporter.close?.()` inside `finally`.
- *(Preserved Phase 2/3 fixes: `bookingOps` `payment_id` omission & `retry_booking_email` fixes; `operationsOps` `'processing'` claim check, fail-closed marketing suppression, `whatsapp_group_link`, `oauth_consent_status`, cert batch check; `emailTemplates` post-render CRLF strip & `portal_url`; `iam.ts` `use_recovery_code` `profiles` & revocation checks; `whatsapp-messaging` `dbErrors`; `payment-gateway` `ownErr` & orphan alert; reconciled `106` & `bookingService.js` 7-arg RPC; prepared `108` & `109`.)*

## Tests Executed & Evidence
- `scripts/check_rpc_contracts.mjs`: **PASS** (`119` unique RPCs called, `408` SQL functions defined, `56` in Prod SQL, `63` Staging-only, **`0` missing in repo**).
- `@libpg-query/parser@17.8.0`: **`20/20` pending SQL files parsed OK** (`102A`, `102V`, `104`–`109` + `*V`/`*R`).
- PGlite simulations: `sim_106_reconciled` **`4/4`**, `sim_108_coupon` **`8/8`**, `sim_109_phase2` **`7/7`**.
- Live read-only Staging fingerprint (`uygidabjpzbcmmgwnrku`): `0` Prod markers, **`164/164` RLS enabled**, `step68_7arg=true`, `draft106_6arg=false`, `s102a_still_has_chr0=true`, `104`–`109` pending.
- Edge suites: `test_payment_gateway` **`24/24`**, `test_whatsapp_messaging` **`17/17`**, `test_booking_payment_journey` **`7/7`**, `test:iam` **`55/55`**, `test_phase2_hardening` **`13/13`**.

## Outstanding Dependencies
- Owner approval to run Staging SQL `102A` → `104` → `105` → `106` → `107` → `108` → `109` and redeploy Edge Functions (`admin-secure-ops`, `payment-gateway`, `whatsapp-messaging`).
- Owner approval for Production `00S` → `01_PROD` → `01V` (live `/review` outage).
- `deno check` / exact pinned `deno.json` (Deno CLI unavailable locally); chunked streaming body reader (`req.body.getReader()`) and SQL RPC atomic counters remain Phase 5 enhancements.
