# 55 · Operations Management Specification

**Phase 3B** · 25 Dec 2026 · Claude. Evidence labels and statuses as defined in [54](54_BUSINESS_OPERATING_MODEL.md) §0.

**Scope.** The 16 operations modules named in the brief. For each one this doc records:
- what exists now, with evidence;
- the required business specification (purpose, roles, information, workflow, status transitions, validation, permissions, notifications, reports, dependencies, acceptance criteria);
- the gap.

Engineering tasks are referenced as `AG-*` and listed in [62](62_ANTIGRAVITY_IMPLEMENTATION_HANDOVER.md).

**Do not rebuild.** Thirteen of the 16 modules already have tables and screens on staging. The work is mostly hardening, missing fields and a few new modules: vendors, expenses, permits/documents and checklists.

> **Concurrent work, 25 Dec 02:30–02:40 IST.** Antigravity's uncommitted, unexecuted Step 113 adds:
> - `departure_permit_checks`: one row per departure × permit, with status not_started / applied / verified / rejected / waived, a reference and a private document ref, through `SupportAndPermitsView.jsx`;
> - `notification_jobs`, a queue only;
> - executive KPIs.
>
> Each section below that it touches says so. Gaps against this spec are listed in [62](62_ANTIGRAVITY_IMPLEMENTATION_HANDOVER.md) §2. The main one is that permits that are **per trekker** (booked in each person's name) are not modelled per traveller.

## Summary

| # | Module | Admin screen (CODE) | Data (SCHEMA) | Status | Main gap |
|---|---|---|---|---|---|
| 1 | Booking management | Ticket & Booking Management; Bookings & Enquiries | `bookings`, `booking_enquiries`, tickets, invoices, stages (33, 70) | VERIFIED EXISTING (staging) | Two overlapping screens; status vocabulary overlaps |
| 2 | Customer management | Customers (`BusinessFinanceView`, customers tab) | `profiles`, `customer_support_notes`, grievances (74) | VERIFIED EXISTING (staging) | Browser-side join, 200-booking cap |
| 3 | Trek and departure management | Trek Management, Trip Status, Trek Leads, Pickups & Buses | `treks`, `trek_departures` (+capacity, 72) | PARTIALLY COMPLETE | Capacity not enforced for regular treks |
| 4 | Participant management | Ticket view; lead sheet panel | `booking_travellers`, `guardian_consents` | PARTIALLY COMPLETE | No party_size ↔ traveller-count check |
| 5 | Batch and capacity | Campaign batches; departures | `batches`, `_departure_seats` (campaign only) | PARTIALLY COMPLETE | Server-side seat check missing for regular treks |
| 6 | Permit and document verification | `SupportAndPermitsView` (in progress, Step 113) | `trek_permits` (catalogue); `departure_permit_checks` (113, pending) | PARTIALLY COMPLETE (in progress) | Not per traveller |
| 7 | Transport coordination | Trek Leads, Pickups & Buses | `bus_assignments`, pickup points, passenger assignments | VERIFIED EXISTING (staging) | No vendor link; seat cap enforced only in UI |
| 8 | Homestay and accommodation | Homestays (public listings) | `homestays` (50), `trek_accommodations` | PARTIALLY COMPLETE | No booking/rooming record per departure |
| 9 | Vendor and supplier management | None | None (113 stores `vendor_name` as free text) | **GAP** | Entire module missing |
| 10 | Guide and trek leader allocation | Trek Leads | `trek_lead_profiles`, assignments, plans, guides (35, 99 pending) | PARTIALLY COMPLETE | Step 99 pending; no availability calendar |
| 11 | Customer support | Contact Messages; grievances | `contact_messages`, `customer_grievances` (74) | VERIFIED EXISTING (staging) | No first-response timestamp on enquiries |
| 12 | Cancellation and rescheduling | Cancellation panel | `cancellations`, departure reschedule (72) | PARTIALLY COMPLETE | No booking-level reschedule; tiers not approved |
| 13 | Refund tracking | Ticket view; refunds report | `refunds` (33) | PARTIALLY COMPLETE | No paid-at date; no separation of duties |
| 14 | Operational checklists | None | Templates only (`ops_things_to_carry`) | **GAP** | No departure checklist |
| 15 | Incident reporting | Trek Lead portal; incidents report | `departure_incidents` (72) | VERIFIED EXISTING (staging) | No escalation rule for high/critical |
| 16 | Daily operations status | Overview tiles | `admin_dashboard_summary` (62) | PARTIALLY COMPLETE | **Overview tiles read keys the RPC does not return** (§16) |

---

## 1. Booking management

- **Purpose.** Turn a request into a confirmed, paid, ticketed booking with a full audit trail.
- **Exists.**
  - Ticket & Booking Management (`src/admin/modules/TicketBookingManagementView.jsx`, 1,620 lines) and Bookings & Enquiries (`src/admin/editors/BookingsView.jsx`).
  - Booking stages: enquiry → booking_request → awaiting_admin_confirmation → awaiting_payment → partially_paid → confirmed → ticket_issued → completed, plus cancellation_requested / cancelled / refund_pending / refunded / closed (SCHEMA step 70, `_stage_label`).
  - Terminal-state guard and `booking_status_history` (SCHEMA-PENDING step 112).
- **Roles.** Customer support (create, contact), operations (confirm, allocate), finance (payments).
- **Required information.** Trek, departure, party size, package variant (with or without transport), quoted price, coupon, contact channel and consent, travellers, pickup preference.
- **Status transitions (required).**
  - `new → contacted → confirmed → completed`, with `cancelled` reachable from any non-terminal state and `completed → cancelled` only for an authorised post-trek refund. This is the rule step 112 enforces.
  - The derived *stage* (step 70) is for display and reporting only and must never be written directly.
- **Validation.**
  - Price comes from the server resolver (step 111), not the browser.
  - Party size 1–60 (SCHEMA base).
  - The departure must belong to the trek (fixed in CODE, report 100 #6).
- **Permissions.** `bookings.view` / `bookings.update` / `bookings.approve` (CODE `iamPolicy.js`).
- **Notifications.**
  - Customer: `customer_enquiry_ack`, `customer_booking_confirmed`, `customer_ticket_issued`.
  - Staff: `admin_new_enquiry`, `admin_booking_awaiting_confirmation`. All are seeded templates, sending held (SCHEMA step 68).
- **Reports.** `bookings_daily`, `bookings_weekly`, `booking_stages`, `enquiry_funnel` (SCHEMA 62/76).
- **Dependencies.** Fares (D-31), capacity (§5), policy approval.
- **Gaps.**
  1. Two screens cover the same records. Keep Ticket & Booking Management as the system of record and make Bookings & Enquiries a read-only list, or retire it (AG-OPS-01). This is **duplication**.
  2. `payment_status` allows synonyms (`paid`/`fully_paid`, `refunded`/`fully_refunded`, `pending`) (SCHEMA step 33 line 295). Reports must map them, or a migration must normalise them (AG-FIN-04).
- **Acceptance.**
  - Every status change writes history.
  - A cancelled booking cannot be confirmed.
  - The stage shown equals `_booking_stage()`.
  - Only one screen can edit a booking.

## 2. Customer management

- **Purpose.** One view of a customer: bookings, enquiries, consents, communications, notes, grievances.
- **Exists.** Customers tab in `BusinessFinanceView.jsx`. It joins `profiles`, the last 200 `bookings`, 300 `booking_enquiries`, legal acceptances, marketing preferences and e-mail events **in the browser** (CODE lines 32–56). The server `customers` report masks contact details (SCHEMA 76).
- **Required information.** Profile, bookings, travellers, consents (legal and marketing), suppression status, support notes, grievances.
- **Validation.** No duplicate profiles for the same verified e-mail. Notes 2–2,000 characters (SCHEMA 74).
- **Permissions.** Viewing full contact details should require a dedicated permission (`customers.view_pii`, PROPOSED). Today any `bookings.view` holder sees them.
- **Gap.** The browser-side join and 200-row cap mean older customers show incomplete history (DOC report 80 "Finance 200-row cap"). Move to a server RPC `admin_customer_360(user_id)` with audited access (AG-OPS-02).
- **Acceptance.** A customer with more than 200 bookings in the system shows complete history, and each full-detail view writes an audit row.

## 3. Trek and departure management

- **Purpose.** Maintain the catalogue and the dated departures that are actually sold.
- **Exists.**
  - Trek Management, Trip Status, Price Editor and Itinerary Editor (CODE).
  - `trek_departures` with status scheduled / active / completed / postponed / cancelled (SCHEMA 35), `capacity` (SCHEMA 72 line 56), and a reschedule function that logs `rescheduled` events (SCHEMA 72 line 529).
- **Required information.**
  - Departure date, return date, reporting time and capacity.
  - Minimum group size to run (PROPOSED, OWNER).
  - Trek lead, vehicle, stay, permit requirement, and status with a reason.
- **Status transitions.** `scheduled → active → completed`; `scheduled → postponed → scheduled` (new date, customers notified); `scheduled|postponed → cancelled` (bookings move to cancellation with a full refund unless policy says otherwise; OWNER).
- **Validation.**
  - Return date ≥ departure date.
  - Capacity ≥ confirmed participants.
  - A departure cannot be completed while it has open critical checklist items (§14).
- **Gap.**
  - Capacity is optional and not enforced for regular treks (AGENT report 100 §3 item 9) → AG-OPS-05.
  - No minimum-group or "go / no-go" field → AG-OPS-04.
- **Acceptance.** A booking submission that would exceed capacity is rejected by the server with a clear message, and a departure cannot be completed with open critical items.

## 4. Participant management

- **Exists.** `booking_travellers` (name, age, gender, emergency contact, notes) and `guardian_consents` (SCHEMA).
- **Required.** One traveller row per participant, with an emergency contact. Guardian consent for anyone under 18 (Terms: CODE `LegalPages.jsx:440`).
- **Validation (PROPOSED).** Count of `booking_travellers` = `party_size` before a booking can move to `ticket_issued`. Age < 18 requires a guardian consent row.
- **Privacy.** Store no ID numbers or ID images (doc 54 §2, stage 7). The permit check records only that it was done (§6).
- **Gap.** Neither validation exists → AG-OPS-06.

## 5. Batch and capacity management

- **Exists.** Campaign batches with `_departure_seats()` and seat limits (SCHEMA 50/72/84), and the bus seat double-count fix (AGENT report 100).
- **Required.** Seats available = capacity − confirmed participants − active holds (holds expire, PROPOSED 48 hours, OWNER). Waitlist when full (PROPOSED).
- **Gap.** Regular treks have no server-side check → AG-OPS-05 (P1). No waitlist → PROPOSED.

## 6. Permit and document verification (new module, PROPOSED)

- **Why.** Several Karnataka forest routes require online booking in each trekker's name with the same photo ID at the gate (CODE `LegalPages.jsx:192`). Today nothing records whether this was done for each participant.
- **Data (PROPOSED).** Table `departure_permits` with:
  - `departure_id`, `booking_traveller_id`, `permit_system` (for example Aranya Vihaara);
  - `permit_reference`, `status` (not_required / to_book / booked / verified_at_gate / failed);
  - `booked_by`, `booked_at`, `verified_by`, `verified_at`, `notes`.
- **No ID numbers and no ID images.**
- **Workflow.** to_book (T-7) → booked (reference entered) → verified_at_gate (trek lead, Day 0).
- **Permissions.** Operations can create and update. Trek leads can mark verified_at_gate for their own departure only.
- **Notifications.** Internal reminder at T-7 if any traveller is `to_book` (doc 59 A-05).
- **Report.** Permit status per departure (doc 60 R-06 column).
- **Acceptance.** A departure on a permit-required trek cannot be set to `active` while any traveller is `to_book`. → AG-OPS-03.

## 7. Transport coordination

- **Exists.** `bus_assignments` (vehicle, operator, driver contact, seating capacity, route, assigned lead), pickup points, and passenger assignments with pickup status (SCHEMA 35). Pickups and transport report (SCHEMA 76).
- **Gaps.**
  - The operator is free text (no vendor link, §9).
  - The seat cap is checked in the UI only ("Bus cap server-side needed", DOC report 80).
  - No transport cost per departure (doc 56).
  - → AG-OPS-07.
- **Acceptance.** Passengers assigned to a vehicle cannot exceed `seating_capacity` (server check), and every vehicle references a vendor.

## 8. Homestay and accommodation

- **Exists.** `homestays` is a **public marketing listing** (status draft / published / unavailable / archived, price, amenities, contact; SCHEMA 50). There is also `trek_accommodations` (catalogue).
- **Gap.** No per-departure stay booking: no rooms or beds, no headcount confirmation, no meal plan, no cost. Add `departure_stays` (departure, vendor, nights, headcount, meal plan, confirmation reference, status, cost link) → AG-OPS-08.

## 9. Vendor and supplier management (new module, PROPOSED)

- **Data.** Table `vendors`:
  - type (transport / homestay / food / guide / permit agent / other);
  - legal or trading name, contact (staff-only), payment terms;
  - bank details reference (stored outside the app or encrypted: OWNER / security);
  - GSTIN if any, status (active / suspended), rating notes, documents reference.
- **Relationships.** `bus_assignments`, `departure_stays` and expenses reference `vendor_id`.
- **Permissions.** View for operations and finance. Create and update for the founder and finance. Bank details visible to finance only.
- **Acceptance.** Every direct expense on a completed departure references an active vendor or "internal". → AG-FIN-02.

## 10. Guide and trek leader allocation

- **Exists.**
  - `trek_lead_profiles` (role tier trek_lead / operations_manager, access expiry), assignments, plans, guides and single-use plan links (SCHEMA 35; 99 and 112 pending).
  - Attendance and completion reports. Trek Lead activity report (SCHEMA 76).
- **Gaps.**
  - No availability calendar.
  - No double-booking guard (one lead on two overlapping departures).
  - No payment record per lead (feeds expenses, doc 56).
  - → AG-OPS-09.
- **Acceptance.** Assigning a lead to overlapping departures is rejected, unless the founder overrides it with a reason.

## 11. Customer support

- **Exists.**
  - Contact Messages inbox.
  - `customer_grievances`, with 48-hour acknowledgement and 1-month resolution deadlines per the Consumer Protection (E-Commerce) Rules, 2020 (SCHEMA 74).
  - Grievances report.
  - `customer_support_response` template (SCHEMA 68).
- **Gaps.**
  - No first-response timestamp for booking enquiries; only `last_contacted_at` exists (SCHEMA 33) → AG-OPS-10.
  - The contact inbox has no `canMutate` gating (DOC report 80).
- **Acceptance.** Each enquiry stores `first_response_at` and a channel, and an unanswered enquiry older than [OWNER: hours] appears on the daily summary (doc 59 A-10).

## 12. Cancellation and rescheduling

- **Exists.**
  - `cancellations` (requested / under_review / approved / rejected, policy tier, proposed refund).
  - Idempotency and decision guards (CODE `TicketBookingManagementView.jsx` CancellationPanel, AGENT report 100 #4; SCHEMA-PENDING 112).
  - Customer can request a cancellation and sees every refund (CODE `MyBookingsPage.jsx`, AGENT).
  - Departure-level reschedule (SCHEMA 72).
- **Gaps.**
  - Cancellation charges are **unapproved**: all five tiers have `chargePercent: null` (CODE `src/config/cancellationPolicy.js`). Refunds cannot be computed (OWNER D-F2).
  - No booking-level transfer or reschedule flow (AGENT report 100 §8), even though the policy offers seat transfer before a cutoff that is still unset (`transferCutoffHours: null`) → AG-OPS-11.
- **Acceptance.**
  - The proposed refund is computed from the approved tier and the hours to departure.
  - Staff can override it only with a reason, which is audited.
  - A transfer changes the traveller without changing price or seat count.

## 13. Refund tracking

- **Exists.** `refunds` (requested → under_review → approved → refund_processing → partially_refunded | refunded, or rejected), with reference, method and verifier (SCHEMA 33). Refunds report (62).
- **Gaps.**
  - No `paid_at`: reports date refunds by `updated_at` (SCHEMA 62 `revenue_monthly`), which shifts if the row is edited later → AG-FIN-03.
  - Approval needs only `bookings.update` or `bookings.approve` (SCHEMA 33 `fn_can_manage_ticketing`), with no step-up and no separation of duties → AG-SEC-01 (doc 58).
- **Acceptance.**
  - A refund records `paid_at` and a payout reference.
  - The approver differs from the requester.
  - Approval requires a fresh MFA step-up.

## 14. Operational checklists (new module, PROPOSED)

- **Interim.** [templates/operations_checklist.xlsx](templates/operations_checklist.xlsx): 21 items from T-14 to Post +7, each with owner role, criticality and whether the system supports it.
- **System (PROPOSED).** `departure_checklist_items`:
  - fields: departure, template item, owner role, due date, status, evidence reference, done by, done at;
  - seeded from a template per trek type;
  - the open critical count blocks `active` / `completed` (§3) → AG-OPS-04.

## 15. Incident reporting

- **Exists.**
  - `departure_incidents` (category injury / illness / weather / transport / route / lost_item / conduct / other; severity low–critical; status open / in_progress / resolved / closed; reported by the trek lead) (SCHEMA 72).
  - Incidents report without descriptions (SCHEMA 76).
  - Platform incident runbook (DOC `docs/operations/INCIDENT_RESPONSE.md`, technology incidents only).
- **Gap.** No escalation: a `high`/`critical` incident should alert the founder immediately (doc 59 A-11) and require a written resolution before the departure can close → AG-OPS-12. Safety-incident handling procedure: OWNER (D-O4).

## 16. Daily operations status

- **Exists.** Overview tiles in `src/admin/Dashboard.jsx` (`items` array, lines 534–560 as of 02:34 IST on 25 Dec; Antigravity is editing this file now), fed by `admin_dashboard_summary` (SCHEMA 62, the only definition in the repository).
- **Defect, verified by reading code against SQL.** The tiles read keys the function does not return:

| Tile reads (CODE) | Function returns (SCHEMA 62) | Effect |
|---|---|---|
| `enquiries.confirmed`, `enquiries.pending` | `enquiries.total`, `enquiries.by_status` | Blank / "0 pending review" |
| `bookings.confirmed`, `bookings.cancelled` | `bookings.total`, `bookings.by_status`, `bookings.travellers` | Confirmed tile blank |
| `payments_received.verified_paise` | `payments_received.total_paise` (already verified-only) | "—" |
| `cancellations.requested` | `cancellations.awaiting_review` | Alerts undercount |
| `departures_next_30_days` used as a number | an object `{count, passengers}` | Renders as "[object Object] departures" |

- **When the RPC fails**, the fallback labels "Enquiries" with the count of *bookings in the last 24 hours* and "Confirmed Bookings" with the count of *all bookings*. These are misleading numbers (CODE lines 539–551).
- The defect was not reproduced in a browser (no staging login in this audit). **Fix → AG-DASH-01 (P1)**:
  - read `by_status`;
  - show "Unavailable" instead of substitute counts;
  - add a contract test.
