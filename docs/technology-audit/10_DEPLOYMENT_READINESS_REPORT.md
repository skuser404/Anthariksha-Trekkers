# 10 — Deployment Readiness Report (Anthariksha Trekkers)

**Date:** 2026-12-22
**Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`main` @ `0aabbc870d21992ea209b6af5de8d0b00e285cc6`)
**Staging Supabase:** `uygidabjpzbcmmgwnrku` (`linked: true` locally in `supabase/.temp/project-ref`, PG `17.12.0.002`)
**Production Supabase:** `nyeuhreixmpajemmhhwb` (`linked: false`, **shared DB with 7 other-app tables**, PG `17.11.0.003`)
**Overall Release Verdict:** **READY FOR OWNER-APPROVED STAGING ROLLOUT — NOT YET APPROVED FOR DIRECT PRODUCTION PROMOTION**

> [!CAUTION]
> **Strict safety boundaries honoured:** Zero SQL executed on Staging or Production, zero Edge Functions deployed, zero Vercel deployments triggered, zero `git commit`/`push` operations, and zero production secret/data changes were performed.

---

## 1. Readiness Gate Matrix

| Gate | Staging (`uygidabjpzbcmmgwnrku`) | Production (`nyeuhreixmpajemmhhwb`) | Blocker / Notes |
| --- | :---: | :---: | --- |
| Local build (`build:staging` / offline `build:production`) | **PASS** | **PASS (offline sitemap)** | Re-run live sitemap on Vercel build with env vars. |
| Secret scan (`scan:secrets`) | **PASS (`0` blocking)** | **PASS (`0` blocking)** | `1` `INFO` publishable key only. |
| RPC contract check (`check_rpc_contracts.mjs`) | **PASS (`71/71`)** | **DRIFT (`53` Staging-only)** | Frontend must stay compatible until missing RPCs are ported to Prod. |
| SQL syntax & PGlite checks (`105`, `106`, `01_PROD`) | **PASS (`12/12` `sim_105_106`)** | **PASS (prior PGlite `70/70` `[PRIOR-DOC]`)** | PGlite single-conn != real PG 17 concurrency or Storage API. |
| Hosted SQL migrations executed | **PENDING (`104`, `105`, `106`, `102A`)** | **PENDING (`00S`, `01_PROD`, `01V`)** | Owner-only SQL Editor execution. |
| Edge Functions deployed (`admin-secure-ops`, `payment-gateway`, `whatsapp-messaging`) | **PENDING** | **PENDING** | Redeploy after SQL verification; keep Razorpay/WhatsApp/Google disabled unless approved. |
| Live Staging smoke & multi-account E2E | **NOT RUN** | **NOT RUN** | Requires Staging test accounts & Playwright suite. |
| Dependency CVEs (`vite` Critical, `react-router` High) | **OPEN** | **OPEN** | Major upgrades deferred for explicit approval + route QA. |
| Observability (Sentry / uptime alerts) & off-site backup/DR drill | **NOT CONFIGURED** | **NOT CONFIGURED** | Edge backup covers `27/145` tables; `restorable_verified: false`. |
| Legal publication config (`complianceConfig.js`) | Draft | Draft | `approvedForPublication: false` pending owner/legal counsel. |
| Pre-existing `test_ny27_static_availability.mjs` (`U-1`) | **FAIL (baseline drift)** | **FAIL (baseline drift)** | Unrelated to this engineering pass; must be reconciled separately. |

---

## 2. Exact Staging Rollout Sequence (First — Owner-Executed)

1. **Snapshot / Commit Review:** Review `git status --short` and `git diff` locally. Exclude `.claude/`, `CLAUDE.md`, `docs/digital-growth/`, `docs/seo/`, and any unintended local files when preparing a PR/commit (do **not** mix with `review/seo-phase-2` worktree).
2. **Database Migrations on Staging (`uygidabjpzbcmmgwnrku`) ONLY:**
   - Verify Staging identity (`0` of 7 Production other-app marker tables).
   - Run `104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql` → `104V_STAGING_REVIEW_GUARD_AND_BODY_VERIFICATION.sql` (if not yet executed on Staging).
   - Run `105_CERTIFICATE_BATCH_LOCKDOWN_AND_VALIDATION.sql` → `105V_CERTIFICATE_BATCH_LOCKDOWN_VERIFICATION.sql`. *(Confirm `5/5` ok.)*
   - Run `106_VARIANT_ENQUIRY_CONTACT_CONSENT.sql` → `106V_VARIANT_ENQUIRY_CONTACT_CONSENT_VERIFICATION.sql`. *(Confirm `2/2` ok.)*
   - Confirm `102A_FIX_CHR0_RUNTIME_BUG.sql` / `102V` status on Staging (previously passed `11/11` per owner).
   - **Rollback paths:** `ROLLBACKS/104R_*.sql`, `ROLLBACKS/105R_*.sql`, `ROLLBACKS/106R_*.sql` (each tested in PGlite `sim_105_106.mjs` for `105R`/`106R`).
3. **Edge Function Secrets & Redeployment (Staging):**
   - Set/confirm `APPROVED_SMTP_HOSTS` (and optionally `ENFORCE_SMTP_ALLOWLIST=true` once populated), `ALLOWED_ORIGINS`, and `PUBLIC_SITE_URL`.
   - Deploy `admin-secure-ops`, `payment-gateway`, and `whatsapp-messaging` to Staging `uygidabjpzbcmmgwnrku`.
   - Keep live Razorpay charges, Meta WhatsApp sending, and Google Sync disabled unless explicitly approved.
4. **Frontend Preview Deployment (Vercel Preview / Staging):**
   - Deploy updated branch to Vercel Preview pointed at Staging (`uygidabjpzbcmmgwnrku` — `envGuard.mjs` verifies zero prod cross-link).
5. **Mandatory Staging Verification Checklist (Before Any Prod Action):**
   - Customer login / signup / OAuth callback error handling / `ProfilePage` password policy enforcement.
   - Variant trek enquiry (e.g., Gokarna / Kudremukh) with WhatsApp opt-in → confirm row created in `whatsapp_consents` and `contactSaved` reflects reality.
   - `/review` open submission + photo upload (JPG/PNG) → confirm 2-segment path stored and signed URL renders cleanly; confirm `.svg` rejected.
   - Admin Control Room (`/control-room`): lazy tab loading works without `ChunkLoadError`, `GroupUpdatesView` includes plan participants, `WhatsAppCommunicationView` reads `preferred_contact_channel`, `TicketBookingManagementView` shows error banner if a query fails, `ops_save_google_integration` & `ops_retry_failed_campaign_emails` no longer throw `42501`, `ops_invite_trek_lead` rejects mismatched `user_id`, certificate batch direct `UPDATE` returns `42501`, blank `recipient_email` rejected by approve RPC.
   - Trek Lead Portal (`/trek-lead`): clicking participants does not trigger refetch storm; evidence upload rejects spoofed non-image MIME; dedicated Trek Lead error boundary text displays on simulated failure.
   - Mobile `375×812` & Desktop `1280×800` visual check on Chrome/Safari/Firefox.

---

## 3. Exact Production Rollout Sequence (Second — Only After Staging Green & Owner Sign-Off)

> [!WARNING]
> Production (`nyeuhreixmpajemmhhwb`) **co-hosts 7 tables for another application**. Never run Staging SQL files (`104`/`105`/`106`) on Production (their identity gates abort automatically). Only use the verified `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/` package for the `/review` rollout.

1. **Owner Approvals:** Complete Decisions **A–G** from [76_OWNER_DECISIONS_AND_RELEASE_CHECKLIST.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/FINAL_PENDING_WORK/76_OWNER_DECISIONS_AND_RELEASE_CHECKLIST.md) (confirm backup/PITR timestamp, 5 trek-lead names, guest rate limit, admin email policy, interim notes rule, `02_PROD`/`03_PROD` timing).
2. **Pre-Rollout Backup & Snapshot:** Confirm Supabase PITR/daily backup timestamp AND execute `00_PROD_REVIEW_PREFLIGHT.sql` + `00S_PROD_PRE_ROLLOUT_SNAPSHOT.sql` (download CSV/JSON snapshot off-Supabase).
3. **Production Review SQL (`01_PROD`):** Execute `01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` → `01V_PROD_REVIEW_READINESS_VERIFICATION.sql` (confirm `33/33` ok with moderator count noted).
   - **Rollback:** `ROLLBACKS/01R_PROD_REVIEW_SUBMISSION_ROLLBACK.sql` (verify against `00S` snapshot).
4. **Deploy Frontend & Edge Functions to Production:**
   - Verify `npm.cmd run build:production` + live sitemap + `scan:secrets` in Vercel/CI.
   - Deploy `admin-secure-ops`, `payment-gateway`, and `whatsapp-messaging` to `nyeuhreixmpajemmhhwb` (with `APPROVED_SMTP_HOSTS` confirmed before flipping `ENFORCE_SMTP_ALLOWLIST=true`).
   - Verify `/review` loads without "database migration pending" banner, photo upload path matches signed URL, and existing customer/booking/admin flows remain healthy.
   - **Note on `53` Staging-only RPCs:** Features depending on Staging-only RPCs (including `105`/`106` equivalents and the 5 missing review/lead admin RPCs noted in Report 77) must be ported incrementally in reviewed, single-purpose Production scripts — **do not assume they exist on Production yet**.
5. **Optional Phase 2 Production Locks (ONLY AFTER frontend w/ `get_my_reviews()` is live):**
   - Optional `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql` (Decision E).
   - Optional `03_PROD_LOCK_CUSTOMER_PRIVATE_COLS_OPTIONAL.sql` (Decision D).
   - Re-run `01V_PROD_REVIEW_READINESS_VERIFICATION.sql`.
6. **Rollback Triggers & Plan:**
   - **Frontend regression:** Promote previous Vercel deployment instantaneously from Vercel dashboard (`vite:preloadError` guard handles one automatic chunk-skew reload).
   - **Edge Function regression:** Redeploy previous Edge Function commit tag (`admin-secure-ops`, `payment-gateway`, `whatsapp-messaging`).
   - **Database regression:** Execute exact paired `*R_*.sql` rollback script (only after verifying zero dependent newer rows/objects) or restore from `00S` snapshot / Supabase PITR (coordinate with the co-hosted application owner before any PITR!).

---

## 4. CI/CD Workflow Activation

- Created read-only workflow: [.github/workflows/ci.yml](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/.github/workflows/ci.yml).
- Runs on PRs/pushes: dependency install, `scan:secrets`, `validate:sql` *(currently skips parser until `@libpg-query/parser` is added to `devDependencies`)*, `check_rpc_contracts.mjs`, core Node test suites + `test_tech_completion_fixes.mjs`, and non-blocking `npm audit --audit-level=high`.
- **Activation steps:** Commit `.github/workflows/ci.yml` on an approved branch, verify run logs on GitHub Actions, then optionally add ESLint, `deno check`, `@libpg-query/parser`, and Playwright E2E jobs as blocking PR checks.

---

## 5. Pre-Production Owner Approval Checklist

- [ ] Approve Staging execution of `104`, `105`, `106` (and confirm `102A`/`102V`).
- [ ] Approve Edge Function redeploy to Staging (`admin-secure-ops`, `payment-gateway`, `whatsapp-messaging`) + configure `APPROVED_SMTP_HOSTS` / `ENFORCE_SMTP_ALLOWLIST`.
- [ ] Approve Staging Preview frontend deploy & multi-account QA pass.
- [ ] Sign Decisions A–G for Production `00S` → `01_PROD` → `01V` (and optional `02_PROD`/`03_PROD`).
- [ ] Approve or defer major upgrades: `vite` (`5.x` → `8.x`), `react-router-dom` (`6.x` → `7.x`), `@studio-freight/lenis` → `lenis`.
- [ ] Approve CDN/Storage migration plan for `public/` media (`164.39 MB`).
- [ ] Approve observability (Sentry + uptime monitor) and automated off-site `pg_dump` + restore drill environment.
- [ ] Sign off `src/config/complianceConfig.js` legal details before flipping `approvedForPublication: true`.
- [ ] Confirm go-live / keep-disabled decision for Razorpay, Meta WhatsApp Cloud API, and Google Sync.
- [ ] Approve reconciliation of `test_ny27_static_availability.mjs` (`U-1`) and repo hygiene cleanup (`IMG-20251221-WA0049.jpg`, nested `node_modules`, old review PNGs, legacy `Footer.jsx`, Netlify `_headers`/`_redirects`).
