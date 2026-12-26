# Testing Strategy & Quality Gate — Anthariksha Trekkers

**Last Updated:** 25 Dec 2026 (Phase 2)

---

## 1. Local & CI Quality Gate

Run after building `dist/` (`$env:SITEMAP_OFFLINE='1'; npm.cmd run build:staging`):

```powershell
npm.cmd run quality:gate
```

`scripts/quality_gate.mjs` executes:
1. **Secret Scan (`scripts/scan_secrets.mjs`):** Verifies `0` blocking credentials/keys across source + `dist/`.
2. **SQL Static Validation (`scripts/validate_sql.mjs`):** Validates baseline migration SQL syntax. *(Note: `@libpg-query/parser` is not in repo `package.json`; Steps `105`–`112R` are additionally parsed via PG 17.8 WASM outside repo deps.)*
3. **RPC Contract Check (`scripts/check_rpc_contracts.mjs`):** Verifies every frontend/Edge RPC call maps to a SQL definition (`122` unique RPCs, `415` SQL defs, `0` missing).
4. **Platform Hygiene Audit (`scripts/audit_platform_health.mjs`):** Checks `dangerousSinks`, `legacyVercelRefs`, `bareNoreferrer`, media payload, and SQL inventory.
5. **All `scripts/test_*.mjs` suites (`SEO_CHECK_DIST=1`):** Runs every test script in `scripts/` (including `test_phase1_booking_ops.mjs`, `test_phase2_tech_security.mjs`, and `test_seo_42.mjs dist`). Zero silent failures; exits `1` on any failure.

`.github/workflows/ci.yml` runs `build:staging` followed by `npm run quality:gate` on pushes/PRs to `main` and `release/**` (plus `workflow_dispatch`). `npm audit --audit-level=high` runs as non-blocking until the approved `SEC-O10` major upgrade PR lands.

---

## 2. Test Layers & Current Coverage

| Layer | Tools / Scripts | Current Scope | Known Gaps |
|---|---|---|---|
| **Unit & Contract** | `scripts/test_*.mjs` (Node built-in `assert/strict`) | Booking rules, transport pricing, coupons, auth redirects, RBAC (`20/20`), `SEC-O2`/`SEC-O8`, logger redaction, Edge CORS/correlation IDs, SEO/sitemap | Frontend has no `tsconfig.json` / ESLint config yet; no React Testing Library component mount tests. |
| **Database Simulation** | PGlite (PostgreSQL 17 WASM) + `@libpg-query/parser` PG 17.8 | `105_` **N-5** (`8/8`), `112_` lifecycle/MFA/late-capture/idempotency/single-use token (`13/13`), PG 17.8 AST + PL/pgSQL parse | Simulations use minimal synthetic schemas; live hosted Staging PG verification required before Production. |
| **Browser E2E (Local)** | Playwright/Chrome against built `dist/` | `25/25` trek pages, `4/4` unknown slugs, SEO 42 `8/8` (`noindex`/canonical/404), responsive zoom/sticky CTA (`12/12`) | Local offline bundle only (Supabase fetch mocked/blocked). |
| **Hosted Integration** | Manual / Staging acceptance | Pending owner approval & Staging PITR | Live Razorpay test-mode webhook replay, live multi-role RLS/storage isolation, concurrent double-submit stress tests, real CrUX field CWV. |

---

## 3. Rules for New Tests
- Use synthetic non-PII fixtures only (never real customer emails, phones, tokens, or payment refs).
- Never weaken assertions, swallow errors, or skip failing tests silently to make CI green.
- Every bug fix or security remediation adds a targeted assertion in `scripts/test_*.mjs`.
