# 13 — Implementation roadmap

**Prepared:** 22 December 2026 · Governance: `it-governance` skill and `CLAUDE.md`. Every stage after Stage 3 needs explicit owner approval.

## 1. Governance stages

| Stage | Step | Who | Status |
|---|---|---|---|
| 1 | Research and audit | Claude | Done (SEO_15, this folder) |
| 2 | Strategy | Claude | Done (docs 02–12, 14) |
| 3 | Affected files and dependencies | Claude | Done (below, doc 15) |
| 4 | **Explicit approval** | Owner | Pending |
| 5 | Branch from the approved base | Claude (after approval) | — |
| 6 | One sprint at a time | Claude | — |
| 7 | Tests and validation | Claude | — |
| 8 | Vercel Preview review | Owner | — |
| 9 | Production deployment approval | Owner | — |
| 10 | Post-release monitoring | Owner + Claude | — |

## 2. Prioritised roadmap

### Week 0 (now) — owner actions, no code
| # | Action | Why | Doc |
|---|---|---|---|
| O1 | Move `client_secret_….json` out of the public repository folder; add a `.gitignore` rule; rotate the secret in Google Cloud if it was ever shared | Security (R1) | 15 |
| O2 | Decide SEO Phase 2 (Preview approval → merge, or abandon) | Avoid conflicting edits | 15 R2 |
| O3 | Verify Search Console, submit sitemap, share first export after 2–4 weeks | Measurement | 10 |
| O4 | Confirm GBP ownership/verification, category, address mode | Local SEO | 06 |
| O5 | Confirm permit process for group trips and SEO_09 trek facts | Legal/safety | 05 |
| O6 | Decide popup behaviour, loading screen, homepage H1 wording, price display | UX/SEO | 03, 11 |
| O7 | Confirm official accounts list; export Instagram/LinkedIn baseline | SMO | 07 |
| O8 | Publish official e-mail; confirm legal entity details | Trust | 11 |

### Sprint A — navigation, signals, attribution (code; after O2)
SEO_15 H1, H1b, H4, H5 (schema), M1, M2, L1 + WhatsApp source codes (doc 10 Stage 2).

### Sprint B — performance
Lazy-load modals/overlays; trek details in-page; popup per decision; optimised logo; approved media clean-up.

### Sprint C — content structure and content
`/guides` hub and first guides; FAQ visible Q&A; trek page upgrades with verified facts; internal links for weak treks; state-guide title trims.

### Sprint D — analytics (only after doc 10 review)
Option 3a or 3b with consent gating and CSP change.

### Later — paid (only after doc 12 go/no-go)

## 3. Exact files expected to change (when approved)

| File | Sprint | Phase 2 overlap |
|---|---|---|
| `src/modules/design_team/header/BrandLogo.jsx` | A | No |
| `src/modules/design_team/header/MainHeader.jsx` | A | No |
| `src/app/ScrollManager.jsx` (only if the fix belongs there) | A | No |
| `src/modules/design_team/home/GokarnaNewYearCampaignBanner.jsx` | A | No |
| `src/modules/design_team/home/HomeHero.jsx` | A | **Yes** |
| `src/config/seoMeta.js` | A, C | No |
| `src/app/usePageTitle.js` | A | No |
| `index.html` | A | No |
| `src/config/seoRoutes.js` | A, C | No |
| `src/modules/design_team/pages/ExperiencesPage.jsx` | A, B | No |
| `src/modules/destination_discovery/pages/DestinationsRoutePage.jsx` | A | No |
| `scripts/sitemap.mjs` | A, C | No |
| `scripts/prerender.mjs` | A, C | **Yes** |
| `src/lib/whatsappTemplates.js` (source codes) | A | No |
| `src/app/AppRouter.jsx` | B, C | No |
| `src/modules/design_team/components/ExperienceModalOverlay.jsx` | B | No |
| `src/components/CampaignPopup.jsx` | B | **Yes** |
| `public/images/web/` (new optimised logo); approved deletions in `public/` | B | Partly |
| `src/data/trekCatalog.js`, `src/data/destinationGuides.js` | C | No |
| New `src/data/guides.js`, new guide page component | C | No |
| `src/modules/design_team/pages/PublicCmsPages.jsx` (FAQ) | C | No |
| `vercel.json` (rewrite for `/guides`; CSP only in Sprint D) | C, D | No |
| `src/lib/consent.js`, `src/components/CookieConsent.jsx` (text) | D | No |
| `docs/SUBPROCESSOR_REGISTER.md`, privacy policy content | D | No |
| Tests: `scripts/test_seo_sitemap.mjs`, `scripts/test_seo_content.mjs`, new tests | A–D | No |

**Never changed without separate approval:** `package.json`, `package-lock.json`, `src/lib/reviews.js`, `src/modules/reviews/ReviewPage.jsx`, `src/admin/editors/ReviewModerationView.jsx`, any SQL, edge functions, environment files. Note: analytics option 3a adds a dependency and therefore touches `package.json` — it needs that explicit approval.

## 4. Testing strategy per sprint
1. Existing suites: `npm run test:seo`, `node scripts/test_seo_content.mjs`, `npm run test:site`, `npm run test:security`, `npm run test:hardening` (CRO items), `npm run scan:secrets`.
2. New tests for each change (logo behaviour, unknown-slug noindex, H1 parity, schema fields, `lastmod`, guides routes, WhatsApp source codes contain no personal data).
3. Staging build into a scratch folder + 217-page scan compared with the 22 Dec baseline (SEO_15).
4. Rendered check (phone/desktop, keyboard, reduced motion).
5. Lab performance with the SEO_10 method, before/after.
6. Rich Results Test on the Vercel Preview.
7. Post-release: Search Console URL Inspection; weekly checks for 4 weeks.

## 5. Post-release monitoring
Week 1: indexing of changed URLs, errors. Weeks 2–6: queries and CTR for target pages; enquiries by source. Week 6 and 13 reviews (doc 14).
