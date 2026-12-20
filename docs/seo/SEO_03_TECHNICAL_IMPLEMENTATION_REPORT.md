# SEO 03: Technical implementation report

Date: 20 December 2026. All changes are local and uncommitted. Nothing was deployed, and the database was not changed.

Finding numbers (A1 and so on) refer to [SEO_01](SEO_01_COMPLETE_TECHNICAL_AUDIT.md).

## What changed

| Finding | Change | Main files |
|---|---|---|
| A9 | Restored the missing `CloudMistLayer` import that crashed the homepage | `HomepageSections.jsx` |
| A4, A15 | Rewrites now point to `/app-shell`, a small page that starts the app and is marked noindex. Unknown addresses still return 404 | `vercel.json`, `sitemapPlugin.mjs`, `prerender.mjs` |
| A10, A14 | One shared file holds titles and descriptions for both the static HTML and the running app | `src/config/seoMeta.js`, `usePageTitle.js`, `seo.js` |
| A5, A6 | Trek pages use the trek's name as H1, its own picture, and a description built only from fields that exist | `ExperiencesPage.jsx` |
| A11, A12 | One breadcrumb per page, with real names and real addresses. Structured data from the previous page is removed on navigation | `SeoManager.jsx`, `seoMeta.js` |
| A13 | The homepage has a canonical in its raw HTML. `404.html` has its own title and noindex | `prerender.mjs` |
| A8 | Removed the fixed price and "in stock" claim from structured data | `prerender.mjs` |
| A1, A7 | See [SEO_04](SEO_04_DESTINATION_PAGE_OPTIMIZATION.md) | `DestinationDetailPage.jsx`, `destinationGuides.js` |
| A2, A3 | See [SEO_06](SEO_06_PERFORMANCE_AND_CORE_WEB_VITALS.md) | `AppRouter.jsx`, `primitives.jsx`, `media.js` |

## Route status: committed code and new code

Both builds were served locally by a small server that copies Vercel's documented routing rules.

| Address | Before | After |
|---|---|---|
| `/login`, `/search`, `/my-bookings`, `/control-room`, `/trek-lead/x` | 404 | 200, noindex |
| `/experiences/gadaikallu` (trip added in the database) | 404 | 200 |
| `/no-such-page`, `/experiences/a/b`, `/kerala/unknown` | 404 | 404 |
| `/refund-policy`, `/gallery/` | 308 | 308 |

The "before" column matches the live site. **Confirm the "after" column on a Vercel preview before production**, because the local server is a copy of the rules, not Vercel itself.

## Behaviour to know about

- An address with a valid pattern but an unknown name, such as `/experiences/not-a-trek`, now returns 200 with noindex instead of 404. The server cannot tell it apart from a trip added since the last build. It will not be indexed.
- Trips that exist only in the database (for example Gadaikallu) open correctly but are still left out of the sitemap, which is an existing, tested rule. Their HTML starts as noindex. To make them searchable, add them to the static catalogue or extend the build.
- 27 state guide titles are still over 60 characters because the place names are long. Google may shorten them in results.

## Tests

- New: `scripts/test_seo_content.mjs`, 12 checks on titles, descriptions, headings, guide content, internal links, breadcrumbs and structured data.
- Updated: assertions in `test_seo_sitemap.mjs` and `test_site.mjs` that required the rewrites to use `/index.html` and `404.html` to be a copy of the homepage. Those assertions described the fault itself.
- Result: 45 of 45 test scripts pass, run on a copy of the project with outside network access blocked.
