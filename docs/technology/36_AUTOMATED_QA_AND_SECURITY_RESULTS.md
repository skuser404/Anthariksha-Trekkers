# 36 — Automated QA & Security Results (Phase 2)

**Date:** 2026-12-23 · **Node:** `v26.15.0` · **Unavailable locally:** `deno`, `eslint`, `tsc` (documented honestly; no unapproved packages added to protected `package.json`).

## 1. Results by Verification Layer

| Layer | Check / Suite | Result | Details |
|---|---|---:|---|
| **Static Analysis** | `scripts/check_rpc_contracts.mjs` (upgraded) | **PASS (`exit 0`)** | `331` code files, `305` SQL files, **`119` unique RPCs called**, `408` SQL fns, `105` Prod, **`63` Staging-only**, `0` missing |
| **Static Analysis** | `scripts/audit_platform_health.mjs` | **PASS (`exit 0`)** | `0` dangerous DOM sinks, `0` legacy vercel refs, `1` bare `rel="noreferrer"` (in protected `ReviewModerationView.jsx:879`), `148` direct `.from`, `36` direct `.rpc`, `232` raw `err?.message` |
| **Static Analysis** | `git diff --check` | **PASS (`exit 0`)** | Zero whitespace / conflict marker errors |
| **Static Analysis** | `@libpg-query/parser@17.8.0` (SQL `109`/`109V`/`109R`) | **PASS (3/3)** | `109`: 13 stmts, `109V`: 1 stmt, `109R`: 11 stmts |
| **Static Analysis** | `npm.cmd run scan:secrets` | **PASS (`exit 0`)** | Only expected `INFO` `supabase_publishable_key` (prior itinerary run; re-verify pre-release) |
| **Unit / Hardening** | `scripts/test_phase2_hardening.mjs` (new) | **PASS (13/13)** | Covers every Phase 2 fix across backup v2, RBAC, security headers, booking, Edge, `iam.ts`, WhatsApp, Razorpay, SQL `109` |
| **Unit / Integration** | `scripts/test_itinerary_and_coupon.mjs` | **PASS (15/15)** | 25 slugs, routing, `CampaignPopup` suppression, 4-col grids, `couponAdmin`, `pricing` mocked RPCs, `BookingModal`, SQL `108` |
| **Unit / Integration** | `scripts/backup_verify_local.mjs` | **PASS (5/5)** | HKDF-SHA256 + AAD AES-256-GCM v2 round-trip & tamper rejection |
| **Unit / Integration** | 21-Suite Regression Ledger (after 3 test updates) | **PASS (21/21)** | `test_tech_completion_fixes` **13/13**, `test_cto_remediation` **9/9**, `test_booking_payment_journey` **7/7**, `test_payment_gateway` **24/24**, `test_whatsapp_messaging` **17/17**, `test_email_and_leads` **4/4**, `test_phase5_trek_lead_suite` **9/9**, `test_booking_ticketing` **6/6**, `test_consolidated_remediation` **16/16**, `test:p0` **33/33**, `test:iam` **55/55**, `test:security` **7/7**, `test:auth` **19/19**, `test:site` **24/24**, `test:reviews`, `test:hardening`, `test:catalogue`, `test:destinations` **22/22**, `test:festival` |
| **Database Simulation** | PGlite `sim_109_phase2.mjs` (new) | **PASS (7/7)** | `109` idempotent, `109V` 6/6 `ok=true`, `'processing'`/`'delivered'`/`'bounced'`, cumulative refund trigger (`60k+40k` ok, `rejected` ignored, `60k+50k` blocked), `109R` rollback, Production abort gate |
| **Database Simulation** | PGlite `sim_108_coupon.mjs` | **PASS (8/8)** | Step `108`/`108V`/`108R` constraints, RPC security, Production abort gate |
| **Build Verification** | `npm.cmd run build:staging` (`SITEMAP_OFFLINE=1`) | **PASS (`exit 0`)** | `✓ built in 26.86s`, `217` static SEO pages, `25` treks in `sitemap.xml`, `AdminRouter` `109.58 kB` (`33.15 kB` gzip) |
| **Browser Tests** | Real Chrome E2E (`e2e_itinerary.mjs`, prior step) | **PASS (10/10)** | `cols=4` on `/experiences`, click-through, reload, Back/Forward, lightbox, coupon syntax, **25/25 static treks**, mobile `375×812` zero overflow, 0 `pageerror`s |
| **Live Staging Tests** | Authenticated multi-account QA | **NOT RUN** | Requires owner SQL `104`–`109`, Edge deploy & Staging accounts |
| **Production Verification** | Live Prod verification | **NOT RUN** | Zero Prod changes executed in Phase 2 |

### Known Non-Phase-2 Failures (Honest Disclosure — Not Weakened)
- `scripts/test_ny27_static_availability.mjs`: **13/14** (`U-1` pre-existing drift in `trekCatalog.js`, untouched).
- `scripts/test_modal_nav_and_catalogue.mjs`: **6/8** (#2 & #8 assert removed modal-overlay contract superseded by dedicated full-page itineraries — see Report `29`).
- `scripts/test_e2e_platform.mjs`: **6/7** (#2 asserts removed `experienceModalLinkState` — see Report `29`).

## 2. Fresh Dependency Security Audit (`npm.cmd audit --json` — `4` total: `1` Critical, `1` High, `2` Moderate)

| Package | Severity | Direct? | Range & Advisories | Production Exposure | Fix Path (Requires Protected `package.json` Approval) |
|---|---|:---:|---|---|---|
| `vite` | **CRITICAL** | Yes | `<=6.4.5` (`GHSA-p4f5-76q4-ffq7`, `GHSA-4w7w-66w2-5vf9`, `GHSA-fx2h-pf6j-xcff`, `GHSA-9jrq-w75r-8gcw`, `GHSA-rq7h-c2jc-7f22`, 4 `launch-editor` Windows GHSAs) | **Dev-only** (not shipped in `dist/`); local exposure mitigated by `host: '127.0.0.1'` in `vite.config.js:31` | Upgrade to `vite@8.4.5` (major) |
| `react-router` | **HIGH** | No | `6.0.0 - 7.18.2` (`GHSA-wrjc-x8rr-h8h6` backslash open redirect, `GHSA-7m2v-44vx-v55w` tab open redirect, `GHSA-337j-9hxr-rhxg` SSR hydration ctor injection, `GHSA-x8j4-g9rr-8j87` ReDoS) | **SPA mode** does not use SSR hydration; open redirects mitigated by `safeInternalPath` / `resolveReturnPath` for auth redirects; ReDoS remains reachable via crafted paths | Upgrade to `react-router-dom@7.18.8` (major) |
| `react-router-dom` | **MODERATE** | Yes | `6.0.0-alpha.0 - 7.17.0` (via `react-router`) | Same as above | Upgrade to `react-router-dom@7.18.8` (major) |
| `esbuild` | **MODERATE** | No | `<=0.24.2` (`GHSA-67mh-4wv8-2f99` dev-server CSRF) | **Dev-only**; mitigated by `127.0.0.1` binding | Resolved via `vite@8.4.5` |

## 3. OWASP Coverage Summary
- **Broken Access Control / IDOR:** Enforced via RLS, DB-bound AAL2 sessions, `use_recovery_code` `profiles` check, `GroupPicturesManager` RBAC parity, `booking_id` ownership scoping; live multi-account Staging test pending.
- **Injection / XSS / Open Redirect:** `0` dangerous DOM sinks, `escapeHtml` + post-render CRLF stripping in `emailTemplates.ts`, `markdown.jsx` `//` block, `safeRedirect.js` / `authFlow.js`, parameterized RPCs.
- **Insecure File Uploads:** Magic-byte validation + streaming zip-bomb cap + pre-read CSV 5 MB cap + UUID-safe `TrekLeadPortal` evidence path.
- **Payment Tampering / Webhook Replay:** Server-side `amount_paise`, HMAC checks, `Number(null)` guard, replay dedup, SQL `109` cumulative refund trigger.
