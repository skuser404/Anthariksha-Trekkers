# 47 — Production Deployment Checklist (`OWNER APPROVAL REQUIRED`)

**Production Project:** `nyeuhreixmpajemmhhwb` (`https://antharikshatrekkers.com/`)  
**Current Rule:** **DO NOT deploy or run Staging SQL scripts against Production until every gate below is marked `PASS` / approved by the owner.**

---

## 1. Code, Git & Build Gates
- [ ] **Manual Browser QA (`45_FINAL_END_TO_END_QA_REPORT.md`):** Complete Desktop (`1280×800`), Tablet (`768×1024`), and Mobile (`375×812`) visual checks on `http://127.0.0.1:4173/`.
- [ ] **Review Working Tree & Commit to Review Branch:** Commit intended changes cleanly (excluding any stray local temp files), confirm `git status` clean, run `npm.cmd run scan:secrets` (`0` blocking) and `npm.cmd run build:production`.
- [ ] **Verify Environment Variables on Vercel:** Confirm Production builds set `VITE_APP_ENV=production` pointing ONLY to `nyeuhreixmpajemmhhwb`, and Preview/Staging builds point ONLY to `uygidabjpzbcmmgwnrku`.

## 2. Database Reconciliation Gates (Production Supabase)
- [ ] **Backup Snapshot First:** Take a manual Supabase backup/PITR checkpoint before any DDL on `nyeuhreixmpajemmhhwb`.
- [ ] **Separate Production SQL Package:** Do **NOT** copy-paste Staging scripts blindly — Production diverged at Step `41` (`docs/completion/PRODUCTION_DEPLOYMENT_READINESS_REPORT.md`). Prepare and review the exact Production reconciliation SQL diff separately.
- [ ] **Verify `notify pgrst, 'reload schema';`** after every DDL deployment.
- [ ] **Verify `S00`-equivalent status checks:** Confirm `treks >= 28`, priority treks open (`gokarna`, `kudremukh`, `netravati`), `online_payments_enabled = false`, and `whatsapp_api_enabled = false`.

## 3. Edge Functions & Server Secrets Gates
- [ ] **Fix `F-SEC-02` (`CORS` allowlist):** Update `admin-secure-ops/handler.ts` to enforce `ALLOWED_ORIGINS` before Production deploy.
- [ ] **Fix `F-SEC-01` (Step-Up on Google OAuth):** Wire step-up MFA on `ops_save_google_integration` before enabling Workspace OAuth.
- [ ] **Deploy Edge Functions:** Deploy `admin-secure-ops` (with the `F-INT-01` `authz.ts` fix), plus `payment-gateway` and `whatsapp-messaging` *(kept disabled until contracts/templates approved)*.
- [ ] **Configure Secrets in Supabase Vault / Edge Secrets (never in frontend `VITE_*`):**
  - `ALLOWED_ORIGINS=https://antharikshatrekkers.com`
  - `SMTP_SECRET`, `APPROVED_SMTP_HOSTS` *(when activating outbound email)*
  - `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_REFRESH_TOKEN` *(when activating Workspace Gmail/Drive)*
  - Keep `PAYMENTS_ENABLED=false` and `RAZORPAY_*` unset until merchant sign-off.
  - Keep WhatsApp Cloud API secrets unset until Meta templates are approved.

## 4. Legal, Content & Business Sign-Off Gates
- [ ] **Legal Entity & Policy Flags (`31_TERMS_CANCELLATION_REFUND_POLICY_DRAFT.md`):**
  - Confirm Thrillophilia structural baseline status and complete Indian legal counsel review.
  - Fill `[PENDING BUSINESS CONFIRMATION]` entity name, CIN/Udyam/GSTIN, registered address, official support/privacy/grievance emails, Grievance Officer name, and all 5 cancellation percentages (`gt7`, `4to7`, `2to3`, `lt48h`, `noshow`).
  - Only then flip `approvedForPublication: true` (`complianceConfig.js`) and `approved: true` (`cancellationPolicy.js`).
- [ ] **Campaign & Pricing Verification:** Confirm NY27 dates/prices/transports in Admin Campaign Manager before publishing.

## 5. Post-Deployment Smoke Checks & Rollback Plan
- [ ] Verify HTTPS, security headers (`CSP`, `HSTS`, `X-Robots-Tag: noindex`, `Cache-Control: no-store` on `/control-room` and `/trek-lead`), and `/sitemap.xml` returning `250` canonical URLs.
- [ ] Test isolated customer sign-up/login, trek modal open/close without reload, `/review` submission (`#XXXXXX` masked confirmation), and MFA-gated `/control-room` login.
- [ ] **Rollback:** Vercel instant rollback to previous deployment + reverse DB rollback scripts (`101R → 100R → 99R → 98R` for new tables on Staging; PITR snapshot restore for Production).
