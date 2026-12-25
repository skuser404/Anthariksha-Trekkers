# 182 — Complete Implementation Report (Phase 11 & 12)

- **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`skuser404/Anthariksha-Trekkers`)
- **Branch:** `release/anthariksha-dec-2026` (base HEAD: `909a9477c230f310d03f0922367713ca5b694134`)
- **Date:** 2026-12-25
- **Scope:** Completed all locally implementable pending work across the Review System (0–5 photos, moderation UI, real-time sync, premium circular/square-pair review panel), Group Photos Management (Homepage Recent Group Photos, About Us full gallery `#group-photos`, mandatory batch-number publish guard, search/sort), CI/CD workflow hardening (`.github/workflows/ci.yml`), read-only database integrity/cleanup SQL, and automated unit/integration/E2E verification.

## Completed Features & Fixed Defects

### 1. Customer & Admin Review System
- **`src/lib/reviews.js`**: Exported `MAX_REVIEW_PHOTOS = 5` and `validateReviewPhotoCount(count)`; enforced the 5-photo limit before RPC submission in both `submitOpenReview` and `submitDetailedReview`; added `fetchAllPublicReviews()` pagination (`limit=100`, capped at 500) so homepage counts never truncate at 60 rows.
- **`src/lib/cms.js`**: Switched initial load and realtime/cross-tab refresh to `fetchAllPublicReviews()`.
- **`src/modules/reviews/ReviewPage.jsx`**:
  - Raised photo limit from `4` → `5` (`MAX_REVIEW_PHOTOS`) matching backend SQL `104_`.
  - Moved Trek Photos out of the collapsed Service Breakdown accordion into an always-visible `Optional Trek Photos (0–5 images)` card.
  - Added explicit rejection of `> 5` photos (`role="alert"` error message instead of silently slicing).
  - Added per-file pre-validation on selection via `validateImageFile()` (magic bytes JPEG/PNG/WebP, MIME/extension match, ≤ 5 MB, dimensions).
  - Added thumbnail previews (`URL.createObjectURL` + unmount/update `URL.revokeObjectURL` cleanup), remove buttons, live `X / 5 selected` counter, and upload progress indicator (`Uploading photo X of Y…`).
  - Preserved private `review-photos` Storage RLS boundary: guests see a clear sign-in prompt (`/login?next=/review`) for photo attachment while written reviews and ratings remain open.
- **`src/admin/editors/AdminDialog.jsx`**: Switched to `max-h-[92dvh]`, responsive padding (`p-4 sm:p-6`), horizontal overflow containment, and a persistent top-right `X` close button (`aria-label="Close dialog"`).
- **`src/admin/editors/ReviewModerationView.jsx`**:
  - Added `RATING_OPTIONS` filter (`All`, `5★..1★`) and `SORT_OPTIONS` (`Newest first`, `Oldest first`, `Highest rating`, `Lowest rating`).
  - Added clickable quick status filter pills with live counts (`Pending`, `Approved`, `Rejected`, `All active`).
  - Expanded search matching to include mapped trek names, `trek_name`, `submitter_email`, `enjoyed_most`, and `could_improve`.
  - Clarified reconsideration of rejected reviews (`Reconsider & Approve`).
  - Removed nested double scrollbars inside the detail modal, added `min-w-0 break-words` / `break-all` wrapping for mobile screens, added `detailPhotosLoading` + fallback warning, and wired clickable `ImageLightbox` preview for all submitted photos.
- **`src/components/reviews/TrekReviews.jsx`**: Added defense-in-depth exact `r?.trek_id === trekId` filtering, dynamic approved review count display when no booking-verified `summary` exists yet, and clickable photo thumbnails (up to 5 with `+N` overflow badge) opening `ImageLightbox`.
- **`src/components/reviews/ReviewFormModal.jsx`**: Added direct link to `/review` for attaching up to 5 trek photos.

### 2. Premium Review Panel Design & Carousel (`src/components/Testimonials.jsx`)
- Implemented the repeating visual rhythm **`1 circular → 2 square → 1 circular → 2 square → repeat`** across the verified customer photo strip (`PhotoRhythmStrip`, `idx % 3 === 0` circular, `1`/`2` square, strictly linked to the owning review's `ImageLightbox`).
- Applied alternating card media composition (`cardIndex % 2 === 0` circular spotlight with corner `+N` badge leaving the image un-darkened; odd cards render 2 side-by-side square photos).
- Upgraded carousel to a seamless `requestAnimationFrame` float-accumulated horizontal loop (`scrollLeft`) with zero duplicate DB records (`aria-hidden="true"` visual clone track).
- Added pause on mouse hover, touch, pointer press, and keyboard focus; automatic resume on release/leave/blur; manual Prev / Pause-Play / Next buttons; ArrowLeft/ArrowRight keyboard support; `prefers-reduced-motion` static responsive grid fallback.
- Displays dynamic approved review count and average rating (`{all.length} Approved Reviews · {avg}★ avg`). Zero hardcoded reviews or counts.
- Graceful `ImageOff` fallback when any image fails to load.

### 3. Group Photos Management System
- **`src/lib/groupPictures.js`**: Added `resolveGroupPictureBatchLabel(row, batchById)` (never invents batch numbers), `invalidatePublicGroupPictures()`, `subscribeGroupPicturesInvalidation()`, and `subscribeGroupPicturesRealtime()`; triggered invalidation after upload, replace, update, and delete.
- **`src/components/RecentGroupPhotos.jsx`** (new): Homepage section showing recently published, approved, consented group photos sorted newest first (`limit: 6`), with high-contrast **`BATCH <code>`** pill (`bg-[#0E241C]` + `#F0C75E`), dark gradient bottom scrim, trek name & date, `ImageOff` fallback, `ImageLightbox`, and **`View More →`** link to `/about#group-photos`. Hides cleanly when offline or empty.
- **`src/modules/design_team/pages/HomePage.jsx`**: Added `'group_photos'` into `DEFAULT_HOME_KEYS`, `sectionsMap`, and `withSeasonalSpotlightSections` (`insertBeforeKey('group_photos', 'reviews')`) so saved CMS orders still place it above Reviews.
- **`src/components/GroupPicturesGallery.jsx`**: Upgraded batch badge to solid high-contrast `#0E241C`/`#F0C75E` pill, added dark scrim & `ImageOff` fallback, and wired Supabase Realtime + cross-tab invalidation.
- **`src/modules/design_team/pages/InfoPages.jsx`**: Added `id="group-photos"` + `scroll-mt-header-gap`; switched About Us gallery to `variant="page"`, `groupByBatch`, trek filter, and removed `featuredOnly` so ALL published group photos display grouped by batch number.
- **`src/admin/editors/GroupPicturesManager.jsx`**: Added batch #/trek/caption search input, newest/oldest sort dropdown, prominent batch pill on admin thumbnails, and mandatory batch-number guard before `Publish` (UI disabled + tooltip + handler guard).

### 4. Database Audit SQL & CI/CD Hardening
- **`ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/P11_DATABASE_CLEANUP_AUDIT_READ_ONLY.sql`** (new): Strictly read-only 12-query integrity audit (review status counts, >5 photo check, orphan `trek_id`, duplicate idempotency keys, published-without-consent invariant, group-picture batch-link gaps, orphan storage objects, bucket privacy, RLS flags; zero PII, zero mutations).
- **`.github/workflows/ci.yml`**: Added `concurrency` (`cancel-in-progress: true`), unresolved merge conflict marker check, Staging Vite build check, unified `quality:gate`, Production Vite build & isolation check (offline synthetic placeholder, never deployed), and `$GITHUB_STEP_SUMMARY`.
- **`scripts/test_phase11_reviews_and_group_photos.mjs`** (new): 9 test groups covering 22 review scenarios, 5-accept / 6-reject, magic bytes, RLS/MFA/unauthorized approval simulation, repeating circular/square rhythm, group photo workflow, SQL invariants, and CI YAML checks — automatically executed by `quality:gate`.

## Obsolete / Cleanliness Check
- Scanned `src/` for `window.alert(` / `console.log(`: **0 hits**.
- Scanned `src/admin/` for real stubs/dummy buttons: **0 dummy handlers** (`coming soon` hits correspond strictly to the legitimate `availability_status = 'coming_soon'` trek feature).
- Removed zero useful working features; preserved all existing booking, auth, payment, SEO, admin, and review-moderation contracts.
- Note: Separate Claude SEO worktrees (`D:\AT\anthariksha-seo-phase2`, `D:\AT\anthariksha-seo-sprint-a`) and `main` branch were NOT touched.

## Database & Storage Changes
- **No new mutating SQL migration required** — existing Staging SQL already provides:
  - `13_GROUP_PICTURES_STORAGE_MIGRATION.sql`: Private `group-pictures` bucket, RLS, publish gate check constraint (`approved` + `all_participants_consented`).
  - `92_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_MIGRATION.sql`: `batches.batch_code`, `admin_create_trek_batch`, `trek_group_pictures.is_featured`, `list_visible_group_pictures` returning `batch_code` / `batch_label`.
  - `104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql`: Server-side `jsonb_array_length(p_payload->'photo_paths') > 5` hard limit, private `review-photos` RLS (`reviews/<uid>/...`).
  - `110_REVIEW_SOFT_DELETE_AND_AUDIT.sql` & `114_SKANDAGIRI_COMING_SOON_AND_REVIEW_APPROVAL_FIX.sql`: Soft delete audit trail + restored `not_public_reasons`.
- **Hosted Staging/Production databases:** NOT modified in this pass (`supabase_mcp` requires interactive sign-in; zero hosted SQL executed).
