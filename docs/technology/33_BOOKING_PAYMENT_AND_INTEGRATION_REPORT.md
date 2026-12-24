# 33 — Booking, Payment & Integration Reliability Report

**Mode:** Full source-code trace + mocked/sandbox handler tests + embedded PGlite trigger verification. **Zero real payments executed; zero real customer messages sent.**

## 1. End-to-End Customer Journey Reliability Matrix

| Stage | Current Implementation | Verified Failure Modes / Protections | Phase 2 Status |
|---|---|---|---|
| **1. Customer Registration & Sign-In** | `CustomerAuthPanel.jsx`, `auth.js`, `bookingService.js:69-92` | Non-enumerating messages; PKCE; `triggerCustomerSignInNotification` previously marked `sessionStorage` **before** invoke | **Hardened** (marks notified only on success) |
| **2. Trek & Itinerary Selection** | Dedicated standalone `TrekItineraryPage.jsx` (`/experiences/:slug`) | Zero modal/popup interception across all 25 static treks | **Verified in Chrome (`10/10`)** |
| **3. Batch / Date / Variant Selection** | `BookingModal.jsx`, `pricing.js` | **Fixed:** non-variant treks no longer default `packageVariant='with_transport'`; coupon resets on date/party/variant change | **Hardened** |
| **4. Participant Info & Consent** | `BookingModal.jsx`, `bookingService.js:236-265`, `bookingRequest.js` | **Fixed:** WhatsApp consent flags aligned (`wantWhatsapp && serviceConsent`, `marketingConsent && wa.valid`); UI now discloses `contactSaved === false`! *Open:* `106` vs `68` overload (Report `32`); `recordLegalAcceptances()` not atomic with enquiry RPC | **Improved (SQL `106` pending reconciliation)** |
| **5. Booking Creation & Idempotency** | `customer_submit_booking_request` / `customer_submit_booking_enquiry_variant` | Client UUID `requestId`; unique idempotency index on DB. *Open:* fallback when `variant` RPC missing drops `package_variant` | **Tested locally (mocked/PGlite)** |
| **6. Payment Initiation (`create_order`)** | `payment-gateway/handler.ts:167-205` (Razorpay **OFF**) | Browser `amount`/`amount_paise` ignored; DB `amount_paise` authoritative. **Fixed:** orphan attach failure emits structured error log + accurate message | **Backend hardened; UI not built** |
| **7. Payment Verification (`verify_checkout`)** | `payment-gateway/handler.ts:207-235`, `razorpay.ts:89` | HMAC SHA-256 verified; `Number(null)` guarded. **Fixed:** `payment_gateway_orders` lookup error returns `503` instead of `404` | **Tested locally (`24/24` + `7/7`)** |
| **8. Webhook Processing** | `payment-gateway/handler.ts:238+`, Step `60` SQL | Unsigned rejected (`401`); replay deduplicated (`already_applied`). *Open (Step 60 SQL):* late capture on cancelled/superseded order needs explicit `needs_review` flag; `svc_payment_prepare_order` should recompute `gross - paid` | **Mock-tested (`OFF` in Prod)** |
| **9. Confirmation & Ticket PDF** | `pdfDocument.js`, `TicketBookingManagementView.jsx` | Omission disclosures for `>7` payments / `>40` summary rows; valid `%PDF-1.4` | **Tested (`6/6` + `7/7`)** |
| **10. Email Delivery & Retry** | `bookingOps.ts`, `operationsOps.ts`, `emailTemplates.ts` | **Fixed:** removed nonexistent `payment_id` column insert; fixed `retry_booking_email` double-increment, `409` duplicate block & `admin_new_enquiry_alert` customer leak; fixed `ops_process_campaign_batch` claim error handling, `'processing'` status, `whatsapp_group_link`, fail-closed marketing suppression; post-render CRLF strip; `bookingService` checks `invoke()` `{ error }` | **Hardened (needs SQL `109` + redeploy)** |
| **11. WhatsApp Communication** | `whatsapp-messaging/handler.ts` (Meta Cloud API **OFF**) | **Fixed:** captures `{ error }` on all 3 `svc_whatsapp_mark_*` RPCs (returns `500` + `db_errors` on failure), guards `null` error code & `AbortSignal.timeout`. Note: `/^Bearer\s+/i` is RFC 6750 case-insensitive | **Hardened (`17/17`, `OFF` in Prod)** |
| **12. Cancellation & Refund** | `customer_request_cancellation`, `admin_process_cancellation_refund`, **`109` trigger** | **Fixed in SQL `109`:** `trg_refunds_no_overrefund` locks booking `FOR UPDATE` and blocks cumulative non-rejected refunds `> total_paid_paise` (PGlite verified: `60k+40k` ok, `60k+50k` blocked). *Open:* Step `33` still inserts `refunds` row for `under_review`/`rejected` decisions | **Local + SQL `109` ready** |

## 2. Integration Status Summary
- **Email (SMTP / Resend):** Code ready & hardened; requires live `APPROVED_SMTP_HOSTS` + `ENFORCE_SMTP_ALLOWLIST=true` + SQL `109` + Edge redeploy.
- **Razorpay Online Payments:** Backend hardened (`24/24` + `7/7` mocked); **disabled**; no checkout UI widget; no live sandbox HTTPS webhook test yet.
- **Meta WhatsApp Cloud API:** Backend hardened (`17/17` mocked); **disabled**; manual `wa.me` handoff remains active fallback.
- **Google Workspace / Drive Sync:** Metadata RPC uses `userClient.rpc`; live OAuth credentials disabled pending approval.
