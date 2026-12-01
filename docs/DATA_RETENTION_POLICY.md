# Data Retention & Erasure Policy

**Policy Version:** `2026-11-26.v1`  
**Status:** Drafted in code & documentation; statutory day/year thresholds marked `[PENDING BUSINESS/LEGAL APPROVAL]`.

## 1. Retention Schedule

| Data Category | Table / Store | Proposed Retention Rule | Deletion / Anonymization Behaviour | Legal Basis / Statutory Exception |
|---|---|---|---|---|
| Customer Account & Profile | `auth.users`, `public.profiles` | Retained while account stays active | PII (`full_name`, `phone`, `date_of_birth`, `avatar_url`) anonymized within 30 days of verified deletion approval | Contract execution & user deletion request |
| Bookings & Coupon Snapshots | `public.bookings`, `public.coupon_redemptions` | `7–8 years` `[PENDING BUSINESS/LEGAL APPROVAL]` | **Retained for accounting/tax & dispute defence**; direct PII minimized after active trip resolution | Tax & Indian accounting compliance |
| Legal Acceptances & Consent Proofs | `public.user_legal_acceptances`, `public.cookie_consent_logs`, `public.guardian_consents` | Account lifetime + `[PENDING LEGAL REVIEW]` audit period | Preserved as immutable evidence that consent was gathered prior to processing | Legal accountability (DPDP / GDPR compliance) |
| Marketing Preferences & Suppression | `public.user_marketing_preferences`, `public.marketing_suppression_list` | Suppression email retained indefinitely as minimal opt-out flag | Prevents accidental future marketing emails after opt-out | Legitimate duty to honour withdrawal |
| Contact & Trip Planning Enquiries | `public.contact_messages`, `public.planning_requests` | `12–24 months` `[PENDING BUSINESS CONFIRMATION]` | Deleted/anonymized earlier on verified request | Enquiry support |
| Browser Preferences (`anth:consent:v1`) | `localStorage` | Persisted locally until user clears storage or policy version updates | Overwritten or cleared via browser controls or consent change | User privacy choice |

## 2. Deletion Workflow Summary
1. User requests account deletion on `/account/privacy` after typing `DELETE MY ACCOUNT`.
2. Request enters `public.privacy_requests` with `status = 'submitted'`.
3. Admin reviews active bookings / pending disputes in `PrivacyComplianceView.jsx`, updates status (`under_review` -> `processing` -> `completed` or `rejected` with mandatory reason), and executes Auth/PII cleanup outside automated destructive cascades on financial records.
