# Stage 1 Audit — Core Database Foundation

**Stage Source:** [`supabase/SETUP_ALL.sql`](../supabase/SETUP_ALL.sql) (consolidating historical `supabase/schema.sql` through `schema_v11_trek_guidelines.sql`)  
**Current Verification Status:** **`NOT TESTED` (Interactive `01_STAGE1_VERIFICATION.sql` pending operator execution)**

---

## 1. Expected Inventory (16 Tables, 2 Functions, 1 Sequence, 1 Trigger, 3 Storage Buckets)

- **Tables (`16`):** `profiles`, `treks` (`28` seeded treks), `bookings`, `audit_log`, `gallery_images`, `nearby_places` (`8` seeded), `testimonials`, `homepage_settings` (singleton `id=1`), `batches`, `park_info` (singleton `id=1`), `park_trails` (`15` seeded), `park_wildlife` (`14` seeded), `announcements`, `social_links` (`4` seeded), `terms_documents` (`3` seeded), `trek_guidelines` (singleton `id=1`).
- **Sequence (`1`):** `public.audit_log_id_seq` (`id bigserial primary key` on `audit_log`).
- **Functions (`2`):** `public.is_admin()`, `public.handle_new_user()` (both subsequently upgraded by Stage 3 and/or Stage 6).
- **Trigger (`1`):** `on_auth_user_created` (`AFTER INSERT ON auth.users` calling `handle_new_user()`).
- **Indexes:** `batches_active_start_idx`, `batches_trek_idx`, `park_trails_active_order_idx`, `park_trails_tags_idx` (GIN), `park_wildlife_category_idx`, `ann_active_idx`.
- **Storage Buckets (`3`) & Policies (`4`):** `trek-images`, `gallery-images`, `hero-images` (public read, admin write/update/delete).

---

## 2. Dependency & Security Findings

1. **Bootstrap Ordering Fix Verified:** `SETUP_ALL.sql` defines `CREATE TABLE IF NOT EXISTS public.profiles` BEFORE `public.is_admin()` (`LANGUAGE sql` relation lookup).
2. **Non-Regression Guards Added:** `SETUP_ALL.sql` now guards `is_admin()`, `handle_new_user()`, `bookings_anon_insert`, `treks_public_read`, `testimonials_public_read`, and all `16` Stage 1 admin policies + storage policies so re-running `SETUP_ALL.sql` never overwrites Stages 3/5/6.
3. **Storage Permission Boundary:** `storage.objects` is owned by `supabase_storage_admin`, so Storage UI/service management applies for bucket policy updates when `postgres` lacks ownership.
4. **Known Pre-Remediation Risks:** Broad Supabase default `arwdDxtm` grants on all 16 tables, `rwU` on `audit_log_id_seq`, `PUBLIC=X` on `handle_new_user()`, and legacy `bookings_anon_insert` (`WITH CHECK (true)`) remain until Stage 6 + Remediation `09`.

**Verification Script:** [`sql/01_STAGE1_VERIFICATION.sql`](./sql/01_STAGE1_VERIFICATION.sql) (`READ ONLY`).
