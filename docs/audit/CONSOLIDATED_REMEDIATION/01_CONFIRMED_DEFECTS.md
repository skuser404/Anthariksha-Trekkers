# 01 — Confirmed defects

Date: 15 December 2026. Evidence comes from the repository files, simulated databases (PGlite, built from the staging migration files) and local tests. No database was connected to; no SQL was executed against staging or production.

**How to read the status labels**

| Label | Meaning |
|---|---|
| Fixed locally | The code or prepared SQL was changed and the relevant tests passed. Nothing is applied to staging or production until the owner runs it. |
| Confirmed | The defect is proven from code or a simulation; it is not fixed (the reason is given). |
| Needs verification | It depends on data or on what is installed in a live database; a read-only check is given. |

Security-only findings are in [02_SECURITY_FINDINGS.md](02_SECURITY_FINDINGS.md).

---

## CD-01 — Custom-trip tickets fail on the bookings → treks foreign key

| | |
|---|---|
| Severity | **Critical** (staff cannot issue a ticket for any trip outside the catalogue) |
| Status | **Fixed locally**: prepared SQL step 78 and form changes; simulation 42/42 and unit tests 16/16. Not applied to any database. |
| Environments | Staging (step 70 text of `admin_create_ticket`, installed) and production (step 33 text, installed). |

**Evidence**
- `ANTHARIKSHA_STAGING_SQL/70_BOOKING_REQUESTS_STAGES_AND_TICKETS_MIGRATION.sql:1439` and `33_BOOKING_TICKETING_INVOICING_MIGRATION.sql:909` insert `coalesce(v_trek_id, 'custom')` into `bookings.trek_id`.
- `supabase/SETUP_ALL.sql:160`: `trek_id text not null references public.treks(id) on delete restrict`.
- No migration or seed creates a trek with id `custom` (searched all SQL folders).
- Simulation `t_step78.mjs` CD-01a: a ticket with no trek_id fails with SQLSTATE 23503 on the installed staging state (steps 33…76).

**Root cause.** The function stores the placeholder text `'custom'` in a column that must reference a real trek, and the column is NOT NULL. Nullable `trek_id` is **not** supported by the current schema.

**Impact.** Custom trips, private groups and other off-catalogue trips cannot be ticketed. Payment, invoice and audit rows are never written (the whole call rolls back).

**Proposed fix (implemented as prepared SQL step 78 and a frontend change).**
1. `bookings.trek_id` becomes nullable. The foreign key is **kept** and still checks every non-null value. The NOT NULL rule is replaced by the CHECK `bookings_trip_identified`: a booking must have a catalogue trek **or** a trip name of at least 3 characters.
2. The trigger `trg_bookings_custom_trip_guard` lets only the ticketing functions store a booking without a trek. It uses the `anth.via_ticketing_rpc` marker that step 33 already uses. Customers and every other path must still name a catalogue trek (tests SEC-01, SEC-02, SEC-05).
3. `admin_create_ticket` keeps the step 70 text with four marked changes:
   - an unknown `trek_id` is refused with a clear message (P0002);
   - a custom trip needs a 3–160 character name;
   - the function stores NULL instead of `'custom'`;
   - the result and the audit row say whether the trip is custom.
4. The ticket form gets a **Custom trip (not in the catalogue)** option with a trip-name field. It never sends the select marker.

No trek row is created, the foreign key is not removed and RLS is unchanged.

**Dependent code checked for NULL safety**

| Dependency | Result |
|---|---|
| Reviews (step 12 `submit_trek_review`) | `testimonials.trek_id` is nullable; a custom trip can be reviewed (test REP-04). |
| Group pictures (steps 13/17 `b.trek_id = g.trek_id`) | NULL never matches, so a custom-trip customer sees no group pictures. That is correct, because pictures belong to catalogue treks. |
| Enquiry state guard (step 50), enquiry guard (step 52) | Both act on `booking_enquiries`, whose `trek_id` was already nullable. |
| Departure linking (step 70 confirm, step 72) | Linked only when `trek_id` is present. |
| Reports (step 62 `revenue_by_trip`) | Corrected in step 78: one `(custom)` row per trip name (CD-09). |
| Frontend | Admin lists already show `trek_name \|\| trek_id`; `_ticket_json` returns `trek_id: null`. The customer views use `trek_name`. |

**Tests**
- `t_step78.mjs` 42/42. It covers:
  - the defect reproduced;
  - a catalogue ticket still working, and its retry staying idempotent;
  - custom-ticket invoice, ledger, status history, sheet sync and audit rows;
  - a custom retry creating no second booking or payment;
  - name rules and the unknown-trek message;
  - permissions;
  - CHECK, trigger and foreign-key enforcement;
  - reports, the customer view and a review;
  - rollback order and an exact rollback.
- `scripts/test_consolidated_remediation.mjs` CD-01 tests.

**Rollback.** `78R_CUSTOM_TRIP_TICKETS_ROLLBACK.sql` restores the step 70 and step 62 function texts exactly (test RB-05 compares md5). It refuses once a custom-trip booking exists, because those rows would need a placeholder trek.

**Production.** Production has the same defect (step 33 text) and also CD-12. Step 78 is staging-only; see [07_PRODUCTION_RECONCILIATION_PLAN.md](07_PRODUCTION_RECONCILIATION_PLAN.md).

---

## CD-02 — Unknown or bundled-only trek ids give a raw foreign-key error

| | |
|---|---|
| Severity | High |
| Status | **Fixed locally** (step 78 message; form lists database trips) |

**Evidence.** `TicketCreationForm.jsx` merged the bundled `TREKS` list (`src/data/trekCatalog.js`) with the database trips, so the form could offer ids that do not exist in `treks`. `admin_create_ticket` did not check the id; the insert failed with 23503 (test CD-01b).

**Root cause.** The form trusted a client-side list, and the server had no existence check.

**Impact.** Staff saw "violates foreign key constraint" with no explanation.

**Fix.**
- Server (step 78): `That trip is not in the catalogue…` (P0002), and nothing is written (test CT-06).
- Client:
  - `src/lib/ticketPayload.js` `catalogueForTickets` uses only database trips when they loaded;
  - `ticketTrip` refuses an id that is not in the list;
  - `explainTicketError` turns 23503, 23502 and 42501 into plain messages.

**Tests:** CT-06, and the unit tests for CD-01. **Rollback:** revert the two files; 78R.

---

## CD-03 — Confirming a custom-trip enquiry fails

| | |
|---|---|
| Severity | High |
| Status | **Fixed locally** (step 78) |

**Evidence.** `admin_confirm_booking_request` (step 70 line 1599) creates the booking through `admin_create_ticket` with the enquiry's `trek_id`, which is NULL for a custom enquiry (the legacy enquiry form allows custom trips; `booking_enquiries.trek_id` is nullable). Test CD-01c reproduces 23503; CT-08 passes after step 78.

**Impact.** Custom enquiries cannot be converted into bookings. **Rollback:** 78R.

---

## CD-04 — Ticket form: retry could create a second booking; fallback key was not a UUID

| | |
|---|---|
| Severity | Medium |
| Status | **Fixed locally** |

**Evidence.** `TicketCreationForm.jsx` created a new `crypto.randomUUID()` on every submit. A resend after a lost response therefore carried a new `client_request_id`, and the server's idempotency check could not match it. The fallback `tk-${Date.now()}` is rejected by `::uuid` in `admin_create_ticket`, which raises 22P02.

**Fix.** The form holds one request id per ticket, reuses it on retry, and renews it only after success or a new enquiry. `newRequestId()` always returns an RFC 4122 v4 id.

**Tests:** unit test "request id is a version 4 UUID"; CT-01 and CT-04 (server idempotency). **Rollback:** revert `TicketCreationForm.jsx`.

---

## CD-05 — Booking form stores contact channel, WhatsApp number and opt-in inside special requests

| | |
|---|---|
| Severity | Medium (data quality, consent evidence) |
| Status | **Fixed locally** (frontend). Uses the existing step 70 function; no new SQL. |

**Evidence.**
- `BookingModal.jsx` appended `[Follow-up channel: WHATSAPP (<number>) | Promo opt-in: yes/no]` to `specialRequests` before calling `submitCustomerEnquiry`.
- WhatsApp booking messages had no explicit consent; only the general privacy tick existed.
- Phone validation (`normalizeWhatsAppNumber`) was looser than the server rule `_e164` (step 68). For example, a 10-digit mobile number typed with a leading `91 ` (`91 9XXXX XXXXX`) became a 14-digit `+91…` number.

**Fix.**
- `src/lib/bookingRequest.js` builds the structured `customer_submit_booking_request` body:
  - `contact_channel`;
  - `whatsapp_number` (E.164);
  - `whatsapp_service_consent`;
  - `whatsapp_marketing_consent`;
  - `consent_version`.
- Special requests keep only the customer's text.
- A new **unticked** "messages about this booking on WhatsApp" checkbox is required only when WhatsApp is chosen. Offers stay a separate, optional, unticked box.
- `toE164` follows the server rule exactly: 24 inputs agree with `_e164` in `t_client_parity.mjs`.
- `bookingService.submitCustomerEnquiry` tries the structured function first. Where steps 68 and 70 are missing (production), it falls back to the existing enquiry function **without** writing the channel into free text. The response flag `contactSaved` says which path was used.
- Customer 360 (`BusinessFinanceView.jsx`) reads `preferred_contact_channel` and falls back to the old tag only for older enquiries.

**Known limitation.** On a database without steps 68 and 70, the chosen channel is not stored at all. It is not put into free text either. Staff still have the phone number and e-mail.

**Tests:** CD-05 unit tests (4), `PH-01` parity, and `test_operations_whatsapp_campaign` test 3 (assertion updated, see the change report).

**Rollback:** revert `BookingModal.jsx`, `bookingService.js`, `BusinessFinanceView.jsx`; delete `bookingRequest.js`.

---

## CD-06 — Operations reports screen queries columns that do not exist

| | |
|---|---|
| Severity | Medium |
| Status | **Fixed locally** |

**Evidence** (`OperationsReportsView.jsx` before the change, compared with the schema):

| Tab | Query | Actual schema | Result |
|---|---|---|---|
| Trek Lead Assignment | `trek_lead_assignments.lead_role, assigned_at, notes` | `role_type, created_at, responsibility_notes` (step 35) | query error |
| Communication Delivery | `email_events.recipient_email` | `recipient_masked`, no `recipient_email` (step 33) | query error |
| "Daily / Weekly Bookings & Enquiries" | `admin_report('enquiry_funnel')` | the server report is "Enquiry conversion by trip" | wrong label |
| "Monthly Revenue by Trip" | `admin_report('revenue_by_trip')` | not monthly | wrong label |
| Customer Directory | browser `select` on `profiles` (full e-mail and phone) | — | see SF-06 |

**Fix.** The screen uses the server reports only (`src/lib/operationsReports.js`):
- the 20 step 76 reports, with the server's own keys and titles;
- the nine step 62 reports as a fallback when step 76 is missing;
- no table is read from the browser.

**Tests:** SF-06 unit tests (2). **Rollback:** revert `OperationsReportsView.jsx`; delete `operationsReports.js`.

---

## CD-07 — Customer 360 e-mail history is always empty

| | |
|---|---|
| Severity | Low |
| Status | **Fixed locally** |

**Evidence.** `BusinessFinanceView.jsx` selected `email_events.recipient_email`, which is not a column. The query failed, its error was swallowed, and the list was always empty.

**Fix:** select `user_id, recipient_masked`, and match by `user_id`. **Test:** CD-05 static test. **Rollback:** revert the file.

---

## CD-08 — Dashboard "recent activity" reads a column that does not exist

| | |
|---|---|
| Severity | Low |
| Status | **Confirmed — not fixed** |

**Evidence.** `src/admin/Dashboard.jsx:417` selects `audit_log.table_name`; the column is `entity` (`supabase/SETUP_ALL.sql:197`).

**Why not fixed.** `Dashboard.jsx` is outside my edit scope (Gemini-owned; standing instruction). **Proposed fix (one line, for Gemini):** select `entity`, and render `ev.entity` instead of `ev.table_name`.

---

## CD-09 — Revenue by trip would merge custom trips into one row

| | |
|---|---|
| Severity | Low |
| Status | **Fixed locally** (step 78) |

**Evidence.** Step 62 `group by b.trek_id`: with NULL trek ids all custom trips would fall into one row labelled with an arbitrary name.

**Fix.** Custom trips are listed as `(custom)`, one row per trip name; this is the same convention as `enquiry_funnel`. **Test:** REP-01, REP-02.

---

## CD-10 — Rollback files could break later steps

| | |
|---|---|
| Severity | Medium |
| Status | **Fixed locally** |

**Evidence.**
- `62R` dropped `admin_report` even when step 76 (which passes nine reports through to it) is installed.
- `70R` would restore the step 33 `admin_create_ticket` text over step 78.

**Fix.** `62R` refuses while step 76 or 78 is installed. `70R` refuses while step 78 is installed. **Tests:** RB-01 and RB-02 in `t_step78`; the static "Rollback order" test; `t_step62` 27/27 and `t_step70` 84/84 still pass.

---

## CD-11 — Legacy coupon booking wrapper calls a revoked function

| | |
|---|---|
| Severity | Informational |
| Status | **Confirmed — not changed** |

**Evidence.** `src/lib/pricing.js:204` calls `submit_booking_with_coupon`. Step 47 revoked EXECUTE from `anon` and `authenticated`. No component calls this wrapper. **Proposed fix:** remove the dead wrapper in a later clean-up.

---

## CD-12 — Production: admin ticket creation fails for every ticket (step 33 defect)

| | |
|---|---|
| Severity | **Critical** (production) |
| Status | **Confirmed — not fixed** (production needs its own reconciliation) |

**Evidence.**
- The owner's R00 run reports the step 33 ticket-defect marker on production.
- In step 33, the idempotency check `select … into v_status, …` sets the variables to NULL when no booking matches, and the insert then fails because `status` is NOT NULL (step 70 header, lines 1320–1325).
- The admin form always sends `client_request_id`.
- The staging simulation reproduced it (`t_step70` CT-00: 23502).

**Impact.** No admin ticket can be created on production. Custom trips also fail (CD-01).

**Proposed fix.** A production-specific function replacement, guarded by the md5 of the installed step 33 text. It would combine the step 70 idempotency fix and the step 78 custom-trip change. It is **not** prepared as a runnable file yet, because production lacks steps 45–76 (see 07). **Dependencies:** production schema reconciliation.

---

## CD-13 — Staging may hold the older step 74 grievance function

| | |
|---|---|
| Severity | Low |
| Status | **Needs verification** |

**Evidence.** After the step 74 file was first delivered, `admin_log_grievance_on_behalf` was changed: it now uses the received time for the 48-hour and 1-month deadlines, and refuses future times and times more than 31 days old. The owner has since run step 74 on staging, but the order is unknown.

**Read-only check:**
```sql
select position('v_received' in prosrc) > 0 as has_received_time_fix
  from pg_proc where oid = 'public.admin_log_grievance_on_behalf(jsonb)'::regprocedure;
```
**Fix if false:** run step 74 again (it is re-runnable; `t_step74` MIG-02), then run 75.
