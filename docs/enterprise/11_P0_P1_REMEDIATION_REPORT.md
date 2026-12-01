# P0/P1 Security Remediation & Live Functionality Completion Report

**Report Date:** 2026-11-26  
**Repository:** `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Supabase Target Reference:** `nyeuhreixmpajemmhhwb` (unchanged; zero production SQL migrations, Edge deployments, or git pushes executed without approval)

---

## Executive Summary of Priority Remediations

| Priority | Remediation Scope | Implementation Status | Live Cloud Status |
|---|---|---|---|
| **Priority 1** | Database Migration Safety, `fn_attendance_audit` Removal, Dual-Approval Server Trigger, Privileged `aal2` MFA Gate | **Implemented & Verified in SQL** | **Pending Owner SQL Approval** |
| **Priority 2** | Real Transactional Revision Restore & Approval Payload Write-Back | **Implemented in SQL + Admin UI** | **Pending Stage 6 SQL** |
| **Priority 3** | Public CMS Wiring (`HomePage`, Theme CSS Variables, `AnnouncementBanner`, Legal Pages) | **Implemented & Browser-Verified** | **Fallbacks Live; CMS Overrides Live After SQL** |
| **Priority 4** | Server-Side SMTP / Resend Dispatch + Consent Gate + Delivery Logs | **Implemented in Edge & UI** | **Pending Edge Deploy & `SMTP_SECRET`** |
| **Priority 5** | Supabase Auth Protections, Privileged Session Revocation, MFA Safe Rollout | **Client + SQL Hardened** | **Owner Toggle Required (`HaveIBeenPwned` & TOTP)** |
| **Priority 6** | Cloud Provider Abstraction (`platformClient` migration across editors & catalog) | **Implemented & Build-Verified** | **Supabase Active; AWS/GCP/Azure Require BFF** |
| **Priority 7** | Encrypted Server-Side Backup Manifest (`AES-256-GCM` + `SHA-256`) & DR Plan | **Implemented in Edge & UI** | **Pending Edge Deploy & `BACKUP_ENCRYPTION_KEY`** |

---

## Detailed Remediation Log

### Priority 1 — Database Migration Safety & Unrelated App Isolation

- **Original problem:**
  1. Stage 6 migration (`line 15`) executed `revoke all on function public.fn_attendance_audit() from public, anon, authenticated;`, modifying an object belonging to an unrelated clinical rotation/attendance application.
  2. `public.publish_requests` trusted client-supplied `requires_dual_approval` and `status` fields, permitting direct REST spoofing of dual-approval bypasses.
  3. `open_privileged_session()` recorded `v_aal` without verifying MFA (`aal2`) when an administrator had active TOTP factors.
- **Files changed:**
  - `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql`
  - `src/admin/adminSessionContext.jsx`
- **Database changes proposed (`not yet executed remotely`):**
  1. Removed all references to `public.fn_attendance_audit()`; preserved only `revoke all on function public.handle_new_user() from public, anon, authenticated;` (`on_auth_user_created` trigger intact).
  2. Added `public.fn_publish_requests_guard()` (`BEFORE INSERT OR UPDATE` trigger) enforcing server-computed `requires_dual_approval`, forcing `submitted_by := auth.uid()` and initial `status := 'pending_approval'`, and blocking direct REST status mutations unless running inside `approve_publish_request()` (`current_setting('anth.internal_rpc', true) = 'on'`).
  3. Hardened `public.open_privileged_session(p_scope)` to inspect `auth.mfa_factors` and raise `42501` unless `aal = 'aal2'` whenever a verified factor exists; added `public.validate_privileged_session()` and `public.revoke_privileged_session()`.
- **Actual implementation:** SQL functions/triggers updated cleanly in `20261126_stage6_enterprise_admin_control_centre.sql`, and `clearPrivilegedSession()` in `src/admin/adminSessionContext.jsx` calls `platformClient.repository.rpc('revoke_privileged_session')`.
- **Test performed:** Programmatic Node regex/syntax scan across all 4 migrations (`Stages 3–6`), plus live PostgREST negative probes (`scratch/probe_rls.mjs`).
- **Test result:** Verified `hasFnAttendance: false` across Stages 3–6, `hasCreateTableNoIf: false` across Stages 3–6, and `hasDualTrigger: true`, `hasMfaCheck: true` in Stage 6. Live probes confirm anon `POST treks` -> `401`, `GET audit_log` -> `200 []`, `POST rpc/fn_attendance_audit` -> `404 PGRST202`, `POST rpc/approve_publish_request` -> `404 PGRST202` (Stage 6 awaiting deployment).
- **Remaining limitations:** Trigger rejection behavior (`POST publish_requests` w/ spoofed `requires_dual_approval: false`) is verified in SQL logic only and cannot be tested live until Stage 6 is approved and executed on `nyeuhreixmpajemmhhwb`.

---

### Priority 2 — Real Revision Restore & Approval Payload Write-Back

- **Original problem:** `approve_publish_request()` marked `publish_requests.status = 'published'` without copying approved snapshots to live entity tables, and `rollbackRevision()` in `RevisionsApprovalsView.jsx` only appended an audit/revision log row instead of restoring live table rows.
- **Files changed:**
  - `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql`
  - `src/admin/modules/RevisionsApprovalsView.jsx`
- **Database changes proposed (`not yet executed remotely`):**
  1. Added non-dynamic allowlisted `public.fn_apply_revision_payload(p_entity_type, p_entity_id, p_payload)` (`SECURITY DEFINER`, revoked from `public, anon, authenticated`) supporting explicit `CASE` branches ONLY for `'visual_page'`, `'site_settings'`, `'site_theme'`, and `'treks'`.
  2. Upgraded `public.approve_publish_request(p_request_id, p_decision, p_note)` to execute `fn_apply_revision_payload()` transactionally upon `'published'` decision and reject self-approval (`submitted_by = v_uid`) on dual-approval changes.
  3. Added `public.restore_content_revision(p_revision_id uuid)` verifying admin RBAC and active non-revoked `privileged_sessions` row, applying the revision snapshot via `fn_apply_revision_payload()`, creating a restore revision entry, and recording an `audit_log` entry.
- **Actual implementation:** `rollbackRevision()` in `RevisionsApprovalsView.jsx` now enforces Step-Up Auth and invokes `platformClient.repository.rpc('restore_content_revision', { p_revision_id: rev.id })`.
- **Test performed:** SQL static verification + `npm run build` Rollup bundle check.
- **Test result:** Passed (`hasAllowlist: true`, `hasRestoreRpc: true`, `npm run build` exited `0`).
- **Remaining limitations:** Cross-session logout -> login live restore test cannot run until Stage 6 SQL is deployed. Unsupported custom entity types outside the 4-table allowlist (`visual_page`, `site_settings`, `site_theme`, `treks`) raise an explicit PostgreSQL exception (`Unsupported entity_type`).

---

### Priority 3 — Public Website CMS & Theme Wiring + Route Coverage Matrix

- **Original problem:** `HomePage.jsx` rendered a hardcoded section sequence ignoring `visual_pages`; Tailwind mapped brand tokens to static hex values instead of `--anth-*` theme CSS variables; `ThemeProvider` did not emit `banner_message` into `AnnouncementBanner.jsx`; public legal routes did not render published Admin edits from `terms_documents`.
- **Files changed:**
  - `src/lib/cms.js`
  - `src/modules/design_team/pages/HomePage.jsx`
  - `tailwind.config.js`
  - `src/index.css`
  - `src/lib/theme.js`
  - `src/components/AnnouncementBanner.jsx`
  - `src/modules/legal/LegalDocumentLayout.jsx`
- **Database changes proposed:** Depends on `Stage 5` (`site_settings`, `homepage_sections`, `promotional_banners`, `faqs`, `testimonials`, `trek_*`, `destinations`) & `Stage 6` (`visual_pages`, `site_themes`); `terms_documents` already exists. Draft/pending rows remain excluded (`publication_status = 'published'`, `moderation_status = 'approved'`, `is_published = true`).
- **Actual implementation:**
  - `HomePage.jsx` maps `visualPagesByKey?.home?.sections` keys (`hero`, `destinations`, `moods`, `treks`, `styles`, `whyUs`, `stats`, `story`, `reviews`, `plan`, `faq`, `contact`) to components, hides entries with `visible === false`, and gracefully falls back to the full default layout.
  - `tailwind.config.js` + `src/index.css` + `src/lib/theme.js` bind `--anth-forest-900` (`#14251E`), `--anth-mountain-600` (`#2E6B4F`), `--anth-mist-50` (`#F7F8F6`), `--anth-sand-100` (`#F2EFE9`) cleanly.
  - `LegalDocumentLayout.jsx` renders published `terms_documents` rows via XSS-safe React `<Markdown>`, mapping route `docKey === 'refund'` cleanly to `legalDocsByKind.cancellation` and falling back to structured statutory React components.
- **Test performed:** Production build + headless Microsoft Edge CDP inspection across `/`, `/experiences`, `/privacy-policy`, `/terms-and-conditions`, `/control-room` at desktop (`1440×900`) and mobile (`390×844`).
- **Test result:** Passed cleanly — `--anth-forest-900: #14251E`, `--anth-mountain-600: #2E6B4F`, desktop & mobile overflow `0px` across all 5 routes, `0` console errors, `0` uncaught page exceptions.

#### Complete Public Route CMS Coverage Matrix (`src/app/AppRouter.jsx`)

| Public Route | Component | CMS-Driven Portions (Dynamic & Fallbacks) | Hardcoded / Structural Elements |
|---|---|---|---|
| `/` | `HomePage` | Section order & visibility (`visual_pages`), Hero text/photo (`site_settings`, `homepage_settings`), Featured Treks (`treks`, `trek_pricing`, `trek_images`), Reviews (`testimonials`), FAQs (`faqs`), Announcements/Theme Banner, Contact (`site_settings`), Footer social/tagline | `WhyUs` 3 pillars, `StatsCounters` baseline counters, `Intro` ridge illustration frame |
| `/experiences`, `/experiences/:slug` | `ExperiencesPage` | Trek catalog (`treks`), pricing (`trek_pricing` / `TREK_PRICES`), galleries (`trek_images`), itineraries (`trek_itinerary_days`), upcoming batches (`batches`), trekking guidelines (`trek_guidelines`) | Difficulty badges/labels, BookingModal UI chrome |
| `/destinations`, `/destinations/:placeId` | `DestinationsRoutePage` | Published `destinations` records + associated `treks` cards | Static coordinate fallback metadata (`trekLocations.js`) |
| `/search` | `SearchPage` | Active search categories (`trip_categories`), live trek filter catalog (`treks`) | Query filter controls |
| `/explore`, `/offers`, `/packages`, `/pricing`, `/gallery`, `/faq` | `ExplorePage`, `OffersPage`, `PublicCmsPages` | `promotional_banners`, `coupons` (checkout validation), `trek_pricing`, `gallery_images`, `faqs` | Static difficulty guide / packing checklist cards on `/explore` |
| `/about`, `/contact` | `InfoPages` | About story/headline, contact phone/WhatsApp/address/map query (`site_settings`), `contact_messages` / `planning_requests` submissions | Company structure prose |
| `/privacy-policy`, `/terms-and-conditions`, `/refund-policy`, `/cookie-policy`, `/data-protection`, `/subprocessors` | `LegalPages` + `LegalDocumentLayout` | **Published `terms_documents` overrides** (`privacy`, `terms`, `cancellation`/`refund`) rendered safely via `<Markdown>` | Structured DPDP/GDPR fallback text & `[PENDING BUSINESS CONFIRMATION]` banners (`complianceConfig.js`) |
| `/login`, `/register`, `/profile`, `/my-bookings`, `/account/privacy`, `/wishlist`, `/unsubscribe` | Customer Auth & Self-Service | Supabase Auth (Google OAuth + Email), `profiles`, `bookings`, `privacy_requests`, `user_marketing_preferences`, `marketing_suppression_list` | Form layouts & consent copy |

---

### Priority 4 — Email & SMTP Delivery Implementation

- **Original problem:** `admin-secure-ops` only inspected whether `SMTP_SECRET` was set without dispatching email or enforcing marketing opt-in/suppression rules.
- **Files changed:**
  - `supabase/functions/admin-secure-ops/index.ts`
  - `src/admin/modules/EmailSmtpView.jsx`
- **Actual implementation:** Added real **Resend HTTPS API** + **STARTTLS/TLS SMTP (`npm:nodemailer@6.9.15`)** transport using server `Deno.env.get('SMTP_SECRET')`, Bearer JWT + admin profile + `aal2` MFA gate, per-actor rate limiting (`10 req/min`), validation of `marketing_suppression_list` & `user_marketing_preferences` for `marketing` category sends, `email_delivery_logs` inserts with masked email addresses, and a `"Send Live Test Email"` control in `EmailSmtpView.jsx`.
- **Test performed:** TypeScript/ES module usage inspection & client build (`npm run build`).
- **Test result:** Client UI compiled cleanly (`0` errors).
- **Remaining limitations:** **Live SMTP email delivery has NOT been tested** because `admin-secure-ops` is not yet deployed (`list_edge_functions = []`) and `SMTP_SECRET` / relay credentials are not yet configured.

---

### Priority 5 — Supabase Auth Security & Privileged Session Controls

- **Original problem:** Leaked password protection disabled in Supabase Auth advisors; `clearPrivilegedSession` only cleared React state without revoking the Postgres privileged session row; turning on `MFA_REQUIRED = true` prematurely risks locking out admins before TOTP enrollment.
- **Files changed:**
  - `src/admin/adminSessionContext.jsx`
  - `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql`
- **Actual implementation:** `clearPrivilegedSession()` invokes `revoke_privileged_session()` RPC on manual lock; `open_privileged_session()` enforces `aal2` in Postgres whenever verified factors exist in `auth.mfa_factors`; `MFA_REQUIRED` safely remains `false` in `AdminRouter.jsx` pending admin TOTP enrollment.
- **Test performed:** Verified live Supabase `get_advisors(type='security')` output (`auth_leaked_password_protection: WARN`) and compiled bundle build.
- **Remaining limitations:** Owner must enable **Leaked Password Protection** in Supabase Auth Dashboard, complete Google OAuth branding, enroll admin TOTP + recovery codes, and flip `MFA_REQUIRED = true` once verified.

---

### Priority 6 — Cloud Provider Abstraction Migration

- **Original problem:** Legacy admin editors (`src/admin/editors/*`), `src/lib/treks.js`, and `src/lib/catalog.js` bypassed `platformClient` with direct `supabase` client queries and channel registrations.
- **Files changed:**
  - `src/services/platform/supabaseAdapter.js`
  - `src/services/platform/platformClient.js`
  - `src/admin/editors/_shared.jsx` + 11 editors (`AnnouncementManager`, `CategoryManager`, `GalleryManager`, `ImageManager`, `ItineraryEditor`, `MessagesView`, `PlanningRequestsView`, `PriceEditor`, `SocialLinksEditor`, `TermsEditor`, `TrekGuidelinesEditor`)
  - `src/lib/treks.js`, `src/lib/catalog.js`
- **Actual implementation:** Extended `supabaseAdapter` & `createGatewayAdapter` with `realtime.subscribeTable()` and `functions.invoke()`; routed all repository reads/writes/realtime subscriptions across those 14 files through `platformClient`.
- **Test performed:** `git grep -nE "\bsupabase(Enabled)?\b"` across modified directories + full Vite production build + live headless Edge page render (caught and fixed a residual `supabaseEnabled` reference in `catalog.js`!).
- **Test result:** `0` code imports/calls to `lib/supabase` remain in `src/admin/editors/*`, `src/lib/treks.js`, or `src/lib/catalog.js`; Edge preview loads cleanly with `0` runtime errors.
- **Remaining limitations:** External clouds (`aws`, `gcp`, `azure`) still require external HTTPS BFF deployment (`VITE_PLATFORM_API_BASE_URL`); Supabase Auth flows (`auth.js`, `Login.jsx`, `AccountPages.jsx`, `AdminRouter.jsx`, `ContactSection.jsx`) intentionally remain tied to Supabase until an external OIDC BFF is provisioned.

---

### Priority 7 — Encrypted Backup & Disaster Recovery Controls

- **Original problem:** Client JSON backup lacked server-side encryption and excluded non-core/SaaS tables cleanly in documentation only.
- **Files changed:**
  - `supabase/functions/admin-secure-ops/index.ts`
  - `src/admin/modules/CloudAndBackupView.jsx`
- **Actual implementation:** Added Edge action `generate_encrypted_backup_manifest` collecting exclusively 27 Anthariksha-owned tables (clinical tables excluded), computing WebCrypto `SHA-256`, encrypting with `AES-256-GCM` (`BACKUP_ENCRYPTION_KEY`), logging `backup_records` + `audit_log`, and wired `"Export AES-256-GCM Encrypted Archive (Edge)"` in `CloudAndBackupView.jsx`.
- **Test performed:** Client Vite production build & UI inspection.
- **Remaining limitations:** **Encrypted archive export and full DB restore have NOT been executed end-to-end** against a deployed Edge Function; automated `pg_dump`/`pg_restore` disaster recovery workers remain outside Supabase Free tier capabilities.

---

## Owner Deployment Sequence (Strict Order Once Approved)

1. Run full backup (`pg_dump`) of `nyeuhreixmpajemmhhwb`.
2. Execute SQL migrations sequentially: **Stage 3 -> Stage 4 -> Stage 5 -> Stage 6**.
3. Deploy `admin-secure-ops` Edge Function (`supabase functions deploy admin-secure-ops`) and set server secrets (`SMTP_SECRET`, `BACKUP_ENCRYPTION_KEY`).
4. Enable **Leaked Password Protection** (`HaveIBeenPwned`) + complete Google OAuth branding/redirect settings in Supabase & Google Cloud Console.
5. Enroll admin TOTP MFA, verify recovery access, and switch `MFA_REQUIRED = true` in `src/admin/AdminRouter.jsx`.
6. Execute authenticated Admin E2E verification (`Create/Edit -> Dual Approval Reject Self -> Publish -> Logout/Login -> Rollback Revision -> Live SMTP Test Email`).
