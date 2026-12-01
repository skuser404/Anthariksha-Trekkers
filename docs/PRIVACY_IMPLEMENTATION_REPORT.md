# Privacy, Legal, Consent & Data Protection Implementation Report

**Project:** Anthariksha Trekkers  
**Date:** 2026-11-26  
**Target Supabase Project:** `nyeuhreixmpajemmhhwb`

---

## 1. Architecture Summary

1. **Centralized Business & Policy Config ([`src/config/complianceConfig.js`](../src/config/complianceConfig.js)):**
   - Stores version constants (`POLICY_VERSIONS`), verified subprocessor inventory, SDK audit matrix, and retention schedules.
   - Explicitly flags unconfirmed business metadata with `[PENDING BUSINESS CONFIRMATION]` (legal entity name, CIN/Udyam/GSTIN, registered office street address, privacy email, Grievance Officer name). Zero fabricated details exist in source code or UI.
2. **Six Public Legal Routes ([`src/modules/legal/LegalPages.jsx`](../src/modules/legal/LegalPages.jsx) & [`LegalDocumentLayout.jsx`](../src/modules/legal/LegalDocumentLayout.jsx)):**
   - `/privacy-policy`
   - `/terms-and-conditions`
   - `/refund-policy`
   - `/cookie-policy`
   - `/data-protection`
   - `/subprocessors`
   - Features interactive table of contents, version badges, print/save-to-PDF action, cross-links, and footer links inside [`MainFooter.jsx`](../src/modules/design_team/footer/MainFooter.jsx).
3. **Cookie Consent & Real Script/Embed Blocking ([`src/lib/consent.js`](../src/lib/consent.js), [`src/components/CookieConsent.jsx`](../src/components/CookieConsent.jsx), [`src/components/ContactSection.jsx`](../src/components/ContactSection.jsx)):**
   - Persists versioned preferences in `localStorage` (`anth:consent:v1`).
   - Re-prompts automatically if `POLICY_VERSIONS.cookies` changes.
   - Equally prominent `Accept All`, `Reject Optional`, and `Customize Preferences` controls, plus persistent Footer & Privacy Dashboard `Cookie Settings` triggers.
   - **Verified Live Blocking:** The Google Maps `<iframe>` on `/contact` is omitted from DOM completely until `hasFunctional === true`, displaying a privacy guard card with an `"Enable Map Embed"` button and direct directions link instead.
4. **Signup Legal Acceptance, Age Gate & Optional Marketing ([`src/modules/design_team/pages/AccountPages.jsx`](../src/modules/design_team/pages/AccountPages.jsx), [`src/lib/auth.js`](../src/lib/auth.js)):**
   - Registration requires unchecked Terms & Conditions + Privacy Policy consent before email sign-up or Google sign-up proceeds.
   - Age eligibility selector blocks online self-registration for under-18 users cleanly without collecting government IDs, directing adults/parents to the verifiable guardian workflow.
   - Four separate **unchecked** communication toggles (`promotional_emails`, `trekking_offers`, `travel_updates`, `newsletters`).
   - Queued consent records flush reliably via `flushPendingRegistrationConsent(user)` in `useSession()` after signup/email verification/OAuth login.
5. **Newsletter Opt-in & Unsubscribe Page ([`HomepageSections.jsx`](../src/modules/design_team/home/HomepageSections.jsx), [`UnsubscribePage.jsx`](../src/modules/design_team/pages/UnsubscribePage.jsx)):**
   - Newsletter form enforces an unchecked consent checkbox linking Privacy Policy and `/unsubscribe`.
   - `/unsubscribe` calls `unsubscribe_marketing_email` RPC to add a minimal record to `marketing_suppression_list` and disable all marketing flags.
6. **Customer Privacy & Data Dashboard (`/account/privacy`, [`PrivacyDashboardPage.jsx`](../src/modules/design_team/pages/PrivacyDashboardPage.jsx)):**
   - Machine-readable JSON download (`Download My Data`), consent/legal history view, communication toggles, cookie withdraw/customize, verifiable guardian authorization form, general Data Subject Requests (`export`, `correction`, `grievance`, `consent_withdrawal`, `guardian_withdrawal`), two-step confirmed Account Deletion request (`DELETE MY ACCOUNT`) with legal retention explanations, and request status tracker.
7. **Admin Privacy & Compliance Panel ([`src/admin/editors/PrivacyComplianceView.jsx`](../src/admin/editors/PrivacyComplianceView.jsx) in [`src/admin/Dashboard.jsx`](../src/admin/Dashboard.jsx)):**
   - Isolated dark-themed admin card covering Privacy Requests status updates (requiring a mandatory reason when marking `rejected`), Consent & Marketing metrics, Guardian Consent verifications, SDK & Subprocessor audit, and Policy/Retention reference.
8. **Stage 4 Additive Migration ([`supabase/migrations/20261126_stage4_privacy_consent_compliance.sql`](../supabase/migrations/20261126_stage4_privacy_consent_compliance.sql)):**
   - Creates `user_legal_acceptances`, `user_marketing_preferences`, `marketing_suppression_list`, `cookie_consent_logs`, `guardian_consents`, `privacy_requests`, `compliance_settings`, `unsubscribe_marketing_email()`, and `export_my_data()` with strict RLS policies.
