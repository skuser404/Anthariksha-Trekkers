# SEO 15: Preview execution runbook

Date: 21 December 2026. For the owner, who runs these steps. Every step marked **You** needs your Vercel or GitHub sign-in. The other commands can also be run by Claude if you ask.

Nothing in this runbook deploys to Production, merges into `main`, changes Production settings, runs SQL or publishes content.

## 1. Where things stand

| Item | State |
|---|---|
| Branch on GitHub | `review/seo-phase-2` at `d778a8e`. It was pushed on 21 December with your approval |
| Commits on top of `main` (`0aabbc8`) | `9d1cbc9` code, `d9acc3c` reports, `d778a8e` test fix |
| GitHub `main` | `0aabbc8`, unchanged |
| Preview build | **Failed**: `dpl_HathcnZ4oyDoQCtvbhuYLp5ZGzo4` |
| New files, not committed | `scripts/seo_preview_check.mjs`, this file, `SEO_16_STARTUP_PERFORMANCE_PLAN.md`, an update to `SEO_11` |
| Full test suite on `d778a8e` | 45 of 45 scripts pass (clean copy, 21 December) |

### Why the preview failed

The build log could not be read without a Vercel sign-in, so this is the most likely cause, not a confirmed one. Step 1 confirms it.

- **Every preview has failed since 18 December**, including `0aabbc8`. That exact commit built successfully as Production three minutes later. The code is not the cause.
- **Failed previews stop 10–12 seconds after starting.** Production builds of the same commits take 22–35 seconds. The previews stop before any code is compiled.
- **A preview builds in staging mode** (`scripts/build.mjs`). At the very start, the staging check (`scripts/envGuard.mjs`) stops the build in either case:
  - the staging Supabase address and key are missing;
  - they point at Production.
- **The previous successful preview was on 1 December**, before previews were switched to staging mode (`e3ace29`, 6 December). No preview was built between then and 18 December.
- **The same commit builds locally in preview mode** with the staging settings: 217 pages and 217 sitemap addresses.

## 2. Vercel dashboard steps (**You**)

Project: `anthariksha-trekkers` in team `g-sunil-kumars-projects`.

### 2.1 Read the failed build log

1. Open vercel.com, then the project, then **Deployments**.
2. Filter by branch `review/seo-phase-2`. Open the deployment that shows **Error** (ID `HathcnZ4oyDoQCtvbhuYLp5ZGzo4`).
3. Open **Build Logs** and look for a line that starts with `[build] failed:`.

| Message after `[build] failed:` | Meaning | Fix in 2.2 |
|---|---|---|
| `Staging environment error: missing required variables (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)` | Preview has no Supabase settings | Add both |
| `Staging isolation error: VITE_APP_ENV=production cannot be used in staging mode.` | Preview shares Production's `VITE_APP_ENV` | Preview `VITE_APP_ENV` = `staging` |
| `Staging isolation error: staging mode cannot target production Supabase project (nyeuhreixmpajemmhhwb)` | Preview shares Production's Supabase address | Preview `VITE_SUPABASE_URL` = staging |
| `Staging isolation error: staging resolved unexpected Supabase project (…); expected …` | The address and `VITE_EXPECTED_SUPABASE_REF` disagree | Preview `VITE_EXPECTED_SUPABASE_REF` = `uygidabjpzbcmmgwnrku` |
| `Environment isolation error: unrecognized host …` or `must use HTTPS` | The address is not `https://<ref>.supabase.co` | Correct the address |
| Anything else (install error, missing file) | Not the staging check | Send the lines around it, with no keys, for diagnosis |

Several of these can apply at once. The check reports the first one it finds, so after each fix the next one may appear.

### 2.2 Set the Preview environment variables

Open **Settings**, then **Environment Variables**. For each name below, look at which environments the existing row covers.

| Name | Preview value | Notes |
|---|---|---|
| `VITE_SUPABASE_URL` | `https://uygidabjpzbcmmgwnrku.supabase.co` | The staging project |
| `VITE_SUPABASE_ANON_KEY` | The staging **publishable** key, the same as in `D:\AT\anthariksha-seo-phase2\.env.staging.local` | Starts with `sb_publishable_`. **Never** a `service_role` or `sb_secret_` key: every `VITE_` value is sent to visitors' browsers |
| `VITE_APP_ENV` | `staging` | Must never be `production` for Preview |
| `VITE_EXPECTED_SUPABASE_REF` | `uygidabjpzbcmmgwnrku` | Or leave it out of Preview entirely |
| `VITE_GOOGLE_AUTH_ENABLED` | Same as the staging file | Optional |
| `VITE_PLATFORM_PROVIDER` | Same as the staging file | Optional |

How to add them without touching what Production receives:

1. Before you start, take a screenshot of the Production rows (names and environments) to compare later.
2. Click **Add New**, enter the name and value, and tick **Preview only**. If Vercel offers a branch choice, either all Preview branches or `review/seo-phase-2` is fine. Save.
3. **If Vercel says the name already exists for Preview**, an existing row covers both Production and Preview:
   - Open that row (**⋯**, then **Edit**).
   - Untick **Preview** only.
   - Leave **Production** ticked and leave the value unchanged. Save.
   - Repeat step 2.

   Unticking Preview doesn't change what Production receives, but it does edit a row that Production uses, so check it carefully.
4. Compare with your screenshot. Every Production row must still have the same name and still be ticked for Production. Do not edit any Production value.

Don't add `SUPABASE_SERVICE_ROLE_KEY`, SMTP, backup or payment secrets to Preview. They aren't needed for this check.

Sign-in on the preview is optional for these checks. If you want to test it, add the preview address to the staging Supabase project under **Authentication**, **URL Configuration**, **Redirect URLs**, for example `https://*-g-sunil-kumars-projects.vercel.app/**`. That is a staging setting only.

### 2.3 Create the bypass secret for automated checks

1. Open **Settings**, then **Deployment Protection**, then **Protection Bypass for Automation**. Click **Add Secret** (or **Create**).
2. Copy the secret once. Don't paste it into chats, emails, tickets, documents or command lines. Step 9 shows how to give it to the check script safely.
3. Leave **Vercel Authentication** on. The secret lets only the script through.

### 2.4 Start a new preview build (**You**, after 2.2)

Choose one:

- **A. Redeploy, no push needed.** This is recommended.
  1. Open **Deployments** and the failed preview from 2.1. Click **⋯**, then **Redeploy**.
  2. Check that the dialog says **Preview**. Untick **Use existing Build Cache**, then click **Redeploy**.
  3. Never use **Promote to Production**.
- **B. Push.** Commit the new files and push (step 7). Vercel then builds a preview of the new commit automatically.

## 3. Commands in order

All commands are for PowerShell. Text after `#` is a comment.

### Step 1: Inspect the failed deployment from the command line (**You**: optional, same as 2.1)

```powershell
npx vercel@latest login            # opens the browser; sign in with your Vercel account
npx vercel@latest inspect dpl_HathcnZ4oyDoQCtvbhuYLp5ZGzo4 --logs --scope g-sunil-kumars-projects
```

**Expected:** the build log contains `[build] VERCEL_ENV=preview → vite build --mode staging` followed by `[build] failed: Staging …` (see the table in 2.1).

**If it fails:**
- `Error: Not authorized`: run the login line again.
- `Deployment not found`: check the team with `npx vercel@latest teams ls`.

### Step 2: Check the branch and its history

```powershell
cd D:\AT\anthariksha-seo-phase2
git fetch origin
git status --short
git log --oneline origin/main..review/seo-phase-2
git rev-parse --short origin/main review/seo-phase-2 origin/review/seo-phase-2
git diff --name-only origin/main..review/seo-phase-2 | Select-String -Pattern '\.sql$|\.env|package(-lock)?\.json|ReviewModeration|reviews\.js|ReviewPage'
```

**Expected:**
- **`git status`:** the four uncommitted files from section 1: three lines starting with `??` and one starting with ` M` (`SEO_11`).
- **`git log`:** exactly three lines: `d778a8e`, `d9acc3c`, `9d1cbc9`.
- **`git rev-parse`:** `0aabbc8`, `d778a8e`, `d778a8e`.
- **Last command:** prints nothing, meaning no SQL, environment, package or review-system files.

**If it fails:**
- **Different commits:** stop and don't push.
- **The last command prints a file:** stop. That file doesn't belong in the branch.
- **`origin/main` is no longer `0aabbc8`:** someone has changed main since. Ask before going on.

### Step 3: Build locally the way Vercel builds a preview

```powershell
cd D:\AT\anthariksha-seo-phase2
$env:VERCEL_ENV = 'preview'; node scripts\build.mjs; Remove-Item Env:VERCEL_ENV
```

**Expected:**
- `[build] VERCEL_ENV=preview → vite build --mode staging`
- `✓ built in …s`
- `[prerender] 217 static SEO pages → dist/`
- `[sitemap] 217 URLs → dist/sitemap.xml …`
- A warning about chunks larger than 800 kB is normal.

**If it fails:**
- A `Staging … error` means `.env.staging.local` is missing or wrong in this folder. Copy it again from your own safe copy; never use the production file.
- `Cannot find module`: the `node_modules` link in this folder is missing. Check with `(Get-Item node_modules).LinkType`; it should say `Junction`.

### Step 4: Run the full test suite in a clean copy

The full suite must run in a copy with plain (LF) line endings that also contains the git-ignored `ANTHARIKSHA_PRODUCTION_SQL` folder. In the normal working folder, three scripts fail for those two reasons only (`test_backend_steps_66_76`, `test_iam`, `test_site`). The SQL folder is copied, not moved; the original is left untouched.

```powershell
$repo  = 'D:\AT\anthariksha-seo-phase2'
$main  = 'D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers'
$clean = 'D:\AT\seo-test-lf'
git -C $repo -c core.autocrlf=false worktree add --detach $clean review/seo-phase-2   # red "Preparing worktree" text is normal
Copy-Item -Recurse "$main\ANTHARIKSHA_PRODUCTION_SQL" "$clean\ANTHARIKSHA_PRODUCTION_SQL"
cmd /c mklink /J "$clean\node_modules" "$main\node_modules"
Copy-Item "$repo\.env.staging.local" "$clean\.env.staging.local"

Set-Location $clean
$env:VERCEL_ENV = 'preview'; node scripts\build.mjs; Remove-Item Env:VERCEL_ENV
$env:SEO_CHECK_DIST = '1'
$logs = Join-Path $env:TEMP 'anth-tests'; New-Item -ItemType Directory -Force $logs | Out-Null
$tests = Get-ChildItem scripts\test_*.mjs; $failed = @()
foreach ($t in $tests) { cmd /c "node scripts\$($t.Name) > `"$logs\$($t.Name).log`" 2>&1"; if ($LASTEXITCODE -ne 0) { $failed += $t.Name } }
Remove-Item Env:SEO_CHECK_DIST
"$($tests.Count - $failed.Count)/$($tests.Count) scripts passed"; $failed
```

**Expected:** `45/45 scripts passed` and no file names after it. It takes about a minute. Logs are in `%TEMP%\anth-tests`.

**If it fails:**
1. Open the log of each listed script.
2. If the log names a missing `ANTHARIKSHA_PRODUCTION_SQL` file or shows `\r\n` differences, the copy wasn't made as above.
3. Anything else is a real failure: stop, and don't change the test.

Then remove the clean copy. Remove the `node_modules` link first, with `rmdir`, so the real folder is never touched:

```powershell
Set-Location D:\AT
Remove-Item -LiteralPath "$clean\.env.staging.local" -Force
cmd /c rmdir "$clean\node_modules"
if (Test-Path "$clean\node_modules") { throw 'node_modules link is still there: stop, do not delete the folder' }
git -C $repo worktree remove --force $clean
if (Test-Path $clean) { Remove-Item -LiteralPath $clean -Recurse -Force }
git -C $repo worktree prune; git -C $repo worktree list
```

**Expected:** the last line lists only the main folder and `D:\AT\anthariksha-seo-phase2`.

### Step 5: Do the Vercel dashboard steps 2.1 to 2.3 (**You**)

### Step 6: Decide what to do with the four new files (**You**)

They're useful in the branch but don't have to be. If you want them committed, run:

```powershell
cd D:\AT\anthariksha-seo-phase2
git add -- scripts/seo_preview_check.mjs docs/seo/SEO_11_VERCEL_PREVIEW_VALIDATION.md docs/seo/SEO_15_PREVIEW_EXECUTION_RUNBOOK.md docs/seo/SEO_16_STARTUP_PERFORMANCE_PLAN.md
git status --short          # only these four, marked A or M; nothing else staged
git commit -m "SEO phase 2: preview runbook, preview check script and startup performance plan"
```

Never use `git add .`: the folder holds `dist`, a `node_modules` link and `.env.staging.local`.

### Step 7: Push and start the preview (**You**)

- **If you used 2.4 A (Redeploy):** skip this step.
- **If you committed in step 6:**

```powershell
git push origin review/seo-phase-2
```

**Expected:** `review/seo-phase-2 -> review/seo-phase-2`. Pushing only this branch never deploys Production; Production builds only from `main`.

**If it fails:** `rejected (fetch first)` means the remote branch has commits you don't have. Stop, and don't force-push.

### Step 8: Wait for the preview and get its address

```powershell
cd D:\AT\anthariksha-seo-phase2
$sha = git rev-parse origin/review/seo-phase-2
gh api "repos/skuser404/Anthariksha-Trekkers/commits/$sha/statuses" --jq '.[] | [.created_at, .state, .target_url] | @tsv'
gh api "repos/skuser404/Anthariksha-Trekkers/deployments?sha=$sha" --jq '.[] | [.id, .environment, .created_at] | @tsv'
# then, with the newest Preview id from the line above:
gh api "repos/skuser404/Anthariksha-Trekkers/deployments/<ID>/statuses" --jq '.[0] | [.state, .environment_url] | @tsv'
```

**Expected:**
- **Statuses:** a `pending` line, then within about a minute a `success` line.
- **Deployments:** `Preview` (never `Production`).
- **Last command:** `success` and an address like `https://anthariksha-trekkers-<id>-g-sunil-kumars-projects.vercel.app`.

A redeploy (2.4 A) may only show in the Vercel dashboard. Its address is on the deployment page. Vercel also gives a fixed branch address, usually `https://anthariksha-trekkers-git-review-seo-phase-2-g-sunil-kumars-projects.vercel.app`.

**If it fails:**
- `failure` again: read the log (2.1 or step 1). A `[build] failed: Staging …` line means one setting in 2.2 is still wrong.
- Never fix it by setting Preview to the production values.

### Step 9: Run the SEO_11 checks against the preview

The secret is typed into a hidden prompt, kept only in this PowerShell window's memory, and removed at the end.
- **Not saved:** it never appears on a command line, in PowerShell history or in a file.
- **Not sent elsewhere:** the script sends it only to the preview address, never to Google, Supabase or Wikimedia. The test browser never receives it.
- **Not shown:** the script never prints it, and masks it if it ever appears in output.

Don't type `$env:VERCEL_AUTOMATION_BYPASS_SECRET = 'the secret'` directly: PowerShell would save that line in its history file.

```powershell
cd D:\AT\anthariksha-seo-phase2
$env:PREVIEW_URL = 'https://PASTE-THE-PREVIEW-ADDRESS.vercel.app'
$sec = Read-Host 'Paste the Protection Bypass for Automation secret' -AsSecureString
$env:VERCEL_AUTOMATION_BYPASS_SECRET = (New-Object System.Net.NetworkCredential('', $sec)).Password
Remove-Variable sec

node scripts\seo_preview_check.mjs              # HTTP checks, about 1 minute
node scripts\seo_preview_check.mjs --browser    # adds phone rendering, refresh, screenshots, timings; about 3 more minutes

Remove-Item Env:VERCEL_AUTOMATION_BYPASS_SECRET
Remove-Item Env:PREVIEW_URL
```

**What it checks.** Every SEO_11 item that can be automated:
- the preview uses the Staging database;
- the preview is marked noindex;
- the 18 addresses, on first visit and refresh: status, redirects, canonical, noindex, not showing the homepage;
- `robots.txt`;
- the sitemap: 217 production addresses;
- all 217 sitemap pages: 200, one correct canonical, no noindex, title, description and heading, unique titles and descriptions;
- structured data parses;
- every same-site picture the pages use loads;
- with `--browser`, on five pages on a phone screen (390 px): no script errors, the loading screen goes, the page fits the screen width, no broken pictures, canonical and noindex unchanged after the app starts, refresh shows the same page, a screenshot, and timings.

**Expected output:**

- First line: `Bypass secret: provided (not shown)`
- `PASS database: preview was built in staging mode and talks to the Staging project`
- `PASS preview: Vercel marks the preview noindex (expected on previews only)`
- 18 `routes` lines, then the `robots.txt`, `sitemap`, `pages`, `structured data` and `images` lines
- 33 checks in total for the HTTP run, 38 with `--browser`. For example `Summary: 33 passed, 0 warnings, 0 failed`, or `Summary: 28 passed, 5 warnings, 0 failed` (see the next paragraph)
- With `--browser`, five lines of lab timings and five `phone_*.png` screenshots in the results folder named on the third line, under `%TEMP%\anth-seo-preview\`

Up to five **WARN** lines on `/login`, `/control-room`, `/trek-lead`, `/search` and `/my-bookings` are acceptable. They mean Vercel's preview noindex header replaced the site's own header. The pages themselves still say noindex, and the site's own header must be confirmed on Production after release. The screenshots show the offer popup, because each run is a new visitor.

**Exit codes:** 0 means no failures, 1 means at least one `FAIL` line, 2 means the script couldn't run. Check with `$LASTEXITCODE`.

| Message | What to do |
|---|---|
| `SETUP: the preview is protected …` | The secret isn't set in this window. Repeat the `Read-Host` lines |
| `SETUP: Vercel refused the bypass secret` | Copy the secret again (2.3) and repeat |
| `SETUP: homepage returned 404/500` | The build isn't finished or failed. Go back to step 8 |
| `FAIL database: preview talks to the PRODUCTION project` | **Stop.** Fix 2.2 before anything else, then redeploy |
| `FAIL routes` or `FAIL pages` | Note it. It's a stop condition in SEO_11 §5. Don't promote. Send the lines for diagnosis |
| `FAIL images` | A picture is missing from the build. Send the listed addresses |
| `FAIL phone` | Open the screenshot named for that page and send the line |

### Step 10: Checks that need you (**You**)

- **Structured data in Google's tool:**
  - Open `PREVIEW/experiences/kudremukh` in your browser while signed in to Vercel, and press Ctrl+U.
  - Copy the source into the [Rich Results Test](https://search.google.com/test/rich-results) using **Code**.
  - Expect breadcrumbs and no errors. Repeat for the homepage and `/destinations/ka-chikkamagaluru`.
- **Your own phone:**
  - Pages: homepage, `/experiences`, one trek, the Kudremukh guide and Shore Temple.
  - Check that pictures are sharp, the offer opens and closes, "Redeem Offer" is full height, and pages scroll after closing the offer.
- **Speed:** PageSpeed Insights can't test protected previews. The `--browser` timings are a single lab run on this computer, not Core Web Vitals. Real visitor data appears in Search Console only after release.

## 4. Local lab figures, for comparison with the preview run

Local build of `d778a8e` with Staging data. Phone profile: 390 px, CPU 4x slower, 1.6 Mbps, 150 ms. Three runs each. The preview adds real network distance and Vercel's servers, so its numbers will differ.

| | Homepage | `/experiences/kudremukh` |
|---|---|---|
| Start-up scripts (395 KB) downloaded | 3.7–4.0 s | 4.1–4.4 s |
| Longest freeze while the app starts | 2.4–2.8 s | 0.6–0.7 s |
| Loading screen gone | 6.0–6.5 s | 4.9–5.1 s |
| Largest paint (LCP) | 1.4–1.7 s (text under the loading screen, so misleading) | 7.0–7.5 s |

The 3.1 MB Google Drive picture (the Kyatanamakki card) is in production data only, so neither the preview nor local runs can show it. Checked against Google directly on 21 December:

| Request | Format | Size |
|---|---|---|
| Live site, `w1200` | PNG | 3,235 KB |
| Branch, `w800-rj` | JPEG | 312 KB |

## 5. Readiness checklist

Preview stage:

- [ ] 2.1: the build log shows the reason for the failure, and the reason is understood
- [ ] 2.2: Preview has the staging address, the staging publishable key, `VITE_APP_ENV=staging`, and no service-role key
- [ ] 2.2: Production rows unchanged, compared with the screenshot
- [ ] Step 2: the branch holds exactly `9d1cbc9`, `d9acc3c`, `d778a8e` (plus the step 6 commit if you made it), and no SQL, env, package or review files
- [ ] Step 3: the local preview-mode build gives 217 pages
- [ ] Step 4: 45/45 test scripts pass in the clean copy, and the clean copy is removed
- [ ] Step 8: the preview status is `success` and the environment is `Preview`
- [ ] Step 9: `PASS database … Staging project`
- [ ] Step 9: 0 failed (warnings only on the five private addresses)
- [ ] Step 9 `--browser`: five phone pages pass, and the screenshots look right
- [ ] Step 10: Rich Results Test shows no errors on three pages
- [ ] Step 10: checked on a real phone
- [ ] The bypass secret has been removed from the PowerShell window

Before any Production release (separate approval, not part of this runbook):

- [ ] The owner content decisions in SEO_09 (Kumara Parvatha, Kudremukh closure, Skandagiri, Mullayanagiri) are made
- [ ] A decision on merging `review/seo-phase-2` into `main`, through a pull request you review
- [ ] After release: on Production, the 3.1 MB Drive request is gone, `/login` and `/control-room` send the site's own noindex header, and the SEO_12 Search Console steps are done
