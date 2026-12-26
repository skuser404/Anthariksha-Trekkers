# 235 — Staging SQL 104 Package (Review Guard, 5-Photo Cap & Security Fix)

- **Target Project:** **Anthariksha Trekkers Staging (`uygidabjpzbcmmgwnrku`) ONLY** — 7-marker Production abort gate built in.
- **Execution Mode:** Owner runs **manually** in Supabase Dashboard → SQL Editor (**NOT** executed by agent).
- **Status:** Complete local SQL package verified and ready (no edits needed).

## 1. Exact Package Files & SHA-256 Fingerprints

| Role | Exact File Path | Lines | SHA-256 (16-hex prefix) |
|---|---|---|---|
| **Migration (`104`)** | [104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql) | `910` | `b5bdccd9ed8b9ed6` |
| **Verification (`104V`)** | [104V_STAGING_REVIEW_GUARD_AND_BODY_VERIFICATION.sql](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/104V_STAGING_REVIEW_GUARD_AND_BODY_VERIFICATION.sql) | `211` | `8afff4171b767400` |
| **Rollback (`104R`)** | [104R_STAGING_REVIEW_GUARD_AND_BODY_ROLLBACK.sql](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/104R_STAGING_REVIEW_GUARD_AND_BODY_ROLLBACK.sql) | `61` | `3d49967b5462d0a3` |

## 2. Verification Against All 4 Required Security Fixes (Confirmed in File)

| Requirement | Exact Line Reference in `104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql` | Behaviour |
|---|---|---|
| **Five-photo server-side maximum** | Line **`402`** | `if pg_catalog.jsonb_array_length(p_payload->'photo_paths') > 5 then raise exception ... using errcode = '22023'` |
| **Review photo ownership / path validation** | Lines **`405–419`** | Requires `v_uid is not null` (`42501`), rejects non-strings, length `> 200`, `..` traversal, and enforces exact regex `^reviews/<auth.uid()>/[A-Za-z0-9_-][A-Za-z0-9._-]*\.(jpg\|jpeg\|png\|webp)$` (matches `src/lib/reviews.js`!) |
| **Idempotency scoping** | Lines **`232`, `247`, `297–302`** | Length cap `<= 128` chars; replay lookup strictly scoped by `((v_uid is null and user_id is null) or (v_uid is not null and user_id = v_uid))` so guests cannot probe signed-in users' keys |
| **JSON validation & safe casts** | Lines **`218–219`, `252`, `273–274`, `365`, `381`, `398–410`, `805–832`** | Checks `pg_catalog.jsonb_typeof(...)` on payload & `photo_paths`; wraps integer/boolean/date parsing in `exception when others` raising clean `22023` errors instead of raw `22P02` |

## 3. Additional Bugs Fixed by `104`
- Drops leftover `testimonials_body_check` (`10..600` chars), keeping `testimonials_body_len_chk` (`2..1200`).
- Restores `permission_revoked_at` timestamp & moderator revoke (`true → false`) inside `fn_testimonials_guard()`.
- Updates `get_review_submission_policy()` to report `'schema_version': 'step-104'`.
- Preserves existing Staging `testimonials` row (`pending=1`) — backfills `private_traveller_name` safely before masking.
- Wraps entire execution inside `BEGIN; ... COMMIT;` with `prod_marker_count = 0` guard.

## 4. Expected Verification (`104V`) Output
Run `104V_STAGING_REVIEW_GUARD_AND_BODY_VERIFICATION.sql` **immediately after** `104` inside the Supabase Dashboard SQL Editor (running as `postgres` avoids the CLI read-only `42501` limitation). Every row must return **`ok = true`**:
- `01_staging_identity`: `0 of 7 present` → `true`
- `02_single_body_length_rule`: `testimonials_body_len_chk` → `true`
- `03_guard_allows_revoke_and_records_dates`: `revoked_at=true, grant_only=true, consent_ver=true` → `true`
- `04_submit_open_safe_parsing_and_scoped_idem`: `safe_parse=true, scoped_idem=true` → `true`
- `05_moderate_rpc_reason_cap_and_perm_key`: `reason_500=true, perm_key=true` → `true`
- `06_policy_rpc_step_104`: `submission_available=true, schema_version=step-104` → `true`
- `07_get_my_reviews_safe_rpc` (and remaining checks): all `true`
