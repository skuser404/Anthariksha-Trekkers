---
name: payment-security
description: >-
  Use this skill when auditing, implementing, or testing Razorpay payment
  gateway flows, webhook HMAC verification, idempotency, booking amounts,
  refunds, reconciliation, or financial workflows in Anthariksha Trekkers.
---

# Payment Security

## Purpose
Protect booking pricing integrity, payment verification, webhook authenticity, idempotency, and reconciliation across Anthariksha Trekkers' financial workflows.

## When to Activate
- Touching `supabase/functions/payment-gateway/**`, `src/lib/pricing*.js`, `src/lib/bookingService.js`, `src/admin/modules/TicketBookingManagementView.jsx`, `bookingOps.ts`, or Step `60_*` payment SQL.

## Required Inspection Steps
1. Verify `PAYMENTS_ENABLED` flag and `supabase/config.toml` (`verify_jwt = false` on `payment-gateway`, verified internally).
2. Read `supabase/functions/payment-gateway/handler.ts` and `razorpay.ts` plus `bookingOps.ts` payment/invoice paths.
3. Confirm pricing and availability remain server-authoritative (never trust client-submitted amounts or frontend "success" states).

## Engineering Standards
- Verify `auth.getUser(token)` before serving authenticated `config` or creating payment orders.
- Guard nullable numeric fields (`pay?.amount != null` so `null` never coerces to `0`).
- Bind invoice/payment lookups to `.eq('booking_id', bookingId)` and handle `23505` duplicate-key races cleanly.
- Record `payment_id`, event idempotency keys, and full audit history for every state transition and refund.

## Security Requirements
- Verify webhook signatures using constant-time HMAC-SHA256 before parsing mutations or consuming idempotency keys.
- Never log raw payment secrets, full card/UPI details, or webhook signing keys.
- Never execute live payments during testing; use sandbox/test-mode keys only.
- Do not change pricing, cancellation fees, or refund business rules without explicit owner approval.

## Validation Procedures
1. `node scripts/test_payment_gateway.mjs`
2. `node scripts/test_booking_ticketing.mjs`
3. `node scripts/test_tech_completion_fixes.mjs`
4. Sandbox end-to-end replay/duplicate-webhook tests on Staging before enabling live payments.

## Common Failure Patterns
- Trusting browser redirect/callback params as proof of payment.
- `Number(null) === 0` silently validating zero-amount webhook payloads.
- Omitting `booking_id` ownership check when fetching payment/invoice records.

## Acceptance Criteria
- Server independently verifies provider signatures and amounts before marking bookings paid.
- Duplicate webhooks and retries are idempotent with zero double-charging or corrupt ledger rows.

## References to Official Documentation
- Razorpay Webhooks & Signature Verification: https://razorpay.com/docs/webhooks/validate-test/
- OWASP Payment Security / Cheat Sheet: https://cheatsheetseries.owasp.org/
- Supabase Edge Function Webhooks: https://supabase.com/docs/guides/functions/examples/stripe-webhooks
