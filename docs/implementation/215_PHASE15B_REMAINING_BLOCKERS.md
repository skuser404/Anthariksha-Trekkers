# 215 — Phase 15B-1 Remaining Blockers & Approval Gate

- **Date:** `2026-12-25`
- **Decision:** **`STOPPED AFTER PREFLIGHT — AWAITING EXPLICIT OWNER APPROVAL FOR PHASE 15B-2`**

## 1. Is Staging Safe to Execute (`104 → 116`, Excl. `106`)?
- **SQL & Schema Safety:** **YES** — all 12 scripts (`104, 105, 107–116`) are transactional (`BEGIN`/`COMMIT`), carry the 7-marker Production abort gate, have matching `*V`/`*R` files, contain zero `DROP TABLE` / `DROP COLUMN` / `TRUNCATE` statements, and Step `116` is now patched for `publication_status`.
- **MFA Safety (Step `112`):** **YES** — Staging's sole `super_admin` already has 1 verified `totp` factor enrolled (`no lockout risk`).
- **Backup / Recovery Gate:** **`BLOCKED`** — `supabase backups list --remote=uygidabjpzbcmmgwnrku` returned `backups: []`, `pitr_enabled: false`.

## 2. Exact Blockers Before Phase 15B-2 Execution

| # | Blocker | Action Needed from Owner |
|---|---|---|
| **1** | **Staging backup unverified (`backups: []`, `pitr_enabled: false`)** | Take a manual snapshot/export of `uygidabjpzbcmmgwnrku` OR explicitly authorize executing `104 → 116` (excl. `106`) on non-production Staging without managed PITR. |
| **2** | **Explicit approval for Phase 15B-2 Staging SQL execution** | Reply confirming approval to run `104 → 105 → 107 → 108 → 109 → 110 → 111 → 112 → 113 → 114 → 115 → 116` (each followed immediately by verification) on `uygidabjpzbcmmgwnrku` only. |
| **3** | **Live Staging `submit_open_trek_review` security gap** | Resolved automatically as soon as **Step `104`** executes (enforces 5-photo cap, `reviews/<uid>/` path regex, scoped idempotency, safe casts, drops `10..600` body CHECK). |
| **4** | **Edge Function app-level secrets absent (`0` set)** | Set `BACKUP_ENCRYPTION_KEY`, `ALLOWED_ORIGINS`, `ADMIN_SITE_URL`, `PUBLIC_SITE_URL`, `SMTP_SECRET`, `APPROVED_SMTP_HOSTS` (plus optional sandbox Razorpay/WhatsApp keys) before deploying Edge Functions. |
| **5** | **Staging Auth Redirect URL allow-list unverified** | Confirm dashboard redirects for `http://localhost:5173/login`, `/control-room`, `https://staging.antharikshatrekkers.com/login`, and `https://*.vercel.app/login`. |
| **6** | **Separate Phase 17 Prerequisite (Lazy Roots URL)** | Before starting Phase 17 partner research, confirm the **exact official website URL of Lazy Roots** (will not guess!) and confirm report numbering (`216+` or dedicated folder, since Phase 15B-1 used `211`–`215`). |
