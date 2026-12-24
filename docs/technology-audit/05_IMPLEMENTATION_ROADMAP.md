# 05 — Implementation Roadmap (Anthariksha Trekkers)

**Audit Date:** 2026-12-22
**Goal:** Move Anthariksha Trekkers from **`~61%` weighted completion** to **production-grade `95%+` engineering completion** through safe, approval-gated phases (strictly excluding SEO/marketing).

> [!IMPORTANT]
> **Do not execute any code, SQL, or deployment step below without explicit owner approval.** All database changes target **Staging first** (`uygidabjpzbcmmgwnrku`), and Production (`nyeuhreixmpajemmhhwb`) shares its DB with 7 other-app tables.

---

## Exact Implementation Sequence

### Phase 0 — Owner Decisions & Immediate Triage *(0.5 day; zero code yet)*
- **Approvals needed:** Decisions **A–G** from Reports `76`/`77`:
  - **G**: Authorize Production `00_PROD`, `00S`, `01_PROD`, `01V` (with verified Supabase backup/PITR timestamp!).
  - **B**: Confirm/correct the 5 trek-lead first names currently in `01_PROD:215-221` (`Manoj`, `Harsh`, `Hari Krishna`, `Sunil`, `Devaraju`).
  - **C**: Confirm guest review rate limit (`3/hr/email` vs IP/CAPTCHA layer).
  - **A**: Confirm admin reviewer-email read access policy (`aal2` vs column lock).
  - **D**: Accept interim staff rule (no sensitive text in `internal_moderation_notes`) until frontend `get_my_reviews()` deploys + `03_PROD` approval.
  - **E**: Approve/defer `02_PROD` (drop `testimonials_admin_write`).
  - **F**: Approve Vercel deploy order (after DB migrations!).
- **Exit gate:** Written owner sign-off + confirmed Production Backup/PITR snapshot + `00S` CSV downloaded.

### Phase 1 — Critical Runtime & Security Bugfixes *(2–4 days; Local + Staging)*
1. **Fix `admin-secure-ops/operationsOps.ts` crashes (`GAP-C01`, `GAP-C02`, `GAP-H07`, `GAP-H09`):**
   - Remove all 11 `.catch(() => {})` calls on PostgREST builders (use `try/catch` or `{ error }`).
   - Switch `adminClient.rpc()` → `userClient.rpc()` at `L928` & `L955`.
   - Verify `body.user_id` matches `leadEmail` in `ops_invite_trek_lead` (`L516-553`).
   - Centralize `https://antharikshatrekkers.com` + verified support email (replace `.vercel.app`).
2. **Fix `src/lib/reviews.js:424-427` photo upload double-nesting (`GAP-C03`):**
   - Use `platformClient.storage.uploadToPath(REVIEW_BUCKET, path, file, mime)` (or pass folder `reviews/${uidSeg}` and return `res.path`). *Must preserve existing protected changes in `reviews.js`!*
3. **Fix `src/lib/spreadsheetImport.js:76-145` zip-bomb DoS (`GAP-H03`):**
   - Stream byte cap in `inflateRawBytes()` + bounds check `localHeaderOffset` / `dataStart + compressedSize`.
4. **Fix `operationsOps.ts:344-490` campaign worker (`GAP-H02`):**
   - Atomic row claim (`queued → processing` / `FOR UPDATE SKIP LOCKED`), DB-sourced `is_marketing`, unified suppression tables (`marketing_suppression_list` + `user_marketing_preferences`), paginate completion check, CRLF check on `camp.subject`.
5. **Fix frontend high-impact bugs (`GAP-H05`, `GAP-H06`, `GAP-H08`, `GAP-M07`):**
   - `GroupUpdatesView.jsx:115` include `trek_id` (join `trek_lead_plans`).
   - `WhatsAppCommunicationView.jsx:183` read `contact_channel`.
   - `ProfilePage.jsx:144-158` enforce `customerPasswordProblems()` + `describeAuthError()`.
   - `MyBookingsPage.jsx:567` null-guard `p.payment_method`.
   - `AccountPages.jsx:113` add `.catch()` + unmount guard.
   - `ScrollManager.jsx:45-53` guard `decodeURIComponent` + cancel timer/rAF.
6. **Upgrade vulnerable dependencies (`GAP-C05`):**
   - Upgrade `nodemailer` in `admin-secure-ops/index.ts:5` to patched release.
   - Upgrade `vite` (v6.4.6+ / v8.x verified), tighten/upgrade `react-router-dom` (target patched `7.18.8+` w/ full route QA), replace `@studio-freight/lenis` with `lenis`.

### Phase 2 — High-Priority Consent, Access Control & Edge Hardening *(3–5 days)*
1. **Fix variant booking WhatsApp consent drop (`GAP-H01`):**
   - Extend `customer_submit_booking_enquiry_variant` (new migration) to accept & store `contact_channel`, `whatsapp_number`, consents + update `src/lib/bookingService.js:235-258`.
2. **Close `101` certificate batch direct-UPDATE bypass (`GAP-H04`):**
   - New Staging migration revoking approval-column/table `UPDATE` from `authenticated`, adding `review_id` FK, rejecting blank `recipient_email`.
3. **Harden `bookingOps.ts`, `payment-gateway`, `whatsapp-messaging`, `operationsOps.ts` (`GAP-M09`, `GAP-M10`, `GAP-M12`):**
   - Handle `23505`, persist `payment_id`, server-derive `customer_signin_notify` idempotency key, assert `booking_id` ownership, tighten PDF check.
   - Require `getUser()` on `payment-gateway` `config`, guard `amount != null`, enforce stream byte caps, add DB-backed `consume_rate_limit` across Edge Functions (incl. `whatsapp-messaging`).
   - Enforce `access_expires_at` in `ops_notify_collection_submitted`, block self-marked `verified` sender, move Trek Lead token out of URL query string / fix `NaN` expiry / `Date.now()` idempKey, fix cert pagination, redact raw SMTP/Postgres error strings.
   - Sandbox `GroupUpdatesView.jsx:834` email preview in `<iframe sandbox="">`, block `//` in `markdown.jsx`, restrict `whatsapp_url` domains, require `APPROVED_SMTP_HOSTS` in prod, tighten CSP `connect-src`.
4. **Fix `TrekLeadPortal`, `BookingModal`, `PrivacyDashboardPage`, ErrorBoundaries & A11y (`GAP-M04`, `GAP-M06`, `GAP-M08`, `GAP-M13`):**
   - Break `selectedParticipantId` refetch loop, add magic-byte `validateImageFile()`, decide Trek Lead MFA policy.
   - Move `recordLegalAcceptances()` after enquiry success, block modal close while busy, delay `URL.revokeObjectURL()`, validate guardian email/DOB.
   - Wrap app shell in root ErrorBoundary + `vite:preloadError` reload + dedicated Trek Lead boundary + fix `ProtectedCustomerRoute` query/hash preservation.
   - Add `htmlFor`/`id`, roster labels, `role="status"`/`role="alert"`.
5. **Legal compliance confirmation (`GAP-M11`):** Owner/counsel fill `complianceConfig.js` and flip `approvedForPublication` only once legally reviewed.

### Phase 3 — Database Governance & Staged Production Rollout *(3–6 days; Owner-Executed SQL)*
1. **Production immediate review fix (`GAP-C04`):** Execute `00_PROD` → `00S` → `01_PROD` → `01V` on `nyeuhreixmpajemmhhwb`. Smoke-test `/review`.
2. **Staging catch-up:** Reconcile & execute pending Staging migrations (`104`/`104V`, `102A`/`102V`, and review `54, 58, 60, 64, 65, 78, 80, 82, 90–95`), remove/archive superseded `84`.
3. **Deploy updated frontend** (including `reviews.js` `get_my_reviews()`, `uploadToPath()`, `adminAddEditorialTestimonial()`, Phase 1–2 fixes) to Staging preview first, verify, then Vercel Production.
4. **Optional Phase 2 Production locks (only after frontend live + owner approval):** `02_PROD` (Decision E) and `03_PROD` (Decision D), then re-run `01V`.
5. **Close Production-vs-Staging drift (`GAP-H10`):** Port missing 5 review/lead admin RPCs + approved Stages `43+` incrementally in reviewed, single-purpose scripts; reconcile undocumented `bookings.booking_code`/`trek_name` into canonical `supabase/migrations/` baseline; adopt `SET search_path = pg_catalog, pg_temp` everywhere and explicit `revoke ... from anon`.
6. **Optional live integrations (`GAP-M15`):** Enable Razorpay (`payment-gateway` + checkout UI), Meta WhatsApp sending, Google Drive/Gmail/Sheets sync **only** after credentials, webhooks, and legal sign-off.

### Phase 4 — Performance, Bundle Splitting & Media Optimization *(2–4 days)*
- `React.lazy()` all ~40 admin screens inside `Dashboard.jsx` (target `AdminRouter` < 250 KB/chunk).
- Split homepage eager festival engine (~350 KB) and `pdfDocument.js` out of `index` chunk (target `index` < 350 KB).
- Split `andhraPradeshItineraries` (475.8 KB) / state datasets per route.
- Fix `Dashboard.jsx:479` wildcard Realtime (scoped tables + debounce) and `TicketBookingManagementView.jsx:111` (per-tab lazy queries + pagination + error banners).
- Offload `public/` `.mp4` videos (64.8 MB) to CDN/Storage; compress `.jpg`/`.png`/`.webp` images (99.6 MB → `<15 MB` target), remove spaces/trailing spaces from filenames, add cache headers for root media, scope hero `<link rel="preload">` to homepage only.

### Phase 5 — DevOps, CI/CD, Observability & Backup/DR *(3–5 days)*
- Add `.github/workflows/ci.yml`: `npm ci`, ESLint, `deno check`, `npm run build`, `scan:secrets`, `npm audit --audit-level=high`, `@libpg-query/parser` `validate:sql` across **all** SQL dirs, Vitest + PGlite SQL sims, pre-deploy RPC contract check.
- Integrate Sentry (with PII scrubbing) + uptime/synthetic monitoring + error/5xx alerting.
- Implement automated off-site `pg_dump` (scoped cleanly for Anthariksha tables on shared Prod DB) + verify Supabase PITR + upgrade Edge backup KDF to HKDF + **execute and document a real restore drill** (`restorable_verified: true`).
- Align `supabase/config.toml` vs local linking (`supabase/.temp/project-ref`), env examples, and `PENDING_EXECUTION/README.md`.

### Phase 6 — Real Automated E2E Testing & Repo Hygiene *(3–5 days)*
- Add Vitest (unit/contract) and Playwright E2E targeting Staging preview (Auth, Booking+Consent, Reviews+Upload, Admin Control Room+MFA, Trek Lead, Mobile `375×812`, Cross-Browser).
- Add CI Postgres concurrency test for campaign batch worker & `email_events` `23505`.
- Reconcile `test_ny27_static_availability.mjs` (`U-1`), wire all active scripts cleanly, remove dead reference to `test_ticket_payload.mjs`.
- Clean repo hygiene (after owner sign-off): remove unused Netlify `public/_headers`/`_redirects`, legacy `Footer.jsx`, duplicate `.gitignore` entries, stray `IMG-20251221-WA0049.jpg`, 75.45 MB nested `node_modules`, 50.71 MB old review screenshots, colliding `74_*`/`76_*` doc names, stale merged Git branches.

---

## Summary of Files & Approvals Required

- **Application files requiring changes:** `supabase/functions/admin-secure-ops/{index.ts,handler.ts,operationsOps.ts,bookingOps.ts,emailTemplates.ts}`, `supabase/functions/payment-gateway/{handler.ts,razorpay.ts}`, `supabase/functions/whatsapp-messaging/handler.ts`, `src/lib/{reviews.js,bookingService.js,spreadsheetImport.js,groupTemplates.js,markdown.jsx,customer.js,auth.js,hooks.js,pdfDocument.js,resilience.js,ticketPayload.js}`, `src/services/platform/{platformClient.js,contracts.js}`, `src/admin/{Dashboard.jsx,AdminRouter.jsx,Login.jsx,modules/GroupUpdatesView.jsx,modules/WhatsAppCommunicationView.jsx,modules/TicketBookingManagementView.jsx,modules/ThemeStudioView.jsx}`, `src/trekLead/TrekLeadPortal.jsx`, `src/components/{BookingModal.jsx,auth/CustomerAuthPanel.jsx}`, `src/modules/design_team/pages/{ProfilePage.jsx,MyBookingsPage.jsx,AccountPages.jsx,PrivacyDashboardPage.jsx,HomePage.jsx,PlanTrip.jsx,UnsubscribePage.jsx}`, `src/modules/reviews/ReviewPage.jsx`, `src/app/{AppRouter.jsx,ScrollManager.jsx}`, `src/App.jsx`, `src/config/complianceConfig.js`, `package.json`, `package-lock.json`, `index.html`, `vercel.json`.
- **Database changes requiring owner approval:** Production `01_PROD` (+ `00S` / `01V`), optional `02_PROD` / `03_PROD`, Staging `104` / `102A`, new migration for variant WhatsApp consent, new migration closing `101` direct `UPDATE` bypass, incremental Production port of Steps `43+` & 5 missing admin RPCs, `supabase/migrations/` consolidation.
- **Infrastructure changes requiring owner approval:** GitHub Actions CI/CD secrets & workflows, Vercel env vars/CSP/cache updates & deploy promotion, Sentry & uptime provider onboarding, CDN/Storage migration for `.mp4` videos, automated off-site backup storage & restore drill environment, Razorpay/SMTP/Meta/Google Edge secrets when ready.
- **Total Estimated Engineering Effort:** **~16–29 engineering days** (excluding legal review wait time and optional live payment/WhatsApp vendor onboarding).
