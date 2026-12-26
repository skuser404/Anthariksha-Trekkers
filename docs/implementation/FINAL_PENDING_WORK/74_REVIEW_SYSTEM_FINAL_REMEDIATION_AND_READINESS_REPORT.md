# 74 — Review System Final Remediation & Readiness Report

- **Date:** 2026-12-20
- **Repository Root:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
- **Branch / HEAD:** `main` (`0aabbc8`)
- **Production Project (NOT linked, NOT modified):** `nyeuhreixmpajemmhhwb` (`Anthariksha Trekkers's Project`, `ap-southeast-2`, PostgreSQL `17.11.0.003`)
- **Staging Project (linked in `supabase\.temp\project-ref`, NOT modified):** `uygidabjpzbcmmgwnrku` (`Anthariksha Trekkers Staging`, `ap-southeast-2`, PostgreSQL `17.12.0.002`)
- **Hosted SQL Executed / Commits / Pushes / Deploys:** **NONE**
- **Overall Decision:** **NO-GO** for Production database rollout and frontend deployment until hosted `00B` / `00_PROD` confirms live Production state, Owner Decisions A–D are resolved, backups are confirmed, and explicit written owner approval is given.

---

## 1. Executive Summary

Independent CLI, repository, HTTP, PostgreSQL 17 parser, and local PGlite (`PostgreSQL 19.0` WASM) verification established:

1. **Both project identities are independently confirmed** via `npx.cmd --no-install supabase projects list` (`antharikshatrekkers@gmail.com`): Staging `uygidabjpzbcmmgwnrku` is `linked: true`; Production `nyeuhreixmpajemmhhwb` is `linked: false`.
2. **Production lacks Steps 96, 98, and 103** (and Step `50` tables `homestays`, `states`, `campaigns`): live read-only HTTP probes against `https://nyeuhreixmpajemmhhwb.supabase.co` return `404 PGRST202` for `get_review_submission_policy()` and `submit_open_trek_review(p_payload)`, `404 PGRST205` for all 5 review tables, and **`400 42703` (`column ... does not exist`)** directly from PostgreSQL for all 26 probed Step `96`/`98` columns on `public.testimonials`.
3. **Why the SQL Editor errored and why the two screenshots contradicted each other:**
   - **JSON pasted as SQL:** A Supabase result grid exported/copied as JSON (`[ ... ]`) is query **output**, not executable SQL — pasting it into the SQL Editor causes PostgreSQL's parser to throw a syntax error at `[`.
   - **Staging policy signature:** The 5-policy set (`testimonials_admin_select`, `testimonials_editorial_insert`, `testimonials_perm_select`, `testimonials_public_read`, `testimonials_self_read`) matches **Staging after Step `47`** (`47_BOOKING_CONSENT_AND_REVIEW_HARDENING.sql:666–678` dropped `testimonials_admin_write` and added `testimonials_editorial_insert`). By contrast, the repository's Production recovery package (`P01`–`P17`) stopped before Step `47`, so **`P04` (`PRODUCTION_ADMIN_RECOVERY_04_STAGE6_ADMIN_RBAC.sql:1403`) created `testimonials_admin_write`**, and **no `P` script drops it**. *(Only running `00_PROD` / `00B` in the `nyeuhreixmpajemmhhwb` tab can prove whether Production still has `testimonials_admin_write`.)*
4. **All 6 potential defects listed for review were verified against actual SQL and real PostgreSQL execution.** Additional real defects (`22P02` cast crashes, blank `certificate_full_name = ''` leaking into certificate exports, and missing `moderate_trek_review()` idempotency/auto-publish/`reason <= 500` checks) were caught and repaired locally in **both** the Production rollout package (`REVIEW_ROLLOUT/`) and a new separate Staging delta package (`104`/`104V`/`104R`).
5. **Two confirmed security issues remain intentionally open pending Owner Decisions / explicit approval:**
   - **Open Defect D (Staff notes readable by review author):** `authenticated` holds table-level `SELECT` (`09_LEAST_PRIVILEGE_REMEDIATION.sql:379`) and `testimonials_self_read` exposes all columns on `user_id = auth.uid()` — **reproduced live in PGlite** (`customer reads own internal_moderation_notes`). Closing this cleanly requires Owner Decision D + A and updating `ReviewModerationView.jsx:137` (`useTable('testimonials')`) to read via a `SECURITY DEFINER` RPC before revoking `internal_moderation_notes` / `verification_notes` from `authenticated`.
   - **Open Defect F (`testimonials_admin_write` MFA/reason bypass on Production):** Present in `P04` (`PRODUCTION_ADMIN_RECOVERY_04_STAGE6_ADMIN_RBAC.sql:1403`) — **reproduced live in PGlite** (`super_admin` at `aal1` directly updated `moderation_status` without MFA or reason). Prepared as a separate optional script `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql` (verified in PGlite to block the `aal1` bypass while preserving editorial `INSERT` at `ReviewModerationView.jsx:1086`).

---

## 2. Confirmed Environment, CLI & Project Identities

| Item | Verified Value |
| --- | --- |
| Repository root | `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` |
| Branch / HEAD | `main` / `0aabbc8` |
| Node.js / npm / Git | `v26.15.0` / `11.21.3` / `2.56.1.windows.2` |
| Local `psql` / Docker | Not installed (`@electric-sql/pglite` `0.6.3` / PG `19.0` WASM used in isolated scratch dir; `@libpg-query/parser` PG `17` used for parsing) |
| Supabase CLI | `3.7.0` (`devDependency` in protected `package.json` / `package-lock.json`) |
| Authenticated account | `antharikshatrekkers@gmail.com` (`Anthariksha Trekkers`) |
| Local link (`supabase\.temp\project-ref`) | `uygidabjpzbcmmgwnrku` (**Staging** — NOT changed) |
| Production project | `nyeuhreixmpajemmhhwb` — `Anthariksha Trekkers's Project`, `ap-southeast-2`, `ACTIVE_HEALTHY`, Postgres `17.11.0.003`, `linked: false` |
| Staging project | `uygidabjpzbcmmgwnrku` — `Anthariksha Trekkers Staging`, `ap-southeast-2`, `ACTIVE_HEALTHY`, Postgres `17.12.0.002`, `linked: true` |

**Protected existing changes preserved untouched:** `package.json` (+1 `"supabase": "^3.7.0"`), `package-lock.json`, `src/lib/reviews.js`, `src/modules/reviews/ReviewPage.jsx`, Staging Step `103`/`103V`/`103R`, and reports `72` & `73`.

---

## 3. Production vs. Staging Schema & Policy Differences

| Area | Production (`nyeuhreixmpajemmhhwb`) | Staging (`uygidabjpzbcmmgwnrku`) | Evidence |
| --- | --- | --- | --- |
| Shared DB marker tables (`attendance_*`, `rotation_*`, `institution_holidays`, `extension_completion_logs`) | **7 of 7** expected (per `P00`–`P17` recovery gates; **re-confirm via `00_PROD` / `00B`**) | **0 of 7** (`s00` output & `104` gate) | `PRODUCTION_ADMIN_RECOVERY_07:24` |
| Steps `96`, `98`, `103` review tables & 26 cols | **MISSING** (`404 PGRST205`, `400 42703`) | **INSTALLED** (`103V` `12/12 ok: true`) | Read-only HTTP probes |
| `get_review_submission_policy()` / `submit_open_trek_review()` | **MISSING** (`404 PGRST202`) | **INSTALLED** (`step-103`, `submission_available: true`) | Read-only HTTP probes |
| Step `50` tables (`homestays`, `states`, `campaigns`) | **MISSING** (`404 PGRST205`) | **INSTALLED** | Read-only HTTP probes |
| `testimonials_admin_write` (broad `FOR ALL`, no MFA/reason) | Expected **PRESENT** (created by `P04:1403`, never dropped without Step `47`) — verify live via `00_PROD #17` | **DROPPED** in Step `47:666` (replaced by `testimonials_editorial_insert`) | Repo migrations + user screenshot |
| `testimonials_editorial_insert` | Expected **ABSENT** until Step `47` or optional `02_PROD` | **PRESENT** (Step `47:668`) | Repo migrations + user screenshot |
| `testimonials_admin_select` / `testimonials_perm_select` / `testimonials_self_read` / `testimonials_public_read` | Present (from `P04`, `P07`, `P11`) | Present (`public_read` scoped to `anon` in Step `96`) | Repo migrations |
| `testimonials_admin_all` (legacy) | **Intentionally dropped** in Step `05:1263` / `P04:1398` | **Intentionally dropped** in Step `05:1263` | Repo migrations |
| Deployed `/review` frontend bundle | Pre-Step-103 (`index-AzZP31Qb.js`, `ReviewPage-BIa79Ml3.js`) | Verified locally (`build:staging` + Edge CDP) | Live GET + CDP QA |

---

## 4. Root Cause of the Previous Rollout / Audit Discrepancies

1. **Why `/review` displays `"Reviews are not available yet on this environment (database migration pending)."`:** Live `https://antharikshatrekkers.com/review` embeds `nyeuhreixmpajemmhhwb`, which does **not** have `get_review_submission_policy()` or `submit_open_trek_review()` (nor any Step `96`/`98`/`103` tables or columns).
2. **Why raw Staging SQL cannot be copied onto Production:** Staging Step `96` requires `public.homestays` (Step `50`), which is missing on Production, and Step `98` carries confirmed guard/body/validation bugs.
3. **Why the earlier Production screenshot errored at `[`:** JSON result rows (`[...]`) were pasted into the SQL Editor instead of executable SQL statements.
4. **Why the 55-row preflight result contradicted HTTP probes on `nyeuhreixmpajemmhhwb`:** It matched **Staging** (`testimonials_editorial_insert`, no `testimonials_admin_write`, Step `96`/`98` objects present) rather than Production (`42703` returned directly by PostgreSQL on `nyeuhreixmpajemmhhwb`).
5. **Why `01_PROD` v1 would have failed:** Its preflight mistakenly checked for dropped policy `testimonials_admin_all` (from a stale comment in Step `96:209`), lacked a Production identity gate, and inherited Step `98`'s broken `\bchar_length\(body\)\b` regex (PostgreSQL regex uses `\y`, not `\b`, and misses wrapped `btrim(body)` expressions).

---

## 5. Verification of All 6 Potential Defects + Additional Bugs Found

| # | Defect | Verified in Actual SQL / PGlite? | Where Found | Fix Applied Locally |
| --- | --- | --- | --- | --- |
| 1 | Body `< 10` or `> 600` chars rejected | **YES** (dual constraints: `10–600` + `2–1200` ⇒ effective `10–600`) | `98:83`, `01_PROD` v1 | **Fixed** in `01_PROD` (`411–430`), `01_PROD` post-condition (`1548–1556`), `01V` (`167–175`), and Staging `104` (`conkey = [body]` + `~ 'length\('`). Verified in PGlite for `2`, `6`, `600`, `601`, `1200`, and empty body. |
| 2 | Moderators cannot revoke publication permission | **YES** (`new.permission_granted is distinct from old.permission_granted` blocked `true → false`) | `98:155`, `01_PROD` v1 | **Fixed** in `01_PROD` Rev 2 (`567`) and Staging `104` (blocks only `false → true`). Verified live in PGlite for both Prod & Staging `104`. |
| 3 | Moderating an older review erases stored display name | **YES** (`new.reviewer_name := 'Anonymous'` wiped pre-96 rows with `consent_version IS NULL`) | `96:353`, `98:175`, `01_PROD` v1 | **Fixed** in `01_PROD` (`599–611`) and Staging `104`: only masks when `consent_version is not null`, AND backfills `old.reviewer_name` into `private_traveller_name` before masking. Verified live (`Priya Legacy` preserved; `Hidden Name` masked to `Anonymous` publicly). |
| 4 | Consent dates (`permission_granted_at` / `permission_revoked_at`) not recorded | **YES** (Step `98` dropped those 7 lines from `fn_testimonials_guard()`) | `98:136–182`, `01_PROD` v1 | **Fixed** in `01_PROD` Rev 2 (`581–586`) and Staging `104`. Verified live in PGlite (`permission_revoked_at` populated). |
| 5 | Customers can read sensitive `internal_moderation_notes` on own reviews | **YES — CONFIRMED OPEN** (`authenticated` has full `SELECT` from Step `09:379`; `testimonials_self_read` has no column restriction) | `09:379`, `12:229`, `ReviewModerationView.jsx:137` | **NOT altered** (awaits Owner Decision D + A, because revoking from `authenticated` requires migrating `ReviewModerationView.jsx:137` to an admin `SECURITY DEFINER` RPC first). Reproduced in PGlite. |
| 6 | Broad `testimonials_admin_write` bypasses MFA, reason & `reviews.*` perms | **YES — CONFIRMED ON `P04`**, absent on Staging after Step `47` | `PRODUCTION_ADMIN_RECOVERY_04:1403` | **NOT silently dropped inside `01_PROD`** (minimal-change rule). Provided separately as `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql` (verified in PGlite to block `aal1` direct `UPDATE` while keeping editorial `INSERT` working). |
| 7 | Raw `22P02` cast crash on malformed rating/boolean JSON & missing `1..5` RPC checks | **YES — caught by PGlite** | `98:274–294,481–484`, `01_PROD` v2 | **Fixed** in `01_PROD` & Staging `104` (inline `begin ... exception` returning `22023`, plus `<= 254` email & `<= 128` idempotency length caps). |
| 8 | Blank `certificate_full_name = ''` leaked non-certificate guest reviews into export | **YES — caught by PGlite** | `96:1200`, `98:487`, `01_PROD` v2 | **Fixed** in `01_PROD` (`nullif(left(...), '')` + `where nullif(btrim(t.certificate_full_name), '') is not null`) & Staging `104` (`submit_open_trek_review` stores `NULL`). |
| 9 | `moderate_trek_review()` missing `reason <= 500`, `unchanged` guards, `record_offline_permission` auto-publish & editorial `needs_clarification` block | **YES** | `98:542–628`, `01_PROD` v2 | **Fixed** in `01_PROD` & Staging `104` (plus `<= 500` note/reason caps + `anth.audit_reason` in `admin_verify_review_status` & `admin_update_review_certificate_details`). |

---

## 6. Files Changed / Created & Reasons

*(Note: `ANTHARIKSHA_PRODUCTION_SQL/` is ignored by `.gitignore:77`, so Production SQL files stay local and are never pushed to GitHub.)*

| File | Action | Reason |
| --- | --- | --- |
| `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/00B_PROD_DEEP_READONLY_AUDIT.sql` | Updated | Added `00_database_identity` checking all 7 shared Production marker tables |
| `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` | Updated | Preserved Rev 2 gates/capabilities; fixed `private_traveller_name` preservation, safe int/bool parsing (`22023`), email/idem caps, `certificate_full_name` `NULL` + export filter, `moderate_trek_review` `unchanged`/source/auto-publish fixes, `admin_verify_review_status` / `admin_update_review_certificate_details` length caps + audit reason, and `conkey = [body]` post-condition |
| `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/01V_PROD_REVIEW_READINESS_VERIFICATION.sql` | Updated | Aligned `17_one_body_length_rule` with `conkey = [body]` + `~ 'length\('` |
| `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql` | Created | Separate optional Production hardening script (owner approval required) replacing `testimonials_admin_write` with narrow `testimonials_editorial_insert` |
| `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql` | Created | Separate Staging-only delta (rejects Production) fixing Step `98` guard, body check, validation, `certificate_full_name`, and moderation regressions |
| `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/104V_STAGING_REVIEW_GUARD_AND_BODY_VERIFICATION.sql` | Created | 6 strictly read-only Staging checks for Step `104` |
| `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/104R_STAGING_REVIEW_GUARD_AND_BODY_ROLLBACK.sql` | Created | Staging-only rollback restoring `step-103` policy marker while keeping guard fixes |
| `docs/implementation/FINAL_PENDING_WORK/74_REVIEW_SYSTEM_FINAL_REMEDIATION_AND_READINESS_REPORT.md` | Created | This report |
| `docs/implementation/FINAL_PENDING_WORK/74_PRODUCTION_REVIEW_ROLLOUT_FINAL_REASSESSMENT.md` | Created | Companion diagnostic reassessment report |

*Unchanged / protected:* `package.json`, `package-lock.json`, `src/lib/reviews.js`, `src/modules/reviews/ReviewPage.jsx`, `103`/`103V`/`103R`, `72`, `73`, `00_PROD`, `01R_PROD`.

---

## 7. Automated Tests Executed & Actual Results (Local vs. Hosted)

| Test / Tool | Scope | Result |
| --- | --- | --- |
| `@libpg-query/parser` (PostgreSQL `17` parser) | All **12** files (`00`, `00B`, `01`, `01V`, `02_OPT`, `01R`, `103`, `103V`, `103R`, `104`, `104V`, `104R`) | **PASS** — `12/12`, `0` syntax errors |
| Local PGlite simulation (`sim_full_review.mjs`, PG `19.0` WASM) | Identity gates (Prod rejects Staging, Staging `104` rejects Prod), forced tx rollback, `00`/`00B`/`01`/`01V`/`01R` + re-run, `2`/`6`/`600`/`601`/`1200`/empty body, malformed rating/bool/range (`22023`), auth submit, scoped guest idempotency, unconsented masking vs pre-96 name preservation, photo upload/read RLS, `aal1` denied, moderator vs publisher, `needs_clarification` blocked on editorial, cert export (`1` row only, no blank rows), login toggle (`CUSTOMER_LOGIN_REQUIRED`), optional `02_PROD`, Staging `104`/`104V`/`104R` | **PASS** — `35 passed, 0 failed` (+ `2` known open owner-decision defects **reproduced**: Decision D `internal_moderation_notes` read; optional `02_PROD` `aal1` `testimonials_admin_write` bypass) |
| `npm.cmd run test:reviews` | Step `45`/`46`/`45R` + UI | **PASS** — `14 passed, 0 failed, 1 skipped` (PGlite env hook) |
| `npm.cmd run test:hardening` | Step `47`/`48`/`47R`/`49` + consent client | **PASS** — `13 passed, 0 failed, 1 skipped` (PGlite env hook) |
| `node scripts/test_phase4_open_reviews.mjs` | XLSX, privacy notice, SQL `98`/`98V`/`98R`, UI wiring | **PASS** — `5 passed, 0 failed` |
| `node scripts/test_enterprise_review_system.mjs` | QR V1–V8, PDF, CSV neutralization, SQL `96`/`96R`/`97` | **PASS** — `6 passed, 0 failed` |
| `npm.cmd run test:iam` | IAM, MFA, CORS, recovery package checks | **PASS** — `55 passed, 0 failed` |
| `npm.cmd run test:security` | Auth redirects, CSP, lead form security | **PASS** — `7 passed, 0 failed` |

**Local vs. Hosted distinction:** Local PGlite (`PG 19.0` WASM) stubs `auth.uid()`, `extensions.digest` (using built-in `sha256()`), and `storage.objects`. It **cannot** replace hosted Supabase PG `17.11`/`17.12` execution, PostgREST schema-cache behavior, real Supabase Auth JWTs, or actual `pgcrypto` extension verification. **Hosted Production readiness is NOT VERIFIED.**

---

## 8. Remaining Owner Decisions (NO Policy Assumed or Implemented)

| ID | Decision Required | Technical Consequence |
| --- | --- | --- |
| **A** | Should booking/content admins view reviewer email addresses (`submitter_email`, `certificate_email`) without step-up MFA? | If **NO**, move review list loading in `ReviewModerationView.jsx:137` behind an MFA-gated `SECURITY DEFINER` RPC and revoke direct `authenticated` column `SELECT` on email columns. |
| **B** | Confirm the 5 seeded `trek_leaders` display names (`Manoj`, `Harsh`, `Hari Krishna`, `Sunil`, `Devaraju`). | Seeded idempotently with `on conflict (slug) do nothing`; edit lines `215–221` of `01_PROD` before running if any name differs for Production. |
| **C** | Is the guest limit of `3` reviews per hour per email hash acceptable? | Enforced in `submit_open_trek_review()` (`v_recent_cnt >= 3`); tune threshold and add retention cleanup if needed. |
| **D** | Should `internal_moderation_notes` (and `verification_notes` / `certificate_name_audit`) be completely inaccessible to customers viewing their own review? | **Recommended: YES.** Currently reproduced as readable by the owning customer. Fixing safely requires an admin `SECURITY DEFINER` list RPC + updating `ReviewModerationView.jsx:137` + revoking direct `authenticated` column `SELECT`. |

---

## 9. Prerequisites, Backup & Rollback Strategy

**Production rollout prerequisites (all required before `01_PROD`):**
1. Confirm restorable Supabase backup / PITR snapshot in Dashboard (`nyeuhreixmpajemmhhwb`).
2. Save `pg_get_functiondef()` outputs for `public.fn_testimonials_guard()`, `public.moderate_trek_review(uuid,text,text)`, and `public.get_public_trek_reviews(text,integer,integer)`.
3. Run strictly read-only `00_PROD_REVIEW_PREFLIGHT.sql` + `00B_PROD_DEEP_READONLY_AUDIT.sql` **specifically inside the `nyeuhreixmpajemmhhwb` SQL Editor tab** and paste raw rows (NOT JSON pasted back into SQL Editor!).
4. Confirm Owner Decisions **A–D** (and whether to also run optional `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql`).

**Rollback strategy:**
- **Production (`01R`):** Drops only the 9 added RPCs and `testimonials_guest_idempotency_uidx`; preserves all tables, additive columns, private `review-photos`, and submitted reviews; keeps `testimonials_public_read` restricted to `anon`; `01_PROD` can be re-run cleanly after `01R` (verified in PGlite). Re-run saved `pg_get_functiondef()` snapshots only if byte-for-byte restoration of the 3 prior functions is required.
- **Staging (`104R`):** Restores `schema_version = 'step-103'` while keeping the repaired guard/body/moderation fixes (zero data loss).

**Exact commands / SQL order for owner execution later (ONLY after explicit written approval):**
1. **Production read-only first (`nyeuhreixmpajemmhhwb` SQL Editor):**
   - `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/00_PROD_REVIEW_PREFLIGHT.sql`
   - `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/00B_PROD_DEEP_READONLY_AUDIT.sql`
2. **Production rollout (ONLY after step 1 verified + backup + approval):**
   - `01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql`
   - `01V_PROD_REVIEW_READINESS_VERIFICATION.sql` (expect all pass checks `ok = true`; review `info_direct_admin_writes`)
   - *(Optional, if approved)* `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql`
3. **Staging delta remediation (ONLY if approved, in `uygidabjpzbcmmgwnrku` SQL Editor):**
   - `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql`
   - `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/104V_STAGING_REVIEW_GUARD_AND_BODY_VERIFICATION.sql` (expect `6/6 ok = true`)
4. **Frontend deployment (ONLY after Production `01V` passes):** commit & deploy `src/lib/reviews.js` and `src/modules/reviews/ReviewPage.jsx` via approved PR/release workflow.

---

## 10. Final Acceptance Matrix

| Area | Status | Evidence |
| --- | --- | --- |
| CLI authentication | PASS | `supabase whoami` → `antharikshatrekkers@gmail.com` (`3.7.0`) |
| Production identity | PASS | `nyeuhreixmpajemmhhwb`, PG `17.11.0.003`, `linked: false`; `00`/`00B`/`01`/`01R`/`02_OPT` reject Staging |
| Staging identity | PASS | `uygidabjpzbcmmgwnrku`, PG `17.12.0.002`, `linked: true`; `104`/`104R` reject Production |
| Production SQL package | PASS | Local PG 17 parse `6/6` (`0` errors) + PGlite execution (note: optional `02_PROD` awaits approval) |
| Staging SQL package | PASS | `103`/`103V`/`103R` + new `104`/`104V`/`104R` parse `6/6` PG 17 + PGlite `104V` `6/6 ok` |
| RLS and policy security | BLOCKED | Open Decision D (`internal_moderation_notes` readable by owning customer) & optional `02_PROD` (`testimonials_admin_write` bypass) remain open pending owner approval |
| Review submission | PASS | Local PGlite: guest `2`/`6`/`600`/`601`/`1200`/empty, auth customer, `22023` casts, scoped idempotency, login toggle all pass |
| Moderation | PASS | Local PGlite: `aal1` denied, `revoke_permission` works, `reviews.publish` separation, `needs_clarification` editorial block, `unchanged` idempotency, cert export `1` row |
| Consent handling | PASS | Local PGlite: `permission_revoked_at` recorded; unconsented masked as `Anonymous`; legacy `Priya Legacy` and consented `Rohan Consented` preserved |
| Private notes protection | FAIL | Confirmed defect (Decision D): owning customer read `STAFF_ONLY` from `internal_moderation_notes` via `testimonials_self_read` |
| Photo access | PASS | Local PGlite: own-folder upload allowed, other-folder blocked, `anon` blocked from unapproved photos; hosted bucket state still `NOT VERIFIED` on Prod |
| Rate limiting | PASS | Local PGlite (`sim_review_rollout.mjs`): 4th guest review in 1h blocked; threshold pending Decision C |
| Automated tests | PASS | All 6 repo suites green (`14`, `13`, `5`, `6`, `55`, `7` passed; `2` PGlite env skips in repo runners) + PG 17 parser `12/12` + PGlite `35 passed, 0 failed` |
| Rollback tests | PASS | Local PGlite: forced tx abort rolled back atomically; `01R` kept all 13 rows and allowed clean `01_PROD` re-run; `104R` restored `step-103` |
| Owner decisions | BLOCKED | Decisions A, B, C, and D require explicit owner answers |
| Production deployment | NOT AUTHORIZED | No hosted SQL executed; no commit, push, or Vercel deploy performed |

---

## 11. Final GO / NO-GO

**NO-GO** for Production database migration execution and frontend deployment right now. **GO** only for the owner to run read-only `00_PROD_REVIEW_PREFLIGHT.sql` + `00B_PROD_DEEP_READONLY_AUDIT.sql` inside `nyeuhreixmpajemmhhwb`, record a fresh backup + `pg_get_functiondef()` snapshot, and return Owner Decisions **A–D**.
