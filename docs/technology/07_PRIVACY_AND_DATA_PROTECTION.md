# 07 — Privacy and Data Protection

**Date:** 2026-12-22 · **Regulatory Reference:** India Digital Personal Data Protection Act, 2023 (DPDP Act) — *technical alignment only; legal compliance requires qualified legal counsel review.*

## 1. Personal Data Inventory & Controls

| Data Category | Storage Location | Access Control | Minimisation / Safeguard |
| --- | --- | --- | --- |
| Account profile (name, email, phone) | `auth.users`, `profiles` | Self `auth.uid()` + authorized admin | No PII in URLs, consoles, or Sentry design |
| Booking enquiries, travellers, emergency contacts | `bookings`, `booking_enquiries`, `booking_participants` | Owner `user_id` + MFA booking admin | Structured fields (`106`) instead of cramming consent into `special_requests` |
| Payment refs & invoices | `booking_payments`, `invoices`, `refunds` | Owner `booking_id` + finance/admin | Zero raw card/UPI numbers stored; PDF omissions explicitly disclosed |
| WhatsApp / Email consents & suppressions | `whatsapp_consents`, `marketing_suppression_list`, `user_marketing_preferences`, `communication_preferences`, `legal_acceptances` | Service/RPC governed; write-once legal logs | Unchecked opt-ins by default; DB-sourced `is_marketing` |
| Uploaded photos / ops evidence | Private buckets `review-photos`, `ops-evidence`, `booking-documents` | Signed URLs + scoped Storage RLS (`102`, `103`) | Magic-byte checks, 5 MB cap, 2-segment author prefix (`uploadToPath`) |
| Reviews & certificate display names | `testimonials`, `trek_certificates` | Public published fields only; private email locked | `internal_moderation_notes` hidden post-`03_PROD`; `verify_trek_certificate` exposes validity only |

## 2. Privacy Fixes Completed Locally

- **Variant WhatsApp consent persistence (`GAP-H01`):** `src/lib/bookingService.js` + Staging SQL `106` persist channel/phone/consents via `customer_set_enquiry_contact_channel` and log `whatsapp_consents` (honest `contactSaved: structured`).
- **Unified campaign suppression (`GAP-H02`):** `operationsOps.ts` checks `marketing_suppression_list`, `user_marketing_preferences`, and `communication_preferences`, ignoring caller `body.is_marketing`.
- **Safe data export (`PrivacyDashboardPage.jsx`):** Added `try/catch` and `3000ms` delayed `URL.revokeObjectURL()` so customer downloads do not abort.
- **Unsubscribe reliability (`UnsubscribePage.jsx`):** Async `user.email` hydration + sanitized error messages.
- **Error redaction:** Removed raw DB/SMTP messages across `CertificateVerifyPage.jsx`, `UnsubscribePage.jsx`, `bookingOps.ts`, and `operationsOps.ts`.

## 3. Legal Items Requiring Qualified Counsel & Owner Sign-Off

> [!WARNING]
> **Do not treat these technical controls as legal certification.** The following items require owner and qualified legal counsel confirmation before publication:
- `src/config/complianceConfig.js` still carries `approvedForPublication: false` and `[PENDING BUSINESS CONFIRMATION]` placeholders (legal entity, CIN/GST, physical address, Grievance Officer).
- DPDP notice language, retention schedules (`docs/DATA_RETENTION_POLICY.md`), Data Processing Agreements (`docs/DATA_PROCESSING_AGREEMENTS.md`), Subprocessor Register (`docs/SUBPROCESSOR_REGISTER.md`), minor/guardian verification process, and statutory breach-notification timelines.
- Decision A/D on admin reviewer-email read access (`aal2` vs column lock) and interim staff guidance against storing sensitive notes in `internal_moderation_notes`.
- Moving `recordLegalAcceptances()` into an atomic booking submission RPC (currently runs pre-submit to preserve `test:site` contract).
