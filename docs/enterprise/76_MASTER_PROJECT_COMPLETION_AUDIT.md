# Anthariksha Trekkers — Master Project Completion Audit (Phase 1 Inventory)

**Date:** 2026-12-05  
**Repository:** `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Production Site:** `https://anthariksha-trekkers.vercel.app`  
**Target Environments:** Staging (`uygidabjpzbcmmgwnrku`) · Production (`nyeuhreixmpajemmhhwb` — STRICTLY UNTOUCHED)

---

## 1. Executive Summary

A full code-level inspection was completed across React/Vite modules, Tailwind CSS, Vercel headers, Edge Functions (`admin-secure-ops`), PostgreSQL Staging SQL Steps `01`–`38`, IAM, Customer Auth, Booking & Ticketing, Operations Extension, Trek Lead Portal, Collection Monitoring, Email Automation, Seasonal Experience Engine, test suites (`test_p0_remediation`, `test_iam`, `test_site`, `test_security`, `test_booking_ticketing`, `test_operations_extension`, `test_seasonal_experience_engine`), `npm audit`, and secret scanning.

### Key Defects Uncovered During Phase 1 Inspection (To Be Fixed in Phases 2–9)
1. **Runtime Crash Bug in `CollectionMonitoringView.jsx` (`L62-116`):** `exportReconciliationPdf()` and `exportRosterPdf()` are defined inside the `if (!canAccess('bookings') && !canAccess('finance'))` access-denied block; in ESM strict mode this causes a runtime error when authorised admins click Export Reconciliation PDF or Export Roster PDF.
2. **Phase 7 Test Failure (`BookingModal.jsx` vs `scripts/test_site.mjs`):** `BookingModal.jsx` uses `termsAccepted` & `privacyAccepted` states and dynamically generates `clientRequestId` inside `submitCustomerEnquiry` rather than maintaining a pre-generated `requestId` per modal open and unified `policyAccepted` state contract.
3. **Phase 3 Email Automation Gaps:**
   - No server-dispatched branded HTML+text email templates (logo, button CTA, desktop/mobile responsive wrapper) across auth/lifecycle templates (`account_verification`, `password_changed`, `password_reset`, `welcome_customer`, booking/payment/cancellation/refund, group updates, trek leads).
   - `AccountPages.jsx` does not send a security notification (`password_changed`) via Edge after password recovery completes, and `CustomerAuthModal.jsx` lacks a direct `"Forgot password?"` reset path.
   - Missing bounded exponential retry & webhook bounce/delivery tracking (`ops_record_email_webhook_event`, retry attempt backoff).
   - No email dispatch on **Trek Lead creation/invitation, departure assignment, assignment change, assignment cancellation, departure change, or access revocation**.
4. **Phase 4 Trek Lead Workflow Gaps:**
   - `TrekLeadManagementView.jsx` creates/updates/revokes leads and assignments directly via client SQL without triggering server-side invitations (no password in email, short-lived invite link) or assignment/revocation notifications.
   - `TrekLeadManagementView.jsx` lacks explicit assignment cancellation/modification email triggers and departure assignment history view; `TrekLeadPortal.jsx` lacks an Assigned Departure History tab.
5. **Phase 2 Security & Dependency Gaps:**
   - `npm audit` shows 4 vulnerabilities (`vite` high [dev], `esbuild` moderate [dev], `react-router-dom` / `react-router` moderate/high).
   - No dedicated **SQL Injection & RLS Negative Test Suite** explicitly testing blind/boolean/time/union/second-order/identifier SQLi vectors, lead cross-departure isolation, self-verification block, customer cross-booking isolation, or XSS/SSRF payloads across every form/RPC.
   - Global React root needs a resilient Error Boundary (`RootErrorBoundary`) + safe user-facing correlation IDs so transient network/PDF/upload/DB outages never show raw stack traces or SQL errors.
6. **Phase 5 Seasonal Experience Engine Scope:**
   - Storefront cards (`ExperienceCard.jsx`, `DestinationCard.jsx`), header (`MainHeader.jsx`), and remaining 25 `themed_variant` themes need deeper visual differentiation, card ribbons/emblems, and explicit honest classification so visitors experience true festival-specific storefronts.

---

## 2. Master Feature Completion Classification

> Classifications adhere strictly to current pre-fix evidence:
> - **Fully implemented and locally verified**
> - **Implemented but not fully tested**
> - **Partially implemented**
> - **Missing**
> - **Blocked by external configuration**
> - **Requires staging verification**
> - **Requires owner approval**

| Feature Area | Classification | Verified Files / Artifacts | Honest Notes & Remaining Work |
|---|---|---|---|
| **Core Public Storefront & 28 Treks Catalog** | Fully implemented and locally verified | `src/data/trekCatalog.js`, `src/lib/treks.js`, `src/modules/design_team/**` | 25 static + 28 DB `public.treks` preserved; verified in builds & unit suites. |
| **State Tourism Hubs (TN, KL, MH, AP)** | Fully implemented and locally verified (+ Requires staging verification for Steps 23–32) | `src/lib/stateTourism.js`, `src/data/*Destinations.js`, `23`–`32` SQL | 124 destinations, 29 itineraries, curated image attribution, `coming_soon` pricing. |
| **AI Planners & Trail Guides** | Fully implemented and locally verified | Existing AI assistant components & logos | Intact and preserved without modifications. |
| **Admin Control Room RBAC & IAM** | Implemented but not fully tested (Steps 15–19 staging pending) | `src/admin/**`, `supabase/functions/admin-secure-ops/iam.ts`, `15`–`19` SQL | 55 IAM tests pass locally; MFA & step-up enforced fail-closed; staging SQL pending execution. |
| **Booking Enquiry & Customer Google OAuth** | Partially implemented | `src/components/CustomerAuthModal.jsx`, `src/components/BookingModal.jsx`, `src/lib/auth.js` | Google PKCE + email auth exist; `BookingModal` fails 1 `test_site.mjs` check; Google OAuth keys external; CustomerAuthModal lacks inline reset link. |
| **Admin Ticketing, Invoices & PDFs** | Implemented but not fully tested | `TicketBookingManagementView.jsx`, `TicketCreationForm.jsx`, `pdfDocument.js` | Valid PDF bytes + Booking/Invoice IDs + private storage implemented; Steps 33–34 pending staging run. |
| **Customer My Bookings & Cancellations** | Implemented but not fully tested | `src/modules/design_team/pages/MyBookingsPage.jsx`, `33` SQL | Isolated by `user_id`; past dates never auto-completed; refund calculation requires owner policy approval (`CANCELLATION_POLICY.approved = false`). |
| **Collection Monitoring & Admin Verification** | **Partially implemented (Defect Found)** | `src/admin/modules/CollectionMonitoringView.jsx`, `35` SQL | SQL prevents lead self-verification; **UI has scope bug on `exportReconciliationPdf`/`exportRosterPdf` inside access guard** (fixing in Phase 6). |
| **Trek Lead Management & Portal** | **Partially implemented** | `TrekLeadManagementView.jsx`, `TrekLeadPortal.jsx`, `operationsOps.ts`, `35` SQL | Pickup status, No-Show, bus capacity & isolation exist; **missing lead invitation/assignment/change/revocation/expiry email triggers & history view** (fixing in Phase 3/4). |
| **Group Updates & Excel/CSV Import** | Implemented but not fully tested (+ Requires staging verification) | `GroupUpdatesView.jsx`, `spreadsheetImport.js`, `groupTemplates.js` | CSV + binary XLSX parser, formula-injection sanitization, 12 templates, WA invite button & batching verified locally (4/4 ops tests). |
| **Transactional Email System & Password Reset** | **Partially implemented** | `bookingOps.ts`, `operationsOps.ts`, `handler.ts`, `AccountPages.jsx`, `EmailConfigurationView.jsx` | Base transport guards & `email_events` exist; **missing branded HTML templates, password-changed security mail, lead lifecycle emails, exponential retry & bounce/webhook tracking; live dispatch Blocked by external configuration (`SMTP_SECRET` / Google OAuth credentials)**. |
| **Seasonal & Festival Experience Engine** | **Partially implemented** | `themeCatalog.js`, `themeCore.js`, `ThemeHeroLayouts.jsx`, `ThemeIllustrations.jsx`, `ThemeStudioView.jsx`, `37`–`38` SQL | 19 full multi-layout + 25 variants implemented; **Explore/Destination cards (`ExperienceCard`, `DestinationCard`), nav badge, and remaining events need deeper visual differentiation** (Phase 5). Staging Step 37–38 not yet run. |
| **Automated Security & headers** | Partially implemented | `vercel.json`, `scripts/envGuard.mjs`, `scripts/scan_secrets.mjs`, `scripts/test_security.mjs` | Strong CSP (`script-src 'self'`), HSTS, `scan:secrets` 0 blocking; **`npm audit` shows 4 dep vulns, missing SQLi + RLS negative test harness & root resilience wrappers** (Phase 2 & Phase 9). |
| **Online Payment Gateway / WhatsApp API / Google Sheets Live Sync** | Blocked by external configuration + Requires owner approval | `src/lib/integrations.js` | Intentionally disabled (`disabled` / manual honest mode) per owner instruction until credentials & approval exist. |
| **Legal Cancellation Tiers (`chargePercent`)** | Requires owner approval | `src/config/cancellationPolicy.js` | Shows `[CONFIGURABLE FEE]` with `approved = false` until owner sets finalized percentages. |

---

## 3. Master Remediation & Completion Roadmap Applied in Phases 2–10

1. **Phase 2 (Security):** Audit every SQL migration & Edge Function for SQLi/IDOR/SSRF/CORS/headers; fix package vulnerabilities cleanly where compatible without breaking Vite; add a full **SQL Injection & RLS Negative Test Suite (`scripts/test_sqli_and_rls.mjs`)** and generate `docs/enterprise/77_SECURITY_HARDENING_REPORT.md`.
2. **Phase 3 (Email System):** Build shared responsive Branded Email Composer (`supabase/functions/admin-secure-ops/emailTemplates.ts`) generating branded HTML + plain-text emails for all auth, booking, payment, cancellation, refund, group-update, and Trek Lead notifications; wire Password Reset link into `CustomerAuthModal.jsx` + `password_changed` email in `AccountPages.jsx` + client resend cooldown; implement bounded retry & delivery state transitions (`queued`, `sent`, `delivered`, `bounced`, `failed`, `pending_provider_config`) in `admin-secure-ops`.
3. **Phase 4 (Trek Lead Workflow):** Add Edge actions for Trek Lead auth invite (`ops_invite_trek_lead` using short-lived Supabase invite — zero plaintext passwords) and departure assignment/modification/cancellation/departure-update/revocation notifications (`ops_notify_lead_lifecycle`), wire into `TrekLeadManagementView.jsx`, add departure history + assignment cancellation controls, add Assigned Departure History tab into `TrekLeadPortal.jsx`, and author Staging SQL `39_TREK_LEAD_ASSIGNMENT_NOTIFICATIONS_AND_AUDIT.sql` + `40_..._VERIFICATION.sql`.
4. **Phase 5 (Seasonal Engine):** Enhance `ExperienceCard.jsx`, `DestinationCard.jsx`, `MainHeader.jsx`, and `ThemeHeroLayouts.jsx` with dedicated theme cards/ribbons, header seasonal emblem, and richer page transformations for all priority events and remaining 25 variants.
5. **Phase 6 (Fix CollectionMonitoringView & Ops):** Fix `exportReconciliationPdf` & `exportRosterPdf` scoping crash bug in `CollectionMonitoringView.jsx` immediately.
6. **Phase 7 (Fix BookingModal & All Tests):** Fix `BookingModal.jsx` legal acceptance & deterministic client `requestId` per open so `scripts/test_site.mjs` passes **100% (`24/24`)** without weakening any legal check.
7. **Phase 8–10 (Browser QA, Resilience & Handover):** Add `RootErrorBoundary` & correlation IDs in error helpers, test rendered routes/themes/forms across desktop/tablet/mobile, run every test & build script, and publish `docs/enterprise/78_FINAL_SECURITY_AND_FEATURE_COMPLETION_REPORT.md`.
