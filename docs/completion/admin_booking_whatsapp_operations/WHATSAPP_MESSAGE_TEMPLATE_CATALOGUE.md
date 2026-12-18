# WhatsApp message template catalogue

Date: 2026-12-15. Source of truth: the `communication_templates` rows seeded by `ANTHARIKSHA_STAGING_SQL/68_COMMUNICATIONS_AND_WHATSAPP_MIGRATION.sql` (not yet run).
Gemini's browser-side catalogue (click-to-chat drafts) is `src/lib/whatsappTemplates.js`, described in `docs/enterprise/WHATSAPP_MESSAGE_TEMPLATE_CATALOGUE.md`.

## 1. Status

| Category | Items |
|---|---|
| Implemented locally | 33 templates seeded by step 68: 16 customer, 11 admin, 6 Trek Lead. 31 utility, 2 marketing. Every one starts as `draft`. |
| Existing functionality preserved | Click-to-chat links still work without any template |
| Migration prepared but not executed | Step 68 |
| Configuration missing | Each template must be created in Meta WhatsApp Manager and approved. Then its approved name goes in `provider_template_name` and its status in `approval_status`. |
| Owner approval required | Final wording of every template; whether to use the two marketing templates at all |
| Deferred for QA | Rendering each template with real booking data on staging |
| Deferred for production | Submitting templates for the production WhatsApp number |

## 2. How the templates work

- **No message is sent by the API** unless all of these are true:
  1. the template is `approved`, with a provider template name;
  2. the master switch `business_invoice_settings.whatsapp_api_enabled` is on;
  3. the audience switch in `whatsapp_settings` is on;
  4. the Edge Function is deployed with its secrets.
  Until then a queued message is stored as `held_disabled`.
- **Consent.** Customer utility messages need service consent for that number. Marketing messages need separate marketing consent. A customer without the right consent gets `suppressed`, not sent. A STOP reply withdraws marketing consent.
- **Variables.** Meta numbers template variables `{{1}}`, `{{2}}`, … The "Variables, in order" column gives that order. When creating the template in Meta, `{{1}}` is the first name in the list, and so on. The server fills them from booking data (`_render_message`); staff cannot type a different amount or date into an automated message.
- **Wording.** The text below is reference wording for Meta submission. Meta may ask for changes. The owner edits it in the admin screen (`admin_save_communication_template`, admin + MFA), which raises the version.
- **Language.** All are `en`. Kannada or other languages are added as separate rows with the same key.
- **Hand-off messages** (a staff member opens WhatsApp with a prepared text) use the same wording. They are recorded as `handoff_prepared` / `handoff_opened` and are never reported as sent or delivered.

## 3. Notes for Meta approval

- Utility templates must relate to a booking or request the customer made. They must not carry offers. The two marketing templates (`customer_feedback_request`, `customer_campaign_offer`) are marked `marketing` and say "Reply STOP to stop these messages".
- `customer_support_response`, `lead_group_status_update` and `lead_operational_issue` carry a free-text variable. Meta may refuse or re-categorise a template that is mostly variable text. If so, use them as hand-off messages only.
- `support_number` is filled from `whatsapp_settings`, not from code.
- Amounts are filled in rupees with Indian digit grouping (`₹12,500`, or `₹12,500.50` when there are paise) from the server's paise values. Values staff add by hand cannot replace the booking reference or any amount.

## 4. Mapping to Gemini's browser catalogue

The brief asks for 15 customer, 11 admin and 6 Trek Lead templates. The browser catalogue has 32 entries (15 + 11 + 6). The database has 33: the same 32 plus `customer_campaign_offer` (marketing), which the campaign popup needs. Keys differ (`cust_…`, `adm_…` in the browser). The last column gives the mapping.

**Proposed rule:** the database catalogue is authoritative for anything the server sends or records. The browser catalogue is used only to draft click-to-chat text. To avoid two wordings, the browser can read `admin_list_communication_templates()` once step 68 is installed. To be agreed with Gemini.

## 5. Catalogue

### Customer templates (16)

| # | Database key | Category | Purpose | Text (reference wording) | Variables, in order | Browser key (Gemini) |
|---|---|---|---|---|---|---|
| 1 | `customer_enquiry_ack` | utility | New booking enquiry acknowledgement | Hello {{customer_name}}, thank you for your enquiry {{booking_reference}} for {{trek_name}} on {{departure_date}} for {{participant_count}} participant(s). This is not a booking confirmation yet; our team will contact you shortly. Support: {{support_number}} | `customer_name`, `booking_reference`, `trek_name`, `departure_date`, `participant_count`, `support_number` | `cust_new_enquiry_ack` |
| 2 | `customer_booking_details_received` | utility | Booking details received | Hello {{customer_name}}, we have received the participant details for {{booking_reference}} ({{trek_name}}, {{departure_date}}, {{participant_count}} participant(s)). Our team will review them and get back to you. | `customer_name`, `booking_reference`, `trek_name`, `departure_date`, `participant_count` | `cust_booking_details_received` |
| 3 | `customer_coupon_validated` | utility | Coupon validated | Hello {{customer_name}}, coupon {{coupon_code}} was checked for {{booking_reference}}: discount {{discount_amount}}, quoted amount {{final_amount}}. The amount is final only when our team confirms your booking. | `customer_name`, `coupon_code`, `booking_reference`, `discount_amount`, `final_amount` | `cust_coupon_validated` |
| 4 | `customer_booking_awaiting_confirmation` | utility | Booking awaiting confirmation | Hello {{customer_name}}, your booking request {{booking_reference}} for {{trek_name}} on {{departure_date}} is awaiting confirmation from our team. Current status: {{booking_status}}. | `customer_name`, `booking_reference`, `trek_name`, `departure_date`, `booking_status` | `cust_booking_awaiting_confirmation` |
| 5 | `customer_booking_confirmed` | utility | Booking confirmed | Hello {{customer_name}}, your booking {{booking_reference}} for {{trek_name}} on {{departure_date}} is confirmed for {{participant_count}} participant(s). Current status: {{booking_status}}. | `customer_name`, `booking_reference`, `trek_name`, `departure_date`, `participant_count`, `booking_status` | `cust_booking_confirmed` |
| 6 | `customer_payment_instructions` | utility | Payment instructions | Hello {{customer_name}}, the amount due for {{booking_reference}} is {{amount_due}}. Our team shares payment details only from our official number {{support_number}}. Please keep your payment reference. | `customer_name`, `booking_reference`, `amount_due`, `support_number` | `cust_payment_instructions` |
| 7 | `customer_manual_payment_received` | utility | Manual payment received | Hello {{customer_name}}, we have recorded your payment for {{booking_reference}}. Total paid so far: {{amount_paid}}. Balance due: {{amount_due}}. | `customer_name`, `booking_reference`, `amount_paid`, `amount_due` | `cust_manual_payment_received` |
| 8 | `customer_ticket_issued` | utility | Ticket issued | Hello {{customer_name}}, your ticket for {{trek_name}} on {{departure_date}} (booking {{booking_reference}}) is ready. Sign in to view it in My bookings: {{ticket_link}} | `customer_name`, `trek_name`, `departure_date`, `booking_reference`, `ticket_link` | `cust_ticket_issued` |
| 9 | `customer_departure_reminder` | utility | Departure reminder | Hello {{customer_name}}, a reminder that {{trek_name}} departs on {{departure_date}}. Reporting time {{reporting_time}} at {{pickup_point}}. Booking {{booking_reference}}. | `customer_name`, `trek_name`, `departure_date`, `reporting_time`, `pickup_point`, `booking_reference` | `cust_departure_reminder` |
| 10 | `customer_pickup_instructions` | utility | Pickup and transport instructions | Hello {{customer_name}}, pickup for {{trek_name}} on {{departure_date}}: {{pickup_point}} at {{reporting_time}}. Vehicle: {{vehicle_name}}. Booking {{booking_reference}}. | `customer_name`, `trek_name`, `departure_date`, `pickup_point`, `reporting_time`, `vehicle_name`, `booking_reference` | `cust_pickup_transport_instructions` |
| 11 | `customer_cancellation_ack` | utility | Cancellation request received | Hello {{customer_name}}, we have received your cancellation request for {{booking_reference}}. Our team will review it under the published cancellation policy and update you. | `customer_name`, `booking_reference` | `cust_cancellation_ack` |
| 12 | `customer_refund_status` | utility | Refund status update | Hello {{customer_name}}, refund update for {{booking_reference}}: {{refund_status}}. Amount: {{refund_amount}}. | `customer_name`, `booking_reference`, `refund_status`, `refund_amount` | `cust_refund_status_update` |
| 13 | `customer_trek_rescheduled` | utility | Trek rescheduled | Hello {{customer_name}}, {{trek_name}} planned for {{previous_date}} has moved to {{departure_date}}. Booking {{booking_reference}}. If the new date does not suit you, contact us at {{support_number}}. | `customer_name`, `trek_name`, `previous_date`, `departure_date`, `booking_reference`, `support_number` | `cust_trek_rescheduling` |
| 14 | `customer_support_response` | utility | Customer support response | Hello {{customer_name}}, an update on your request {{support_reference}}: {{support_message}} | `customer_name`, `support_reference`, `support_message` | `cust_support_response` |
| 15 | `customer_feedback_request` | marketing | Post-trek feedback request | Hello {{customer_name}}, thank you for trekking {{trek_name}} with us. We would value your feedback on the trip. Reply STOP to stop these messages. | `customer_name`, `trek_name` | `cust_post_trek_feedback` |
| 16 | `customer_campaign_offer` | marketing | Campaign offer | Hello {{customer_name}}, {{campaign_title}}: use code {{coupon_code}} on eligible trips until {{offer_end_date}}. Terms apply. Reply STOP to stop these messages. | `customer_name`, `campaign_title`, `coupon_code`, `offer_end_date` | — |

### Admin (staff) templates (11)

| # | Database key | Category | Purpose | Text (reference wording) | Variables, in order | Browser key (Gemini) |
|---|---|---|---|---|---|---|
| 1 | `admin_new_enquiry` | utility | New booking enquiry | New enquiry {{booking_reference}}: {{trek_name}}, {{departure_date}}, {{participant_count}} participant(s). Preferred contact: {{contact_channel}}. | `booking_reference`, `trek_name`, `departure_date`, `participant_count`, `contact_channel` | `adm_new_booking_enquiry` |
| 2 | `admin_new_enquiry_with_coupon` | utility | New booking with coupon | New enquiry {{booking_reference}} with coupon {{coupon_code}} (discount {{discount_amount}}, quoted {{final_amount}}): {{trek_name}}, {{departure_date}}. | `booking_reference`, `coupon_code`, `discount_amount`, `final_amount`, `trek_name`, `departure_date` | `adm_new_booking_with_coupon` |
| 3 | `admin_customer_selected_whatsapp` | utility | Customer selected WhatsApp | Enquiry {{booking_reference}} ({{trek_name}}): the customer chose WhatsApp. Please reply from the business number. | `booking_reference`, `trek_name` | `adm_channel_whatsapp` |
| 4 | `admin_customer_selected_email` | utility | Customer selected email | Enquiry {{booking_reference}} ({{trek_name}}): the customer chose email. | `booking_reference`, `trek_name` | `adm_channel_email` |
| 5 | `admin_booking_awaiting_confirmation` | utility | Booking awaiting admin confirmation | Booking request {{booking_reference}} for {{trek_name}} on {{departure_date}} is waiting for confirmation. | `booking_reference`, `trek_name`, `departure_date` | `adm_awaiting_confirmation` |
| 6 | `admin_follow_up_required` | utility | Customer follow-up required | Follow-up due for {{booking_reference}} ({{trek_name}}). Assigned to {{staff_name}}. | `booking_reference`, `trek_name`, `staff_name` | `adm_followup_required` |
| 7 | `admin_payment_record_updated` | utility | Payment record updated | Payment recorded for {{booking_reference}}. Total paid so far {{amount_paid}}; balance due {{amount_due}}. | `booking_reference`, `amount_paid`, `amount_due` | `adm_payment_record_updated` |
| 8 | `admin_cancellation_requested` | utility | Cancellation requested | Cancellation requested for {{booking_reference}} ({{trek_name}}, {{departure_date}}). | `booking_reference`, `trek_name`, `departure_date` | `adm_cancellation_requested` |
| 9 | `admin_refund_request` | utility | Refund request | Refund decision needed for {{booking_reference}}: {{refund_status}}. | `booking_reference`, `refund_status` | `adm_refund_request` |
| 10 | `admin_upcoming_departure_alert` | utility | Upcoming departure alert | {{trek_name}} departs {{departure_date}} with {{participant_count}} participant(s). Trek Lead: {{lead_name}}. | `trek_name`, `departure_date`, `participant_count`, `lead_name` | `adm_upcoming_departure_alert` |
| 11 | `admin_new_support_request` | utility | New support request | New support request {{support_reference}}: {{support_category}}. | `support_reference`, `support_category` | `adm_new_support_request` |

### Trek Lead templates (6)

| # | Database key | Category | Purpose | Text (reference wording) | Variables, in order | Browser key (Gemini) |
|---|---|---|---|---|---|---|
| 1 | `lead_new_assignment` | utility | New departure assignment | Hello {{lead_name}}, you are assigned to {{trek_name}} on {{departure_date}}. Open the Trek Lead portal for the details. | `lead_name`, `trek_name`, `departure_date` | `lead_new_assignment` |
| 2 | `lead_manifest_updated` | utility | Participant manifest updated | Hello {{lead_name}}, the participant list for {{trek_name}} on {{departure_date}} has changed ({{participant_count}} participant(s)). Please check the portal. | `lead_name`, `trek_name`, `departure_date`, `participant_count` | `lead_updated_manifest` |
| 3 | `lead_pickup_changed` | utility | Pickup changes | Hello {{lead_name}}, pickup change for {{trek_name}} on {{departure_date}}: {{pickup_point}} at {{reporting_time}}. | `lead_name`, `trek_name`, `departure_date`, `pickup_point`, `reporting_time` | `lead_pickup_changes` |
| 4 | `lead_departure_reminder` | utility | Departure reminder (Trek Lead) | Hello {{lead_name}}, a reminder that {{trek_name}} departs on {{departure_date}}. Reporting time {{reporting_time}}. | `lead_name`, `trek_name`, `departure_date`, `reporting_time` | `lead_departure_reminder` |
| 5 | `lead_group_status_update` | utility | Group status update | Update for {{trek_name}} on {{departure_date}}: {{status_message}} | `trek_name`, `departure_date`, `status_message` | `lead_group_status_update` |
| 6 | `lead_operational_issue` | utility | Operational issue notification | Operational issue on {{trek_name}} ({{departure_date}}): {{issue_summary}}. Severity: {{severity}}. | `trek_name`, `departure_date`, `issue_summary`, `severity` | `lead_operational_issue` |

