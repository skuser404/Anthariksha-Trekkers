# Staging Project Identity Verification Report — Anthariksha Trekkers

**Verification Date:** 2026-11-26  
**Status:** Verified Read-Only (`STOP GATE ACTIVE` — awaiting explicit owner approval before editing environment files or executing migrations)  
**Unrelated Project (`flvnsahhclwqkonvmplu`):** Excluded and not accessed  

---

## 1. Verified Live Staging Project Identity (Supabase MCP Ground Truth)

Verified directly via Supabase MCP read-only calls (`list_projects`, `list_organizations`, `get_project`, and `get_project_url`):

| Field | Verified Value |
|---|---|
| **Actual Project Name** | `Anthariksha Trekkers Staging` |
| **Exact Project Reference (`id` / `ref`)** | `uygidabjpzbcmmgwnrku` (*note double **`mm`**, NOT `mn`*) |
| **Project URL (`get_project_url`)** | `https://uygidabjpzbcmmgwnrku.supabase.co` |
| **Organization** | `Anthariksha Trekkers` (`id` / `slug`: `ijktcjjmsiffrciekiha`) |
| **Region** | `ap-southeast-2` |
| **Database Host & Engine** | `db.uygidabjpzbcmmgwnrku.supabase.co` — Postgres `17.12.0.002` (`release_channel: ga`) |
| **Project Status** | `ACTIVE_HEALTHY` (created `2026-11-26T15:36:49.962264Z`) |
| **Sibling Production Project in Same Organization (`Untouched`)** | `nyeuhreixmpajemmhhwb` (`Anthariksha Trekkers's Project`, `ap-southeast-2`, Postgres `17.11.0.003`) |

> **Discrepancy Resolved:** Neither assumption blindly won — live Supabase MCP project listing proves **`uygidabjpzbcmmgwnrku`** (`...mm...`) is the real Staging project, whereas **`uygidabjpzbcmngwnrku`** (`...mn...`) does not exist in the organization and fails DNS resolution (`ENOTFOUND`).

---

## 2. Publishable Key Ownership Verification (No Secret Values Printed)

Without exposing any key or credential material:

- `.env.staging.local` defines `VITE_SUPABASE_ANON_KEY` in modern Supabase `sb_publishable_*` format with length `46` characters.
- `get_publishable_keys` on `uygidabjpzbcmmgwnrku` reports an active `default` publishable key matching that exact `sb_publishable_*` format and `46`-character length.
- Live HTTP probes against both hostnames using the in-memory `VITE_SUPABASE_ANON_KEY` from `.env.staging.local` returned:
  - `https://uygidabjpzbcmngwnrku.supabase.co/auth/v1/settings` -> **`ENOTFOUND`** (nonexistent host).
  - `https://uygidabjpzbcmmgwnrku.supabase.co/auth/v1/settings` -> **`HTTP 200`** (`external.email: true`, `external.google: true`), whereas an invalid key probe (`HTTP 401`) and missing key (`HTTP 401`) were rejected.
  - `https://uygidabjpzbcmmgwnrku.supabase.co/rest/v1/rpc/nonexistent_probe` -> **`HTTP 404` (`PGRST202`)** (gateway accepted key and forwarded to PostgREST), whereas an invalid key probe was rejected with **`HTTP 401` (`Invalid API key`)**.

**Conclusion:** **Yes** — the publishable key stored in `.env.staging.local` **belongs to the verified Staging project `uygidabjpzbcmmgwnrku`** (`Anthariksha Trekkers Staging`). Only the `VITE_SUPABASE_URL` hostname in `.env.staging.local` has a single-character `mn` vs `mm` typo.

---

## 3. Comparison Against Existing Environment Configuration & Repository References

| File / Artifact | Current Staging Value / Finding | Match vs Verified Ref (`uygidabjpzbcmmgwnrku`) | Notes |
|---|---|---|---|
| `.env.staging.local` *(gitignored via `.gitignore:12`)* | `VITE_APP_ENV=staging`<br>`VITE_SUPABASE_URL=https://uygidabjpzbcmngwnrku.supabase.co`<br>`VITE_SUPABASE_ANON_KEY=<46-char sb_publishable key>`<br>`VITE_GOOGLE_AUTH_ENABLED=true`<br>`VITE_PLATFORM_PROVIDER=supabase`<br>`VITE_EXPECTED_SUPABASE_REF`: *not set* | **MISMATCH (`URL` typo)** / **KEY VALID** | URL uses `...mn...` (`ENOTFOUND`), while the publishable key authenticates against `...mm...` (`uygidabjpzbcmmgwnrku`). |
| `.env.staging.example` *(tracked)* | Uses neutral placeholders (`https://YOUR-STAGING-PROJECT-REF.supabase.co`, `sb_publishable_YOUR_STAGING_KEY_HERE`) and lacks `VITE_EXPECTED_SUPABASE_REF`. | **Safe template (no wrong ref)** | Optionally document `VITE_EXPECTED_SUPABASE_REF` so single-char typos are caught by `scripts/envGuard.mjs:91`. |
| `.env.production.example` *(tracked)* | Targets `nyeuhreixmpajemmhhwb` (`VITE_APP_ENV=production`). | **Verified separate** | Contains no staging project ref. |
| `.env.example` *(tracked)* | Generic placeholder template (`YOUR-PROJECT-REF`). | **Safe template** | Contains no staging project ref. |
| `.env.local` *(gitignored)* | Targets `https://nyeuhreixmpajemmhhwb.supabase.co` with a 46-char key. | **Production ref in local dev file** | Does not contain any staging ref; separate from staging (`vite --mode staging` overrides via `.env.staging.local`, though keeping prod URL out of `.env.local` is recommended outside this task). |
| `scripts/envGuard.mjs` (`lines 55-142`) | Enforces `VITE_EXPECTED_SUPABASE_REF` when set (`line 91`), blocks `nyeuhreixmpajemmhhwb` (`PRODUCTION_SUPABASE_REF`) and `flvnsahhclwqkonvmplu` (`BLOCKED_UNRELATED_REFS`). | **Working as designed** | Because `.env.staging.local` omitted `VITE_EXPECTED_SUPABASE_REF`, the 1-character typo `uygidabjpzbcmngwnrku` was not caught at build guard check time. |
| `package.json` (`lines 8, 10-11`) & `vite.config.js` | `dev:staging` (`vite --mode staging`), `build:staging` (`vite build --mode staging`), `build:production` (`vite build --mode production`). | **Clean** | Zero hardcoded staging project references. |
| `supabase/` (`SETUP_ALL.sql`, `UPGRADE_PLATFORM.sql`, `migrations/*.sql`, `functions/*`) | Header comments in Stages 3–6 mention `nyeuhreixmpajemmhhwb` only; `config.toml` has no linked project ref. | **Clean** | Zero hardcoded staging refs (`uygidabjpz*`) anywhere in SQL or Edge code. |
| `docs/enterprise/` (`23`, `24`, `25`) | Already identified `uygidabjpzbcmmgwnrku` as live Staging and `uygidabjpzbcmngwnrku` as the typo ref. | **Consistent** | Earlier reports `18` and `20` reference `VITE_EXPECTED_SUPABASE_REF` / `VITE_STAGING_SUPABASE_REF` guard variables generically. |

---

## 4. Exact Files Requiring Correction (Pending Owner Approval)

1. **`E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers\.env.staging.local`** *(Required)*
   - Replace `VITE_SUPABASE_URL=https://uygidabjpzbcmngwnrku.supabase.co` with:
     `VITE_SUPABASE_URL=https://uygidabjpzbcmmgwnrku.supabase.co`
   - Add:
     `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku`
   - Keep existing `VITE_SUPABASE_ANON_KEY`, `VITE_APP_ENV=staging`, `VITE_GOOGLE_AUTH_ENABLED=true`, and `VITE_PLATFORM_PROVIDER=supabase` intact.
2. **`E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers\.env.staging.example`** *(Optional hardening)*
   - Add `# VITE_EXPECTED_SUPABASE_REF=YOUR-STAGING-PROJECT-REF` (or `VITE_EXPECTED_SUPABASE_REF=...`) so future Staging setups bind `envGuard.mjs` explicitly against single-character URL typos.
3. **`E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers\scripts/envGuard.mjs` / `scripts/test_p0_remediation.mjs`** *(Optional hardening, no broken logic today)*
   - No defect in `envGuard.mjs` — once `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku` is present in `.env.staging.local`, `scripts/envGuard.mjs:91` automatically rejects any `VITE_SUPABASE_URL` mismatch (`uygidabjpzbcmngwnrku` or any other ref).

---

## 5. Stop Gate — Actions Awaiting Explicit Owner Approval

Per audit rules, **no environment files were modified and no SQL/deployments were executed**:
1. Approve updating `.env.staging.local` (`VITE_SUPABASE_URL=https://uygidabjpzbcmmgwnrku.supabase.co` + `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku`), optionally adding `VITE_EXPECTED_SUPABASE_REF` guidance to `.env.staging.example`, and then running `npm run build:staging`.
2. Approve executing the validated Staging SQL sequence (`SETUP_ALL.sql` -> `UPGRADE_PLATFORM.sql` -> `Stages 3–6`) against `uygidabjpzbcmmgwnrku`.
