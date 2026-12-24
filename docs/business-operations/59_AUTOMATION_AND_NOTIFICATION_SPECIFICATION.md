# 59 · Automation and Notification Specification

**Phase 3B** · 25 Dec 2026 · Claude. Evidence labels as in [54](54_BUSINESS_OPERATING_MODEL.md) §0.

**Nothing here is switched on.** No message was sent and no automation was enabled. Every automation below is **OWNER APPROVAL REQUIRED** (D-A1), first in staging test mode, then one by one in production.

## 1. What already exists (verified)

| Component | Evidence | State |
|---|---|---|
| 33 communication templates (16 customer, 11 admin, 6 trek-lead; the admin card says "32 safe templates"), including `customer_enquiry_ack`, `customer_booking_confirmed`, `customer_payment_instructions`, `customer_departure_reminder`, `customer_cancellation_ack`, `customer_refund_status`, `customer_feedback_request`, `admin_new_enquiry`, `admin_cancellation_requested`, `admin_upcoming_departure_alert`, `lead_departure_reminder` | SCHEMA 68 (`communication_templates` seed) | Installed on staging |
| Sending switch | `business_invoice_settings.whatsapp_api_enabled` plus an Edge secret; until both are set, messages are stored as **`held_disabled`** and never sent | SCHEMA 68 header |
| Delivery modes | `api` or `click_to_chat` (a staff member taps to send) | SCHEMA 68 line 329 |
| Consent and suppression | `customer_contact_preferences`, `communication_consent_events`, `marketing_suppression_list`; marketing consent is fail-closed (fixed in report 79) | SCHEMA 68; DOC report 80 |
| E-mail | `email_templates`, `email_delivery_logs`, SMTP via Edge with host allow-list (SEC-O8) | SCHEMA; AGENT report 101 |
| Group e-mail campaigns | `group_communication_campaigns`, batch processing (non-atomic counters open) | DOC report 80 |
| Job queue (in progress) | `notification_jobs` with an idempotency key, event types matching §2, `consent_verified`, attempts, retry and status, **no dispatcher** | SCHEMA-PENDING Step 113 |

**Gap.** There is no scheduler. Nothing runs on a timer: no cron or `pg_cron` runner is defined, and `svc_payment_expire_orders` has no runner (AGENT report 100 §5). Every time-based automation below needs one scheduled job (AG-AUT-01).

## 2. Automation catalogue

Common rules for every automation:
- **(a)** Idempotency key = `event_type:entity_id:window`, so the same automation never fires twice for the same booking.
- **(b)** Consent is checked at send time, not at queue time.
- **(c)** Quiet hours 21:00–08:00 IST for customer messages (PROPOSED, OWNER).
- **(d)** Failures retry up to 3 times with backoff, then go to `failed` and appear on the daily summary.
- **(e)** Every job writes `notification_jobs` + `communication_messages`/`email_delivery_logs`, with **no message body containing ID numbers or payment details**.
- **(f)** A kill switch per automation (PROPOSED: `automation_settings.enabled`).

| ID | Automation | Trigger | Recipient | Conditions | Template (existing) | Failure handling | Audit | Status |
|---|---|---|---|---|---|---|---|---|
| A-01 | Booking confirmation | Booking status → `confirmed` (status-history row, Step 112) | Customer | Transactional; channel = customer's preferred; not suppressed for transactional | `customer_booking_confirmed`, then `customer_ticket_issued` when the ticket PDF exists | Retry ×3; on final failure, alert the trek coordinator to send manually (click-to-chat) | Job + message log; the ticket PDF is linked via `booking_documents` | PROPOSED · OWNER |
| A-02 | Payment reminder | Daily at 10:00 IST: confirmed bookings with `outstanding_paise > 0` and departure in [OWNER: 7 and 3] days | Customer | Only after a confirmed deposit rule (D-F6); max 2 reminders per booking; stop once paid | `customer_payment_instructions` | Retry; never escalate tone automatically | Job log | BLOCKED (D-F6) |
| A-03 | Document / participant-details reminder | T-7: confirmed booking where traveller rows < party size, or a guardian consent is missing for a traveller under 18 | Customer | Transactional | New template `customer_details_required` (exists only as a gap: `docs_required` listed open in report 100 §8) | Retry; list on the ops daily summary | Job log | PROPOSED (needs template) |
| A-04 | Permit verification reminder (internal) | T-7 and T-3: departure on a permit-required trek with any permit check not `verified` | Trek coordinator, ops manager | Internal | `admin_upcoming_departure_alert` (extend with permit counts) | In-app + e-mail | Job log | PROPOSED (needs Step 113 permits) |
| A-05 | Departure reminder | T-2 at 18:00 IST | Customer; trek lead (`lead_departure_reminder`) | Departure `scheduled`/`active`; pickup point assigned | `customer_departure_reminder`, `customer_pickup_instructions`, `ops_things_to_carry` | Retry; if no pickup point is assigned, do not send; alert ops | Job log | PROPOSED · OWNER |
| A-06 | Internal ops notifications | Events: new enquiry, booking awaiting confirmation, cancellation requested, refund requested, collection submitted, high/critical incident | Role inbox (`staff_notifications`) + e-mail to the role | Always on for internal staff (no marketing consent applies) | `admin_new_enquiry`, `admin_booking_awaiting_confirmation`, `admin_cancellation_requested`, `admin_refund_request`, `lead_operational_issue` | In-app is the fallback if e-mail fails | `staff_notifications` + read receipts (`staff_notification_reads`) | PARTIALLY COMPLETE (enquiry alert exists: `admin_new_enquiry_alert`, report 80) |
| A-07 | Cancellation notification | Cancellation `requested` → acknowledge; `approved`/`rejected` → decision | Customer | Transactional | `customer_cancellation_ack` | Retry; manual fallback | Job + `booking_status_history` | PROPOSED · BLOCKED for refund amounts until D-F2 |
| A-08 | Refund status notification | Refund status → `approved`, `refund_processing`, `refunded` | Customer | Transactional; include amount and expected working days only after D-F2 (`refundProcessingWorkingDays` is null) | `customer_refund_status` | Retry | Job log | BLOCKED (D-F2) |
| A-09 | Post-trek feedback | Departure `completed` + 24 h | Customer (each booking contact) | Transactional-adjacent: send once; no incentive; link to the review page (doc 51 §2.4 rules) | `customer_feedback_request` | No retry beyond 1 | Job log; review QR tokens (review system) | PROPOSED · OWNER |
| A-10 | Daily management summary | Daily 08:30 IST | Founder; tech & ops lead | Internal | New `admin_daily_summary` (e-mail): yesterday's enquiries, bookings, cash, refunds requested, departures in the next 7 days with readiness, overdue grievances, failed jobs | If the summary fails, the next day's summary includes "previous summary failed" | Job log | PROPOSED |
| A-11 | Safety escalation | Incident severity `high` or `critical` inserted | Founder (immediately), ops manager | Internal; no customer message automatically | `lead_operational_issue` → founder | Retry every 5 minutes ×3, then phone escalation (manual, OWNER procedure D-O4) | Incident + job log | PROPOSED · OWNER |

## 3. Marketing messages are separate

`customer_campaign_offer` and group campaigns are **marketing**. They need explicit opt-in (`user_marketing_preferences`), must respect `marketing_suppression_list`, and need an unsubscribe in every message. They must not be triggered by a booking event, and stay out of scope until Phase 4 (doc 69).

## 4. Acceptance criteria (for AG-AUT-01 / AG-AUT-02)

1. With sending disabled, every automation creates a `notification_jobs` row with status `queued`/`suppressed` and **no outbound call**. This is the staging test mode.
2. The same trigger twice creates one job (idempotency key).
3. A suppressed or opted-out customer gets a `suppressed` job, and no marketing message is ever sent to them.
4. Quiet hours defer the send and do not drop it.
5. A failed job appears on the A-10 summary.
6. Message logs never contain government ID numbers, card or UPI details, or full payment references (last 4 only, as the payments report already does).
