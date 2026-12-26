# Database Architecture — Anthariksha Trekkers

**Last Updated:** 25 Dec 2026 (Phase 2)  
**Engine:** PostgreSQL 17 (Supabase Managed)  
**Repository Inventory:** `4` Supabase migrations, `264` SQL files under `ANTHARIKSHA_STAGING_SQL/`, `29` files under `ANTHARIKSHA_PRODUCTION_SQL/` (`122` unique RPCs called by app, `415` SQL function definitions, `0` missing contracts).

---

## 1. Core Domain Schema Groups

| Domain | Key Tables | Primary Migrations |
|---|---|---|
| **Identity & Admin IAM** | `profiles`, `admin_role_assignments`, `admin_permissions`, `admin_role_permissions`, `admin_sessions`, `admin_security_settings`, `privileged_sessions`, `admin_invitations`, `admin_recovery_codes`, `audit_log` | `05_`, `11_`, `15_`–`18_` |
| **Catalogue & Pricing** | `treks`, `trek_pricing`, `trek_itinerary_days`, `trek_departures`, `states`, `homestays`, `seasonal_campaigns`, `coupons`, `coupon_redemptions`, `campaign_trek_packages` | `03_`, `23_`–`31_`, `43_`, `50_`, `52_`, `66_`, `90_`, `111_` |
| **Bookings, Ledger & Refunds** | `booking_enquiries`, `bookings`, `booking_travellers`, `payments`, `invoices`, `booking_documents`, `cancellations`, `refunds`, `booking_status_history` | `33_`, `47_`, `70_`, `78_`, `111_`, `112_` |
| **Payment Gateway** | `payment_gateway_settings`, `payment_gateway_orders`, `payment_gateway_events` | `60_`, `112_` |
| **Operations & Trek Leads** | `trek_lead_profiles`, `trek_lead_assignments`, `bus_assignments`, `departure_pickup_points`, `departure_passenger_assignments`, `pickup_status_history`, `collection_reports`, `trek_lead_plans`, `trek_lead_plan_guides`, `trek_lead_plan_participants`, `trek_lead_plan_tokens`, `departure_incidents` | `35_`, `39_`, `72_`, `99_`, `102_`, `112_` |
| **Reviews & Certificates** | `testimonials`, `review_system_settings`, `review_submission_rate_limits`, `review_account_cooldowns`, `review_qr_tokens`, `trek_leaders`, `certificate_batches`, `certificate_batch_items`, `completion_certificates` | `12_`, `45_`, `47_`, `92_`, `96_`, `98_`, `101_`, `103_`, `104_`, `105_`, `110_` |
| **Comms, Privacy & Marketing** | `marketing_suppression_list`, `email_settings`, `email_delivery_logs`, `group_communication_campaigns`, `whatsapp_consents`, `grievances` | `01_`, `68_`, `74_`, `100_`, `106_` |

---

## 2. Authorization, Triggers & Integrity Invariants

1. **Fail-Closed Triggers on `public.bookings`:**
   - `trg_bookings_guard` (`33_`): forces untrusted inserts to `'new'` / `'enquiry'` / zero money; blocks direct updates unless `anth.via_ticketing_rpc = '1'` or `fn_can_manage_ticketing()`.
   - `trg_bookings_status_transition_guard` (`112_`): blocks terminal reversals (`cancelled -> new|contacted|confirmed|completed`, `completed -> new|contacted|confirmed`) with `22023`; allows same-status, forward flow, `completed -> cancelled`, and `service_role`.
   - `trg_bookings_approval_perm` (`17_`), `trg_bookings_owner_consistency` (`47_`), `trg_bookings_zz_credit_due` (`47_`), `trg_bookings_apply_reserved_coupon` (`66_`), `trg_bookings_cancel_ticket` (`70_`), `trg_bookings_custom_trip_guard` (`78_`), `trg_bookings_package_from_enquiry` (`90_`), `trg_bookings_variant_from_enquiry` (`111_`).
2. **Idempotency & Concurrency:**
   - Payment events deduplicated by `UNIQUE (provider, provider_event_id)` inside `svc_payment_record_event`; unsigned events never claim an event ID.
   - Closed-order late captures (`cancelled`, `expired`, `needs_review`) route to `needs_review` + `audit_log` without crediting `bookings` (`112_`).
   - Cancellation processing locks `cancellations` `FOR UPDATE`, rejects re-processing finalized (`approved`/`rejected`) requests, rejects `rejected` with approved/payout refund statuses or `amount > 0`, and records `booking_status_history` (`112_`).
   - `resolve_lead_plan_token` (`112_`) is `VOLATILE` with `FOR UPDATE OF t`, stamping `used_at` on assigned-lead redemption only (ops manager preview preserves token; consumed replay rejected with `token_already_used`).
   - `111_` enforces post-add `bigint` overflow guards (`2147483647`), `promo_price_inr::bigint * 100`, and regex pre-validation on `client_request_id` (`UUID`) and `traveller_count` (`1..50`).
3. **SECURITY DEFINER Hygiene:**
   - Every hardened RPC declares `set search_path = pg_catalog, pg_temp`, revokes `PUBLIC` / `anon` execution where privileged, and validates caller identity/MFA inside the body.
   - `fn_can_manage_trek_operations()` (`112_`, closing `SEC-O1`): requires `admin_session_valid() and admin_mfa_satisfied()` on both admin branches and `aal2` on `operations_manager` tier.

---

## 3. Pending Staging Migration Chain (`uygidabjpzbcmmgwnrku` Only)

| Step | File | Verification | Rollback | Local Status |
|---|---|---|---|---|
| `102A` | `102A_FIX_CHR0_RUNTIME_BUG.sql` | `102V_...sql` | `102R_...sql` | Previously verified on Staging (re-verify pre-`104`) |
| `104` | `104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql` | `104V_...sql` | `104R_...sql` | Pending hosted execution |
| `105` | `105_CERTIFICATE_BATCH_LOCKDOWN_AND_VALIDATION.sql` | `105V_...sql` | `105R_...sql` | **N-5** fixed; PGlite `8/8`, PG 17.8 parse OK |
| `106` | `106_VARIANT_ENQUIRY_CONTACT_CONSENT.sql` | `106V_...sql` | `106R_...sql` | Pending hosted execution |
| `107` | `107_SECURITY_ADVISOR_HARDENING.sql` | `107V_...sql` | `107R_...sql` | Pending hosted execution |
| `108` | `108_COUPON_DIAGNOSTICS_AND_GUARDS.sql` | `108V_...sql` | `108R_...sql` | Pending hosted execution |
| `109` | `109_PHASE2_BACKEND_SCHEMA_FIXES.sql` | `109V_...sql` | `109R_...sql` (**N-6**: pair with Edge rollback) | Pending hosted execution |
| `110` | `110_REVIEW_SOFT_DELETE_AND_AUDIT.sql` | `110V_...sql` | `110R_...sql` | Pending hosted execution |
| `111` | `111_TREK_TRANSPORT_VARIANT_PRICING.sql` | `111V_...sql` | `111R_...sql` | Overflow + JSON cast guards added; PG 17.8 parse OK |
| `112` | `112_BOOKING_LIFECYCLE_AND_SECURITY_HARDENING.sql` | `112V_...sql` | `112R_...sql` | PGlite `13/13`, PG 17.8 parse OK; requires `operations_manager` MFA (`aal2`) |

> Every `111_`/`112_` script carries the 7-marker Production abort gate (`attendance_audit`, `attendance_logs`, `extension_completion_logs`, `institution_holidays`, `rotation_extensions`, `rotation_schedule_import_rows`, `rotation_schedule_imports`). **Never execute Staging SQL against Production (`nyeuhreixmpajemmhhwb`).**
