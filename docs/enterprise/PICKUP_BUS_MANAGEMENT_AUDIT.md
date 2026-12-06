# PICKUP_BUS_MANAGEMENT_AUDIT.md — Pickup Allocation, Status Audit & Bus Capacity

**Audit Verdict:** `PASS (UI Validation & SQL Trigger Design)` / `NOT TESTED (Live Staging SQL Trigger Execution)`
**Readiness:** `STAGING READY`

| Check | Status | Verification Method | Evidence |
|---|---|---|---|
| Multiple configured pickup points per departure | `PASS` | Code & SQL inspection | `departure_pickup_points` supports unique named points + reporting times & landmarks per `trek_departures.id`. |
| Pickup filtering & status transitions logged with lead + timestamp | `PASS` | `sql35`, `TrekLeadPortal.jsx` | `lead_update_pickup_status` records `lead_id`, `actor_user_id`, `booking_id`, `previous_status`, `new_status`, and `changed_at` into `pickup_status_history`. |
| Lead blocked from modifying other pickup points unless authorized | `PASS` | `sql35` RPC inspection | Checks `v_pa.pickup_point_id = any(v_la.assigned_pickup_ids)` OR `v_la.can_modify_other_pickups = true`. |
| Bus seating capacity enforcement (sum of `party_size <= seating_capacity`) | `PASS` (Trigger + UI) | `TrekLeadManagementView.jsx` + `fn_enforce_bus_capacity()` | UI warns and blocks overflow allocation; DB `BEFORE INSERT OR UPDATE` trigger raises exception if assigned pax exceed `seating_capacity`. |
| Unnecessary driver/passenger PII minimized | `PASS` | Schema inspection | `bus_assignments` stores only bus name, optional reg/operator, driver contact, capacity & route. |
| Live Postgres concurrent trigger stress test | `NOT TESTED` | Pending Staging SQL run | Verify trigger execution on Staging once Step 35 is applied. |
