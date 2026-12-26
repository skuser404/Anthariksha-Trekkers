# 31 — Backend & Edge Function Reliability Report

**Scope:** All 14 files across `supabase/functions/{admin-secure-ops,payment-gateway,whatsapp-messaging}` (`verify_jwt = true` for `admin-secure-ops`, `false` for `payment-gateway` & `whatsapp-messaging`).

## 1. Service-Role RPC Boundary Audit (Verified)
- **Zero unauthorized service-role RPC bypasses remain.**
- Legitimate `service_role`-only RPCs: `consume_rate_limit`, `admin_bind_invitation`, `consume_admin_recovery_code` (`iam.ts`), `revoke_expired_trek_lead_assignments` (`operationsOps.ts:835`), `svc_payment_*` (`payment-gateway/handler.ts`), `svc_whatsapp_*` (`whatsapp-messaging/handler.ts`).
- Caller-JWT RPCs properly use `userClient.rpc`: `admin_save_google_integration_metadata`, `admin_retry_failed_campaign_emails` (`operationsOps.ts:1009,1039`).

## 2. Phase 2 Remediations Completed in Current Source

| File | Exact Defect Reproduced | Fix Implemented |
|---|---|---|
| `admin-secure-ops/operationsOps.ts` | Claimed `email_campaign_recipients` with invalid `'processing'` status ignoring `{ error }` → silent `200 { processed: 0 }` | Checks `{ error: claimErr }` → fails loudly with HTTP `500` referencing pending SQL `109`; caps retries (`attempt_count < 5`); checks `['sent','delivered']` dedup |
| `admin-secure-ops/operationsOps.ts` | Marketing suppression queried nonexistent `user_marketing_preferences.email`/`email_marketing_opt_in` & `communication_preferences` and failed **open** | Queries `marketing_suppression_list` + `profiles.id` → `user_marketing_preferences` (`unsubscribed`, `promotional_emails`, `trekking_offers`, `newsletters`), **fails closed** on DB errors |
| `admin-secure-ops/operationsOps.ts` | Used wrong `camp.whatsapp_invite_url` & invalid campaign status `'in_progress'` & incremented `batchSent` on DB write error | Uses `camp.whatsapp_group_link`, valid `'processing'` status, checks `remErr`, increments `batchSent` only when `!recErr` |
| `admin-secure-ops/operationsOps.ts` | `ops_save_sender_identity` trusted client `body.oauth_consent_status`; `ops_save_lead_assignment` leaked `cancelErr.message`, didn't validate `access_expires_at`, ignored `replaceLeadId` revoke error; `ops_send_certificate_batch_emails` flipped batch `'dispatched'` prematurely | Server-enforces `oauth_consent_status`; redacts `cancelErr.message`; validates ISO date (`400`); checks `revErr` (`500`); checks all `approval_selected` rows not in `(sent,delivered)` |
| `admin-secure-ops/bookingOps.ts` | Inserted nonexistent `payment_id` into `email_events` (`PGRST204` `500`); `retry_booking_email` double-incremented `attempt_count`, allowed resending `sent`/`delivered`, dropped status/traveller fields, sent `admin_new_enquiry_alert` to `customer_email` | Omits raw `payment_id` column insert until SQL `109`; returns `409` for `sent`/`delivered`; passes `retryCount: ev.attempt_count`; routes `admin_new_enquiry_alert` to `transport.config.senderEmail`; populates missing template fields |
| `admin-secure-ops/emailTemplates.ts` | Post-render CRLF subject injection risk; `lead_departure_assigned` button stripped `?plan=&token=` | Strips `/[\r\n\0]+/g` inside `buildBrandedEmail()`; uses `safeHttpsOrInternalUrl(vars.portal_url, ...)` |
| `admin-secure-ops/iam.ts` | `use_recovery_code` skipped `profiles` check and ignored `admin_sessions`/`privileged_sessions`/`audit_log` revocation errors | Verifies `profiles.role === 'admin' && account_status === 'active'`; revokes sessions even on `deleteAllFactors` failure; returns `500` on session revocation error |
| `whatsapp-messaging/handler.ts` | Ignored `{ error }` on all 3 `svc_whatsapp_mark_*` RPCs; `Number(null) === 0`; unguarded `AbortSignal.timeout` | Captures all RPC errors, tracks `dbErrors` (returns HTTP `500` + `db_errors` only when `> 0`, preserving exact `200` success contract), guards `null` code & `AbortSignal.timeout` |
| `payment-gateway/handler.ts` | Ignored `payment_gateway_orders` lookup error (`404` on DB outage); claimed `"Our team has been notified."` on attach failure without emitting any alert | Returns `503` on lookup error; logs structured `[payment-gateway] orphan provider order attach failed` and instructs user to contact support |

## 3. Open Backlog (Documented with Severity & Remediation Plan)

| Priority | Item | Location | Recommended Fix |
|---|---|---|---|
| **P1** | `customer_enquiry_notify` caller-supplied 2 MB PDF attachment sent to unverified `enquiry.customer_email` | `bookingOps.ts:449-473` | Restrict recipient to verified `actorEmail` or generate PDF server-side; add durable per-user rate limit |
| **P1** | Missing atomic claim before dispatch in `ops_process_lead_outbox`, `ops_send_certificate_batch_emails`, `ops_notify_collection_submitted`, `retry_booking_email` | `operationsOps.ts:153,838,1056`, `bookingOps.ts:647` | Insert/claim row via atomic SQL RPC (`WHERE status = 'queued'`) before calling SMTP/Resend |
| **P2** | `ops_process_campaign_batch` counter updates use stale `camp` snapshot (concurrent worker lost updates) | `operationsOps.ts:550-559` | Replace with SQL RPC recounting from `email_campaign_recipients` |
| **P2** | `generate_encrypted_backup_manifest` paginates without `.order()` and buffers entire dump in Edge RAM | `handler.ts:711-746` | Add primary-key `.order()` cursor pagination; move large DB dumps to off-site `pg_dump` |
| **P2** | `Content-Length` pre-check bypassable via chunked encoding (body decoded before UTF-8 byte cap) | All 3 Edge handlers | Stream `req.body.getReader()` and abort once bytes exceed `MAX_BODY` |
| **P2** | `resend_invitation` consumes target rate limit before authorization check; non-IAM rate limits are per-isolate | `iam.ts:155`, `index.ts:9-31` | Move `iam:invite-target` check after `admin_refresh_invitation`; back customer/lead/payment limits with `consume_rate_limit` |
| **P2** | `ops_save_google_integration` lacks `STEP_UP_REQUIRED_ACTIONS` (inconsistent with `ops_save_sender_identity`) | `authz.ts:41-46` | Owner policy decision (add to step-up list if desired) |
| **P2** | Remaining unchecked `{ error }` sites on secondary log inserts (`email_delivery_logs`, `audit_log`) & `send_booking_email` caller-supplied refund text | `handler.ts`, `bookingOps.ts:547-619`, `operationsOps.ts` | Check critical errors; source refund/invoice vars from DB and allowlist `template_key` |
| **P3** | `deno.json` absent; `@supabase/supabase-js@2` unpinned; JS-style untyped parameters in `.ts` files; `deno` CLI absent locally; `transporter.close()` missing; `timingSafeEqual` length bound | `supabase/functions/**` | Install Deno in CI (`deno check`), pin exact versions, add strict TS types |

**Verification:** `test_phase2_hardening.mjs` (`13/13`), `test_tech_completion_fixes.mjs` (`13/13`), `test_cto_remediation.mjs` (`9/9`), `test_booking_payment_journey.mjs` (`7/7`), `test_payment_gateway.mjs` (`24/24`), `test_whatsapp_messaging.mjs` (`17/17`), `test:iam` (`55/55`), `backup_verify_local.mjs` (`5/5`). *Edge Functions are NOT yet redeployed to Staging or Production.*
