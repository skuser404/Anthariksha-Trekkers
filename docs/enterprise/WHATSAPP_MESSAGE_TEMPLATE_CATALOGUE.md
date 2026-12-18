# WhatsApp Business Message Template Catalogue

**Date:** 2026-12-15  
**Source Module:** `src/lib/whatsappTemplates.js`  
**Admin Viewer:** `src/admin/modules/WhatsAppCommunicationView.jsx`

> [!IMPORTANT]
> Automated Cloud API messaging is **disabled** (`WHATSAPP_BUSINESS_CONFIG.apiEnabled = false`) until official Meta WhatsApp Business Platform credentials and verified template approvals are supplied by the business owner. User-initiated links generate pre-filled `https://wa.me/...` drafts only and never claim server delivery.

## 1. Placeholder Safety Contract

Every variable passes through `sanitizeTemplateValue(val, maxLen)` stripping `<`, `>`, `{`, `}`, and ASCII control characters (`0x00–0x1F`) before substitution:

- `{{customer_name}}`
- `{{booking_reference}}`
- `{{trek_name}}`
- `{{departure_date}}`
- `{{participant_count}}`
- `{{coupon_code}}`
- `{{discount_amount}}`
- `{{final_amount}}`
- `{{booking_status}}`
- `{{ticket_link}}`
- `{{support_number}}` (read dynamically from CMS site settings; never hardcoded)

## 2. Customer Templates (15)

| Key | Name | Category | Opt-In Required | Purpose |
|---|---|---|---|---|
| `cust_new_enquiry_ack` | New Booking Enquiry Acknowledgement | UTILITY | No | Instant enquiry acknowledgement (`Pending Review`) |
| `cust_booking_details_received` | Booking Details Received | UTILITY | No | Confirms passenger roster & quoted rate saved |
| `cust_coupon_validated` | Coupon Validated | UTILITY | No | Server-verified coupon & indicative payable summary |
| `cust_booking_awaiting_confirmation` | Booking Awaiting Confirmation | UTILITY | No | Coordinator slot review status |
| `cust_booking_confirmed` | Booking Confirmed | UTILITY | No | Official booking confirmation notice |
| `cust_payment_instructions` | Payment Instructions | UTILITY | No | Manual UPI / bank instructions & payable due |
| `cust_manual_payment_received` | Manual Payment Received | UTILITY | No | Receipt note after verified ledger payment |
| `cust_ticket_issued` | Ticket Issued | UTILITY | No | Ticket link notification (`/my-bookings`) |
| `cust_departure_reminder` | Departure Reminder | UTILITY | No | Pre-trek batch schedule & pickup reminder |
| `cust_pickup_transport` | Pickup and Transport Instructions | UTILITY | No | Boarding point, departure time & link |
| `cust_cancellation_ack` | Booking Cancellation Acknowledgement | UTILITY | No | Acknowledges cancellation request review |
| `cust_refund_status_update` | Refund Status Update | UTILITY | No | Communicates refund processing state |
| `cust_trek_rescheduling` | Trek Rescheduling | UTILITY | No | Notifies itinerary/weather reschedule notice |
| `cust_support_response` | Customer Support Response | UTILITY | No | Coordinator reply reference |
| `cust_post_trek_feedback` | Post-Trek Feedback Request | MARKETING | **Yes** | Optional feedback invitation for opted-in users |

## 3. Admin Operational Alert Templates (11)

| Key | Name | Category |
|---|---|---|
| `adm_new_booking_enquiry` | New Booking Enquiry | UTILITY |
| `adm_new_booking_with_coupon` | New Booking with Coupon | UTILITY |
| `adm_channel_whatsapp` | Customer Selected WhatsApp | UTILITY |
| `adm_channel_email` | Customer Selected Email | UTILITY |
| `adm_awaiting_confirmation` | Booking Awaiting Admin Confirmation | UTILITY |
| `adm_followup_required` | Customer Follow-Up Required | UTILITY |
| `adm_payment_record_updated` | Payment Record Updated | UTILITY |
| `adm_cancellation_requested` | Cancellation Requested | UTILITY |
| `adm_refund_request` | Refund Request | UTILITY |
| `adm_upcoming_departure_alert` | Upcoming Departure Alert | UTILITY |
| `adm_new_support_request` | New Support Request | UTILITY |

## 4. Trek Lead Operational Templates (6)

| Key | Name | Category |
|---|---|---|
| `lead_new_assignment` | New Departure Assignment | UTILITY |
| `lead_updated_manifest` | Updated Participant Manifest | UTILITY |
| `lead_pickup_changes` | Pickup Changes | UTILITY |
| `lead_departure_reminder` | Departure Reminder | UTILITY |
| `lead_group_status_update` | Group Status Update | UTILITY |
| `lead_operational_issue` | Operational Issue Notification | UTILITY |
