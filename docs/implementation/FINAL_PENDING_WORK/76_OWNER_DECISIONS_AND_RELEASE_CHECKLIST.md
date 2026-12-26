# 76 — Owner Decisions and Release Checklist

**Date:** 2026-12-20
**Status:** **Awaiting Owner Approval — Zero Hosted Changes Executed**

> [!IMPORTANT]
> No answers below have been assumed or invented. Please reply with your decision for each item (**A–G**) before executing Staging Step `104`, Production SQL (`01_PROD` / `02_PROD` / `03_PROD`), or a Vercel Production deployment.

---

## 1. Owner Decisions Required (A–G)

| ID | Decision Topic | Current Code / SQL State | Owner Options / Question |
| --- | --- | --- | --- |
| **A** | **Reviewer email & MFA policy** | `admin_export_certificate_reviews()` requires `reviews.view` + `bookings.view` + `aal2` (MFA). Direct queue reads via `testimonials_admin_select` / `testimonials_perm_select` show `submitter_email` / `certificate_email` without enforcing `aal2` on `SELECT`. | Confirm whether `aal2` on export/moderation is sufficient, or whether reviewer/certificate emails should also be hidden from direct `SELECT` and served only via an `aal2`-gated RPC. |
| **B** | **5 Official Trek Lead display names** | `trek_leaders` table is created empty by `01_PROD` (zero invented names inserted). | Provide the exact approved display names (and active flags) for the 5 Trek Leads to seed into `public.trek_leaders`, or confirm you will add them via the Admin UI after rollout. |
| **C** | **Guest review rate limit (`3/hour`)** | `submit_open_trek_review()` enforces `3` submissions per hour per SHA-256 `actor_hash` (`uid \| email`). | Confirm `3/hour` is the intended Production limit, or specify a different threshold. |
| **D** | **Optional `03_PROD` — drop `testimonials_self_read`** | Without `03_PROD`, an owning customer can read `internal_moderation_notes` via direct PostgREST `SELECT`. `src/lib/reviews.js` already prefers `get_my_reviews()` (safe 14-field RPC). | Approve running `03_PROD_LOCK_CUSTOMER_PRIVATE_COLS_OPTIONAL.sql` **after** the updated frontend is live on `antharikshatrekkers.com`? (`YES` / `NO` / `DEFER`) |
| **E** | **Optional `02_PROD` — drop `testimonials_admin_write`** | Without `02_PROD`, `super_admin` and `content_admin` can directly write `testimonials` at `aal1` bypassing MFA/audit. `ReviewModerationView.jsx` now routes editorial inserts through `admin_add_editorial_testimonial(jsonb)`. | Approve running `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql` **after** the updated frontend is live on `antharikshatrekkers.com`? (`YES` / `NO` / `DEFER`) |
| **F** | **Vercel Production frontend deploy** | Live `https://antharikshatrekkers.com/review` serves pre-Step-103 bundle (`/assets/index-AzZP31Qb.js`, `/assets/ReviewPage-BIa79Ml3.js`). Updated local code includes Step 103 policy check, `get_my_reviews()`, and `adminAddEditorialTestimonial()`. | Approve pushing/deploying the updated frontend to Production (`nyeuhreixmpajemmhhwb`) **after** `01_PROD` + `01V` pass? |
| **G** | **Production SQL execution (`01_PROD` + Staging `104`)** | All SQL files passed PG `17` parser (`13/13`) and PGlite PG `19.0` WASM simulation (`71/71`). Backup/PITR snapshot + 3 `pg_get_functiondef()` exports have **not** yet been recorded. | Approve executing (1) Staging `104` + `104V`, and (2) Production Backup + `00` + `00B` + `01_PROD` + `01V`? |

---

## 2. Step-by-Step Manual Execution Checklist (In Exact Order)

### Staging (`uygidabjpzbcmmgwnrku`)
1. Confirm Supabase Dashboard URL contains **`uygidabjpzbcmmgwnrku`**.
2. Run `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql`. Expect: `Success. No rows returned`.
3. Run `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/104V_STAGING_REVIEW_GUARD_AND_BODY_VERIFICATION.sql`. Expect: **10/10 rows `ok = true`**.
4. Smoke-test Staging UI (`/review`, My Reviews, Admin Control Room editorial add, revoke permission, certificate export, image upload valid JPG vs blocked `.svg`).
5. *(Only if rollback needed)* Run `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/104R_STAGING_REVIEW_GUARD_AND_BODY_ROLLBACK.sql`.

### Production (`nyeuhreixmpajemmhhwb`) — Only After Staging Smoke + Decisions A–G
1. Confirm Supabase Dashboard URL contains **`nyeuhreixmpajemmhhwb`**.
2. Record a verified **Backup / PITR snapshot** timestamp in Supabase Dashboard.
3. Save private `pg_get_functiondef()` snapshots (read-only) for:
   - `public.fn_testimonials_guard()`
   - `public.moderate_trek_review(uuid,text,text)`
   - `public.get_public_trek_reviews(text,integer,integer)`
4. Run `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/00_PROD_REVIEW_PREFLIGHT.sql` (25 rows) and `00B_PROD_DEEP_READONLY_AUDIT.sql` (29 rows; verify row `00_database_identity` = `PRODUCTION (7/7 other-app marker tables present)`).
5. Run `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql`. Expect: `Success. No rows returned`.
6. Run `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/01V_PROD_REVIEW_READINESS_VERIFICATION.sql`. Expect: **33 rows**, all non-`info_*` rows `ok = true` (`18`, `19`, `20` all `true`).
7. Deploy approved frontend build via Vercel (Phase H) targeting `nyeuhreixmpajemmhhwb` and verify `https://antharikshatrekkers.com/review` enables **Submit Trek Review** with zero console errors.
8. *(Only if Decision E approved)* Run `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql`.
9. *(Only if Decision D approved)* Run `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/03_PROD_LOCK_CUSTOMER_PRIVATE_COLS_OPTIONAL.sql`.
10. Re-run `01V_PROD_REVIEW_READINESS_VERIFICATION.sql` after Step 8/9 (expect `info_direct_admin_writes = none` if `02_PROD` ran; all checks `ok = true`).
11. Verify `MyTrekReviews`, `AddEditorialDialog`, review moderation, certificate export, and `audit_log` entries.
12. *(Emergency rollback of `01_PROD` only)* Run `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/ROLLBACKS/01R_PROD_REVIEW_SUBMISSION_ROLLBACK.sql` (preserves all rows and safely keeps `get_my_reviews()` if `03_PROD` already ran).

---

## 3. Manual Git Inspection Before Owner Commit (Do Not Run Until Owner Approves)

```powershell
Set-Location 'D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers'
git status --short
git diff --stat
```

Note: `ANTHARIKSHA_PRODUCTION_SQL/` is git-ignored (`.gitignore:77`) so Production SQL remains local/private unless deliberately archived outside Git.
