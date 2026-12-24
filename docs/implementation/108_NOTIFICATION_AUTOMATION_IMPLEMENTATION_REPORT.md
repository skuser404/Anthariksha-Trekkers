# 108 — Notification Automation Foundation Report

**Date:** 25 Dec 2026 (IST) · **Branch:** `release/anthariksha-dec-2026` @ `9c5dda3350de68f2ec9eac688228a34c51873d4e`  
**Safety Guarantee:** Zero real emails, SMS, or WhatsApp messages were triggered or sent. Mock/local adapter only.

---

## 1. Reused Existing Infrastructure
- Existing `public.staff_notifications`, `public.staff_notification_reads`, `public.customer_notifications` (`68_`), `public.marketing_suppression_list` (`01_`), `public.email_delivery_logs`, and Edge Functions `admin-secure-ops/bookingOps.ts` & `operationsOps.ts` are preserved intact.
- **Added (`113_`):** `public.notification_jobs` queue metadata table (`UNIQUE idempotency_key`, `event_type`, `channel`, `recipient_role`, `status`, `attempts`, `max_attempts`, `consent_verified`, `correlation_id`, `last_error`, `next_retry_at`, RLS enabled, admin-read only; writes reserved for `service_role`).

## 2. Implemented Workflow Engine (`src/lib/notificationWorkflows.js`)

| Trigger (`NOTIFICATION_TRIGGERS`) | Template Key | Permitted Roles | Channels | Transactional |
|---|---|---|---|---|
| `booking_confirmation` | `booking_confirmation` | `customer` | `in_app`, `email` | Yes |
| `payment_reminder` | `payment_reminder` | `customer` | `in_app`, `email`, `whatsapp` | Yes |
| `document_reminder` | `document_reminder` | `customer` | `in_app`, `email`, `whatsapp` | Yes |
| `departure_reminder` | `departure_reminder` | `customer`, `trek_lead` | `in_app`, `email`, `whatsapp` | Yes |
| `cancellation` | `cancellation_status` | `customer`, `operations` | `in_app`, `email` | Yes |
| `refund_status` | `refund_status` | `customer`, `finance` | `in_app`, `email` | Yes |
| `internal_ops_alert` | `internal_ops_alert` | `admin`, `operations`, `finance`, `trek_lead` | `in_app`, `email` | Yes |
| `post_trek_feedback` | `post_trek_thankyou` | `customer` | `email`, `in_app` | No (requires marketing consent & honors suppression) |

**Built-in Safeguards:**
- **Deterministic idempotency keys:** `ntf:<event_type>:<channel>:<entity_id>:<bucket>`.
- **Bounded exponential retry:** `computeNextRetryDelayMs()` (`30s`, `60s`, ..., capped at `1 hr`; returns `null` when `maxAttempts` exhausted).
- **Safe template rendering:** `renderSafeTemplateText()` strips `\r`, `\n`, `\0`, `<`, `>` and caps values at `200` chars.
- **Policy enforcement:** Blocks unauthorized roles, unsupported channels, suppressed feedback emails, missing marketing consent, and missing WhatsApp consent (`whatsapp_consent_required`).
- **Mock adapter:** `createMockNotificationDispatcher()` simulates transient failure → retry → sent → deduped in memory with full audit array (zero network calls).

## 3. Tests & Status
- `scripts/test_phase3b_phase4.mjs` check `05`: **PASS** (`8` triggers, template escaping, retry backoff, fail→retry→sent→deduped, suppression, WhatsApp consent gate, bad role block).
- `sim_113_phase3b.mjs` check `08`: **PASS** (`UNIQUE idempotency_key` enforced in PG17).
- **Status:** **`IMPLEMENTED — NOT FULLY VERIFIED`** (local mock adapter & SQL schema complete; live Edge worker wiring awaits provider config & owner approval).
- **Local Completion:** `Notification Automation` = **`8 / 11` (`72.7%`)** (core engine, schema, safety gates & mock tests complete; `docs_required`/`permit_update`/`departure_reminder` Edge templates, SMS provider decision, and live hosted queue runner remain open).
