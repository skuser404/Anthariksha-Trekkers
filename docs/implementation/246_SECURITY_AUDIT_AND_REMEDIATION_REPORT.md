# 246 — Security Audit and Remediation Report

- **Date:** 2026-12-26 IST
- **Scope:** Frontend, Backend / Edge Functions, Auth/PKCE, RBAC, Infrastructure (`vercel.json`, headers, CSP, env hygiene), and npm dependency audit.
- **Method:** Safe local static analysis, `npm audit`, `scripts/scan_secrets.mjs`, `scripts/check_rpc_contracts.mjs`, `scripts/validate_sql.mjs`, and security test suites. **Zero secret values printed; zero intrusive testing against live Production.**

---

## 1. Security Findings Register

| ID | Finding | Severity | Evidence | Fix / Mitigation | Status |
| --- | --- | :---: | --- | --- | :---: |
| `SEC-DEP-01` | `react-router` (`6.0.0–7.18.2`): **High** polynomial ReDoS in `matchPath`/`matchRoutes` trailing-slash handling (`GHSA-x8j4-g9rr-8j87`); 3 Moderate advisories (backslash open redirect, SSR `deserializeErrors()` constructor injection — N/A in SPA, tab open redirect in `redirect()`). | **High** (Prod dep) | `npm audit --omit=dev` (26 Dec 2026) | Requires SemVer major upgrade to `react-router-dom@7.18.8`. Do **not** blindly run `npm audit fix --force` on release tree; schedule dedicated upgrade branch with full route regression. | **Open — Owner Approval** |
| `SEC-DEP-02` | `vite` (`<=6.4.5`): **Critical** network-exposed dev server RCE (`GHSA-p4f5-76q4-ffq7`) + Windows `launch-editor` advisories; `esbuild` (`<=0.24.2`) Moderate dev-server CORS read (`GHSA-67mh-4wv8-2f99`). | **Critical** (Dev-only) | `npm audit --json` (26 Dec 2026) | **Not shipped in Vercel browser bundle.** Mitigate immediately by running dev server strictly on `127.0.0.1` (never `--host 0.0.0.0`). Plan dedicated major upgrade to `vite@8.4.6` + `@vitejs/plugin-react` after Staging deploy. | **Open — Mitigated Locally / Owner Upgrade Plan** |
| `ADM-RBAC-03` | `AnnouncementManager.jsx` rendered `+ New`, `Publish`, `Edit`, `Delete` buttons without client-side `canMutate()` guards. | Low | Code inspection (26 Dec 2026) | **Fixed:** added scoped `canMutate('cms', 'create')`, `canMutate('cms', 'edit')`, `canMutate('cms', 'publish')` checks + read-only notice banner; DB RLS remains authoritative. | **Closed (Local)** |
| `ADM-RBAC-01` | `TamilNaduTourismView.jsx` gated `approve_tourism_content` buttons on `cms.edit` instead of `cms.publish`. | Medium | Report 243 | **Fixed:** aligned handler + all 4 buttons to `canMutate('cms', 'publish')` matching Step `23` `fn_can_publish_tourism_cms()`. | **Closed (Local)** |
| `ADM-RBAC-02` | `PlanningRequestsView.jsx` & `MessagesView.jsx` lacked scoped RBAC disable guards on status selects. | Low | Report 243 | **Fixed:** scoped `canMutate('bookings', 'update')`; verified zero raw zero-arg `canMutate()` calls across `src/admin/` via `test_phase2_tech_security.mjs`. | **Closed (Local)** |
| `AUTH-STG-01` | Staging Supabase Site URL / OAuth redirect config must be verified for `staging.antharikshatrekkers.com` (previously reported pointing at `localhost`). | Medium | Historical audit (external dashboard setting) | Code uses PKCE (`flowType: 'pkce'`, `detectSessionInUrl: false`, `authCallbackUrl(window.location.origin, ...)`). Owner must confirm Staging Auth Redirect URLs in Supabase Dashboard before live OAuth test. | **Pending Owner External Config** |
| `HDR-CSP-01` | `vercel.json` CSP uses `'unsafe-inline'` in `style-src` (required for Tailwind/Framer Motion inline styles). `script-src 'self'` has **no** `'unsafe-inline'` or `'unsafe-eval'`. | Low (Info) | `vercel.json` inspection | Strong baseline: `HSTS preload`, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `COOP: same-origin`, `CORP: same-origin`, `X-Content-Type-Options: nosniff`, `Permissions-Policy` locked, `object-src 'none'`, `form-action 'self' https://wa.me`. | **Accepted / Documented** |
| `EF-AUTH-01` | `payment-gateway` and `whatsapp-messaging` set `verify_jwt = false` in `supabase/config.toml`. | Info (By Design) | `supabase/config.toml` | Webhook endpoints cannot send Supabase JWTs; handlers verify customer tokens via `auth.getUser()` and webhooks via HMAC / `X-Hub-Signature-256` / dispatch token. Both remain OFF until feature flags + secrets are configured. `admin-secure-ops` enforces `verify_jwt = true`. | **Verified (Code)** |

---

## 2. Clean Static Verification Checks (Zero Findings)

| Check | Result |
| --- | :---: |
| `dangerouslySetInnerHTML` across `src/` & `supabase/functions/` | **`0`** |
| `.innerHTML =` assignments | **`0`** |
| `eval()` or `new Function()` calls | **`0`** |
| `target="_blank"` missing `noopener` | **`0`** |
| `.map` source maps shipped in `dist/` | **`0`** |
| Edge Function wildcard CORS (`Access-Control-Allow-Origin: *`) | **`0`** |
| `.env*` secrets committed (checked keys only, zero values printed) | Clean (verified by `scan:secrets`) |
| Environment mix-up guard (`src/lib/supabase.js` + `scripts/envGuard.mjs`) | **Active** — Staging builds abort/refuse Production project ref |
| Client Auth configuration (`src/lib/supabase.js`) | `persistSession: true`, `autoRefreshToken: true`, `flowType: 'pkce'`, `storageKey: 'anth-auth'` |
| Client auth provider probe (`src/lib/auth.js`) | Queries `/auth/v1/settings` with `AbortController` 6s timeout & 3 retries; never forces Google button on when disabled |
| Customer consent / privacy logs (`src/lib/consent.js`) | Cookie banner restores non-destructively after promo modals; never auto-accepts |

---

## 3. Honest Limitations & Unverified Live Checks

- Live authenticated RLS penetration tests (anon vs customer vs editor vs super_admin direct REST calls), live Razorpay HMAC webhook replay tests, and live Google OAuth end-to-end tests **cannot** be run without deployed Staging + authorized test accounts. They remain **UNVERIFIED (Live Staging)** and must execute during Staging QA.
- **No known critical/high source-code vulnerability exists in application code.** However, `SEC-DEP-01` (High, `react-router`) and `SEC-DEP-02` (Critical dev-only, `vite`) remain open until scheduled SemVer-major dependency upgrade PRs are approved and tested.
