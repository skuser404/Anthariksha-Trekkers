# 290 — Final Security and Reliability Report

- **Date / Time (IST):** 2026-12-26 20:52 IST
- **Scope:** Dependency security, static security scans, RBAC/SQL safety, licensing/copyright risk, runtime error/console checks, and reliability posture.

---

## 1. Dependency Audit (`npm audit` — Verified Post-Upgrade)

| Scope | Info | Low | Moderate | High | Critical | Total |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Full tree (`npm audit --json`)** | `0` | `0` | `0` | `0` | `0` | **`0`** |
| **Production only (`--omit=dev`)** | `0` | `0` | `0` | `0` | `0` | **`0`** |

- All `14` previously reported GHSA advisories (including `react-router` ReDoS, `vite` dev-server & `launch-editor`/`server.fs.deny`, and `esbuild` CORS) are closed via `react-router-dom@7.18.8` (`react-router@7.18.8`), `vite@6.4.6`, and `esbuild@0.25.12` (retaining `@vitejs/plugin-react@4.7.0`).
- **Node Runtime Requirement:** Confirm Vercel project build uses Node `20.x` or `22.x` (`react-router@7.18.8` requires Node `20+`).

---

## 2. Automated Security & Secret Scans (`quality:gate` 72/72)

| Check | Result | Notes |
| --- | :---: | --- |
| `scan:secrets` | **PASS** | `0` blocking secrets across repository |
| `test_security.mjs` | **PASS** | CSP, security headers, sanitization |
| `test_security_mascot_seasonal_protection.mjs` | **PASS** | Safe local media whitelist & seasonal guards |
| `test_security_remediation_sprint.mjs` | **PASS** | Hardening regressions green |
| `test_sqli_and_rls.mjs` | **PASS** | Static SQL injection / RLS contract checks |
| `test_iam.mjs` | **PASS** | Scoped RBAC & fail-closed admin guards |
| `test_contact_and_skandagiri_lock.mjs` | **PASS** | Frontend + admin Skandagiri lock (incl. `esbuild`-bundled `validateLifecycleChange`) |
| `validate:sql` + `check_rpc_contracts` | **PASS** | Local SQL syntax & RPC contract parity |
| Headless Edge Console / Runtime Exceptions | **PASS** | `consoleErrors: []`, `exceptions: []` on all **12/12** route×viewport checks |
| `git diff --check` | **PASS** | Exit `0` (CRLF warnings only; zero whitespace errors) |

---

## 3. SQL Isolation & Production Protection Controls
- **Staging mutating & rollback scripts** (`02`, `03`, `04`, `06`, `114`, `119`, `119R`, `120R`) carry the **7-marker Production abort guard** (`if v_prod_cnt > 0 then raise exception`).
- **Separate Production package** (`docs/production-execution-package/`) is explicitly labelled **`NOT APPROVED FOR EXECUTION`** and carries the **inverse** 7-marker guard (`if v_prod_cnt = 0 then raise exception`), protecting shared Production DB `nyeuhreixmpajemmhhwb`.
- **Zero prohibited credentials in Git:** Verified programmatically (`badInListed: []`, `badInUntr: []`, `badInMod: []`).

---

## 4. Open Security, Copyright & Reliability Items

| Severity | Item | Detail / Owner Action |
| :---: | --- | --- |
| **HIGH (License/Legal)** | `HomepageSections.jsx:274` (`InternationalAdventures` — "Beyond the Ghats") | Passes `destinationPhoto(p.id)?.src` (Wikimedia Commons CC BY assets) into `FeaturedDestinationCard` **without visible `<PhotoCredit>` attribution**. Either replace with Anthariksha-owned imagery/typographic cards (matching `DestinationExplorerCards.jsx`) or restore CC BY attribution before public launch. |
| **HIGH (Live)** | Hosted Staging RLS / `aal2` MFA / RPC `22023` probes | Automated tests passed locally; live JWT escalation, `aal2` MFA enforcement, and direct Skandagiri RPC `22023` rejection require live Staging execution after SQL `02`/`04`/`114` + deploy. |
| **HIGH (Live)** | Staging Auth Redirect URLs & OAuth | Configure `staging.antharikshatrekkers.com` + Vercel Preview URLs in Supabase Staging Auth before testing Google OAuth & password reset. |
| **MEDIUM (Ops)** | Payment sandbox & webhook | Razorpay HMAC code passes locally; no live sandbox keys or webhook end-to-end run performed. |
| **MEDIUM (Ops)** | Backup/PITR & Monitoring | External uptime monitor is not yet configured; hosted Staging/Prod backup restore drill must be verified before any Production write. |
| **LOW (Static)** | `complianceConfig.js:25-39` | Replace placeholder grievance officer / legal contact fields with owner-approved production details. |
| **LOW (External)** | `EH-06` (`160` Wikimedia OG images) & `EH-18` (`http://www` redirect) | Track for post-Staging branding/Vercel domain hardening. |
