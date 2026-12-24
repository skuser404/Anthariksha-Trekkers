# 69 — Sitemap, Canonical & `robots.txt` Acceptance

**Date:** `2026-12-23` · **Verified Live (`https://antharikshatrekkers.com/`) + Local Regression Suites (`28/28 PASS`)**

## 1. Acceptance Checklist

| Control | Evidence | Status |
|---|---|:---:|
| **`/robots.txt` syntax & directives** | `HTTP 200`; `Allow: /`; `Disallow:` only 4 staff portals (`/antariksha-control-panel`, `/control-room`, `/trek-lead`, `/lead-portal`); customer pages remain crawlable to obey `X-Robots-Tag: noindex`; declares `Sitemap: https://antharikshatrekkers.com/sitemap.xml` | **PASS** |
| **`/sitemap.xml` live validity** | `HTTP 200`, `27,622 B`, valid XML, **`217` canonical URLs**, `0` duplicates, `0` non-`SITE_ORIGIN` URLs, `0` redirects, `0` `noindex` URLs | **PASS** |
| **Truthful `<lastmod>` dates** | Live Production: **`178 / 217` URLs carry DB `updated_at` `<lastmod>`** (39 static/explorer pages omitted rather than fabricating dates). Local Staging (`SITEMAP_OFFLINE=1`): `217` URLs, `0` `<lastmod>` (static-only mode by design) | **PASS** |
| **Sitemap Index Splitting Logic** | `scripts/sitemap.mjs` auto-splits above `45,000` URLs into `sitemap-1.xml`… + index `sitemap.xml` (tested offline; live `/sitemap-1.xml` cleanly returns `404`) | **PASS** |
| **Canonical URL Enforcement** | Live `217 / 217` self-canonical; query-param probe (`/experiences/kudremukh?utm_source=test`) strips query param to canonical; trailing slash (`/experiences/kudremukh/`) returns `308` | **PASS** |
| **Legacy Redirect Hygiene** | `/refund-policy` → `308` `/cancellation-refund-policy`; `/campaigns/gokarna-new-year-2027` → `308` `/new-year-gokarna-2027` | **PASS** |
| **No-Duplicate `Referrer-Policy` Check** | Live `curl -D -` confirms **1 header per response** (`strict-origin-when-cross-origin` default; `no-referrer` override on `/review`). Uncommitted main `vercel.json` adds same override for `/trek-lead` and `/lead-portal` | **PASS** |
| **Automated Test Suites** | `test_seo_sitemap.mjs`: **`16/16 PASS`** · `test_seo_content.mjs`: **`12/12 PASS`** | **PASS** |

## 2. Exact `dist/` Build Alignment

- `dist/sitemap.xml`: `217` URLs (static offline mode, `0` `<lastmod>`).
- `dist/`: `219` HTML files (`217` prerendered sitemap routes + `app-shell.html` + `404.html`).

## 3. Residual Hygiene Items (Low Priority)

1. **`ALTERNATE_ORIGINS` (`antharikshatrekkers.in`):** Confirm whether the domain is owned/redirected; remove from `seoRoutes.js` if unused.
2. **Database-Only Published Treks:** `scripts/sitemap.mjs` iterates static `TREKS` minus DB-hidden rows; if admins publish new DB-only treks without adding them to `trekCatalog.js`, extend `collectSitemapEntries()` to include DB-only published `treks` rows (owner/Sprint B decision).
3. **`176 / 217` Truncated Meta Descriptions (`…`):** Shorten generator templates in `src/config/seoMeta.js` to stay cleanly within `155` characters without mid-clause ellipsis.
