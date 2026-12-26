# 77 — Production Review Error: Root Cause, Verified Fix and Run Book

- **Date:** 2026-12-21
- **Live site:** https://antharikshatrekkers.com (bundle `/assets/index-AzZP31Qb.js`, commit `0aabbc8`)
- **Production project:** `nyeuhreixmpajemmhhwb`. Its database is shared with another application.
- **What was done:**
  - read-only requests to the public API, using only the key the website itself publishes;
  - all SQL ran in an isolated PostgreSQL 17 copy (PGlite).
- **What was not done:**
  - no SQL on Production or Staging;
  - no project linking, deploys, commits, pushes or merges;
  - scripts `02` and `03` were read but never executed.
- **New files:**
  - `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/00S_PROD_PRE_ROLLOUT_SNAPSHOT.sql`;
  - `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/ISOLATED_TESTS/` (test harness and result logs);
  - this report.
- **Nothing that already existed was modified.**

---

## 1. Verdict

| Item | Verdict |
| --- | --- |
| `01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` (fixes the Review page) | **GO — technically ready, waiting for the owner decisions in §6.** No defects found. No change to the script is needed. |
| `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql` | **NO-GO in this change.** It is an owner decision (§6 E). |
| `03_PROD_LOCK_CUSTOMER_PRIVATE_COLS_OPTIONAL.sql` | **NO-GO in this change.** It would break the live "My reviews" page (§5). |
| Frontend change or deploy | **None needed** for the fix. The live code works as it is against `01_PROD` (tested with its exact payload). |

---

## 2. Root cause

The **live frontend was deployed before its database migration.** It calls two database functions that do not exist on Production.

| Step | Where | What happens on Production |
| --- | --- | --- |
| 1 | `ReviewPage.jsx:611` → `reviews.js:254` `fetchReviewSubmissionPolicy()` | Calls `get_review_submission_policy()`. It is **missing**. The error is swallowed, so the form still shows. |
| 2 | `ReviewPage.jsx:778` → `reviews.js:301` `submitOpenReview()` | Calls `submit_open_trek_review(p_payload jsonb)`. It is **missing**. PostgREST returns `PGRST202`. |
| 3 | `reviews.js:47-51` `friendly()` | Turns `PGRST202` into the message the user sees: *"Reviews are not available yet on this environment (database migration pending)."* |
| 3a | `ReviewPage.jsx:772` (signed-in users who attach photos only) | Uploads to the storage bucket `review-photos` first. The bucket is **missing**, so the upload fails before step 2 is reached. |

**Timeline:**
- These functions were first called from the frontend in commit `7819831` (2026-12-20 17:37 IST). That commit went to Production the same day, followed by `e55065d` and `0aabbc8`.
- The functions are defined only in Staging scripts 96, 98, 103 and 104 (none of which were applied to Production) and in `01_PROD`, which has not been run.

**When it fails:**
- It fails **before any database write**. PostgREST refuses a function it cannot find, so nothing runs and nothing is stored.
- The photo case fails at the storage upload, which also writes nothing to the database.

**It is a genuinely missing schema.** It is not a permission or signature mismatch. Read-only API checks on Production confirmed:

| Object | Result |
| --- | --- |
| The 5 review tables | All missing (`PGRST205`) |
| The 60 columns `01_PROD` adds to `testimonials` | All missing (`42703`) |
| A control column (`testimonials.body`) | Present |

The owner's earlier fingerprint (report 75) also shows the functions and the bucket missing.

**`submit_detailed_trek_review`:**
- It is exported from `reviews.js:380`, but **no screen calls it**.
- It is not part of the failure.
- `01_PROD` correctly does not create it.

---

## 3. Audit of the rollout package

### 3.1 Compatibility with the Production schema

**One gap, in my copy, not in Production:**
- The isolated copy is built from the repository's Production scripts. It lacked `bookings.booking_code` and `bookings.trek_name`.
- `01_PROD` then refused to run, and changed nothing: *"public.bookings is missing expected column(s) for certificate export."*
- A read-only API check shows that **real Production has both columns.** A known column returns "permission denied"; an unknown one returns "does not exist".
- After adding them to the copy, everything below passed.
- **Note:** no Production script in the repository creates these two columns. Production has drift from the repository. Preflight row `08_bookings_export_cols` must show **6 of 6** before you run `01`.

**No conflicts:**
- None of the 5 tables, 60 columns or 12 new functions exists on Production.
- Three existing functions are **replaced**: `fn_testimonials_guard`, `moderate_trek_review` and `get_public_trek_reviews`. `00S` saves their current text first.

### 3.2 Security audit of `01_PROD`

| Check | Finding |
| --- | --- |
| Destructive statements | **No table, column or row is dropped or deleted.** See the list below this table. |
| Function safety | Every `SECURITY DEFINER` function has a pinned `search_path`. |
| What `anon` can run | Only the policy check, the review submission, the QR-link lookup, the public review list, and the photo-visibility helper. |
| RLS | Enabled on all 6 review tables. Rate-limit and cooldown tables are closed to `anon` and `authenticated`; QR tokens are closed to `anon`. |
| Anonymous abuse | Hidden spam-trap field, strict input validation, HTML angle brackets stripped, length caps, 1–5 rating range, guests cannot attach photos. Rate limit: **3 per hour per e-mail address** (bypass: §6 C). There is no IP-based limit (the database never sees the IP) and no CAPTCHA. |
| Duplicate submissions | Partial unique indexes for guests and for signed-in users. A same-key retry returns the original review. A signed-in user's key never matches another user's review or a guest's. An advisory lock serialises one sender. |
| Privilege escalation | None found. Moderators cannot rewrite a reviewer's words, consent or identity; the new guard enforces this. Moderation needs `reviews.moderate`, MFA (aal2) and a registered admin session. |
| Personal-data exposure | `anon` cannot read e-mail, certificate name or e-mail, private name, staff notes, user or booking ids. Public reviews show "Anonymous" unless the reviewer consented. Remaining gaps: §6 A and §6 D. |
| Authentication | The admin "login required" switch works: guests are refused, signed-in users are accepted. Every admin function refuses `anon` and non-admins. |
| Failure safety | One transaction. Fail-closed preflight. Post-conditions roll everything back if an existing review would change, or if `anon` or a customer could read rows or columns they should not. It refuses to run a second time. |

**What `01_PROD` changes on existing objects** (none of it removes data):
- It replaces three `testimonials` CHECK rules with wider ones:
  - body length goes from 10–600 to 2–1200;
  - two moderation statuses are added;
  - `customer_link_chk` is relaxed: a `customer` row may now lack `user_id` when it has no `booking_id`.
- It narrows `testimonials_public_read` from all roles to `anon` only. Public pages use the `get_public_trek_reviews` function, so they are unaffected.
- It backfills consent and verification flags on existing rows. Only `updated_at` and the audit log change for the one live row.

### 3.3 Rollback `01R`: what it does and does not do

**Removes:**
- the 10 new entry points: the submit, policy and QR-lookup functions plus the admin functions;
- `get_my_reviews()`, while `testimonials_self_read` still exists;
- the guest idempotency index.

**Keeps:**
- every review, including those submitted after the rollout;
- all new tables and columns, the private bucket, the storage policies and `can_view_review_photo`.

**Does not restore:**
- the **three replaced functions**;
- the old CHECK rules;
- `testimonials_public_read` for all roles;
- the old `anon` column grants.

For exact original functions, run the definitions saved by `00S` (tested: byte-for-byte identical). After `01R` the Review page shows "migration pending" again. `01` can then be re-run (tested).

---

## 4. Test results (isolated PostgreSQL 17, Production-shaped copy)

**How the test copy was built:**
- The copy is rebuilt from the repository's scripts plus Supabase stand-ins: roles, `auth.uid()`, storage, and the other application's 7 tables, a function and a bucket.
- It matches report 75's fingerprint: 5 policies, the 10–600 body rule, the same functions present and missing, 1 review row.
- Logs are in `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/ISOLATED_TESTS/results/`.

| Suite | Result |
| --- | --- |
| `00_PROD` preflight | **25 / 25 ready** |
| `01_PROD` rollout | Committed |
| `01V` verification | 33 rows: 31 ok, 1 info, and `16_active_moderators` false (the copy has no admin). **With one moderator: 33 / 33 ok.** |
| Behaviour tests: guest and customer submit with the **exact live payload**, signatures, duplicates, 16 malformed or abusive inputs, rate limit, login switch, 12 unauthorized admin calls, RLS and column privileges | **70 / 70 pass** |
| Moderation end-to-end: guest review approved by an MFA-verified content admin, then shown publicly as "Anonymous" without e-mail | **13 / 13 pass** |
| Signed-in photo upload: own folder only, images only, private until approved | **8 / 8 pass** |
| Data preservation: existing review, other application's tables, policies, function and bucket, `bookings`, `treks`, `batches`, `audit_log` | **Unchanged.** Only change: the 12 new functions. |
| Failure injected just before COMMIT | Database **identical** to before |
| Second run of `01_PROD` | Refused, zero changes |
| `01R`, then `01` again, then `01V` | Reviews kept; re-run succeeds; 01V as above |
| `00S` snapshot | Read-only enforced; 4 of 4 functions captured; restore from the snapshot is byte-identical |

**Not covered by the tests:**
- Two concurrent requests at the same moment. PGlite has a single connection, so this was not tested. The unique indexes reject a racing duplicate (tested directly).
- Supabase-specific behaviour beyond the stand-ins: PostgREST schema reload, the real storage API.

---

## 5. Frontend compatibility

1. **No change needed for the fix.** The live `0aabbc8` payload works as it is with `submit_open_trek_review` (tested).
2. The other tool's **uncommitted** changes to `reviews.js` and `ReviewPage.jsx` read `submission_available`. They are compatible with `01_PROD` but not required. Review them separately; they are not part of this fix.
3. **Do not run `03`.** The live "My reviews" page (`reviews.js:187` `fetchMyReviews`) reads `testimonials` directly through `testimonials_self_read`, and `03` removes that policy. The uncommitted working copy switches to `get_my_reviews()`, which must be deployed first.
4. **Admin screens still broken after `01`.** Not part of the public error. These call functions that `01_PROD` does not create:
   - `ReviewModerationView.jsx:377` → `admin_set_review_trek`;
   - `ReviewQrAndExportPanel.jsx:173/190/210/227` → `admin_issue_review_qr_token`, `admin_revoke_review_qr_token`, `admin_upsert_trek_leader`;
   - `TrekLeadParticipantSheetPanel.jsx:304` → `admin_review_plan_report`.

   Until a follow-up migration adds them, QR links and trek-lead names can't be managed from the admin panel.

---

## 6. Owner decisions (none were chosen for you)

| # | Decision | Needed before `01`? | What the tests show |
| --- | --- | --- | --- |
| **G** | Authorise running `00`, `00S`, `01` and `01V` on Production | **Yes** | — |
| **B** | `01` publishes five trek-lead first names (Manoj, Harsh, Hari Krishna, Sunil, Devaraju) in a table anyone can read. Confirm or correct them (`01_PROD:215-221`). | **Yes** | The names are readable by `anon` (needed for the form's dropdown) |
| **C** | Guest limit: 3 per hour **per e-mail address**. A sender who changes the address is not limited. Accept, or ask for a different rule. | **Yes** (the rule is built into `01`) | 4th submission from the same address refused; new address accepted |
| **A** | Admins who pass the MFA and session checks can read reviewer e-mails directly (`testimonials_admin_select`). Accept, or ask for a column lock. | Yes (e-mails start being stored with `01`) | Moderator at aal2: readable. Editor at aal1: 0 rows |
| **D** | A customer can read staff notes on their own review via the API (§8.7 #4). Interim rule needed: staff must not write sensitive text in `internal_moderation_notes` until `03` and the frontend change are deployed. | Yes (accept the interim rule) | Confirmed readable |
| **E** | `02`: remove direct admin writes (`testimonials_admin_write` lets super and content admins edit or delete reviews without a reason). This risk already exists today. | No | A content admin deleted a review directly, with no reason |
| **F** | Whether and when to deploy the uncommitted frontend changes | No | — |
| — | Confirm at least one admin holds `reviews.view` and `reviews.moderate` | Checked by `01V #16` | Otherwise new reviews can't be approved |

§8.7 items 1 (which database: `nyeuhreixmpajemmhhwb`, from the live bundle) and 2 (snapshots: `00S`) are resolved. Item 8 (the Staging body-length rules) only affects Staging.

---

## 7. Run book (the owner runs it; Supabase SQL Editor, Production)

1. **Authorise** decisions G, B, C, A and D in writing.
2. Open the Supabase dashboard and confirm that the URL contains **`nyeuhreixmpajemmhhwb`**. Under *Database → Backups*, confirm a recent backup or point-in-time recovery exists. If none does, take one with your own tooling first.
3. Run **`00_PROD_REVIEW_PREFLIGHT.sql`**.
   - Expect: 25 rows, all `ready = true`, including `00_database_identity = PRODUCTION` and `08_bookings_export_cols = 6 of 6`.
   - If any row is false, **stop**.
4. Run **`00S_PROD_PRE_ROLLOUT_SNAPSHOT.sql`**.
   - Expect: identity `PRODUCTION (7/7 …)` and totals `reviews=1 | policies=5 | functions_snapshotted=4 of 4`.
   - **Download the result as CSV** and keep it.
5. Run **`01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql`**: the whole file, once.
   - Expect: *Success. No rows returned.*
   - Any message starting `ABORTED` or `PRODUCTION GATE` means **nothing changed**. Keep the message and do not retry.
6. Run **`01V_PROD_REVIEW_READINESS_VERIFICATION.sql`** (read-only).
   - Expect: 33 rows, every `ok = true`, except `info_direct_admin_writes` (blank).
   - If `16_active_moderators` is false, assign a moderator before announcing reviews.
7. **Smoke test.** In a private window, open https://antharikshatrekkers.com/review.
   - The "migration pending" message must be gone.
   - Optional: submit one clearly marked test review. This writes one pending row. Then reject it in Admin → Reviews.
8. Do **not** run `02` or `03`.

**Rollback:**
- If something is wrong after step 5, run `ROLLBACKS/01R_PROD_REVIEW_SUBMISSION_ROLLBACK.sql`. Reviews are kept, and the page returns to "migration pending".
- For the exact original functions, also run the three `01_function_definition` texts from the step 4 CSV.
- The limits are in §3.3.
