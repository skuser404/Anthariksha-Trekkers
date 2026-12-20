# 25 — Frontend-to-Backend Dependency Map

**Date:** 2026-12-20  
**Target Environment:** Staging Supabase (`uygidabjpzbcmmgwnrku`) — Frontend built via `.env.staging.local` and `npm.cmd run build:staging`.  
**Important Legend:**
- **Active on Staging:** Table/RPC/Edge function confirmed in deployed staging schema (`01`–`56`, `62`, `66`–`76` baseline).
- **Pending Manual SQL:** Code implemented locally; requires owner execution of numbered staging SQL under `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/` before live DB calls succeed (UI degrades safely where guarded).
- **Disabled Pending Owner Credentials/Approval:** Backend logic complete; intentionally fail-closed (`503`) until owner configures secrets or flips explicit approval config.

---

## 1. Public Storefront & Discovery

| Frontend Feature / Component | Client Helper / Module | Backend Resource (Supabase Table / View / RPC) | Current State |
|---|---|---|---|
| Expedition Catalogue, Variants & Search (`ExperiencesPage`, `SearchPage`, `FeaturedTreks`) | `src/lib/unifiedCatalog.js`, `src/lib/catalog.js`, `src/lib/treks.js` | `treks`, `trip_categories`, `trek_images`, `trek_itinerary_days`, `trek_pricing`, `trek_guidelines`, `get_hidden_trek_ids` | **Active on Staging** (with static catalogue fallback + Step `54` pending priority sync) |
| Destination Explorer & State Guides (`DestinationExplorerPage`, `DestinationsPage`, `StateLandingPage`) | `src/lib/destinations.js`, `src/lib/explorePlaces.js`, `src/lib/stateTourism.js`, `src/lib/stateAvailability.js` | `destinations`, `destination_images`, `destination_sources`, `itineraries`, `itinerary_days`, `itinerary_stops`, `route_segments`, `approve_tourism_content` | **Active on Staging** (India/International taxonomy; state routes TN/KL/MH/AP) |
| Seasonal Themes & Festival Scenes (`HomeHero`, `FestivalSceneHero`, `ExperienceCampaignBand`, `ThemeDecorations`) | `src/lib/theme.js`, `src/lib/themeCatalog.js`, `src/lib/themeSchedule.js` | `site_themes`, `get_site_theme_state` | **Active on Staging** |
| Promotions, Campaigns & Gokarna NY27 (`CampaignPopup`, `OffersPage`, `GokarnaNewYearPage`, `NewYear2027CampaignSection`) | `src/lib/campaigns.js`, `src/lib/campaignPackages.js`, `src/lib/pricing.js` | `campaign_treks`, `get_campaign_popup`, `get_live_campaigns`, `preview_booking_pricing`, `preview_booking_pricing_variant` | **Active baseline; Step `90`/`94` Pending Manual SQL** |
| Homestays, Group Pictures & Public Testimonials (`HomestaysPage`, `GalleryPage`, `Testimonials`) | `src/lib/homestays.js`, `src/lib/groupPictures.js`, `src/lib/reviews.js` | `accommodations` (Step `65` restricts unverified rows), `gallery_images`, `list_visible_group_pictures`, `get_public_trek_reviews` | **Steps `65`, `92`, `96` Pending Manual SQL** |
| CMS FAQ / Contact / Announcements (`FaqPage`, `ContactPage`, `AnnouncementBanner`) | `src/lib/cms.js`, `src/lib/contactChannels.js` | `faqs`, `announcements`, `promotional_banners`, `contact_messages`, `planning_requests`, `site_settings`, `social_links` | **Active on Staging** |
| Public Certificate Verification (`/verify-certificate`) | `src/modules/design_team/pages/CertificateVerifyPage.jsx` | `verify_trek_certificate` (RPC) on `trek_certificates` | **Step `92` Pending Manual SQL** |

---

## 2. Customer Authentication, Booking, Payments & Privacy

| Frontend Feature | Client Module | Backend Resource / RPC / Edge | Current State |
|---|---|---|---|
| Customer Sign Up / Sign In / Google OAuth (`CustomerAuthPanel`, `LoginPage`) | `src/lib/auth.js`, `src/lib/customer.js`, `src/lib/authFlow.js` | Supabase Auth, `profiles`, Edge `admin-secure-ops` (`customer_signin_notify`, `customer_password_changed_notify`) | **Active on Staging** (Google OAuth requires `VITE_GOOGLE_AUTH_ENABLED` + Supabase provider config) |
| Booking Request & Quoted Variants (`BookingModal`) | `src/lib/bookingService.js`, `src/lib/bookingRequest.js`, `src/lib/protectionState.js` | `booking_enquiries`, `bookings`, `customer_submit_booking_enquiry`, `customer_submit_booking_enquiry_quoted`, `customer_submit_booking_enquiry_variant`, `submit_booking_with_coupon`, `consume_rate_limit`, Edge `customer_enquiry_notify` | **Active on Staging** (`BookingDegradedBanner` + fail-closed `503` protection guard enforced) |
| Customer Bookings, Invoices & Cancellations (`MyBookingsPage`) | `src/lib/customer.js`, `src/config/cancellationPolicy.js`, `src/lib/ticketPayload.js` | `bookings`, `booking_documents`, `booking_payments`, `booking_status_history`, `cancellations`, `refunds`, `invoices`, `customer_request_cancellation`, Edge `customer_cancellation_notify` | **Active baseline; Gateway Step `60` Deferred** (`cancellationPolicy.approved = false`) |
| Online Checkout (`PaymentGatewayModal` / payment flows) | Edge `payment-gateway` (`action: config`, `create_order`, `verify_checkout`) | `payment_gateway_orders`, `svc_payment_prepare_order`, `svc_payment_attach_provider_order`, `svc_payment_record_event` | **Disabled (`503 payments_not_configured`)** until owner sets `RAZORPAY_*` secrets |
| DPDP Privacy Dashboard, Cookie Consent & Unsubscribe (`PrivacyDashboardPage`, `CookieConsent`, `UnsubscribePage`) | `src/lib/privacy.js`, `src/lib/consent.js`, `src/lib/consentCore.js` | `privacy_requests`, `cookie_consent_logs`, `user_legal_acceptances`, `user_marketing_preferences`, `guardian_consents`, `marketing_suppression_list`, `export_my_data`, `unsubscribe_marketing_email` | **Active on Staging** |

---

## 3. Enterprise Traveller Review System (`/review`, Admin Moderation)

| Frontend Feature | Client Module | Backend Resource | Current State |
|---|---|---|---|
| Direct Open Review + QR Leader Locked Review (`/review`, `/experiences/:slug` reviews) | `src/modules/reviews/ReviewPage.jsx`, `src/components/reviews/*`, `src/lib/reviews.js` | `trek_leaders`, `review_qr_tokens`, `get_review_submission_policy`, `resolve_review_qr_token`, `submit_open_trek_review`, `submit_detailed_trek_review`, `submit_trek_review`, `get_my_review_eligibility`, `get_public_trek_reviews`, storage bucket `review-photos` | **Steps `96`/`97` & `98`/`98V` Pending Manual SQL** (UI falls back gracefully if `get_review_submission_policy` returns `404`) |
| Admin Review Moderation, QR Issuance & Exports (`ReviewModerationView`, `ReviewQrAndExportPanel`) | `src/lib/reviews.js`, `src/lib/reviewCompliance.js`, `src/lib/reviewModeration.js`, `src/lib/xlsxExport.js`, `src/lib/idCardExport.js` | `admin_set_review_login_requirement`, `admin_verify_review_status`, `admin_update_review_certificate_details`, `moderate_trek_review`, `admin_set_review_trek`, `admin_delete_trek_review`, `admin_get_review_overview`, `admin_moderate_review_photos`, `admin_issue_review_qr_token`, `admin_revoke_review_qr_token`, `admin_export_certificate_reviews` | **Steps `96` & `98` Pending Manual SQL** |

---

## 4. Admin Control Room & Trek Lead Operations Portal

| Panel / Portal | Client Module | Backend Resource | Current State |
|---|---|---|---|
| Admin Auth, IAM, MFA & Audit (`AdminRouter`, `Dashboard`, `adminSessionContext`, `iam/`) | `src/admin/iamPolicy.js`, `src/lib/adminIam.js` | `admin_role_assignments`, `admin_sessions`, `privileged_sessions`, `audit_log`, `admin_session_valid`, `open_privileged_session`, `consume_admin_recovery_code`, Edge `admin-secure-ops` (`invite_member`, `suspend_member`, `reset_member_mfa`, etc.) | **Active on Staging** (Step `80` tightens `audit_log`/customer reads) |
| Catalogue, Pricing, Coupons, Campaigns, Destinations, CMS Editors | `src/lib/catalogueAdmin.js`, `src/lib/couponAdmin.js`, `src/lib/cms.js`, `src/lib/operationsReports.js` | `treks`, `trek_pricing`, `admin_save_trek_pricing`, `admin_set_trek_lifecycle`, `admin_save_coupon`, `admin_delete_coupon`, `admin_create_trek_batch`, `admin_issue_trek_certificate`, `admin_operations_report` | **Active baseline + Steps `54`/`58`/`78`/`82`/`90`/`92` Pending** |
| Communications, SMTP & WhatsApp (`GroupUpdatesView`, `EmailSettings`, `WhatsAppCampaignView`) | `src/lib/groupTemplates.js`, `src/lib/whatsappTemplates.js` | `email_settings`, `email_sender_identities`, `email_templates`, `email_events`, `email_delivery_logs`, `group_communication_campaigns`, Edge `admin-secure-ops` (`ops_send_test_campaign_email`, `ops_process_campaign_batch`, `send_booking_email`), Edge `whatsapp-messaging` | **SMTP active per `email_settings`; WhatsApp disabled unless webhook/meta creds set; Google OAuth/Step `100` in Phase E** |
| Trek Lead Operations (`TrekLeadManagementView`, `TrekLeadPortal`) | `src/lib/trekLeadOperations.js`, `src/lib/spreadsheetImport.js` | `trek_lead_profiles`, `trek_lead_assignments`, `collection_reports`, `trek_departures`, `departure_pickup_points`, `departure_passenger_assignments`, `spreadsheet_sync_jobs`, `lead_update_pickup_status`, `lead_submit_collection_report`, Edge `operationsOps.ts` | **Baseline Steps `35`/`72` installed; Step `99` (`trek_lead_plans`, attendance, versioned reports, `ops-evidence` private bucket) created & awaiting Phase D wiring + manual SQL** |
