# 49 · Complete SEO Audit and Technical SEO Register

**Programme:** Master SEO & SMO Completion Programme, Phase 1 (and deliverables 1, 4, 5)
**Prepared:** 25 Dec 2026, by Claude. Read-only against the site and the code. No application code, accounts or settings were changed.
**What was audited:** a local production build of the release branch `release/anthariksha-dec-2026` (HEAD `9c5dda3`), built with the production database as the sitemap source and served locally on 25 Dec. Every sitemap URL (217) was rendered in Chrome after JavaScript ran. The live site still runs `0aabbc8` (TS-20), so these results describe what the release *will* serve, not what Google sees today.

**Not repeated here:** doc 42 (findings F-1 to F-26), doc 43 (Antigravity's technical report), doc 44 (Search Console recovery) and doc 48 (release audit). Where an issue is already recorded there, this doc gives its register ID and a pointer.

---

## 1. Deliverable index (all 15 programme deliverables)

| # | Deliverable | File(s) | Status |
|---|---|---|---|
| 1 | Complete SEO audit report | this doc | Completed |
| 2 | Keyword research workbook | [templates/keyword_workbook.csv](templates/keyword_workbook.csv) + [50](50_KEYWORD_STRATEGY_AND_URL_MAP.md) §1 | Completed (search volumes: no data) |
| 3 | Keyword-to-URL map | [50](50_KEYWORD_STRATEGY_AND_URL_MAP.md) §2 | Completed |
| 4 | On-page optimisation register | [templates/onpage_register.csv](templates/onpage_register.csv) (217 URLs × 31 columns) | Completed |
| 5 | Technical SEO issue register | [templates/technical_seo_issues.csv](templates/technical_seo_issues.csv) (30 issues) | Completed |
| 6 | Content strategy + 90-day editorial calendar | [51](51_CONTENT_LOCAL_AI_OFFPAGE_PLAN.md) §1 + [templates/content_calendar_90d.csv](templates/content_calendar_90d.csv) | Completed |
| 7 | Local SEO plan | [51](51_CONTENT_LOCAL_AI_OFFPAGE_PLAN.md) §2 | Completed (GBP itself not audited, no access) |
| 8 | AI search optimisation report | [51](51_CONTENT_LOCAL_AI_OFFPAGE_PLAN.md) §3 (extends docs 37 and 45) | Completed |
| 9 | Off-page / backlink strategy | [51](51_CONTENT_LOCAL_AI_OFFPAGE_PLAN.md) §4 + [templates/backlink_prospects.csv](templates/backlink_prospects.csv) | Completed |
| 10 | SMO strategy | [52](52_SMO_CONVERSION_AND_MEASUREMENT.md) §1 | Completed |
| 11 | 90-day social calendar | [templates/social_calendar_90d.csv](templates/social_calendar_90d.csv) (74 rows) | Completed (nothing scheduled) |
| 12 | Conversion optimisation report | [52](52_SMO_CONVERSION_AND_MEASUREMENT.md) §2 | Completed |
| 13 | KPI measurement framework | [52](52_SMO_CONVERSION_AND_MEASUREMENT.md) §3 + [templates/kpi_framework.csv](templates/kpi_framework.csv) | Completed (most baselines missing) |
| 14 | Owner-input register | [templates/owner_inputs.csv](templates/owner_inputs.csv) + [templates/fact_verification_register.csv](templates/fact_verification_register.csv) | Completed |
| 15 | Final acceptance report | [53](53_OWNER_INPUTS_AND_FINAL_SEO_SMO_ACCEPTANCE.md) + [templates/seo_smo_acceptance_register.csv](templates/seo_smo_acceptance_register.csv) | Completed |

## 2. Audit results by category

Severity scale: **Critical** means pages that should not be indexed can be indexed, or the release cannot ship. **High** means it affects rankings, trust or conversion on priority pages. **Medium** means a real defect with limited reach. **Low** means hygiene.

The register has 30 issues. 22 are open: Critical 1, High 7, Medium 9, Low 5. The other 8 are confirmed clean.

### 2.1 Technical SEO

| ID | Finding | Severity | Status |
|---|---|---|---|
| TS-01 | Unknown state slugs (for example `/xx/destinations`) become indexable after JavaScript runs, with canonical, og:url and JSON-LD. Fixed by the SEO 42 patch, which is verified in doc 48 §4 but not applied | Critical | Implemented, not applied (D-28) |
| TS-02 | Treks that exist only in the database (Gadaikallu, Bandaje–Ballalarayana Durga) are neither prerendered nor in the sitemap | High | Owner decision D-27 |
| TS-04 | Sitemap guard (part of the same patch) | Medium | Implemented, not applied |
| TS-17 | robots.txt allows all public routes, disallows the 4 staff portals, and declares the sitemap. Customer pages rely on `X-Robots-Tag: noindex` | — | OK |
| TS-20 | Production is still on `0aabbc8`, so none of the release fixes are live | High | Blocked (C-2, D-28, H-1) |
| TS-21 | `test_seo_42` is not in CI | Low | Not started |
| TS-22 | Core Web Vitals not measured on the live site. Media in the build totals 171.67 MB | Medium | Not started (needs PageSpeed or CrUX) |

### 2.2 On-page (217 URLs)

| Check | Result |
|---|---|
| Titles | 217 unique. 10 are over 60 characters (TS-11, accepted: Google rewrites rather than penalises) |
| Meta descriptions | 217 unique. None shorter than 70 or longer than 160 characters |
| H1 | Exactly one on every page. No heading-level skips. The **homepage H1 reads "…Celebrate the Holidays in the Himalayas"** (seasonal theme) on a Karnataka-focused site (TS-08, D-06) |
| Canonical | Self-referencing on all 217 valid pages |
| Open Graph / Twitter | Present on 217. `summary_large_image` everywhere, but the default image is the square logo and `og:site_name` / `og:locale` are missing (TS-14). Three pages switch og:image to Google Drive URLs at runtime (Kyatanamakki ×2, Narasimha Parvatha; TS-05) |
| Structured data | TravelAgency 217, BreadcrumbList 216 (not on home), TouristTrip 54, TouristDestination 135, WebSite 1. No Offer or AggregateRating, which is deliberate: no fake ratings (TS-16) |
| CTAs | All 25 trek pages show Book/Enquire and a price. Skandagiri still shows **Book Now and "Year-round"** despite the 1 Jan 2027 suspension (TS-07, D-03) |

The per-URL detail is in [templates/onpage_register.csv](templates/onpage_register.csv). Each row has an `issues`, `severity`, `owner` and `status` column.

### 2.3 Indexability and canonicalisation

- On the site side the build is clean: 217 sitemap URLs, all prerendered, 0 noindex in the sitemap. The `app-shell.html` fallback is noindex. Doc 48 §4 (N-8) withdraws doc 42's suggested root cause for the "noindex in sitemap" alert.
- On the Google side it is unknown which of the 94 URLs flagged on 13 Dec are still excluded, because only the 23 Dec aggregate export exists (65 indexed / 193 not indexed: 154 / 30 / 5 / 3 / 1). TS-03 is blocked on D-02.

### 2.4 Search Console and Analytics

| Source | Available | Gap |
|---|---|---|
| Search Console Coverage export, 23 Dec | Yes. Aggregate only (doc 44) | No URL list per reason |
| Search Console Performance | 34 clicks / 123 impressions (13–18 Dec, doc 21) | No query or page breakdown, so search volume cannot be derived |
| GA4 or other analytics | **None installed** (TS-29) | No sessions, sources or conversion data. D-17 |
| Bing Webmaster Tools | Not verified (TS-30) | D-26 |

### 2.5 Content

The median rendered word count is 586 on trek pages (minimum 498), 545 on Karnataka guides and 507 on state items. **`/faq` has 157 words**, which is the thinnest page that matters for trust and AI answers (W20).

None of the guide-type intents (permits, beginner treks, season closures, genuine operator, monsoon) has a page yet. They are planned in [content_calendar_90d.csv](templates/content_calendar_90d.csv). 18 factual conflicts between the static catalogue and the runtime database are logged in [fact_verification_register.csv](templates/fact_verification_register.csv).

### 2.6 Images

- 1,337 rendered images. 0 missing alt, 0 empty alt on content images, 0 generic filenames (TS-23).
- 122 pages hotlink Wikimedia images, all with an on-page "photo & credits" CC BY-SA attribution (TS-24, Low). Self-hosting is optional.
- The Drive og:images (TS-05) should be replaced with own photos (D-20, E-25).

### 2.7 Mobile

Doc 48 checked 110 layouts across viewports, and all 110 passed for overflow and tap targets (TS-25). Two conversion defects remain:
- **TS-27 (High):** the Gokarna New Year sidebar is `lg:top-24` (96 px) under a 159 px header, so its top is hidden.
- **TS-26 (Medium):** the trek sidebar CTA is visible in only 2–3 of 15 samples at 1440×900 or smaller.

### 2.8 International and multilingual

Every page has `lang="en"` and one `hreflang="en-IN"`. No other language versions exist. Kannada pages are recommended only with human-reviewed translations (TS-28, D-34). `antharikshatrekkers.in` does not resolve (TS-19, D-08).

### 2.9 Internal links, broken links and orphans

- Link graph from the rendered pages: 0 broken internal links, 0 orphans, 0 unreachable pages. Click depth is at most 3 (1 / 46 / 166 / 4 pages at depths 0 / 1 / 2 / 3).
- Four pages have one inbound link or fewer (TS-09, E-26): `/new-year-gokarna-2027`, `/experiences/wayanad`, `/experiences/manali`, `/tamil-nadu/destinations/point-calimere-wildlife-sanctuary`.
- Some legacy `?place=` links remain (TS-10, Low).

### 2.10 Duplicates and cannibalisation

There are no duplicate titles or descriptions (TS-12). Intent cannibalisation is analysed in [50](50_KEYWORD_STRATEGY_AND_URL_MAP.md) §3. The live risks are:
- Bandaje / Ballalarayana Durga across 3 URLs;
- the name confusion between Gadaikallu and Gangadikal;
- trek page vs destination guide (the rule from doc 22 holds).

### 2.11 Off-page, local, AI search and competitors

These are covered in [51](51_CONTENT_LOCAL_AI_OFFPAGE_PLAN.md). In short:
- **Off-page:** no Links-report export exists, so referring domains are unknown and none were invented.
- **Local:** the Google Business Profile has not been audited (no access, D-15). There is one phone conflict on Gokarna campaign copy (D-07).
- **AI search:** technically eligible (prerendered HTML, schema, crawlable). Weak on entity links (`sameAs`, D-19) and on verifiable trust claims (D-24, D-32).
- **Competitors:** analysed qualitatively in doc 09 and doc 22 §4, plus the 22–25 Dec web checks noted in the keyword workbook. No rank data.

## 3. Method and evidence

| Step | Tool | Output |
|---|---|---|
| Build | `vite build` + `scripts/sitemap.mjs` (production database, anon key) + `scripts/prerender.mjs`, in a scratch copy | 217 prerendered pages |
| Render crawl | Playwright + system Chrome, every sitemap URL, after network idle | per-URL title, meta, OG, Twitter, JSON-LD, H1–H3, words, images and alt, internal links, CTA flags |
| Link graph | Built from the rendered anchors | orphans, depth, inbound counts |
| Prior probes | doc 48 hydration, responsive and sticky-CTA probes | TS-01, TS-25 to TS-27 |
| External facts | Public web pages (Forest Department portal reports, Karnataka Tourism, press) | [fact_verification_register.csv](templates/fact_verification_register.csv), with source tier |

Not measured: rankings, search volume, Core Web Vitals field data, backlinks, Google Business Profile insights. Each is labelled "no data" in the registers. None was estimated.
