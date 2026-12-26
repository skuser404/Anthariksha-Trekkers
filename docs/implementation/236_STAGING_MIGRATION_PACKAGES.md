# 236 — Individual Staging Migration Packages (`105, 107–116`; Excl. `106`)

- **Target:** **Anthariksha Trekkers Staging (`uygidabjpzbcmmgwnrku`) ONLY.**
- **Skipped:** **`106`** (already **`4/4` PASS** on Staging — do **not** rerun).
- **Do NOT combine scripts.** Run each migration file individually, immediately followed by its `*V` verification script.
- **Common verified safety:** Every package has `BEGIN`/`COMMIT`, 7-marker Production abort gate, zero `DROP TABLE` / `DROP COLUMN` / `TRUNCATE`.
- **Base Directory:** `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/` (rollbacks in `ROLLBACKS/`).

## Individual Packages

### Step `105` — Certificate Batch Lockdown & Validation
- **Migration:** [105_CERTIFICATE_BATCH_LOCKDOWN_AND_VALIDATION.sql](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/105_CERTIFICATE_BATCH_LOCKDOWN_AND_VALIDATION.sql) (`238` lines, `sha256_16=8ee9450aeb080051`)
- **Verify:** `105V_CERTIFICATE_BATCH_LOCKDOWN_VERIFICATION.sql` (`123` lines, `605693e495347e42`)
- **Rollback:** `ROLLBACKS/105R_CERTIFICATE_BATCH_LOCKDOWN_ROLLBACK.sql` (`34` lines, `01ddd7e3a809692b`)
- **Depends on:** Step `101` (`certificate_batches`, `certificate_batch_items` — confirmed present).
- **Expected result:** `105V` returns **`6/6` `ok=true`** (direct column `UPDATE` revoked, 2 guard triggers active, `review_id` FK present, email validation + `anth.cert_batch_rpc` flag).
- **Risk:** **Low** (zero row deletion; locks down unauthorized direct status updates).

### Step `107` — Security Advisor Hardening
- **Migration:** [107_SECURITY_ADVISOR_HARDENING.sql](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/107_SECURITY_ADVISOR_HARDENING.sql) (`69` lines, `sha256_16=4acf026bb7a9652d`)
- **Verify:** `107V_SECURITY_ADVISOR_HARDENING_VERIFICATION.sql` (`32` lines, `3a4340bdd6e93bb2`)
- **Rollback:** `ROLLBACKS/107R_SECURITY_ADVISOR_HARDENING_ROLLBACK.sql` (`42` lines, `3b5b8091d2ea44a4`)
- **Depends on:** Base schema.
- **Expected result:** `107V` returns **`2/2` `ok=true`** (`mask_email` safe `search_path` + 7 FK indexes).
- **Risk:** **Low** (additive indexes + `search_path` hardening).

### Step `108` — Coupon Diagnostics & Math Guards
- **Migration:** [108_COUPON_DIAGNOSTICS_AND_GUARDS.sql](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/108_COUPON_DIAGNOSTICS_AND_GUARDS.sql) (`181` lines, `sha256_16=e29d33834970bd65`)
- **Verify:** `108V_COUPON_DIAGNOSTICS_VERIFICATION.sql` (`87` lines, `83b370764f84b150`)
- **Rollback:** `ROLLBACKS/108R_COUPON_DIAGNOSTICS_ROLLBACK.sql` (`40` lines, `b5765f554a6530a5`)
- **Depends on:** `coupons`, `coupon_redemptions` (present; `3` coupons on Staging).
- **Expected result:** `108V` returns **`4/4` `ok=true`** (`discount<=subtotal` CHECK, final math CHECK, partial unique active index, `admin_diagnose_coupon` RPC).
- **Risk:** **Low** (transaction aborts cleanly if any existing redemption violates math CHECK).

### Step `109` — Phase 2 Backend Schema Fixes
- **Migration:** [109_PHASE2_BACKEND_SCHEMA_FIXES.sql](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/109_PHASE2_BACKEND_SCHEMA_FIXES.sql) (`129` lines, `sha256_16=7d0d922a4bd7e22e`)
- **Verify:** `109V_PHASE2_BACKEND_SCHEMA_VERIFICATION.sql` (`134` lines, `ad2e8b0f9f96e60a`)
- **Rollback:** `ROLLBACKS/109R_PHASE2_BACKEND_SCHEMA_ROLLBACK.sql` (`61` lines, `4e74949158f4efee`)
- **Depends on:** Email campaign & refund tables (present).
- **Expected result:** `109V` returns **`6/6` `ok=true`** (`processing` status, claim cols, marketing cols, `email_events.payment_id`, `delivered`/`bounced` CHECK, `trg_refunds_no_overrefund`).
- **Risk:** **Low** (replaces 3 CHECK constraints additively; zero row loss).

### Step `110` — Review Soft Delete & Audit History
- **Migration:** [110_REVIEW_SOFT_DELETE_AND_AUDIT.sql](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/110_REVIEW_SOFT_DELETE_AND_AUDIT.sql) (`412` lines, `sha256_16=836d521b67dd7739`)
- **Verify:** `110V_REVIEW_SOFT_DELETE_VERIFICATION.sql` (`67` lines, `26070aaeb67e682f`)
- **Rollback:** `ROLLBACKS/110R_REVIEW_SOFT_DELETE_ROLLBACK.sql` (`241` lines, `4cad35f433f59b00`)
- **Depends on:** Steps `45`, `96`, `98`, `103`, **`104`**.
- **Expected result:** `110V` all `ok=true` (`deleted_at` + audit cols added; `'deleted'` permitted; public RPCs exclude soft-deleted rows).
- **Risk:** **Low** (note: `DELETE FROM review_account_cooldowns` exists only inside `admin_delete_trek_review()` RPC body, **not** run during migration).

### Step `111` — Trek Transport Variant Pricing
- **Migration:** [111_TREK_TRANSPORT_VARIANT_PRICING.sql](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/111_TREK_TRANSPORT_VARIANT_PRICING.sql) (`1082` lines, `sha256_16=78b901b707555368`)
- **Verify:** `111V_TREK_TRANSPORT_VARIANT_PRICING_VERIFICATION.sql` (`71` lines, `bbb717930a5b5339`)
- **Rollback:** `ROLLBACKS/111R_TREK_TRANSPORT_VARIANT_PRICING_ROLLBACK.sql` (`241` lines, `7b15de6863fb3357`)
- **Depends on:** Steps `43`, `50`, `66`, `68`, `70` (optional `90`).
- **Expected result:** `111V` all `ok=true` (`fn_resolve_trek_variant_price`, `_booking_quote_variant`, `customer_submit_booking_request`, `trg_bookings_variant_from_enquiry`).
- **Risk:** **Medium** (largest file at `1082` lines — do **not** run next script until `111V` passes completely).

### Step `112` — Booking Lifecycle & MFA/AAL2 Security Hardening
- **Migration:** [112_BOOKING_LIFECYCLE_AND_SECURITY_HARDENING.sql](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/112_BOOKING_LIFECYCLE_AND_SECURITY_HARDENING.sql) (`430` lines, `sha256_16=1ad3ff0a068c6704`)
- **Verify:** `112V_BOOKING_LIFECYCLE_AND_SECURITY_VERIFICATION.sql` (`194` lines, `30b9465b2891e5bf`)
- **Rollback:** `ROLLBACKS/112R_BOOKING_LIFECYCLE_AND_SECURITY_ROLLBACK.sql` (`283` lines, `d54493b15f5283ce`)
- **Depends on:** Steps `11`, `15`, `33`, `60`, `99` + **TOTP MFA enrolled** (verified: Staging `super_admin` has `1` verified `totp` factor!).
- **Expected result:** `112V` returns **`7/7` `ok=true`** (AAL2 gate active, closed-order payment guard, cancellation/refund guards, booking status transition trigger, single-use `trek_lead_plan_tokens.used_at` + `VOLATILE` `resolve_lead_plan_token`).
- **Risk:** **Medium** (requires AAL2 MFA session for trek-ops management; keep recovery codes handy).

### Step `113` — Phase 3B Finance Ops & Executive KPIs
- **Migration:** [113_PHASE3B_FINANCE_OPS_AND_EXECUTIVE_KPIS.sql](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/113_PHASE3B_FINANCE_OPS_AND_EXECUTIVE_KPIS.sql) (`809` lines, `sha256_16=2c29182b3960286c`)
- **Verify:** `113V_PHASE3B_FINANCE_OPS_VERIFICATION.sql` (`60` lines, `f4b97999dc2e1f98`)
- **Rollback:** `ROLLBACKS/113R_PHASE3B_FINANCE_OPS_ROLLBACK.sql` (`48` lines, `f46a702a385c62dc`)
- **Depends on:** Steps `15`, `33`, `35`, `55`, `60`, `68`, `72`, `74`, `99`, **`112`**.
- **Expected result:** `113V` all `ok=true` (creates `expense_categories`, `trek_expenses`, `departure_permit_checks`, `notification_jobs`, `admin_executive_dashboard_kpis`).
- **Risk:** **Low–Medium** (additive new tables + permission seeds; unlocks Overview Executive KPIs).

### Step `114` — Skandagiri Coming Soon & Review Approval Diagnostics
- **Migration:** [114_SKANDAGIRI_COMING_SOON_AND_REVIEW_APPROVAL_FIX.sql](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/114_SKANDAGIRI_COMING_SOON_AND_REVIEW_APPROVAL_FIX.sql) (`439` lines, `sha256_16=998513a8a5ca7320`)
- **Verify:** `114V_SKANDAGIRI_COMING_SOON_AND_REVIEW_VERIFICATION.sql` (`88` lines, `8b453afed18d0a98`)
- **Rollback:** `ROLLBACKS/114R_SKANDAGIRI_COMING_SOON_AND_REVIEW_ROLLBACK.sql` (`256` lines, `55eac403f5bbfdba`)
- **Depends on:** Steps `45`, `50`, `60`, `96`, `98`, `103`, **`104`**, **`110`**.
- **Expected result:** `114V` returns **`5/5` `ok=true`** (`skandagiri` marked `coming_soon`, `open=f`, `bookable=f`; `moderate_trek_review` returns `not_public_reasons`; `trg_block_unbookable_trek_enquiries` active; `svc_payment_prepare_order` blocks unbookable treks).
- **Risk:** **Low** (enforces confirmed owner rule for Skandagiri).

### Step `115` — Reusable Announcements, Alerts & Itinerary Status
- **Migration:** [115_ANNOUNCEMENTS_ALERTS_AND_ITINERARY_STATUS.sql](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/115_ANNOUNCEMENTS_ALERTS_AND_ITINERARY_STATUS.sql) (`203` lines, `sha256_16=025801dc479bf79c`)
- **Verify:** `115V_ANNOUNCEMENTS_ALERTS_VERIFICATION.sql` (`38` lines, `cb976980dd045b9d`)
- **Rollback:** `ROLLBACKS/115R_ANNOUNCEMENTS_ALERTS_ROLLBACK.sql` (`33` lines, `7d89a7ced89f1a90`)
- **Depends on:** `announcements`, `treks` (present).
- **Expected result:** `115V` all `ok=true` (6 `announcements` cols, `treks.itinerary_status` default `'tentative'`, `admin_set_trek_itinerary_status` RPC, idempotent Christmas 2026 & Advisory seeds).
- **Risk:** **Low** (additive defaults; Christmas row auto-expires `2026-12-27T00:00:00+05:30`).

### Step `116` — Operational Alert Deduplication & Health Snapshot RPC *(Patched for `publication_status`)*
- **Migration:** [116_OPERATIONAL_ALERTS_AND_HEALTH.sql](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/116_OPERATIONAL_ALERTS_AND_HEALTH.sql) (`309` lines, `sha256_16=cf3e19c186395bc4`)
- **Verify:** `116V_OPERATIONAL_ALERTS_AND_HEALTH_VERIFICATION.sql` (`91` lines, `670aa0d3faa8673e`)
- **Rollback:** `ROLLBACKS/116R_OPERATIONAL_ALERTS_AND_HEALTH_ROLLBACK.sql` (`58` lines, `60475c48f49df44f`)
- **Depends on:** Step `68` (`staff_notifications`), `testimonials`, `trek_group_pictures` (all confirmed present).
- **Expected result:** `116V` returns **`5/5` `ok=true`** (`dedup_key` + unique index, locked `_notify_staff_dedup`, `admin_system_health_snapshot` RPC, 3 triggers).
- **Risk:** **Low** (patched in `02e4365` to use real column `publication_status`; zero duplicate tables).
