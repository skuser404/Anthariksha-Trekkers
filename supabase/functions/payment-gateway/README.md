# payment-gateway Edge Function

Status: **prepared, not deployed, OFF.** No provider account or secret is configured in this repository.

## What it does

| Route | Caller | Purpose |
|---|---|---|
| `POST /functions/v1/payment-gateway` `{action:'config'}` | signed-in customer | Tells the website whether online payment is available. |
| `POST /functions/v1/payment-gateway` `{action:'create_order', booking_id, request_id}` | signed-in customer (own booking) | Creates a provider order for the booking's **server-calculated outstanding balance**. Any amount sent by the browser is ignored. |
| `POST /functions/v1/payment-gateway` `{action:'verify_checkout', provider_order_id, provider_payment_id, signature}` | signed-in customer | Checks the checkout signature, then asks the provider's API whether the payment was captured, and only then records it. |
| `POST /functions/v1/payment-gateway/webhook` | payment provider | Signed notification (HMAC-SHA256). Recorded once per provider event id. |

A booking is marked paid only by `public.svc_payment_record_event` (step 60) and only when:

- the event is signature-verified; and
- the amount and currency match the order; and
- the booking is not cancelled.

Repeated notifications are no-ops.

## Activation checklist (owner + developer, in this order)

1. **Owner:** sign the payment-provider merchant agreement and complete KYC (Razorpay is the adapter implemented here).
2. **Owner:** confirm the commercial rules. Today the order amount is the **full outstanding balance** of a staff-ticketed booking. If an advance or part payment is wanted, decide the rule first; it is not invented here.
3. **Developer:** run SQL step 60 on staging, then step 61 (verification). Rollback is 60R.
4. **Developer:** set the function secrets on **staging** with the Supabase CLI (values come from the provider dashboard, test mode). Never put them in `.env` files, frontend variables or chat:
   - `PAYMENTS_ENABLED` = `true`
   - `PAYMENT_PROVIDER` = `razorpay`
   - `RAZORPAY_KEY_ID`
   - `RAZORPAY_KEY_SECRET`
   - `RAZORPAY_WEBHOOK_SECRET`
   - `ALLOWED_ORIGINS` = the staging site origin(s)

   `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are provided by Supabase automatically.
5. **Developer:** deploy the function to staging with `--no-verify-jwt`. The function checks customer tokens itself; the webhook uses the provider signature. This matches `[functions.payment-gateway] verify_jwt = false` in `supabase/config.toml`.
6. **Owner (provider dashboard, test mode):** add the webhook URL `https://<staging-ref>.supabase.co/functions/v1/payment-gateway/webhook` with the events `payment.captured`, `order.paid` and `payment.failed`, and the same webhook secret as step 4.
7. **Super admin:** switch online payments on in the database with `admin_set_online_payments(true, '<reason>')`. This needs an authenticator step-up.
8. **Frontend (Gemini):** add the checkout button for ticketed bookings using the contract in the payment integration status report.
9. **QA (separately authorised):** run the test-mode scenarios in the deferred QA plan.
10. **Production:** only after staging sign-off, repeat steps 3–7 with live keys.

## Turning it off

Use any one of these:

- set `PAYMENTS_ENABLED=false`;
- call `admin_set_online_payments(false, '<reason>')`;
- run 60R.

The webhook keeps recording payments that are already in flight as long as its secret is set.
