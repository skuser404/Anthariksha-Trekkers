# 02 — Security findings

Date: 15 December 2026. The status labels are the same as in [01_CONFIRMED_DEFECTS.md](01_CONFIRMED_DEFECTS.md). Every policy change below is **prepared SQL for manual review**. Nothing was executed. MFA and session policy is **not** changed; SF-01 to SF-03 document it and propose owner-reviewable options.

---

## SF-01 — MFA is only enforced when the role assignment requires it

| | |
|---|---|
| Severity | **High** (policy; the real exposure depends on data) |
| Status | **Needs verification** (read-only query below). Not changed. |

**Evidence.** `11_ADMIN_AUTH_AUDIT_HARDENING_MIGRATION.sql`:

```sql
admin_mfa_satisfied() =
  aal2                                  -> true
  otherwise -> no active assignment with require_mfa = true
               AND no verified MFA factor
```

**Who can operate without MFA**

| Situation | Passes "MFA-verified" checks at password-only (aal1) login? |
|---|---|
| Active assignment with `require_mfa = true` (the default) | No |
| User has a verified TOTP factor, any assignment | No (must step up to aal2) |
| Active assignment with `require_mfa = false` **and** no verified factor | **Yes**, for every role, including super_admin |

**How `require_mfa = false` can arise.**
- The column default is `true` (step 05).
- Invitations, onboarding and the bootstrap always set `true` (step 16, lines 332–335 and 704–707).
- The primary super-admin is forced to `true` by a CHECK (step 15 line 84).
- It can therefore only become `false` by direct SQL, or in assignments created before step 16.

**Impact.** Every helper that says "MFA" relies on this function:
- `fn_can_manage_ticketing`;
- `_can_manage_communications`;
- `admin_export_report`;
- `admin_session_valid` → `has_admin_role` / `has_admin_permission`.

A member with `require_mfa = false` and no factor could create tickets, record payments and export reports with a password only. *Correction to earlier reports:* where the step 66–76 reports say an action "requires MFA", read "requires MFA when the member's assignment requires it (the default)".

**Read-only check (owner):**
```sql
select ara.role_key, ara.is_active, ara.require_mfa,
       exists (select 1 from auth.mfa_factors f where f.user_id = ara.user_id and f.status = 'verified') as has_factor
  from public.admin_role_assignments ara order by 1;
```

**Proposed policy for owner decision.** Do not apply until the owner decides.
- (a) Recommended: require aal2 for every active admin assignment by removing the `require_mfa = false` exemption from `admin_mfa_satisfied`. *Consequence:* any admin without an enrolled factor loses admin access until they enrol. Plan enrolment first, and keep the primary super-admin's recovery codes available.
- (b) Keep the exemption, add a verification row that lists exempt members, and review them monthly.

**Tests.** The existing IAM tests (`npm run test:iam`, 55 passed) cover the current behaviour. No new test, because nothing was changed.

---

## SF-02 — The session registry can be switched off by SQL

| | |
|---|---|
| Severity | Medium |
| Status | **Needs verification** (current value). Not changed. |

**Evidence.** Step 15 `admin_session_valid()` checks the registry only when `admin_security_settings.session_registry_enforced` is true. The registry check covers:
- JWT `session_id` bound to `admin_sessions`;
- not revoked;
- maximum age `max_session_hours` (default 8, allowed 1–24);
- idle timeout `idle_timeout_minutes` (default 30, allowed 5–240).

The flag defaults to `true`. It is a documented emergency switch (step 15 lines 30 and 706) and cannot be changed from the admin UI: `admin_update_security_settings` changes only the timeouts, invitation expiry, step-up minutes and heartbeat, and it needs a super-admin with step-up.

**Impact if off.** Revoked or expired admin sessions keep working until the Supabase JWT expires, and stale sessions are not cut off.

**Read-only check:**
```sql
select session_registry_enforced, max_session_hours, idle_timeout_minutes, step_up_minutes from public.admin_security_settings where id = 1;
```

**Proposal.** Keep the flag `true`. Optionally, add a verification row to the IAM verification file that FAILs when the flag is false.

---

## SF-03 — Role changes and stale sessions

| | |
|---|---|
| Severity | Low |
| Status | **Confirmed — no change recommended** |

**Evidence.** `admin_set_member_role` (step 16 line 725):
- needs `members.manage_roles`;
- a non-super-admin can assign only `editor` or `viewer`;
- the trigger `trg_admin_assignments_guard` (step 15) blocks self-changes and protects the primary super-admin;
- only the primary super-admin can create or change a super-admin;
- the function revokes the member's step-up sessions but **not** their admin session.

Permissions are read live on each call (`_admin_effective_permissions`), so a downgrade takes effect on the server immediately. Suspend, remove, MFA reset, password change and "revoke sessions" all revoke every session (`_revoke_all_admin_sessions`).

**Impact.** After a downgrade the admin UI can show stale menus until reload. Server checks are already correct.

**Proposal.** Optional: also revoke admin sessions on a role change, so the UI reloads. This is an owner decision because it forces a sign-in.

---

## SF-04 — Audit log: two read policies combine with OR; a member-level "deny" is ignored

| | |
|---|---|
| Severity | Medium |
| Status | **Fixed locally** (prepared SQL step 80; simulation 28/28) |

**Evidence.**
- `audit_admin_read` (step 05 line 1063): `has_admin_role(super_admin, security_admin, root_infra_admin, read_only_auditor)`.
- `audit_log_perm_select` (step 17): `has_admin_permission('audit','view')`.
- Permissive policies combine with OR.
- With the default role templates both give the same roles (step 15 lines 176–181). However, the role-only policy ignores `admin_member_permissions`. A **deny** of `audit.view` for a security admin did not stop them (test SF-04a), and removing `audit.view` from a role template would have changed nothing.

**Fix.** Drop `audit_admin_read`; `audit_log_perm_select` then decides alone.
- Same roles keep access: AU-01, AU-04.
- A deny now works: AU-02.
- A grant still works: AU-03.
- RLS stays on (post-check).

**Rollback:** `80R` recreates the step 05 policy verbatim (RB-01 compares `pg_policies`).

---

## SF-05 — Any admin role except editor and viewer can read every customer profile

| | |
|---|---|
| Severity | **High** (personal data, least privilege) |
| Status | **Fixed locally** (prepared SQL step 80) |

**Evidence.** `profiles_admin_read` (step 05 line 1170, the same on production recovery 04 line 1305) is `has_admin_role(null)`. That covers content_admin, security_admin, root_infra_admin, support_admin and the others: every admin role except editor and viewer. They can all read every customer's name, e-mail and phone through the REST API (test SF-05a). The admin app reads customer profiles only on the Tickets screen, which is in the bookings module.

**Fix.**
- Customer profiles need `bookings.view`.
- Admin-member profiles (`role = 'admin'`) can also be read with `members.view`.
- Everyone keeps their own profile (`profiles_self_read`).

| Role | After step 80 |
|---|---|
| content_admin | No customer profiles (PR-01) |
| security_admin, root_infra_admin | Admin-member profiles only (PR-04) |
| super_admin, admin, booking_admin, finance_admin, support_admin, read_only_auditor | Unchanged (PR-02, PR-03, PR-06) |

**Owner decision.** Confirm that security admins do not need customer profiles (08 item O-06). **Rollback:** 80R.

---

## SF-06 — Customer export: browser query, client-built CSV, no server permission check, no audit

| | |
|---|---|
| Severity | **High** |
| Status | **Fixed locally** (frontend; uses the existing step 76 server functions) |

**Evidence.** `OperationsReportsView.jsx`, before the change:
- the "Customer Directory" tab read `profiles` (id, full name, e-mail, phone, role; 400 rows) in the browser;
- "Export CSV" built the file in the browser (`buildSanitizedCsv`).

The only control was the broad RLS of SF-05. There was no export permission, no masking and no audit row.

**Fix.** Reports come from `admin_operations_report`, which masks contact details for the customers report. Exports go only through `admin_export_report` (step 76), which:
- requires `bookings.export` or `analytics.export` with MFA;
- requires `bookings.export` for personal-data reports;
- neutralises formulas (`_csv_cell`);
- limits output to 5,000 rows;
- writes an audit row with actor, time, report key, date range, row count and personal-data flag.

The export button is enabled only for step 76 reports. Where step 76 is missing (production), there is no export and no browser fallback.

**Remaining risk (SF-10).** There is no rate limit on repeated exports.

**Tests.** The SF-06 unit tests check that the screen never reads tables and that exports go through the server. `t_step76` (40/40) covers the server permission, masking, audit and formula neutralising.

---

## SF-07 — Coupons can be changed directly through the REST API, bypassing step-up and audit

| | |
|---|---|
| Severity | **High** (pricing control) |
| Status | **Fixed locally** (prepared SQL step 82; simulation 24/24) |

**Evidence.** Step 05 lines 1027 and 1188 create `coupons_admin_write` and `coupon_redemptions_admin_write` (`FOR ALL`, super_admin, finance_admin, booking_admin). Test SF-07a: a booking admin changed a coupon's discount directly, with no step-up and no audit row. The admin app writes coupons only through RPCs (`src/lib/couponAdmin.js`). Every server function that writes coupons or redemptions is SECURITY DEFINER (steps 50, 66, 70).

**Fix.** Drop both write policies. Reads are unchanged.
- Direct writes are refused even for a super-admin (CW-01).
- `admin_save_coupon` still requires step-up and audits (FN-01).
- Activation works (FN-02).
- The customer quote with ATNEWYEAR2027 still reserves a use (FN-03).
- Release works (FN-04).
- The ATNEWYEAR2027 definition is unchanged (FN-05).

**Rollback:** 82R (verbatim step 05 policies, RB-01).

---

## SF-08 — Coupon re-activation and reservation release do not need step-up

| | |
|---|---|
| Severity | Medium |
| Status | **Confirmed — owner decision**, not changed |

**Evidence.** Step 50 `admin_set_coupon_active` (line 1078) and `admin_release_coupon_reservation` (line 1178) check `_can_manage_coupons()` but not `_require_admin_step_up()`. Save, delete, rules and void do require step-up.

**Impact.** A coupon manager in a normal session can re-activate a disabled coupon, or give back a coupon use.

**Proposal.** Require step-up for activation (true) and for release. *Consequence:* staff confirm MFA again for these actions.

---

## SF-09 — Coupon and redemption reads are open to any admin role

| | |
|---|---|
| Severity | Low |
| Status | **Confirmed — owner decision** |

**Evidence.** `coupons_admin_select` and `coupon_redemptions_admin_select` = `has_admin_role(null)`; redemptions hold customer user ids and amounts. Step 05 has 39 SELECT policies that use `has_admin_role(null)` (40 uses in the file); a wider least-privilege pass is recommended (03, phase 3).

---

## SF-10 — Exports have no rate limit

| | |
|---|---|
| Severity | Medium |
| Status | **Confirmed — owner decision** |

**Evidence.** `admin_export_report` caps each export at 5,000 rows and audits every call, but has no limit on repeated calls.

**Proposal.** Set a daily limit per member for personal-data reports (for example, *N* exports per day; the owner chooses *N*), and alert on bursts. Until then, review `report.exported` audit rows weekly.

---

## SF-11 — WhatsApp: numbers are inconsistent; the API is off

| | |
|---|---|
| Severity | Medium |
| Status | **Confirmed** — the owner must choose the number. No number was chosen or printed here. |

**Evidence.** Numbers are compared by masked identity.

| Number | Where |
|---|---|
| A | 14 files: header, footer, hero, WhatsApp button, CTA banner, compliance config, CMS default, integrations and group-template fallbacks, Trek Lead tools, customer sign-in panel, unsubscribe page |
| D | Different from A: `src/data/seasonalCampaignCatalog.js` `contactPhone` / `contactTel` |

The database source `site_settings.whatsapp_phone` (used by step 68 hand-offs and `get_public_contact_config`) was not read; nothing was connected to. The other digit matches in image file names are false positives.

**WhatsApp safety, verified in code**
- `WHATSAPP_API_STATUS.enabled = false` and `WHATSAPP_BUSINESS_CONFIG.apiEnabled = false`.
- No browser code calls the Meta Graph API.
- `WhatsAppCommunicationView.jsx` makes no RPC or network calls.
- The `whatsapp-messaging` Edge Function is not deployed. It refuses to send unless the master switch, credentials and an approved template are all present (`test_whatsapp_messaging` 17/17).
- Step 68 stores click-to-chat hand-offs as `delivery_mode = 'click_to_chat'`, which is distinct from API delivery (check constraint, test HO-02 in `t_step68`).
- Step 68 checks opt-outs before marketing (`_whatsapp_consent`).

**Other items for the owner**
- The browser template catalogue (32 drafts in `whatsappTemplates.js`) is separate from the database catalogue (33 rows, step 68). The browser drafts only pre-fill wa.me chats and are not Meta-approved templates.
- `supportHours` ("09:00 AM – 09:00 PM IST (Mon–Sun)") in `WHATSAPP_BUSINESS_CONFIG` is a business claim that has not been confirmed.

---

## SF-12 — Payment and ticket lifecycle controls (summary)

| | |
|---|---|
| Severity | Informational |
| Status | **Confirmed** from code and simulations; Razorpay is deferred |

| Control | Evidence |
|---|---|
| Duplicate submissions cannot create duplicate bookings | `bookings.client_request_id` has the partial unique index `bookings_client_request_uidx` (`supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql:247`; production recovery 01 line 390). `booking_enquiries.client_request_id` is `uuid unique` (step 33 line 182); idempotent returns (CT-01, CT-04) |
| References are unique and not guessable | `fn_generate_non_guessable_ref`. Unique on `enquiry_ref`, `bookings_booking_code_uidx`, `invoice_number`, `ticket_ref` (step 70 line 138) |
| Payments cannot exceed the total | `admin_create_ticket` and `admin_record_payment` refuse unless the staff flag "allow adjustment" is set; overpayments are tracked as credit due (step 47 BK-16) |
| Unverified payments are never "paid" | Only staff-verified ledger rows count. Online payments (step 60) are not installed; `PAYMENT_GATEWAY_STATUS` is disabled; the payable rule needs a confirmed booking with a booking code |
| Ownership | Customers read their own rows only (RLS `user_id`; `customer_booking_overview` filters on `auth.uid()`; test REP-03) |
| Admin operations | `fn_can_manage_ticketing` (bookings.update/approve plus MFA, see SF-01); step-up for price overrides (step 70) |
| Cancellation and reconciliation | Step 70 cancellation decisions; refund stages; the step 62/76 collections and outstanding reports |

*Scope of this table.* It describes **staging** with steps 47, 50, 66, 68 and 70 installed. Production lacks steps 45–76, so several of these controls are absent there; see SF-13.

---

## SF-13 — Production lacks the step 47 booking and payment hardening

| | |
|---|---|
| Severity | **High** (production) |
| Status | **Confirmed** that step 47 is not installed (your R00 report: 45–76 missing). The individual grants and policies **need verification** (read-only query below). Not changed. |

**Evidence.** Step 47 (`47_BOOKING_CONSENT_AND_REVIEW_HARDENING.sql`, header lines 27–51) is the step that adds the following controls. Production has none of them unless they were added some other way:

| Step 47 section | What production may lack |
|---|---|
| 1 | Booking and payment personal data readable only with `bookings.view` |
| 3 | Least-privilege table grants on the 11 booking tables |
| 4 | Enquiry integrity: the stored reference matches the one returned; the recipient is the signed-in e-mail; roster cap; 10 enquiries per account per hour |
| 5 | One live booking per enquiry; ticket owner matches; overpayments tracked as credit due |
| 6 | One bank/UPI reference per booking; no payments on cancelled bookings |
| 7 | One open cancellation request per booking; refunds capped at the verified amount paid |
| 8 | **The legacy `submit_booking_with_coupon` stays executable by `anon`** (production recovery 05 line 574 grants it to `anon, authenticated`). It bypasses the "sign in before booking" rule. |
| 9 | Consent records write-once, and a repeated acceptance is a no-op |

**Impact.** On production, an anonymous visitor may be able to create a booking through the legacy function, and the payment and refund integrity rules are not enforced by the database. Production currently holds 1 booking, 1 enquiry and 1 coupon (your R00 report), so the exposure is mainly future risk.

**Read-only check (production; returns flags only):**
```sql
select to_regprocedure('public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)') is not null as legacy_fn_exists,
       has_function_privilege('anon', to_regprocedure('public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)'), 'execute') as anon_can_execute,
       to_regprocedure('public.fn_bookings_owner_consistency()') is not null as step47_marker;
```
If the legacy function does not exist, `anon_can_execute` reads NULL (the query does not fail).

**Proposed fix.** This is part of the production reconciliation (07, phase P-3: step 47 adapted for production). If you want the legacy function closed sooner, a one-statement production revoke can be prepared on request. It needs your approval, because no production SQL is prepared in this audit.
