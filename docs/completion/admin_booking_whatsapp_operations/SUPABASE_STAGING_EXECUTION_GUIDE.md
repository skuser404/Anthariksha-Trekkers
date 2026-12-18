# Package A — Supabase staging execution guide (steps 66 to 77)

Date: 2026-12-15. For: the owner, running SQL by hand in the Supabase SQL Editor.
**Nothing in this guide has been run.** Every file was tested only in a local simulation (PGlite), never on a Supabase project.

| | |
|---|---|
| Target project | **Staging only**: `uygidabjpzbcmmgwnrku` |
| Never use on | Production (`nyeuhreixmpajemmhhwb`). For production, see `SUPABASE_PRODUCTION_EXECUTION_GUIDE.md`. |
| Files | `ANTHARIKSHA_STAGING_SQL/` |
| Order and dependencies | `SUPABASE_MIGRATION_DEPENDENCY_REPORT.md` |

## 1. Status

| Category | Items |
|---|---|
| Implemented locally | Steps 66, 68, 70, 72, 74, 76 (migrations), 66R … 76R (rollbacks), 67 … 77 (read-only verifications), S00 (read-only status check) |
| Existing functionality preserved | No existing row is changed or deleted. Existing functions keep their names and arguments. |
| Migration prepared but not executed | All of the above |
| Configuration missing | None needed to run the SQL |
| Owner approval required | Each step, one at a time |
| Deferred for QA | Multi-user checks after each step (`DEFERRED_FINAL_QA_PLAN.md`) |
| Deferred for production | Everything. Production follows its own guide. |

## 2. Before you start

1. Make sure no one is testing on staging at the same time.
2. Take a backup point. Dashboard → **Database → Backups**. Note the time of the latest backup. If your plan has point-in-time recovery, note the current time instead.
3. Keep a text file open to paste each result into, with the date and the step number.

## 3. Find out where staging is — run S00

1. Open <https://supabase.com/dashboard> and choose the **staging** project.
2. **Check the project ID.** The browser address must contain `uygidabjpzbcmmgwnrku`. If it shows anything else, stop.
3. Left menu → **SQL Editor** → **New query**.
4. Open `ANTHARIKSHA_STAGING_SQL/S00_STAGING_STEP_STATUS_READ_ONLY.sql` on your computer. Copy **all** of it and paste it into the editor.
5. Click **Run**. It only reads. It changes nothing.
6. Read the result grid:

| Row | What it must show | If not |
|---|---|---|
| `01 identity` / other-application tables | `STAGING` | **Stop.** You are in the wrong project. |
| `02 step 33`, `35`, `47`, `50`, `52` | `INSTALLED` | Install the missing step first, from the earlier sections of `00_README_EXECUTION_GUIDE.md`, with its own verification. |
| `02 step 62` | `INSTALLED` before step 76 | Install step 62 (and run 63) before step 76. |
| `02 step` any | never `PARTIAL — stop and report` | **Stop** and send the result. |
| `03 next` | `READY` | `BLOCKED` lists the earlier steps to install first. |
| `04 defect` | `DEFECT_PRESENT` before step 70; `FIXED` after it | `MODIFIED — review`: stop and send the result. |
| `05 payments` | `NOT_INSTALLED (expected)` or `OFF` | `ON — check`: stop. Online payments are deferred. |
| `05 whatsapp` | `OFF` | `ON — check`: stop. |
| `06 priority` | `active, open` (or `active, closed` if you closed it on purpose) | `INACTIVE` or `MISSING`: stop. Gokarna, Kudremukh and Netravati must stay enabled. |

7. Download the grid as CSV (button above the grid) and save it as `S00_before_66.csv`.

## 4. Run each step — the same nine moves every time

Do **one step per session**. After each step, check the site for a while before the next one.

1. **Open the staging project.**
2. **Check the project ID** in the address: `uygidabjpzbcmmgwnrku`.
3. **SQL Editor → New query.**
4. **Select the exact file** from the table below. Copy all of it; do not edit it.
5. **Run only that file.** Never paste two files into one query.
6. **Read the output.**
   - `Success. No rows returned` means the step was saved.
   - Any red error means **nothing was saved**. Each migration runs as one transaction (`begin … commit`), so a failure undoes everything in it. Copy the error message and stop.
   - The editor may not show the `STEPnn_OK` notice. That is normal; the verification is the proof.
7. **Run the verification file** in a new query, the same way.
8. **Save the result.** Download the grid as CSV, for example `71_after_70.csv`.
9. **Stop on any difference.**
   - Any `FAIL` row, or a row count different from the table: stop, and send the CSV.
   - Every row reads `PASS` or `INFO`: go on.

Then run S00 again. Its `03 next` row moves to the next step.

| # | Run this file | Then verify with | Expected result | Notes |
|---|---|---|---|---|
| 1 | `66_CAMPAIGN_POPUP_AND_COUPON_ELIGIBILITY_MIGRATION.sql` | `67_CAMPAIGN_POPUP_AND_COUPON_ELIGIBILITY_VERIFICATION.sql` | 10 rows, all PASS/INFO | After it, the website's campaign popup reads its settings from the server. The popup already falls back safely when the function is missing. |
| 2 | `68_COMMUNICATIONS_AND_WHATSAPP_MIGRATION.sql` | `69_COMMUNICATIONS_AND_WHATSAPP_VERIFICATION.sql` | 12 rows | Nothing is sent to WhatsApp: messages stay `held_disabled`. |
| 3 | `70_BOOKING_REQUESTS_STAGES_AND_TICKETS_MIGRATION.sql` | `71_BOOKING_REQUESTS_STAGES_AND_TICKETS_VERIFICATION.sql` | 14 rows; `BT-14` PASS | Fixes the admin "create ticket" form. Decide the ticket rule (§6) before staff use it. |
| 4 | `72_OPERATIONS_DEPARTURES_ATTENDANCE_INCIDENTS_MIGRATION.sql` | `73_OPERATIONS_DEPARTURES_ATTENDANCE_INCIDENTS_VERIFICATION.sql` | 10 rows | Departures stay hidden from the public until staff list them. Capacity is empty (no limit) until set. |
| 5 | `74_CUSTOMER_MANAGEMENT_AND_GRIEVANCES_MIGRATION.sql` | `75_CUSTOMER_MANAGEMENT_AND_GRIEVANCES_VERIFICATION.sql` | 9 rows | The grievance officer's name and contact are owner inputs. |
| 6 | `76_REPORTS_DASHBOARD_AND_EXPORTS_MIGRATION.sql` | `77_REPORTS_DASHBOARD_AND_EXPORTS_VERIFICATION.sql` | 7 rows | Needs step 62. Only staff with an export permission and MFA can export. |

## 5. If something goes wrong

**A migration showed an error.** Nothing was saved. Do not run its rollback. Send the error text.

**A step ran but you want to undo it.** Run its rollback, newest first. Each rollback refuses to run while a later step is still installed and says which rollback to run first.

| To undo | Run | Refuses while |
|---|---|---|
| 76 | `76R_REPORTS_DASHBOARD_AND_EXPORTS_ROLLBACK.sql` | — |
| 74 | `74R_CUSTOMER_MANAGEMENT_AND_GRIEVANCES_ROLLBACK.sql` | 76 is installed |
| 72 | `72R_OPERATIONS_DEPARTURES_ATTENDANCE_INCIDENTS_ROLLBACK.sql` | 74 is installed |
| 70 | `70R_BOOKING_REQUESTS_STAGES_AND_TICKETS_ROLLBACK.sql` | 72 or 74 is installed |
| 68 | `68R_COMMUNICATIONS_AND_WHATSAPP_ROLLBACK.sql` | 70, 72 or 74 is installed |
| 66 | `66R_CAMPAIGN_POPUP_AND_COUPON_ELIGIBILITY_ROLLBACK.sql` | 70 is installed |

No rollback deletes data. Each removes the step's functions and triggers. It drops a new table only when that table is empty. A table that holds rows (tickets, grievances, consent, message history) is kept, and a notice says so. 70R puts back the step 33 ticket function exactly, which brings back its defect.

After a rollback, run S00 again: the step should read `NOT_INSTALLED`. S00 detects steps 66 → 76 by their functions, so tables kept by a rollback do not make the step look installed.

## 6. Decisions to make while running (owner)

| After step | Decision | Where it is stored |
|---|---|---|
| 68 | Which numbers receive admin WhatsApp alerts; the business WhatsApp number; when to switch the API on (only after Meta approval) | `whatsapp_settings` through the admin screen (`admin_save_whatsapp_settings`) |
| 70 | When a ticket is issued: on staff confirmation (default, today's behaviour), after an advance payment, or after full payment | `booking_process_settings` (`admin_save_booking_process_settings`) |
| 72 | Capacity and booking cut-off per departure; which departures are listed publicly | `trek_departures` through `admin_save_departure_settings` |
| 74 | Grievance officer's name, e-mail and phone | Website configuration (`src/config/complianceConfig.js`), owner input |
| 76 | Who may export reports. By default only super admin and finance admin. | Admin roles and permissions screen |

## 7. Checks done before handing over (simulation only, not QA)

| Simulation (PGlite, staging chain 33 → 52) | Result |
|---|---|
| `t_s00.mjs` (S00 before, during and after the steps, and after a rollback) | 12/12 |
| `t_step66.mjs` | 45/45 |
| `t_step68.mjs` | 58/58 |
| `t_step70.mjs` (includes 66R and 68R refusing while 70 is installed) | 84/84 |
| `t_step72.mjs` | 47/47 |
| `t_step74.mjs` | 48/48 |
| `t_step76.mjs` | 40/40 |
| `scripts/test_backend_steps_66_76.mjs` (static checks) | 16/16 |

A simulation is not the real database. Run each verification on staging, as above.
