# 83 — Supabase RLS and Authentication Hardening (Priority 3)

**Date:** 2026-12-11
**Brief:** "Master Engineering, Cybersecurity & Infrastructure Prompt", work order §18, Priority 3. This follows report 82 (Priorities 1–2).

**Environments:**
- Staging `uygidabjpzbcmmgwnrku`: anonymous read-only requests only.
- Production `nyeuhreixmpajemmhhwb`: anonymous read-only requests only.

**Safety:** I executed no SQL anywhere. I made no deployment, no push, no commit, and no credential or role change. Findings that would help an attacker are recorded only in the git-excluded `docs/security/BACKEND_AUDIT_ADDENDUM_2026-12-11.md`, because this repository is still public (finding C-1). **Make the repository private before committing the files listed in §8.**

---

## 1. Summary

| | Result |
|---|---|
| Open booking findings (H-3) | **Re-tested against the current SQL chain** (steps 01–45, the order used on staging). In the simulation the database **failed 39 of 91 checks**. Failures included: returning customers unable to send an enquiry; customers able to change their own enquiry records directly; the CMS role able to read customer enquiries and payments; integrity gaps in tickets, payments and refunds; and account deletion blocked. Production has the same booking tables, so these defects are probably live there too (H-2: what was run on production is still unconfirmed). |
| Fix | **Staging step 47** (+ verification 48, rollback 47R) and a one-line change in `src/lib/privacy.js`. |
| Fix status | Simulated: **89 of 93 checks pass** with step 47. The 4 remaining failures are product or accounting decisions, not access-control defects (§4). The rollback restores the exact previous state, and the verification goes from 3/19 PASS before the fix to 19/19 after. **Not yet run on staging**: you run it (§6). |
| Review policy (M-1) | **Fixed in step 47.** Admins can no longer approve, publish, move or delete reviews with a plain table write. Every change goes through the audited moderation functions, which require a reason, MFA and a permission check. Adding an editorial testimonial (private draft) still works. |
| Fastest relief for production | The `privacy.js` change on its own fixes the enquiry blocker for returning customers once it is deployed. **No SQL is needed for that.** It is not deployed: that needs your approval (§7). |
| New audit query | Step **49** is a read-only, platform-wide RLS and privilege audit (object names only). Run it on staging and production and compare. On the repository's SQL chain it reports **0 HIGH** findings. |
| Authentication | Settings visible without credentials are identical on both projects: e-mail and Google sign-in; e-mail confirmation required; phone sign-in off; sign-up open. The admin area already requires MFA (aal2) in the database. Dashboard-only settings could not be verified (§5). |
| Regression | Both builds pass. All existing suites pass unchanged, plus the new `npm run test:hardening` (14/14 with the simulation). |

---

## 2. What was re-tested (H-3)

The booking simulation used the real migration files from the repository, in staging order, on PostgreSQL 18 (PGlite) with Supabase stubs. Every check states the secure or correct behaviour. The detailed check list and outputs are in the private harness folder.

| Area (as labelled in the harness) | Without step 47 | With step 47 |
|---|---|---|
| Migration chain: 33 → 45 applies, 28 treks kept; step 47 applies and re-runs | 4/4 | 6/6 |
| Staff and customer permissions (MFA, roles, who may call what) | 11/12 | 12/12 |
| Row visibility (who can read whose enquiries, bookings, payments, consent) | 3/6 | 6/6 |
| Customer enquiry (sign-in, reference, recipient, limits, direct writes) | 5/15 | 15/15 |
| Customer read functions still working (My Bookings) | 2/2 | 2/2 |
| Ticket creation | 2/6 | 4/6 |
| Payments, refunds and financial invariants | 10/16 | 15/16 |
| Invoices | 1/2 | 1/2 |
| PDF access | 3/3 | 3/3 |
| Trek completion | 1/1 | 1/1 |
| Cancellation | 2/4 | 4/4 |
| Consent records (terms and privacy acceptance) | 5/7 | 7/7 |
| Review write path | 3/11 | 11/11 |
| Account deletion | 0/2 | 2/2 |
| **Total** | **52/91** (39 fail) | **89/93** (4 fail, §4) |

The two extra checks with step 47 confirm that the step applies, and that it can be re-run safely.

---

## 3. The fix

### 3.1 Step 47 — `ANTHARIKSHA_STAGING_SQL/47_BOOKING_CONSENT_AND_REVIEW_HARDENING.sql`

The step is a single transaction. It checks its prerequisites and **stops with zero changes** in either of these cases:
- an earlier step is missing;
- existing rows would break a new rule (duplicate bookings for one enquiry, a payment reference recorded twice, two open cancellations, over-long text).

These preflight messages give **counts only**. No rows are inserted, updated or deleted. The step adds one column, `bookings.credit_due_paise` (default 0).

| # | Change | Effect for people |
|---|---|---|
| 1 | Customer booking and payment data needs the `bookings.view` permission. | The CMS role (`content_admin`) no longer sees enquiries, bookings or payments. Booking, finance, support and auditor roles are unchanged. |
| 2 | Separate read, create, change and delete rules for travellers and documents. | Staff who may only view cannot change or delete those rows. |
| 3 | Least-privilege table permissions on the 11 booking tables. | Customers and staff change booking data only through the validated functions. Reading (My Bookings, admin views) keeps working. |
| 4 | Enquiry rules. | The reference shown to the customer is the stored one. Acknowledgements go only to the signed-in account's e-mail. The traveller list cannot exceed the stated number. Text fields have length limits. Each account can send at most 10 enquiries per hour. |
| 5 | Booking rules. | One live booking per enquiry. A ticket can only be linked to the customer who owns the enquiry or account. Overpayments are tracked as *credit due*, not hidden. Payment fields change only through the payment workflow. **Deleting an account works again.** |
| 6 | Payment rules. | One bank or UPI reference per booking. No payments on cancelled bookings. A reference used on two different bookings is listed in a finance review view (allowed, because one transfer can pay for two bookings). |
| 7 | Cancellation and refund rules. | One open cancellation request per booking. A decision cannot be silently reversed. Total refunds cannot exceed the verified amount paid. |
| 8 | The old booking function from before sign-in was required can no longer be called from the browser. | It is kept in the database for rollback. The current site does not use it. |
| 9 | **Consent records are write-once, and repeating an acceptance succeeds without changing anything.** | **Returning customers can send enquiries again**, including from the version of the site that is live now. The first acceptance (time and source) is kept unchanged as evidence. |
| 10 | Reviews: the old "admins may write anything" rule is replaced by "admins may add a private draft". | Approve, publish, change trek and delete still work in the admin screen, through the audited functions. |

### 3.2 Client change — `src/lib/privacy.js`

`recordLegalAcceptances` now sends a repeat acceptance as "insert, or do nothing if it already exists" (`ignoreDuplicates: true`). This needs no change-permission on the table. It therefore works on a database with or without step 47, and keeps the first record unchanged. A test confirms the request the installed Supabase library sends: `Prefer: resolution=ignore-duplicates`, with the conflict columns.

**Why both changes?**
- The client change fixes the problem as soon as it is deployed, on both databases.
- The step 47 part fixes it for the version of the site that is deployed now, and makes consent records immutable.

### 3.3 Verification and rollback

- **Step 48** is read-only. It has 19 PASS/FAIL checks, the live policies and table permissions on the affected tables, and counts the owner should review (for example overpaid bookings, or references used twice). It shows no customer data. It is safe on production.
- **Step 47R** restores the previous objects exactly. Function bodies are copied word for word from step 33. It keeps the added column, because dropping a column needs your explicit authorisation; the drop command is written in the file. In the simulation, applying 47 and then 47R left the security state identical to before, apart from that column, and 47 re-applied cleanly afterwards.
- **Step 49** is a read-only platform audit (§5).

---

## 4. Not fixed here (decisions or later priorities)

| Item | Why not in step 47 | Proposed next step |
|---|---|---|
| A ticket for a custom, non-catalogue trip fails (the trek must exist). | A product decision: should custom trips be bookable, and under which trek? | Decide. If yes: a nullable trek with a required trip name in the ticket function (Priority 4). |
| A missing phone number on a manual ticket shows a raw database error. | Usability, not security. | Validate in the ticket function (Priority 4). |
| The same bank reference on two **different** bookings is allowed. | Deliberate: one transfer can pay for two bookings. Step 47 lists these for finance review instead. | Confirm the policy. |
| Invoice numbers are random, 25 characters. | If GST tax invoices are issued, Indian rules need consecutive serial numbers of at most 16 characters per financial year. This needs your accountant's confirmation. | Confirm with your accountant. The change is small once the format is agreed. |
| Step 35, as committed, cannot be applied to an empty database. It sets permissions on its tables before creating them. It was applied to both databases in an earlier form. | Editing a migration that has already run would hide what ran. | Rebuilding a database from the repository after a disaster would stop at step 35. A "replay-safe" copy belongs in Priority 7 (backup and recovery). |
| The operations screens (trek leads, pickups, buses, collections) were not tested end-to-end. | Outside this priority. | Priority 10. |
| Login throttling and alerts for admin sign-in failures. | Needs the security-event table and alerting. | Priority 6. |

---

## 5. Platform-wide RLS and authentication

### 5.1 Step 49 — `49_RLS_AND_PRIVILEGE_POSTURE_AUDIT.sql` (read-only)

Returns one row per finding, with object names only:

| Severity | Finding |
|---|---|
| **HIGH** (should be empty) | Tables without RLS. Tables anonymous visitors can change. SECURITY DEFINER functions without a pinned search path. Owner-rights views readable from the browser. TRUNCATE granted to signed-in users. "FOR ALL" policies that let view-only staff delete rows. |
| **REVIEW** | Tables anonymous visitors can insert into (expected only for public forms). Definer functions callable without sign-in (expected only for public read functions). All "FOR ALL" policies. Policies for every role that are not plain reads. |
| **INFO** | Deny-all tables. Inventory counts: tables, views, functions, policies, storage policies, public buckets. |

On the repository chain (simulation) it reports **0 HIGH** findings, both before and after step 47. Before step 47, the functions callable without sign-in include the old booking function (item 8 above). After step 47, nine remain, all intended for visitors:
- public reads: reviews, ratings, theme, pricing preview, group pictures;
- the token-based e-mail unsubscribe;
- `is_admin`, which returns false for visitors. **Please run it on staging and production and share both outputs.** Differences between them show changes made outside the repository (H-2).

### 5.2 Authentication settings

**Verified today** through the public, read-only settings endpoint on both projects. The two projects are identical:
- sign-in: e-mail and Google;
- e-mail confirmation required;
- phone sign-in disabled;
- sign-up open (needed for customers);
- SAML and passkeys disabled.

**Already enforced in the database:** admin actions require MFA (aal2), a registered admin session and the specific permission. These are covered by `test:iam`, 55/55.

**Not visible to me without dashboard access, so NOT verified.** Please check each one in Supabase → Authentication on **both** projects:

| Setting | Recommended |
|---|---|
| Leaked-password protection | On |
| Minimum password length / required characters | At least 10, mixed character types |
| CAPTCHA (Cloudflare Turnstile or hCaptcha) on sign-up, sign-in and password reset | On. The site's sign-in forms need a matching widget, which Gemini would add. |
| Rate limits (sign-ins, sign-ups, e-mails, token refresh) | Keep the defaults or lower them; do not raise them |
| MFA (TOTP) | Enabled (the admin area depends on it) |
| Redirect URL allowlist | Only your own site addresses. Localhost only on staging. No wildcards for other domains. |
| Refresh-token reuse detection | On |
| Custom SMTP sender for auth e-mails | Your own domain, once the domain is confirmed (Priority 9) |

---

## 6. How to apply and test on staging (owner)

1. **Before the fix (read-only).** In the **staging** SQL editor run `48_BOOKING_CONSENT_AND_REVIEW_VERIFICATION.sql`. Query 1 will show FAIL rows; that is the "before" picture. Also note Query 3: if "enquiries converted into more than one live booking" is not 0, tell me before continuing, because step 47 will stop.
2. Run `47_BOOKING_CONSENT_AND_REVIEW_HARDENING.sql`. Expect the notice `STEP47_APPLIED …` and a one-row summary.
3. Run step 48 again. Query 1 should show **19 × PASS**.
4. On the staging site (`npm run dev`):
   - **Returning customer:** sign in with a customer account that has already registered, and send an enquiry for an open trek. It must succeed, show a reference and send the acknowledgement e-mail. Send a second one: it must also succeed.
   - **Admin with the booking role:** open Ticket & Booking Management. Enquiries, tickets, payments and PDFs load as before.
   - **Admin with only the CMS role**, if you have one: ticketing data is not visible.
   - **Reviews:** add an editorial testimonial (it stays private), then press **Approve & record written permission**. It appears on the trek page.
5. Run `49_RLS_AND_PRIVILEGE_POSTURE_AUDIT.sql` on staging, and read-only on production. Share both outputs. They contain names only.
6. If anything is wrong, run `47R_BOOKING_CONSENT_AND_REVIEW_ROLLBACK.sql` and tell me what failed.

**Production:** do not run step 47 there yet. First run 48 and 49 read-only on production (they change nothing) and share the output, so I can confirm production matches the repository. After that I will prepare a reviewed production copy, which needs your separate approval.

---

## 7. Actions needed from you

1. **Make the GitHub repository private and protect `main`** (C-1, from report 82). Do this before committing the new files.
2. **Approve, or decline, deploying the `privacy.js` change.** It is the quickest fix for returning customers on the live site. It changes no visible design.
3. **Run steps 48 → 47 → 48 on staging** and the manual tests in §6. Share Query 1.
4. **Run 48 and 49 read-only on production** and share the output (H-2).
5. **Check the Supabase Authentication settings** in §5.2 on both projects.
6. **Decide** the four items in §4: custom trips, the same-reference policy, and the invoice numbering format (ask your accountant).

---

## 8. Files changed (all uncommitted)

**New**
- `ANTHARIKSHA_STAGING_SQL/47_BOOKING_CONSENT_AND_REVIEW_HARDENING.sql`
- `ANTHARIKSHA_STAGING_SQL/47R_BOOKING_CONSENT_AND_REVIEW_ROLLBACK.sql`
- `ANTHARIKSHA_STAGING_SQL/48_BOOKING_CONSENT_AND_REVIEW_VERIFICATION.sql`
- `ANTHARIKSHA_STAGING_SQL/49_RLS_AND_PRIVILEGE_POSTURE_AUDIT.sql`
- `scripts/test_booking_consent_hardening.mjs`
- `docs/enterprise/83_RLS_AUTH_HARDENING_REPORT.md` (this file)
- `docs/security/test_harness/hardening47/` (git-excluded simulation harness and results)

**Modified**
- `src/lib/privacy.js`: one option added to the consent upsert, plus a comment.
- `package.json`: adds `test:hardening` only.
- `ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md`: rows for steps 45–49.
- `docs/enterprise/82_BACKEND_SECURITY_AUDIT_AND_REVIEW_FIX_REPORT.md`: status of H-3 and M-1.
- `docs/security/BACKEND_AUDIT_ADDENDUM_2026-12-11.md` (git-excluded): Priority 3 details.

**Not touched:** the other agent's uncommitted work (SQL 43/44 and the catalogue, pricing, theme and booking-modal files).

## 9. Tests and regression (2026-12-11, current working tree)

| Check | Result |
|---|---|
| `build:staging`, `build:production` | exit 0, exit 0 |
| `test:hardening` (new) | 14/14 with the simulation (13 + 1 skipped without it) |
| Booking simulation, chain 01–45 | 52/91 without step 47; **89/93** with step 47 (§4) |
| Rollback 47 → 47R | 0 objects missing; only the kept column differs; 47 re-applies |
| Verification 48 (read-only transaction) | 3/19 before step 47, 19/19 after |
| Audit 49 (read-only transaction) | 0 HIGH |
| `test:reviews` | 15/15 with the simulation |
| `test:destinations`, `test:site`, `test:security`, `test:iam`, `test:p0`, `test:festival` | 21/21, 24/24, 7/7, 55/55, 33/33, 16/16 |
| Seasonal engine, theme scheduler, booking, e-mail and leads, operations, SQL injection and RLS, admin catalogue and pricing, round-5 | 8/8, 27 (1 skipped), 6/6, 4/4, 4/4, 6/6, 9/9, passed |
| `scan:secrets` | 573 files, 0 blocking |
| `validate:sql` | Skipped (optional parser not installed) |
| Real staging or production test | **Not done**: no SQL was run and there are no admin credentials (§6). |

Two checks in the new test script failed on their first run. In both cases the cause was the check's own search pattern being too broad. One flagged the word "truncate" inside a list of revoked permissions. The other flagged the word "body" inside a label. I narrowed both patterns. The SQL was not changed, and no check was removed.

---

## 10. Handoff to Gemini (booking, consent, reviews)

These are the backend behaviours the frontend now relies on. Visual design is unchanged.

- **`src/lib/privacy.js` → `recordLegalAcceptances`.** The upsert now carries `ignoreDuplicates: true`. Please keep it. Without it, returning customers cannot send an enquiry on a database that lacks step 47.
- **`rpc('customer_submit_booking_enquiry', …)`**: same parameters and return value (`{ ok, enquiry_id, enquiry_ref, status, idempotent }`). After step 47:
  - The stored and e-mailed address is always the **signed-in account's e-mail**. The booking form already shows it read-only; please keep it read-only.
  - Each account can send **at most 10 enquiries per hour**. Error code `P0001`, with a readable message; show it as it is.
  - Keep passing `p_client_request_id` (one per form open), so a retried submission returns the same reference.
  - Customers can no longer change enquiry rows directly. Any future "edit my enquiry" feature needs a new function; ask the backend.
- **Admin ticketing:**
  - The `content_admin` role no longer reads booking, enquiry or payment data. The dashboard already shows these modules only for the `bookings` and `finance` capabilities.
  - Ticketing managers (with MFA) may insert `booking_documents` rows, used to record uploaded PDFs.
  - `bookings.credit_due_paise` (read-only) can be shown as "credit due to customer".
  - `booking_payment_reference_review` (a view) lists references used on several bookings, for the finance screen if wanted.
- **Reviews:** a direct insert into `testimonials` is accepted only as a private draft: `source` not `customer`, `moderation_status: 'pending'`, `is_published: false`, `permission_granted: false`. This is what the Add-editorial dialog sends today. Every other change must use `moderate_trek_review`, `admin_set_review_trek` or `admin_delete_trek_review` (report 82 §9). A direct UPDATE or DELETE now changes nothing.
- **Please don't modify without coordinating:** `ANTHARIKSHA_STAGING_SQL/47*`–`49*` and `scripts/test_booking_consent_hardening.mjs`.

## 11. Next

Priority 4 (admin backend and CMS):
- homestay tables, functions and RLS;
- policy CMS with revision history;
- social and contact settings through one audited function;
- the ticket items from §4, once you decide them.
