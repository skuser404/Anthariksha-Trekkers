# 250 — Release Readiness and Deployment Checklist

- **Date:** 2026-12-26 IST
- **Repository / Branch / HEAD:** `release/anthariksha-dec-2026` @ `28923aa6d8218eb6f59729a9a0d4c5e5bfb398ac` (**uncommitted locally — zero commits, pushes, or deploys performed**)
- **Target Preview Domain:** `staging.antharikshatrekkers.com` (`uygidabjpzbcmmgwnrku`)
- **Production Domain:** `https://antharikshatrekkers.com/` (`nyeuhreixmpajemmhhwb` — currently on `origin/main` @ `0aabbc8`, **strictly out of scope until Staging sign-off**)

> **Important:** A passing local build is **NOT** equivalent to a successful deployment.

---

## 1. Branch, Build & Environment Configuration

| Item | Staging Preview (`uygidabjpzbcmmgwnrku`) | Production (`nyeuhreixmpajemmhhwb`) | Status |
| --- | --- | --- | :---: |
| Build command | `npm run build` (`VERCEL_ENV=preview` → `--mode staging`) | `npm run build` (`VERCEL_ENV=production` → `--mode production`) | Verified (`build:staging` PASS) |
| Required env keys | `VITE_APP_ENV=staging`, `VITE_SUPABASE_URL`, `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku`, `VITE_SUPABASE_ANON_KEY`, `VITE_PLATFORM_PROVIDER` | `VITE_APP_ENV=production`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_PLATFORM_PROVIDER` | Keys verified in `.env.*.example` (zero secrets printed) |
| Env mix-up protection | `scripts/envGuard.mjs` + `src/lib/supabase.js` runtime block | Production ref allowed only in `production` mode | Verified |
| `vercel.json` headers & CSP | HSTS preload, XFO DENY, `script-src 'self'`, `nosniff`, `no-store` on portals & `/health.json` | Same | Verified |
| `robots.txt` & sitemap | Disallows staff portals; 217 URLs in `dist/sitemap.xml` | Same | Verified |
| `http://www` redirect (`EH-18`) | N/A | Vercel Domain settings (single 308 hop) | Pending Owner (Vercel UI) |

---

## 2. Pre-Staging Deployment Checklist

- [x] Full local `quality:gate` passes (`71/71`, `0` fail, `0` skip) — verified post-fixes.
- [x] `npm.cmd run build:staging` passes (`217` prerendered pages, `217` sitemap URLs).
- [x] `git diff --check` exits `0`.
- [x] `scan:secrets` passes (`0` leaked credentials).
- [x] `src/lib/explorePlaces.js` clean vs `HEAD`; Claude's marketing workspace untouched.
- [ ] **Owner approves** Git commit & push of `release/anthariksha-dec-2026` working tree (review `46` modified + untracked files first).
- [ ] **Owner executes read-only Staging diagnostics** (`117`, `118`, `81`, `83`, `113AV`) in Supabase Dashboard SQL Editor.
- [ ] **Owner decides optional Staging SQL:** `119`+`119V` (Regional Festival DB persistence) and `120`+`120V` (State Itinerary Approval Workflow).
- [ ] **Owner checks Staging Auth settings:** Site URL & Redirect URLs include `https://staging.antharikshatrekkers.com/**` (PKCE callback) before testing Google OAuth / password reset.
- [ ] **Owner verifies DB campaign data:** Skandagiri status (`D-M28` 1 Jan 2027 suspension notice) and second phone `+91 91878 76375` (`D-M29`).
- [ ] **Owner decides `SEO-P1` (`D-M17`) & `SEO-P2` (`D-M19`)** (optional pre-deploy or immediate follow-up PR).
- [ ] **Owner confirms grievance email** in `src/config/complianceConfig.js:39`.
- [ ] **Owner triggers / approves Vercel Preview deployment** on `staging.antharikshatrekkers.com`.

---

## 3. Post-Staging Deployment Smoke Tests (Live Authenticated QA)

1. Load `/` (390×844 & 1440×900): verify Pan-India default, compact mobile `Contact us` FAB (`0` overlap with countdown / bottom nav), single popup per session, Cookie bar restored after dismiss, `0` console errors.
2. Open `/experiences/kudremukh` on 412px mobile throttling: confirm ONLY `ridge-peak-800.webp` downloads (no `1600w` double download), `Book Now` visible on first screen.
3. Open `/experiences/skandagiri` signed out: confirm `"Opening Soon"` disabled, zero `₹1,899`, zero `"Year-round"`, DB values do not re-enable booking.
4. Open `/tamil-nadu/itineraries/chennai-mahabalipuram-kanchipuram-heritage-circuit`: confirm `TENTATIVE` badge + exact owner provisional alert.
5. Sign in as **Customer** (Email + Google OAuth): verify session persists across refresh, `/my-bookings`, review submission/consent toggle, and logout.
6. Sign in as **Read-Only Auditor** (`read_only_auditor` / `viewer`): verify `AnnouncementManager`, `PlanningRequestsView`, `MessagesView`, `TamilNaduTourismView` publish/archive, and `ItineraryEditor` approval buttons are **disabled** AND direct REST mutations fail `403`/`42501`.
7. Sign in as **Super Admin (AAL2 MFA)**: test `RegionalFestivalPanel` DB save & reload (if SQL `119` applied), `ItineraryEditor` Trek approval (SQL `115`) & State Itinerary approval (if SQL `120` applied), and Review approval → public homepage + trek page visibility.
8. Check `/health.json` returns `200` with `Cache-Control: no-store`.

---

## 4. Rollback & Recovery Procedure

| Layer | Rollback Action | Notes |
| --- | --- | --- |
| **Vercel Frontend** | Vercel Dashboard → Deployments → Promote previous healthy Preview / Production deployment (instant atomic rollback). | Zero data loss. |
| **Git Branch** | Revert specific PR/commit cleanly via `git revert <sha>` (never force-push or rewrite shared history). | Preserves audit trail. |
| **SQL `119`** | Run `ROLLBACKS/119R_REGIONAL_FESTIVAL_ROLLBACK.sql` on Staging only. | Drops `site_regional_festivals` + 2 RPCs; built-in 42-festival registry continues working. |
| **SQL `120`** | Run `ROLLBACKS/120R_STATE_ITINERARY_APPROVAL_ROLLBACK.sql` on Staging only. | Drops `itineraries.itinerary_status` + RPC; public pages safely default back to provisional notice. |
| **SQL `113A`** | Run `ROLLBACKS/113AR_PHASE3B_FINANCE_OPS_ROLLBACK.sql` ONLY after encrypted Staging backup. | **Destructive** to finance/permit rows. |
| **Monitoring** | Check `/health.json`, Supabase Logs Explorer, Auth errors, and Vercel Runtime Logs post-deploy; re-verify `npm run quality:gate` on any hotfix. | Automated alerting pending external integration setup. |
