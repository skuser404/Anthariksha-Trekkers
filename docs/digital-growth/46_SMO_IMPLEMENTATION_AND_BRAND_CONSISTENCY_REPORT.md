# 46 — SMO Implementation & Brand Consistency Report

**Date:** 2026-12-24  
**Publishing Action:** **NONE.** Zero posts published, zero accounts modified, zero credentials used.

## 1. Platform-by-Platform Verified Status (From Codebase)

| Platform | URL Found in Codebase | Location | Verification & Action Needed |
|---|---|---|---|
| **Instagram** | `https://www.instagram.com/anthariksha_trekkers/` (`@anthariksha_trekkers`) | `socialLinks.js:29`, `complianceConfig.js:41`, `cms.js:23`, `index.html:32` | Official & in `sameAs`. |
| **LinkedIn** | `https://www.linkedin.com/company/anthariksha-trekkers/home/?viewAsMember=true` | `socialLinks.js:30`, `complianceConfig.js:42` | **Contains `?viewAsMember=true` preview param** and is **missing from `index.html:32` `sameAs`**. Owner to verify public slug resolves logged-out as `https://www.linkedin.com/company/anthariksha-trekkers/`. |
| **Google Business Profile** | `https://share.google/ufuKbaOOrvE3GrxJg` | `socialLinks.js:31`, legacy `Footer.jsx:23` | Exists in code (contradicts older Docs `37`/`38` listing "Unknown"), **missing from `index.html:32` `sameAs`**. Owner to verify ownership & live destination before adding to `sameAs`. |
| **WhatsApp** | `https://wa.me/919902704361` | `complianceConfig.js:34`, `cms.js:21` | Official main channel. Confirm Gokarna NY27 fallback `9187876375` (`D-07`). |
| **Facebook** | None in codebase | — | Owner to confirm whether an official page exists. |
| **YouTube** | None in codebase | — | Owner to confirm whether an official channel exists. |

## 2. Technical Social-Sharing & Attribution Status

- **Shareable trek URLs:** Canonical `/experiences/:slug` routes work directly, refresh cleanly, and are prerendered (`25/25` treks verified in headless Chrome).
- **Open Graph & Twitter metadata:** Functional via `index.html` + `src/lib/seo.js`, **but gaps remain** (tracked in Report `43`): default `og:image`/`twitter:image` is square `1254×1254` `logo.png` paired with `summary_large_image`; missing `og:site_name`, `og:locale`, and `og:image:alt`; state-guide prerender payloads omit `image`.
- **Analytics & UTM tracking:** **Zero** third-party analytics scripts (GA4, Meta Pixel, GTM) are installed — intentional privacy/CSP posture (`vercel.json:101`). Zero first-party `utm_*` capture exists in `src/` yet (Doc `40` `C-1`/`C-2`/`C-3` await owner approval `E-21`).
- **Tagline consistency:** Two punctuation variants exist (`Born to Trek. Built to Explore.` vs `Born to Trek, Built to Explore`) — owner should confirm one canonical string.

## 3. Publishing Calendar Reference

- Existing calendar preserved untouched: [39_30_DAY_SOCIAL_PUBLISHING_CALENDAR.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/digital-growth/39_30_DAY_SOCIAL_PUBLISHING_CALENDAR.md) (bridge week 26 Dec 2026 – 3 Jan 2027 incl. corrected Skandagiri post `B-1R` noting suspension **on** `01-01-2027` only, plus 30-day calendar 4 Jan – 2 Feb 2027) and untracked `docs/digital-growth/templates/social_calendar_30d.csv`.
- **Content guardrails:** Real trail photographs only; consented traveller stories only; no fabricated availability, discounts, or certifications.
