# TREK_LEAD_ACCESS_AUDIT.md — Least-Privilege Isolation & Trek Lead Portal

**Audit Verdict:** `PASS (Code, IAM Parity & SQL RLS Design)` / `NOT TESTED (Multi-Account Live Staging Browser Test)`
**Readiness:** `STAGING READY`

| Check | Status | Verification Method | Evidence |
|---|---|---|---|
| Trek Leads excluded from Admin Control Room IAM | `PASS` | `npm run test:iam` + `adminAccess.js` | `admin_role_assignments` role list unchanged (11 roles only); `AdminRouter` denies non-admin `profiles.role`. |
| Separate Trek Lead Portal isolated at `/trek-lead` | `PASS` | Code inspection (`App.jsx`, `TrekLeadPortal.jsx`) | Lazy-loaded outside `ADMIN_PATHS`; checks active non-expired `trek_lead_profiles` row before rendering assigned workspace. |
| Expired or revoked Trek Lead access blocked | `PASS` (Code & SQL) | `35_OPERATIONS_MANAGEMENT_MIGRATION.sql`, `TrekLeadPortal.jsx` | `fn_current_lead_id()` & `fn_lead_can_access_departure()` enforce `is_active = true AND (access_expires_at IS NULL OR access_expires_at > now())`. |
| Leads scoped only to assigned departures (never unrelated departures or refunds/invoices) | `PASS` (SQL) | SQL inspection (`sql35`) | RLS on `trek_departures`, `bus_assignments`, `departure_pickup_points`, `departure_passenger_assignments`, and `bookings` gated via `fn_lead_can_access_departure` / `fn_lead_can_access_booking`; zero access to `invoices`, `refunds`, or `booking_payments` writes. |
| Lead cannot self-verify collections | `PASS` (SQL & UI) | `sql35`, `CollectionMonitoringView.jsx` | `admin_verify_collection_report` raises `42501` if `v_lead_user = v_uid` AND requires MFA `fn_can_manage_ticketing()`. |
| Live multi-account Staging test (Lead A vs Lead B) | `NOT TESTED` | Pending Staging SQL apply | Execute Steps 33–36 on Staging and test 2 staging lead auth accounts end-to-end before go-live. |
