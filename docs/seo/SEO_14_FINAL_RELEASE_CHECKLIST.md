# SEO 14: Final release checklist

Date: 21 December 2026. Branch `review/seo-phase-2`, commits `9d1cbc9` (code) and the report commit after it.

## Status

| Phase | Status | Notes |
|---|---|---|
| 1. SEO acceptance audit | Completed | All checks pass on the live site and on the branch. Two small fixes made (SEO_09) |
| 2. Owner content acceptance | Owner action required | Workbook ready. Six safety or legal items and many conflicting figures need a trek lead |
| 2. Mertigutta guide | Blocked | No listing exists. 13 items needed (SEO_09) |
| 3A. Homepage size increase | Completed | Cause found: two photos, not the SEO code |
| 3B. Shore Temple popup picture | Completed, partly | Picture 262 → 65 KB and loaded after the page. The popup is still the LCP element on phones: owner decision |
| 3C. LCP, CLS, INP | Completed, partly | Big download savings, desktop CLS fixed, phone LCP unchanged. Lab figures only |
| 4. Preview preparation | Completed | Branch ready and checked locally |
| 4. Preview validation | Owner action required | Needs approval to push the branch |
| 5. Search Console | Owner action required | Guide written (SEO_12). Nothing connected |
| 6. Keyword and content plan | Completed | SEO_13. No search volumes, because no keyword data was available |
| 7. Final tests | Completed, 1 failure | 44 of 45 scripts pass on a clean copy of the commit. The failure is an outdated test, explained below |
| 8. Reports | Completed | SEO_09 to SEO_14 |

## Tests

| Check | Result |
|---|---|
| Staging build of the commit, from a clean copy | Passed. 217 pages and 217 sitemap addresses |
| 45 test scripts, network blocked, on the clean copy | 44 passed, 1 failed |
| New `scripts/test_seo_performance.mjs` | 10 passed |
| SEO sitemap test with the build checked | 18 passed |
| SEO content test | 12 passed |
| Static audit of 217 pages, and browser check of 121 | Passed (SEO_09) |
| Route and refresh check, 18 addresses, local and live | All identical (SEO_11) |
| Secret scan | 0 blocking findings. Only the public Supabase key, which is public by design |
| `git diff --check` | Clean |

**No test was changed.** One test was added.

**The failing test:** `test_ny27_static_availability.mjs`, check U-1. It fails the same way on the live commit `0aabbc8` without these changes. It compares `trekCatalog.js` with the last commit plus one image change it expects to be uncommitted. That change was committed in `7819831`, together with the test, so the check fails on every clean checkout. A developer should point it at the commit before `7819831` or remove U-1. It was left as it is.

Three other scripts failed in the first worktree only. They passed in the clean copy, once it had the line endings of the main folder and the git-ignored SQL folder they read.

## Owner actions, in order

1. **Settle the Priority 1 items in SEO_09.** Kumara Parvatha overnight stay, the 2027 fire closures, Skandagiri start times, Mullayanagiri registration and forest guides. Stop selling anything that breaks a current rule.
2. **Have trek leads sign the 11 guide checklists** and correct the listings.
3. **Approve pushing `review/seo-phase-2` to GitHub** so Vercel builds a preview.
4. Run the preview checks in SEO_11.
5. Approve production separately, after the preview passes.
6. Verify the domain in Search Console and submit the sitemap (SEO_12).
7. Decide: when the offer popup opens; whether to keep the loading screen; whether to add Google Analytics.
8. In the Theme Studio, choose one Christmas hero picture. Upload the Kyatanamakki card picture again as JPEG or WebP.
9. Decide where articles will live, then start the calendar in SEO_13.

## Developer actions

| Item | Priority |
|---|---|
| Fix or remove check U-1 in `test_ny27_static_availability.mjs` | Medium |
| Show trek details in the page on direct visits, to bring phone LCP down from about 7.7 s | Medium |
| Load lower homepage sections when needed | Medium |
| Add an articles section with author and dates | When the owner decides |
| Keep noindex on `/experiences/<unknown>` after the app starts, without hiding database-only treks | Low |
| Shorten the 27 long state-guide titles | Low |
| Compress or remove unused files in `public/` | Low |

## Before production

- [ ] Priority 1 content items settled
- [ ] Preview checks in SEO_11 passed
- [ ] Phone check of the homepage, a trek, a guide and the offer popup
- [ ] Owner approval for production
- [ ] After release: the 18 addresses in SEO_11 checked on the live domain
- [ ] After release: PageSpeed Insights on the homepage and one trek, phone and desktop
- [ ] After release: sitemap submitted in Search Console

## How to undo it

Every change is in commit `9d1cbc9`. To undo it after release, revert that commit and deploy again. No database, Supabase setting or environment variable was changed, so nothing else needs undoing.

## What was not done

- Nothing pushed, deployed or published, and no SQL run.
- No Google tool used: no Search Console, Rich Results Test or PageSpeed Insights.
- No real phones, Safari or screen readers.
- No signed-in booking tested in a browser. The booking and sign-in code was not changed, and their tests pass.
- No figures in the trip content changed.
