# 15 — Risk and dependency register

**Prepared:** 22 December 2026 · Likelihood/Impact: H/M/L. Status as of preparation.

## 1. Risks

| ID | Risk | Evidence | L | I | Mitigation | Owner | Status |
|---|---|---|---|---|---|---|---|
| **R1** | **Google OAuth client-secret file in the public repository's working folder** (`client_secret_….apps.googleusercontent.com.json`, 414 bytes, created 22 Dec 06:34). Not ignored by `.gitignore`; one `git add .` would publish it | `git status`, `git check-ignore`, `gh repo view` → PUBLIC; never committed (`git log --all`) | M | **H** | Move the file outside the repository today; add `client_secret_*.json` to `.gitignore` (approval needed); if it was shared anywhere, rotate the client secret in Google Cloud | Owner | **Open — urgent** |
| R2 | SEO Phase 2 unmerged; Phase 1 edits overlap `HomeHero.jsx`, `CampaignPopup.jsx`, `prerender.mjs` | `git merge-base` check | H | M | Decide Phase 2 before any Phase 1 code | Owner | Open |
| R3 | Selling packages for forest treks may conflict with 2026 permit rules (bookings only via Aranya Vihaara, original ID of booker, anti-resale by agents — reported July 2026) | doc 05 §6 sources | M | **H** | Confirm process with the Forest Department; describe permit handling truthfully on trek pages and in ads | Owner | Open |
| R4 | Promoting treks during closures or with outdated rules (Kudremukh-division fire closure reported from 14 Jan 2026; Kumara Parvatha overnight ban reported) | SEO_09 | M | H | Monthly rule check; season warning in calendar; pause content/ads | Owner + trek leads | Open |
| R5 | Decisions made without data (no Search Console, analytics, attribution) | doc 10 | H | M | Stage 1–2 measurement first | Owner | Open |
| R6 | Brand confusion with "Antariksh"/"Anthargange" results | Web search | M | M | GBP, consistent profiles, `alternateName` | Owner + dev | Open |
| R7 | Privacy breach via analytics (personal data in events/URLs) or tags without consent | doc 10 | L | H | Privacy review checklist; consent gating; CSP review | Dev + reviewer | Controlled (nothing installed) |
| R8 | Consent/notice obligations under DPDP Rules 2025 as phases take effect | PIB, news | M | H | Legal adviser confirms timeline and notice text | Owner | Open |
| R9 | Shared production database | `CLAUDE.md` | L | H | No database changes in this programme | All | Controlled |
| R10 | Fake-engagement or misleading content pressure | — | L | H | Rules in docs 05–07; owner approval workflow | Owner | Controlled |
| R11 | Unverified media consent for people in photos/videos | — | M | M | Consent log per shoot | Content lead | Open |
| R12 | Performance work regressing SEO prerender | SEO_10 notes | L | M | Build scan + tests per sprint | Dev | Controlled |
| R13 | Content capacity (weekly article + 3 IG posts + LinkedIn) exceeds team time | Assumption | M | M | Reduce cadence rather than quality; prioritise guides and trek pages | Owner | Open |
| R14 | Paid spend without unit economics | doc 12 | M | M | Go/no-go checklist | Owner | Controlled (no spend) |

## 2. Dependencies

| ID | Dependency | Needed for | Provided by |
|---|---|---|---|
| D1 | Search Console access and DNS | Measurement, indexing checks | Owner |
| D2 | Google Business Profile access | Local SEO, reviews | Owner |
| D3 | Instagram, LinkedIn admin access and insights exports | SMO baseline | Owner |
| D4 | Trek leads' time for fact checks | All trek content | Owner / trek leads |
| D5 | Official sources (Aranya Vihaara, district orders) | Rules content | Public, verified by team |
| D6 | Legal adviser | DPDP, ads wording, analytics | Owner |
| D7 | Vercel Preview with staging data | Review before release | Existing setup |
| D8 | Phase 2 decision | All code sprints | Owner |
| D9 | Margin and conversion data | SEM | Owner |

## 3. Outstanding business decisions

| # | Decision | Options | Blocking |
|---|---|---|---|
| B1 | SEO Phase 2 | Merge after Preview / abandon | Sprints A–C |
| B2 | Popup behaviour on mobile | Scroll-triggered / second page / inline banner / keep | Sprint B |
| B3 | Loading screen | Keep / shorten / remove | Sprint B |
| B4 | Homepage H1 wording | Owner text | Sprint A |
| B5 | Show prices on trek pages? | Verified "from" price / no price + retitle | Content, CRO |
| B6 | GBP address mode | Service-area / hybrid | Local SEO |
| B7 | `antharikshatrekkers.in` | Register + redirect / remove from config | Sprint A |
| B8 | Which platforms to run (YouTube, Facebook?) | — | SMO |
| B9 | Analytics option | Vercel Analytics / GA4 / none yet | Sprint D |
| B10 | Event-platform listings | Which, if any | Distribution |
| B11 | Delete unused large media | Approve list | Sprint B |
| B12 | Group/corporate offer details | Owner | Content |
