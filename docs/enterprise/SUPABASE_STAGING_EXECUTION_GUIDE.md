# Supabase Staging Execution Guide (Owner Manual Runbook)

**Target Supabase Project:** **STAGING ONLY** (`Anthariksha Trekkers Staging`)  
**Project ID:** `uygidabjpzbcmmgwnrku`  
**SQL Source Folder:** `ANTHARIKSHA_STAGING_SQL/`  
**Prohibited Target:** NEVER run these scripts on Production (`nyeuhreixmpajemmhhwb`).

> [!CAUTION]
> **Strict Operator Rule:** Never combine multiple migrations into one SQL Editor tab. Execute one approved file at a time, read the full output, run its paired verification script, save the output, and **STOP** if any preflight check or expected count differs. No remote SQL was executed by the AI agent.

## 1. Pre-Run Project Check (Every Session)

1. Open Supabase Dashboard and confirm the URL contains `uygidabjpzbcmmgwnrku`.
2. Open **SQL Editor**.
3. Verify current trek count baseline (`select count(*) from public.treks;` >= 28 before and after each step).

## 2. Ordered Pending / Recent Staging Sequence

*(Confirm which of Steps 45–67 are already applied on `uygidabjpzbcmmgwnrku` using the read-only verification scripts first before running any migration.)*

| Order | Migration File | Kind | Paired Verification (Read-Only) | Rollback File | Scope & Key Dependency |
|---|---|---|---|---|---|
| 1 | `45_REVIEW_APPROVAL_AND_PUBLICATION_FIX.sql` | Migration | `46_REVIEW_APPROVAL_AND_PUBLICATION_VERIFICATION.sql` | `45R_REVIEW_APPROVAL_AND_PUBLICATION_ROLLBACK.sql` | Booking-verified review publication fix (needs `12`, `15–17`) |
| 2 | `47_BOOKING_CONSENT_AND_REVIEW_HARDENING.sql` | Migration | `48_BOOKING_CONSENT_AND_REVIEW_VERIFICATION.sql` + `49` | `47R_BOOKING_CONSENT_AND_REVIEW_ROLLBACK.sql` | RBAC booking PII separation, repeat legal acceptance trigger, credit tracking (needs `01`, `12`, `15–17`, `33`) |
| 3 | `50_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_MIGRATION.sql` | Migration | `51_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_VERIFICATION.sql` | `50R_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_ROLLBACK.sql` | `catalogue_states`, server coupons (`ATNEWYEAR2027`), `_booking_quote`, `seasonal_campaigns`, `homestays`, `trek_add_ons`, `get_hidden_trek_ids` (needs `15–17`, `33`, `43`) |
| 4 | `52_TRIP_LIFECYCLE_AND_BOOKING_GUARD_MIGRATION.sql` | Migration | `53_TRIP_LIFECYCLE_AND_BOOKING_GUARD_VERIFICATION.sql` | `52R_TRIP_LIFECYCLE_AND_BOOKING_GUARD_ROLLBACK.sql` | 7-state `trek_lifecycle`, `admin_set_trek_lifecycle`, `BEFORE INSERT` booking guard (needs `43`, `50`) |
| 5 *(Owner approval)* | `54_PRIORITY_CATALOGUE_STATUS_UPDATE.sql` | Data Update | `53` / snapshot check | `54R_PRIORITY_CATALOGUE_STATUS_ROLLBACK.sql` | Sets approved Coming Soon treks & verified districts while leaving Gokarna, Kudremukh, Netravati untouched (needs `52`) |
| 6 *(Hold pending OI-C1)* | `55` / `58` + `65_RESEARCH_DATA_PUBLIC_ACCESS_FIX.sql` | Migration / Sec Fix | `56` / `59` | `55R` / `58R` / `65R` | Hold `55` until owner decision (`89` §10 OI-C1); use `58` for isolated `research_*` tables; if `55` is already present, run `65` immediately to hide unverified `accommodations` |
| 7 | `60_ONLINE_PAYMENT_GATEWAY_MIGRATION.sql` | Migration | `61_ONLINE_PAYMENT_GATEWAY_VERIFICATION.sql` | `60R_ONLINE_PAYMENT_GATEWAY_ROLLBACK.sql` | Payment gateway schema only (`online_payments_enabled = false`; Razorpay stays off; needs `15–17`, `33`) |
| 8 | `62_OPERATIONS_REPORTING_MIGRATION.sql` | Migration | `63_OPERATIONS_REPORTING_VERIFICATION.sql` | `62R_OPERATIONS_REPORTING_ROLLBACK.sql` | `admin_dashboard_summary` & `admin_report` (needs `33`, `35`, `50`; optional `52`, `60`) |
| 9 *(Optional OI-B4)* | `64_STAGING_PRICE_RECONCILIATION.sql` | Data Update | Snapshot readout in script | `64R_STAGING_PRICE_RECONCILIATION_ROLLBACK.sql` | Reconciles Kudremukh (`₹4,499`) and Coorg (`₹6,999`) only if confirmed via audit log |
| 10 | `66_CAMPAIGN_POPUP_AND_COUPON_ELIGIBILITY_MIGRATION.sql` | Migration | `67_CAMPAIGN_POPUP_AND_COUPON_ELIGIBILITY_VERIFICATION.sql` | `66R_CAMPAIGN_POPUP_AND_COUPON_ELIGIBILITY_ROLLBACK.sql` | `get_campaign_popup(path)`, coupon departure/audience eligibility, `coupon_validation_events`, reserved->applied on ticket creation (needs `50`) |
