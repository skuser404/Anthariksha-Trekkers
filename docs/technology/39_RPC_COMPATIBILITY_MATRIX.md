# 39 — Complete 119-RPC Compatibility Matrix

**Date:** 2026-12-23 · **Source:** Upgraded `scripts/check_rpc_contracts.mjs` + `scratch/extract_rpc_matrix.mjs` (literal `.rpc()` + wrapped helper calls).
**Summary:** **`119` unique RPCs called** · **`56` present in Production SQL** · **`63` Staging-only** · **`0` missing across repository.**

> [!NOTE]
> *Do not blindly copy all Staging-only RPCs into Production.* Production (`nyeuhreixmpajemmhhwb`) is a shared database. Only promote RPCs required by features explicitly approved for Production.

> [!IMPORTANT]
> **Exact breakdown note:** `scripts/check_rpc_contracts.mjs` reports `105` total SQL functions in `ANTHARIKSHA_PRODUCTION_SQL/` (`56` of the `119` called RPCs appear in Production forward/recovery SQL files; **`63`** are absent from `ANTHARIKSHA_PRODUCTION_SQL/`). Remember presence in repo SQL does NOT confirm a function is currently executed on hosted Production (for example, `01_PROD` review rollout is pending on live Production).

| # | RPC Name | Signature (Args) | Caller(s) | Staging | Prod SQL | Security Mode | Grants | Used | Production Migration Requirement |
|---:|---|---|---|:---:|:---:|---|---|:---:|---|
| 1 | `admin_add_campaign_review_item` | `p_campaign_slug text, p_trek_id text, p_item text` | campaignPackages.js | YES | NO | DEFINER (pinned) | default/internal | YES | Yes (with 01_PROD/review rollout) |
| 2 | `admin_add_editorial_testimonial` | `p_payload jsonb` | reviews.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 3 | `admin_approve_certificate_batch` | `p_batch_id uuid, p_notes text default null` | CertificateManagementView.jsx | YES | NO | DEFINER (pinned) | authenticated | YES | Selective port on feature promotion |
| 4 | `admin_auth_trigger_status` | `()` | adminIam.js | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 5 | `admin_authorize_mfa_reset` | `p_user uuid, p_reason text` | iam.ts | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 6 | `admin_bind_invitation` | `p_invitation_id uuid, p_user_id uuid, p_is_resend boolean defa...` | iam.ts | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 7 | `admin_complete_bookings` | `p_booking_ids uuid[], p_notes text default null` | TicketBookingManagementView.jsx | YES | NO | DEFINER (pinned) | authenticated | YES | Yes when online booking/ticketing promoted |
| 8 | `admin_coupon_usage` | `p_id uuid` | couponAdmin.js | YES | NO | DEFINER (pinned) | default/internal | YES | Selective port on feature promotion |
| 9 | `admin_create_ticket` | `p_payload jsonb` | TicketCreationForm.jsx | YES | NO | DEFINER (pinned) | authenticated | YES | Yes when online booking/ticketing promoted |
| 10 | `admin_create_trek_batch` | `p_trek_id text, p_batch_code text, p_start_date date, p_end_da...` | groupPictures.js | YES | NO | DEFINER (pinned) | authenticated, service_role | YES | Selective port on feature promotion |
| 11 | `admin_dashboard_summary` | `p_from date default null, p_to date default null` | Dashboard.jsx | YES | NO | DEFINER (pinned) | authenticated | YES | Selective port on feature promotion |
| 12 | `admin_delete_coupon` | `p_id uuid, p_confirm_code text` | couponAdmin.js | YES | NO | DEFINER (pinned) | default/internal | YES | Selective port on feature promotion |
| 13 | `admin_delete_trek_review` | `p_review_id uuid, p_reason text` | reviews.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 14 | `admin_export_certificate_reviews` | `p_trek_id text default null` | CertificateManagementView.jsx, reviews.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 15 | `admin_export_report` | `p_report text, p_from date default null, p_to date default null` | operationsReports.js | YES | NO | DEFINER (pinned) | default/internal | YES | Selective port on feature promotion |
| 16 | `admin_get_campaign_packages` | `p_campaign_slug text` | campaignPackages.js | YES | NO | DEFINER (pinned) | default/internal | YES | Selective port on feature promotion |
| 17 | `admin_get_review_overview` | `()` | reviews.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 18 | `admin_issue_review_qr_token` | `p_leader_id uuid default null, p_token_type text default 'lead...` | reviews.js | YES | NO | DEFINER (pinned) | authenticated | YES | Yes (with 01_PROD/review rollout) |
| 19 | `admin_issue_trek_certificate` | `p_booking_id uuid, p_batch_code text default null, p_participa...` | CertificateParticipantsPanel.jsx, CertificateManagementView.jsx (+1) | YES | NO | DEFINER (pinned) | authenticated, service_role | YES | Selective port on feature promotion |
| 20 | `admin_list_certificate_candidates` | `p_booking_id uuid` | CertificateParticipantsPanel.jsx | YES | NO | DEFINER (pinned) | default/internal | YES | Selective port on feature promotion |
| 21 | `admin_list_members` | `()` | adminIam.js | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 22 | `admin_moderate_review_photos` | `p_review_id uuid, p_photo_status text, p_reason text default null` | reviews.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 23 | `admin_operations_report` | `p_report text, p_from date default null, p_to date default nul...` | operationsReports.js | YES | NO | DEFINER (pinned) | default/internal | YES | Selective port on feature promotion |
| 24 | `admin_prepare_invitation` | `p_email text, p_role text, p_note text default null` | iam.ts | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 25 | `admin_process_cancellation_refund` | `p_cancellation_id uuid, p_decision text, p_refund_status text ...` | TicketBookingManagementView.jsx | YES | NO | DEFINER (pinned) | authenticated | YES | Yes when online booking/ticketing promoted |
| 26 | `admin_record_payment` | `p_booking_id uuid, p_amount_paise integer, p_payment_method te...` | TicketBookingManagementView.jsx | YES | NO | DEFINER (pinned) | authenticated | YES | Yes when online booking/ticketing promoted |
| 27 | `admin_refresh_invitation` | `p_invitation_id uuid` | iam.ts | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 28 | `admin_release_coupon_reservation` | `p_redemption_id uuid, p_reason text` | couponAdmin.js | YES | NO | DEFINER (pinned) | default/internal | YES | Selective port on feature promotion |
| 29 | `admin_remove_member` | `p_user uuid, p_reason text` | adminIam.js | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 30 | `admin_report` | `p_report text, p_from date default null, p_to date default nul...` | operationsReports.js | YES | NO | DEFINER (pinned) | authenticated | YES | Selective port on feature promotion |
| 31 | `admin_resolve_campaign_review_item` | `p_item_id uuid, p_status text, p_note text default null` | campaignPackages.js | YES | NO | DEFINER (pinned) | default/internal | YES | Yes (with 01_PROD/review rollout) |
| 32 | `admin_retry_failed_campaign_emails` | `p_campaign_id uuid` | operationsOps.ts | YES | NO | DEFINER (pinned) | authenticated | YES | Selective port on feature promotion |
| 33 | `admin_review_plan_report` | `p_report_id uuid, p_status text, p_feedback text default null` | TrekLeadParticipantSheetPanel.jsx | YES | NO | DEFINER (pinned) | authenticated | YES | Yes (with 01_PROD/review rollout) |
| 34 | `admin_revoke_invitation` | `p_invitation_id uuid, p_reason text` | adminIam.js, iam.ts | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 35 | `admin_revoke_member_sessions` | `p_user uuid, p_reason text` | iam.ts | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 36 | `admin_revoke_review_qr_token` | `p_token_id uuid, p_reason text default null` | reviews.js | YES | NO | DEFINER (pinned) | authenticated | YES | Yes (with 01_PROD/review rollout) |
| 37 | `admin_revoke_trek_certificate` | `p_certificate_id uuid, p_reason text` | CertificateManagementView.jsx, TicketBookingManagementView.jsx | YES | NO | DEFINER (pinned) | authenticated, service_role | YES | Selective port on feature promotion |
| 38 | `admin_rollback_import_batch` | `p_batch_id uuid, p_reason text` | CatalogueImportView.jsx | YES | NO | DEFINER (pinned) | authenticated, service_role | YES | Selective port on feature promotion |
| 39 | `admin_save_campaign_package` | `p jsonb` | campaignPackages.js | YES | NO | DEFINER (pinned) | default/internal | YES | Selective port on feature promotion |
| 40 | `admin_save_coupon` | `p_coupon jsonb` | couponAdmin.js | YES | NO | DEFINER (pinned) | default/internal | YES | Selective port on feature promotion |
| 41 | `admin_save_departure_settings` | `p_departure_id uuid, p jsonb` | campaignPackages.js | YES | NO | DEFINER (pinned) | default/internal | YES | Selective port on feature promotion |
| 42 | `admin_save_google_integration_metadata` | `p_payload jsonb` | operationsOps.ts | YES | NO | DEFINER (pinned) | authenticated | YES | Selective port on feature promotion |
| 43 | `admin_save_trek_pricing` | `p_trek_id text, p_trip_name text default null, p_availability_...` | useAdminCatalogue.js | YES | NO | DEFINER (pinned) | authenticated, service_role | YES | Selective port on feature promotion |
| 44 | `admin_session_valid` | `()` | handler.ts | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 45 | `admin_set_coupon_active` | `p_id uuid, p_active boolean` | couponAdmin.js | YES | NO | DEFINER (pinned) | default/internal | YES | Selective port on feature promotion |
| 46 | `admin_set_member_permission` | `p_user uuid, p_permission_key text, p_effect text, p_expires_a...` | adminIam.js | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 47 | `admin_set_member_role` | `p_user uuid, p_role text, p_reason text` | adminIam.js | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 48 | `admin_set_review_login_requirement` | `p_required boolean, p_reason text default null` | reviews.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 49 | `admin_set_review_trek` | `p_review_id uuid, p_trek_id text, p_reason text` | reviews.js | YES | NO | DEFINER (pinned) | authenticated | YES | Yes (with 01_PROD/review rollout) |
| 50 | `admin_set_trek_lifecycle` | `p_trek_id text, p_state text, p_reason text default null` | tripLifecycle.js | YES | NO | DEFINER | authenticated, service_role | YES | Selective port on feature promotion |
| 51 | `admin_update_consent_policy` | `p_version text, p_reason text` | adminIam.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 52 | `admin_update_review_certificate_details` | `p_review_id uuid, p_certificate_name text, p_approval_status t...` | reviews.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 53 | `admin_update_security_settings` | `p_idle_timeout_minutes integer, p_max_session_hours integer, p...` | adminIam.js | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 54 | `admin_upsert_trek_leader` | `p_id uuid default null, p_display_name text default null, p_is...` | reviews.js | YES | NO | DEFINER (pinned) | authenticated | YES | Yes (with 01_PROD/review rollout) |
| 55 | `admin_verify_collection_report` | `p_report_id uuid, p_decision text, p_notes text default null` | CollectionMonitoringView.jsx | YES | NO | DEFINER (pinned) | authenticated | YES | Defer (Trek Lead portal Staging-only) |
| 56 | `admin_verify_review_status` | `p_review_id uuid, p_identity_verified boolean, p_participation...` | reviews.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 57 | `approve_publish_request` | `p_request_id uuid, p_decision text, p_reason text default null` | RevisionsApprovalsView.jsx | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 58 | `approve_tourism_content` | `p_entity_type text, p_entity_id text, p_decision text, p_reaso...` | TamilNaduTourismView.jsx | YES | NO | DEFINER (pinned) | authenticated | YES | Selective port on feature promotion |
| 59 | `complete_admin_onboarding` | `()` | adminIam.js | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 60 | `consume_admin_recovery_code` | `p_user_id uuid, p_code text` | iam.ts | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 61 | `consume_rate_limit` | `p_bucket text, p_max integer, p_window_seconds integer` | iam.ts | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 62 | `customer_request_cancellation` | `p_booking_id uuid, p_reason text, p_notes text default null` | bookingService.js | YES | NO | DEFINER (pinned) | authenticated | YES | Yes when online booking/ticketing promoted |
| 63 | `customer_set_enquiry_contact_channel` | `p_enquiry_id uuid, p_channel text, p_whatsapp_number text defa...` | bookingService.js | YES | NO | DEFINER (pinned) | authenticated | YES | Yes when online booking/ticketing promoted |
| 64 | `customer_submit_booking_enquiry` | `p_trek_id text, p_trek_name text, p_customer_name text, p_cust...` | bookingService.js | YES | NO | INVOKER* | authenticated | YES | Yes when online booking/ticketing promoted |
| 65 | `customer_submit_booking_enquiry_quoted` | `p_trek_id text, p_trek_name text, p_customer_name text, p_cust...` | bookingService.js | YES | NO | INVOKER* | authenticated, service_role | YES | Yes when online booking/ticketing promoted |
| 66 | `customer_submit_booking_enquiry_variant` | `p_trek_id text, p_trek_name text, p_customer_name text, p_cust...` | bookingService.js | YES | NO | INVOKER* | authenticated, service_role | YES | Yes when online booking/ticketing promoted |
| 67 | `customer_submit_booking_request` | `p_request jsonb` | bookingService.js | YES | NO | DEFINER (pinned) | default/internal | YES | Yes when online booking/ticketing promoted |
| 68 | `delete_my_trek_review` | `p_review_id uuid` | reviews.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 69 | `end_my_admin_session` | `()` | adminIam.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 70 | `export_my_data` | `()` | privacy.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 71 | `generate_admin_recovery_codes` | `()` | adminIam.js | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 72 | `get_auth_audit_events` | `p_limit integer default 50` | adminIam.js | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 73 | `get_campaign_popup` | `p_path text default '/'` | CampaignPopup.jsx | YES | NO | DEFINER (pinned) | anon, authenticated, service_role | YES | Selective port on feature promotion |
| 74 | `get_consent_stats` | `p_days integer default 30` | adminIam.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 75 | `get_hidden_trek_ids` | `()` | treks.js | YES | NO | DEFINER (pinned) | anon, authenticated, service_role | YES | Selective port on feature promotion |
| 76 | `get_iam_overview` | `()` | adminIam.js | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 77 | `get_live_campaigns` | `p_homepage_only boolean default false` | campaigns.js | YES | NO | DEFINER (pinned) | anon, authenticated, service_role | YES | Selective port on feature promotion |
| 78 | `get_my_admin_access` | `()` | adminIam.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 79 | `get_my_recovery_code_status` | `()` | adminIam.js | YES | YES | DEFINER (pinned) | default/internal | YES | Already in Prod SQL |
| 80 | `get_my_review_eligibility` | `()` | reviews.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 81 | `get_my_reviews` | `()` | reviews.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 82 | `get_public_trek_reviews` | `p_trek_id text default null, p_limit integer default 24, p_off...` | reviews.js | YES | YES | DEFINER (pinned) | anon, authenticated | YES | Already in Prod SQL |
| 83 | `get_review_submission_policy` | `()` | reviews.js | YES | YES | DEFINER (pinned) | anon, authenticated | YES | Already in Prod SQL |
| 84 | `get_site_theme_state` | `()` | ThemeStudioView.jsx | YES | NO | DEFINER (pinned) | anon, authenticated | YES | Selective port on feature promotion |
| 85 | `get_trek_rating_summary` | `p_trek_id text default null` | reviews.js | YES | YES | DEFINER (pinned) | anon, authenticated | YES | Already in Prod SQL |
| 86 | `inspect_database_readiness` | `()` | CloudAndBackupView.jsx | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 87 | `lead_record_plan_attendance` | `p_plan_id uuid, p_location text, p_total integer, p_present in...` | TrekLeadPortal.jsx | YES | NO | DEFINER (pinned) | authenticated | YES | Defer (Trek Lead portal Staging-only) |
| 88 | `lead_submit_collection_report` | `p_booking_id uuid, p_departure_id uuid, p_amount_paise integer...` | TrekLeadPortal.jsx | YES | NO | DEFINER (pinned) | authenticated | YES | Defer (Trek Lead portal Staging-only) |
| 89 | `lead_submit_plan_collection` | `p_plan_id uuid, p_participant_id uuid, p_amount_paise integer,...` | TrekLeadPortal.jsx | YES | NO | DEFINER (pinned) | authenticated | YES | Defer (Trek Lead portal Staging-only) |
| 90 | `lead_submit_plan_report` | `p_plan_id uuid, p_form jsonb` | TrekLeadPortal.jsx | YES | NO | DEFINER (pinned) | authenticated | YES | Defer (Trek Lead portal Staging-only) |
| 91 | `lead_update_pickup_status` | `p_assignment_id uuid, p_new_status text, p_notes text default ...` | TrekLeadPortal.jsx | YES | NO | DEFINER (pinned) | authenticated | YES | Defer (Trek Lead portal Staging-only) |
| 92 | `list_visible_group_pictures` | `p_trek_id text default null, p_limit integer default 48, p_off...` | groupPictures.js | YES | YES | DEFINER (pinned) | anon, authenticated; anon, authenticated, service_role | YES | Already in Prod SQL |
| 93 | `moderate_trek_review` | `p_review_id uuid, p_decision text, p_reason text default null` | reviews.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 94 | `open_privileged_session` | `p_scope text` | adminSessionContext.jsx | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 95 | `preview_booking_pricing` | `p_trek_id text, p_party_size integer, p_coupon_code text defau...` | pricing.js | YES | YES | DEFINER (pinned) | anon, authenticated; anon, authenticated, service_role | YES | Already in Prod SQL |
| 96 | `preview_booking_pricing_variant` | `p_trek_id text, p_party_size integer default 1, p_coupon_code ...` | pricing.js | YES | NO | DEFINER (pinned) | anon, authenticated, service_role | YES | Yes (with 01_PROD/review rollout) |
| 97 | `resolve_lead_plan_token` | `p_token text` | TrekLeadPortal.jsx | YES | NO | DEFINER (pinned) | authenticated | YES | Defer (Trek Lead portal Staging-only) |
| 98 | `resolve_review_qr_token` | `p_token text` | reviews.js | YES | YES | DEFINER (pinned) | anon, authenticated | YES | Already in Prod SQL |
| 99 | `restore_content_revision` | `p_revision_id uuid` | RevisionsApprovalsView.jsx | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 100 | `revoke_expired_trek_lead_assignments` | `p_now timestamptz default now(` | operationsOps.ts | YES | NO | DEFINER (pinned) | service_role | YES | Defer (Trek Lead portal Staging-only) |
| 101 | `revoke_privileged_session` | `p_session_id uuid default null` | adminSessionContext.jsx | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 102 | `set_my_review_permission` | `p_review_id uuid, p_granted boolean` | reviews.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 103 | `submit_booking_with_coupon` | `p_trek_id text, p_full_name text, p_phone text, p_trek_date da...` | pricing.js | MIG | YES | DEFINER | anon, authenticated | YES | Already in Prod SQL |
| 104 | `submit_detailed_trek_review` | `p_payload jsonb` | reviews.js | YES | NO | DEFINER (pinned) | authenticated | YES | Yes (with 01_PROD/review rollout) |
| 105 | `submit_open_trek_review` | `p_payload jsonb` | reviews.js | YES | YES | DEFINER (pinned) | anon, authenticated | YES | Already in Prod SQL |
| 106 | `submit_trek_review` | `p_booking_id uuid, p_rating integer, p_body text, p_permission...` | reviews.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 107 | `svc_payment_attach_provider_order` | `p_order_id uuid, p_provider_order_id text, p_amount_paise inte...` | handler.ts | YES | NO | DEFINER (pinned) | service_role | YES | Defer (integration OFF) |
| 108 | `svc_payment_prepare_order` | `p_user_id uuid, p_booking_id uuid, p_idempotency_key text` | handler.ts | YES | NO | DEFINER (pinned) | service_role | YES | Defer (integration OFF) |
| 109 | `svc_payment_record_event` | `p_provider text, p_event_id text, p_event_type text, p_provide...` | handler.ts | YES | NO | DEFINER (pinned) | service_role | YES | Defer (integration OFF) |
| 110 | `svc_whatsapp_claim` | `p_limit integer default 20` | handler.ts | YES | NO | DEFINER (pinned) | default/internal | YES | Defer (integration OFF) |
| 111 | `svc_whatsapp_mark_failed` | `p_message_id uuid, p_error_code text, p_error_message text, p_...` | handler.ts | YES | NO | DEFINER (pinned) | default/internal | YES | Defer (integration OFF) |
| 112 | `svc_whatsapp_mark_sent` | `p_message_id uuid, p_provider_message_id text` | handler.ts | YES | NO | DEFINER (pinned) | default/internal | YES | Defer (integration OFF) |
| 113 | `svc_whatsapp_record_opt_out` | `p_from text, p_provider_event_id text` | handler.ts | YES | NO | DEFINER (pinned) | default/internal | YES | Defer (integration OFF) |
| 114 | `svc_whatsapp_record_status` | `p_provider_event_id text, p_provider_message_id text, p_status...` | handler.ts | YES | NO | DEFINER (pinned) | default/internal | YES | Defer (integration OFF) |
| 115 | `touch_admin_session` | `p_user_agent text default null` | adminIam.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 116 | `unsubscribe_marketing_email` | `p_email text, p_reason text default 'user_unsubscribed'` | privacy.js | YES | YES | DEFINER (pinned) | anon, authenticated | YES | Already in Prod SQL |
| 117 | `update_my_trek_review` | `p_review_id uuid, p_rating integer, p_body text` | reviews.js | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 118 | `validate_privileged_session` | `p_session_id uuid default null` | adminSessionContext.jsx | YES | YES | DEFINER (pinned) | authenticated | YES | Already in Prod SQL |
| 119 | `verify_trek_certificate` | `p_certificate_ref text` | CertificateVerifyPage.jsx | YES | NO | DEFINER (pinned) | anon, authenticated, service_role | YES | Selective port on feature promotion |

## Reconciled Call-Site Note (`customer_set_enquiry_contact_channel`)
- Updated [bookingService.js](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/bookingService.js) in Phase 3 to call Step `68` canonical **7-arg** signature (`p_enquiry_id, p_channel, p_whatsapp_number, p_service_consent, p_marketing_consent, p_consent_version, p_notify_staff: true`).
- Reconciled Step `106` removes any accidental 6-arg overload instead of creating a duplicate `whatsapp_consents` table.
