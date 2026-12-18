# 00 — Consolidated database, security and application remediation audit

**Anthariksha Trekkers** · 15 December 2026

**Scope.** Remediation, not redesign. Existing business logic, customer journeys, pricing, campaign behaviour and security boundaries are preserved.

**Method.**
- Repository files, migration scripts, source code and tests were inspected.
- Database behaviour was checked in local PGlite simulations built from the staging migration files.
- Frontend checks used local unit and static tests and a production build.

**What was not done.**
- No connection to Supabase.
- No SQL sent to staging or production.
- No migration, deployment, commit or push.
- No credential or environment change.
- Razorpay and the WhatsApp API remain off.

> **Readiness statement.** Nothing in this audit is production-ready yet.
> - The fixes exist as local code and as SQL **prepared for manual review, not executed**.
> - Staging acceptance needs your runs and QA (06, 09 §3).
> - Production needs its own reconciliation (07): it lacks steps 45–76, and ticket creation fails there today (CD-12).

---

## 1. Documents

| File | Content |
|---|---|
| [01_CONFIRMED_DEFECTS.md](01_CONFIRMED_DEFECTS.md) | CD-01…CD-13 |
| [02_SECURITY_FINDINGS.md](02_SECURITY_FINDINGS.md) | SF-01…SF-13 |
| [03_DATABASE_REMEDIATION_PLAN.md](03_DATABASE_REMEDIATION_PLAN.md) | Steps 78–83, order, dependencies, rollback, phase 3 |
| [04_FRONTEND_BACKEND_INTEGRATION.md](04_FRONTEND_BACKEND_INTEGRATION.md) | Workflow trace, report columns, unused functions |
| [05_TEST_AND_QA_PLAN.md](05_TEST_AND_QA_PLAN.md) | Test results, test changes, manual staging QA |
| [06_STAGING_MANUAL_SQL_REVIEW.md](06_STAGING_MANUAL_SQL_REVIEW.md) | What to send back, run order, expected output |
| [07_PRODUCTION_RECONCILIATION_PLAN.md](07_PRODUCTION_RECONCILIATION_PLAN.md) | Production state, findings and phases |
| [08_OWNER_CONFIRMATIONS_REQUIRED.md](08_OWNER_CONFIRMATIONS_REQUIRED.md) | O-01…O-31 |
| [09_FINAL_ACCEPTANCE_CHECKLIST.md](09_FINAL_ACCEPTANCE_CHECKLIST.md) | The 12 priorities and safety constraints with evidence |
| [FILE_CHANGE_REPORT.md](FILE_CHANGE_REPORT.md) | Every file created or changed |

---

## 2. Environment state used (from your reports; not re-checked live)

| | Staging | Production |
|---|---|---|
| Installed | 33, 35, 47, 50, 52, then 66, 68, 70, 72, 74, 62, 76 (run by you) | 23, 32, 33, 35, 37, 39, 41; 43 partial |
| Missing | 60 (deferred), 78–83 (new) | 45–76; no migration history table |
| Verifications reported | 67 (all PASS/INFO) | R00 |
| Verifications not reported | 63, 69, 71, 73, 75, 77 | — |
| Step 33 ticket defect | fixed by step 70 | **present** (CD-12) |
| Other-application tables | — | 7 tables with anonymous writes; not touched |

---

## 3. Findings register

**Column meanings**
- **Fix:** the proposed or implemented fix.
- **Dep.:** what the fix depends on.
- **Tests:** the tests that cover it.
- **RB:** the rollback.

Evidence, root cause and impact are written out per finding in 01 and 02.

**Status labels**
- **FL** = Fixed locally (changed and tested; not applied).
- **C** = Confirmed, not fixed.
- **NV** = Needs verification.
- **OD** = Owner decision.

### 3.1 Defects

| ID | Sev. | Status | Root cause (short) | Fix | Dep. | Tests | RB |
|---|---|---|---|---|---|---|---|
| CD-01 | **Critical** | FL | `admin_create_ticket` stores `'custom'` in a NOT NULL foreign-key column | Step 78 (nullable, FK kept, CHECK, guard trigger) + form | 33, 62, 70 | `t_step78` 42/42; 4 unit tests | 78R |
| CD-02 | High | FL | Form offered bundled ids; no server existence check | Step 78 P0002 message; database-first list | 78 | CT-06; unit tests | 78R; revert files |
| CD-03 | High | FL | Confirming a custom enquiry hits CD-01 | Step 78 | 78 | CD-01c, CT-08 | 78R |
| CD-04 | Medium | FL | New request id on each submit; non-UUID fallback | One v4 id per ticket | — | unit test; CT-01/04 | revert file |
| CD-05 | Medium | FL | Contact channel and opt-in written into special requests; looser phone rule | Structured `customer_submit_booking_request`; separate unticked consents; `toE164` | 68, 70 (fallback without) | 4 unit tests; parity 24/24 | revert files |
| CD-06 | Medium | FL | Reports screen selects non-existent columns | Server reports only | 76 (62 fallback) | SF-06 tests | revert files |
| CD-07 | Low | FL | `email_events.recipient_email` does not exist | `user_id, recipient_masked` | — | static test | revert file |
| CD-08 | Low | C | Dashboard reads `audit_log.table_name` (column is `entity`) | One line, by Gemini | O-25 | — | — |
| CD-09 | Low | FL | `group by trek_id` merges custom trips | `(custom)` per trip name | 78 | REP-01/02 | 78R |
| CD-10 | Medium | FL | 62R / 70R could undo functions later steps rely on | Refusal guards | — | RB tests; t_step62/70 | — |
| CD-11 | Info | C | Dead wrapper calls a revoked function | Remove later | O-26 | — | — |
| CD-12 | **Critical** (prod) | C | Step 33 idempotency `select … into` sets NULLs, so the insert fails | Production plan 07 (or interim O-13) | 07 P-1…P-3 | `t_step70` CT-00 reproduces it | — |
| CD-13 | Low | NV | Staging may hold the older step 74 text | Re-run 74, then 75 | S01 result | `t_step74` MIG-02; `t_s01` S01-06 | — |

### 3.2 Security

| ID | Sev. | Status | Root cause (short) | Fix | Dep. | Tests | RB |
|---|---|---|---|---|---|---|---|
| SF-01 | **High** | NV / OD | MFA exemption when `require_mfa = false` and no factor | Option (a) or (b) | O-03, O-07 | `test:iam` (current behaviour) | — |
| SF-02 | Medium | NV | Registry check can be switched off by SQL | Keep it on; optional check row | O-04 | — | — |
| SF-03 | Low | C | Role change does not end the admin session (server checks are already live) | Optional | O-08 | — | — |
| SF-04 | Medium | FL | Two audit read policies combine with OR | Step 80 | 15, 17 | `t_step80` | 80R |
| SF-05 | **High** | FL | `profiles_admin_read = has_admin_role(null)` | Step 80 | O-06 | `t_step80` | 80R |
| SF-06 | **High** | FL | Browser query and browser CSV for customer data | Server export only | 76 | SF-06 tests; `t_step76` | revert file |
| SF-07 | **High** | FL | `FOR ALL` coupon policies allow direct REST writes | Step 82 | 50, 66 | `t_step82` | 82R |
| SF-08 | Medium | OD | Activation and release lack step-up | Add step-up | O-09 | — | — |
| SF-09 | Low | OD | 39 broad read policies in step 05 | Phase 3 review | O-11 | — | — |
| SF-10 | Medium | OD | No export rate limit | Daily limit *N* | O-10 | — | — |
| SF-11 | Medium | C | Two different WhatsApp numbers in code | Your choice of number | O-18 | `test_whatsapp_messaging` (API off) | — |
| SF-12 | Info | C | (summary of controls) | — | — | `t_step70`, `test:hardening` | — |
| SF-13 | **High** (prod) | C / NV | Step 47 not installed on production | 07 P-3, or interim revoke (O-17) | O-05 | — | — |

---

## 4. What was changed (details in FILE_CHANGE_REPORT)

- **Prepared SQL** (staging, not executed): 78, 78R, 79, 80, 80R, 81, 82, 82R, 83, S01.
- **Rollback guards added:** 62R, 70R.
- **New frontend modules:** `ticketPayload.js`, `bookingRequest.js`, `operationsReports.js`.
- **Surgical edits:** `TicketCreationForm.jsx`, `OperationsReportsView.jsx`, `BookingModal.jsx`, `BusinessFinanceView.jsx`, `bookingService.js`.
- **New tests:** `test_consolidated_remediation.mjs` (16) and five simulations.
- **Changed test:** two assertions in `test_operations_whatsapp_campaign.mjs`, now stricter and disclosed (05 §2).

## 5. Test results (all local)

- **Passed:**
  - simulations 78 (42), 80 (28), 82 (24), S01 (22), parity (24 inputs);
  - regression simulations 62, 66, 68, 70, 72, 74, 76, S00 and R00, all at full counts;
  - the new suite 16/16;
  - every `npm run test:*` suite (2 pre-existing skips);
  - the production build;
  - the secret scan (0 blocking).
- **Not run:** `validate:sql` (optional parser not installed), ESLint (no configuration), browser end-to-end tests (they need staging with the new steps).
- **No test failed** in the final runs. Before its two assertions were updated, `test_operations_whatsapp_campaign` failed one test, because it asserted the replaced implementation.

## 6. Your decisions

The decisions are listed in 08. The blockers are:
- **O-01/O-02:** verification outputs and S01, before step 78.
- **O-06:** security admins and customer profiles, before step 80.
- **O-12:** custom-trip confirmation, before step 78.
- **O-14:** production backup, before any production work.

## 7. Not completed, and why

| Item | Why |
|---|---|
| Running any SQL; staging acceptance | Forbidden by the brief; you run it (06) |
| Production SQL (CD-12, SF-13, production 78/80/82) | No migration history on production; it must be fingerprinted first (07 P-1); your approval needed |
| MFA, step-up, export-limit and least-privilege changes | Your decisions (SF-01, SF-08, SF-10, SF-09) |
| `Dashboard.jsx` fix (CD-08) | Outside my edit scope (standing instruction) |
| WhatsApp number consistency | You must choose the number (SF-11) |
| Legal, grievance and cancellation content | Business and legal inputs; nothing invented (08 §D) |
| Per-page meta descriptions; SEO deployment; Search Console; `.in` domain | Your approval, access or domain action (08 §F) |
| Screens for unused server functions | Not requested; "do not add unused RPC calls" |
| Browser end-to-end tests | They need a staging database with the new steps |
