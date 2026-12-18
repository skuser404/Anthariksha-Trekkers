# 09 — Final acceptance checklist

Date: 15 December 2026.

**Status meanings**
- **Done locally:** code or prepared SQL was changed and its tests passed. Nothing is applied to a database.
- **Documented:** analysed and written up, with no change, by design or pending your decision.
- **Open:** not done; the reason is given.

**Nothing here is production-ready.** Every database change still has to be run by you on staging, verified and QA-tested. Production needs its own reconciliation first (07).

---

## 1. The twelve priorities

| # | Priority | Status | Evidence | Remaining |
|---|---|---|---|---|
| 1 | Custom ticket creation: no fake trek; foreign key kept; nullable `trek_id` verified; idempotency, invoice, ledger and audit preserved | **Done locally** (staging) | Step 78, `t_step78` 42/42, CD-01…CD-04 tests, CT-07 = 0 trek rows created | You run 78 → 79 on staging (06); production via 07 (CD-12) |
| 2 | Admin MFA and session audit: document; no policy change without explaining consequences | **Documented** | SF-01, SF-02, SF-03, with options and consequences | O-03, O-04, O-07, O-08 |
| 3 | Coupon security; preserve ATNEWYEAR2027 | **Done locally** (direct writes) / Documented (step-up, reads) | Step 82, `t_step82` 24/24 (FN-05: ATNEWYEAR2027 unchanged); SF-08, SF-09 | Run 82 → 83; O-09, O-11 |
| 4 | Audit log policies; customer export server-authorised, audited, minimal personal data | **Done locally** | Step 80 (SF-04), `t_step80` 28/28; export via `admin_export_report` only (SF-06), `t_step76` 40/40, SF-06 unit tests | Run 80 → 81 after O-06; rate limit O-10 |
| 5 | Booking form: structured fields; explicit unticked marketing consent; Indian phone handling | **Done locally** (frontend) | CD-05; `t_client_parity` (24 inputs); CD-05 unit tests | Production does not store the channel until 68/70 are installed there (O-16) |
| 6 | Operations report columns vs schema | **Done locally** | CD-06, CD-07 (table in 04 §3); SF-06 tests | CD-08 (Dashboard.jsx) is open (O-25) |
| 7 | RPC integration trace; no unused RPC calls added | **Documented** | 04 §1 and §4 (67 call sites traced; unused functions listed; none added) | O-27 |
| 8 | Grievance and India-compliance placeholders, invent nothing | **Documented** | 08 O-21…O-24 (14 compliance placeholders, 20 terms markers, cancellation tiers, no grievance screen) | Your business and legal inputs |
| 9 | WhatsApp safety: report inconsistent numbers, ask, do not choose | **Documented** | SF-11 (A in 14 files vs D; API off, verified in code; Edge Function not deployed) | O-18, O-19, O-20 |
| 10 | Ticketing and payment lifecycle; Razorpay deferred | **Documented** | SF-12 (staging controls); SF-13 (production gaps); step 60 not installed and not touched | 07 P-3 |
| 11 | SEO classification | **Documented** | 08 §F: fixed locally / needs deployment / needs Search Console / domain owner / still defective (meta descriptions) | O-28…O-31 |
| 12 | Migration and environment safety; separate staging and production advice | **Documented** | 03 (staging), 07 (production), S01 status check, rollback-order guards (CD-10) | O-01, O-02, O-05, O-14, O-15 |

---

## 2. Safety constraints

| Constraint | Kept? | Evidence |
|---|---|---|
| No connection to Supabase; no SQL sent to any database | Yes | All database tests ran in local PGlite. No database client was configured with environment credentials. |
| No migrations run, no deployment, no commit, no push | Yes | Working tree only (FILE_CHANGE_REPORT) |
| No change to live environment variables or credentials | Yes | `.env*` files were not opened for writing; no value was printed |
| Razorpay and the WhatsApp API not enabled | Yes | `PAYMENT_GATEWAY_STATUS` and `WHATSAPP_API_STATUS` unchanged (disabled) |
| No dummy trek created | Yes | Step 78 creates no trek (CT-07); 78R refuses rather than create one |
| RLS, foreign keys, constraints, authorisation and audit not weakened | Yes | The foreign key is kept and a CHECK is added; policies are only narrowed (80) or removed where the definer functions cover the writes (82); post-checks refuse anon grants |
| SQL labelled PREPARED FOR MANUAL REVIEW — NOT EXECUTED; staging files name only staging | Yes | Test "SQL labels" in `test_consolidated_remediation.mjs` |
| The seven other-application tables untouched | Yes | No new file references them. The existing S00 and R00 name them only to identify the environment and to exclude them (07 §4). |
| Priority treks (Gokarna, Gokarna NY 2027, Kudremukh, Netravati) not disabled | Yes | No catalogue state change; QA-14 |
| Gemini's work not overwritten; `Dashboard.jsx` and `package.json` not edited | Yes | Surgical edits only (FILE_CHANGE_REPORT §4) |
| Tests not weakened to pass | Yes | Two assertions changed to stricter ones on the new code, disclosed (05 §2) |
| No phone numbers, secrets or personal data in the reports | Yes | Numbers referred to as A / D; the secret scan reports 0 blocking findings |

---

## 3. Before you can call staging accepted

- [ ] O-01, O-02: verification outputs 63, 69, 71, 73, 75, 77 and S01 sent and all PASS
- [ ] O-06 and O-12 decided
- [ ] 78 → 79, 80 → 81, 82 → 83 run; all PASS; S01 shows INSTALLED
- [ ] Frontend deployed to **staging** (`build:staging`)
- [ ] Manual QA-01…QA-15 passed (05 §3)
- [ ] CD-08 fixed (O-25)

## 4. Before production work starts

- [ ] O-05 production read-only checks sent
- [ ] O-14 backup confirmed
- [ ] O-15 other-application ownership confirmed
- [ ] R01 fingerprint prepared, reviewed and run (07 P-1)
- [ ] O-13 decided (interim CD-12 fix or full reconciliation)
