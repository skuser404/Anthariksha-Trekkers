# Database migration status

Date: 2026-12-15. Prepared by the backend workstream.

**How "Installed" was established.** The evidence is a read-only, anonymous check of one marker table or function per step, plus the owner's earlier run records. No SQL was executed by this workstream.

- A marker shows that a step's transaction committed at some point. It does not prove which version of the file was run.
- Steps without a marker are marked *recorded*, *not probed* or *unknown*.

Every migration is one `BEGIN…COMMIT` transaction that changes nothing if it fails. Verification files are read-only.

Status legend:

| Label | Meaning |
|---|---|
| Installed | Marker present |
| Not installed | Marker missing |
| Prepared — not executed | File ready, never run |
| Owner approval | Must not run without written owner approval |

## 1. Summary

| | Staging | Production |
|---|---|---|
| Steps 01–20 | Installed | Installed (markers present) |
| Step 23 (state tourism) | Installed | Installed |
| Steps 33, 35, 37, 39, 41 (booking, operations, seasonal, leads, themes) | Installed | Installed |
| Step 43 (unified catalogue and pricing) | Installed | **Not installed** |
| Step 47 (booking/consent hardening) | Installed | Not installed |
| Step 50 (catalogue states, coupons, campaigns, homestays) | Installed | Not installed |
| Step 52 (trip lifecycle and booking guard) | Installed | Not installed |
| Step 54 (priority catalogue status) | Not installed | Not installed |
| Step 55 (frontend workstream: research catalogue expansion) | **Installed** | Not installed |
| Steps 58, 60, 62, 64, 65 (this brief) | Prepared — not executed | Prepared — not executed |

Production and staging have diverged. Production has never had step 43, so steps 50, 52 and everything that depends on them cannot run there as written. Production needs its own reviewed package; see `PRODUCTION_DEPLOYMENT_READINESS_REPORT.md`.

## 2. Step by step

| Step | File (short) | Type | Staging | Production | Notes |
|---|---|---|---|---|---|
| 01–02 | Stage 4 privacy/consent + verify | Migration / read-only | Installed | Installed | Never re-run (guide §"Completed Steps 01–14"). |
| 03–04 | Stage 5 CMS + verify | Migration / read-only | Installed | Installed | |
| 05–06 | Stage 6 admin + verify | Migration / read-only | Installed | Installed | |
| 07–08, 10 | Integration tests, security audit, final verification | Read-only | Recorded | n/a | |
| 09 | Least-privilege remediation | Migration | Recorded | Not probed | |
| 11–14 | Admin auth/audit, reviews, group pictures + verify | Migration / read-only | Installed (13 marker) | Installed (13 marker) | |
| 15–19 | Admin IAM, members, permissions, bootstrap, verify | Migration / read-only | Installed | Installed | Step 18 must never be re-run. |
| 20–21 | Editor themes, social, guidelines + verify | Migration / read-only | Installed | Installed | |
| 22 | Dual-approval theme activation fix | Migration | Unknown (no marker) | Unknown | |
| 23–31 | TN / KL / MH / AP tourism + seeds + verify | Migration / seed | Installed (23 marker) | Installed | Seed completeness per state not probed. |
| 32 | Lead-form throttling, tourism publish guard | Migration | Not probed | Not probed | |
| 33–34 | Booking, ticketing, invoicing + verify | Migration / read-only | Installed | Installed | |
| 35–36 | Operations (departures, leads, buses, collections) + verify | Migration / read-only | Installed | Installed | |
| 37–38 | Seasonal experience engine + verify | Migration / read-only | Installed | Installed | |
| 39–40 | Lead lifecycle, email hardening + verify | Migration / read-only | Installed | Installed | |
| 41–42 | Festival theme automation + verify | Migration / read-only | Installed | Installed | |
| 43–44 | Unified catalogue and pricing + verify | Migration / read-only | Installed | **Not installed** | Root of the production divergence. |
| 45–46, 45R | Review publication fix + verify + rollback | Migration | Installed (recorded 2026-12-15) | Not probed | |
| 47–48, 47R | Booking/consent/review hardening + verify + rollback | Migration | Installed | Not installed | |
| 49 | RLS and privilege posture audit | Read-only | — | — | Safe on both. |
| 50–51, 50R | Catalogue states, coupons, campaigns, homestays | Migration | Installed | Not installed | |
| 52–53, 52R | Trip lifecycle and booking guard | Migration | Installed | Not installed | |
| 54, 54R | Priority catalogue status update | Data update | **Not installed — owner approval** | Not installed | Never changes Gokarna, Gokarna NY 2027, Kudremukh or Netravati. |
| 55–56, 55R | Research catalogue expansion (frontend workstream) | Migration | **Installed** | Not installed | See the reconciliation report: it labels all trips unverified and exposes research accommodation rows publicly (fixed by 65). |
| 57 | — | — | — | — | No file exists. |
| **58–59, 58R** | Research candidates and approval workflow | Migration | Prepared — not executed | Prepared — not executed | New this brief. |
| **60–61, 60R** | Online payment gateway architecture (OFF) | Migration | Prepared — not executed | Prepared — not executed | New this brief; needs a provider agreement before any use. |
| **62–63, 62R** | Operations reporting (read-only functions) | Migration | Prepared — not executed | Prepared — not executed | New this brief. |
| **64, 64R** | Staging price reconciliation (Kudremukh, Coorg) | Data update | Prepared — owner approval | **Never** | New this brief; staging only. |
| **65, 65R** | Research data public-access fix (one RLS policy) | Security fix | Prepared — recommended now | Only if 55 ever runs | New this brief. |

## 3. Recommended staging order from today

1. **65 now.** It closes public access to unverified research accommodation rows and changes no data.
2. **53**, the read-only check of trip status.
3. **54**, only after owner approval; then **53** again.
4. **58 → 59**, which installs research review before any further research import.
5. **62 → 63**, reporting (read-only functions).
6. **64**, only after the owner runs the audit-log query in the file and approves.
7. **60 → 61**, only when a payment-provider agreement exists. Payments stay OFF after it runs.

Every step listed above is independent of the others in this group. Each has a rollback (R file) and was checked in a local PostgreSQL simulation (implementation-level, not QA; see `DEFERRED_TESTING_AND_QA_PLAN.md`).

| Simulation | Result |
|---|---|
| 58/59/58R | 43/43 |
| 60/61/60R | 50/50; 51/51 with step 47 |
| 62/63/62R | 27/27 |
| 64/64R | 15/15 |
| 65/65R on top of step 55, plus 58, 60 and 62 applied after 55 | 16/16 |

## 4. Not to run

- `ANTHARIKSHA_STAGING_SQL/p2_research_seed/*`: the research seed generated for step 55. It writes third-party research directly into `public.treks` and related tables, including copied cancellation wording. It is held pending the research review in `CATALOGUE_AND_RESEARCH_APPROVAL_REPORT.md`. Parts of it appear to be on staging already (regions and accommodations).
- Any step above on production.
