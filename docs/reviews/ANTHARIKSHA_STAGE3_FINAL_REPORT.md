# Anthariksha Trekkers — Stage 3 Finalization Report

**Date:** 2026-11-26  
**Target Supabase Project:** `nyeuhreixmpajemmhhwb`  
**Reviewed Migration:** [`supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql`](../../supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql)  

---

## 1. Stage 3 SQL Migration Audit (Verified Static Review)

The Stage 3 migration (`751` lines) was inspected line by line across all 6 modules:

1. **Additive & Idempotent Safety:** Uses `alter table ... add column if not exists`, `create table if not exists`, `do $$ if not exists ...` for check constraints, `create index if not exists`, `drop policy if exists`, and `create or replace function`. Zero destructive `DROP TABLE` or `TRUNCATE` statements. Does not insert active sample coupon codes (`is_active` defaults to `false`).
2. **Customer Profile Guard (`public.profiles`):**
   - Adds `full_name`, `avatar_url`, `phone`, `date_of_birth`, `gender`, `auth_provider`, `account_status`, `updated_at`.
   - `handle_new_user()` (`SECURITY DEFINER`, `set search_path = public`) populates `full_name`, `avatar_url`, `auth_provider` safely from signup / OAuth metadata without overwriting non-null values.
   - `fn_profiles_guard()` (`BEFORE INSERT OR UPDATE`, `set search_path = public`) blocks non-admin authenticated users from changing `role`, `account_status`, `id`, `email`, or `auth_provider` (`SQLSTATE 42501`).
   - RLS policies `profiles_self_insert` and `profiles_self_update` restrict mutations strictly to `(select auth.uid()) = id`.
3. **Coupons & Direct Table Lockout (`public.coupons` & `public.coupon_redemptions`):**
   - `coupons` enables RLS with only `coupons_admin_all` (`public.is_admin()`). Public/authenticated callers cannot enumerate inactive/scheduled coupons directly and must call RPCs.
   - `coupon_redemptions` enforces `coupon_redemptions_one_per_booking` unique constraint and limits customer `SELECT` to `(select auth.uid()) = user_id`.
4. **Booking Ownership & Guard Trigger (`public.bookings`):**
   - Adds `user_id`, `booking_ref`, `client_request_id`, `category`, `currency`, `unit_price_paise`, `subtotal_paise`, `coupon_id`, `coupon_code`, `discount_paise`, `final_amount_paise`, `payment_status`.
   - `fn_bookings_guard()` strips forged client discounts, prices, coupon fields, and statuses unless `current_setting('anth.via_rpc', true) = '1'` or `public.is_admin()`.
   - `bookings_self_select` restricts customer reads to `(select auth.uid()) = user_id`.
5. **Server-Side Pricing & Atomic Booking RPCs (`preview_booking_pricing`, `submit_booking_with_coupon`):**
   - Both run as `SECURITY DEFINER` with fixed `set search_path = public` and explicit `revoke all ... from public; grant execute ... to anon, authenticated;`.
   - `submit_booking_with_coupon` prevents race conditions via `SELECT * INTO v_coupon FROM public.coupons WHERE code = v_code FOR UPDATE` before updating `usage_count`.
   - `client_request_id` unique index (`bookings_client_request_uidx`) prevents duplicate inserts on double-clicks/retries. *(Advisory note: keep UUIDv4 high-entropy generation client-side because idempotency lookup queries `client_request_id`.)*
   - Uses integer paise (`* 100`) and `bigint` intermediate multiplication to avoid rounding drift.

---

## 2. Classification Matrix

### COMPLETED (Implemented in Repository)
- Stage 3 SQL migration authored cleanly: [`20261126_stage3_profiles_bookings_coupons.sql`](../../supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql)
- Authentication context, PKCE exchange, and provider discovery (`useAuthProviders`, `useSession`, `signInWithGoogle`, `signUp`, `resetPassword`, `updatePassword`): [`src/lib/auth.js`](../../src/lib/auth.js)
- Customer profile, bookings, and pricing preview RPC client helpers (`fetchCustomerProfile`, `saveCustomerProfile`, `fetchMyBookings`, `previewBookingPricing`, `submitBookingWithCoupon`): [`src/lib/customer.js`](../../src/lib/customer.js)
- Customer UI flows: `/login`, `/register`, `/profile`, `/my-bookings`, signed-in dropdown [`ProfileMenu.jsx`](../../src/modules/design_team/header/ProfileMenu.jsx), and [`BookingModal.jsx`](../../src/components/BookingModal.jsx).

### TESTED (Static Audit & Client Build/Route Verification)
- Verified `bookings` and `profiles` anonymous PostgREST probes return `[]` / `0` records under RLS (logged prior to Stage 4).
- Verified `auth/v1/settings` response (`email: true`, `google: false` prior to Google Cloud setup).
- Verified unauthenticated requests to `/profile` and `/my-bookings` redirect safely to `/login`.
- Verified `preview_booking_pricing` returns HTTP `404` on `nyeuhreixmpajemmhhwb` until migration SQL is applied, confirming clean client fallback handling.

### CONFIGURATION PENDING (Owner Actions Required in Supabase / Google Cloud)
1. **Apply Migration SQL (Owner Approval Required):** Run [`20261126_stage3_profiles_bookings_coupons.sql`](../../supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql) in the Supabase SQL Editor for `nyeuhreixmpajemmhhwb` (not executed automatically per non-destructive policy).
2. **Verify Post-Migration Objects:** After applying, run the checklist queries in Section 3 below.
3. **Google OAuth Configuration (`Authentication -> Providers -> Google`):**
   - Create OAuth 2.0 Web Client ID in Google Cloud Console.
   - Authorized Redirect URI in Google Cloud: `https://nyeuhreixmpajemmhhwb.supabase.co/auth/v1/callback`.
   - Enable Google provider in Supabase Dashboard (`Client ID` + `Client Secret`), set **Site URL** (`https://anthariksha-trekkers.vercel.app` or local origin for dev) and **Redirect URLs** (`https://<domain>/login`, `http://localhost:5173/login`).
   - Once enabled, `useAuthProviders()` detects `external.google === true` automatically (or set `VITE_GOOGLE_AUTH_ENABLED=true` if forcing display).

### NOT TESTED (Blocked Until Live DB Migration & Google OAuth Setup)
- Live end-to-end execution of `preview_booking_pricing` and `submit_booking_with_coupon` against live rows in `public.coupons` and `public.coupon_redemptions`.
- Live Google OAuth PKCE sign-in round-trip against Google Cloud credentials.
- Live authenticated profile update & trigger rejection test (`role` / `account_status` tamper attempt) on deployed `nyeuhreixmpajemmhhwb`.

---

## 3. Migration Execution & Post-Run Verification Checklist

1. Back up database / confirm snapshot in Supabase Dashboard.
2. Execute [`20261126_stage3_profiles_bookings_coupons.sql`](../../supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql) in Supabase SQL Editor.
3. Verify schema & RPCs:
   ```sql
   select column_name from information_schema.columns where table_schema='public' and table_name='profiles';
   select column_name from information_schema.columns where table_schema='public' and table_name='bookings';
   select to_regclass('public.coupons'), to_regclass('public.coupon_redemptions');
   select proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proname in ('preview_booking_pricing','submit_booking_with_coupon');
   ```
4. Test valid pricing preview RPC call via SQL or frontend `BookingModal`:
   `select public.preview_booking_pricing('kudremukh-trek', 2, null, 'trekking');`
