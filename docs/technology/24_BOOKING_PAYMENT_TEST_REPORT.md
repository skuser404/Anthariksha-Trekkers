# 24 — Booking and Payment Test Report (Sandbox / Mocked)

**Date:** 2026-12-22 · **Mode:** Strictly synthetic data & mocked Razorpay/Supabase providers. **Zero real payments executed. Zero pricing or business rules modified.**

## 1. End-to-End Handler Journey (`scripts/test_booking_payment_journey.mjs` — `7 passed, 0 failed`)

| # | Test Scenario | Result | Evidence |
| ---: | --- | :---: | --- |
| 1 | Unapproved CORS origin rejected without wildcard `*` | **PASS** | HTTP `403`, `Access-Control-Allow-Origin: null` |
| 2 | `config` rejects invalid JWT & chunked oversized customer body (UTF-8 byte cap) | **PASS** | HTTP `401` (bad JWT), HTTP `413` (`260 KB` chunked body) |
| 3 | `create_order` ignores tampered browser `amount`/`amount_paise` (`100`) and uses DB `amount_paise` (`354900`) | **PASS** | Razorpay mock received exact `354900` |
| 4 | `verify_checkout` rejects forged signature (`400`), cross-user order (`404`), and `amount: null` provider response (`400`) | **PASS** | Bug in `razorpay.ts:89` (`Number(null) === 0`) caught & **fixed** |
| 5 | Webhook rejects unsigned payload (`401`), records signed event (`applied`), and deduplicates replay (`already_applied`) | **PASS** | Idempotent event ledger verified |
| 6 | `whatsapp-messaging` dispatch enforces strict `Bearer ` prefix (`401`) and rejects oversized body (`413`) | **PASS** | HTTP `401` & `413` verified |
| 7 | `cancellation_refund` PDF renders cleanly with `refund_pending` manual finance disclosure | **PASS** | Valid `%PDF-1.4`, `AT-CANC-1`, `refund_pending` |

## 2. Supporting Booking & Payment Regression Suites

- `test_payment_gateway.mjs`: **`24 passed, 0 failed`** (`EXIT=0`) — covers Step `60` SQL (`service_role`-only RPCs, `60R` preserves history), `OFF` by default, signature/HMAC validation, DB error `500` retry safety.
- `test_booking_ticketing.mjs`: **`6 passed, 0 failed`** (`EXIT=0`).
- `test_consolidated_remediation.mjs`: **`16 passed, 0 failed`** (`EXIT=0`) — covers variant enquiry consent honesty & rollback guards.
- `test_cto_remediation.mjs` #7: **PASS** — proves `pdfDocument.js` explicitly discloses omitted payment/summary rows.
- `sim_105_106.mjs` (PGlite): **`12 passed, 0 failed`** (`EXIT=0`) — proves `106` persists WhatsApp channel/consents and rejects missing consent (`22023`) or cross-user updates (`42501`).

## 3. Not Yet Tested (Requires Sandbox Credentials / Staging Deploy / Owner Approval)
- Live Razorpay **test-mode** checkout UI widget (no frontend checkout caller exists yet — `Not implemented`).
- Live Razorpay sandbox webhook delivery over HTTPS against deployed Staging `payment-gateway`.
- Live multi-connection concurrent booking/order races on hosted PG 17.
