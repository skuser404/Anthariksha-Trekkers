# OPERATIONS_RLS_AUDIT.md — Database Security, RLS & Cross-Tenant Isolation

**Audit Verdict:** `PASS (Static SQL Security & Edge AuthZ Tests)` / `NOT TESTED (Live Staging pg_tap / Multi-JWT Matrix)`
**Readiness:** `STAGING READY`

| Check | Status | Verification Method | Evidence |
|---|---|---|---|
| RLS enabled on all 13 operations tables & 11 booking/ticketing tables | `PASS` (Static SQL) | `33_*.sql`, `35_*.sql`, verification scripts `34`/`36` | Zero unrestricted `USING (true)` write policies; anonymous `anon` role receives zero access on operational tables. |
| Customer isolation on enquiries, bookings, invoices, docs & communications | `PASS` | `33_*.sql`, `35_*.sql`, `bookingOps.ts` test | Customers restricted strictly to `(select auth.uid()) = user_id` or `bookings.user_id = auth.uid()`. Cross-customer enquiry notify rejected (`404`). |
| Trek Lead scoped RLS (`fn_lead_can_access_departure`, `fn_lead_can_access_booking`) | `PASS` (Static SQL) | `35_*.sql` | Denies expired/revoked leads and unrelated departures. |
| `SECURITY DEFINER` search_path pinning | `PASS` | `test_booking_ticketing.mjs`, `test_operations_extension.mjs`, `36_*.sql` | Every `SECURITY DEFINER` trigger & RPC sets `SET search_path = pg_catalog, pg_temp`. |
| Production untouched & 28 existing treks preserved | `PASS` | Repo scan & SQL guards | Zero production migrations/deployments executed; Step 33 & Step 35 include explicit preflight + post-check aborting unless `treks = 28`. |
| Live multi-role Staging JWT penetration run | `NOT TESTED` | Remote Staging SQL required | Execute `33` -> `34` -> `35` -> `36` inside Staging SQL Editor (`uygidabjpzbcmmgwnrku`), then test `anon`, `customer`, `trek_lead`, and `admin` JWTs live. |

## Final Readiness Decision
**`STAGING READY`** — Local implementation, automated unit/security checks, secret scan, and default/staging builds pass cleanly without touching Production (`nyeuhreixmpajemmhhwb`) or modifying the `28` trek dataset. Remote execution of Staging SQL (`33`–`36`), Edge Function deployment (`admin-secure-ops`), and live multi-account Staging QA must be completed and signed off before considering any Production review.
