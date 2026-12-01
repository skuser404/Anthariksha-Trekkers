# Anthariksha Trekkers — Production Readiness Checklist

**Updated:** 2026-11-26  
**Deployment Guard:** Code/SQL remediations are complete in the working tree; live production database execution, Edge deployment, and git push await explicit owner approval.

---

## Completed in Code & Migrations (Verified Locally)

- [x] **P0-1 (Migration Isolation & Guards):** Removed `fn_attendance_audit()` permission change from Stage 6 (`0` unrelated clinical references remain); added `fn_publish_requests_guard()` server trigger preventing `requires_dual_approval` / `status` spoofing; added `aal2` MFA enforcement inside `open_privileged_session()` + `validate_privileged_session()` + `revoke_privileged_session()`.
- [x] **P0-2 (Real Approval & Revision Write-Back):** Added whitelisted `fn_apply_revision_payload()` executed inside `approve_publish_request()` and `restore_content_revision()`; wired [`RevisionsApprovalsView.jsx`](../../src/admin/modules/RevisionsApprovalsView.jsx) `rollbackRevision()` to invoke `restore_content_revision`.
- [x] **P1-1 (Public CMS, Theme & Legal Wiring):** Wired [`HomePage.jsx`](../../src/modules/design_team/pages/HomePage.jsx) to `visual_pages.sections`, mapped `tailwind.config.js` / `index.css` / `theme.js` to `--anth-*` CSS custom properties, connected `AnnouncementBanner.jsx` to theme `banner_message`, and wired [`LegalDocumentLayout.jsx`](../../src/modules/legal/LegalDocumentLayout.jsx) to published `terms_documents` via `<Markdown>`.
- [x] **P1-2 (Live Email & Backup Transport Code):** Implemented Resend HTTPS + STARTTLS/TLS `nodemailer` dispatch, suppression/consent gates, rate limiting, `email_delivery_logs` inserts, and WebCrypto AES-256-GCM encrypted backup manifest generation in [`supabase/functions/admin-secure-ops/index.ts`](../../supabase/functions/admin-secure-ops/index.ts) with Admin UI controls in [`EmailSmtpView.jsx`](../../src/admin/modules/EmailSmtpView.jsx) and [`CloudAndBackupView.jsx`](../../src/admin/modules/CloudAndBackupView.jsx).
- [x] **P2-1 (Provider Abstraction Cleanup):** Migrated [`src/admin/editors/_shared.jsx`](../../src/admin/editors/_shared.jsx), all 11 legacy editor files in `src/admin/editors/`, [`src/lib/treks.js`](../../src/lib/treks.js), and [`src/lib/catalog.js`](../../src/lib/catalog.js) to [`platformClient`](../../src/services/platform/platformClient.js).
- [x] **Build & Runtime Checks:** `npm run build` (`0` errors, `0` `.map` files) + headless Edge checks across `/`, `/experiences`, `/privacy-policy`, `/terms-and-conditions`, and `/control-room` (`0` console/page errors, `0px` desktop/mobile overflow).

---

## Remaining Owner Approvals & Live Production Actions

- [ ] **Owner Action 1 — Execute SQL Migrations in Strict Order (`nyeuhreixmpajemmhhwb`):**
  1. Take manual database backup (`pg_dump`).
  2. Apply Stage 3 -> Stage 4 -> Stage 5 -> Stage 6.
  3. Seed/sync `treks` catalog rows and approve existing `testimonials` if desired (Stage 5 moderation defaults pre-existing rows to `'pending'`).
- [ ] **Owner Action 2 — Deploy Edge Function & Set Server Secrets:**
  1. Deploy `supabase functions deploy admin-secure-ops`.
  2. Configure `SMTP_SECRET` (Resend API key or SMTP password) and `BACKUP_ENCRYPTION_KEY` (16+ chars) via Supabase Edge Secrets.
  3. Test live transactional email via `"Send Live Test Email"` inside `/control-room` -> Email & SMTP.
- [ ] **Owner Action 3 — Supabase Auth Hardening & Google OAuth Branding:**
  1. Enable **Leaked Password Protection** (`HaveIBeenPwned`) in Supabase Auth settings (currently `WARN` in security advisors).
  2. Enroll primary admin TOTP MFA + verify recovery method, then set `MFA_REQUIRED = true` in [`src/admin/AdminRouter.jsx`](../../src/admin/AdminRouter.jsx).
  3. Complete Google OAuth consent screen (`Anthariksha Trekkers`, logo, Privacy/Terms URLs) + redirect URLs (`https://auth.../auth/v1/callback`); upgrade to Pro + Custom Domains if custom auth hostname (`auth.antharikshatrekkers.com`) is required.
- [ ] **Owner Action 4 — Business Identity Sign-Off & Authenticated Admin E2E Verification:**
  1. Fill `[PENDING BUSINESS CONFIRMATION]` entries in [`src/config/complianceConfig.js`](../../src/config/complianceConfig.js) (or publish final legal markdown in Admin Terms Editor).
  2. After Stage 3–6 SQL is live, run authenticated E2E admin verification (publish draft -> dual approval reject self-approve -> rollback across logout/login -> coupon booking checkout -> live SMTP email send).
- [ ] **Owner Action 5 — Automated Off-Site Disaster Recovery (Ops):**
  - Schedule external encrypted `pg_dump` -> S3/GCS + periodic restore drill (since Supabase Free tier has no PITR).
