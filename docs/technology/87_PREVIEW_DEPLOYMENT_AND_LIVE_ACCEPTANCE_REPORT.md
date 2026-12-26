# 87 — Vercel Preview Deployment & Live Acceptance Report

**Date:** `2026-12-24` (IST)  
**GitHub Branch:** `release/anthariksha-dec-2026` (`027c8a3089f00e26dbc0d1348527e48d536da082`)  
**Vercel Project:** `g-sunil-kumars-projects/anthariksha-trekkers`  
**Automatic Preview Deployment Triggered?** **YES** (within seconds of pushing `release/anthariksha-dec-2026`)  
**Preview Deployment URL:** `https://anthariksha-trekkers-p7yr2efjp-g-sunil-kumars-projects.vercel.app`  
**Preview Build Status:** **`● Error`** (`10s`, exit code `1`)  
**Production Deployment Triggered?** **NO** (`origin/main` untouched at `0aabbc8`)  
**Production Environment Modified?** **NO**

---

## 1. Exact Preview Build Failure Diagnosis (Verbatim Logs)

Retrieved via `vercel.cmd inspect https://anthariksha-trekkers-p7yr2efjp-g-sunil-kumars-projects.vercel.app --logs`:

```text
2026-12-24T04:52:03.147Z  Cloning github.com/skuser404/Anthariksha-Trekkers (Branch: release/anthariksha-dec-2026, Commit: 027c8a3)
2026-12-24T04:52:12.809Z  > node scripts/build.mjs
2026-12-24T04:52:13.003Z  [build] VERCEL_ENV=preview → vite build --mode staging
2026-12-24T04:52:13.061Z  failed to load config from /vercel/build/vite.config.js
2026-12-24T04:52:13.062Z  [build] failed: Staging isolation error: staging mode cannot target production Supabase project (nyeuhreixmpajemmhhwb). Check .env.staging / .env.local fallback.
2026-12-24T04:52:13.082Z  Error: [BUILD_UTILS_SPAWN_1] Command "npm run build" exited with 1
```

### Root Cause (`vercel.cmd env ls --project anthariksha-trekkers`, read-only — values never exposed)

| Env Var Name | Type | Scoped Environments | Note |
|---|---|---|---|
| `VITE_APP_ENV` | Config | `Preview (review/seo-phase-2)` **only** | Missing on all other Preview branches |
| `VITE_EXPECTED_SUPABASE_REF` | Config | `Preview (review/seo-phase-2)` **only** | Missing on all other Preview branches |
| `VITE_SUPABASE_URL` | Config | `Preview (review/seo-phase-2)` **only** | Staging URL scoped to 1 branch only |
| `VITE_SUPABASE_ANON_KEY` | Config | `Preview (review/seo-phase-2)` **only** | Staging anon key scoped to 1 branch only |
| `VITE_SUPABASE_URL` | Secret | `Production, Preview` (212d old) | Points to **Production** (`nyeuhreixmpajemmhhwb`) |
| `VITE_SUPABASE_ANON_KEY` | Secret | `Production, Preview` (212d old) | Points to **Production** |

- That is why the older `review/seo-phase-2` Preview (`6wwd1h5oo`, 3d ago) built **`● Ready`**, while **every other Preview branch** (including `release/anthariksha-dec-2026` and `review/security-sql-ui-qa-2026-12`) fell back to the 212-day-old `Production, Preview` secret and was correctly **blocked by the staging-isolation safety gate** in `vite.config.js`.
- **Per strict directive rules, zero Vercel environment variables or Production settings were modified by Antigravity.**

### Exact Owner Fix to Unblock Preview (2 Minutes in Vercel Dashboard)
In **Vercel → `anthariksha-trekkers` → Settings → Environment Variables** (leave **Production** values completely untouched):
1. Edit the two 212-day-old Secret entries (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) to **uncheck `Preview`** (leaving **`Production` only**).
2. Either broaden the 4 Staging Config variables (`VITE_APP_ENV=staging`, `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku`, Staging `VITE_SUPABASE_URL`, Staging `VITE_SUPABASE_ANON_KEY`) from branch-specific `review/seo-phase-2` to **all `Preview` branches** — **OR** add the same 4 Staging variables scoped to `Preview (release/anthariksha-dec-2026)`.
3. Click **Redeploy** on `p7yr2efjp` (`release/anthariksha-dec-2026`, commit `027c8a3`).

---

## 2. Live Preview Acceptance QA Checklist (Honest Status)

> [!WARNING]
> **Live Preview QA on commit `027c8a3` is `BLOCKED`** because the Preview deployment did not finish building (staging-isolation env-var scoping above). **Local offline checks (Report `86` §4) are NOT counted as hosted Preview acceptance.**

| Area | Live Preview Status (`027c8a3`) | Reason / Next Action |
|---|:---:|---|
| Homepage | **BLOCKED** | Awaiting Preview rebuild after §1 env-var fix |
| All 25 trek routes | **BLOCKED** (local Chrome `25/25` PASS) | Re-verify live HTTP + rendered DOM + DB prices on Preview |
| Unknown trek routes (`/experiences/x`, `/destinations/x`, `/tamil-nadu/destinations/x`) | **BLOCKED** (local Chrome `4/4` PASS) | Re-run Claude's Doc `41` R-1 to R-4 on live Preview |
| Customer Auth, Registration & Google OAuth | **BLOCKED** | Needs live Preview URL + Supabase Auth redirect allowlist |
| Booking enquiries (`With` & `Without Transport`), coupons, PDF & My Bookings | **BLOCKED** | Needs Preview rebuild + Staging SQL `111` + owner fares |
| Admin login (MFA), catalogue, `PriceEditor`, bookings, reviews, CMS, media | **BLOCKED** | Needs Preview rebuild + Staging SQL `102A`–`111` + Edge deploys |
| Contact & WhatsApp | **BLOCKED** | Needs Preview rebuild + live verification |
| Mobile responsiveness (`375×812`) | **BLOCKED** (local `0px` overflow) | Re-verify on live Preview |
| SEO metadata, sitemap, canonicals, robots, internal links | **BLOCKED** (local `217/217`, Sprint A `22/22`, B1 `12/12`) | Re-run live crawl/render on Preview |

---

## 3. Production Release Blockers (STOP at Production Gate)

Do **NOT** merge `release/anthariksha-dec-2026` into `main` or trigger a Production deployment until ALL of the following are resolved:

1. **Vercel Preview env-var isolation fix (§1)** + green Preview build + full live Preview QA (§2, incl. Claude's Doc `41` R-1 to R-6).
2. **Staging backup / PITR policy decision** on `uygidabjpzbcmmgwnrku` (previously `pitr_enabled: false`, `backups: []`).
3. **Explicit owner approval & execution of Staging SQL** `102A → 109` and **separate explicit approval** for `110` (after read-only `get_trek_rating_summary` check) and `111` (+ `*V` after every step).
4. **Read-only Staging check for `admin_issue_trek_certificate` overload** (`84` 3-arg vs `92` 4-arg).
5. **Open P1 security items (`SEC-O1`, `SEC-O2` in Report `84`):** `operations_manager` MFA/session boundary in Step `99`, and `ops_send_test_campaign_email` step-up + `audit_log` actor.
6. **Edge Function Staging deploy & smoke checks:** `admin-secure-ops`, `payment-gateway`, `whatsapp-messaging` (`ALLOWED_ORIGINS` CORS, `resolveMailTransport`, fail-closed marketing consent, atomic cert batch dispatch).
7. **Owner business inputs:** Approved `Without Transport` fares & verified per-trek inclusions/exclusions/permits (Report `78` §7), and disposition of Staging review row `74be9b35-9957-44e7-b54b-c040e44e2194`.
8. **Remaining P2/P3 backlog & operational checks:** SemVer-major dependency upgrade PR (`react-router-dom@7.18.8`, `vite@8.4.5`), `164–172 MB` raw `public/` media compression, remaining Admin dirty-form Realtime guards (Report `80`), Vercel Domains `.in`/`www.` 308 confirmation, and independent re-acceptance sign-off.
