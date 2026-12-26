# 209 — Phase 15 Blockers & Owner Actions

- **Date:** `2026-12-25`
- **All items below require external account access, secrets, credentials, or explicit owner approval.**

## 1. Critical Blockers (Preventing Staging Closure & Production GO)

| # | Blocker | Environment | Exact Owner Action |
|---|---|---|---|
| **B1** | **Zero managed backups / PITR (`backups: []`, `pitr_enabled: false`)** | Staging & Production | Confirm manual logical backup/export OR upgrade Supabase plan (Pro + PITR for Production). Give explicit written approval before executing Staging `104 → 116`. |
| **B2** | **Staging SQL `104 → 116` pending** (`104` adds server-side 5-photo cap & fixes `10..600` body CHECK; `112` enforces AAL2 MFA; `114` marks `skandagiri` Coming Soon; `115` adds announcements/itinerary status; `116` patched for `publication_status`) | Staging (`uygidabjpzbcmmgwnrku`) | After B1, approve sequential execution `104 → 105 → (skip 106) → 107 → 108 → 109 → 110 → 111 → 112 → 113 → 114 → 115 → 116` + `*V` + `P11_DATABASE_CLEANUP_AUDIT_READ_ONLY.sql`. |
| **B3** | **Zero app-level Edge secrets configured** on either project | Staging & Production | Set `BACKUP_ENCRYPTION_KEY`, `ALLOWED_ORIGINS`, `SMTP_SECRET`, `APPROVED_SMTP_HOSTS` via `supabase secrets set --remote=uygidabjpzbcmmgwnrku ...` before redeploying `admin-secure-ops`. Set sandbox Razorpay/WhatsApp secrets before deploying `payment-gateway` / `whatsapp-messaging`. |
| **B4** | **Auth Redirect URL Allow-List unverified** (not visible via public `/auth/v1/settings`) | Staging (`uygidabjpzbcmmgwnrku`) | In Supabase Dashboard → Auth → URL Configuration, confirm exact allowed redirects: `http://localhost:5173/login`, `http://localhost:5173/control-room`, `https://staging.antharikshatrekkers.com/login`, and `https://*.vercel.app/login`. |
| **B5** | **Live authenticated Staging E2E not yet run** | Staging | After B2–B4, run real test-account E2E: review (0–5 photos, reject 6th, approve, homepage + trek sync), group photo (batch mandatory, publish, homepage + `/about#group-photos`), announcement expiry, alerts, and admin MFA challenge. |
| **B6** | **`react-router` (`high`) & `vite` (`critical` dev-only) SemVer-major vulnerabilities** | Repo | Create isolated branch `chore/deps-vite8-rr7`, upgrade `react-router-dom@7.18.8` + `vite@8.4.6`, re-run `npm audit`, `quality:gate`, route & responsive sweeps. |
| **B7** | **Production schema parity & shared-DB risk** (`61` Staging-only tables missing on Prod; `REVIEW_ROLLOUT/01` **already installed** as `prod-review-103`) | Production (`nyeuhreixmpajemmhhwb`) | Do **not** re-run `REVIEW_ROLLOUT/01`. Decide whether to apply optional `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql` and approve a minimal additive Prod rollout package (`110`, `114`, `115`) **after** Staging passes and backups/PITR are enabled. |

## 2. Operational Follow-Ups (Non-Blocking for Staging, Recommended Before Prod Launch)
1. Configure an external scheduled cron / GitHub Action running `scripts/health_probe.mjs --base https://antharikshatrekkers.com --supabase-url https://nyeuhreixmpajemmhhwb.supabase.co --check-headers --strict --json`.
2. Configure automated encrypted offsite backups for private Storage buckets (`review-photos`, `group-pictures`, `booking-documents`, `ops-evidence`).
3. Execute and record a live isolated non-production restore drill timestamp in `backup_policies.last_restore_tested_at`.
4. Maintain `public` / `main` branch protection rules requiring CI green + PR approval.
5. Verify Google OAuth redirect URIs inside Google Cloud Console match Supabase Auth callback URL.
