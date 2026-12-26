# 03 — Backend and API Audit

**Date:** 2026-12-22 · **Scope:** `supabase/functions/**`, `src/services/platform/**`, `src/lib/` backend clients.

## 1. Edge Functions Topology (`supabase/config.toml`)

| Function | `verify_jwt` | Runtime Role | Operational State |
| --- | :---: | --- | --- |
| `admin-secure-ops` | `true` | Admin/IAM/Email/Campaigns/Trek Lead/Certs/Backups/Booking PDFs | Active design; **local fixes NOT yet redeployed** |
| `payment-gateway` | `false` (self-verifies JWT & HMAC) | Razorpay order/verify/config/webhook | Prepared, **disabled** (`PAYMENTS_ENABLED` off) |
| `whatsapp-messaging` | `false` (self-verifies Bearer & HMAC) | Meta Cloud API webhook & outbox dispatch | Prepared, **disabled** (`WHATSAPP_ENABLED` off) |

## 2. Backend & Edge Fixes Implemented Locally

### A. `supabase/functions/admin-secure-ops/`
- **`operationsOps.ts`:**
  - Removed all `11` `.catch(() => {})` calls on PostgREST builders (`safeAwait`) — `@supabase/postgrest-js@2.106.1` has no `.catch()`, so 6 ops actions previously threw HTTP `500` after mutating DB / sending mail (`GAP-C01`).
  - Switched `adminClient.rpc()` → `userClient.rpc()` (fail-closed `401` if `!userClient`) on `ops_save_google_integration` and `ops_retry_failed_campaign_emails` (`GAP-C02`).
  - Hardened `ops_process_campaign_batch`: atomic claim (`delivery_status: 'processing'` matching `['queued','failed']`), DB-sourced `camp.is_marketing`, unified suppression check across 3 tables, `HEADER_INJECTION_RE` on `camp.subject`, safe replacement callbacks, `hasMoreQueued` pagination (`in_progress`), safe `pending_count` update (`GAP-H02`).
  - Enforced `access_expires_at`, header sanitization, and `safeLeadName` in `ops_notify_collection_submitted` *(bodyText fixed in this CTO pass)*; verified `body.user_id` email match via `getUserById()` in `ops_invite_trek_lead` (`GAP-H07`); redacted raw `upErr?.message` *(this pass)*; allowlisted `provider_type` & forced `verification_status: 'pending_verification'`; restricted `whatsapp_url` to `wa.me`/`chat.whatsapp.com`; fixed `NaN` `ttlHours`, removed `Date.now()` from `idempKey`, moved `assignment_sent_at` update after dispatch; checked remaining queued rows before marking cert batch `'dispatched'`; replaced legacy `vercel.app` fallbacks with `https://antharikshatrekkers.com`.
- **`bookingOps.ts`:** Tightened PDF base64 regex, canonical domain/email, persisted `payment_id` in `email_events`, handled `23505` race, removed caller-controlled `body.idempotency_key` on `customer_signin_notify`, enforced `.eq('booking_id', bookingId)`, redacted raw `insErr.message`.
- **`handler.ts` / `index.ts` / `emailTemplates.ts`:** Passed `userClient` into `handleAdminOpsAction`, enforced UTF-8 byte-length cap `4_000_000` on chunked bodies, added opt-in `ENFORCE_SMTP_ALLOWLIST=true` empty-allowlist guard, upgraded `npm:nodemailer@6.9.15` → `6.10.1`, targeted expired rate-bucket eviction (replacing `.clear()`), forwarded Resend `content_type`.

### B. `payment-gateway/` & `whatsapp-messaging/`
- **`payment-gateway`:** Moved `auth.getUser(token)` **above** `action === 'config'`, removed duplicate `userErr`, guarded `pay?.amount != null` (stops `null → 0`), UTF-8 byte cap on webhook body, targeted rate-bucket eviction.
- **`whatsapp-messaging`:** Strict `/^Bearer\s+/i` prefix on `handleDispatch`, UTF-8 byte cap on webhook body.

### C. Frontend Service Clients (`src/lib/` & `src/services/platform/`)
- `src/lib/reviews.js` *(prior edit preserved untouched)*: `uploadReviewPhoto` uses `platformClient.storage.uploadToPath(...)` (prevents double-nesting).
- `src/lib/bookingService.js`: Chains `customer_set_enquiry_contact_channel` after `customer_submit_booking_enquiry_variant` and reports `contactSaved: structured` honestly.
- `src/lib/customer.js` *(fixed in this CTO pass)*: Collects `partialErrors` from all 8 secondary queries (with sanitized code-only warning) instead of silently swallowing failures.
- `src/services/platform/platformClient.js`: Optional `getAuthToken` bearer-token support in `createGatewayAdapter`.
- `src/lib/auth.js`: Stopped `USER_UPDATED` from firing sign-in notifications.

## 3. Remaining Backend Gaps

- **Not yet deployed:** Local Edge Function fixes take effect only after `supabase functions deploy` on Staging first, then Production.
- **Per-isolate rate limiting:** In-memory `Map` limits do not coordinate across Deno isolates; migrate hot endpoints to DB `consume_rate_limit` + CDN/WAF protection.
- **Deno type checking:** `deno` CLI is absent locally; add `deno check` in CI.
- **Query projections:** `src/lib/customer.js` still uses `select('*')` on several customer tables; replace with explicit column lists after confirming exact Production columns.
- **Plan token delivery:** `ops_send_lead_plan_assignment` still places `token=` in URL query string (`operationsOps.ts:1209`); migrate to POST/hash fragment in a coordinated portal update.
- **Test-email suppression:** Review whether `ops_send_test_campaign_email` should block non-admin suppressed addresses.
