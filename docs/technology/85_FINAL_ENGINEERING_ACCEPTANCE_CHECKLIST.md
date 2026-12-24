# 85 — Final Engineering Acceptance Checklist

**Date:** `2026-12-24` · **Overall Status:** **CONDITIONAL PASS (Local Ready for Controlled Staging Validation; NOT Approved for Direct Production Deploy)**

---

## 1. 74-Hour Engineering Schedule Status

| Window | Milestone | Status |
|---|---|:---:|
| **Hour 0–8** | Re-audit Report `78` against actual source/SQL; inspect worktrees; reproduce Report `77` findings; audit all 67 Admin files, URLs, security & error `"59"` | **DONE** |
| **Hour 8–24** | Fix confirmed P0/P1 issues across SQL `104/105/107–111`, Edge Functions, booking/transport pricing (`pricing.js`, `customer.js`, `BookingModal.jsx`), Admin P0/P1 bugs (`supabaseAdapter.js`, `canMutate`, `actions=`, date wipe, column bugs, duplicate fns, leaks), and URL/routing/header fixes | **DONE (local)** |
| **Hour 24–48** | Full SQL compatibility checks, PG `17.8` parse (`13/13`), PGlite forward + repeated rollback sims (`10/10` + `4/4`), Admin/security/booking/review/route audits | **DONE (local)** |
| **Hour 48–74** | Final `51/51` regression suite, `25/25` Chrome E2E + `4/4` offline `noindex` checks, Staging & Production builds, secret scan, SEO coordination snapshot, and Deliverables `79`–`85` | **DONE (local)** |

---

## 2. Local Acceptance Gates (All Verified Post-Final-Edit)

- [x] Full regression suite (`scripts/test_*.mjs`, from repo root): **`51/51` PASS, `0` FAIL** (`5` internal optional `SKIP` lines reported separately — not counted as passes: `test_backend_steps_58_64`, `test_booking_consent_hardening`, `test_catalogue_coupons_campaigns`, `test_review_moderation`, `test_theme_scheduler`)
- [x] RPC contract validation (`check_rpc_contracts.mjs`): **PASS** (`122` unique RPCs called, `414` SQL functions defined)
- [x] PostgreSQL `17.8` syntax parse (`parse_78.mjs`): **`13/13` OK, `0` FAIL**
- [x] PGlite `110+111` forward, coupon, booking E2E, trigger & repeated rollback simulation (`sim_110_111_full.mjs`): **`10/10` PASS**
- [x] PGlite `104/105/108/109` security & constraint simulation (`sim_79_new_fixes.mjs`): **`4/4` PASS**
- [x] Headless Chrome E2E (`e2e_78_full.mjs`, local staging `dist/`, offline): **`25/25` treks · `4/4` offline unknown-trek `noindex` & client-nav checks · `0px` mobile overflow · `0` pageErrors · `0` unverified claim hits**
- [x] `npm.cmd run build:staging` & `npm.cmd run build:production` (`SITEMAP_OFFLINE=1`): **exit `0`**, `217` prerendered HTML pages, `217` sitemap URLs; `TrekItineraryPage` preload verified in built HTML
- [x] `npm.cmd run scan:secrets`: **`1,508` files, `0` blocking findings** (`1` INFO publishable key)
- [x] Strict safety compliance: zero hosted SQL executed, zero deploys, zero Git commits/pushes/merges, zero customer data touched, Claude's `anthariksha-seo-phase2`, `anthariksha-seo-sprint-a`, `docs/digital-growth/`, and prior reports `74`–`78` untouched

---

## 3. Mandatory Gates Before Hosted Staging Execution

- [ ] **Owner backup/PITR decision** on Staging `uygidabjpzbcmmgwnrku` (previously `pitr_enabled: false`, `backups: []`)
- [ ] **Owner SQL execution approval** for exact sequence `102A → 104 → 105 → 106 → 107 → 108 → 109 → [read-only get_trek_rating_summary check] → 110 → 111` (with `*V` after every step; see Report [84 §3](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/technology/84_DATABASE_SECURITY_AND_MIGRATION_AUDIT.md))
- [ ] **Verify `admin_issue_trek_certificate` overloads** (`84` 3-arg vs `92` 4-arg) via read-only `pg_proc` check on Staging
- [ ] **Close open P1 security items (`SEC-O1`, `SEC-O2`)** before granting live `operations_manager` or broader staff access (`99` MFA/session bypass; `ops_send_test_campaign_email` step-up & audit)

---

## 4. Mandatory Gates Before Production Release

- [ ] **Staging Edge Function deploy & smoke tests:** `admin-secure-ops`, `payment-gateway`, `whatsapp-messaging` (`ALLOWED_ORIGINS` CORS, `ops_send_certificate_batch_emails`, `retry_booking_email`, fail-closed marketing consent)
- [ ] **Live Staging E2E QA (not yet executed):**
  - [ ] Email & Google OAuth login + booking variant persistence across redirect
  - [ ] `With Transport` & `Without Transport` enquiry → coupon → `booking_enquiries` → Admin ticket conversion → PDF → `My Bookings` → Razorpay test-mode payment
  - [ ] MFA Admin moderation, soft-delete + audit history, certificate batch approval + queueing + dispatch, Realtime refresh, and `CloudAndBackupView` export >1,000 rows
  - [ ] Console check with live backend (`0` unexpected errors)
  - [ ] Live SMTP/Resend delivery & WhatsApp webhook verification
- [ ] **Owner business inputs:** Approved `Without Transport` fares and verified per-trek inclusions/exclusions/permits (see 25-trek register in [Report 78 §7](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/technology/78_COMPLETE_ENGINEERING_REMEDIATION_AND_RELEASE_READINESS.md)); disposition of Staging review row `74be9b35-9957-44e7-b54b-c040e44e2194`
- [ ] **Worktree merge reconciliation with Claude:** Integrate `review/seo-phase-2` → `main` engineering fixes → `review/seo-sprint-a` (unifying unknown-trek `noindex` onto `TrekItineraryPage` + preserving `main`'s `vercel.json`, `og:url` fix, and `TrekItineraryPage` preload)
- [ ] **Hardening backlog PRs:** Remaining `SEC-O3`–`SEC-O11` (incl. Step `35` policy split, `testimonials` direct-column revokes, step-up wiring, `send_booking_email` DB lookups, SMTP DNS guard), remaining Admin P2 items from [Report 80](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/technology/80_ADMIN_PANEL_COMPLETE_AUDIT.md) (atomic itinerary-day RPC, dirty-form Realtime guards, `ops_process_campaign_batch` atomic counters, Trek Lead Portal orphan cleanup), SemVer-major dependency upgrades (`react-router-dom@7.18.8`, `vite@8.4.5`), and `164.39 MB` raw `public/` media compression
- [ ] **Vercel Domains check:** Confirm `www.antharikshatrekkers.com` and `antharikshatrekkers.in` 308 redirect cleanly to `https://antharikshatrekkers.com`
- [ ] **Independent re-acceptance sign-off** before any Production SQL (`nyeuhreixmpajemmhhwb`) or Production deploy

---

**Bottom Line:** Local engineering integrity is substantially stronger than Report `78` after closing the newly discovered SQL, Edge Function, security, Admin, booking/pricing, and routing defects. **Do NOT deploy to Production or run hosted SQL until the §3 and §4 gates above are explicitly approved and executed.**
