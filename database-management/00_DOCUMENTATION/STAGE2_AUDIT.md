# Stage 2 Audit — Supporting Platform Features

**Stage Source:** [`supabase/UPGRADE_PLATFORM.sql`](../supabase/UPGRADE_PLATFORM.sql)  
**Current Verification Status:** **`NOT TESTED` (Interactive `02_STAGE2_VERIFICATION.sql` pending operator execution)**

---

## 1. Expected Inventory (3 Tables, 2 `treks` Extensions, Indexes, Policies)

- **Tables (`3`):**
  1. `public.trip_categories` (`cat_key unique`, `label`, `emoji`, `description`, `is_active`, `display_order` — seeded with `6` default categories: `trekking`, `sightseeing`, `camping`, `beach`, `weekend`, `custom`).
  2. `public.planning_requests` (`status IN ('new', 'replied', 'closed')`).
  3. `public.contact_messages` (`status IN ('new', 'replied', 'closed')`).
- **Column Extensions (`public.treks`):** `badge text`, `rating numeric(2,1) check (0..5)`.
- **Indexes:** `plan_status_created_idx (status, created_at desc)`, `contact_status_created_idx (status, created_at desc)`.
- **Policies:** `cats_public_read`, `plan_anon_insert`, `contact_anon_insert`, plus admin policies (replaced in Stage 6 by `cats_admin_select/write`, `plan_admin_select/write`, `contact_admin_select/write`).

---

## 2. Application Integration & Security Findings

1. **Frontend Callers:**
   - `SearchWidget.jsx` reads `trip_categories`.
   - [`src/components/PlanTrip.jsx`](../src/components/PlanTrip.jsx#L82) inserts into `planning_requests` (user intake fields only — never sends `id`, `status`, or `created_at`).
   - [`src/components/ContactSection.jsx`](../src/components/ContactSection.jsx#L34) & `HomepageSections.jsx:445` insert into `contact_messages` (user intake fields only — never sends `id`, `status`, or `created_at`).
   - Admin triage in `PlanningRequestsView.jsx` & `MessagesView.jsx` updates `status`.
2. **Non-Regression Guard Verified:** `UPGRADE_PLATFORM.sql` guards `cats_admin_all`, `plan_admin_all`, and `contact_admin_all` on `to_regclass('public.admin_role_assignments') is null` so re-running never overwrites Stage 6 split RBAC policies.
3. **Hardening Applied in `09`:** `anon` `INSERT` on `planning_requests` and `contact_messages` is column-scoped to exclude `id`, `status`, and `created_at` so anonymous callers cannot forge `status='closed'`.

**Verification Script:** [`sql/02_STAGE2_VERIFICATION.sql`](./sql/02_STAGE2_VERIFICATION.sql) (`READ ONLY`).
