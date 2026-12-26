# 30: SEO implementation and acceptance checklist

**Date:** 24 December 2026

**Status values:**

- **COMPLETE**
- **PARTIALLY COMPLETE**
- **BLOCKED**
- **PENDING GOOGLE**
- **PENDING OWNER**
- **PENDING ENGINEERING**
- **NOT STARTED**

**"Where"** says where the evidence is:

- **Live:** verified on `https://antharikshatrekkers.com` on 24 Dec 2026.
- **Branch:** done on an uncommitted SEO branch, not live.
- **Local:** verified on a local build only.

A branch item reaches Google only after D-01 (doc 33).

**Scoring used in doc 28 §16:** COMPLETE = 1, PARTIALLY COMPLETE = 0.5, every other status = 0. The "live" score counts only items whose Where is Live.

## 1. Technical SEO

| ID | Item | Status | Where | Evidence | Acceptance criterion | Next step |
|---|---|---|---|---|---|---|
| T-01 | Sitemap lists only 200, self-canonical, indexable URLs | COMPLETE | Live | 217/217 (doc 29 §6) | 0 exceptions | Re-check after each release |
| T-02 | `robots.txt` allows public pages and names the sitemap | COMPLETE | Live | `scratchpad/dg28/robots.txt` | — | — |
| T-03 | Self-canonical on every sitemap URL | COMPLETE | Live | 217/217 | — | — |
| T-04 | Exactly one H1 in static HTML | COMPLETE | Live | 217/217 | — | — |
| T-05 | Unique titles and descriptions | COMPLETE | Live | 0 duplicate titles, 0 duplicate descriptions | — | — |
| T-06 | `http`, `www`, `vercel.app`, trailing slash and old paths redirect in one hop | COMPLETE | Live | doc 29 §3 D | No chains, no loops | — |
| T-07 | Customer and account pages are noindex | COMPLETE | Live | `X-Robots-Tag` + meta on 9 paths | — | — |
| T-08 | Unknown `/experiences/<slug>` stays noindex after the app loads | PARTIALLY COMPLETE | Branch (Sprint A A5) | **Live defect:** robots removed, self-canonical, listing content | Rendered unknown slug: `noindex`, no canonical, online and offline | D-01, E-01, E-02 |
| T-09 | Static links to the legal pages | PARTIALLY COMPLETE | Branch (Sprint A A7) | Live: 7 legal pages have 0 static inbound links; branch: 216 | — | D-01 |
| T-10 | One brand entity in structured data | PARTIALLY COMPLETE | Branch (Sprint A A4) | `@id` links done; `alternateName`, `sameAs` and logo wait for D-19 | — | D-01, D-19 |
| T-11 | State guides: the same title and description before and after the app loads | PARTIALLY COMPLETE | Branch (Sprint B1) | Live: titles differ (Phase 2 fixes them on its branch) and descriptions differ. Local B1: static = runtime on 7 sampled pages; builder equality on all 161 | Rendered = static for every state page | D-01 |
| T-12 | State guides: internal links | PARTIALLY COMPLETE | Branch (Sprint B1) | Static inbound median 1 → 5 (local build) | Median > 1 | D-01, then measure "Discovered" in Search Console |
| T-13 | Priority treks linked from every fixed page | PARTIALLY COMPLETE | Branch (Sprint B1) | Kyatanamakki static inbound 4 → 23 (local build) | Each priority trek ≥ 20 | D-01 |
| T-14 | No staff URL in Google's index | PENDING OWNER | — | Search Console e-mail, 14 Dec 2026 | Removal done; E-05 shipped | D-11, E-05 |
| T-15 | Alias domain `.in` resolves and redirects, or is retired | PENDING OWNER | — | NXDOMAIN, 24 Dec 2026 | Decision recorded and config matches | D-08, E-11 |
| T-16 | Fixed pages have page-specific static content | PENDING ENGINEERING | — | Static similarity 0.64–0.80 | Below 0.4 | E-06 |
| T-17 | Static H1 = rendered H1 | PENDING OWNER | — | Mismatch on 12 fixed pages and the homepage | Equal on every fixed page | D-06, E-07 |
| T-18 | `<lastmod>` on every sitemap URL, or deliberately absent | PENDING ENGINEERING | — | 39 without `lastmod` | — | E-08 |
| T-19 | No failing backend requests on public pages | PENDING ENGINEERING | — | 4 Supabase 404s on every page | 0 | E-03 |
| T-20 | Core Web Vitals | PARTIALLY COMPLETE | Branch (Phase 2) | Lab improvements in Phase 2 (doc 16, SEO_16). **No field data yet:** too new for the Chrome UX Report; Search Console's CWV report needs traffic | "Good" in Search Console's CWV report | D-01; PENDING GOOGLE for field data |
| T-21 | Mobile layout: no horizontal overflow | COMPLETE | Local | 25 trek routes (doc 77), 7 B1 pages: overflow 0 | — | Re-check on Preview |
| T-22 | Structured data valid | PARTIALLY COMPLETE | Live | Every JSON-LD block parses; types TravelAgency, WebSite, BreadcrumbList, TouristTrip, TouristDestination. **Rich Results Test not run** | 0 errors in Google's Rich Results Test for one page of each type | Owner or Claude runs it on the Preview |
| T-23 | Image `alt` text | PENDING ENGINEERING | — | 2–7 images without `alt` per rendered page | Content images have `alt` | E-09 |

## 2. Indexing and Search Console

| ID | Item | Status | Where | Evidence | Next step |
|---|---|---|---|---|---|
| I-01 | Baseline recorded with its sources | COMPLETE | — | doc 29 §0, doc 32 §2 | — |
| I-02 | Per-URL export for every reason | PENDING OWNER | — | Not available | D-02 |
| I-03 | Per-URL classification | PARTIALLY COMPLETE | Live | 217 sitemap URLs plus 31 other URLs classified by crawl; Search Console reason unknown | Join with the export (doc 29 §5) |
| I-04 | Reason-level diagnosis and actions | COMPLETE | — | doc 29 §2–§3 | Confirm with the export |
| I-05 | Indexing requests for P1 pages | PENDING OWNER | — | Not requested: no access, and the fixes aren't live | After D-01 and D-02 |
| I-06 | Google's decisions tracked per URL | PENDING GOOGLE | — | — | Weekly, doc 32 |
| I-07 | "Crawled – currently not indexed" validation | COMPLETE | Live (Google) | 14 pages validated as fixed, 20 Dec 2026 (Search Console e-mail) | — |

## 3. On-page SEO

| ID | Item | Status | Where | Evidence | Next step |
|---|---|---|---|---|---|
| O-01 | Trek page titles within 60 characters and unique | COMPLETE | Live | 25/25 | — |
| O-02 | State-guide titles: no repeated district; long names fall back to shorter forms | PARTIALLY COMPLETE | Branch (B1) | 16 repeated districts fixed; titles that stay over 60 characters are the bare place name | D-01 |
| O-03 | Meta descriptions within 158 characters and unique | COMPLETE | Live | 217/217 | — |
| O-04 | Homepage H1 on topic | PENDING OWNER | — | Rendered H1 mentions the Himalayas | D-06 |
| O-05 | Trek facts consistent across sources | PENDING OWNER | — | Kyatanamakki and Netravati conflicts | D-04, D-05, E-04 |
| O-06 | Regulated and safety claims match the claim register | PENDING OWNER | — | C-05, C-08, C-14, C-15, C-17 open | D-03, D-10, D-12, D-13, D-21 |
| O-07 | Open Graph and Twitter tags | COMPLETE | Live | 217/217 have `og:title`, `og:image` and `twitter:card` | — |
| O-08 | Breadcrumb structured data | COMPLETE | Live | 216/216 non-home pages | — |
| O-09 | Priority destination plans (Kudremukh, Netravati, Kyatanamakki) | COMPLETE | — | doc 28 §5 | — |
| O-10 | Priority destination content on the site | PENDING OWNER | — | Needs D-04, D-05, D-12; drafts in doc 28 §5 use only claim-register "Publish" rows | Owner confirms facts, then Antigravity publishes |
| O-11 | Heading structure on rendered pages (one H1, then H2 sections) | PARTIALLY COMPLETE | Live | One H1 on every sampled page. **The 3 sampled trek pages (Kudremukh, Netravati, Kyatanamakki; one component renders all 25), `/experiences` and `/pricing` have no H2 after the app loads:** the H1 is followed by H3 trek cards, and section titles (highlights, itinerary, plan) are not headings. The static HTML of the same pages has them as H2 | E-13 |

## 4. Content

| ID | Item | Status | Where | Evidence | Next step |
|---|---|---|---|---|---|
| C-01 | 90-day editorial plan with an evidence workflow | COMPLETE | — | doc 27 | — |
| C-02 | New guide pages (`/guides/*`, W2–W8) | PENDING ENGINEERING | — | Routes not registered (doc 27 A5) | E-12; owner facts |
| C-03 | FAQ drafts for the priority destinations | PARTIALLY COMPLETE | — | doc 28 §5.4: answers limited to "Publish" claims; operational answers wait for the owner | D-12, D-22 |
| C-04 | Claim register rechecked | PARTIALLY COMPLETE | — | Read 23 Dec 2026; weekly Skandagiri recheck due 30 Dec | Recheck 30 Dec |

## 5. Local SEO

| ID | Item | Status | Where | Evidence | Next step |
|---|---|---|---|---|---|
| L-01 | GBP field checklist and descriptions drafted | COMPLETE | — | doc 24 §6.1; profile description in doc 31 §2.6 | — |
| L-02 | GBP audited against the live profile | BLOCKED | — | No access | D-15 |
| L-03 | NAP consistency on the website | PARTIALLY COMPLETE | Live | +91 99027 04361 everywhere except the Gokarna campaign | D-07 |
| L-04 | Review-request and response process | COMPLETE | — | doc 24 §6.3 | Owner adopts it (D-23) |
| L-05 | Bengaluru landing or service-area content | PENDING OWNER | — | Needs an address or service-area decision | D-15 |
| L-06 | Citations (directories) | BLOCKED | — | Wait for D-07 and D-15 so the details are final | — |

## 6. Acceptance gate for the SEO release (Preview, then Production)

All must pass on the **Preview** URL before the owner promotes it:

1. `node scripts/test_seo_sitemap.mjs`, `test_seo_content`, `test_seo_sprint_a` and `test_seo_sprint_b1 dist` pass. `test_site` shows only the known Step 22 line-ending failure.
2. A browser check of an unknown trek slug: `noindex` stays after the app loads, with the backend reachable and with it blocked.
3. A browser check of 7 state pages: the rendered title and description equal the static ones (`dg28_b1_render.mjs` method).
4. `npm run scan:secrets`: 0 blocking.
5. Search Console URL Inspection (live test) of `/`, `/experiences/kudremukh`, `/experiences/kyatanamakki` and one state-guide page: "URL is available to Google", with the user canonical equal to the Google canonical.
6. After the release: a live re-crawl (doc 29 §5 step 6) shows 0 regressions in T-01 to T-07.
