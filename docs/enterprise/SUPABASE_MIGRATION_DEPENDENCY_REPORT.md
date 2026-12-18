# Supabase Migration Dependency & Schema Reconciliation Report

**Date:** 2026-12-15  
**Staging Project ID:** `uygidabjpzbcmmgwnrku`  
**Production Project ID:** `nyeuhreixmpajemmhhwb`  
**Remote Execution Performed Here:** **None (Read-only file inspection & local checks only)**

## 1. Complete Staging Migration Chain (`01` – `67`)

| Range / Step | Files | Depends On | Objects Added / Modified | Preserves `28` Core Treks? | Reversible / Notes |
|---|---|---|---|---|---|
| `01–14` | Stages 4–6, least-privilege, MFA, reviews (`12`), group pics (`13`) | Base Supabase schema | Profiles, bookings, consent tables, CMS, `trek_group_pictures`, MFA (`admin_mfa_satisfied`) | Yes (`28`) | Completed earlier on Staging |
| `15–19` | `15_ADMIN_IAM_CORE`..`19_IAM_VERIFICATION` | `01–14` | `admin_sessions`, roles/permissions (`has_admin_permission`), step-up (`_require_admin_step_up`), recovery codes | Yes (`28`) | Dependency rollback `18->17->16->15` |
| `20–22` | `20_EDITOR_THEMES...`..`22_DUAL_APPROVAL...` | `15–19` | `site_themes`, social links, guidelines, dual-approval theme activation | Yes (`28`) | Additive |
| `23–32` | State tourism guides & security hardening (`23–32`) | `01–22` | `destinations`, `itineraries`, TN/KL/MH/AP seeds (`124` destinations / `29` itineraries), lead form rate limits | Yes (`28`) | Additive seeds (note: Prod has `23–31`; Staging parity check needed) |
| `33–36` | `33_BOOKING_TICKETING...`, `35_OPERATIONS...` (`34`, `36` verify) | `01–22` | `booking_enquiries`, `booking_payments`, `invoices`, `trek_departures`, `trek_lead_profiles`, `collection_reports`, `email_events` | Yes (`28`) | Rollback blocks included |
| `37–42` | `37_SEASONAL_EXPERIENCE...`, `39_TREK_LEAD...`, `41_SEASONAL_THEME...` | `15–22`, `33`, `35` | Theme studio seasonal schema, IST auto festival calendar RPCs, `email_events` statuses, `revoke_expired_trek_lead_assignments` | Yes (`28`) | Non-destructive |
| `43–44` | `43_UNIFIED_CATALOGUE_AND_PRICING_MIGRATION.sql` (+`44`) | `15–17`, `20`, `33` | Unified columns on `treks`, `trek_pricing` 3-status (`available`/`closed`/`coming_soon`), `trek_pricing_history` | Yes (`28`) | Production has dedicated `PRODUCTION_43` package |
| `45–49` | `45_REVIEW_APPROVAL...`, `47_BOOKING_CONSENT...` (+`45R`, `46`, `47R`, `48`, `49`) | `01`, `12`, `15–17`, `33` | Split RBAC on booking tables, `credit_due_paise`, repeat legal consent policy, booking-verified public reviews | Yes (`28`) | Data-preserving `45R`, `47R` |
| `50–51` | `50_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS...` (+`50R`, `51`) | `15–17`, `33`, `43` | `catalogue_states`, `_booking_quote`, coupon delete/archive RPCs, `seasonal_campaigns`, `homestays`, `trek_add_ons`, `get_hidden_trek_ids` | Yes (`28` + 3 new = `31` max) | Data-preserving `50R` |
| `52–54` | `52_TRIP_LIFECYCLE_AND_BOOKING_GUARD...`, `54_PRIORITY_CATALOGUE...` (+`52R`, `53`, `54R`) | `43`, `50` | `trek_lifecycle`, `admin_set_trek_lifecycle`, `BEFORE INSERT` guard on `booking_enquiries`, `catalogue_change_snapshots` | Yes (`>=28`) | Data-preserving `52R`, `54R` |
| `55–59` | `55_P2_RESEARCH...`, `58_RESEARCH_CANDIDATES...` (+`55R`, `56`, `58R`, `59`) | `15–17`, `23`, `43`, `50`, `52` | Extended research tables (`research_*` in `58`, bulk import batches in `55`; Step `55` held per OI-C1) | Yes (`>=28`) | Data-preserving `55R`, `58R` |
| `60–61` | `60_ONLINE_PAYMENT_GATEWAY_MIGRATION.sql` (+`60R`, `61`) | `15–17`, `33` (optional `47`) | `payment_gateway_settings` (`online_payments_enabled = false`), `payment_gateway_orders`, `payment_gateway_events` | Yes | Additive `60R` |
| `62–63` | `62_OPERATIONS_REPORTING_MIGRATION.sql` (+`62R`, `63`) | `33`, `35`, `50` (optional `52`, `60`) | `admin_dashboard_summary(from, to)`, `admin_report(report, from, to, limit)` | Yes (Read-only RPCs) | Drops the 2 functions (`62R`) |
| `64–64R` | `64_STAGING_PRICE_RECONCILIATION.sql` | `15–17`, `43` | Optional Kudremukh (`₹4,499`) / Coorg (`₹6,999`) staging price alignment | Yes | Exact snapshot restore (`64R`) |
| `65–65R` | `65_RESEARCH_DATA_PUBLIC_ACCESS_FIX.sql` | `55` (only if `accommodations` exists) | Restricts `accommodations_public_read` to `verified` / `approved_for_publication` | Yes (Policy only) | `65R` |
| `66–67` | `66_CAMPAIGN_POPUP_AND_COUPON_ELIGIBILITY_MIGRATION.sql` (+`66R`, `67`) | `50` | `seasonal_campaigns` popup config, `coupon_validation_events`, `get_campaign_popup(path)`, auto `reserved->applied` trigger | Yes (Additive columns) | `66R` restores Step `50` functions |

## 2. Environment Divergence Notes (Staging vs Production)

- **Staging (`uygidabjpzbcmmgwnrku`):** Holds Step `43` columns and serves as the integration target for `33–67`. Verify applied state of `45–67` with verification scripts `46`, `48`, `51`, `53`, `61`, `63`, `67` before applying remaining pending migrations.
- **Production (`nyeuhreixmpajemmhhwb`):** Holds `28` core treks and Steps `23–31` state guides (`124` destinations, `29` itineraries), but lacks Step `43`. Never copy raw Staging scripts onto Production; follow `SUPABASE_PRODUCTION_EXECUTION_GUIDE.md`.
