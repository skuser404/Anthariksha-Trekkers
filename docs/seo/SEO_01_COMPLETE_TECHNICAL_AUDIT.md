# SEO 01: Complete technical audit

Date: 20 December 2026. Scope: the live site (antharikshatrekkers.com, commit `e49853b`) and the repository working tree.

Method: all 250 sitemap URLs were fetched as raw HTML, the view a crawler gets before JavaScript runs. Ten representative pages were rendered in headless Edge as a 390 px phone with 4x CPU slowdown and 1.6 Mbps / 150 ms network. These are single lab runs, not field data. Search Console was not available.

## Summary

The foundation is sound: every sitemap URL returns 200, with a unique title, a unique description, one H1, readable HTML without JavaScript and (except the homepage) a canonical. The problems are in what happens after React starts, in thin destination pages, and in speed.

## Findings

| # | Priority | Finding | Evidence |
|---|---|---|---|
| A1 | High | Destination pages show internal notes to visitors: "DEMO (UNVERIFIED)", "Pending verification & backend data", "CONTENT_DESTINATIONS" | Live `/destinations/dst-kudremukh` |
| A2 | High | Layout shift is about 0.30 on inner pages (good is 0.1 or less). The loading placeholder is 70% of the screen high, so the footer shows and then jumps | 8 of 10 pages rendered |
| A3 | High | Largest Contentful Paint is 8 to 14 s on most image-led pages (good is 2.5 s or less). Every page preloads the homepage hero image, not its own | Lab render |
| A4 | High | All app rewrites return 404. `/login`, `/control-room`, `/search` and others display correctly but with status 404 | Live status checks |
| A5 | High | Trek pages all render the H1 "Every trail we run, in one place" instead of the trek name | Live `/experiences/kudremukh` |
| A6 | High | After rendering, the trek description reads "Kudremukh Trek (, MODERATE) in India" because the page reads two fields that do not exist | `ExperiencesPage.jsx` |
| A7 | High | 43 explorer pages are thin (64 to 84 words of raw HTML) and follow one template | Raw crawl |
| A8 | High | Structured data says every trek is `InStock`, while the visible page says "Dates on request" | `prerender.mjs` |
| A9 | High | The uncommitted working tree crashes the homepage: `CloudMistLayer` is used but not imported. The live site is not affected | Local render |
| A10 | Medium | Good prerendered titles are replaced after rendering by weak ones ("Offers", "Experiences"); one page repeats the brand twice | Live render |
| A11 | Medium | Breadcrumb data is output twice, uses internal codes ("Dst Kudremukh", "Ka Chikkamagaluru") and links to addresses that do not exist (`/tamil-nadu/destinations`) | Live render |
| A12 | Medium | Structured data and descriptions from the first page stay in place after in-site navigation | Code reading |
| A13 | Medium | The raw homepage has no canonical, and 404 pages return the homepage's title and text without a raw noindex | Live fetch |
| A14 | Medium | 221 of 250 titles are over 60 characters and 36 descriptions are over 160 | Raw crawl (entities counted as written) |
| A15 | Medium | Published trips and places linked in the site return 404 on a direct visit, for example `/experiences/gadaikallu`, `/experiences/bandaje-ballalarayana-durga`, `/destinations/att-hampi` | 12 of 12 checked |
| A16 | Medium | There is no editorial section: no URL, template or content type for guides | Route list |
| A17 | Low | `public/` is 165 MB, including a 20.8 MB video and images up to 7.1 MB | File sizes |
| A18 | Low | Most images have no width and height attributes. Their containers reserve space, so this is not the main cause of layout shift | Live render |

## What is already correct

- HTTPS: `http://`, `www` and the Vercel address redirect permanently (308).
- Trailing slashes redirect to one form.
- `robots.txt` blocks only the four staff portal paths. Account pages stay crawlable but send `X-Robots-Tag: noindex`, which is the right combination.
- The sitemap contains no private, duplicate, redirected or failing URL.
- Filters and searches use query strings, and their canonical points to the clean page. There is no pagination.
- Open Graph and X card tags exist on every page. All images rendered in the sample have an alt attribute.
- Hashed assets are cached for a year, images for a week.
- No tracking or analytics scripts are present.

## Public routes

| Group | Count in sitemap | Indexable |
|---|---|---|
| Fixed pages (home, listings, information, legal) | 20 | Yes |
| `/experiences/<trek>` | 25 | Yes |
| `/destinations/<place>` | 44 | Yes, but most are thin (A7) |
| State guides for Tamil Nadu, Kerala, Maharashtra, Andhra Pradesh | 161 | Yes |
| Login, account, bookings, wishlist, search, review, unsubscribe, certificate check | 0 | No (noindex) |
| Staff portals | 0 | No (noindex and blocked) |

## Catalogue facts that need owner confirmation

The catalogue file itself says altitude, distance and duration "were never independently verified". Specific conflicts found:

| Trek | Conflict |
|---|---|
| Netravati | Altitude is 1,513 m in one field and 1,520 m in the highlights. The catalogue says 20 km; other operators publish 12 to 18 km |
| Netravati | The region is "Samse" in the code and "Charmadi" on the live site |
| Mullayanagiri | The catalogue says 8 km; published guides give 3 to 4 km one way |
| Kyatanamakki | The catalogue says 5 km and Easy; one operator publishes 11 km and Moderate to Challenging |
| Mertigutta (Merthi Gudda) | No published listing or place page exists, so no page can be written yet |

## Core Web Vitals baseline (lab, live site)

| Page | LCP | CLS | Data transferred |
|---|---|---|---|
| `/` | 1.7 s | 0.003 | 1,326 KB |
| `/experiences/kudremukh` | 7.9 s | 0.321 | 2,403 KB |
| `/destinations/dst-kudremukh` | 9.2 s | 0.305 | 854 KB |
| `/destinations/ka-chikkamagaluru` | 14.1 s | 0.300 | 1,871 KB |
| `/experiences` | 14.3 s | 0.300 | 1,752 KB |
| `/gallery` | 12.2 s | 0.306 | 885 KB |
| `/offers` | 8.3 s | 0.321 | 616 KB |
| `/new-year-gokarna-2027` | 8.9 s | 0.301 | 770 KB |
| `/tamil-nadu/destinations/shore-temple-mahabalipuram` | 1.8 s | 0.303 | 1,052 KB |
| `/login` | 8.0 s | 0.099 | 647 KB |

INP needs real visitors and cannot be measured this way.
