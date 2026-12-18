# Package B — Supabase production execution guide

Date: 2026-12-15. For: the owner, running SQL by hand in the Supabase SQL Editor.

| | |
|---|---|
| Target project | **Production only**: `nyeuhreixmpajemmhhwb` |
| Prepared for production | **One read-only file**: `ANTHARIKSHA_PRODUCTION_SQL/PRODUCTION_RECONCILIATION_R00_READ_ONLY_INVENTORY.sql` |
| Not prepared, on purpose | Any production migration for steps 66 → 76 |

## 1. Why production has no migration yet

Production did not follow the staging chain. It received its own scripts (`ANTHARIKSHA_PRODUCTION_SQL/PRODUCTION_ADMIN_RECOVERY_00 … 17`), and earlier briefs recorded direct production schema changes. Nobody knows exactly which staging steps (23 → 62) production holds.

The brief says: *"Do not copy staging migrations blindly into production. Production migration dependencies must be reconciled from its actual migration history."* So the first production action is to **find out**, with a file that only reads.

## 2. Status

| Category | Items |
|---|---|
| Implemented locally | R00 read-only inventory (one SELECT). Tested in the simulation before and after steps 62 → 76 (`t_r00.mjs` 10/10). |
| Existing functionality preserved | R00 changes nothing. |
| Migration prepared but not executed | None for production. R00 is not a migration. |
| Configuration missing | — |
| Owner approval required | Running R00 on production (read-only). Every later production script, one at a time. |
| Deferred for QA | Staging QA of steps 66 → 76 must pass before any production script is written. |
| Deferred for production | Steps 66 → 76, the WhatsApp Edge Function, ticketing changes, online payments |

## 3. Run R00 — the same nine moves

1. **Open** <https://supabase.com/dashboard> and choose the **production** project.
2. **Check the project ID.** The address must contain `nyeuhreixmpajemmhhwb`. If not, stop.
3. **SQL Editor → New query.**
4. **Select the exact file**: `ANTHARIKSHA_PRODUCTION_SQL/PRODUCTION_RECONCILIATION_R00_READ_ONLY_INVENTORY.sql`. Copy all of it, unchanged.
5. **Run** it. It is a single SELECT. It writes nothing, locks nothing and shows no personal data.
6. **Read the output** (about 50 rows). Check the rows in the table below.
7. **Verification:** row `01 identity / production fingerprint` must read `PRODUCTION`. That is the check for this file.
8. **Save the result.** Download the grid as CSV and name it `R00_production_2026-MM-DD.csv`.
9. **Stop.** Do not run anything else on production. Send the CSV for review.

| Row | Meaning | If it differs |
|---|---|---|
| `01 identity` — production fingerprint | `PRODUCTION`: the 7 tables of the other application in this project are present (names only). | `NOT_PRODUCTION`: you are in the wrong project. Stop. |
| `02 history` | Whether the Supabase CLI migration table exists. `ABSENT` is normal when only the SQL Editor was used. | — |
| `03 step NN` | `INSTALLED`, `NOT_INSTALLED` or `PARTIAL — review` for each staging step from 23 to 76 | `PARTIAL` rows are reviewed first. |
| `04 defect` | Whether production has the step 33 `admin_create_ticket` defect | See §4. |
| `05 payments` | Online payment switch: `NOT_INSTALLED (expected)` or `OFF`; count of verified manual payments | `ON — check`: tell the developer at once. |
| `06 priority` | Gokarna, Kudremukh and Netravati: `active` | `INACTIVE` or `MISSING`: tell the developer at once. |
| `07 counts` | Row counts only, for 15 Anthariksha tables | — |
| `08 posture` | Tables without RLS; tables `anon` can change | Any number above 0 is reviewed. |

## 4. The ticket defect

If row `04 defect` reads `DEFECT_PRESENT (step 33 text)`, the admin "create ticket" form fails on production. The database refuses the save with error 23502, so no wrong data is written. The fix is in staging step 70 §7b. A production version is written only after R00 is reviewed and the fix has passed staging QA.

## 5. What happens after R00

1. The developer compares R00 with the staging chain and writes a **production reconciliation report**. It lists which steps are missing, which are partial, and what each needs.
2. Production scripts are written **from that report**, never by copying staging files. Each will carry the full section K details: target, required earlier script, schema or data change, tables, functions, RLS and storage affected, before and after, verification, rollback, whether the rollback is destructive, and owner approval.
3. Each production script runs alone, in a quiet period, after a backup point, with its own verification, using the same nine moves.

## 6. Not for production now

- No staging file (`ANTHARIKSHA_STAGING_SQL/…`) may be run on production. Staging files name only the staging project; a static check enforces it (`scripts/test_backend_steps_66_76.mjs`).
- Do not deploy the `whatsapp-messaging` or `payment-gateway` Edge Functions to production. See `ANTHARIKSHA_PRODUCTION_SQL/EDGE_FUNCTION_DEPLOYMENT_CHECKLIST.md` for the existing `admin-secure-ops` function only.
- Do not switch on the WhatsApp API or online payments on production.
