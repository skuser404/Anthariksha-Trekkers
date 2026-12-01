# 60 — Admin Editor: Social Media, Theme Studio, Trek-Specific Guidelines

Status: **implemented locally, not committed, not deployed.** The database changes for staging (step 20) are **written but not run**. Production was not contacted.

## 1. Why updates did not save or show on the site

| Area | Root cause (verified in code and read-only on staging) |
|---|---|
| Theme Studio: Live Session Preview | The admin panel is rendered outside the public `ThemeProvider`, so `setPreviewTheme` did nothing. |
| Theme Studio: Save Draft | Saved only to `content_revisions`, which the editor never loaded back. Reopening a theme showed the preset again. |
| Theme Studio: scheduling | A future `starts_at` made the row invisible to the public RLS policy. Nothing ever switched it on, so schedules never started. |
| Theme Studio: one active theme | Activation deactivated the other themes in a client-side loop and then upserted, which isn't atomic. Staging held **two** active rows (`winter-cloud-sea` and `forest-standard`), and the public query took either one (`limit(1)` without ordering). |
| Theme Studio: whole-site coverage | Only 4 CSS variables were themed. The other shades (forest 950/800/700, mountain 700/500/100/50, sand 50/200, surface-green) were hard-coded hex. Colour classes with opacity on the 4 themed colours (`text-sand-100/75`) produced **no CSS at all**. |
| Theme Studio: Step-Up | Enforced only in the browser. The database let a super-admin write `site_themes` directly without step-up. |
| Theme Studio: uploads | Uploaded hero images were never saved (missing from the payload). JSON tokens were merged without validation. CSS was checked against a block-list only. |
| Theme Studio: dates | Stored UTC times were shown in the date fields as if they were local time (`iso.slice(0,16)`). |
| Social links | The editor list refreshed only through realtime, so a saved change could look unsaved. The footer showed its hard-coded links whenever the published list was empty, so disabling every link changed nothing. URLs weren't validated (`javascript:` was accepted). The header's Instagram tile used a separate constant. |
| Trek guidelines | `trek_guidelines` is a single shared row (`check (id = 1)`). Per-trek guidelines did not exist. |

## 2. What changed

**Themes**
- `src/lib/themeCore.js` (new, pure): 11 presets (the 10 originals, unchanged, plus **Pongal Harvest Celebration**, slug `pongal`). It also provides:
  - `themeCssVariables()`: 4 base tokens become the full brand palette, with automatic WCAG contrast protection;
  - an allow-list CSS sanitiser;
  - upload and JSON validation;
  - `resolveEffectiveTheme()`;
  - `validateScheduleWindow()`.
- `tailwind.config.js` and `src/index.css`: the derived shades are now `rgb(var(--anth-c-*) / <alpha-value>)`. Their fallbacks equal the old hex values, so Forest Standard renders exactly as before (compiled CSS compared).
- `src/lib/theme.js` (public runtime):
  - loads the active and in-window scheduled rows and resolves one theme;
  - re-checks when the theme expires, every 5 minutes and when the tab becomes visible;
  - applies the variables;
  - handles the browser-only preview (`anth-admin-theme-preview`, 2 h, with an "Exit preview" bar).
- `HomeHero.jsx`: uses the theme's hero image when one is set.
- `ThemeStudioView.jsx`, the buttons:
  - **Save Draft** writes to `site_theme_drafts`;
  - **Live Session Preview** opens the site in a new tab, in this browser only;
  - **Schedule** (split from Save Draft) needs step-up, then calls `admin_schedule_site_theme`;
  - **Activate Live (Step-Up)** needs step-up, then calls `admin_activate_site_theme`. Non-super-admins still go through dual approval.
  - **Rollback Default** needs step-up, then calls `admin_rollback_site_theme`.
- `ThemeStudioView.jsx`, the rest of the screen:
  - a live-status line and a list of scheduled themes with cancel buttons;
  - hex inputs next to each colour picker;
  - contrast notices;
  - date fields that use local time.

**Social media**
- `src/lib/socialLinks.js` (new, pure): the platform registry, URL validation, `publicSocialLinks()`, `diffSocialLinks()` and the fallback list.
  - URL rules: https only (`tel:` and `mailto:` for phone and email), the host must belong to the platform, and credentials, whitespace and quotes are rejected.
  - The fallback list is used only when the backend is unreachable.
- `src/lib/useSocialLinks.js` (new): one shared fetch. It refreshes when the tab becomes visible, and a BroadcastChannel refreshes this browser's other tabs as soon as you publish.
- `MainFooter.jsx` and `MainHeader.jsx` both read from that single source.
- `SocialLinksEditor.jsx`:
  - stages edits (add, edit, show/hide, reorder, delete, icon) next to a live footer preview;
  - **Publish changes** writes only the rows that changed, then reloads from the database.

**Trek guidelines**
- `src/lib/trekGuidelinesCore.js` (new): list validation (blank entries, duplicates ignoring case and spaces, length, plain text), reordering, and the effective set (the trek's published set, otherwise the general list).
- `TrekGuidelines.jsx`:
  - takes `trekId` / `trekName` and reads only `state = 'published'`;
  - adds a compact `TrekGuidelinesSummary`, used in `BookingModal.jsx`;
  - `FeaturedTreks.jsx` (trek detail) passes the trek in.
- `TrekGuidelinesEditor.jsx`:
  - a "General guidelines (all treks)" option, which works exactly as before, plus a selector listing all 28 treks;
  - Save draft, Preview, Publish for this trek, Discard draft, and "Use general guidelines instead";
  - reordering, validation and unsaved-change protection.
  - Every write is keyed by the selected `trek_id` and `state`.

**Database (staging step 20, not run)**: `ANTHARIKSHA_STAGING_SQL/20_EDITOR_THEMES_SOCIAL_GUIDELINES_MIGRATION.sql`, verified by `21_EDITOR_VERIFICATION.sql` (read-only, 23 checks).
- **Social links:**
  - new columns `icon_key`, `created_at`, `created_by` and `updated_by`;
  - URL, text and icon CHECK constraints (added NOT VALID, then validated where existing rows comply);
  - server-set metadata and an audit trigger;
  - additive `cms.*` permission policies.
- **Themes:**
  - an admin-only `site_theme_drafts` table;
  - a partial unique index allowing only one active theme (duplicate active rows are archived first; nothing is deleted);
  - columns `activated_at` and `activated_by`;
  - CHECK constraints for colours, CSS content, banner text, https images and the schedule window;
  - a public policy that also exposes scheduled themes, but only inside their window;
  - `site_themes_super_write` removed, so going live is possible only through four `SECURITY DEFINER` RPCs. Each one requires super_admin **and** `_require_admin_step_up()`, takes an advisory lock and writes the audit log. Overlapping schedules are rejected.
- **Trek-specific guidelines:**
  - new `trek_guideline_sets` table: FK to `treks(id)`, `unique (trek_id, state)`, validated lists, an immutable `trek_id`, and server-set created, updated and published by/at;
  - an audit trigger;
  - 8 RLS policies: the public reads published sets only; drafts need `treks.edit` and publishing needs `treks.publish` (or super_admin / content_admin).
- **Trek rows:** none are touched, and the migration asserts that all 28 are still present.

## 3. Tests run (local)

- `npm run test:site`: **22/22** (9 new tests: presets, palette and contrast, the CSS sanitiser against 18 attack strings, uploads, schedule and expiry resolution, Theme Studio wiring, social links, trek guidelines, and step-20 SQL safety). `test:iam` **53/53**, `test:p0` **26/26**.
- SQL: steps 15–21 parse with the PostgreSQL 17 parser (scratchpad copy of `@libpg-query/parser`). The repo's `npm run validate:sql` still prints SKIPPED because the parser is not a project dependency.
- Builds: `build:staging` and `build:production` both succeed. The production bundle has 0 `service_role`, 0 staging ref and 0 personal email. `scan:secrets`: 412 files, 0 blocking.
- Browser tests: headless Chromium against the dev server, with Supabase answered by an in-memory mock.
  - **Christmas theme:** 10 public routes on desktop and mobile were all themed: body, header and footer colours plus the banner, with no horizontal overflow. The theme persists after a reload and in a new visitor's browser.
  - **Theme behaviour:**
    - a scheduled Pongal theme beats an older active theme;
    - an expired theme and a future schedule both fall back to Forest Standard;
    - with two active rows, the most recently updated wins;
    - unsafe CSS is never applied and no outside request is made; safe CSS is applied scoped.
  - **Preview:** visible only in the previewing browser, on every page; Exit restores the live theme and clears the key.
  - **Social links:** hidden links and a `javascript:` URL are never rendered. With every link disabled, the footer is empty and the mobile Instagram tile is hidden.
  - **Kudremukh vs Kodachadri:** Kudremukh shows its own guidelines, keeps the general note, and no draft text leaks. Kodachadri shows the general list, and the booking form shows Kudremukh's list. Public queries always filter `state=eq.published`.
  - **Admin, mocked super-admin, Theme Studio:**
    - Preview causes no writes;
    - an invalid CSS draft is blocked;
    - Save Draft writes `site_theme_drafts` only;
    - Activate runs draft → step-up modal → `open_privileged_session` → RPC;
    - Schedule and Rollback call their RPCs, and an invalid date range is blocked;
    - nothing writes `site_themes` directly.
  - **Admin, Social Media editor:** a `javascript:` URL is rejected; there are 0 writes before Publish; Publish sends exactly 2 PATCH and 1 POST.
  - **Admin, Trek Guidelines:** the duplicate entry was blocked; the draft and publish writes go to Kudremukh only; there are 0 writes for other treks and 0 to `treks`. The admin page has no overflow at 390 px.
- **Not tested:**
  - the real staging database (step 20 not run), including RLS and step-up enforcement against real sessions;
  - real image uploads;
  - Realtime.

## 4. Remaining issues and owner decisions

1. **Run step 20 on staging** (after approval), then step 21. Until then, Save Draft, Schedule, Activate, Rollback and trek-specific guidelines report that step 20 is missing. Public pages keep working.
2. The staging WhatsApp social link is `https://wa.me/8309047822`, which has no country code. The editor shows a warning. It also differs from the Site Settings number used by the CTA buttons. Please confirm the correct number.
3. Contrast protection darkens some accents automatically, for example Diwali `#C96A1E` → `#B5601C` and New Year / Anniversary gold. The original token values are kept and the editor says when this happens.
4. On first load the default theme shows briefly before a festival theme arrives (no cached theme; about 3 s on the dev server, less in the production bundle).
5. Approvals through `approve_publish_request` (dual approval) still use the Stage 6 function. It activates without setting `activated_at`; the site then uses `updated_at`, which gives the same result.
6. CSS overrides cannot use `url()`, @rules, child combinators (`>`), or layout and visibility properties. This is deliberate.

## 5. Post-migration verification (2026-12-01)

The owner ran steps 20 and 21 on staging. These checks used the public anon key only, with no sign-in. Writes were either denied by design or blocked in the test harness.

- **Step 20 installed:**
  - `site_themes.activated_at` and `social_links.icon_key` exist;
  - `site_theme_drafts` exists, and anon gets 42501;
  - `trek_guideline_sets` exists, and the public sees no drafts;
  - all four theme RPCs exist and anon gets 42501, as does `open_privileged_session`;
  - anon `PATCH` on `site_themes`, `social_links`, `trek_guideline_sets` and `site_theme_drafts` gets 42501.
- **Themes:** exactly one row is publicly active (`forest-standard`, `activated_at` set by step 20), and `winter-cloud-sea` is not active.
- **Treks:** 28 rows, latest `updated_at` 2026-11-27, so step 20 did not change any trek.
- **Public site on real staging** (dev server, every Supabase write blocked in the test harness):
  - 15 routes render with the Forest theme;
  - the footer and the mobile menu show the 4 links from the database;
  - Kudremukh and Kodachadri both show the general guidelines (no published trek sets yet), and so does the Kudremukh booking form;
  - no horizontal overflow at 390 px;
  - no page errors.
- **Not run by Claude:** step 21 itself (needs SQL editor access). Signed-in admin tests (Save Draft, Schedule, Activate with step-up, Rollback, social publish, per-trek publish, RLS by role) need the owner's own sign-in with MFA; they were not run.
- **Initial theme flash, fixed:**
  - the public theme rows are cached in `anth-theme-cache` and applied from `src/main.jsx` before the first render. No inline script was added and the CSP is unchanged;
  - cached rows are re-validated (age ≤ 7 days, tokens, schedule window, CSS sanitiser);
  - admin paths are skipped;
  - the Cookie Policy lists the new key;
  - first-time visitors still get the default until the fetch returns.
- **Dual-approval activation:** `fn_apply_revision_payload` (Stage 6) does not set `activated_at` / `activated_by` and keeps any stale `starts_at` / `ends_at`, so an approved theme can be active yet hidden. It also drops `hero_image_override`, and it has no server-side step-up or live-theme lock. `22_DUAL_APPROVAL_THEME_ACTIVATION_FIX.sql` (**prepared, not executed**) routes that branch through `_apply_approved_site_theme`; the approval workflow is unchanged.
