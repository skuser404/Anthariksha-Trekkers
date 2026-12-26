# 17 — Technical Risk Register

**Date:** 2026-12-22 · **Scoring:** Impact × Likelihood (Residual risk after local fixes, before hosted deploys)

| ID | Category | Risk | Severity | Current Status | Mitigation / Owner Action |
| --- | --- | --- | :---: | --- | --- |
| **TR-01** | Production Outage | Live `/review` broken (`PGRST202`/`PGRST205` — frontend ahead of DB) | **CRITICAL** | **OPEN** | Decisions A–G + `00S` snapshot + `01_PROD` → `01V` |
| **TR-02** | Shared DB Blast Radius | Production `nyeuhreixmpajemmhhwb` co-hosts 7 other-app tables | **HIGH** | **MITIGATED (process)** | Staging identity gates + explicit table scoping + co-hosted coordination before PITR |
| **TR-03** | Dependency CVEs | `vite` Critical (`GHSA-p4f5-76q4-ffq7`), `react-router` High (`GHSA-x8j4-g9rr-8j87`), `esbuild` Mod | **HIGH** | **OPEN** | Controlled major-upgrade branches + Playwright route QA |
| **TR-04** | Undeployed Security Fixes | Local fixes in `admin-secure-ops`, `payment-gateway`, `whatsapp-messaging`, `src/`, SQL `105`/`106` not yet live | **HIGH** | **OPEN (staged locally)** | Staging SQL `104`–`106` + Edge deploy + Vercel Preview QA → Prod |
| **TR-05** | Backup / DR Gap | `27/145` tables in Edge backup, SHA-256 KDF, zero automated `pg_dump`, `restorable_verified: false` | **HIGH** | **OPEN** | Automated off-site `pg_dump` + HKDF + isolated restore drill |
| **TR-06** | Observability Blindness | Zero Sentry/APM/uptime alerts (let TR-01 go unnoticed) | **HIGH** | **OPEN** | Approve free-tier uptime probe + PII-scrubbed Sentry |
| **TR-07** | Schema Drift | `53` Staging-only RPCs, `5` missing admin RPCs, `supabase/migrations/` incomplete | **HIGH** | **OPEN** | Canonical migration consolidation + incremental Prod port |
| **TR-08** | QA Coverage Gap | No Playwright E2E, no live Staging multi-account/concurrency tests, `validate:sql` skips, `U-1` fails | **MEDIUM–HIGH** | **OPEN** | Approve `@libpg-query/parser`, ESLint, `deno check`, `@playwright/test` |
| **TR-09** | Abuse / Rate Limiting | Per-isolate Edge maps; zero DB IP rate limits / WAF / Turnstile on anonymous RPCs | **MEDIUM–HIGH** | **OPEN** | Migrate Edge limits to `consume_rate_limit` + WAF rules |
| **TR-10** | Media & Bundle Weight | `164.39 MB` in `public/` (`17` spaced names); `index` `814.7 KiB` | **MEDIUM** | **OPEN** | Offload `.mp4` to CDN/Storage; compress images; split festival engine |
| **TR-11** | Legal Draft Status | `complianceConfig.js` has `approvedForPublication: false` placeholders | **MEDIUM** | **OPEN** | Owner + qualified legal counsel confirmation |
| **TR-12** | Auth Hardening Backlog | Shared `localStorage` auth key, Trek Lead MFA undecided, `SessionProvider` missing | **MEDIUM** | **OPEN** | Owner decision + dedicated auth refactor release |
| **TR-13** | SSRF Allowlist Opt-In | `ENFORCE_SMTP_ALLOWLIST` defaults off until `APPROVED_SMTP_HOSTS` configured | **MEDIUM** | **MITIGATED (opt-in)** | Set `APPROVED_SMTP_HOSTS` & enable flag before live SMTP |
| **TR-14** | Token in URL Query | Trek Lead plan link includes `token=` in query string | **LOW–MEDIUM** | **OPEN** | Move token to POST/hash fragment |
| **TR-15** | Error Hygiene Debt | Remaining `rawErrMessageSites` (`230` regex hits) & `select('*')` in `customer.js` | **LOW–MEDIUM** | **OPEN** | Incremental sweep using `sanitizeUserErrorMessage()` |
| **TR-16** | Repo Hygiene | Legacy Netlify files, `Footer.jsx`, colliding docs, nested `node_modules`, gitignored screenshots | **LOW** | **OPEN** | Clean after owner confirmation |
