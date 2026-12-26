# 62 — Review System Production Recovery Plan (`/review` Outage)

**Production Project:** `nyeuhreixmpajemmhhwb` (PG `17.11.0.003`, shared DB w/ 7 other-app marker tables). **Zero Production SQL was executed.**

## 1. Root Cause Confirmed
Production `/review` displays *"Reviews are not available yet on this environment (database migration pending)."* because the frontend expects `get_review_submission_policy()` and `submit_open_trek_review(jsonb)`, which are not yet installed on hosted Production (`01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` pending).

## 2. Verified `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/` Package (PG `17.8.0` Parsed — `8 / 8 OK`)
| File | Parsed Stmts | Purpose |
|---|---:|---|
| `00_PROD_REVIEW_PREFLIGHT.sql` | `1` | Read-only baseline check |
| `00S_PROD_PRE_ROLLOUT_SNAPSHOT.sql` | `3` | Pre-rollout read-only snapshot (download & retain safely before `01_PROD`) |
| `01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` | **`101`** | Installs review tables, `get_review_submission_policy()`, `submit_open_trek_review(jsonb)`, `get_my_reviews()`, `admin_add_editorial_testimonial(jsonb)`, hardened `review-photos` private bucket policies, moderation & consent guards |
| `01P_PROD_POSTCONDITION_RECHECK.sql` | `3` | Postcondition check |
| `01V_PROD_REVIEW_READINESS_VERIFICATION.sql` | `4` | Full read-only verification |
| `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql` | `6` | Optional lock (run **only after** `admin_add_editorial_testimonial` frontend is live) |
| `03_PROD_LOCK_CUSTOMER_PRIVATE_COLS_OPTIONAL.sql` | `5` | Optional lock (run **only after** `get_my_reviews()` frontend is live) |
| `ROLLBACKS/01R_PROD_REVIEW_SUBMISSION_ROLLBACK.sql` | `16` | Safe rollback preserving existing testimonial rows |

## 3. Privacy & Moderation Verification (`01_PROD:1583-1618`)
- **`public.get_my_reviews()`** (`SECURITY DEFINER`, `search_path = pg_catalog, pg_temp`, revoked from `public, anon`, granted only to `authenticated`):
  - Strictly scoped to `auth.uid() is not null and t.user_id = auth.uid()`.
  - **Explicitly omits:** `internal_moderation_notes`, `verification_notes`, `certificate_name_audit`, `submitter_email`, `certificate_email`, `private_traveller_name`.
- **Legacy identity preservation (`01_PROD:605-613`):** backs up `reviewer_name` into `private_traveller_name` before masking to `'Anonymous'`.
- **Private columns list (`01_PROD:1756-1757`):** locks down all 9 private columns (`submitter_email`, `certificate_email`, `certificate_full_name`, `private_traveller_name`, `internal_moderation_notes`, `verification_notes`, `idempotency_key`, `user_id`, `booking_id`).

## 4. Exact Production Recovery Sequence (Separate Owner Approval Required)
1. Sign Owner Decisions A–G (`docs/implementation/FINAL_PENDING_WORK/76_OWNER_DECISIONS_AND_RELEASE_CHECKLIST.md`).
2. Confirm Production PITR/backup timestamp (coordinating w/ co-hosted app owner).
3. Run `00_PROD_REVIEW_PREFLIGHT.sql` → `00S_PROD_PRE_ROLLOUT_SNAPSHOT.sql` (save snapshot output).
4. Execute `01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` → `01P` → `01V`.
5. Refresh PostgREST schema cache (`NOTIFY pgrst, 'reload schema'` included in `01_PROD`) and verify `https://antharikshatrekkers.com/review` loads submission form cleanly.
6. Only *after* deploying matching frontend: evaluate optional `02_PROD` and `03_PROD`.
