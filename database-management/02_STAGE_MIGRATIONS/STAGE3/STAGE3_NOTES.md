# Stage 3 Reference Notes

- **Original Source Copy:** [`ORIGINAL_SOURCE__20261126_stage3_profiles_bookings_coupons.sql`](./ORIGINAL_SOURCE__20261126_stage3_profiles_bookings_coupons.sql) (exact verbatim copy of `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql`).
- **Original Header Warning:** Line 5 of the original file explicitly names Production (`nyeuhreixmpajemmhhwb`). Kept verbatim for source preservation only.
- **Status on Staging (`uygidabjpzbcmmgwnrku`):** **ALREADY APPLIED** (`2/2` tables `coupons` & `coupon_redemptions`; `4/4` functions `fn_profiles_guard`, `fn_bookings_guard`, `preview_booking_pricing`, `submit_booking_with_coupon`; extended `profiles` & `bookings` columns).
- **Missing Staging Copy Note:** No separate `*_STAGING.sql` Stage 3 migration was needed because Stage 3 is already present on Staging; its schema/RPC compatibility with `src/lib/pricing.js` is audited by `01_BASELINE/02_STAGE1_STAGE3_DEEP_VERIFICATION.sql`.
- **Action:** **Do NOT run** the original production-targeted file.
