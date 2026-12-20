# 21 — Certificate Automation & Batch Workflow Report

**Date:** 2026-12-20  
**Scope:** Dedicated Certificate Batch Management UI (`CertificateManagementView.jsx`), idempotent candidate staging (`src/lib/certificateBatch.js`), MFA Step-Up Admin batch approval gate prior to bulk emailing (`101_CERTIFICATE_BATCH_WORKFLOW.sql`, `operationsOps.ts`), participant spelling verification, and Colab `.xlsx`/`.csv` exports.

---

## 1. Architecture & Integration with Existing Step `92` & `96` Systems

Reuses `public.trek_certificates`, `admin_issue_trek_certificate`, `admin_revoke_trek_certificate`, `admin_export_certificate_reviews`, and `generateCompletionCertificatePdf` seamlessly rather than introducing a duplicate certificate generator:

- **Idempotent Batch Staging (`buildCertificateBatchCandidates`):**
  - Pulls eligible participants from `bookings` (`status = 'completed'`) and review-verified certificate opt-ins (`admin_export_certificate_reviews`), deduplicates on normalized email/participant per trek, and marks already-issued participants as `skipped_duplicate`.
- **Mandatory Batch Approval Gate (`assertBatchCanDispatch` & `admin_approve_certificate_batch`):**
  - Newly saved batches enter `ready_for_approval` with all emails parked in `pending_approval`.
  - Bulk email dispatch (`ops_send_certificate_batch_emails`) is blocked both in UI and server-side in `operationsOps.ts` (`403`) until an authorized admin invokes `admin_approve_certificate_batch` after Authenticator MFA Step-Up (`admin_session_valid()`).
- **Participant Verification & Revocation:**
  - Dedicated tab for auditing participant display names (`normalizeCertificateName`), issuing individual Step `92` certificate references (`AT-CERT-...`), previewing/downloading completion PDFs, and revoking certificates with logged reasons.
- **Colab Automation Exports (`buildColabCertificateWorkbook`):**
  - Generates formula-injection-sanitized `.xlsx` and `.csv` sheets containing `Certificate Ref`, `Participant Name`, `Recipient Email`, `Trek ID`, `Trek Name`, `Trek Date`, `Batch Code`, and public `/verify-certificate?ref=...` links.

---

## 2. Staging Database Package (Pending Manual Owner Execution)

- `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/101_CERTIFICATE_BATCH_WORKFLOW.sql`
- `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/101V_CERTIFICATE_BATCH_WORKFLOW_VERIFICATION.sql`
- `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/101R_CERTIFICATE_BATCH_WORKFLOW_ROLLBACK.sql`

---

## 3. Verification Results

- `node scripts/test_phase7_certificate_batches.mjs`: `6 passed, 0 failed`.
- `node scripts/test_ny27_variants_certificates_batches.mjs`: `9 passed, 0 failed`.
- `node scripts/test_review_moderation.mjs`: `14 passed, 0 failed, 1 skipped` (`PGlite` DB simulation skipped in unit runner).
- `node scripts/test_enterprise_review_system.mjs`: `6 passed, 0 failed`.
- `npm.cmd run build:staging`: Clean staging compilation (`2162` modules transformed, `250` prerendered routes, `250` sitemap URLs).
