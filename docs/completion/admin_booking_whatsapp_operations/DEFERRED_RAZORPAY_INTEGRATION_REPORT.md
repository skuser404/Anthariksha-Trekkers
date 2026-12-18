# Deferred Razorpay integration report

Date: 2026-12-15. The brief: *"Razorpay is explicitly postponed."* Nothing in this brief switches on, configures or deploys online payments.
Full design and contract: `docs/completion/PAYMENT_INTEGRATION_STATUS.md` (previous brief). Gemini's report: `docs/enterprise/DEFERRED_RAZORPAY_INTEGRATION_REPORT.md`.

## 1. Status

| Category | Items |
|---|---|
| Implemented locally | In the previous brief, not this one: step 60 (orders, provider events, OFF switch, ledger write) with 60R and 61; Edge Function `payment-gateway` (Razorpay adapter); `scripts/test_payment_gateway.mjs` |
| Existing functionality preserved | Manual payments by staff (`admin_record_payment`), receipts and invoices, the "Online Payment Coming Soon" label. Steps 66 → 76 do not depend on step 60 and do not change it. |
| Migration prepared but not executed | Step 60 (staging). Not needed for 66 → 76; S00 reports it separately. |
| Configuration missing | Razorpay merchant account, KYC, keys, webhook secret — **do not create or share them now** |
| Owner approval required | Resuming the work at all; the payment rules |
| Deferred for QA | Test-mode payments |
| Deferred for production | Everything |

## 2. What keeps it off

1. Step 60 is not installed on staging or production.
2. If it were installed, three switches would still all have to be on:
   - the `PAYMENTS_ENABLED` secret;
   - the provider secrets;
   - the database switch `admin_set_online_payments`, which needs a super admin with step-up and is audited.
3. The `payment-gateway` function is not deployed.
4. S00 (staging) and R00 (production) both report the switch. Anything but `NOT_INSTALLED` or `OFF` means stop.

## 3. How this brief's work fits a later payment integration

| This brief | Effect on payments later |
|---|---|
| Booking stages (step 70) | Payment stages (awaiting payment, partially paid, confirmed) already read the payment ledger. A verified gateway payment writes the same ledger, so stages update by themselves. A browser redirect changes nothing. |
| Ticket rule (step 70) | `advance_payment` or `full_payment` would issue the ticket automatically when a verified payment meets the rule |
| Payable bookings | Step 60 accepts only bookings that staff have **confirmed** and that have a booking code, for the server's outstanding amount. Booking requests (step 70) are never payable. |
| Notifications (steps 68, 70) | Payment notices already fire on any ledger row, whatever its source |
| Reports (step 76) | `payments`, `outstanding`, `revenue_monthly` include gateway payments with no change |

## 4. Rules kept from the brief

- No payment credential was requested or shown.
- No advance percentage, fee or GST was invented.
- No booking is marked paid from a browser redirect.

## 5. When the owner decides to resume

Do these in order:

1. Sign the provider agreement and confirm the payment rules (advance or full payment; refund handling).
2. Run step 60 → 61 on staging.
3. Set the secrets in the Supabase dashboard, by name, never in chat.
4. Deploy `payment-gateway` to staging.
5. Register the webhook.
6. Build the checkout button (frontend).
7. Test in provider test mode.
8. Production only after sign-off. It needs its own reconciled script from R00, not a copy of step 60.
