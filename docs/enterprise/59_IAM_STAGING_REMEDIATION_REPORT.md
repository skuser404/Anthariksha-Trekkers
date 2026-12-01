# 59 — Admin IAM: Staging Remediation Report

| | |
|---|---|
| Scope | Review and correction of IAM steps 15–19 before any staging deployment |
| Target | Staging `uygidabjpzbcmmgwnrku` only. Production `nyeuhreixmpajemmhhwb` was not contacted. |
| What was executed | **Nothing remote.** No SQL was run against any database, nothing was deployed, and no administrator was bootstrapped, promoted or created. Trek records were not touched. |
| Supersedes | The Step 15–19 sections of [58_ADMIN_IAM_IMPLEMENTATION_REPORT.md](58_ADMIN_IAM_IMPLEMENTATION_REPORT.md) where they conflict |
| Recommendation | **Conditional GO for staging. NO-GO for production.** See §6. |

Line numbers refer to the corrected files.

---

## 1. Findings and fixes

### 1.1 Step 17: four invalid dollar-quote delimiters (blocker) — FIXED

- **Cause.** The generator script built Step 17 with JavaScript `String.replace()`. In a JS replacement string, `$$` means one literal `$`, so `as $$` / `$$;` became `as $` / `$;`.
- **Effect.** PostgreSQL rejects the file at the first one. The real PG 17 parser on the original file reports: `syntax error at or near "$" (line 201)`. Because the step runs in one transaction, it would have aborted with zero changes.
- **Fix.** The four bodies are restored, using function replacers.

| Function | Corrected lines |
|---|---|
| `moderate_trek_review` | 241 (body ends `$$;`) |
| `admin_delete_trek_review` | 336 |
| `can_view_group_picture` | 366 |
| `list_visible_group_pictures` | 400 |

A diff against their Step 12 / Step 13 originals confirms that the only other changes are the intended permission checks (`has_admin_role` → `has_admin_permission`). Nothing else was corrupted.

**Why the earlier tests missed it.** They were regex checks. Two layers now guard against this:
1. A dependency-free SQL lexer in `test_iam` that flags any stray `$`. It has a fixture reproducing the original defect.
2. `scripts/validate_sql.mjs`, which parses every statement, every PL/pgSQL body and every dynamic policy text with the PostgreSQL 17 parser. Negative-tested: it reports the original Step 17 at line 201, and an injected PL/pgSQL error in Step 16.

### 1.2 Step 16: recovery-code generation — FIXED
`generate_admin_recovery_codes` (16:1074) checked only "is a member" and the JWT `aal` claim. It now requires:
- an active administrator;
- `aal2` **and** `admin_mfa_satisfied()`;
- `admin_session_valid()`, a registered, unexpired, unrevoked admin session;
- `_require_admin_step_up()` (16:1098), a step-up session bound to this sign-in.

All of these run before any write.

Viewers and auditors were previously barred from step-up entirely, so the new rule would have locked them out of their own codes. `open_privileged_session` (16:1043) now lets them open a step-up **only** with scope `mfa_recovery_codes`. Every other step-up action also needs a permission they don't hold, and the legacy Edge step-up actions are limited to `super_admin` / `root_infra_admin`.

The frontend mirrors this:
- `adminSessionContext.jsx` lets those roles request a step-up for that scope only.
- Identity & Access is now reachable by every admin: the MFA tab is self-service, and the other tabs are filtered by permission.

Consumption (`consume_admin_recovery_code`) was audited and is unchanged:
- service role only;
- bcrypt comparison;
- `FOR UPDATE` row locking;
- the code is never raised or logged (asserted by test);
- failed attempts are audited and persist, because the function returns false rather than raising.

### 1.3 Invitation resend: counters didn't reflect actual sends — FIXED

**Old behaviour.**
- `admin_refresh_invitation` extended `expires_at` and set `status = 'pending'` **before** the email was sent.
- On delivery failure, the Edge Function called `admin_revoke_invitation`. A failed resend therefore **destroyed a previously valid invitation**.
- Expiry reflected attempts, not deliveries.

**New behaviour.**

| Where | Change |
|---|---|
| `admin_refresh_invitation` (16:365) | Authorises only and **changes nothing** (asserted by test). New server throttle: 60 s between sends (16:393) and at most 10 sends. It refuses never-delivered invitations, and refuses reactivating an expired one while another is pending. |
| `admin_bind_invitation(uuid, uuid, boolean, uuid)` (16:285) | The only writer, called after Supabase Auth accepted the email. It sets the new expiry, status, `send_count = send_count + 1` and `last_sent_at = now()` (16:348). The audit actor is the requesting admin (`p_requested_by`). The old 2-argument version is dropped (16:284), and a post-condition aborts if it still exists. |
| `iam.ts` resend path | On delivery or bind failure it returns an error and **does not revoke**. The previous invitation stays valid until its old expiry. The Edge durable limits are kept: 20/h per admin and 5/h per invitation. |
| Step 19 check 15 | Verifies `send_count` and `last_sent_at` are consistent. |

### 1.4 Onboarding trigger detection — FIXED
`complete_admin_onboarding` tested `pg_trigger where tgname = 'trg_admin_password_changed'`. Any trigger with that name, on any table, even disabled, satisfied it.

The new `_iam_trigger_installed()` (16:470) requires all of:
- the name;
- `tgrelid = auth.users`;
- `tgfoid = public.fn_auth_password_changed()`;
- not internal;
- enabled (`O` / `A`);
- `FOR EACH ROW`, `AFTER`, `UPDATE`;
- the `encrypted_password` column.

It is used at 16:585.

### 1.5 Auth triggers: required vs optional — FIXED

| Trigger | Class | Missing → |
|---|---|---|
| `trg_admin_password_changed` | **REQUIRED** | Without it, an invited *existing* account passes onboarding with its old password, so forced password setup is silently skipped. |
| `trg_admin_mfa_factor_changed` | optional | Lose MFA enrol/remove audit rows and step-up revocation on self-removal. |
| `trg_admin_identity_linked` | optional | Lose identity-link audit rows. |

Changes:
- **Install notices.** `STEP16_REQUIRED_CONTROL_MISSING` (warning, 16:1320) or `STEP16_OPTIONAL_AUDIT_TRIGGER_MISSING`.
- **Final notice (16:1364–1375).** It is computed from the catalog, not from the install blocks. It reads `…COMMITTED (all required and optional controls installed)`, `…COMMITTED_WITH_OPTIONAL_GAPS`, or the warning `…COMMITTED_WITH_REQUIRED_GAP`. A full success is never reported with a gap.
- **Fail closed (16:598).** Without the required trigger, onboarding returns `password_verification_unavailable`. It proceeds only if the owner explicitly sets `admin_security_settings.allow_onboarding_without_password_event = true` (16:466; SQL only, documented in the README Step 16 gate). Step 19 check 8 then reports `ACCEPTED_RISK`.
- **Trigger bodies never block Supabase Auth.** Internal errors become warnings. A missing password event then keeps onboarding blocked, which is the safe direction.
- **Visibility.** The new `admin_auth_trigger_status()` (16:515) feeds Identity & Access → Overview and Login & OAuth.

### 1.6 Group-picture storage — FIXED

**Problem.** Supabase `remove()` issues a DELETE whose `WHERE` / `RETURNING` also requires the row to pass a **SELECT** policy. The only group-pictures SELECT policy, `can_view_group_picture(name)`, matches files referenced by a `trek_group_pictures` row. The app updates or deletes the row **before** removing the file. So every file deletion silently did nothing, for every role (the adapter reported "not deleted"). Replaced and deleted pictures were orphaned.

Policies in Step 17 §4:

| Policy | Rule |
|---|---|
| `Group pictures perm insert` | unchanged: `gallery.upload` and the path format |
| `Group pictures perm read` (472) | read-for-delete: `gallery.delete` sees every object; an uploader sees **only their own** objects (`owner_id = auth.uid()`). Authenticated only. Public and participant viewing is unchanged (Step 13). |
| `Group pictures perm delete` (483) | `gallery.delete`, or an uploader removing **their own** file that no record references (`group_picture_path_in_use`, 17:435). This covers failed-upload clean-up and the old file after a replacement. A file backing a live record cannot be deleted by an uploader. |

- **No permission-tier storage `UPDATE` policy, by design.** An in-place overwrite would swap a moderated photo without re-review. Replacement already uploads a new path.
- **Consent reset on replacement.** Consent recorded for the old photo used to carry over to the new file. The new `trg_tgz_replace_resets_consent` (17:214, 236) runs after the Step 13 guard. It resets consent to `not_recorded`, sharing off, the picture private, and clears the recorder.
- The Images-bucket policies are unchanged. Those buckets already have a public SELECT policy, so remove works.
- README 17B now holds the exact SQL for all **5** policies (it previously said "shown in the notice", but the notice showed none).

### 1.7 Permission policies and triggers (privilege-escalation review)

| Finding | Severity | Status |
|---|---|---|
| Publish guard fired only on `UPDATE OF publication_status`, so a member with `*.edit` but not `*.publish` could rewrite a **live** trek, CMS page or gallery item. | High | **Fixed** (17:100–151). It fires on every UPDATE: without publish, a live row is locked and a row can't be made live. Inserts are stored as `draft` (the column defaults to `published`, which previously made Editor inserts fail). The post-condition verifies 9 triggers by function, timing, events and "not UPDATE OF". |
| Review `approve` set `is_published = permission_granted`, so `reviews.moderate` alone could publish. | Medium | **Fixed** (17:285). Publishing needs `reviews.publish`. |
| Step 17 post-condition accepted `>= 40` policies. | Low | **Fixed**: exactly 58 (17:597). |
| `_assert_member_target` wrote a `denied` audit row and then raised. The rollback discards it, so the row never persisted. | Low (misleading) | **Fixed**: removed with an explanatory comment (16:137). Denials appear in the API and Edge logs. |
| The **`admin` tier passes the legacy wildcards** `has_admin_role(NULL)` / `is_admin()`. Through the Stage 6 split policies it can **read** every wildcard-readable table, including `profiles`, `privacy_requests`, `guardian_consents` and `cookie_consent_logs`, beyond its permission template. Its writes stay limited to the permission policies. This contradicts doc 57 §B1 ("deny by default"). | Medium | **Open: owner decision** (§5). It is not changed silently, because it alters about 40 legacy policies and the admin-tier screens I can't test here. |

Verified as safe:
- Client writes to `profiles.role` / `account_status` are impossible. Step 09 grants UPDATE only on `(full_name, phone, date_of_birth, gender)` and no INSERT.
- `admin_role_assignments` has no client write grant, and the guard trigger protects the primary.
- Every new definer function pins `search_path`.
- No new policy targets `anon`.
- Each migration aborts unless exactly 28 treks remain.

### 1.8 Rollback instructions (Steps 15–19) — FIXED

**Step 15 (15:700).** The old order dropped functions before the tables and policies depending on them, which Postgres refuses. The new order is:
1. restore the Stage 6 role checks;
2. drop dependent objects (`ara_members_view`, the guard trigger);
3. drop the tables;
4. drop the functions.

It also covers new-tier role keys before restoring the old check constraint, and never re-creates `ara_admin_manage`.

**Steps 16–18.**
- **Step 16 (16:1380):** every function and signature is listed explicitly (including the 4-argument bind). `_audit` is dropped only after Step 17. The settings column is removed.
- **Step 17:** adds the new trigger, the functions, the `perm read` storage policy and `group_picture_path_in_use`.
- **Step 18 (18:56):** a single audited transaction that clears the primary so the bootstrap can be re-run.

The cross-step order **18 → 17 → 16 → 15** is stated in every block and in the README.

### 1.9 README — UPDATED
`00_README_EXECUTION_GUIDE.md`:
- records Steps **01–14 as COMPLETED** on the 49-table baseline, with no re-run instructions;
- adds a read-only **14B state check** before Step 15;
- keeps a STOP gate after every step and the explicit owner decision for Step 18;
- adds the Step 16 required-control gate and the exact 17B SQL;
- sets the deploy order: SQL 15 → 17, then the Edge Function (which needs the new bind signature), then the frontend, then 18 and 19;
- states the dependency-ordered rollback.

---

## 2. Modified files

**SQL.** All five corrected files are complete on disk; validate them with `npm run validate:sql`.
- `ANTHARIKSHA_STAGING_SQL/15_ADMIN_IAM_CORE_MIGRATION.sql` — rollback only
- `ANTHARIKSHA_STAGING_SQL/16_ADMIN_MEMBERS_ONBOARDING_RECOVERY_MIGRATION.sql`
- `ANTHARIKSHA_STAGING_SQL/17_PERMISSION_POLICIES_AND_CONSENT_MIGRATION.sql`
- `ANTHARIKSHA_STAGING_SQL/18_IAM_BOOTSTRAP_PRIMARY_ADMIN.sql` — rollback only
- `ANTHARIKSHA_STAGING_SQL/19_IAM_VERIFICATION.sql`
- `ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md`

**Edge Function.**
- `supabase/functions/admin-secure-ops/iam.ts` — the resend flow and 4-argument bind

**Frontend.**

| File | Change |
|---|---|
| `src/admin/adminSessionContext.jsx` | Recovery-code step-up for Viewers and Auditors; Identity & Access reachable by every admin |
| `src/admin/AdminSetup.jsx` | `password_verification_unavailable` message |
| `src/lib/adminIam.js` | `getAuthTriggerStatus` |
| `src/admin/iam/IamCenter.jsx` | Trigger status in Overview and Login & OAuth |
| `src/admin/iamPolicy.js` | Comment only |

**Tests and tooling.**

| File | Change |
|---|---|
| `scripts/test_iam.mjs` | 47 tests, 15 new: lexer, structure, resend, storage, onboarding, triggers, rollback, README |
| `scripts/validate_sql.mjs` | New: PostgreSQL 17 parser validation |
| `package.json` | `validate:sql` script. No new dependency; adding one was blocked by the permission policy, see §4. |
| `docs/enterprise/59_IAM_STAGING_REMEDIATION_REPORT.md` | This report |

---

## 3. Test results (local, 28 Nov 2026)

| Command | Result |
|---|---|
| `npm run test:iam` | **47 passed, 0 failed** |
| `npm run test:p0` | **26 passed, 0 failed** |
| `validate_sql.mjs` with `@libpg-query/parser@17.8.0` (installed in a scratch folder, not the project) | **All 5 files parse**: 15 (76 statements, 11 functions), 16 (79, 30), 17 (44, 11, plus 15 dynamic policy texts), 18, 19 |
| `npm run validate:sql` in the project | `SKIPPED` (parser not installed in the project) |
| Negative test of the validator | Fails the original Step 17 at line 201 and an injected Step 16 PL/pgSQL error, as expected |
| `npm run scan:secrets` and `--history` | 0 blocking findings; INFO only (publishable keys) |
| `npm run build:staging` | Succeeds; the bundle targets the staging project |

**Not tested** (no database, Auth, email, Storage, MFA or browser was used):
- any SQL execution;
- object, column or permission resolution against the real schema (the parser checks syntax only);
- storage behaviour;
- invite and resend emails;
- TOTP and recovery flows;
- the UI in a browser.

---

## 4. Remaining manual staging checks

1. Run **14B** and confirm `treks = 28` and the step 11–13 objects are present.
2. **Step 16:** read the final notice. If it says `REQUIRED_GAP`, stop and choose an option under the README Step 16 gate.
3. **Step 17:**
   - if it prints `STEP17_STORAGE_NOTICE`, apply 17B as the storage owner;
   - confirm the `owner_id` column name (or use `owner` on older Storage).
4. **Step 19:** no `FAIL`; check 8 is `PASS` (or `ACCEPTED_RISK` by explicit decision); check 13 is `PASS`.
5. **Storage QA:** as an Editor, check that:
   - upload works;
   - replace works, the old file is removed, and the new photo is private, `pending` and consent `not_recorded`;
   - deleting another uploader's referenced file is refused;
   - a `gallery.delete` holder can delete.

   This also confirms the inferred "remove needs SELECT" behaviour.
6. **Resend QA:**
   - resend to an unconfirmed invitee: confirm Supabase re-sends the invite for an existing unconfirmed user, and that `send_count` and `last_sent_at` increment;
   - resend twice within 60 s: the second is refused;
   - with SMTP broken, a resend leaves the invitation untouched.
7. **Publish guard QA:** an Editor's new trek is saved as a draft, and the Editor cannot edit a live trek. An Admin can.
8. **Recovery codes QA:** generating codes asks for step-up; a Viewer can generate their own codes.
9. **Optional local check:** `npm install --save-dev --save-exact @libpg-query/parser@17.8.0`, then `npm run validate:sql`. I tried to add it and the action was blocked by the permission policy, so it is your call.

---

## 5. Open owner decision

**`admin` tier and the legacy read wildcards (§1.7).**
- **Option A (recommended):** exclude `admin` from `has_admin_role(NULL)` / `is_admin()`, as is already done for Editor and Viewer, and add permission-based read policies for the modules the Admin tier needs. This needs its own reviewed migration and QA.
- **Option B:** accept that Admins can read customer and privacy tables, and document it.

Until decided, **don't invite `admin`-tier members on staging**. Super Admin, Editor, Viewer and the legacy roles are unaffected.

---

## 6. GO / NO-GO

**Conditional GO for staging execution of steps 15 → 19**, under the README's manual gates, provided that:
1. the 14B state check matches;
2. each step is stopped and reviewed after it runs;
3. the Step 16 final notice and Step 19 results are reviewed before sign-off;
4. no `admin`-tier member is invited until §5 is decided.

Staging is the environment where the remaining runtime checks in §4 must happen. The SQL is now syntactically valid against the PostgreSQL 17 parser, but nothing has run against the real schema.

**NO-GO for production.** Production stays untouched until staging passes Step 19 and the §4 QA, and the owner has made the §5 decision.
