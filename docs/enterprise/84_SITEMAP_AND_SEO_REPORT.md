# 84 — Production XML Sitemap, robots.txt and Canonical URLs

**Date:** 2026-12-12
**Production domain:** https://antharikshatrekkers.com
**Symptom:** `/sitemap.xml` showed the site's 404 page, and Google Search Console reported "Couldn't fetch".

**Safety:**
- DNS, domain and Vercel project settings were not changed.
- No SQL was run.
- The production database was only read: anonymous, read-only REST requests that return published catalogue rows. These are the same reads a visitor's browser makes.
- No secrets or environment values were printed or written anywhere.

---

## 1. Root cause

The brief assumed a Next.js App Router project. The repository is not one. It is a **Vite 5 + React 18 single-page app** using `react-router-dom` 6, deployed to Vercel as static files. There is no `app/` directory, no Next.js, no middleware and no serverless function.

`vercel.json` rewrites every path except `/assets/*` to `/index.html`. Vercel serves a real file before it applies rewrites, but the repository had no `sitemap.xml` file and nothing generated one. So `/sitemap.xml` returned `index.html` (HTTP 200, `text/html`), and the router then showed the 404 page. Search Console received HTML instead of XML and reported "Couldn't fetch".

Before this change, these were also wrong:

| Item | Before | Effect |
|---|---|---|
| `robots.txt` | `Sitemap: /sitemap.xml` | Relative URL. The Sitemap line must be absolute, so crawlers ignore it. |
| `index.html` | `<link rel="canonical" href="https://anthariksha-trekkers.vercel.app/">` | Because this is a single-page app, every page told search engines that its canonical URL was the **vercel.app home page**. |
| `index.html` | `og:url`, `og:image`, `twitter:image`, JSON-LD `url` and `logo` on vercel.app | The wrong host in social cards and structured data. |
| Private pages | No `noindex` | Login, account and lead-portal pages could be indexed. The admin paths already sent an `X-Robots-Tag` header. |

There was no other sitemap implementation to remove. No duplicate routes, rewrites or middleware conflict with `/sitemap.xml` or `/robots.txt`.

## 2. What changed

### 2.1 Files

| File | Change |
|---|---|
| `src/config/seoRoutes.js` | **New.** One route classification shared by the sitemap, the page tags and the tests. Contains the production origin, the fixed public pages, the state guide prefixes, the private prefixes and `routeSeo(pathname, search)`. |
| `scripts/sitemap.mjs` | **New.** The sitemap generator. |
| `scripts/sitemapPlugin.mjs` | **New.** Vite build plugin. Writes `dist/sitemap.xml` at the end of every build. |
| `vite.config.js` | Registers `sitemapPlugin()`. |
| `src/lib/seo.js` | **New.** `applyRouteSeo()` keeps exactly one canonical link, one `og:url` and one robots meta in `<head>`. |
| `src/app/SeoManager.jsx` | **New.** Calls `applyRouteSeo()` on every route change. |
| `src/app/AppRouter.jsx` | Mounts `<SeoManager />` next to `<ScrollManager />`. |
| `src/App.jsx` | Marks the admin and trek-lead portals `noindex, nofollow`. They render outside `AppRouter`. |
| `index.html` | Static canonical and `og:url` removed; they are now set per route. Social and JSON-LD URLs moved to the production domain. |
| `public/robots.txt` | Absolute Sitemap URL. Private, account, admin and lead paths disallowed. |
| `scripts/test_seo_sitemap.mjs` | **New.** Run with `npm run test:seo`. |
| `scripts/test_site.mjs` | The test that pins the Vite plugin list now expects `sitemapPlugin()`. This was an intended config change; the check stays exact. |
| `package.json` | Adds the `test:seo` script. |

No page component, style, animation or visual element was changed.

### 2.2 How `/sitemap.xml` is produced

A static file in `public/` would go stale, so the sitemap is generated at build time.

1. `vite build` runs on every Vercel deployment: `npm run build` → `scripts/build.mjs`.
2. At the end of the build, the plugin writes `dist/sitemap.xml`.
3. Vercel serves that file directly, before the SPA rewrite.

There is one implementation only: the test fails if a `public/sitemap.xml` appears.

**Production builds** read three tables with the public anon key: `treks`, `destinations` and `itineraries` (only id, slug, status and `updated_at`). Row-level security applies, exactly as it does in the browser.

**On a database failure** (network error, 8-second timeout, HTTP error or unexpected response), the generator:
- logs a one-line warning that contains no URL or key;
- uses the static catalogue instead;
- lets the build continue.

A bug in the generator itself fails the build, so a broken sitemap is never deployed silently.

**Staging and preview builds** use the static catalogue only. `SITEMAP_OFFLINE=1` forces the same.

### 2.3 What is listed

| Group | Rule | URLs today |
|---|---|---|
| Fixed pages | Home, `/experiences`, `/destinations`, `/explore`, `/packages`, `/pricing`, `/offers`, `/gallery`, `/faq`, `/about`, `/contact`, plus the six legal pages | 17 |
| Trek pages `/experiences/<slug>` | Each trek in the static catalogue that the app renders, **minus** any the database marks inactive or not published. The database slug is used when one is set. | 25 |
| Explorer pages `/destinations/<place>` | Places that hold at least one listed trek, with their region, district and city. Demo-geography places with no trek are left out (thin pages). Country nodes are filters, not pages. | 44 |
| State guides | `/tamil-nadu`, `/kerala`, `/maharashtra`, `/andhra-pradesh` and each guide's `/itineraries` | 8 |
| State destinations `/<state>/destinations/<slug>` | Published rows merged with the static guide data, as `src/lib/stateTourism.js` does. Region rows, `in-` rows and anything a database row marks unpublished are left out. | 124 |
| State itineraries `/<state>/itineraries/<slug>` | Same rule as state destinations | 29 |
| **Total** | | **247** |

`<lastmod>` is included only where the database has an `updated_at` (178 URLs). Static pages carry no date rather than an invented one. `changefreq` and `priority` are omitted; Google ignores both.

**Never listed:**
- admin (`/control-room`, `/antariksha-control-panel`);
- lead portal (`/trek-lead`, `/lead-portal`);
- `/login` and `/register`;
- `/profile`, `/my-bookings` and `/account/*`;
- `/wishlist`, `/unsubscribe` and `/search`;
- the `/refund-policy` redirect;
- query-string variants;
- inactive, draft or archived content;
- any host other than `https://antharikshatrekkers.com`.

**Database-only treks.** Production has 28 trek rows. Three of them (`dudhsagar`, `meghalaya`, `himalayan-basecamp`) are not in the static catalogue. The committed app does not render them: `/experiences/dudhsagar` shows "not found". They are therefore **not** listed, to avoid soft-404 pages.

When the catalogue starts rendering database-only treks, add them to the generator in the same change. The trek loop is in `scripts/sitemap.mjs`, and a test already pins the current behaviour.

### 2.4 Canonical links and robots meta

The rules live in `src/config/seoRoutes.js` → `routeSeo()`.

**Public route:**
- Canonical link and `og:url` are set to `https://antharikshatrekkers.com` + the path.
- The path is lower case, has no query string and has no trailing slash. The home page keeps its `/`.
- The legacy `/destinations?place=<id>` form points at `/destinations/<id>`.
- No robots meta is set.

**Private route:** no canonical link; robots meta `noindex, nofollow`.

**Unknown route** (the 404 page) **and the `/refund-policy` redirect:** no canonical link; robots meta `noindex`.

`index.html` no longer ships a canonical link. Search engines therefore see at most one, the per-route link, and never a vercel.app canonical.

### 2.5 robots.txt

```
User-agent: *
Allow: /
Disallow: /antariksha-control-panel
Disallow: /control-room
Disallow: /trek-lead
Disallow: /lead-portal
Disallow: /login
Disallow: /register
Disallow: /profile
Disallow: /my-bookings
Disallow: /account
Disallow: /wishlist
Disallow: /unsubscribe
Disallow: /search

Sitemap: https://antharikshatrekkers.com/sitemap.xml
```

- Assets (`/assets`, `/images`) and all public pages stay crawlable.
- The test checks that no sitemap URL is blocked by any Disallow line.

## 3. Verification before deployment

| Check | Result |
|---|---|
| TypeScript | **Not configured.** The project is plain JavaScript/JSX with no `tsconfig.json`, so no type check was run. The Vite production build compiles every module. |
| ESLint | **Not configured.** No ESLint config or dependency exists, so no lint was run. |
| `npm run build:production` | Pass. `[sitemap] 247 URLs → dist/sitemap.xml (static catalogue + production database)` |
| `npm run build:staging` | Pass. 247 URLs from the static catalogue; no database read; no `<lastmod>` |
| `npm run test:seo` | 14/14. With `SEO_CHECK_DIST=1`: 15/15, which also validates the built file. |
| Mutation check | Deliberately adding a Disallow on a public guide, a static canonical and an unclassified route made the matching tests fail. The files were then restored. |
| XML validity | Parsed with a strict XML parser: root `{http://www.sitemaps.org/schemas/sitemap/0.9}urlset`, 247 `<url>`, only `<loc>`/`<lastmod>` children |
| Local HTTP (`vite preview`) | `/sitemap.xml` 200 `text/xml`, 30,152 bytes. `/robots.txt` 200 `text/plain`. |
| Browser check (headless Chromium against `vite preview`) | **All 247 sitemap URLs** render a real page: no 404 or "not found" view, and trek URLs open the trek detail. Each has exactly one canonical link and one `og:url`, both equal to its sitemap URL, and no robots meta.<br>The first run used 6 parallel tabs; 92 state-guide pages took longer than the 20-second wait while loading their guide data. Re-run with 2 tabs and a 45-second wait, all 92 passed. Checked on their own, these pages render in about 3 seconds.<br>Spot checks: `/login`, `/my-bookings` and `/search` → `noindex, nofollow`, no canonical. Unknown page → `noindex`. `/destinations?place=dst-gokarna` → canonical `/destinations/dst-gokarna`. `/experiences?filter=trekking` → canonical `/experiences`. |
| Clean checkout | A detached worktree at `HEAD` plus only the files in §2.1 builds (247 URLs, the same bytes as the main checkout's build) and passes `test:seo`, `test:site`, security, p0 and festival.<br>Three other suites fail there for reasons unrelated to this change, and pass in the main checkout:<br>- a fresh Windows checkout converts the committed LF SQL files to CRLF;<br>- one test reads a report file that was never committed.<br>Vercel builds on Linux from the committed LF files. |
| Existing suites | site 24/24, security 7/7, destinations 22/22, p0 33/33, iam 55/55, festival 16/16, reviews 14/14 (+1 skipped), hardening 13/13 (+1 skipped), booking 6/6, email 4/4, operations 4/4, seasonal 8/8, sqli 6/6, theme scheduler 27/27 (+1 skipped), catalogue 9/9 |
| Secret scan | 582 files, 0 blocking findings |

## 4. Remaining issues and recommendations

1. **Resubmit the sitemap in Google Search Console** (owner). Go to Sitemaps → `https://antharikshatrekkers.com/sitemap.xml`. Search Console caches the earlier "Couldn't fetch" until it is resubmitted.
2. **The vercel.app host serves the same site.** `https://anthariksha-trekkers.vercel.app` answers with the production deployment. Its pages now declare the production domain as canonical, so search engines can consolidate them. A host redirect would be a domain configuration change, which this task excludes; decide separately. Options:
   - a `redirects` rule in `vercel.json` with `has: [{ "type": "host", ... }]`;
   - Vercel's domain settings.
3. **Single-page app limits.**
   - Canonical and robots tags are added by JavaScript. Google renders JavaScript and reads them; crawlers that do not run JavaScript see only `index.html`'s generic title and description.
   - Unknown slugs still return HTTP 200 with a "not found" view: a static host cannot send a 404 status for an SPA route.
   - Pre-rendering or server rendering would remove both limits. That is a larger architectural change.
4. **No blog exists.** The brief asked for published blog articles; there is no blog route or table. Add a blog to `INDEXABLE_STATIC_PATHS` and the generator when one exists.
5. **E-mail links still use vercel.app.** `src/config/complianceConfig.js` (`websiteUrl`), the `my-bookings` link in `src/lib/groupTemplates.js`, and the `admin-secure-ops` Edge Function's `website_url` still point at vercel.app.
   - These are e-mail and compliance links, not search metadata, so they were left unchanged.
   - Moving them to the production domain is a separate, low-risk change. The Edge Function needs a deployment.
6. **Netlify files.** `public/_redirects` and `public/_headers` are Netlify files that Vercel ignores. They were left untouched.

## 5. Production verification

Run after deployment, using anonymous GET requests only. The results are recorded in the deployment hand-over.

| URL | Expected |
|---|---|
| https://antharikshatrekkers.com/sitemap.xml | HTTP 200, XML content type, `urlset` in the sitemap 0.9 namespace, 247 URLs, all on `https://antharikshatrekkers.com` |
| https://antharikshatrekkers.com/robots.txt | HTTP 200, the file in §2.5 |
| https://www.antharikshatrekkers.com/sitemap.xml | 308 redirect to the apex domain (existing behaviour, unchanged) |
| https://antharikshatrekkers.com/ | Rendered page has one canonical link, `https://antharikshatrekkers.com/` |
| https://antharikshatrekkers.com/experiences/kudremukh | Rendered page has one canonical link equal to its URL; trek detail open |
| https://antharikshatrekkers.com/kerala | Rendered page has one canonical link equal to its URL |
| https://antharikshatrekkers.com/login | Rendered page has robots `noindex, nofollow` and no canonical link |
