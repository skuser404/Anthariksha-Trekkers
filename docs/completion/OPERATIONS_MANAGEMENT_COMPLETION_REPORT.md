# Operations management completion report

Date: 2026-12-15.

## 1. Status

| Capability | Backend | Status |
|---|---|---|
| Departures (date, return, reporting time, rules, safety, WhatsApp group link policy) | `trek_departures` (step 35) | Existing implementation preserved. Installed on staging and production. |
| Pickup points, bus assignments, passenger assignments, pickup status history | Step 35 tables; `lead_update_pickup_status` | Existing implementation preserved. |
| Trek leads: profiles, assignments, expiry, revocation, lifecycle emails | Steps 35/39; `fn_lead_can_access_booking/departure`; `revoke_expired_trek_lead_assignments`; `ops_invite_trek_lead`, `ops_expire_lead_assignments`, `ops_notify_lead_lifecycle` | Existing implementation preserved. |
| Cash/UPI collections by leads, staff verification, link to ledger | `lead_submit_collection_report`, `admin_verify_collection_report` | Existing implementation preserved. |
| Group communication campaigns (templates, recipients, batches, test send) | Step 35 tables; `ops_process_campaign_batch`, `ops_send_test_campaign_email` | Existing implementation preserved. Needs SMTP. |
| **Dashboard summary and operational reports** | Step 62: `admin_dashboard_summary(from, to)`, `admin_report(name, from, to)` | Implemented locally; migration prepared but not executed. |
| Report screen with CSV export | — | **Not built.** The frontend workstream owns it; contract in §2. |
| Automatic departure reminders | — | **Not implemented.** It needs an approved template set, a scheduler and working SMTP. Proposed as a later backend step once SMTP is verified. |
| WhatsApp automation | — | **Disabled by design.** Only click-to-chat links exist. It stays off until a WhatsApp Business provider and approved templates exist. |

## 2. Contract for the reports screen (frontend workstream)

Both functions need a signed-in staff session with booking view permission. Amounts are paise (INR) and dates are India Standard Time. The default range is the last 30 days; the maximum is two years.

| Call | Returns |
|---|---|
| `rpc('admin_dashboard_summary', {p_from, p_to})` | `{range, enquiries{total,by_status}, bookings{total,travellers,by_status}, payments_received{total_paise,online_paise,manual_paise,count}, receivables{outstanding_paise,bookings}, refunds{refunded_paise,open_count,open_paise}, cancellations{requested_in_range,awaiting_review}, coupons{redemptions,discount_paise}, departures_next_30_days{count,passengers}, collections_awaiting_verification{count,amount_paise}, online_payment_orders, trips_by_status}` |
| `rpc('admin_report', {p_report, p_from, p_to, p_limit})` | `{report, from, to, rows[]}` |

`p_report` takes one of these values:

- `revenue_by_trip`
- `payments` (references show the last 4 characters only)
- `outstanding`
- `refunds`
- `cancellations`
- `coupons`
- `departures`
- `collections`
- `enquiry_funnel`

Errors: `42501` no permission; `22023` unknown report or bad range.

`online_payment_orders` is `null` until step 60 is installed. `trips_by_status` is present because step 52 is installed.

## 3. Checks run (implementation-level, not QA)

The local PostgreSQL simulation of steps 62/63/62R passed 27/27. It covered access refusals, the totals on sample data, every report, the reference masking, range validation, and a rollback that touches no data.
