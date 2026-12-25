# 237 — Owner Manual SQL Execution Guide (Staging Only)

> **CRITICAL PROJECT CHECK BEFORE EVERY SINGLE RUN**
> Open **Supabase Dashboard → select `Anthariksha Trekkers Staging` (`uygidabjpzbcmmgwnrku`) → SQL Editor**.
> **NEVER** select `Anthariksha Trekkers's Project` (`nyeuhreixmpajemmhhwb` — Production!).
> Confirm the URL bar literally contains `/project/uygidabjpzbcmmgwnrku/sql`.

## Prerequisites (Complete First)
1. Complete the encrypted local Staging backup in [234_PHASE16A_BACKUP_INSTRUCTIONS.md](234_PHASE16A_BACKUP_INSTRUCTIONS.md) and confirm `SHA256SUMS.txt` hashes.
2. Confirm you can still generate a 6-digit TOTP code for your Staging `super_admin` authenticator app (needed after Step `112`).
3. Verify each local `.sql` file's SHA-256 prefix matches `235`/`236` if desired:
   ```powershell
   Get-FileHash 'D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers\ANTHARIKSHA_STAGING_SQL\PENDING_EXECUTION\104_*.sql' -Algorithm SHA256
   ```

## Step-by-Step Execution Order (One File Per Query Tab — Do NOT Combine)

For each row: **New query** → paste the **entire contents** of the Migration file → click **Run** → verify `Success. No rows returned` (or no errors) → **New query** → paste the matching **Verify** file → click **Run** → confirm **every row says `ok = true`** before moving to the next row.

| Order | Migration File to Open & Run | Expected Run Result | Verify File to Run Immediately After | Expected Verify Output |
|---|---|---|---|---|
| **1** | `104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql` | `Success` (no error) | `104V_STAGING_REVIEW_GUARD_AND_BODY_VERIFICATION.sql` | All rows `ok = true` (`step-104`) |
| **2** | `105_CERTIFICATE_BATCH_LOCKDOWN_AND_VALIDATION.sql` | `Success` | `105V_CERTIFICATE_BATCH_LOCKDOWN_VERIFICATION.sql` | **`6/6` `ok = true`** |
| — | *(Skip `106` — already `4/4` PASS)* | — | — | — |
| **3** | `107_SECURITY_ADVISOR_HARDENING.sql` | `Success` | `107V_SECURITY_ADVISOR_HARDENING_VERIFICATION.sql` | **`2/2` `ok = true`** |
| **4** | `108_COUPON_DIAGNOSTICS_AND_GUARDS.sql` | `Success` | `108V_COUPON_DIAGNOSTICS_VERIFICATION.sql` | **`4/4` `ok = true`** |
| **5** | `109_PHASE2_BACKEND_SCHEMA_FIXES.sql` | `Success` | `109V_PHASE2_BACKEND_SCHEMA_VERIFICATION.sql` | **`6/6` `ok = true`** |
| **6** | `110_REVIEW_SOFT_DELETE_AND_AUDIT.sql` | `Success` | `110V_REVIEW_SOFT_DELETE_VERIFICATION.sql` | All rows `ok = true` |
| **7** | `111_TREK_TRANSPORT_VARIANT_PRICING.sql` | `Success` | `111V_TREK_TRANSPORT_VARIANT_PRICING_VERIFICATION.sql` | All rows `ok = true` |
| **8** | `112_BOOKING_LIFECYCLE_AND_SECURITY_HARDENING.sql` | `Success` | `112V_BOOKING_LIFECYCLE_AND_SECURITY_VERIFICATION.sql` | **`7/7` `ok = true`** |
| **9** | `113_PHASE3B_FINANCE_OPS_AND_EXECUTIVE_KPIS.sql` | `Success` | `113V_PHASE3B_FINANCE_OPS_VERIFICATION.sql` | All rows `ok = true` |
| **10** | `114_SKANDAGIRI_COMING_SOON_AND_REVIEW_APPROVAL_FIX.sql` | `Success` | `114V_SKANDAGIRI_COMING_SOON_AND_REVIEW_VERIFICATION.sql` | **`5/5` `ok = true`** |
| **11** | `115_ANNOUNCEMENTS_ALERTS_AND_ITINERARY_STATUS.sql` | `Success` | `115V_ANNOUNCEMENTS_ALERTS_VERIFICATION.sql` | All rows `ok = true` |
| **12** | `116_OPERATIONAL_ALERTS_AND_HEALTH.sql` | `Success` | `116V_OPERATIONAL_ALERTS_AND_HEALTH_VERIFICATION.sql` | **`5/5` `ok = true`** |
| **13** | *(Read-only audit)* `P11_DATABASE_CLEANUP_AUDIT_READ_ONLY.sql` | Returns audit rows | *(Read-only — no `*V` needed)* | Save output for review |

## What To Do If ANY Execution Fails
1. **STOP immediately — do NOT run the next migration.**
2. Every migration is wrapped in `BEGIN; ... COMMIT;`, so an error **automatically rolls back that single migration cleanly** inside PostgreSQL (zero partial changes).
3. Copy the **exact error message + SQLSTATE code** (without customer data or secrets) and share it back so we diagnose the root cause safely.
4. **If the error mentions `ABORTED (step XXX, zero changes): detected ... Production-only marker table(s)`:** You accidentally selected **Production (`nyeuhreixmpajemmhhwb`)**! Close the tab immediately and verify the project dropdown says **Anthariksha Trekkers Staging (`uygidabjpzbcmmgwnrku`)**.
5. **If a migration succeeded (`Success`) but its `*V` script returns any `ok = false`:** Do **not** proceed. Share the failing `check_name` / `expected` / `actual` row; if rollback is desired, open **only** the matching `ROLLBACKS/<step>R_*.sql` script.
6. After all 12 pass, test the Staging Preview app (note: commit `02e4365` / `2198e02` containing the `publication_status` Dashboard fix is currently local and will deploy to Preview once you approve pushing).
