# Payment integration status

Date: 2026-12-15.

**Online payments are not live and not configured.** No provider account, key or webhook exists in this project.

Today, payments are recorded manually by staff with `admin_record_payment` (step 33). That flow is unchanged.

## 1. Status

| Item | Status |
|---|---|
| Manual payment ledger, receipts and invoices (step 33; step 47 hardening) | Existing implementation preserved. Installed on staging. |
| Website label "Online Payment Coming Soon" (`src/lib/integrations.js`) | Existing implementation preserved. Correct until payments are switched on. |
| **Database architecture** (step 60: orders, provider events, switch, ledger write) | Implemented locally; database migration prepared but not executed. |
| **Edge Function `payment-gateway`** (Razorpay adapter, checkout, webhook) | Implemented locally; not deployed. |
| Provider merchant account, KYC, live and test keys | **Owner action required.** |
| Function secrets and webhook registration | Configuration required (names only in §4). |
| Checkout button on ticketed bookings (My bookings) | **Not built.** The frontend workstream owns it; contract in §5. |
| Advance or part payment rules | **Owner decision.** Today the order is always the full outstanding balance; no rule was invented. |
| Testing in provider test mode | Waiting for testing (separately authorised). |

## 2. Safety properties (implemented)

- **The server decides the amount.** An order is created only for a booking that staff have ticketed and confirmed, and only for that booking's `outstanding_paise`, as computed by the database. Any amount the browser sends is ignored.
- **Ownership.** A customer can pay only bookings linked to their own account.
- **Signature-verified, provider-confirmed.** The booking ledger changes only through `svc_payment_record_event`, and only for a webhook with a valid HMAC-SHA256 signature, or a checkout whose signature is valid **and** which the server re-confirms with the provider's API. A browser redirect alone changes nothing.
- **Idempotent.** Each provider event id is processed once. Each provider payment becomes at most one ledger row (`gw:<provider>:<payment id>`). Webhook retries and repeated notifications are no-ops.
- **No event-id squatting.** Unsigned messages are refused without being stored, so a forged message cannot block a genuine one.
- **Immutable history.** Provider events cannot be deleted or edited after processing, and paid orders cannot be changed. The ledger write mirrors `admin_record_payment`: payment row, booking totals, receipt invoice, status history and audit log.
- **Problems are flagged, never hidden.** These cases go to `needs_review` for a refund decision:
  - a captured amount different from the order;
  - a second payment on an already paid order;
  - money captured for a cancelled booking.
- **OFF by default, three switches.** All three must be on: `PAYMENTS_ENABLED=true`, the provider secrets, and the database switch `admin_set_online_payments(true, reason)`, which needs a super admin with step-up and is audited.
- No card data is ever stored. No service key or provider secret is in frontend code (checked by `scripts/test_payment_gateway.mjs`).

## 3. Checks run (implementation-level, not QA)

| Check | Result |
|---|---|
| `scripts/test_payment_gateway.mjs` (signature maths, OFF behaviour, ownership, server amount, webhook, no secrets in responses) | 24/24 pass |
| Local PostgreSQL simulation of steps 60/61/60R | 50/50; 51/51 with step 47 applied |

## 4. Activation (see `supabase/functions/payment-gateway/README.md`)

Do these in order:

1. Owner signs the provider agreement and confirms the payment rules.
2. Run step 60, then step 61, on staging.
3. Set the staging function secrets with the Supabase CLI: `PAYMENTS_ENABLED`, `PAYMENT_PROVIDER`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` and `ALLOWED_ORIGINS`. Never put these in `.env` files, `VITE_` variables or chat.
4. Deploy `payment-gateway` to staging (JWT verification off at the gateway, as set in `supabase/config.toml`; the function checks tokens itself).
5. Register the webhook (`…/functions/v1/payment-gateway/webhook`; events `payment.captured`, `order.paid`, `payment.failed`).
6. Switch on with `admin_set_online_payments`.
7. Build the frontend button.
8. Run test-mode QA.
9. Production only after sign-off.

## 5. Contract for the checkout button (frontend workstream)

The endpoint is `POST {SUPABASE_URL}/functions/v1/payment-gateway` with the customer's access token.

| Request | Response |
|---|---|
| `{action:'config'}` | `{configured, provider, key_id}`. Show the button only when `configured` is true. |
| `{action:'create_order', booking_id, request_id}` (`request_id`: a new random id per click) | `{provider_order_id, amount_paise, currency, receipt, key_id}`. Open the provider checkout with these values exactly. `409` codes: `not_payable`, `nothing_due`, `order_closed`. `503`: `payments_not_configured`. |
| `{action:'verify_checkout', provider_order_id, provider_payment_id, signature}` (from the provider's success callback) | `200 {status:'paid'}`, or `202 {status:'pending'|'review'}`. Then refresh with `rpc('customer_payment_status', {p_booking_id})`. Never show "paid" from the callback alone. |

Staff screen: `rpc('admin_payment_gateway_orders', {p_status, p_from, p_to})` lists attempts and outcomes.
