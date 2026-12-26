# 42 — Migration Security, Shared-DB Protection, Dependency Plan & Final Verdicts

**Date:** 2026-12-23 · **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`

## 1. Shared Production Database Protection — Before/After Impact Matrix
Production (`nyeuhreixmpajemmhhwb`) hosts **7 marker tables** belonging to another application (`attendance_audit`, `attendance_logs`, `extension_completion_logs`, `institution_holidays`, `rotation_extensions`, `rotation_schedule_import_rows`, `rotation_schedule_imports`).

| Shared Asset Category | Touched by Staging `102A`, `104`–`109`? | Protection Proof |
|---|:---:|---|
| 7 other-application marker tables | **NO** | Every migration (`104`–`109` + all `*R` rollbacks) runs a 7-marker `RAISE EXCEPTION 'ABORTED...'` gate before any DDL/DML |
| Shared Postgres roles (`anon`, `authenticated`, `service_role`) | **NO** | Zero `CREATE ROLE` / `ALTER ROLE` statements; only least-privilege per-function/table grants |
| Shared extensions (`pgcrypto`, `pg_trgm`, etc.) | **NO** | Zero `CREATE EXTENSION` / `DROP EXTENSION` in `102A`–`109` |
| Unrelated Storage buckets | **NO** | Only `review-photos` (`104`) and `ops-evidence` (`102`/`102A`) touched on Staging |
| Existing customer / booking / consent rows | **NO** | Zero `DELETE`, `TRUNCATE`, or `DROP TABLE`; all new columns nullable or safe default (`is_marketing=false`, `updated_at=now()`) |
| Unrelated RLS policies | **NO** | Zero modifications outside Anthariksha tables (`testimonials`, `certificate_batches`, `email_*`, `refunds`, `coupon_redemptions`) |

## 2. Notable Security & Rollback Caveats
1. **`102A` explicit 7-marker gate:** `102A` replaces only `public.fn_ops_evidence_plan_id(text)` (pure helper, no data/table changes). It does not include an inline 7-marker block — keep it strictly targeted to Staging.
2. **`105:99` permission key:** Checks `has_admin_permission('reviews', 'approve')`, which does not exist in `iamPolicy.js` (safe fail-closed; `bookings.approve` and `fn_can_manage_trek_operations()` remain valid).
3. **`109R` data caveat:** Dropping `email_events.payment_id`, `group_communication_campaigns.is_marketing`/`category`, and `email_campaign_recipients.claimed_at`/`updated_at` discards any values populated after Step `109` ran. Always snapshot before running `109R`.
4. **`104R` CHECK caveat:** Cannot automatically reconstruct previously dropped wrapped body-length CHECK names.

## 3. Separate Dependency Upgrade Plan (NOT Executed — `package.json` Protected)

| Package | Current Range / Severity | Target Fix | Breaking Changes / Compatibility Notes | Recommended Rollout |
|---|---|---|---|---|
| **`vite`** + **`esbuild`** | `vite <=6.4.5` (**CRITICAL** dev-only, `GHSA-p4f5-76q4-ffq7` + 8 more); `esbuild <=0.24.2` (**Moderate** dev-only) | `vite@8.4.5` (major) | Check `@vitejs/plugin-react` compatibility, `vite.config.js` `manualChunks`/Rollup options (Vite 8 Rolldown transition), `scripts/sitemapPlugin.mjs` & `scripts/devOrigin.mjs`. Local dev already mitigated by `host: '127.0.0.1'` binding. | Separate branch `chore/vite-8-upgrade`; run full build + prerender + Chrome E2E |
| **`react-router-dom`** + **`react-router`** | `react-router 6.0.0 - 7.18.2` (**HIGH**, 4 GHSAs); `react-router-dom` (**Moderate**) | `react-router-dom@7.18.8` (major) | App already enables `v7_startTransition: true` & `v7_relativeSplatPath: true` in `AppRouter.jsx` (great!). Remove deprecated v6 imports if any; verify all 52 routes, redirects, `/experiences/:slug`, and `ProtectedCustomerRoute`. SSR hydration GHSA (`GHSA-337j-9hxr-rhxg`) does not affect SPA mode; auth redirects mitigated by `safeInternalPath`. | Separate branch `chore/react-router-7-upgrade`; run `test:site`, `test:auth`, `test_itinerary_and_coupon`, and Chrome E2E |

## 4. Three Independent Final Verdicts (Phase 3)

| Assessment Gate | Verdict | Exact Basis |
|---|---|---|
| **1. Local Database Package Readiness** | **`READY`** | All **20/20** pending SQL files (`102A`, `102V`, `104`–`109` + `*V`/`*R`) parse cleanly under PG `17.8.0`; `106` vs `68` overload **reconciled** (`sim_106_reconciled` `4/4 PASS`); `108` (`8/8 PASS`) & `109` (`7/7 PASS`) PGlite-verified; `check_rpc_contracts` covers all **`119` unique RPCs** (`0` missing); Staging build passes (`16.92s`). |
| **2. Staging Execution Readiness** | **`CONDITIONAL GO` (Owner Approval Required)** | Ready for manual Staging execution of `102A` → `104` → `105` → `106` → `107` → `108` → `109` + Edge Function redeploys + Vercel Preview + live multi-account QA (`41_STAGING_QA_AND_ACCEPTANCE_PLAN.md`). Still requires owner approval, Auth Leaked Password Protection toggle, `APPROVED_SMTP_HOSTS`, and live Staging test evidence. |
| **3. Production Migration Readiness** | **`NO-GO`** | Live Production (`nyeuhreixmpajemmhhwb`) `/review` outage (`01_PROD`) remains unexecuted; **63 Staging-only RPCs** exist; Razorpay/WhatsApp remain disabled; backup/restore drill is unverified (`27/145`, `restorable_verified: false`); zero live monitoring active; `react-router` High & `vite` Critical advisories pending major-upgrade branches. |
