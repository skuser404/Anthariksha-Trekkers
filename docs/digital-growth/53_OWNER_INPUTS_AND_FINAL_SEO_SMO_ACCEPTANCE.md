# 53 · Owner-Input Register and Final SEO & SMO Acceptance Report

**Programme:** Master SEO & SMO Completion Programme, deliverables 14 and 15
**Prepared:** 25 Dec 2026, by Claude. Read-only against the code, the site and every external account.
**Requirement-level register:** [templates/seo_smo_acceptance_register.csv](templates/seo_smo_acceptance_register.csv). Each of its 69 rows has an implementation record, evidence, validation result, owner, dependency and status.

---

## 1. Verdict

| Measure | Result |
|---|---|
| Requirements verified **completed** | **39 of 69 = 56.5%** |
| Partially completed | 18 (26.1%) |
| Pending owner approval | 7 (10.1%) |
| Blocked | 5 (7.2%) |
| Programme deliverables that exist (docs 49–53 + 10 new CSVs) | 15 of 15 |
| SEO/SMO changes **live on antharikshatrekkers.com** from this programme | **0**. Production is still `0aabbc8` (TS-20); nothing was published under the brief's rules |

**What the 56.5% means.** Most of the completed rows are audits, registers, strategies and calendars: the work that could be done without the owner. The work that changes rankings or enquiries is in the other 30 rows:
- publishing content;
- fixing facts;
- the GBP;
- shipping the release;
- posting on social.

Every one of those rows waits on an owner decision listed in §3. No ranking outcome is promised.

## 2. Status by phase

| Phase | Done | Partial | Pending approval | Blocked | Main dependency |
|---|---|---|---|---|---|
| 1 Audit (17) | 13 | 3 | — | 1 | D-02 (Search Console URL-level export), D-15 (GBP) |
| 2 Keywords (5) | 4 | — | — | 1 | D-02 (no volume data) |
| 3 On-page (13) | 6 | 7 | — | — | D-06, D-28, D-20, E-26..E-28, fact decisions |
| 4 Content (5) | 3 | 1 | 1 | — | D-38 approval, fact decisions |
| 5 Local (8) | 3 | 1 | 3 | 1 | D-15, D-07, D-23 |
| 6 AI search (6) | 1 | 4 | — | 1 | D-19, D-24, D-29, D-32 |
| 7 Off-page (3) | 2 | — | 1 | — | D-32, D-33, D-37 |
| 8 SMO (5) | 3 | 1 | 1 | — | D-14, D-20, D-38 |
| 9 CRO (3) | 2 | — | 1 | — | Approval for E-25..E-28 |
| 10 Measurement (2) | 1 | 1 | — | — | D-02, D-17 |
| Deliverables + release (2) | 1 | — | — | 1 | C-2, D-28, H-1 |

## 3. Owner-input register (deliverable 14)

The full register is [templates/owner_inputs.csv](templates/owner_inputs.csv): 40 items, covering every open decision D-01 to D-38 plus C-2 and H-1, each with what it unblocks. Factual items are detailed in [templates/fact_verification_register.csv](templates/fact_verification_register.csv) (18 rows).

New in this programme:
- D-32 trade registration
- D-33 commission marketplaces
- D-34 language pages
- D-35 Bandaje/Ballalarayana Durga page structure
- D-36 corporate offer
- D-37 partner list
- D-38 per-post approval

### The 10 answers that unblock the most

| # | ID | Question for the owner | Unblocks |
|---|---|---|---|
| 1 | C-2 + D-28 + H-1 | Approve the Vercel env rescoping, the SEO 42 patch (and who applies it), and the staging backup before SQL | The release, so every on-page fix goes live |
| 2 | D-03 | Skandagiri: stop "Year-round" and Book Now for dates after 1 Jan 2027? | TS-07; prevents bookings that cannot run |
| 3 | D-02 | Send same-day Search Console exports: every "not indexed" reason with URLs, Performance for the last 28 days, and Links | Real baselines, the volume evidence column, backlinks |
| 4 | D-07 + D-13 | Gokarna: which phone; remove cliff-jump/swim wording | Gokarna content, NAP, social |
| 5 | D-04, D-05, D-31 | Kyatanamakki duration/grade/fare; Netravati base village; Manali fare | 3 trek pages, AI factual consistency |
| 6 | D-15 | GBP access or a screenshot walk-through of the 13 checks in doc 51 §2.1 | Local SEO, GBP posts, citations |
| 7 | D-06 | Homepage H1 | TS-08 |
| 8 | D-27 + D-35 | Gadaikallu and Bandaje/Ballalarayana Durga: offer them? one page or two? | KW-04, KW-05 cannibalisation |
| 9 | D-17 | Analytics choice | Every conversion metric |
| 10 | D-38 + D-14 + D-20 | Approve the first week of posts; confirm which accounts exist; share real media | The social calendar |

## 4. Engineering handoffs (Antigravity; need owner approval)

| ID | Change | Evidence |
|---|---|---|
| E-25 | Replace the Google Drive og:image URLs on Kyatanamakki (×2) and Narasimha Parvatha with self-hosted images | TS-05 |
| E-26 | Add internal links to the 4 weak pages | TS-09 |
| E-27 | Keep the trek-page sidebar CTA in view at ≤1440×900 | TS-26, doc 48 N-3 |
| E-28 | Gokarna NY27 sidebar `top` offset to clear the 159 px header | TS-27, doc 48 N-2 |
| (existing) E-23 | Replace runtime `?place=` links | TS-10 |
| (new, small) | Add `og:site_name` and `og:locale`, a 1200×630 default social image, and `test_seo_42` in CI | TS-14, TS-21 |

Claude did not change application code (rule: Antigravity owns engineering).

## 5. What was done in this programme (evidence)

| Work | Evidence |
|---|---|
| Rendered crawl of all 217 sitemap URLs on the release build (production database) | [onpage_register.csv](templates/onpage_register.csv): 0 render errors, 0 duplicate titles/descriptions, 0 missing alt in 1,337 images, 0 orphans, max depth 3 |
| Technical register | [technical_seo_issues.csv](templates/technical_seo_issues.csv): 30 issues (Critical 1, High 7, Medium 9, Low 5 open; 8 confirmed clean) |
| Keyword research for all 13 topics + URL map + cannibalisation | [keyword_workbook.csv](templates/keyword_workbook.csv), [50](50_KEYWORD_STRATEGY_AND_URL_MAP.md) |
| Fact checks against public sources | [fact_verification_register.csv](templates/fact_verification_register.csv), with source tiers |
| 90-day editorial calendar | [content_calendar_90d.csv](templates/content_calendar_90d.csv): 21 pieces |
| Local, AI and off-page | [51](51_CONTENT_LOCAL_AI_OFFPAGE_PLAN.md), plus [backlink_prospects.csv](templates/backlink_prospects.csv) (18 real prospects, no paid links) |
| SMO for 6 platforms + 90-day calendar | [52](52_SMO_CONVERSION_AND_MEASUREMENT.md) §1, plus [social_calendar_90d.csv](templates/social_calendar_90d.csv) (74 rows, none approved) |
| CRO journey review | [52](52_SMO_CONVERSION_AND_MEASUREMENT.md) §2 |
| KPI framework with labelled baselines | [kpi_framework.csv](templates/kpi_framework.csv) |

**Not done, by rule:**
- publishing;
- scheduling;
- messaging customers;
- changing GBP or social accounts;
- outreach;
- buying anything;
- editing application code;
- applying the patch;
- deploying.

**Not done, for lack of data:**
- search volumes;
- rankings;
- backlink counts;
- Core Web Vitals field data;
- GBP insights;
- social baselines.

All of these are labelled "no data". None was estimated.

## 6. Checks run before handover

| Check | Result |
|---|---|
| `npm run scan:secrets` (main checkout, 25 Dec) | 1,578 files scanned; 0 blocking; 1 INFO (publishable anon key in `dist`, public by design) |
| CSV structure | Every CSV has a consistent column count on every row (validated 25 Dec) |
| Private data | No personal email address in any new file |
| Existing documents and worktrees | Preserved. `social_calendar_30d.csv` was kept and is superseded for planning by the 90-day file. The SEO worktrees were untouched |
