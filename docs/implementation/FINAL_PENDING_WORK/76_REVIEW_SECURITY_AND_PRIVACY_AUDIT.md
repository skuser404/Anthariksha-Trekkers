# 76 — Review System Security and Privacy Audit

**Date:** 2026-12-20
**Scope:** Production SQL package (`00`–`03`, `01V`, `01R`), Staging delta (`104`, `104V`, `104R`), frontend review client (`src/lib/reviews.js`), moderation UI (`src/admin/editors/ReviewModerationView.jsx`), review photo upload (`src/lib/imageValidation.js`, `review-photos` bucket).
**Verification Evidence:** Local PGlite PG `19.0` WASM **8-role simulation** (`71/71` passed) + PG `17` parser (`13/13`). Hosted Production execution has **not** occurred yet.

---

## 1. Eight-Role Access Control Matrix (Post `01_PROD` + Optional `02_PROD` / `03_PROD`)

| Role | `get_review_submission_policy` | `submit_open_trek_review` | `photo_paths` attach / Storage upload | `get_my_reviews` | Direct `testimonials` SELECT | Direct `testimonials` INSERT/UPDATE/DELETE | `admin_add_editorial_testimonial` | `moderate_trek_review` | `admin_export_certificate_reviews` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **1. `anon`** | ALLOW | ALLOW (rate-limited `3/hr`, no photos, honeypot trapped; respects login toggle) | **DENY** (`42501` RPC + Storage RLS) | **DENY** (`42501`) | Published+approved+consented **safe columns only** (0 PII cols) | **DENY** | **DENY** (`42501`) | **DENY** (`42501`) | **DENY** (`42501`) |
| **2. Customer A (owner)** | ALLOW | ALLOW (own `user_id`, valid own `photo_paths` only) | ALLOW own `reviews/<uidA>/<safe>.(jpg\|jpeg\|png\|webp)` only; **blocks `.svg`, `../`, depth>2, other UID** | ALLOW own rows (**14 safe fields; zero internal notes/emails**) | Pre-`03`: own rows incl. `internal_moderation_notes` (**known gap!**). Post-`03`: **0 rows** | **DENY** | **DENY** (`42501`) | **DENY** (`42501`) | **DENY** (`42501`) |
| **3. Customer B (other)** | ALLOW | ALLOW (own `user_id`) | Own folder only; **cannot read or attach Customer A paths** | Returns `[]` (never sees A's rows) | 0 of A's rows | **DENY** | **DENY** (`42501`) | **DENY** (`42501`) | **DENY** (`42501`) |
| **4. Admin w/o `reviews.*` (`bookings_only`)** | ALLOW | ALLOW | Own folder only | Returns `[]` | Read via `testimonials_admin_select` (`has_admin_role(null)`) — **note: consider narrowing separately** | **DENY** | **DENY** (`42501`) | **DENY** (`42501`) | **DENY** (`42501`, lacks `reviews.view`) |
| **5. Moderator (`reviews.moderate`, `aal1`)** | ALLOW | ALLOW | Own folder only | Returns `[]` | Admin read | **DENY** | **DENY** (`42501`, MFA required) | **DENY** (`42501`, MFA required) | **DENY** (`42501`, MFA required) |
| **6. Moderator (`reviews.moderate`, `aal2`, no `reviews.publish`)** | ALLOW | ALLOW | Own folder only | Returns `[]` | Admin read | **DENY** | ALLOW (forces `pending`/`private` + `audit_log`) | Approve/reject/revoke **WITHOUT publishing**; `publish` **DENY** (`42501`) | **DENY** (lacks `bookings.view`) |
| **7. `super_admin` (`aal1` / `aal2`)** | ALLOW | ALLOW | Own folder only | Returns `[]` | Admin read (incl. `internal_moderation_notes`) | Pre-`02`: **ALLOW (bypass! gap!)**. Post-`02`: **DENY (0 rows / `42501`)** | `aal1`: **DENY** (`42501`). `aal2`: **ALLOW** | `aal1`: **DENY**. `aal2`: **ALLOW** | `aal1`: **DENY**. `aal2`: **ALLOW** (audited, excludes blank cert names) |
| **8. `content_admin` (`aal1` / `aal2`)** | ALLOW | ALLOW | Own folder only | Returns `[]` | Admin read | Pre-`02`: **ALLOW (bypass! gap!)**. Post-`02`: **DENY (0 rows / `42501`)** | `aal1`: **DENY** (`42501`). `aal2`: **ALLOW** | `aal1`: **DENY**. `aal2`: **ALLOW** | Per granted `reviews.view` + `bookings.view` + `aal2` |

---

## 2. Storage Security (`review-photos`)

- **Bucket privacy:** `public = false`, `file_size_limit = 5242880` (5 MB), `allowed_mime_types = ['image/jpeg', 'image/png', 'image/webp']`.
- **Client validation (`src/lib/imageValidation.js`):** Blocks SVG/HTML/XML/JS/PHP/EXE/GIF, verifies magic bytes, declared MIME, extension, image dimensions, and 5 MB cap.
- **Database / Storage RLS hardening (added in this sprint):**
  - `review_photos_author_upload` (`INSERT` for `authenticated`): requires `bucket_id = 'review-photos'`, `length(name) <= 200`, `array_length(storage.foldername(name), 1) = 2`, folder[1] = `'reviews'`, folder[2] = `auth.uid()::text`, strict filename regex `[A-Za-z0-9_-][A-Za-z0-9._-]*\.(jpg|jpeg|png|webp|JPG|JPEG|PNG|WEBP)$`, and `name !~ '\.\.'`.
  - `review_photos_authorized_read` (`SELECT` for `anon, authenticated`): requires `public.can_view_review_photo(name)` OR author's exact 2-segment `reviews/<uid>/...` path.
  - **No `UPDATE` or `DELETE` policies** exist on `storage.objects` for `review-photos` (fail-closed deny for `anon`/`authenticated`).
  - **Server-side RPC check (`submit_open_trek_review`):** Rejects `photo_paths` for `anon` (`42501`), rejects >5 paths, non-string elements, cross-UID paths, `.svg`, and `..` traversal (`22023`). Closes the previously discovered indirect exposure vector via `can_view_review_photo()`.
- **Remaining gap:** Live hosted Storage API isolation testing using real authenticated Staging accounts (Customer A / Customer B / Admin / `anon`) has **not** been executed in this session (local PGlite simulated `storage.objects` RLS only).

---

## 3. Customer Privacy & DPDP Controls

- **Public reads (`get_public_trek_reviews` + `anon` column grants):** Strictly published + approved + `permission_granted = true` rows; masks `reviewer_name` to `'Anonymous'` whenever `public_name_consent = false`; hides `submitter_email`, `certificate_email`, `certificate_full_name`, `private_traveller_name`, `internal_moderation_notes`, `verification_notes`, `idempotency_key`, `user_id`, `booking_id`.
- **Legacy name preservation:** `fn_testimonials_guard()` backs up `old.reviewer_name` into `private_traveller_name` before masking only when `consent_version is not null`.
- **Customer self-read privacy (`internal_moderation_notes` gap):**
  - Pre-`03_PROD` (reproduced in PGlite): owning Customer A **can** read `internal_moderation_notes` via direct PostgREST `SELECT` under `testimonials_self_read`.
  - Remediation built & tested: `public.get_my_reviews()` exposes strictly 14 customer-safe fields; `src/lib/reviews.js` already calls it first; `03_PROD_LOCK_CUSTOMER_PRIVATE_COLS_OPTIONAL.sql` drops `testimonials_self_read` upon **Owner Decision D**.
- **Certificate export minimization:** `submit_open_trek_review()` stores `NULL` (never `''`) when no certificate name is requested; `admin_export_certificate_reviews()` filters `where nullif(btrim(t.certificate_full_name), '') is not null`, requires `reviews.view` + `bookings.view` + `aal2`, and writes an `audit_log` row (`review_certificate_export`).

---

## 4. Admin MFA, Direct Writes & Abuse Controls

- **Direct write bypass (`testimonials_admin_write: ALL`):**
  - Pre-`02_PROD` (reproduced in PGlite): `super_admin` and `content_admin` can `INSERT`/`UPDATE`/`DELETE` `testimonials` directly at `aal1`, bypassing MFA and audit reasons.
  - Remediation built & tested: `public.admin_add_editorial_testimonial(jsonb)` enforces `reviews.moderate` + `aal2` + validation + `audit_log`; `ReviewModerationView.jsx` no longer calls `repository.insert('testimonials', ...)`; `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql` drops both `testimonials_admin_write` and `testimonials_editorial_insert` upon **Owner Decision E**.
- **Moderation & verification RPCs:** Every privileged RPC is `SECURITY DEFINER` with pinned `search_path = pg_catalog, pg_temp`, revoked from `public, anon`, enforces `admin_mfa_satisfied()` (`aal2`), and logs to `audit_log`.
- **Open-form abuse controls:** Honeypot (`website_url`), non-object JSON check (`22023`), safe int/bool casts (`22023`), email ≤ 254, idempotency key ≤ 128, scoped idempotency replay (guests cannot probe authenticated users' keys), SHA-256 `actor_hash` advisory-lock rate limit (`3/hour` — pending confirmation under **Owner Decision C**).
- **Residual note:** `testimonials_admin_select` uses `has_admin_role(null)`, allowing any active admin role (even without `reviews.view`) to SELECT `testimonials` directly. Narrowing `testimonials_admin_select` is flagged as a follow-up item outside `01_PROD`'s minimal blast radius.
- **Reviewer email MFA policy:** Pending **Owner Decision A** (whether additional restrictions are needed on viewing reviewer/certificate emails beyond `reviews.view` + `aal2` on export).
- **Security caveat:** Client-side validation, honeypots, and DB rate limits (`3/hr`) reduce casual abuse and enforce data integrity, but do **not** constitute network-level DDoS protection.
