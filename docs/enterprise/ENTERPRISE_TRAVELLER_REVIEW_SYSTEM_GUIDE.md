# Anthariksha Trekkers — Enterprise Traveller Review & Feedback System Guide

> **Brand Identity:** `"Born to Trek, Built to Explore"`  
> **Scope:** Upgraded existing review platform (`/review`, public `Testimonials` / `TrekReviews`, Customer `MyTrekReviews`, and Admin `ReviewModerationView` + `ReviewQrAndExportPanel`).  
> **Execution Status:** Code & SQL migration files created cleanly; **no SQL executed, no production Supabase access, no commit/push/deploy performed.**

---

## 1. Architecture & Components Reused

The upgrade extends the existing review stack (`testimonials`, `bookings`, `treks`, `homestays`, `audit_log`) without introducing a duplicate review system:

| Layer | File Path | Role |
|---|---|---|
| Database Migration | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql` | Additive schema, RPCs, RLS, cooldown, QR tokens, storage bucket, Realtime |
| Rollback SQL | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/96R_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_ROLLBACK.sql` | Reverts step 96 additions without dropping prior review data |
| Verification SQL | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/97_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_VERIFICATION.sql` | Non-destructive schema, grant, RLS, RPC, and Realtime checks |
| Pure Validation & Export | `src/lib/reviewCompliance.js` | Input sanitization, N/A-safe category averaging, CSV formula-safe Excel export |
| QR Code Matrix Encoder | `src/lib/qrCode.js` | ISO/IEC 18004 Byte-mode QR Versions 1–8 ECC Level M + self-verification |
| ID Card PNG / Vector PDF | `src/lib/idCardExport.js` | Verified PNG/PDF CR80 ID-card back artwork (Dark Navy `#091529` + Gold `#D4A843`) |
| Reviews Client & Realtime | `src/lib/reviews.js` | Detailed RPC calls, signed photo URLs, QR issuance/validation, Realtime helper |
| CMS Provider | `src/lib/cms.js` | Realtime subscription refreshing `approvedReviews` without full reload |
| Traveller Review Page | `src/modules/reviews/ReviewPage.jsx` | `/review` multi-category submission page with QR token validation & consents |
| Routing & SEO Control | `src/app/AppRouter.jsx`, `src/config/seoRoutes.js`, `vercel.json` | Registers `/review` as non-indexed interactive route (`X-Robots-Tag: noindex`) |
| Public Panels | `src/components/Testimonials.jsx`, `src/components/reviews/TrekReviews.jsx` | `"What our trekkers say."`, strict `Anonymous` fallback, provider pills, photos |
| Customer Portal | `src/components/reviews/MyTrekReviews.jsx`, `src/components/reviews/ReviewFormModal.jsx` | Links completed bookings to `/review?booking=...`; synced consent wording |
| Admin Moderation UI | `src/admin/editors/ReviewModerationView.jsx`, `src/admin/editors/ReviewQrAndExportPanel.jsx` | Overview dashboard, 7 category tabs, provider filters, photo moderation, QR & CSV export |

---

## 2. Database Schema Changes & Migration Order

### Execution Order (Owner Manual Review Required)
1. Take a database snapshot before executing any migration.
2. Execute `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql` in Staging Supabase SQL Editor.
3. Execute `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/97_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_VERIFICATION.sql` and confirm all `OK` assertions pass.
4. Keep `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/96R_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_ROLLBACK.sql` ready if rollback is needed (note: rollback preserves base `testimonials` rows while dropping new helper tables/columns).

### Schema Additions (`96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql`)
- **`public.trek_leaders`**: Preloads `Manoj`, `Harsh`, `Hari Krishna`, `Sunil`, and `Devaraju`; centrally manageable via `admin_upsert_trek_leader(...)`.
- **`public.review_qr_tokens`**: Stores SHA-256 `token_hash` (never raw secrets in public policies), `token_type` (`leader` / `campaign`), `leader_id`, `campaign_slug`, `revoked_at`, and audit metadata. Public callers use `resolve_review_qr_token(p_token)`.
- **`public.review_account_cooldowns`**: Tracks `user_id`, `last_review_id`, `last_submitted_at`, and `cooldown_until` (`+ 24 hours`) for transactional server-enforced 24h cooldown across devices/sessions.
- **`public.trek_departures` & `public.bookings`**: Nullable linkage columns (`homestay_id`, `homestay_name`, `bus_provider`, `jeep_provider`, `trek_leader_id`, `trek_leader_name`) so reviews derive real booking/departure context without fabricating missing providers.
- **`public.testimonials`**: Additive columns for all 6 categories (`rating`, `bus_rating`, `homestay_rating`, `jeep_rating`, `trek_leader_rating`, `food_rating`), JSONB `subratings`, optional written fields (`overall_review`, `homestay_feedback`, `bus_feedback`, `jeep_feedback`, `trek_leader_feedback`, `food_feedback`, `general_suggestion`), privacy & consent columns (`private_traveller_name`, `public_name_consent`, `consent_version`, `consent_recorded_at`), certificate fields (`certificate_full_name`, `certificate_email`), photo moderation (`photo_paths`, `photo_consent`, `photo_moderation_status`), and idempotency (`idempotency_key`).
- **Private Storage Bucket (`review-photos`)**: Private read policy via `public.can_view_review_photo(object_name)` allowing owners/admins always, and public viewers ONLY when the owning review is `approved` + `is_published` + `photo_consent = true` + `photo_moderation_status = 'approved'`.
- **Realtime**: `testimonials` added cleanly to `supabase_realtime`.

---

## 3. Security, Privacy & Moderation Lifecycle

### Anonymity & Column Least Privilege
- Direct `SELECT` privileges for `anon` on `public.testimonials` exclude sensitive columns (`private_traveller_name`, `certificate_full_name`, `certificate_email`).
- If `public_name_consent` is `false`, the server stores `'Anonymous'` into `testimonials.reviewer_name`, while preserving the private verification name in `private_traveller_name` for admins only.
- `get_public_trek_reviews(...)` returns only `approved` + `is_published = true` + `permission_granted = true` rows and computes `'Anonymous'` whenever `public_name_consent` is false.
- UI helpers (`resolvePublicReviewerName`) enforce the same `'Anonymous'` rule cleanly as defense-in-depth.

### 24-Hour Account Cooldown & Admin Deletion Rule
- `_submit_review_core` acquires `pg_advisory_xact_lock(hashtext('review_submit:' || v_uid::text))` to serialize concurrent clicks/requests from the same account.
- If `idempotency_key` already exists on `testimonials` for that `user_id`, the RPC returns the existing review idempotently (`idempotent: true`) instead of creating duplicates or throwing confusing errors.
- Otherwise, `review_account_cooldowns` rejects submissions for 24 hours after the last successful submission.
- **Admin Delete Exception:** `admin_delete_trek_review(p_review_id, p_reason)` deletes the review, logs an audit record (without retaining unnecessary personal body/photo text), and clears `review_account_cooldowns` when `last_review_id = p_review_id`, allowing the traveller to submit again.
- **Rejection Policy:** Rejecting a review via `moderate_trek_review` sets `moderation_status = 'rejected'`, `is_published = false`, and **retains** the 24-hour cooldown unless explicitly deleted by an admin.

---

## 4. Admin Operations Guide

### Overview & Category Tabs
Open **Admin → Reviews & Ratings**:
1. **Overview Cards:** Displays `Total / New 24h`, `Pending Queue`, `Approved / Rejected`, `Deleted (Audit)`, `Overall Avg`, `Photos Pending`, plus non-N/A category averages (`Homestay`, `Bus`, `Jeep`, `Trek Leader`, `Food`).
2. **Tabs:** Switch between `All Reviews`, `Overall Trek`, `Homestay`, `Bus / Tempo`, `Jeep / Local`, `Trek Leaders`, `Food`, and `Leader QR & Certificates`.
3. **Provider Filters:** Each service tab activates its provider filter dropdown (Homestay dropdown populated from `homestays` + review records; Leader dropdown defaulting to Manoj, Harsh, Hari Krishna, Sunil, Devaraju; Bus/Jeep providers when recorded) and calculates live category averages across non-N/A ratings.
4. **Full Details & Photos:** Click **Full details** on any card to inspect private vs public name preferences, consent version/timestamp, subratings, all comments, and Approve/Reject uploaded photos.

### Trek Leader QR & ID Card Generator
1. Open the **Leader QR & Certificates** tab.
2. Select **Individual Trek Leader ID Card** (or **General / Campaign QR**) and choose the Trek Leader (or use **Manage Leaders** to add/activate a leader).
3. Click **Generate Scannable QR**. The server creates an unguessable signed token (rotating previous tokens for that slot) and validates the QR URL `https://antharikshatrekkers.com/review?leader=<token>`.
4. Verify the **Verified ISO 18004** indicator and preview the Dark Navy & Gold CR80 card back displaying `"Born to Trek, Built to Explore"` and `"Scan to Share Your Trek Experience"`.
5. Export **QR (.PNG)**, **ID Card (.PNG)**, or **Print-Ready Card (.PDF)**. Revoke lost/outdated QR codes anytime from the Issued QR Registry.

### Certificate Excel Export
1. In **Leader QR & Certificates**, optionally filter by Trek.
2. Click **Download Certificate Export (.CSV)**.
3. Exports UTF-8 BOM CSV sanitized against Excel formula injection with: `Booking Reference`, `Trek Name`, `Batch / Date`, `Certificate Full Name`, `Certificate Email`, `Moderation Status`, `Submitted At`.
4. **No automated emails are sent** in this phase; certificates are handled later via the owner's manual Excel/Gmail workflow.

---

## 5. High-Concurrency & Durable Queue Architecture

### Currently Implemented (Client + PostgreSQL / Supabase)
- Client submission disables duplicate clicks, generates a deterministic UUID `idempotency_key` per attempt, lazy-loads `/review`, uses debounced single-channel Realtime subscriptions, and paginates admin review views (`25` items per page).
- PostgreSQL RPC serializes same-account concurrency via `pg_advisory_xact_lock`, enforces cooldowns atomically, and filters N+1 lookups via indexed foreign keys and `get_public_trek_reviews` / `admin_get_review_overview`.

### Infrastructure Dependency for Durable Background Queues (100+ Concurrent Users)
- **Important architectural boundary:** Browser memory cannot implement a durable queue. Ordinary review submissions and reads execute directly against ACID PostgreSQL transactions, which remain reliable up to Supabase connection pool limits (ensure **Supavisor Transaction Mode** port `6543` is enabled cleanly).
- For **asynchronous heavy tasks** (image compression/thumbnail generation, post-moderation email/WhatsApp dispatch once approved, burst write buffering), provision **Supabase Edge Functions + `pgmq` (Supabase Queues)** with bounded worker concurrency and idempotent consumers.

---

## 6. Indian Privacy, Consumer & IP Compliance Assessment

Assessed against official MeitY/PIB publications and statutory rules:

1. **Digital Personal Data Protection Act, 2023 & DPDP Rules, 2025 (`G.S.R. 846(E)`):**
   - Rules 1, 2, and 17–21 commenced on November 13, 2025; Rule 4 (Consent Managers) commences November 13, 2026; core Data Fiduciary notice, verifiable consent, rights, and retention provisions (Rules 3, 5–16, 22–23) commence **May 13, 2027**.
   - **Implemented:** Purpose-specific collection notice at `/review`, versioned consent record (`dpdp-2025-v1` + UTC timestamp), unchecked-by-default public-name consent (`Anonymous` fallback), separate photo-publication consent, strict data minimisation (no Aadhaar/passport/ID docs collected), private certificate columns isolated from public APIs.
   - **[OWNER/LEGAL APPROVAL REQUIRED]:** Insert official legal entity name, registered postal address, Data Protection / Grievance Officer name & verified grievance email/contact channel in the Privacy Notice prior to general enforcement readiness.
2. **Information Technology Act, 2000 (Section 43A & Reasonable Security Practices):**
   - Server-enforced RLS policies, signed short-lived storage URLs on private bucket `review-photos`, column-level `anon` restrictions, HTML sanitization + plain-text rendering (XSS defense), and admin MFA enforcement (`admin_mfa_satisfied()`).
3. **Consumer Protection Act, 2019 / E-Commerce Rules, 2020 / BIS IS 19000:2022:**
   - Only booking-verified customer submissions (`is_verified = true` derived from confirmed `bookings`) display the Verified Trekker / Verified Booking badge; no fake reviews or synthetic ratings are invented; moderator approvals/rejections/deletions maintain an immutable audit trail without altering submitted ratings.
4. **Copyright & Photograph Publication Permission:**
   - Photos are stored privately and never displayed publicly unless `photo_consent = true` AND an authorized admin sets `photo_moderation_status = 'approved'`. **[OWNER/LEGAL APPROVAL REQUIRED]:** Confirm photographer/traveller license grant wording in `/review` meets commercial counsel expectations.

---

## 7. Deferred Verification & QA Test Cases (Phase 18)

Per project instructions (**"18. TESTING IS A SEPARATE LATER PHASE"**), full end-to-end and production/staging database QA are deferred until owner SQL review and approval. Recommended test matrix for the QA phase:

1. **Authentication & Eligibility:** Unauthenticated redirect/sign-in on `/review`; ineligible bookings excluded; selecting multiple completed bookings cleanly populates verified homestay/bus/jeep context.
2. **QR Forgery & Lock:** Valid `?leader=<token>` locks Trek Leader read-only; modified/forged/revoked `?leader=...` parameter shows clear error banner and does not pre-lock unauthorized leaders.
3. **Category Ratings & N/A:** Leaving Bus/Jeep/Food as `Not Applicable` stores `NULL` (never `0`) and excludes those entries from provider averages.
4. **Anonymity & Privacy:** Unchecked public-name consent saves `'Anonymous'` to public `reviewer_name`; `certificate_full_name` and `certificate_email` remain inaccessible via `anon` REST queries.
5. **24h Cooldown & Concurrency:** Double-clicking submit sends same `idempotency_key` (1 row created); submitting a second booking review within 24h fails server-side across browsers; admin **Reject** keeps cooldown; admin **Delete** clears cooldown and logs audit.
6. **Realtime Propagation:** Customer submit appears in Admin Queue; Admin Approve + Publish appears on Home `"What our trekkers say."` and Trek detail page without manual page reload.
7. **QR & Export Verification:** Decode exported PNG and PDF QR codes with a mobile scanner or QR decoder to verify scanability; verify CSV opens cleanly in Excel without formula execution.
8. **XSS & Upload Hardening:** `<script>`/`<img onerror>` payloads stored/rendered safely as text; oversized or non-image files rejected client-side and server-side.
