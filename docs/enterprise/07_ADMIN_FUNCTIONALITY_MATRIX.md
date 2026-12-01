# Enterprise Admin Control Centre — Functionality & Readiness Matrix

**Updated:** 2026-11-26  
**Evaluation Taxonomy:**
- **A (UI):** Screen/form/components rendered in `src/admin/`
- **B (FE):** Client-side interaction/validation implemented & build-clean
- **C (BE):** Backend queries/RPC/Edge Function wired cleanly
- **D (DB Verified):** Actually executed against live DB (`nyeuhreixmpajemmhhwb`)
- **E (Sec Verified):** Backend authorization, RLS, & bypass protections verified/coded
- **F (Prod Ready):** Complete end-to-end (UI -> DB/Edge -> Public effect -> Tested)

| Admin Module | A. UI | B. FE | C. BE Wired | D. DB / Edge Live | E. Sec Status | F. Current State | Evidence & Exact Status |
|---|:---:|:---:|:---:|:---:|:---:|---|---|
| **Auth Gate (`AdminRouter`, `Login`, `MFA`)** | Yes | Yes | Yes | Partial (`profiles` live) | `MFA_REQUIRED=false` (safety guard) | **Awaiting MFA Enroll** | Renders `/control-room`; flip `MFA_REQUIRED=true` in `AdminRouter.jsx` only after admin TOTP enrollment (`open_privileged_session` already rejects `aal1` when MFA factor exists). |
| **Overview & Live Stats (`Dashboard`)** | Yes | Yes | Yes | Partial (`treks` 0 rows) | Yes (`is_admin()` live) | **Ready** | Realtime counters query live tables safely. |
| **Core Editors (`Price`, `Itinerary`, `Images`, `Gallery`, `Guidelines`, `Terms`, `Social`, `Announcements`, `Categories`, `Planning`, `Messages`)** | Yes | Yes | Yes (`platformClient`) | **Not Tested Auth** | Yes (RLS `is_admin()` live) | **Ready (`platformClient`)** | **Remediated:** `_shared.jsx` + all 11 editors in `src/admin/editors/` + `treks.js` + `catalog.js` migrated away from direct `supabase` client calls to `platformClient`. |
| **Privacy & Compliance (`PrivacyComplianceView`)** | Yes | Yes | Yes (`Stage 4`) | **Pending SQL** | Drafted RLS | **Blocked on Stage 4 SQL** | Code matches `Stage 4` `privacy_requests` schema cleanly. |
| **Visual Page Builder (`VisualPageBuilderView`)** | Yes | Yes | Yes (`Stage 6`) | **Pending SQL** | `fn_publish_requests_guard` added | **Code Complete / Pending SQL** | **Remediated:** `HomePage.jsx` dynamically consumes `visual_pages.sections` visibility/order with fallback. |
| **Website CMS Hub (`UnifiedCmsManagerView`)** | Yes | Yes | Yes (`Stage 5/6`) | **Pending SQL** | Dual approval server-guarded | **Code Complete / Pending SQL** | **Remediated:** `LegalDocumentLayout.jsx` renders published `terms_documents` via `<Markdown>`. |
| **Theme Studio (`ThemeStudioView`)** | Yes | Yes | Yes (`Stage 6`) | **Pending SQL** | CSS/File Sanitizer + Dual Approval | **Code Complete / Pending SQL** | **Remediated:** `--anth-*` vars wired into `tailwind.config.js` + `index.css` + `theme.js`; `AnnouncementBanner.jsx` displays active theme `banner_message`. |
| **Revisions & Approvals (`RevisionsApprovalsView`)** | Yes | Yes | Yes (`Stage 6` RPCs) | **Pending SQL** | Allowlisted SQL write-back + Step-Up | **Code Complete / Pending SQL** | **Remediated:** `approve_publish_request()` and `restore_content_revision()` execute transactional write-back via `fn_apply_revision_payload` (no client table bypass). |
| **Media Library (`MediaLibraryView`)** | Yes | Yes | Yes (`platformClient.storage`) | **Not Tested Auth** | Bucket 5MB + MIME policies | **Ready for Auth Test** | Storage buckets live on `nyeuhreixmpajemmhhwb`. |
| **Security Centre & RBAC (`SecurityOperationsView`)** | Yes | Yes | Yes (`Stage 6`) | **Pending SQL** | AAL2 + server revoke wired | **Code Complete / Pending SQL** | **Remediated:** `clearPrivilegedSession()` invokes `revoke_privileged_session()`, `open_privileged_session()` checks MFA `aal2`. |
| **Email & SMTP (`EmailSmtpView`)** | Yes | Yes | Yes (`admin-secure-ops`) | **Pending Edge Deploy** | AAL2 + rate limit + consent gate | **Implemented / Pending Deploy** | **Remediated:** Resend API + STARTTLS/TLS `nodemailer` dispatch + `email_delivery_logs` + live test button; unexecuted without deploy & `SMTP_SECRET`. |
| **Cloud Migration (`CloudAndBackupView`)** | Yes | Yes | Dry-Run Telemetry | Partial (`treks` ping ok) | Step-Up gated | **Dry-Run Only** | AWS/GCP/Azure targets require external HTTPS BFF deployment (`VITE_PLATFORM_API_BASE_URL`). |
| **Backup & Recovery (`CloudAndBackupView`)** | Yes | Yes | JSON + Edge AES-256-GCM | **Pending Edge & SQL** | Step-Up + WebCrypto AES-256-GCM | **Implemented / Pending Deploy** | Added `generate_encrypted_backup_manifest` Edge action (`BACKUP_ENCRYPTION_KEY`); automated restore pipeline remains manual/planned. |
| **Customers / Coupons / Finance (`BusinessFinanceView`)** | Yes | Yes | Yes (`Stage 3`) | **Pending SQL** | Server paise RPC (`Stage 3`) | **Blocked on Stage 3 SQL** | Coupon calculation & finance ledger await Stage 3 execution. |
