# Stage 3 Audit — Booking, Profiles & Coupon Functionality

**Stage Source:** [`supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql`](../supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql)  
**Current Verification Status:** **`NOT TESTED` (Interactive `03_STAGE3_VERIFICATION.sql` pending operator execution)**

---

## 1. Expected Inventory (2 New Tables, 2 Extended Tables, 4 New/Upgraded Functions, 2 Triggers)

- **New Tables (`2`):** `public.coupons` (`code unique`, `discount_type`, `discount_value`, `usage_limit`, `per_user_limit`, `usage_count`), `public.coupon_redemptions` (`coupon_id FK`, `booking_id FK`, `user_id FK`, monetary breakdown).
- **Extended Tables:**
  - `public.profiles`: `full_name`, `avatar_url`, `phone`, `date_of_birth`, `gender`, `auth_provider`, `account_status`, `updated_at`.
  - `public.bookings`: `user_id`, `booking_ref`, `client_request_id` (`unique`), `category`, `currency`, `unit_price_paise`, `subtotal_paise`, `coupon_id`, `coupon_code`, `discount_paise`, `final_amount_paise`, `payment_status`.
  - `public.treks`: `is_open`.
- **Functions & Triggers:**
  - `public.handle_new_user()` (upgraded with `auth_provider`, `full_name`, `avatar_url`).
  - `public.fn_profiles_guard()` + trigger `trg_profiles_guard` (blocks self-escalation of `role`/`account_status`).
  - `public.fn_bookings_guard()` + trigger `trg_bookings_guard` (protects direct non-RPC inserts from pricing/coupon tampering).
  - `public.is_admin()` (checks `profiles.account_status = 'active'`).
  - `public.preview_booking_pricing(text, integer, text, text)` (`SECURITY DEFINER`, `EXECUTE` for `anon, authenticated`).
  - `public.submit_booking_with_coupon(text, text, text, date, integer, text, text, text, text, uuid)` (`SECURITY DEFINER`, `EXECUTE` for `anon, authenticated`).

---

## 2. Frontend Booking Dependency & Security Findings

1. **Critical Frontend Booking Path ([`src/lib/pricing.js`](../src/lib/pricing.js#L121-L203)):**
   - `validateCouponServer()` calls `supabase.rpc('preview_booking_pricing', ...)`.
   - `submitBookingRequest()` calls `supabase.rpc('submit_booking_with_coupon', ...)` and falls back to `.from('bookings').insert(...)` ONLY when `isRpcMissingError(error)` triggers.
   - Therefore, once Remediation `09` drops `bookings_anon_insert` and blocks direct `anon` writes to `bookings`, public booking submission continues working strictly through `submit_booking_with_coupon()` without any breaking change.
2. **Existing Functional Limitation Tracked Separately (Non-Blocking for Stage 4–6):**
   - `submit_booking_with_coupon()` checks `v_trek.is_active`, NOT `v_trek.is_open` or Stage 5's `publication_status = 'published'`, and uses `IS NOT DISTINCT FROM` on `user_id` allowing `NULL` `user_id` collisions if two anonymous callers reuse `client_request_id`. Tracked for a post-Stage-6 functional patch (do not modify frozen Stage 3 SQL unexpectedly here).

**Verification Script:** [`sql/03_STAGE3_VERIFICATION.sql`](./sql/03_STAGE3_VERIFICATION.sql) (`READ ONLY`).
