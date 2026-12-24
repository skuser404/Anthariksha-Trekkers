# SEO 11: Vercel preview validation

Date: 21 December 2026. Status: **pushed; the preview build failed in Vercel's Preview settings** (the staging check stops it, as it has for every preview since 18 December). The fix, the commands and an automated version of the checks below are in [SEO_15](SEO_15_PREVIEW_EXECUTION_RUNBOOK.md).

## 1. The review branch

| Item | Value |
|---|---|
| Branch | `review/seo-phase-2`, pushed to GitHub at `d778a8e` on 21 December |
| Based on | `0aabbc8`, the live production commit |
| Code commit | `9d1cbc9`: 93 files: 68 new WebP pictures (7.6 MB), 2 smaller copies of existing pictures, 22 changed code files and 1 new test |
| Later commits | `d9acc3c` reports; `d778a8e` test fix (U-1 in `test_ny27_static_availability`) |
| Working folder | A separate Git worktree, `D:\AT\anthariksha-seo-phase2` |

The main project folder was not touched. At the time of writing it had uncommitted review-system work: `package.json`, `package-lock.json`, three review files, Staging SQL 103, 103V, 103R, 104, 104V and 104R, and reports 72 to 76. **None of those files is in this branch, and the branch changes none of them.** Every file was added by name.

Not in the branch: environment files, `node_modules`, SQL, security or review-migration work, and the storage check script.

## 2. How Vercel builds it

`npm run build` reads `VERCEL_ENV`. A preview builds with `--mode staging` and uses the Staging database. If the Preview environment is still set to the production database, the build stops on purpose. A preview cannot change production data.

Two things differ on a preview and are expected:

- Vercel adds `X-Robots-Tag: noindex` to preview addresses, so search engines ignore them.
- Canonical links still point to `https://antharikshatrekkers.com`. That is correct.

If Vercel Authentication protects previews, open the address while signed in to Vercel. Tools outside your browser will get 401.

## 3. Local results

Tested on the local build with the same rules as `vercel.json`, and on the live site. All results were identical.

| Address | Status | Robots | Canonical |
|---|---|---|---|
| `/` | 200 | indexable | `/` |
| `/login` | 200 | noindex (header and page) | none |
| `/control-room` | 200 | noindex, nofollow, noarchive, nosnippet; robots.txt disallows it | none |
| `/trek-lead` | 200 | same as Control Room | none |
| `/search` | 200 | noindex | none |
| `/my-bookings` | 200 | noindex | none |
| `/experiences/gadaikallu` | 200 | noindex, the app loads the trip | none |
| `/experiences/kudremukh` | 200 | indexable | itself |
| `/destinations/dst-kudremukh` | 200 | indexable | itself |
| `/destinations/ka-chikkamagaluru` | 200 | indexable | itself |
| `/destinations/dst-tadiandamol` | 200 | noindex, follow | none |
| `/tamil-nadu` | 200 | indexable | itself |
| `/destinations/dst-netravati?utm_source=x` | 200 | indexable | without the parameter |
| `/sitemap.xml` | 200 | | 217 addresses |
| `/robots.txt` | 200 | | names the sitemap |
| `/refund-policy` | 308 to `/cancellation-refund-policy` | | |
| `/gallery/` | 308 to `/gallery` | | |
| `/no-such-page` | 404 | noindex | none |

A refresh is the same request as a first visit, so these results also cover refreshing.

Browser checks on the new build: no script errors on 121 pages, canonical and noindex unchanged after the app starts, the offer popup opens, closes and leads to sign-in.

## 4. Checks to run on the preview

`scripts/seo_preview_check.mjs` runs the automatable checks below against the preview, using a Protection Bypass secret read from an environment variable (SEO_15 step 9). The manual steps below remain for checks by eye.

Vercel shows the preview address on the GitHub commit or in the Vercel dashboard. Replace `PREVIEW` below with it.

**Direct visits and refresh.** Open each address in Section 3 in a private window, then refresh. Each should show the right page, not a blank one or the homepage.

**Status codes and redirects.** In PowerShell:

```powershell
$p = 'https://PREVIEW'
'/', '/login', '/control-room', '/search', '/experiences/gadaikallu', '/experiences/kudremukh', '/destinations/dst-kudremukh', '/tamil-nadu', '/sitemap.xml', '/robots.txt', '/refund-policy', '/no-such-page' | ForEach-Object {
  try { $r = Invoke-WebRequest "$p$_" -MaximumRedirection 0 -UseBasicParsing -ErrorAction Stop; "$($r.StatusCode) $_" }
  catch { "$($_.Exception.Response.StatusCode.value__) $_ $($_.Exception.Response.Headers['Location'])" }
}
```

Expected: 200 for all except `/refund-policy` (308) and `/no-such-page` (404).

**Canonical and robots.** Open the page source (Ctrl+U) on `/experiences/kudremukh`. Search for `canonical`: it must name the production address. Search for `robots`: there must be no noindex tag in the page. The preview header noindex is expected.

**Sitemap and robots.txt.** `/sitemap.xml` lists 217 production addresses. `robots.txt` names the production sitemap.

**Structured data.** In the [Rich Results Test](https://search.google.com/test/rich-results), choose **Code**, paste the page source of the homepage, one trek and one guide, and run it. Expect breadcrumbs and no errors. Previews with Vercel Authentication cannot be tested by address.

**Visual check on a phone.** Homepage, `/experiences`, one trek, the Kudremukh guide and Shore Temple. Check that pictures are sharp, the offer opens and closes, and "Redeem Offer" is full height.

## 5. Stop conditions

Do not promote the preview to production if any of these happen:

- Any address in Section 3 gives a different status
- A page shows the homepage text, or two canonical links
- `/control-room` or `/login` lose noindex
- The build log shows the env guard stopping, or a missing picture
- The offer cannot be closed

**Do not deploy to Production from this document.** Production needs a separate approval after the preview passes.
