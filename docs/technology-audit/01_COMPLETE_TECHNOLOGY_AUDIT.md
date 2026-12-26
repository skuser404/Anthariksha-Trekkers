# 01 — Complete Technology Audit (Anthariksha Trekkers)

**Audit Date:** 2026-12-22
**Project Root:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
**Production URL:** `https://antharikshatrekkers.com/`
**Git Baseline:** `main` @ `0aabbc870d21992ea209b6af5de8d0b00e285cc6` (dirty working tree preserved; zero files modified outside `docs/technology-audit/`)
**Mode:** **STRICTLY READ-ONLY AUDIT** — zero source, SQL, config, deployment, or database modifications.
**Exclusions Honoured:** Zero SEO strategy, keyword research, rankings, sitemap optimisation, Search Console, marketing, social media, or advertising analysis included.

> [!IMPORTANT]
> **Overall Weighted Technology Completion: `61.3%` (`~61%`)** — calculated strictly from evidence-weighted sector scores in [06_TECHNOLOGY_COMPLETION_SCORECARD.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/technology-audit/06_TECHNOLOGY_COMPLETION_SCORECARD.md). Code existence is never counted as `Production verified`.

---

## 1. Evidence Legend & Status Definitions

- **`[SOURCE]`**: Directly verified by reading repository source code or config in this audit session.
- **`[EXECUTED]`**: Verified by running a safe read-only command/test script in this audit session.
- **`[PRIOR-DOC]`**: Recorded in prior read-only reports (`docs/implementation/FINAL_PENDING_WORK/72–77_*.md`) or baseline JSON manifests — not re-executed against live hosted databases during this session.
- **Status labels (per prompt):** `Not implemented`, `Partially implemented`, `Implemented but untested`, `Tested in development`, `Validated in staging`, `Production verified`.

---

## 2. Repository, Stack & Working Tree Snapshot

| Component | Verified Value / Count | Source |
| --- | --- | --- |
| Frontend stack | React `18.3.1`, Vite `5.3.1` (resolved `5.4.21`), Tailwind CSS `3.4.4` (resolved `3.4.19`), Framer Motion `11.0.8` (resolved `11.18.2`), React Router DOM `6.28.0` (resolved `6.30.6`), `@studio-freight/lenis` `1.0.42` (deprecated), `lucide-react` `0.344.0`, `@supabase/supabase-js` `2.106.1` | `package.json`, `npm audit` |
| Dev tooling | `supabase` `^3.7.0` (uncommitted addition), `@vitejs/plugin-react` `4.3.1`; **no** ESLint, Prettier, TypeScript, Vitest, Jest, Playwright, or Cypress | `package.json` |
| Source volume | **319** files, **89,545** lines under `src/` (`src/admin/`: 67, `src/modules/`: 87, `src/lib/`: 79, `src/components/`: 44, `src/data/`: 18 [917.4 KB raw], `src/app/`: 6, `src/config/`: 6, `src/design/`: 5, `src/services/`: 3, `src/trekLead/`: 1) | PowerShell inventory `[EXECUTED]` |
| Routes | **52** `<Route>` entries in `src/app/AppRouter.jsx` (1 layout wrapper + 51 child routes) | `[SOURCE]` |
| Edge Functions | **3** (`admin-secure-ops`, `payment-gateway`, `whatsapp-messaging`) | `supabase/functions/` `[SOURCE]` |
| SQL footprint | `supabase/`: **21** SQL files (`migrations/` has only Stages `3`–`6`); `ANTHARIKSHA_STAGING_SQL/`: **240** SQL files; `ANTHARIKSHA_PRODUCTION_SQL/` (git-ignored): **29** SQL files; `database-management/`: **22** SQL files; `anthariksha-staging-completion/`: **1** stub | `[SOURCE]` |
| Media & build footprint | `public/`: **197** files, **164.39 MB**; `dist/`: **464** files, **170.51 MB**; `dist/assets/` JS+CSS: **3,856.8 KB** (`AdminRouter` **1,009.6 KB**, `index` **812.2 KB**) | `[EXECUTED]` |
| Test scripts | **44** `scripts/test_*.mjs` scripts (**13** wired in `package.json`, **31** orphaned); **0** browser E2E or live staging tests | `[SOURCE]` / `[EXECUTED]` |
| CI/CD & Observability | **0** `.github/workflows/`, **0** Sentry/APM/uptime configs, **0** automated backup scripts | `[EXECUTED]` |

### Protected / Dirty Working Tree (Preserved Untouched)
- **Modified tracked (6):** `.gitignore`, `package.json`, `package-lock.json`, `src/admin/editors/ReviewModerationView.jsx`, `src/lib/reviews.js`, `src/modules/reviews/ReviewPage.jsx`.
- **Untracked:** `.claude/`, `CLAUDE.md`, `docs/digital-growth/`, `docs/seo/SEO_15_PHASE1_COMPREHENSIVE_AUDIT.md`, Staging SQL `103`/`103V`/`103R` & `104`/`104V`/`104R`, reports `72–77_*.md`.
- **Branches / worktrees:** `main` (`0aabbc8`), `review/public-ui-security-2026-12` & `review/security-sql-ui-qa-2026-12` (both `7819831`), `review/team-structure-and-ui-2026-12` (`main`), linked worktree `+ review/seo-phase-2` (`D:/AT/anthariksha-seo-phase2`), 7 remote branches including stale `release-preview`.

---

## 3. Audit Across All Nine Technical Areas (A–I)

### A. Frontend Architecture, UX, State, Accessibility & Stability
- **Strengths:** Clean modular layout (`design_team`, `destination_discovery`, `state_tourism`, `tamil_nadu`, `themes`, `legal`, `reviews`, `admin`, `trekLead`); shared `scrollLock.js` + `Modal.jsx` stacked dialog coordinator; zero `eval`/`innerHTML`/`outerHTML`/`document.write`; `@media (prefers-reduced-motion: reduce)` and `focus-visible:ring-4` present in `src/index.css:93,210,423`; Realtime channels properly call `supabase.removeChannel()` on unmount.
- **Defects & Risks (`[SOURCE]`):**
  - **Oversized monolithic components:** `ThemeStudioView.jsx` (93.9 KB), `themeCatalog.js` (92.6 KB), `ReviewPage.jsx` (75.3 KB), `TicketBookingManagementView.jsx` (74.2 KB), `LegalPages.jsx` (71.8 KB), `TrekLeadPortal.jsx` (59.7 KB).
  - **Broken error boundary coverage:** `AppRouter.jsx` leaves `ThemeProvider`, `CmsProvider`, `CatalogProvider`, header, footer, global modals, and lazy `ExperienceModalOverlay` outside `PublicErrorBoundary`. `TrekLeadPortal` reuses `AdminLoadBoundary` ("The Control Room could not load").
  - **Concurrent-render & routing defects:** `PublicLayout` mutates refs during render; `ProtectedCustomerRoute` drops `location.search`/`hash`; `useIsAdminRoute`/`useIsLeadRoute` listen only to `popstate`.
  - **Confirmed crashes & loops:** `MyBookingsPage.jsx:567` calls `p.payment_method.toUpperCase()` without a null guard; `ScrollManager.jsx:45,49-53` risks unhandled `URIError` and leaves `setTimeout`/`rAF` uncancelled; `AccountPages.jsx:113` `exchangeCodeForSession()` lacks `.catch()` and unmount guard; `TrekLeadPortal.jsx:135-183,251-261` refetches 15+ queries on every participant selection click.
  - **Wildcard Realtime & mount storm:** `Dashboard.jsx:479` subscribes to `{ event: '*', schema: 'public' }` calling `load()` (8 queries) with zero debounce; `TicketBookingManagementView.jsx:111-155` fires 21 concurrent `SELECT *` queries on mount with silent error swallowing and silent `limit(200..500)` truncation.
  - **Direct SDK bypass:** 148 `supabase.from(` and 35 `supabase.rpc(` calls bypass `platformClient`.
  - **State/memory leaks:** `useSession()` (`src/lib/auth.js:99-140`) has no Context provider (every consumer opens its own listener + `getSession()`); uncleaned timers in `CustomerAuthPanel.jsx:172,199`, `AccountPages.jsx:156`, `PlanTrip.jsx:39`, `src/lib/hooks.js:33`.
  - **Accessibility gaps:** Unassociated `<label>` elements (`src/admin/Login.jsx:149-170`, `TrekLeadPortal.jsx:578-579,634-645`, `MyBookingsPage.jsx:625,635`), placeholder-only roster inputs (`BookingModal.jsx:666-691`), missing `role="status"`/`role="alert"` banners (`MyBookingsPage.jsx:267,643`, `PrivacyDashboardPage.jsx:271-272,417-418`).

### B. Backend, Edge Functions, Service Layer & API Integrity
- **Edge Functions (`supabase/functions/`):**
  - `admin-secure-ops` (`verify_jwt = true`): Strong fail-closed CORS, `auth.getUser()` validation, MFA AAL2 + bound `privileged_sessions` + `admin_session_valid()`. **However, contains 3 critical/high source bugs:**
    1. **11 `.catch(() => {})` calls on PostgREST builders** (`operationsOps.ts:595,603,732,749,757,909,917,1050,1066,1170,1178`) — `@supabase/postgrest-js@2.106.1` has `PostgrestBuilder.prototype.catch === undefined`, throwing `TypeError` HTTP 500 **after** mutating DB/sending email across 6 admin actions.
    2. **Service-role `adminClient.rpc()`** at `operationsOps.ts:928` (`admin_save_google_integration_metadata`) and `operationsOps.ts:955` (`admin_retry_failed_campaign_emails`) — both RPCs require `auth.uid()` + RBAC, causing guaranteed `42501` failures.
    3. **Campaign batch worker defects** (`operationsOps.ts:344-490`): no atomic row claim (concurrent double-sends), caller-controlled `body.is_marketing === true` suppression bypass, mismatched suppression tables (`communication_preferences` vs `marketing_suppression_list`/`user_marketing_preferences`), marks campaign `'completed'` after one batch of `<=25`, drops `'pending_provider_config'` rows out of retry states, omits CRLF header check on `camp.subject`.
  - Additional `admin-secure-ops` defects: `ops_invite_trek_lead` accepts unverified `body.user_id` (`operationsOps.ts:516-553`); `ops_notify_collection_submitted` ignores `access_expires_at` (`operationsOps.ts:101-108`); `ops_send_lead_plan_assignment` puts raw token in query string, uses `Date.now()` in `idempKey`, updates `assignment_sent_at` before send succeeds, and crashes on non-numeric `expires_in_hours`; `bookingOps.ts` check-then-insert lacks `23505` handling, omits `payment_id`, accepts caller-supplied `idempotency_key` on `customer_signin_notify`, skips `booking_id` ownership check on invoice/payment refs, and validates PDFs only by `JVBERi0` prefix; legacy `https://anthariksha-trekkers.vercel.app` and `support@anthariksha-trekkers.vercel.app` fallbacks hardcoded across Edge files.
  - `payment-gateway` (`verify_jwt = false`, prepared/disabled): Solid HMAC-SHA256 constant-time check + server-to-server Razorpay verification, **but** `action === 'config'` skips `auth.getUser()` (`handler.ts:129,139-142`), `parseWebhookEvent` coerces missing `amount` to `0` (`razorpay.ts:106`), and chunked requests bypass `Content-Length` cap.
  - `whatsapp-messaging` (`verify_jwt = false`, prepared/disabled): Solid Meta HMAC verification and zero message-body logging, **but** no rate limiter, lacks strict `Bearer ` prefix check (`handler.ts:194`), checks UTF-16 `.length` instead of bytes (`handler.ts:149`).
- **Service Layer & `src/lib/`:**
  - **`src/lib/reviews.js:424-427` → `supabaseAdapter.js:170-174` [CRITICAL]:** `uploadReviewPhoto` passes a full filename path (`reviews/${uid}/${fileId}.${ext}`) as the `folder` arg to `uploadImage()`, which calls `buildSafeObjectPath()` creating a **double-nested path with a different UUID**, then returns the nonexistent original `path`. Also conflicts with hardened 2-segment `review_photos_author_upload` RLS!
  - **`src/lib/bookingService.js:235-258,326` [HIGH]:** Variant booking flow calls 18-arg `customer_submit_booking_enquiry_variant`, silently dropping WhatsApp channel and DPDP consents while returning `contactSaved: true`!
  - **`src/services/platform/platformClient.js:6,19-24`:** `createGatewayAdapter` is a partial multi-cloud stub (no Bearer header, no `auth`/`storage`, no-op realtime).
  - **`src/lib/customer.js:214-264`:** Ignores `.error` across 8 parallel queries and uses `select('*')`.

### C. Database, Migrations, RLS, RPCs & Data Integrity
- **Strengths (static scan across 96 forward SQL files):** **145** `CREATE TABLE` statements — **0** tables missing RLS (22 enabled via dynamic `DO $$` loops), **0** `SECURITY DEFINER` missing `search_path`, **0** `auth.role()`, **0** `user_metadata` auth checks, **0** `WITH CHECK (true)`, **0** views lacking `security_invoker`; strong payment SQL (`60_...`: `service_role`-only RPCs, `FOR UPDATE`, event dedup).
- **Defects & Risks:**
  - **Massive Production-vs-Staging Drift:** **61 RPCs** called in app code exist **only** in Staging/`supabase/` SQL (absent from `ANTHARIKSHA_PRODUCTION_SQL/`). Live Production (`nyeuhreixmpajemmhhwb`, shared DB with **7 other-app tables**) lacks Steps `43+`, breaking live `/review` (`PGRST202` on `get_review_submission_policy` & `submit_open_trek_review`, `PGRST205` on 5 review tables, `42703` on 60 `testimonials` columns, missing `review-photos` bucket `[PRIOR-DOC]` Report 77). Production also has undocumented `bookings.booking_code` & `bookings.trek_name` drift.
  - **Migration Pipeline Broken:** `supabase/migrations/` contains only 4 files (`stage3`–`stage6`); `supabase db push` cannot reproduce Steps `09`–`104`. Step `84` is superseded by Step `90`. `PENDING_EXECUTION/README.md` is stale (lists 31 forward / 12 rollbacks vs actual 47 / 19). `supabase/config.toml:2` claims unlinked, while `supabase/.temp/project-ref` is locally linked to Staging `uygidabjpzbcmmgwnrku`.
  - **Certificate Batch Bypass (`101_CERTIFICATE_BATCH_WORKFLOW.sql:71-72,91-103`):** Direct `UPDATE` granted to `authenticated` lets authorized callers flip `status = 'approved'` without `admin_approve_certificate_batch()` or `audit_log`; `review_id` lacks FK; blank `recipient_email` not rejected.
  - **Legacy `FOR ALL` & `search_path`:** 197 `FOR ALL` policies in forward SQL; `stage3` uses `set search_path = public` (without `pg_temp`); `99_...:153` revokes `fn_lead_can_access_plan` from `public` without explicit `anon`; **no DB-level IP rate limiting** exists for anonymous endpoints.
  - **Production SQL Editor Transaction Warning:** 16 of 28 non-stub Production SQL files use `BEGIN; ... COMMIT;` despite `CLAUDE.md:39` noting SQL Editor transaction-boundary caveats.
  - **Incomplete `01_PROD` Admin RPC Coverage (`[PRIOR-DOC]` Report 77 §5):** Even after `01_PROD`, 5 admin RPCs called by UI (`admin_set_review_trek`, `admin_issue_review_qr_token`, `admin_revoke_review_qr_token`, `admin_upsert_trek_leader`, `admin_review_plan_report`) remain missing on Production, and `01_PROD:215-221` still contains 5 unconfirmed trek-lead first names (`Manoj`, `Harsh`, `Hari Krishna`, `Sunil`, `Devaraju`).
  - **Backup/DR:** `ANTHARIKSHA_BACKUP_TABLES` (`admin-secure-ops/handler.ts:35-63`) covers only **27 of 145 tables** (50k-row memory cap); `restorable_verified: false`; zero scheduled `pg_dump` or restore drills.

### D. Authentication, Authorisation, Session, MFA & RBAC
- **Customer Auth:** Strong PKCE flow, fixed non-enumerating errors, 5-failure lockout, safe same-site redirects, server-side sign-out revocation, **but**: `ProfilePage.jsx:144-158` checks only `length < 8` (bypasses `customerPasswordProblems()` + omits re-auth); `AccountPages.jsx:113` lacks `.catch()`; `useSession()` lacks Context provider; `auth.js:121-123` fires sign-in email on `USER_UPDATED`.
- **Admin IAM/RBAC/MFA:** Strong fail-closed architecture (`admin_role_assignments`, TOTP AAL2, bound `privileged_sessions`, `admin_session_valid()`, recovery codes), **but**: `AdminRouter.jsx:195` omits `anth-auth-*` PKCE cleanup; `anth-auth` `localStorage` key is shared between customer & admin origins; Production still holds `testimonials_admin_write: ALL` (no MFA/reason) and `testimonials_self_read` (exposes `internal_moderation_notes`); `testimonials_admin_select` uses `has_admin_role(null)` (any active admin role).
- **Trek Lead Portal:** Least-privilege separation exists in RPCs/RLS, **but** no MFA requirement on Trek Lead sign-in, and `ops_invite_trek_lead` trusts caller-supplied `body.user_id`.

### E. Application Modules — End-to-End State Matrix

| Module | UI | Backend / RPC | Actual State | Key Blocker / Gap |
| --- | --- | --- | --- | --- |
| Customer Auth / OAuth / Reset | Built | Supabase Auth + `admin-secure-ops` | `Tested in development` (unit) | `AccountPages.jsx:113` hang risk; no live OAuth E2E |
| User Profile | Built | `profiles` + `auth.updateUser` | `Partially implemented` | Weak password check (`ProfilePage.jsx:144`) |
| Admin IAM / MFA / RBAC | Built | Steps `15–19` + `admin-secure-ops` | `Validated in staging` (partial) | `localStorage` shared key; PKCE cleanup gap |
| Trek / Experience Catalogue | Built | `treks`, `batches`, `trek_pricing` | `Tested in development` (mock/static) | Huge eager bundle; Prod lacks Step `50+` |
| State Tourism & Itineraries | Built | Static data + `stateTourism.js` | `Tested in development` (static) | 475.8 KB `andhraPradeshItineraries` chunk |
| Booking & Enquiries | Built | `customer_submit_booking_*` + `bookings` | `Partially implemented` | Variant drops WhatsApp consent; `MyBookingsPage:567` crash; 21-query mount; `bookingOps` races |
| Payments (Razorpay) | "Coming Soon" only | `payment-gateway` + Step `60` SQL | `Not implemented` (UI) / `Tested in development` (Edge disabled) | 0 UI callers; unconfigured secrets |
| WhatsApp Messaging | Click-to-chat only | `whatsapp-messaging` + Step `68` SQL | `Not implemented` (live API) / `Tested in development` (Edge disabled) | Channel filter bug (`WhatsAppCommunicationView:183`); unthrottled webhook |
| Email / SMTP & Group Updates | Built | `admin-secure-ops` + Steps `68/100` | `Partially implemented` | `GroupUpdatesView:115` drops plan participants; `.catch()` & `adminClient.rpc()` crashes; race/suppression bypass |
| Google Integrations | Metadata panel | `google_integration_configs` + `ops_*` | `Partially implemented` (disabled) | `adminClient.rpc()` guaranteed `42501`; no live sync |
| Reviews & Moderation | Built | `reviews.js` + Steps `96–104` / `01_PROD` | `Validated in staging` (103 only); **broken in Prod** | `reviews.js:424-427` photo path bug; live Prod missing RPCs; 5 admin RPCs missing from `01_PROD` |
| Gallery & Group Pictures | Built | `gallery_images`, `group-pictures` bucket | `Implemented but untested` | No live multi-account Storage API test |
| Trek Lead Portal | Built | Step `99`/`102` + `ops_*` | `Partially implemented` | Refetch loop (`M-01`); `.catch()` crash; spoofable MIME check; no MFA; silent errors |
| CMS, Themes & Announcements | Built | Steps `20–22`, `37–41` | `Tested in development` (mock/static) | Eager 350 KB festival engine on homepage |
| Contact & Trip Planning | Built | `contact_messages`, `planning_requests` | `Tested in development` | No DB IP rate limit; `PlanTrip:39` timer leak |
| Privacy / DPDP & Legal | Built (draft) | `user_legal_acceptances`, `privacy_requests` | `Partially implemented` | `approvedForPublication: false`; placeholders; `PrivacyDashboardPage` errors |
| Certificates | Built | `trek_certificates`, Step `101` | `Partially implemented` | Direct-UPDATE bypass in `101`; `.catch()` crash in batch email; blank email gap |
| Homestays | Built | `homestays` (Step `50`) | `Implemented but untested` | Missing on Production |
| Wishlist | Built (`localStorage`) | None | `Partially implemented` | Device-only; no server table |
| Offers / Coupons / Campaigns | Built | `coupons`, Step `50`/`66` | `Tested in development` | Missing on Production |
| Cloud & Encrypted Backups | Built | `admin-secure-ops` + `backup_*` | `Partially implemented` | 27/145 tables, weak KDF, `restorable_verified: false`, multi-cloud BFF stub |

### F. Security (OWASP Top 10)
Full matrix and CVEs in [03_SECURITY_AND_RELIABILITY_AUDIT.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/technology-audit/03_SECURITY_AND_RELIABILITY_AUDIT.md). Key highlights:
- `npm audit`: **4 vulnerabilities — 1 Critical (`vite`), 1 High (`react-router`), 2 Moderate (`react-router-dom`, `esbuild`)**, plus out-of-lockfile `npm:nodemailer@6.9.15` inside `admin-secure-ops/index.ts:5`.
- `spreadsheetImport.js` zip-bomb DoS (unbounded `DecompressionStream`).
- `scan:secrets`: 1,293 files, **0 blocking** (`1` INFO publishable key). Skips `>5 MB` and git-ignored files.
- CSP (`vercel.json:91`) has `'unsafe-inline'` styles, `img-src https:`, `connect-src https://*.supabase.co`.

### G. Infrastructure, DevOps, Monitoring & DR
- Strong `vercel.json` header baseline + `envGuard.mjs` cross-env isolation.
- **Major operational void:** 0 CI/CD workflows (`.github/` absent), 0 lint/typecheck/format, `validate:sql` silently skips (no parser installed; only scans steps `15–22`), dead Netlify `public/_headers`/`_redirects`, env template drift (`VITE_GOOGLE_AUTH_ENABLED`), 0 Sentry/APM/uptime/alerting, 0 automated `pg_dump` backups or restore drills, 170.51 MB `dist/` deploys, 3 duplicate nested `node_modules` (75.45 MB) & 50.71 MB screenshots in `docs/reviews/`.

### H. Performance & Reliability
- `public/` **164.39 MB** (`Kudremukh Trek.mp4` 20.3 MB, `green_hilltop.mp4` 13.7 MB, `blue-sky-ridge.jpg` 11.8 MB, `tags-background.mp4` 10.7 MB, `green-ridge.jpg` 9.7 MB, `Horanadu GOD VIEW.webp` 7.0 MB, `logo.png` 1.5 MB; 17 filenames with spaces incl. trailing space in `kalasheshwar GOD .png`).
- Bundles over 800 KB: `AdminRouter` **1,009.6 KB** (0 `React.lazy` admin tabs), `index` **812.2 KB** (eager festival engine + `pdfDocument.js`).
- Caching missing for root-level `.mp4`/`.png`/`.webp` outside `/images/`.
- Global hero image preloaded on every route (`index.html:43`); render-blocking Google Fonts stylesheet (`index.html:41`).
- No `vite:preloadError` chunk-skew recovery, no PWA/offline handling, silent truncation in `pdfDocument.js:346,438`.

### I. Testing & QA Automation
Full ledger in [04_TESTING_AND_VALIDATION_REPORT.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/technology-audit/04_TESTING_AND_VALIDATION_REPORT.md):
- **41 of 42** non-SEO scripts exited `0`; **`test_ny27_static_availability.mjs`** failed `13 passed, 1 failed` (`U-1`).
- **21 of 44** scripts are static regex checks; **0** automated browser E2E, **0** live Staging API integration, **0** concurrency/load tests.

---

## 4. Environment Reality Check

| Environment | Project Ref | DB Engine | Current Verified Status |
| --- | --- | --- | --- |
| Local Dev | `uygidabjpzbcmmgwnrku` (via `.env.staging.local`) | PGlite PG `19.0` WASM (isolated sims only) | Working tree `main @ 0aabbc8` + uncommitted review hardening |
| Staging | `uygidabjpzbcmmgwnrku` (CLI locally linked) | PG `17.12` | Steps `01–52, 55, 62, 66–68, 70, 72, 74, 76, 96–101, 103` documented; `54, 58, 60, 64, 65, 78, 80, 82, 90–95, 102A/V, 104` pending (`[PRIOR-DOC]`) |
| Production | `nyeuhreixmpajemmhhwb` (shared w/ 7 other-app tables) | PG `17.11` | **Live `/review` broken (`PGRST202`)**; Steps `43+` unported; undocumented `bookings.booking_code`/`trek_name` drift (`[PRIOR-DOC]` Report 77) |
