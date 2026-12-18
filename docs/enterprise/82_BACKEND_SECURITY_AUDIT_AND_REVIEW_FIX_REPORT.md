# 82 — Backend & Security Audit (Priority 1) and Review Approval Fix (Priority 2)

**Date:** 2026-12-11
**Brief:** "Master Engineering, Cybersecurity & Infrastructure Prompt". This report covers the first two items of its work order (§18):
- Priority 1: repository and security audit;
- Priority 2: the review approval bug.

Priorities 3–10 are planned in §8.

**Environments:**
- Staging `uygidabjpzbcmmgwnrku`: anonymous read-only requests only.
- Production `nyeuhreixmpajemmhhwb`: anonymous read-only requests only.

**Safety:** I executed no SQL anywhere. I made no deployment, no push, no commit, and no credential or role change. Detailed findings that would help an attacker are kept in the git-excluded `docs/security/BACKEND_AUDIT_ADDENDUM_2026-12-11.md`, because this repository is currently public (finding C-1).

---

## 1. Summary

| | Result |
|---|---|
| Review bug | **Root cause found and reproduced.** "Approve" only publishes a review when publication permission exists (from the reviewer, or recorded in writing for an editorial testimonial) and the moderator holds `reviews.publish`. Otherwise the review is stored as *approved but hidden*, and the admin screen still says "Approve: done". Both databases currently show **0** public reviews. |
| Fix | Staging SQL step **45** (+ verification 46, rollback 45R) and a small admin-screen change. The consent rule stays. Admins now see the real outcome and the reason, and can publish an editorial testimonial with recorded permission in one step. They can correct an editorial testimonial's trek (audited). Repeated clicks no longer write twice. Star ratings count booking-verified reviews only. |
| Fix status | Code complete and tested in a database simulation (44/44 checks) and the new `npm run test:reviews` (15/15). **Not yet run on staging**: you run step 45 (see §3.6). |
| Audit | 1 Critical, 3 High, 6 Medium, 2 Low (both fixed here), 6 Informational. See §4. The Critical one is that the GitHub repository is **public** and `main` has **no branch protection**. |
| Important change found | Production now has the same review, admin-access, booking and theme tables as staging. On 2026-12-01 it had only the Stage 1–2 tables. The repository contains no record of who applied this or which steps were applied (H-2). |
| Regression | Both builds pass. All 15 existing suites pass unchanged. |

---

## 2. Architecture as found (verified, not assumed)

The brief mentions Next.js; the project is not Next.js.

- **Frontend:** Vite 5 + React 18 single-page app (react-router 6.30), served statically by Vercel.
  - There are **no server API routes**, so Next.js "revalidation" does not apply.
  - There is no server-side cache: public review lists are fetched live on each page load (`src/lib/cms.js`, `src/components/reviews/TrekReviews.jsx`).
- **Backend:** Supabase.
  - Postgres with row-level security (RLS) on every table.
  - SECURITY DEFINER RPCs (database functions that run with elevated rights) for privileged actions.
  - Supabase Auth with TOTP MFA for admins.
  - One Edge Function, `admin-secure-ops`: admin operations plus 45 e-mail actions (booking, payment, lead and account notices).
- **Migrations:** `ANTHARIKSHA_STAGING_SQL/` steps 01–44, run manually in the SQL editor. Steps 43/44 are uncommitted work by the other agent.
- **Admin:** `/control-room` (alias `/antariksha-control-panel`).
  - Role and permission model: steps 15–17.
  - Every review decision is audit-logged by a trigger.
- **Hosting headers (`vercel.json`):**
  - HSTS (preload);
  - CSP with `script-src 'self'` and `frame-ancestors 'none'`;
  - nosniff, COOP/CORP, a restrictive Permissions-Policy;
  - noindex and no-store on the admin paths.
- **Tooling:**
  - Node test scripts (`npm run test:*`);
  - a secret scanner (`npm run scan:secrets`);
  - no ESLint configuration, no TypeScript, no CI workflow (M-6).

---

## 3. Priority 2 — Review approval bug

### 3.1 Symptom

The admin selects a review, picks the trek and approves it. The review never appears on the public website.

### 3.2 How a review becomes public (the full path)

1. **Submission.** A customer submits through `submit_trek_review`. This needs a confirmed booking whose trek date has passed.
   - The review is created as `pending`, not published.
   - Its trek comes **from the booking**.
   - The customer's "allow publication" tick sets `permission_granted`.
2. **Moderation.** The admin acts on the **Reviews & Ratings** screen (`src/admin/editors/ReviewModerationView.jsx`), which calls `moderate_trek_review`.
   - The function checks the `reviews.*` permission and MFA (aal2), locks the row and writes the audit log.
3. **Public read.** Visitors see only rows that are approved **and** have publication permission **and** are published.
   - This is enforced in three places: RLS `testimonials_public_read`, `get_public_trek_reviews`, and the guard trigger that refuses to keep `is_published = true` without approval and permission.
   - The homepage uses the list without a trek filter; the trek page filters by `trek_id`.

### 3.3 What I checked

| Check | Finding |
|---|---|
| Trek ID consistency | `testimonials.trek_id` → `treks.id` (text, foreign key). The trek page passes `trek.id` from the catalogue, which uses the database id. Consistent. No orphan trek ids among public reviews. |
| Public query and RLS | Correct: only approved + permitted + published rows. Safe columns only (no user, booking or moderation fields). |
| Caching / revalidation | None. Lists are fetched live on each page load. |
| Admin authorisation | `reviews.moderate`, or `reviews.publish` / `reviews.unpublish` for those decisions, plus aal2. Correct. |
| The trek picker on the admin screen | It is a **filter**, not an assignment. Choosing a trek there and pressing Approve does not link the review to that trek. There was no way to change a review's trek. |
| What "approve" does | Sets `approved`. Publishes only if `permission_granted` **and** the moderator holds `reviews.publish`; otherwise it stays hidden. The function still returns `ok: true`. |
| What the admin is told | Toast "Approve: done" (" · now public" only if published), gone after 2.6 s. A small note appeared only for missing permission, not for the other cases. |
| Live data (anonymous, read-only, today) | Staging: 28 treks, **0** public reviews, empty rating summary. Production: same: 28 treks, **0** public reviews. |

### 3.4 Root cause

"Approve" and "publish" are separate on purpose: since step 12, a reviewer's words are published only with their explicit permission. That rule is correct and stays. The defects were these:

1. **The server reported success without saying the review stayed hidden**, and the screen said "done". This is the reported bug. Two cases:
   - **Customer reviews:** whenever the reviewer had not ticked "allow publication".
   - **Editorial testimonials** (added by an admin from WhatsApp, e-mail and so on): **every time**, because they start without recorded permission. Approving one could never publish it, and the dialog text asked for steps in an order that wasn't obvious.
2. **No way to fix a wrong trek.** The trek picker looked like an assignment but was only a filter.
3. **Repeated clicks wrote twice** and created duplicate audit entries.
4. **Rating integrity.** Admin-entered testimonials counted towards star ratings, and could be shown as "verified".

The simulation reproduces the bug on the current staging chain (steps 3–22) before step 45 (checks BUG-01, BUG-02): approve returns `ok: true` while the review stays hidden, and the result carries no reason.

**Possible second cause, for you to rule out:** the live site (`anthariksha-trekkers.vercel.app`) reads the **production** database. The local admin (`npm run dev`) and preview builds use **staging**. A review approved in one database never appears on a site that reads the other. Query 2 of step 46 (read-only) shows, per database, exactly why each review is or isn't public.

### 3.5 The fix

**Database: `ANTHARIKSHA_STAGING_SQL/45_REVIEW_APPROVAL_AND_PUBLICATION_FIX.sql`**

- One transaction.
- Pre-checks abort with zero changes if steps 11/12/15/17 are missing.
- No rows are inserted, updated or deleted.
- No tables, columns or policies are dropped.

What it changes:

1. **`moderate_trek_review(uuid, text, text)`.** Same signature and the same role, MFA and consent rules. Its result now includes:
   - `is_public`;
   - `not_public_reasons` (`reviewer_permission_missing`, `written_permission_not_recorded`, `publish_permission_missing`, `unpublished`, `not_approved`);
   - `trek_id` and `trek_name`;
   - `unchanged`.

   A decision that is already in effect is a no-op: no second write, no duplicate audit entry. A new decision, `approve_with_offline_permission`, applies to editorial testimonials only and needs a reason saying where the written permission is kept. It records the permission and approves in one transaction. "Record written permission" on an already-approved testimonial now publishes it, so the two steps work in either order.
2. **`admin_set_review_trek(uuid, text, text)`** (new). Corrects the trek of an editorial testimonial.
   - Requires `reviews.moderate`, aal2 and a reason of 5–500 characters.
   - Unknown treks are refused.
   - **Booking-verified reviews stay locked to the trek on their booking.**
3. **Audit trigger.** Now also records trek changes (old and new trek, reason).
4. **`get_trek_rating_summary`.** Averages and counts use booking-verified customer reviews only.
5. **`get_public_trek_reviews`.** Same columns; `is_verified` is true only for booking-verified customer reviews.

**Verification:** `46_REVIEW_APPROVAL_AND_PUBLICATION_VERIFICATION.sql` (read-only).
- Query 1 runs 12 PASS/FAIL checks.
- Query 2 lists every review's visibility and the reason, without names, review text or account ids. Query 2 also works **before** step 45, so you can confirm the root cause on real data first.

**Rollback:** `45R_REVIEW_APPROVAL_AND_PUBLICATION_ROLLBACK.sql`. It restores the step 12 and step 17 function bodies, which a script copied verbatim and the tests compare byte-for-byte. It drops the new function and changes no rows.

**Admin screen (minimal integration change; visual design unchanged)**

- `src/lib/reviewModeration.js` (new, pure): `describeModerationResult()` and `NOT_PUBLIC_REASONS`. Works with the step 45 result and with the older result, so the screen is safe before step 45 is applied.
- `src/lib/reviews.js`: re-exports the helpers; adds the `approve_with_offline_permission` decision and `setReviewTrek()`.
- `src/admin/editors/ReviewModerationView.jsx`:
  - the toast states the real outcome: "public on <trek>", or a warning such as "approved but NOT public: the reviewer has not allowed publication yet";
  - each card shows **"Trek: <name>"**, marked "(from booking)" for customer reviews;
  - editorial cards get **"Change trek"** (reason required);
  - new **"Approve & record written permission"** button;
  - the "approved but not public" note covers every case;
  - moderation buttons are also available to roles that hold `reviews.moderate` (for example the `admin` tier), not only super/content admins.
- `src/admin/editors/_shared.jsx`: a warning toast style. Warnings and errors stay on screen for 7 s instead of 2.6 s. Every existing call uses `'error'` or the default, so they behave as before apart from the longer display time for errors.

### 3.6 How to apply and test with a real staging review (owner)

1. **Optional, read-only, before the fix.** In the **staging** SQL editor run only *Query 2* of `46_REVIEW_APPROVAL_AND_PUBLICATION_VERIFICATION.sql`. The `why` column shows why each approved review is hidden. You can run the same read-only query on production to compare.
2. In the **staging** SQL editor, run `45_REVIEW_APPROVAL_AND_PUBLICATION_FIX.sql`. Expect the notice `STEP45_MIGRATION_COMMITTED` and a one-row summary.
3. Run `46_…VERIFICATION.sql`. Query 1 should show **12 × PASS**.
4. Start the staging site (`npm run dev`), sign in to `/control-room`, and open **Reviews & Ratings**:
   - **Customer review:** press **Approve**. If the toast says "approved but NOT public: the reviewer has not allowed publication yet", the reviewer must allow publication in *My Bookings*; then press **Publish**.
   - **Editorial testimonial:** press **Approve & record written permission** and enter where the permission is kept.
5. Open the trek page **on the same environment** (the staging site, not the live site). The review appears under its trek, and the rating updates.
6. If anything is wrong, run `45R_…ROLLBACK.sql`.

Production needs a separate, reviewed copy after staging passes; I will prepare it on request. Step 45 is written for staging.

### 3.7 Tests

| Test | Result |
|---|---|
| Database simulation (PGlite + Supabase stubs; real staging chain steps 3–22, then 45, 46, 45R; harness kept locally in the git-excluded `docs/security/test_harness/review_simulation/`) | **44 / 44**. Areas covered: bug reproduced before the fix; migration applies and re-runs; approve with and without permission; permission granted later and then published; correct trek only; safe public columns; rating recalculation; reject and idempotent repeats; moderator without `reviews.publish`; editorial flows in either order; reason enforcement; trek correction and its audit entry; unknown trek; verified review cannot be moved; denial for visitors, customers and admins without MFA; direct-write attempts; review injection; all 12 step-46 checks; rollback keeps every row; 28 treks preserved. |
| `npm run test:reviews` (new: SQL safety and structure, rollback equals step 12/17 verbatim, read-only verification, result messages, admin screen wiring; runs the simulation when `REVIEW_SQL_SIM` is set) | **15 / 15** with the simulation; 14 + 1 skipped without it |
| Real staging admin test | **Not done:** I have no admin credentials. That is your step 4 in §3.6. |

### 3.8 Decisions for you to confirm

1. **Consent stays.** Approval never publishes without the reviewer's (or recorded written) permission.
2. **Star ratings count booking-verified reviews only.** Editorial testimonials still appear as stories, but don't move ratings and are never marked "verified". No visible change today, because there are 0 public reviews.
3. **Customer review, permission granted after approval.** It still needs one **Publish** click. Making it go live automatically when the reviewer grants permission is a one-line change if you prefer that.

---

## 4. Priority 1 — Audit findings

Severity follows the brief: Critical / High / Medium / Low / Informational. Unless marked otherwise, each finding was verified today.

| ID | Severity | Finding | Status |
|---|---|---|---|
| C-1 | **Critical** | **The GitHub repository is public, and `main` has no branch protection** (verified with the GitHub CLI). Under the brief's threat model (former partner, competitors, insiders), the following are readable by anyone: the full database design, the RLS and admin-access logic, all migration and recovery procedures, the security reports in `docs/enterprise/`, and the full commit history. Anyone with write access can push straight to `main`, which Vercel deploys. | **Owner action**, §7 items 1–2 |
| H-1 | High | Approved reviews stayed hidden while the admin was told "done" (§3). | **Fixed in code**; staging step 45 waiting for you to run it |
| H-2 | High | **Production database changed with no record in the repository.** Production now has the review, admin-access, booking-enquiry, theme and CMS tables. On 2026-12-01 it had only Stage 1–2. The repository has no execution log, so nobody can tell which steps ran, or whether the booking security fixes proposed on 2026-12-05 were included. The 2026-12-06 report's statement "production lacks admin access tables" is therefore out of date. | **Owner to confirm** what was run; I will then verify read-only |
| H-3 | High | **Open booking and enquiry findings from the 2026-12-05 audit** (1 Critical, 8 High) were not re-tested today. Their tables now exist on **both** databases, so they may be live. Details are in the private register. | **Re-tested 2026-12-11; fixed in code** in staging step 47 (report 83). Not yet run on any database |
| M-1 | Medium | A legacy admin policy lets super and content admins edit review rows directly, which skips the moderation function's reason and permission checks. Mitigation: the edits are still MFA-gated and audit-logged. | **Fixed in code** in staging step 47 (report 83). Not yet run on any database |
| M-2 | Medium | **"Notify me" / newsletter** sign-ups are stored as generic contact messages. There is no subscriber table, no duplicate prevention, no unsubscribe, no consent record and no categories. | Priority 5 |
| M-3 | Medium | **No security-event alerting.** No table for failed admin logins or suspicious events, no alert e-mails, no deduplication. | Priority 6 |
| M-4 | Medium | **Backups.** Only a manual export from the admin screen, plus whatever your Supabase plan provides (not verified). No tested restore and no recovery targets (RPO/RTO). | Priority 7 |
| M-5 | Medium | **Dependencies:** `react-router` 6.30.6 (open-redirect and ReDoS advisories) and `vite` 5.4.21 (development-server advisories, several specific to Windows, the platform used for development). The fixes need major upgrades. The site's own redirect check (`safeRedirect.js`) limits the open-redirect risk. | Separate upgrade branch, needs your approval |
| M-6 | Medium | **No lint, type-check or CI.** Tests run only when someone runs them, and nothing blocks a broken push to `main`. | Planned with C-1 (branch protection + CI) |
| L-1 | Low | The review screen showed moderation buttons by role name only; the newer `admin` tier could not moderate. | **Fixed** (§3.5) |
| L-2 | Low | Admin-entered testimonials could raise star ratings and be shown as "verified". | **Fixed** in step 45 |
| I-1 | Info | Architecture is a Vite/React SPA on Supabase, not Next.js (§2). | — |
| I-2 | Info | Strong hosting headers and CSP; admin paths are noindex and no-store. | Keep |
| I-3 | Info | The anonymous API schema listing is refused on both projects (HTTP 401). | Good |
| I-4 | Info | Secret scan: 568 files, 0 blocking findings. The only finding is the public anon key inside the local, git-ignored `dist/`. | Good |
| I-5 | Info | **Modules missing from the database:** no tables for homestays, subscribers, notification outbox or security events, on either database. The admin and CMS work in Priorities 4–6 must create them; they cannot be "repaired". | Plan, §8 |
| I-6 | Info | Vercel Preview environment variables are still not split (from 2026-12-06), so preview builds fail by design. | Owner action, §7 item 5 |

---

## 5. Files changed (all uncommitted)

**New**
- `ANTHARIKSHA_STAGING_SQL/45_REVIEW_APPROVAL_AND_PUBLICATION_FIX.sql`
- `ANTHARIKSHA_STAGING_SQL/45R_REVIEW_APPROVAL_AND_PUBLICATION_ROLLBACK.sql`
- `ANTHARIKSHA_STAGING_SQL/46_REVIEW_APPROVAL_AND_PUBLICATION_VERIFICATION.sql`
- `src/lib/reviewModeration.js`
- `scripts/test_review_moderation.mjs`
- `docs/enterprise/82_BACKEND_SECURITY_AUDIT_AND_REVIEW_FIX_REPORT.md` (this file)
- `docs/security/BACKEND_AUDIT_ADDENDUM_2026-12-11.md` (git-excluded)

**Modified**
- `src/lib/reviews.js`
- `src/admin/editors/ReviewModerationView.jsx`
- `src/admin/editors/_shared.jsx` (toast)
- `package.json` (adds `test:reviews` only)

**Not touched:** the other agent's uncommitted catalogue and pricing work (SQL 43/44, report 81, `unifiedCatalog.js`, `pricingRules.js`, `TrekManagementView.jsx`, `FeaturedTreks.jsx` and the rest of that set).

## 6. Regression results (2026-12-11, current working tree)

| Check | Result |
|---|---|
| `build:staging`, `build:production` | exit 0, exit 0 |
| `test:reviews` (new) | 15/15 with simulation (14 + 1 skipped without it) |
| `test:destinations`, `test:site`, `test:security`, `test:iam`, `test:p0`, `test:festival` | 21/21, 24/24, 7/7, 55/55, 33/33, 16/16 |
| Seasonal engine, theme scheduler, booking, e-mail and leads, operations, SQL injection and RLS, admin catalogue and pricing, round-5 negatives | 8/8, 27 (1 skipped), 6/6, 4/4, 4/4, 6/6, 9/9, 10/10 |
| `scan:secrets` | 0 blocking |
| `npm audit` | 2 high, 2 moderate (M-5); no automatic upgrade made |
| ESLint / TypeScript | Not available in the project (M-6) |

## 7. Actions needed from you

1. **Make the GitHub repository private.** GitHub → Settings → General → Danger Zone → Change visibility. Vercel keeps deploying from a private repository.
2. **Protect `main`.** Require pull requests and passing checks; block force-pushes and deletion. Turn on 2-factor authentication for every account with access, and enable secret scanning and push protection.
3. **Tell me which SQL steps were run on production, and when** (H-2). I will then prepare read-only verification for production.
4. **Run step 45 on staging and test with a real review** (§3.6). Share Query 1's PASS/FAIL output. Query 2 contains no personal data, so you can share it too.
5. **Vercel** (still open from 2026-12-06): add Preview-only staging variables, and restrict the current variables to Production.

## 8. Plan for the remaining priorities

| Priority | Next deliverable |
|---|---|
| 3 — RLS and authentication hardening | Re-test the open booking findings (H-3) against the real step 33–44 chain. Fold the 2026-12-05 proposed booking fix into a numbered staging step. Narrow the legacy direct-write review policy (M-1). Plan login throttling and alerts with Priority 6. |
| 4 — Admin backend and CMS | Homestay tables, RPCs and RLS (new). Policy CMS with revision history and publication metadata (extend `content_revisions` to legal documents). Social and contact settings through one audited RPC. |
| 5 — Enquiries and subscriptions | Enquiry reference plus a duplicate guard (request id). A notification outbox table with retry and deduplication, so a customer submission never fails because of e-mail. A subscriber table with consent record, categories, double opt-in and an unsubscribe token. A provider-neutral sender (e-mail first). |
| 6 — Security alerts and logging | A `security_events` table with an append-only trigger and retention. Failed-login and denial capture using the server-determined IP, never client headers. Severity plus a deduplication window, then alert e-mails through the outbox. |
| 7 — Backup and recovery | Confirm the Supabase plan's backups and point-in-time recovery. A scheduled encrypted logical export to separate storage. A tested restore to a scratch project. Proposed targets: RPO 24 h (≤ 5 min with point-in-time recovery), RTO 4 h. An incident runbook. |
| 8 — AWS readiness | Documentation only: service mapping, portability of the database, storage, e-mail and logging layers, dependency map, cost notes. No migration. |
| 9 — Domain readiness | Plan for `.in` primary and `.com` 301 redirect, canonical URLs, sitemap, robots.txt, e-mail DNS records. Nothing changes until you confirm purchase and DNS access. |
| 10 — Full regression and security tests | Everything above, plus the final report and the full handoff to Gemini. |

## 9. Handoff to Gemini (review moderation)

This is the interface the admin review screen now relies on. The full handoff follows when the remaining priorities are done.

- **`rpc('moderate_trek_review', { p_review_id, p_decision, p_reason })`**
  - Decisions: `approve`, `approve_with_offline_permission` (reason required, editorial only), `publish`, `unpublish`, `request_changes` (reason), `reject` (reason), `revoke_permission` (reason), `record_offline_permission` (reason, editorial only).
  - Returns: `{ ok, decision, unchanged, review_id, moderation_status, is_published, permission_granted, is_public, trek_id, trek_name, trek_listed, not_public_reasons[] }`.
  - Errors: 42501 (no permission or MFA), 22023 (invalid input or rule), P0002 (not found).
- **`rpc('admin_set_review_trek', { p_review_id, p_trek_id | null, p_reason })`**
  - Editorial testimonials only.
  - Returns the same visibility fields plus `unchanged`.
- **Display:** use `describeModerationResult(res, label)` from `src/lib/reviewModeration.js` (returns `{ kind: 'success' | 'warning', message }`) rather than reading `is_published` yourself.
- **Public site:** no change. Keep using `get_public_trek_reviews` and `get_trek_rating_summary`. `is_verified` now means booking-verified.
- **Please don't modify without coordinating:** `ANTHARIKSHA_STAGING_SQL/45*`/`46*`, `src/lib/reviewModeration.js`, the review functions in `src/lib/reviews.js`. Visual restyling of `ReviewModerationView.jsx` is fine as long as the calls and messages stay.
