# Diagnostic Page Environment Isolation Report — Anthariksha Trekkers

**Verification Date:** 2026-11-27  
**Target Staging Reference:** `uygidabjpzbcmmgwnrku` (`https://uygidabjpzbcmmgwnrku.supabase.co`)  
**Production Reference (`Protected / Isolated`):** `nyeuhreixmpajemmhhwb`  
**Boundaries Enforced:** Zero SQL executed, zero Supabase remote changes, zero Edge deployments, zero secret rotations, zero Git commits/pushes or Vercel deployments, zero weakening of `scripts/envGuard.mjs`, and zero authentication/RLS/database changes.

---

## 1. Usage Determination & Hardcoded Credential Audit (`public/diag.html`)

- **Was `public/diag.html` actively used?** **No — obsolete.**
  - Repo-wide scan confirmed **zero** imports, routes, navigation links, Admin links, build scripts, or Edge scripts reference `diag.html` (beyond historical assessment notes in `docs/01-repository-assessment.md:97`, which already recommended removing it, and `docs/enterprise/33_STAGING_ENVIRONMENT_CORRECTION_AND_BUILD.md`).
  - Live runtime health and DB readiness checks already live inside the authenticated application (`platformClient.healthCheck()`, `inspect_database_readiness()`, and `CloudAndBackupView.jsx`).
- **Hardcoded Production URL & Key Identified in Removed `public/diag.html`:**
  - `public/diag.html:31`: `var URL_ = 'https://nyeuhreixmpajemmhhwb.supabase.co';`
  - `public/diag.html:32`: `var KEY = 'sb_publishable_<REDACTED>';` *(Production Supabase publishable key)*
  - Used in unauthenticated/session browser probes at lines `63` (`/auth/v1/health`), `69` (`/rest/v1/treks`), `94` (`/rest/v1/profiles`), and `106` (WebSocket URL query string).
  - Because Vite copies `public/*` verbatim into `dist/*`, every build (`staging` and `production`) previously emitted `dist/diag.html` containing the hardcoded Production URL and Production publishable key.

---

## 2. Changes Applied

1. **Removed `public/diag.html`:** Deleted the obsolete static diagnostic page so neither Staging nor Production `dist/` bundles emit `/diag.html` or embed hardcoded Production endpoints/keys.
2. **Added Static Asset Regression Check ([scripts/test_p0_remediation.mjs](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_p0_remediation.mjs#L490-L497)):** Verified `public/diag.html` cannot silently return and no HTML file under `public/` embeds `supabase.co`, `sb_publishable_`, or `service_role`.

*`scripts/envGuard.mjs`, `vite.config.js`, `.env.staging.local`, `.env.production.example`, auth flows, RLS policies, and SQL migrations were not weakened or modified.*

---

## 3. Build, Test, and Full `dist/` Audit Results

| Verification Check | Result | Observed Evidence |
|---|---|---|
| `npm run test:p0` (`node scripts/test_p0_remediation.mjs`) | **PASS (`17 / 17`)** | All `17` tests passed, including the new static `public/` asset hygiene guard. |
| `npm run build:staging` (`vite build --mode staging`) | **PASS (`22.08s`)** | `1993` modules transformed; `130` files emitted into `dist/` (non-fatal notice: `Browserslist: browsers data (caniuse-lite) is 6 months old`). |
| `dist/diag.html` presence | **PASS (`false`)** | Removed from `dist/`. |
| Source maps (`*.map` in `dist/`) | **PASS (`0` files)** | `mapFileCount = 0` (`vite.config.js:13` keeps `sourcemap: false`). |
| Publishable keys in `dist/` | **PASS (Staging key only)** | All `3` `sb_publishable_*` matches across `dist/assets/AdminRouter-pBkMVo38.js` and `dist/assets/index-Hk8O5K0o.js` match SHA-256 prefix `8b9c1ed425c2` (from `.env.staging.local`). **Zero** Production publishable keys exist in `dist/`. |
| Secrets / tokens in `dist/` | **PASS (`0` hits)** | Zero JWT `anon`/`service_role` tokens, zero `service_role` strings, and zero Postgres URIs anywhere in `dist/`. |
| Unrelated / typo project refs in `dist/` | **PASS (`0` hits)** | Zero matches for `flvnsahhclwqkonvmplu` or `uygidabjpzbcmngwnrku`. |

---

## 4. Remaining `nyeuhreixmpajemmhhwb` Occurrences in `dist/` (Classified)

Scanning all `130` files in `dist/` found **`2`** remaining occurrences of `nyeuhreixmpajemmhhwb`, both inside `dist/assets/index-Hk8O5K0o.js`:

| Source Location | Bundle Location | Exact Classification | Purpose / Behavior |
|---|---|---|---|
| `src/services/platform/contracts.js:19` | `dist/assets/index-Hk8O5K0o.js` | **Informational only** *(non-runtime)* | Static provider catalog note: `"Currently active provider for project nyeuhreixmpajemmhhwb (Free tier)."` Displayed as descriptive Admin Cloud UI metadata; never used as an API URL or credential. |
| `src/config/complianceConfig.js:56` | `dist/assets/index-Hk8O5K0o.js` | **Informational only** *(non-runtime)* | Static Supabase DPA subprocessor description: `"Hosted cloud region (exact AWS region on project nyeuhreixmpajemmhhwb to be verified in Supabase Dashboard)"`. Displayed on legal/privacy documentation UI; never used for network calls or auth. |

**Runtime Production Endpoints in `dist/`:** **`0`**.  
**Production Publishable Keys in `dist/`:** **`0`**.

---

## 5. Gate Status

Verification complete. Staging build artifact isolation is verified cleanly with **zero** remaining Production URLs or publishable keys in executable/diagnostic endpoints. Stopping here per boundaries.
