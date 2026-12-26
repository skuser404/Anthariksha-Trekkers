# 01 — Project baseline

**Prepared:** 22 December 2026 · **Status:** research only, no code, database, configuration or production change
**Audience:** owner, marketing lead, developers
**Inputs:** `CLAUDE.md`, `.claude/skills/*`, `docs/seo/SEO_15_PHASE1_COMPREHENSIVE_AUDIT.md`, repository inspection, live-site read-only requests, public web research (sources in each document)

Evidence labels used in every document in this folder:

| Label | Meaning |
|---|---|
| **Verified** | Checked in this session in code, on the live site or in a cited public source |
| **Reported** | Taken from an earlier internal report (named), not re-checked today |
| **Unknown** | No evidence available; must not be stated as fact |
| **Assumption** | A working hypothesis, clearly marked, to be confirmed |

## 1. Repository state (verified)

| Item | State |
|---|---|
| Current branch | `main` at `0aabbc8` (20 Dec 2026), the commit live in Production |
| SEO Phase 2 | **Not merged.** `review/seo-phase-2` (`d778a8e`) exists locally and on GitHub; 100 files differ from `main` |
| Repository visibility | **Public** on GitHub |
| Pre-existing uncommitted changes (preserved) | `package.json`, `package-lock.json`, `src/lib/reviews.js`, `src/modules/reviews/ReviewPage.jsx`, `src/admin/editors/ReviewModerationView.jsx`; staging SQL and implementation reports |
| New untracked files | `.claude/`, `CLAUDE.md`, `docs/seo/SEO_15_…md`, and **`client_secret_….apps.googleusercontent.com.json` in the project root (Google OAuth client secret, created 22 Dec 06:34, not ignored by `.gitignore`, never committed)** — see risk R1 in document 15 |

## 2. Architecture (verified, preserve it)

| Layer | Technology |
|---|---|
| Frontend | React 18.3, Vite 5.3, Tailwind 3.4, Framer Motion 11, React Router 6.28, Lenis |
| Backend | Supabase (PostgreSQL 17, RLS, RPC), Deno edge functions `admin-secure-ops` (staff ops, e-mail via Resend/SMTP), `payment-gateway` (Razorpay), `whatsapp-messaging` (WhatsApp Cloud API) |
| Hosting | Vercel; build mode follows `VERCEL_ENV` (`scripts/build.mjs`, `scripts/envGuard.mjs`) |
| Database | **Shared with another application** — never touch foreign objects |
| Security headers | HSTS, CSP (`script-src 'self'`, `connect-src` Supabase only), X-Frame-Options DENY, Permissions-Policy (`vercel.json`) |

## 3. Existing SEO implementation (verified)

- Build-time pipeline: `scripts/sitemapPlugin.mjs` → `scripts/sitemap.mjs` (sitemap) + `scripts/prerender.mjs` (static HTML for 217 URLs with title, description, canonical, `hreflang="en-IN"`, Open Graph, JSON-LD, text `<main>`).
- Runtime: `src/app/SeoManager.jsx`, `src/lib/seo.js`, `src/app/usePageTitle.js`; one route classification in `src/config/seoRoutes.js`; metadata in `src/config/seoMeta.js`.
- Live checks (22 Dec 2026): `www`/`http`/`vercel.app` → single 308 to the canonical origin; unknown URLs 404; customer pages `X-Robots-Tag: noindex`; `robots.txt` blocks staff portals only; sitemap 217 URLs. **Corrected 22 Dec 2026:** the live sitemap has `lastmod` on 178 of 217 URLs (database `updated_at`); "no `lastmod`" was a local staging-build observation (staging builds use the static catalogue and write no dates).
- Tests: `npm run test:seo` 16/16, `scripts/test_seo_content.mjs` 12/12 (22 Dec 2026).
- Sitemap mix: 20 fixed pages, 25 treks, 11 Karnataka guides, 161 other-state guide URLs. **The core Bengaluru/Karnataka trek offer is 36 of 217 URLs.**
- Full findings: `docs/seo/SEO_15_PHASE1_COMPREHENSIVE_AUDIT.md`.

## 4. Indexing status

**Unknown.** Search Console verification is an owner action (`docs/seo/SEO_07`); no verification evidence or Search Console export exists in the repository. An exact-name web search on 22 Dec 2026 returned no page from the site (search tool is not Google India; indicative only).

## 5. Brand profiles

| Channel | Evidence | Status |
|---|---|---|
| Website | https://antharikshatrekkers.com | Live, verified |
| Instagram | `@anthariksha_trekkers` — published in the site's social links (public `social_links` read, 22 Dec 2026) and in `index.html` `sameAs`; profile URL answers HTTP 200 | Exists; content, followers and activity **unknown** (not inspected: platform requires login) |
| WhatsApp | `+91 99027 04361`, `wa.me/919902704361` (published link) | Exists; whether it is a WhatsApp Business account is **unknown** |
| Phone | `+91 99027 04361` (published) | Verified on site |
| Google Business Profile | Share link `share.google/ufuKbaOOrvE3GrxJg` is published on the site (resolves to a Google search redirect) | A profile appears to exist; **verification status, category, address mode and reviews unknown** |
| LinkedIn | `linkedin.com/company/anthariksha-trekkers` (given by owner; in `src/config/complianceConfig.js` and code fallback); answers HTTP 200 | Exists; **not in the published social links**, so the live header and footer show no LinkedIn link |
| YouTube, Facebook | No URL found in code, published links or web search | **Unknown / not found** — owner to confirm |
| E-mail | `supportEmail` is `[PENDING BUSINESS CONFIRMATION]` in `complianceConfig.js` | **No official e-mail published** |
| Legal entity, GSTIN, address | `[PENDING BUSINESS CONFIRMATION]` in `complianceConfig.js` | Unknown |

## 6. Conversion points (verified in code)

| Point | Where | Data path |
|---|---|---|
| Booking request / enquiry | `src/components/BookingModal.jsx` → `src/lib/bookingService.js` | RPC `customer_submit_booking_request`, `customer_submit_booking_enquiry*`; the public flow does **not** take online payment (`bookingService.js` notes) |
| Trip planner / state enquiry | `src/components/PlanTrip.jsx`, `StateEnquiryForm` | Supabase |
| Contact form | Contact page | `contact_messages` |
| WhatsApp hand-off | 16 WhatsApp links in public components; prefilled templates `src/lib/whatsappTemplates.js` | Leaves the site (not measurable today) |
| Phone call | `tel:` links | Not measurable today |
| Reviews | `/review` (moderated; 1 review in Production, unpublished — per review rollout outputs, 21 Dec 2026) | Supabase |
| Campaign popup / offers | `src/components/CampaignPopup.jsx`, `/offers`, `/new-year-gokarna-2027` | Supabase campaigns |

**Attribution gap (verified):** enquiries do not record a source or UTM campaign; WhatsApp and phone leads are invisible to the site.

## 7. Analytics, pixels and tracking (verified)

None installed. No GA4, GTM, Meta Pixel, Vercel Analytics or other tag in code or `index.html`. The CSP would block them. The cookie banner already has Analytics and Marketing categories whose text says no tool is installed (`src/lib/consent.js`).

## 8. Existing integrations

Supabase Auth (incl. Google sign-in), Resend/SMTP e-mail, Razorpay (edge function), WhatsApp Cloud API (edge function), Google Maps embed (consent-gated, Contact page), Google Fonts.

## 9. Dependencies and outstanding business decisions

Listed in full in `15_RISK_AND_DEPENDENCY_REGISTER.md`. The most important:

1. Remove the OAuth client-secret file from the public repository folder (R1).
2. Decide SEO Phase 2 (merge after Preview approval, or abandon).
3. Verify Search Console; confirm the Google Business Profile state.
4. Confirm how Kudremukh-division and other forest permits are obtained for group trips under the 2026 rules (individual ID-linked booking, anti-resale rules).
5. Settle the trek facts listed in SEO_09 (phase 2 branch).
6. Publish an official business e-mail and legal entity details.

## 10. Known limitations of this baseline

No Search Console, analytics, Instagram Insights, GBP Insights, booking volumes or revenue data were available. No keyword volumes or rankings. No new Core Web Vitals measurement (PageSpeed API quota error on 22 Dec 2026). Social profiles were not inspected beyond public HTTP status.

## 11. Documents in this folder

| # | Document |
|---|---|
| 01 | Project baseline (this file) |
| 02 | Master SEO strategy |
| 03 | Technical SEO roadmap |
| 04 | Keyword research |
| 05 | Content strategy |
| 06 | Local SEO strategy |
| 07 | SMO strategy |
| 08 | 90-day content calendar |
| 09 | Competitor analysis |
| 10 | Analytics and tracking plan |
| 11 | Conversion optimisation |
| 12 | SEM readiness plan |
| 13 | Implementation roadmap |
| 14 | KPI and reporting framework |
| 15 | Risk and dependency register |
