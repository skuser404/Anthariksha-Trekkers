# 54 · Business Operating Model

**Phase:** 3B, Business Operations, Finance, Management Control and Reporting
**Prepared:** 25 Dec 2026, by Claude (Business Operations Analyst). Read-only audit: no code, data, SQL, settings or communications were touched.
**Repository state audited:** `release/anthariksha-dec-2026` @ `9c5dda3`, with Antigravity's uncommitted Phase 1 and Phase 2 work in the tree (reports [100](../implementation/100_PHASE_1_BOOKING_AND_OPERATIONS_REPORT.md) and [101](../implementation/101_PHASE_2_TECHNOLOGY_SECURITY_RELIABILITY_REPORT.md), 25 Dec).

## 0. How to read the evidence labels

| Label | Meaning |
|---|---|
| **CODE** | Verified by reading the application source in this audit (file named) |
| **SCHEMA** | Verified in a migration file. "Staging-installed" means the file sits in the executed folder per [PENDING_EXECUTION/README.md](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/README.md). Claude did not query any database |
| **SCHEMA-PENDING** | Defined only in `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/`, so not installed anywhere |
| **DOC** | Stated in project documentation and not independently re-tested |
| **AGENT** | Reported by Antigravity (reports 100–102) and not independently verified |
| **OWNER** | Needs the business owner's confirmation |
| **PROPOSED** | A design recommendation from this phase |

The classification used across docs 54–63 is: **VERIFIED EXISTING**, **VERIFIED COMPLETE**, **PARTIALLY COMPLETE**, **PROPOSED**, **BLOCKED** and **OWNER APPROVAL REQUIRED**.

## 1. Three environments, three different truths

| Environment | What it has | Evidence |
|---|---|---|
| **Production** (live site) | Base schema plus "admin recovery" steps 00–17. Bookings use `status` new/contacted/confirmed/cancelled and `payment_status` enquiry/unpaid/pending/paid/refunded. **No** ticketing, payments ledger, departures, collections, grievances or reports | SCHEMA (`ANTHARIKSHA_PRODUCTION_SQL/`); DOC ([DATABASE_MIGRATION_STATUS.md](../completion/DATABASE_MIGRATION_STATUS.md), 19 Dec: "production has never had step 43") |
| **Staging** | Steps 01–76 installed (ticketing 33, operations 35, reporting 62, communications 68, booking stages 70, departures/attendance/incidents 72, customers/grievances 74, report exports 76) | SCHEMA + DOC |
| **Pending** (in no database) | Steps 53–112, including online payments (60), custom tickets (78), Trek Lead operations suite (99), lifecycle hardening (112) | SCHEMA-PENDING |

**Consequence.** Most of the operations machinery described below exists in code and on staging but **not on the live business database**. The production database state was not queried in this audit. Every "exists" statement below means "exists in code / staging", unless it says production.

## 2. The business lifecycle and what supports each stage

| # | Stage | What happens | System support today | Owner (role) | Status |
|---|---|---|---|---|---|
| 1 | Discover | Visitor finds a trek (search, social, word of mouth) | 217 prerendered pages, 25 trek pages (docs 49–53) | Marketing | VERIFIED EXISTING |
| 2 | Enquire / request | Visitor sends a booking request or enquiry, or messages on WhatsApp | `BookingModal` → `booking_enquiries` (status new → in_review → quoted → converted/closed); WhatsApp chats are outside the system | Customer support | VERIFIED EXISTING (web); WhatsApp leads not captured |
| 3 | Select departure + participants | Customer picks a date and party size; staff check seats | `Batches.jsx`, `trek_departures.capacity` (step 72). Capacity is **not enforced** at submission for regular treks (AGENT, report 100 §3 item 9) | Operations | PARTIALLY COMPLETE |
| 4 | Pay | Payment instructions sent; payment received offline (UPI/bank) or online later | `booking_payments` ledger (step 33) with verification status. **No online checkout**: site Terms say "We do not take payments on this website" (CODE `LegalPages.jsx:179`). Gateway step 60 pending | Finance | PARTIALLY COMPLETE |
| 5 | Confirm | Coordinator confirms availability, price and payment in writing; ticket issued | `TicketBookingManagementView`, tickets/invoices/PDFs (step 33), booking stages (step 70) | Operations | VERIFIED EXISTING (staging) |
| 6 | Process booking | Traveller details, pickup preference, special needs | `booking_travellers`, `customer_support_notes`, `guardian_consents` | Data & operations | VERIFIED EXISTING (staging) |
| 7 | Documents + permits | Forest permits booked in each trekker's name with photo ID (CODE `LegalPages.jsx:192`) | `trek_permits` is catalogue information only. **No per-traveller permit or ID-check record** | Operations | GAP (PROPOSED in doc 55 §6) |
| 8 | Allocate to departure | Assign pickup point, vehicle, trek lead | `departure_pickup_points`, `departure_passenger_assignments`, `bus_assignments`, trek-lead assignment and plans (steps 35, 72; 99 pending) | Operations | VERIFIED EXISTING (staging); 99 pending |
| 9 | Execute trek | Attendance, incidents, cash collection on the ground | Trek Lead portal, `trek_lead_attendance_logs`, `departure_incidents`, `collection_reports` | Trek lead | VERIFIED EXISTING (staging) |
| 10 | Complete | Completion report, certificates, departure closed | `trek_lead_completion_reports`, certificates (steps 92, 101, 105 pending) | Operations | PARTIALLY COMPLETE |
| 11 | Feedback + reviews | Feedback request, moderated reviews | Review system (steps 96–110, mostly pending); template `customer_feedback_request` exists but sending is held (step 68 `held_disabled`) | Marketing / support | PARTIALLY COMPLETE |
| 12 | Reconcile | Revenue, refunds, expenses, profit per departure | Payments/refunds/outstanding reports exist (steps 62/76). **No expense, vendor or payable records anywhere** (SCHEMA: no expense/vendor table in 300+ SQL files) | Finance | GAP; spreadsheets in [templates/](templates/) |

## 3. Departments, responsibilities and handovers

The public organisation structure (CODE `src/config/complianceConfig.js`, `leadership`) defines four roles. This audit assigns **functions** to those roles and does not invent new staff.

| Function | Held by (published role) | Responsibilities (from the published "discipline" text) |
|---|---|---|
| Leadership | Founder & Lead Organizer | Overall leadership, trek organisation, **transport and vendor partnerships**, availability, ground operations |
| Technology & operations | Technology & Operations Lead (reports to the founder) | Website, digital infrastructure, booking systems, ticketing, operational coordination |
| Data & operations | Data & Operations Coordinator (reports to the Technology & Operations Lead) | Data, trek information, booking records, documentation, operational support |
| Finance | Finance & Accounts Coordinator (reports to the founder) | Financial documentation, **expense tracking**, payment records, accounts |
| Field | Trek leads and operations managers (`trek_lead_profiles.role_tier`: trek_lead, operations_manager; SCHEMA) | On-trek execution, attendance, incidents, collections |
| Marketing, support | Not a published role; done by the people above | Social, content, enquiries, grievances (OWNER: who does this today? D-T1) |

**Two structural gaps (verified):**
1. Vendor partnerships sit with the founder, but no vendor record exists in the system (doc 55 §8).
2. Expense tracking sits with the finance coordinator, but no expense module exists (doc 56 §3).

### Key handovers

| From → To | What is handed over | Today | Risk |
|---|---|---|---|
| Support → Operations | Converted enquiry becomes a confirmed booking | Status change in Ticket & Booking Management | WhatsApp-only leads have no record |
| Operations → Finance | Payment due and payment received | `booking_payments` recorded by operations; verification status | The same role can record a payment and approve a refund (doc 58 §3) |
| Operations → Trek lead | Manifest, pickups, plan | Lead plans and single-use links (steps 99/112 pending) | Manual until step 99 is installed |
| Trek lead → Finance | Cash/UPI collected on trip | `collection_reports` → verification → linked to ledger | Unverified collections are not revenue |
| Finance → Founder | Departure P&L | **None** (no expenses) | Profitability is unknown |

## 4. Operational dependencies

| Dependency | Needed for | Status |
|---|---|---|
| Hosted SQL 102A → 112 on staging, then a production package | Everything in §2 marked staging | BLOCKED (H-1, C-2; doc 48) |
| Approved cancellation charges | Refund amounts, refund exposure KPI | OWNER APPROVAL REQUIRED: `CANCELLATION_POLICY.approved = false`, all `chargePercent` null (CODE `src/config/cancellationPolicy.js`) |
| Fares reconciled | Revenue reports and quotes | OWNER APPROVAL REQUIRED (D-31) |
| WhatsApp/e-mail sending enabled | Every automation in doc 59 | OWNER APPROVAL REQUIRED. Messages are stored as `held_disabled` (SCHEMA step 68) |
| Online payments | Payment failure KPI, gateway fees | PENDING (step 60; doc 100 §5) |
| Tax position (GST registration, rate) | Invoices, revenue net of tax | OWNER APPROVAL REQUIRED. `business_invoice_settings.tax_enabled` defaults false and `gst_number` is null (SCHEMA step 33) |
