# 81 — SQL Error Root Cause Register (Incl. "59" Investigation)

**Date:** `2026-12-24` · **Method:** Full-repository static scan across `ANTHARIKSHA_STAGING_SQL/`, `supabase/`, `src/`, `scripts/`, and `docs/` (`311` SQL files, `332` code files) + PG `17.8` parser (`13/13`) + PGlite PG `17` simulations (`10/10` + `4/4`). Zero hosted DB calls made.

---

## 1. Investigation of Reported Error "59"

> [!NOTE]
> **No PostgreSQL SQLSTATE `59xxx`, `ERROR 59`, or `HTTP 59` exists anywhere in the repository.** Do **not** guess a nonexistent code. Exact repo artifacts matching `"59"` in SQL/migration context are:

1. **Report `59` — Step 102 Root Cause Analysis** (`docs/implementation/FINAL_PENDING_WORK/59_STEP_102_ROOT_CAUSE_ANALYSIS.md`):
   - `ERROR: 42601: syntax error at or near "p_name"` from `pg_catalog.position(pg_catalog.chr(0) in p_name)` (initial Step `102:53` & `99:302`).
   - `ERROR: 42883: function public.fn_ops_evidence_plan_id(text) does not exist` when `102V:87` ran after `102` rolled back.
   - Runtime **`ERROR: 54000: null character not permitted`** from `pg_catalog.chr(0)` (fixed in both `102` and `102A_FIX_CHR0_RUNTIME_BUG.sql`; verified clean).
   - Secondary `LIKE '%\%'` bug (backslash is PG default LIKE escape; fixed to `strpos(..., chr(92)) > 0`).
2. **Report `59` — IAM Staging Remediation** (`docs/enterprise/59_IAM_STAGING_REMEDIATION_REPORT.md`): Step `17` had 4 corrupted `$` delimiters (`syntax error at or near "$"`).
3. **SQL Verification Step `59`** (`ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/59_RESEARCH_CANDIDATES_AND_APPROVAL_WORKFLOW_VERIFICATION.sql`): line `33` casts `'public.research_review_events'::regclass` unconditionally → throws **`ERROR 42P01`** if executed before Step `58`.
4. **Report `59` — Edge Function Staging Acceptance** (`docs/technology/59_EDGE_FUNCTION_STAGING_ACCEPTANCE.md`): unrelated to SQLSTATE 59; documented stale deployed `admin-secure-ops v2`.

---

## 2. Complete SQL Error & Cross-Migration Root Cause Register

| Error / SQLSTATE | RPC / Table / File | Root Cause | Fix Implemented / Required | Regression Test |
|---|---|---|---|---|
| **`42601` / `54000` / `42883`** ("Report 59") | `fn_ops_evidence_plan_id(text)` (`102`, `102A`, `102V`) | `pg_catalog.position(chr(0) in ...)` syntax + runtime `chr(0)` disallowed | **FIXED** (prior + re-verified): `chr(0)` removed, `strpos(..., chr(92))` used | PG `17.8` parse `102A` (6 stmts OK) |
| **`23514`** *(CRITICAL — NEW)* | `coupon_redemptions_final_math_chk` (`108:57-59` vs `111:725-732`) | `108` enforces `final_amount_paise = greatest(0, subtotal - discount)`; `111` inserted `subtotal - discount + additional + tax`, crashing coupon bookings on taxed/fee tiers | **FIXED (79)** in `111:725-735`: stores net-of-coupon `greatest(0, subtotal - discount)` in `coupon_redemptions` while `booking_enquiries.quote_final_paise` keeps full total incl. tax/additional | `sim_79_new_fixes.mjs` #2 + `sim_110_111_full.mjs` |
| **`23514`** *(CRITICAL — NEW)* | `email_events` (`39:46-49` vs `109:64-71`, `operationsOps.ts:908`) | `email_events_status_v2_chk` (no `'suppressed'`) coexisted with `email_events_status_check` (no `'skipped_invalid'`) — blocking **both** values! | **FIXED (79)** in `109`: drops `email_events_status_v2_chk` and allows full union incl. `'skipped_invalid'` and `'suppressed'` | `sim_79_new_fixes.mjs` #1 (**PASS**) |
| **`42501` + 0 emails** *(CRITICAL — NEW)* | `admin_approve_certificate_batch` / `certificate_batches` / `certificate_batch_items` (`105` vs `101`, `operationsOps.ts:1107,1192`) | `105` dropped `email_status='queued'` update & `queued_count`, blocked `service_role` marking `'dispatched'`, allowed re-approving `'dispatched'`, left `certificate_batch_items` unguarded | **FIXED (79)** in `105`: restored queueing + `queued_count`, added `service_role` exemption, blocked re-approving `'dispatched'`, added `trg_certificate_batch_items_approval_guard` | `sim_79_new_fixes.mjs` #3 (**PASS**) |
| **`42703`** *(HIGH — caught by PGlite!)* | `customer_submit_booking_request` (`111` vs `90:145`) | Campaign-trek guard initially queried `campaign_trek_packages.is_active`; real column is `is_enabled` | **FIXED (79)** in `111:691`: `is_enabled = true` | `sim_110_111_full.mjs` `10/10` (**PASS**) |
| **`22023`** *(HIGH — NEW)* | `customer_submit_booking_request` vs `90:211-217` | Direct RPC call with `package_variant` on a campaign-package trek hit Step-90 guard raw error | **FIXED (79)** in `111`: explicit check directs callers to `customer_submit_booking_enquiry_variant` | PG `17.8` parse `111` + `bookingService.js` routing |
| **Double coupon** *(HIGH — NEW)* | `customer_submit_booking_request` (`111:692-736`) | Variant branch lacked `if coalesce((v_res->>'idempotent')::boolean, false)` check before inserting `coupon_redemptions` & incrementing `usage_count` | **FIXED (79)** in `111`: returns early on `idempotent: true` | `sim_110_111_full.mjs` duplicate idempotency |
| **`42P13`** (B2) | `get_trek_rating_summary(text)` (`110` vs `45:368-386`) | Changing `TABLE(...)` return type to `jsonb` fails PG DDL; prior `110` also counted editorial/guest at 2 dp | **FIXED** (prior + verified): pre-DDL signature gate + exact `TABLE` signature + `source='customer'` + 1 dp | `sim_110_111_full.mjs` #1, #2, #5 (**PASS**) |
| **Repeat rollback / double-count** (B3) | `110R` (`admin_get_review_overview` & CHECK narrowing) | Prior `110R` failed 2nd run when deleted rows remained; restored overview double-counted retained `'deleted'` rows | **FIXED (79)**: CHECK checks `moderation_status='deleted'` directly; restored overview filters `moderation_status <> 'deleted'` | `sim_110_111_full.mjs` #4 (**PASS** run #1 & #2) |
| **`42883` planner risk** *(MED — NEW)* | `fn_resolve_trek_variant_price` (`111:155-156`) | `to_regprocedure(...) and public._state_unavailable(...)` still plans static function reference if Step 50 absent | **FIXED (79)**: dynamic `EXECUTE 'select public._state_unavailable($1)'` | `sim_110_111_full.mjs` + PG `17.8` parse |
| **`22003` overflow / partial wipe** *(MED — NEW)* | `admin_save_trek_pricing_with_variants` (`111:901-965`) | `^\d+$` allowed > `int4` max; omitted JSON keys overwrote existing variant cols with `NULL` | **FIXED (79)**: `^\d{1,9}$` + `case when p ? '<key>'` partial-update preservation | PG `17.8` parse + `sim_110_111_full.mjs` |
| **`42703`** *(UI — Admin)* | `Dashboard.jsx:466` (`audit_log.table_name`), `TicketBookingManagementView.jsx:146` (`treks.price_inr`), `WhatsAppCommunicationView.jsx:211` (`recipient_email`) | Frontend queried nonexistent/renamed column names | **FIXED (79)**: `entity`, `price`, `recipient_masked` | `51/51` suite + `build:production` |
| **`42P01`** (historical temp tables) | `PENDING_EXECUTION/54_*`, `54R_*`, `64_*`, `90_*`, `94_*` (plus `42,47,50,55,84`) | `CREATE TEMP TABLE ... ON COMMIT DROP` disappears across Supabase SQL Editor/Supavisor statements (`_s64_plan`, `_s54_priority_ids`, `_s90_coupons`) | **USE `REMEDIATION/02–06` temp-table-free replacements** (already executed on Staging per `S00` history) | Documented in Report `10` |
| **`42725` / `PGRST203`** *(OPEN — pre-existing)* | `admin_issue_trek_certificate` (`84:356` 3-arg vs `92:260` 4-arg) | `92` added 4-arg overload with defaults without dropping `84`'s 3-arg overload | **OPEN (P2)** — drop 3-arg overload only after checking live Staging `pg_proc` | Check on Staging pre-deploy |
| **`42P01` on pre-checks** *(OPEN — LOW)* | `59:33`, `102V:66,353`, `104V:110`, `106V:60`, `108V:12,28`, `109V:12,82,102`, `110V:30,38,61,62` | Unconditional `::regclass`/`::regprocedure` throws if run before its migration | **OPEN (P3)** — always run `*V` strictly *after* its matching forward migration | Documented |
| **`55000` / HTTP 500** *(legacy)* | `submit_booking_with_coupon` (`pricing.js:228`) | Legacy `"record v_coupon is not assigned yet"` — dead code (0 callers in `src/` outside `pricing.js`) | **OPEN (P3)** — deprecate/remove unused export in cleanup PR | Verified 0 UI callers |
| **`PGRST202` / `PGRST205` / `42703`** | Production `/review` | Steps `96`/`98`/`103` unapplied on Production (`nyeuhreixmpajemmhhwb`) | **BLOCKED (owner)** — Production SQL out of scope | Reports `73`, `77` (Production) |
| **`23505` resubmit gap** *(OPEN — LOW)* | `testimonials_booking_uidx` (`12:94-95`) | Soft-delete clears 24h cooldown but `booking_id` unique index lacks `where deleted_at is null` | **OPEN (P3)** — decide business rule whether soft-deleted booking reviews may be resubmitted | Documented |
| **`22023` / `NULL` edge cases** *(OPEN — LOW)* | `58:209,217,316,351` | `NULL` `p_rows`, JSON `null` `facts`, `NULL` `p_clear_duplicate`, unescaped `ILIKE` | **OPEN (P3)** — harden if Step `58` is ever re-edited | Static audit |
| **`22P02` / `22007`** *(OPEN — LOW)* | `111:581,582,915,916,929,944-950` | Unguarded casts return `22P02`/`22007` instead of `22023` | **OPEN (P3)** — functional safely (rejects invalid input) | Static audit |

---

## 3. Compatibility Summary (`43`, `45`, `70`, `90`, `96`, `102A`, `104`–`111`)

- **`43` + `50` + `66` + `68` + `70` + `90` → `111`:** Fully reconciled locally (`default` > `standard` > newest, net-of-coupon `coupon_redemptions`, `is_enabled` guard for Step `90` campaign packages, dynamic `customer_booking_overview()` preserving `package_key`/`package_label`).
- **`45` + `96` + `98` + `103` + `104` → `110`:** Exact Step-45 `TABLE` return signature + `source='customer'` + 1-dp rounding preserved; `104` immutability guards restored; `'deleted'` excluded from `moderate_trek_review`, `admin_export_certificate_reviews`, `get_my_reviews`, `get_public_trek_reviews`, `get_trek_rating_summary`, and `110R` overview.
- **`101` → `105`:** Queueing & `queued_count` restored; `certificate_batch_items` locked on approved/dispatched; `service_role` exempted; `'dispatched'` re-approval blocked.
- **`39` → `109`:** `email_events_status_v2_chk` dropped and unified with `'skipped_invalid'` + `'suppressed'`; `BEGIN/COMMIT` + `notify pgrst` added to `107`, `108`, `109`.
- **Supabase SQL Editor Note:** Always paste each file as a single whole batch (files `102A`, `104`–`111` wrap DDL in `BEGIN; ... COMMIT;` and include leading 7-marker Production abort gates).
