# 100 — Phase 1: Booking Lifecycle, Operations Control & Data Integrity Report

**Date:** 25 Dec 2026 (IST)  
**Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Branch / HEAD:** `release/anthariksha-dec-2026` @ `9c5dda3350de68f2ec9eac688228a34c51873d4e` (`origin/main` untouched at `0aabbc870d21992ea209b6af5de8d0b00e285cc6`)  
**Environments:** Staging `uygidabjpzbcmmgwnrku` · Production `nyeuhreixmpajemmhhwb` (`https://antharikshatrekkers.com/`)  
**Predecessor Baseline:** [docs/technology/101_MASTER_OPERATIONAL_COMPLETION_REPORT.md](../technology/101_MASTER_OPERATIONAL_COMPLETION_REPORT.md) through [107_FULL_PROJECT_RELEASE_READINESS.md](../technology/107_FULL_PROJECT_RELEASE_READINESS.md) (`112 / 181` = `61.9%` local readiness)  
**Boundary:** **Phase 1 only.** Phase 2 has **NOT** been started.

---

## 1. Executive Summary & Change Control

Phase 1 hardened the customer booking lifecycle, cancellation/refund idempotency, late-capture payment safety, Trek Lead operations authorization (`SEC-O1`), single-use assignment link tokens, guide/outbox reliability, and database integrity guards **entirely locally**.

**Strict Safety Controls Observed:**
- Zero commits, pushes, merges, force-pushes, or destructive Git commands (`reset`, `clean`, `stash`, `checkout`).
- Zero hosted SQL executed against Staging or Production.
- Zero Vercel, Supabase Auth, Edge Function, or Production deployments/edits.
- Zero live Razorpay charges, refunds, emails, or WhatsApp messages.
- Zero changes to trek prices (`Kyatanamakki`, `Manali`, and all 25 `Without Transport` fares remain unconfigured / `"On enquiry"`).
- Zero modifications to Claude's `docs/digital-growth/*` files or separate SEO worktrees (`D:\AT\anthariksha-seo-phase2`, `D:\AT\anthariksha-seo-sprint-a`).
- Synthetic non-PII fixtures only in all tests and simulations.

**Working Tree Delta (before creating this report):**
- `git status --short`: `115` lines (`64` modified tracked files, `51` untracked files; all prior uncommitted work preserved).
- Phase 1 code/SQL edits (`9` tracked modified files): `285 insertions(+), 84 deletions(-)`, plus `4` new files (`112_`, `112V_`, `112R_`, `scripts/test_phase1_booking_ops.mjs`) and this report.

---

## 2. Phase 1 Changes Implemented

| # | Area | File | Change Summary | Status |
|---|---|---|---|---|
| 1 | Legacy Booking Caller | `src/components/Batches.jsx` | Imports `TREKS` from `../data/trekCatalog.js`; selects `slug, region, offer_price, availability_status, bookable`; passes complete structured trek payload (`id`, `slug`, `name`, `region`, `priceInr`, `offerPriceInr`, `availabilityStatus`, `bookingAllowed`, `supportsTransportVariants`, `packageVariant: 'with_transport'`, `durationDays`, `departures: []`) to `openBooking(...)`. | `VERIFIED COMPLETE` (local) |
| 2 | Dirty Form Preservation | `src/components/BookingModal.jsx` | Added `seededForRef` (`${trek.id}:${trek.packageVariant}:${user.id}`) and narrowed effect dependency from `[trek, user]` to `[trek, user?.id]` so Supabase token refreshes do not wipe in-progress user inputs. | `VERIFIED COMPLETE` (local) |
| 3 | Multi-Cancellation & Refund Display | `src/modules/design_team/pages/MyBookingsPage.jsx` | Replaced `.find()` with `.filter()` for both `state.cancellations` and `state.refunds`; renders all linked refunds per cancellation plus standalone refunds; gates `"Request Cancellation"` on `!hasOpenCancel` (`requested \| under_review \| approved`). | `VERIFIED COMPLETE` (local) |
| 4 | Admin Cancellation Guard | `src/admin/modules/TicketBookingManagementView.jsx` | `CancellationPanel` rejects already-finalized (`approved \| rejected`) requests, rejects `decision === 'rejected'` paired with approved/payout refund statuses, and rejects `decision === 'rejected'` with `amountPaise > 0`. | `VERIFIED COMPLETE` (local) |
| 5 | Atomic Guide Sync | `src/admin/modules/TrekLeadParticipantSheetPanel.jsx` | Reordered `trek_lead_plan_guides` sync to **insert-first**, then delete `oldIds`, rolling back `newIds` if deleting old guides fails (prevents destructive empty-guide state on insert failure). | `VERIFIED COMPLETE` (local) |
| 6 | Departure Booking Filter | `src/admin/modules/TrekLeadManagementView.jsx` | Filters booking dropdown strictly to `b.trek_id === activeDep.trek_id` and displays `trek_date` alongside booking info. | `VERIFIED COMPLETE` (local) |
| 7 | Pre-RPC Token Scrub | `src/trekLead/TrekLeadPortal.jsx` | Moved `sp.delete('token')` + `window.history.replaceState(...)` **before** awaiting `resolve_lead_plan_token` so React 18 StrictMode double-mounts and concurrent navigations cannot replay/burn a single-use token or leak it via `Referer`. | `VERIFIED COMPLETE` (local) |
| 8 | Outbox Claim & Token Revoke | `supabase/functions/admin-secure-ops/operationsOps.ts` | `ops_process_lead_outbox` atomically claims rows via `.update({ status: 'processing' }).eq('id', q.id).eq('status', 'queued').select('id').maybeSingle()`. `ops_send_lead_plan_assignment` revokes prior `trek_lead_plan_tokens` **only** when `deliveryStatus === 'sent'` (prevents lockout when send fails or provider is unconfigured). | `IMPLEMENTED — NOT FULLY VERIFIED` (unit/static tested; live Edge deploy pending) |
| 9 | SQL `111` Overflow Guards | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/111_TREK_TRANSPORT_VARIANT_PRICING.sql` | Guarded post-add `(v_subtotal::bigint + v_additional::bigint + v_tax::bigint) > 2147483647` in both `fn_resolve_trek_variant_price` and `_booking_quote_variant`, and guarded `promo_price_inr::bigint * 100`. | `VERIFIED COMPLETE` (local PG 17.8 parse + static test; hosted SQL pending) |
| 10 | SQL `112` Hardening Package | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/112_BOOKING_LIFECYCLE_AND_SECURITY_HARDENING.sql`, `112V_...sql`, `ROLLBACKS/112R_...sql` | Closes `SEC-O1`, closed-order late capture, cancellation idempotency & decision guard + `booking_status_history`, `trg_bookings_status_transition_guard`, and single-use `trek_lead_plan_tokens.used_at` + `VOLATILE` `resolve_lead_plan_token`. See Section 4. | `IMPLEMENTED — NOT FULLY VERIFIED` (PGlite `13/13` + PG 17.8 parse; hosted Staging pending) |
| 11 | Phase 1 Regression Suite | `scripts/test_phase1_booking_ops.mjs` | 12 automated checks verifying all Phase 1 fixes, ordering invariants, SQL `105` **N-5**, SQL `111` overflow guards, and SQL `112`/`112V`/`112R` contracts (synthetic non-PII). | `VERIFIED COMPLETE` (`12/12 PASS`) |

*(Prior local fixes from Reports `101`–`107` remain preserved and re-verified in the build/test pass: `ticketPayload.js:14`, `EmailConfigurationView.jsx`, `bookingOps.ts` template allowlist & `safeAwait` removal, `AdminRouter.jsx:257`, `useAdminCatalogue.js` insert-first itinerary sync, `TrekLeadManagementView.jsx` bus seat double-count fix, `BookingModal.jsx` `noValidate` checks, `105_` **N-5**, `109R_` **N-6** warning, `5` core `canMutateFn()` RBAC scopes, `booking_documents` error surfacing, CSV `\t\r\n`, and `ReviewModerationView.jsx` `noopener noreferrer`.)*

---

## 3. Explicit Re-Audit Checklist (Prompt §5 Items 1–9)

| # | Re-Audit Item | Status | Evidence & Notes |
|---|---|---|---|
| 1 | Legacy `Batches.jsx` incomplete booking payload | `VERIFIED COMPLETE` (local) | Passes structured object including `slug`, `region`, `priceInr`, `offerPriceInr`, `availabilityStatus`, `bookingAllowed`, `supportsTransportVariants`, `packageVariant`, `durationDays`, `departures`. Tested in `test_phase1_booking_ops.mjs` (`01`). |
| 2 | SQL `105` approved-batch participant move (**N-5**) | `IMPLEMENTED — NOT FULLY VERIFIED` | `v_new_parent_status` fix in `105_` + `105V_` check `06`; prior PGlite sim `8/8 PASS` (Report `104`), PG 17.8 parse `0` errors (`16` stmts / `1` stmt). Hosted Staging execution pending (`H-1`). |
| 3 | SQL `109` Edge Function rollback dependency (**N-6**) | `IMPLEMENTED — NOT FULLY VERIFIED` | Paired-rollback warning header documented in `ROLLBACKS/109R_PHASE2_BACKEND_SCHEMA_ROLLBACK.sql` (Report `104`). |
| 4 | SQL `111` backend validation requirements | `PARTIALLY COMPLETE` | Post-add `bigint` overflow guards (`2147483647`) and `promo_price_inr::bigint * 100` added & PG 17.8 parsed (`30` stmts). Remaining gap: client JSON casts at lines `602` (`::uuid`), `603` (`::integer`), `623` (`::date`) are not pre-validated with regex, so malformed input yields `22P02`/`22007` instead of `22023`. |
| 5 | Unconfigured `without_transport` fares (`0/25`) | `BLOCKED` | Preserved safe `"On enquiry"` across all 25 treks (confirmed by Chrome E2E `25/25`). Requires owner pricing decision **`D-31`** (also `Kyatanamakki` ₹4,499 DB vs ₹3,299 static and `Manali` ₹25,999 DB vs ₹18,999 static). |
| 6 | Inconsistent booking state transitions, cancellation idempotency & late capture | `IMPLEMENTED — NOT FULLY VERIFIED` | UI `'new'\|'contacted'` fixed; `MyBookingsPage` multi-cancel/refund display + `CancellationPanel` guards fixed; DB-level `trg_bookings_status_transition_guard`, `admin_process_cancellation_refund` finalized/rejected/history guards, and `svc_payment_record_event` closed-order late-capture guard authored in SQL `112_` and verified in PGlite (`13/13 PASS`). Hosted Staging execution pending. |
| 7 | Non-atomic delete-before-insert itinerary / guide sync | `VERIFIED COMPLETE` (local) | **Both** fixed: `useAdminCatalogue.js:133-195` (`trek_itinerary_days`) and `TrekLeadParticipantSheetPanel.jsx:235-263` (`trek_lead_plan_guides`) insert first and roll back new IDs on delete error. |
| 8 | RPC frontend/DB contract mismatches | `VERIFIED COMPLETE` (local) | `check_rpc_contracts.mjs`: `122` unique RPCs, `415` SQL functions defined, `0` missing. Previously broken `ticketPayload.js:14`, `EmailConfigurationView.jsx`, `bookingOps.ts`, `TrekLeadPortal.jsx:223`, `AdminRouter.jsx:257` all resolved. |
| 9 | Server-side validation for allocation, pricing, capacity | `PARTIALLY COMPLETE` | Pricing/variant server resolver (`111_`), campaign `_departure_seats`, bus seat double-count fix, and booking trek filter are implemented. **Gap:** regular (non-campaign) treks still lack server-side seat capacity enforcement at booking submission. |

---

## 4. SQL `112_` Package Specification (`STAGING ONLY`)

Files created under `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/`:
- `112_BOOKING_LIFECYCLE_AND_SECURITY_HARDENING.sql` (`21` statements, `5` functions, `1` `DO` block; wrapped in `begin; ... notify pgrst, 'reload schema'; commit;`)
- `112V_BOOKING_LIFECYCLE_AND_SECURITY_VERIFICATION.sql` (read-only, `7` checks using explicit `::text` casts / `format()` to avoid PG `42725`)
- `ROLLBACKS/112R_BOOKING_LIFECYCLE_AND_SECURITY_ROLLBACK.sql` (`19` statements, `4` functions, `1` `DO` block; restores exact Step `33`/`60`/`99` definitions and drops trigger + `used_at`)

**Staging Identity Gate:** All three files enforce the 7-marker Production abort check (`attendance_audit`, `attendance_logs`, `extension_completion_logs`, `institution_holidays`, `rotation_extensions`, `rotation_schedule_import_rows`, `rotation_schedule_imports`). Tested in PGlite (`12_prod_marker_table_aborts_112`).

**Hardening Items Included:**
1. **`SEC-O1` — `public.fn_can_manage_trek_operations()`:** Closes the Step `99` bypass where `has_admin_role(...)` and `operations_manager` skipped session/MFA verification. Branches 1 & 2 require `admin_session_valid() and admin_mfa_satisfied()`. Branch 3 (`trek_lead_profiles.role_tier = 'operations_manager'`) requires `coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'`.  
   > **Operational Prerequisite:** Enroll MFA (`aal2`) on any Staging `trek_lead_profiles` row with `role_tier = 'operations_manager'` **before** running `112_`.
2. **Closed-Order Late Capture — `public.svc_payment_record_event(...)`:** Exact 10-arg signature preserved (`service_role` only). Routes captures on `o.status in ('cancelled', 'expired', 'needs_review')` to `needs_review` + `audit_log` (`gateway_event_needs_review`) without calling `_payment_apply_to_booking`. Preserves retry captures on `o.status = 'failed'` (unless the booking itself is cancelled).
3. **Cancellation Idempotency & Audit — `public.admin_process_cancellation_refund(...)`:** Exact 8-arg signature preserved. Rejects re-processing `'approved' | 'rejected'` cancellations (`22023`), rejects invalid `p_refund_status`, rejects `p_decision = 'rejected'` with approved/payout refund statuses or `amount > 0`, prevents double-cancelling an already-cancelled booking, and writes `public.booking_status_history` on every decision.
4. **Terminal State Trigger — `trg_bookings_status_transition_guard`:** `BEFORE UPDATE OF status ON public.bookings`. Blocks `cancelled -> new | contacted | confirmed | completed` and `completed -> new | contacted | confirmed` (`22023`). Allows same-status updates, normal forward transitions, `completed -> cancelled` (for authorized post-trek refunds), and `service_role` recovery scripts.
5. **Single-Use Assignment Tokens — `trek_lead_plan_tokens.used_at` + `VOLATILE resolve_lead_plan_token(text)`:** Uses `FOR UPDATE OF t`. Returns `token_already_used` if `used_at IS NOT NULL`. Stamps `used_at = now()` only when redeemed by the assigned lead (`v_row.user_id = auth.uid()`), so an operations manager previewing the URL does not consume the lead's link, while a consumed token cannot be replayed by anyone.

---

## 5. Customer Booking Lifecycle End-to-End Status

| Stage | Status | Notes |
|---|---|---|
| Discovery & trek detail routes (`25/25`) | `VERIFIED COMPLETE` (local) | Chrome E2E `25/25`, unknown slugs `4/4` `noindex`, `0px` mobile overflow. |
| Departure & participant selection | `PARTIALLY COMPLETE` | `Batches.jsx` fixed; no customer add-ons selector; regular-trek capacity not enforced server-side. |
| Contact & form validation (`BookingModal`) | `VERIFIED COMPLETE` (local) | `noValidate` checks + dirty-form preservation (`seededForRef`) + `packageVariant` wired. |
| Transport selection & pricing | `BLOCKED` (business data) | `With Transport` works; `Without Transport` safe `"On enquiry"` (`0/25` configured — **`D-31`**). |
| Coupon reservation & quote preview | `IMPLEMENTED — NOT FULLY VERIFIED` | SQL `111_` overflow-guarded & PG 17.8 parsed; hosted Staging execution pending. |
| Booking submission RPC & ticket payload | `VERIFIED COMPLETE` (local) | `ticketPayload.js:14` fixed; `bookingOps.ts` template allowlist & `safeAwait` fixed. |
| Online payment gateway (Razorpay) | `PARTIALLY COMPLETE` | Late-capture guard authored (`112_`), `req.text()` wrapped; Razorpay checkout UI off, `refund.*` webhook, `svc_payment_expire_orders` scheduler, and `rzp_test_`/`rzp_live_` guard not yet implemented. |
| Customer booking history & cancellation | `VERIFIED COMPLETE` (local) | `MyBookingsPage.jsx` shows all cancellations & refunds; valid statuses + `!hasOpenCancel` gating; no customer reschedule/modify flow yet. |
| Completion certificates (`105_` **N-5**) | `IMPLEMENTED — NOT FULLY VERIFIED` | PGlite `8/8` verified; hosted Staging `105_` pending. |

---

## 6. Verification & Test Evidence Ledger

| Check | Command / Script | Result |
|---|---|---|
| SQL `112_` PGlite PG17 Simulation | `scratch/pg-sim/sim_112_lifecycle.mjs` | **PASS (`13 / 13`)** — `112` forward, `112V 7/7`, `SEC-O1` admin/ops-mgr `aal1` denied & `aal2` allowed, expired/cancelled late capture → `needs_review` + `audit_log` + `paid=0`, normal capture applied, `rejected+refunded` blocked, duplicate cancellation blocked + history recorded, trigger blocks reversals & allows forward, single-use token preview preserved / consumed once / replay denied, 7-marker abort gate, `112R` clean rollback (`112V` `01`–`06` all false post-rollback). |
| PG 17.8 WASM SQL & PL/pgSQL Parse | `scratch/pg-parser/parse_phase1.mjs` | **PASS (`0` errors)** — `105` (`16` stmts, `3` fns, `2` do), `105V` (`1`), `111` (`30`, `6`, `2`), `111V` (`1`), `112` (`21`, `5`, `1`), `112V` (`1`), `112R` (`19`, `4`, `1`). |
| Offline Staging Build | `SITEMAP_OFFLINE=1 npm.cmd run build:staging` | **PASS (exit `0`)** — `217` static pages / `217` URLs. |
| Offline Production Build | `SITEMAP_OFFLINE=1 npm.cmd run build:production` | **PASS (exit `0`, `15.87s`)** — `217/217`, `index-Hj5bO__B.js` `658.88 kB` (`197.55 kB` gzip). *(Note: Vite informational warning persists that `pdfDocument.js` is statically imported elsewhere so `BookingModal` dynamic import does not split it.)* |
| Repo Regression Suite (`SEO_CHECK_DIST=1`) | `scratch/run_all_tests.mjs` + `scripts/test_phase1_booking_ops.mjs` | **PASS (`56 / 56`)** — Batch run passed `55 / 56` (only 2 regex assertions in the newly added `test_phase1_booking_ops.mjs` needed exact file patterns: `trekCatalog.js`, `newIds`, and `)` before `> 2147483647`). After fixing only the test file regexes (zero app/SQL edits), `test_phase1_booking_ops.mjs` passed **`12 / 12` (exit `0`)**. |
| SEO 42 Build Guard | `node scripts/test_seo_42.mjs dist` | **PASS (`14 / 14`, exit `0`)** |
| SEO 42 Live Chrome Check | `scratch/pw-qa/verify_seo_42_chrome.mjs` | **PASS (`8 / 8`, exit `0`)** |
| 25-Trek & Unknown-Slug Chrome E2E | `scratch/pw-qa/e2e_78_full.mjs` | **PASS (exit `0`)** — `25/25` treks, `4/4` unknown-trek checks, `mobileOverflow=0`, `pageErrors=0`, `unverifiedClaims=0`. |
| RPC Contract Check | `node scripts/check_rpc_contracts.mjs` | **PASS (exit `0`)** — `335` code files, `314` SQL files, `122` unique RPCs, `415` SQL defs, `0` missing (`66` Staging-only). |
| Platform Health Audit | `node scripts/audit_platform_health.mjs` | **PASS (exit `0`)** — `dangerousSinks: 0`, `legacyVercelRefs: 0`, `bareNoreferrer: 0`, `stagingSqlTotal: 264`. |
| Secret Scan | `npm.cmd run scan:secrets` | **PASS (exit `0`)** — `1,595` files, `0` blocking, `1` INFO public publishable anon key. |
| Hosted Staging / Production Runtime | Live SQL `102A → 112`, multi-role RLS, Razorpay test-mode | **BLOCKED / NOT TESTED** (change-control boundary; requires owner approval & Staging PITR). |

---

## 7. Updated Honest Completion Denominators

Compared against baseline [107_FULL_PROJECT_RELEASE_READINESS.md](../technology/107_FULL_PROJECT_RELEASE_READINESS.md) (`112 / 181` = `61.9%`):

| Domain | Baseline (Report `107`) | After Phase 1 | Local % | Delta Reason |
|---|---:|---:|---:|---|
| **Booking System** | `16 / 23` | **`18 / 23`** | **78.3%** | `+2`: `bookings.status` DB trigger guard (`112_`), cancellation idempotency/decision guard + history (`112_` & `CancellationPanel`); `Batches.jsx`, `BookingModal` dirty-form & `MyBookingsPage` multi-cancel hardened. |
| **Trek Operations** | `11 / 20` | **`13 / 20`** | **65.0%** | `+2`: atomic outbox claim + post-send token revoke (`operationsOps.ts`), single-use lead tokens (`112_`) + pre-RPC URL scrub; insert-first guide sync & trek booking filter hardened. |
| **Admin Panel** | `13 / 22` | `13 / 22` | **59.1%** | Unchanged (15 secondary zero-arg `canMutate()` files & silent load errors remain). |
| **Financial Integrity** | `10 / 15` | `10 / 15` | **66.7%** | Unchanged (`D-31`, `TicketCreationForm` tax mismatch, `Math.round(paise/100)` remain). |
| **Database & Backend** | `12 / 18` | **`14 / 18`** | **77.8%** | `+2`: `svc_payment_record_event` closed-order late-capture guard (`112_`), `111_` bigint post-add overflow guards + `112_` PG17 verified. |
| **Security** | `14 / 25` | **`15 / 25`** | **60.0%** | `+1`: `SEC-O1` MFA + `admin_session_valid()` + `aal2` in `fn_can_manage_trek_operations()`. |
| **Website Dev & SEO** | `18 / 22` | `18 / 22` | **81.8%** | Unchanged (`SEO 42` re-verified `14/14` + Chrome `8/8`). |
| **Performance (Lab)** | `3 / 8` | `3 / 8` | **37.5%** | Unchanged (deferred to later phase). |
| **Infrastructure & Reliability** | `6 / 14` | `6 / 14` | **42.9%** | Unchanged (`C-2`, `C-1`, `H-1`, `H-2` remain). |
| **Automated Testing** | `9 / 14` | **`10 / 14`** | **71.4%** | `+1`: `test_phase1_booking_ops.mjs` (`12/12`) + `sim_112_lifecycle.mjs` (`13/13`). |
| **Overall Local Readiness** | **`112 / 181` (61.9%)** | **`120 / 181`** | **66.3%** | **Hosted Staging / Production: NOT TESTED / NO-GO (Prod).** |

---

## 8. Remaining P1/P2 Backlog & Blockers

- **Business / Data (`BLOCKED`):** **`D-31`** (`Kyatanamakki` ₹3,299 vs ₹4,499; `Manali` ₹18,999 vs ₹25,999; `25/25` `Without Transport` fares), **`D-03`** (Skandagiri cutoff wording), **`D-27`/`D-35`**.
- **Booking & Payments (`PARTIALLY COMPLETE` / `NOT STARTED`):** Regular-trek seat capacity check; customer add-ons selector; customer reschedule/modify flow; Razorpay checkout UI enabled, `refund.*` webhook, `svc_payment_expire_orders` runner, `rzp_test_`/`rzp_live_` guard; `TicketCreationForm` `apply_configured_tax` checkbox vs `admin_create_ticket` unconditional tax; `PriceEditor`/`BookingModal`/`bookingService` `Math.round(paise/100)`; Step `70` RPCs unwired in UI; `111_` client JSON cast regex guards (`lines 602, 603, 623`).
- **Operations & Admin (`PARTIALLY COMPLETE` / `NOT STARTED`):** Structured permits upload/expiry module; `docs_required`/`permit_update`/`departure_reminder` templates; `ops_process_campaign_batch` atomic counters; `15` secondary zero-arg `canMutate()` files; silent load errors across `7` ops/admin modules (`GroupUpdatesView`, `CollectionMonitoringView`, `TrekLeadManagementView`, `TrekLeadParticipantSheetPanel`, `CertificateManagementView`, `TrekManagementView`, `BookingsView`, `TrekLeadPortal`).
- **Security (`PARTIALLY COMPLETE`):** **`SEC-O2`** (add `ops_send_test_campaign_email` to `STEP_UP_REQUIRED_ACTIONS`), `SEC-O3`–`O7`/`O9`–`O11`, `4` `npm audit` CVEs (`1` critical `vite`, `1` high `react-router`, `2` moderate `esbuild`/`react-router-dom`), Trek Lead `bookings` RLS column scope.
- **Infrastructure & Hosted Rollout (`BLOCKED`):** **`C-2`** (Vercel Preview env scoping), **`C-1`** (commit/push approval + CI `VITE_SUPABASE_*` + full 56-script CI wiring), **`H-1`** (Staging PITR + manual SQL `102A → 112` + Edge deploys + `operations_manager` MFA enrollment), **`H-2`** (backups/APM/monitoring).

---

## 9. Manual Staging Rollout Order (Do Not Auto-Run)

Once the owner confirms Staging PITR recovery point, enrolls MFA (`aal2`) on any `operations_manager` `trek_lead_profiles` account, and resolves `C-2`:
1. Execute `102A → 109` sequentially on **Staging (`uygidabjpzbcmmgwnrku`) only**, running matching `*V` after each.
2. Deploy updated Edge Functions (`admin-secure-ops`, `payment-gateway`) — note **`109R` must remain paired with Edge rollback (`N-6`)**.
3. Run `get_trek_rating_summary` check, then execute `110 → 110V`, `111 → 111V`, and **`112 → 112V`** (confirm all `7/7` `112V` rows `ok = true`).
4. Run live multi-role RLS, single-use token, cancellation idempotency, and Razorpay test-mode acceptance checks.
5. Rollback path for Step `112`: run `ROLLBACKS/112R_BOOKING_LIFECYCLE_AND_SECURITY_ROLLBACK.sql` (note: drops `trek_lead_plan_tokens.used_at` and restores Step `33`/`60`/`99` functions).

---

## 10. Phase 1 Closure & Handoff

**Phase 1 is complete locally (`120 / 181` = `66.3%`, `56/56` scripts passing, `sim_112` `13/13`, PG 17.8 parse `0` errors, Staging & Production offline builds exit `0`, Chrome E2E `25/25` + SEO 42 `8/8`, `0` blocking secret/security-sink findings).**  
**Production GO/NO-GO remains `NO-GO`** pending hosted Staging rollout (`102A → 112`), owner decisions (`D-31`), `C-2`/`C-1`/`H-1`/`H-2`, and `SEC-O2`–`O11`.  
**Stopped after Phase 1 as instructed — Phase 2 has NOT been started.**
