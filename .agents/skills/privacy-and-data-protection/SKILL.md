---
name: privacy-and-data-protection
description: >-
  Use this skill when auditing or implementing personal data handling, DPDP Act
  consent flows, WhatsApp/email opt-outs, customer privacy dashboards, data
  exports, retention policies, or PII minimisation in Anthariksha Trekkers.
---

# Privacy & Data Protection

## Purpose
Ensure Anthariksha Trekkers minimises PII collection, honours explicit DPDP-aligned consents and suppression lists, protects private files, and marks legal questions clearly for qualified counsel.

## When to Activate
- Touching `src/lib/consent.js`, `src/lib/privacy.js`, `src/lib/bookingService.js`, `src/config/complianceConfig.js`, `PrivacyDashboardPage.jsx`, `UnsubscribePage.jsx`, `operationsOps.ts` campaign suppression, or retention/data-export code.

## Required Inspection Steps
1. Read `src/config/complianceConfig.js`, `docs/DATA_RETENTION_POLICY.md`, `docs/SUBPROCESSOR_REGISTER.md`, and `docs/LEGAL_REVIEW_CHECKLIST.md`.
2. Trace consent capture on both standard and variant booking flows (`customer_submit_booking_enquiry_variant` → `customer_set_enquiry_contact_channel`).
3. Verify suppression checks across `marketing_suppression_list`, `user_marketing_preferences`, and `communication_preferences`.

## Engineering Standards
- Never pre-tick optional marketing or WhatsApp consent checkboxes.
- Never claim `contactSaved: true` unless the structured RPC persisted channel & consent server-side.
- Source `is_marketing` from the database campaign row (never from caller request body).
- Keep error logs, URL query strings, Sentry payloads, and browser consoles free of customer emails, phones, names, or tokens.

## Security Requirements
- Protect private customer files (`review-photos`, `ops-evidence`, `booking-documents`) behind private buckets and RLS.
- Never fabricate entity names, CIN/GST numbers, physical addresses, or Grievance Officer details — keep `approvedForPublication: false` until owner/counsel confirms.
- Flag statutory/DPDP interpretation questions for qualified legal counsel.

## Validation Procedures
1. `npm.cmd run test:hardening`
2. `node scripts/test_consolidated_remediation.mjs`
3. `node scripts/test_tech_completion_fixes.mjs`
4. Verify `106` PGlite consent logging tests (`sim_105_106.mjs`).

## Common Failure Patterns
- Variant booking silently dropping WhatsApp consent while showing success.
- Campaign worker trusting caller `body.is_marketing` or checking only one suppression table.
- Calling `URL.revokeObjectURL()` synchronously during data-export download (`PrivacyDashboardPage.jsx`).

## Acceptance Criteria
- Explicit consent capture, withdrawal, export, and suppression work accurately server-side.
- Zero PII exposed publicly or logged unnecessarily; legal placeholders remain flagged until counsel sign-off.

## References to Official Documentation
- Digital Personal Data Protection Act, 2023 (India): https://www.meity.gov.in/data-protection-framework
- OWASP Privacy Risks / Logging Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html
