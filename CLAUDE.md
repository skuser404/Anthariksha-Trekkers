# CLAUDE.md — Anthariksha Trekkers

Guidance for Claude Code sessions working in this repository. Read this before changing anything.

## 1. What this project is

Anthariksha Trekkers is a Bengaluru-based adventure travel business: weekend treks in Karnataka's Western Ghats (Kudremukh, Netravati, Kumara Parvatha, Bandaje and others), camping, homestays, seasonal campaigns, plus state travel guides for Tamil Nadu, Kerala, Maharashtra and Andhra Pradesh.

- Live site: https://antharikshatrekkers.com (canonical origin)
- Alias: `antharikshatrekkers.in` → consolidated to the canonical origin (`src/config/seoRoutes.js`)
- `anthariksha-trekkers.vercel.app` → 301 to the canonical origin (`vercel.json`)
- Public channels: Instagram `@anthariksha_trekkers`; WhatsApp click-to-chat (`src/config/complianceConfig.js`)

## 2. Architecture (preserve it)

| Layer | Technology | Where |
|---|---|---|
| UI | React 18, React Router 6, Tailwind CSS 3, Framer Motion, Lenis, lucide-react | `src/` |
| Build | Vite 5, environment-aware build | `vite.config.js`, `scripts/build.mjs`, `scripts/envGuard.mjs` |
| SEO at build time | Sitemap + static prerendered HTML per sitemap URL | `scripts/sitemapPlugin.mjs`, `scripts/sitemap.mjs`, `scripts/prerender.mjs` |
| SEO at runtime | Canonical, hreflang `en-IN`, robots meta, breadcrumb JSON-LD | `src/app/SeoManager.jsx`, `src/lib/seo.js`, `src/config/seoRoutes.js`, `src/config/seoMeta.js` |
| Backend | Supabase: PostgreSQL (RLS), Auth, Storage, PostgREST RPC | `src/lib/supabase.js`, `src/lib/*.js` |
| Edge functions | `admin-secure-ops` (staff operations, e-mail via Resend/SMTP), `payment-gateway` (Razorpay), `whatsapp-messaging` (WhatsApp Cloud API) | `supabase/functions/` |
| Hosting | Vercel: rewrites to `/app-shell`, security headers, CSP | `vercel.json`, `public/_headers`, `public/_redirects` |
| Consent | Cookie categories functional / analytics / marketing | `src/lib/consent.js`, `src/components/CookieConsent.jsx` |

Rules:

- Do not introduce a new framework, router, CSS system, state library, SSR layer or hosting provider without explicit owner approval.
- `src/config/seoRoutes.js` is the single route classification shared by the sitemap, the prerenderer, `SeoManager` and `test:seo`. Change routes there, never in one consumer only.
- The CSP in `vercel.json` allows scripts from `'self'` only. Adding any third-party script (analytics, pixels, chat widgets) needs a CSP change, consent gating, a Subprocessor Register entry and a privacy-policy update — all owner-approved.
- Build mode follows `VERCEL_ENV`: Production → production Supabase; Preview → staging Supabase. `envGuard.mjs` refuses a Preview build that points at Production. Never weaken this guard.
- The dev server is fixed to `127.0.0.1:5173` (Supabase Auth redirect allow-list). Do not change the port.

## 3. Environments and data

- **Production database is shared with another application.** It contains tables that are not ours (for example `attendance_*`, `rotation_*`, `institution_holidays`). Never alter, drop, truncate or "clean up" objects you do not recognise.
- Production SQL lives in `ANTHARIKSHA_PRODUCTION_SQL/` (git-ignored); staging SQL in `ANTHARIKSHA_STAGING_SQL/`. **Claude prepares SQL; the owner runs it.** Claude never executes SQL against Staging or Production, never links a Supabase project, never runs `supabase db push`/`reset`.
- The Supabase SQL Editor does not reliably keep `begin; … commit;` as one transaction. Production scripts must be safe to stop part-way, and their self-checks must be single read-only statements (see `REVIEW_ROLLOUT/01P_*`).
- Every Production change needs: a read-only preflight, a read-only snapshot, the change, a read-only verification and a tested rollback — tested first on an isolated local PostgreSQL copy.

## 4. Security and privacy rules (non-negotiable)

- Never print, log, commit, paste or send credentials: `.env*` values, Supabase service-role keys, Razorpay secrets, Resend/SMTP secrets, WhatsApp tokens, Vercel tokens, OAuth secrets. Only `.env*.example` files are tracked.
- Never overwrite or edit `.env`, `.env.local`, `.env.staging.local` or any real environment file. Never change Vercel or Supabase environment variables.
- Never weaken RLS, grants, policies, MFA, the admin session registry or security headers to make something "work". Fix the cause.
- Customer data (names, phone numbers, e-mails, booking details, ID data, review submitter details) stays in Supabase. Do not export it, copy it into docs, prompts, tests, screenshots or third-party tools. Use synthetic data in tests.
- Run `npm run scan:secrets` before handing over any change set.

## 5. Change control

- No commit, push, merge, branch deletion or history rewrite without explicit approval. Never `git add .` — stage named files only.
- No Production deployment, Vercel promotion, DNS change or domain change without explicit approval.
- No social media publishing, ad spend, e-mail/WhatsApp campaigns, Search Console submissions or Google Business Profile edits without explicit approval. Claude drafts; the owner publishes.
- Preserve uncommitted work that is not yours. Check `git status` before editing and leave other people's modifications alone.
- Do not modify application source code when the task is documentation, analysis or planning.

## 6. Facts and evidence

- **Never fabricate metrics.** No invented traffic, rankings, search volumes, conversion rates, Core Web Vitals, follower counts, review counts, ratings, prices or coverage claims. If data is not provided or measured in this session, say "not measured" and state how to measure it.
- Label every number with its source and date (e.g. "Lighthouse mobile, local preview build, 2026-12-22").
- Do not invent business rules, policies, trek details, safety claims, permits or prices. Ask the owner.
- No analytics tag is installed on the site and no analytics ID is stored in the repository (see `docs/seo/SEO_07_SEARCH_CONSOLE_SETUP_GUIDE.md`).

## 7. Commands

| Purpose | Command |
|---|---|
| Local dev (staging mode) | `npm run dev` |
| Staging build | `npm run build:staging` |
| Production-mode build (local check only) | `npm run build:production` |
| Preview a build | `npm run preview` (port 4173) |
| SEO / sitemap tests | `npm run test:seo` |
| Site smoke tests | `npm run test:site` |
| Security tests | `npm run test:security` |
| Secret scan | `npm run scan:secrets` |
| SQL static validation | `npm run validate:sql` |

Further test suites are listed in `package.json` and `scripts/test_*.mjs`. Report test results exactly, including failures.

## 8. Skills in `.claude/skills/`

| Skill | Use it for |
|---|---|
| `technical-seo` | Crawling, indexing, canonicals, sitemap, prerender, structured data, robots, redirects |
| `seo-content-strategy` | Keyword research, page briefs, trek/destination content, blog drafts, internal linking |
| `local-seo` | Google Business Profile, NAP consistency, local citations, Bengaluru/Western Ghats local intent, reviews |
| `social-media-optimization` | Instagram/WhatsApp content plans, captions, link previews (Open Graph), UTM links |
| `digital-marketing-analytics` | Measurement plans, Search Console, consented analytics, UTM governance, reporting |
| `conversion-optimization` | Booking funnel, enquiry forms, CTAs, trust signals, A/B test design |
| `web-performance` | Core Web Vitals, bundle size, images and video, caching, Lighthouse audits |
| `it-governance` | Change control, access control, secrets, backups, incident response, compliance (DPDP Act 2023) |
| `telecom-infrastructure` | DNS, domains, e-mail deliverability, WhatsApp/SMS messaging, field connectivity and emergency comms |

How to use them:

1. Pick the narrowest skill for the task; combine skills when work crosses areas (for example, a new trek page uses `seo-content-strategy` + `technical-seo` + `web-performance`).
2. Follow the skill's workflow and finish with its quality checklist. Report any item you could not verify.
3. Every skill inherits sections 3–6 of this file. If a skill and this file disagree, this file wins.
4. Outputs that go to the public (posts, pages, e-mails, ads) are drafts until the owner approves them.

## 9. Key documents

- SEO: `docs/seo/SEO_01` … `SEO_08`, drafts in `docs/seo/drafts/`
- Security: `docs/security/` (incident response, Vercel and Supabase checklists, OWASP)
- Privacy and legal: `docs/DATA_RETENTION_POLICY.md`, `docs/SUBPROCESSOR_REGISTER.md`, `docs/PRIVACY_*`, `docs/legal/`
- Deployment: `docs/PRODUCTION_DEPLOYMENT_HANDOVER.md`
- Work tracking: `MASTER_PENDING_WORK_TRACKER.md`, `docs/implementation/FINAL_PENDING_WORK/`
