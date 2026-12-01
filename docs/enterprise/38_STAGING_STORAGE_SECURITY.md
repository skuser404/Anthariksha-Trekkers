# Staging Storage Security Verification Report (E6) — Anthariksha Trekkers

**Date:** 2026-11-27  
**Target Staging Project:** `uygidabjpzbcmmgwnrku` (`ap-southeast-2`)  
**Status:** **CONFIGURATION VERIFIED READ-ONLY / RLS STORAGE POLICIES PENDING E5 EXECUTION**  

---

## 1. Application Storage Usage Audit (Code-Verified)

Inspected `src/services/platform/supabaseAdapter.js` and all `src/` upload/list/delete calls:
- **Public Image Buckets Used by Application:**
  1. `trek-images` — used in `ImageManager.jsx` & `MediaLibraryView.jsx`
  2. `gallery-images` — used in `GalleryManager.jsx` & `MediaLibraryView.jsx`
  3. `hero-images` — used in `ThemeStudioView.jsx` (`themes/...`) & `MediaLibraryView.jsx`
- **Private Documents / Backups Isolation:**
  - Encrypted database backups (`CloudAndBackupView.jsx` & `admin-secure-ops`) are streamed as encrypted JSON downloads (`blob`) and recorded only as SHA-256 metadata in `backup_records` (authenticated admin RLS only). **Zero backups or user documents are uploaded to public buckets.**

---

## 2. Live Staging Bucket Configuration vs Target RLS State (`uygidabjpzbcmmgwnrku`)

Read-only SQL query verified on `uygidabjpzbcmmgwnrku`:

| Bucket ID | Public Read | Size Limit (`bytes`) | Allowed MIME Types | Current `storage.objects` Policies | Target E4/Stage 6 Policy State |
|---|---|---|---|---|---|
| `gallery-images` | `true` | `5242880` (5 MB) | `image/jpeg`, `image/png`, `image/webp` | **`0` (`[]`)** | `"Public images read"` (`SELECT`), `"Admin images write"` (`INSERT`), `"Admin images update"` (`UPDATE`), `"Admin images delete"` (`DELETE`) scoped to `public.has_admin_role(array['super_admin', 'content_admin'])`. |
| `hero-images` | `true` | `5242880` (5 MB) | `image/jpeg`, `image/png`, `image/webp` | **`0` (`[]`)** | Same minimal bucket-isolated & RBAC-scoped policies. |
| `trek-images` | `true` | `5242880` (5 MB) | `image/jpeg`, `image/png`, `image/webp` | **`0` (`[]`)** | Same minimal bucket-isolated & RBAC-scoped policies. |

---

## 3. E6 Live Storage Verification Plan (Blocked Pending E5 Execution)

Because E5 migrations (`SETUP_ALL.sql` + `Stage 6`) were blocked at the client MCP confirmation gate, live upload/delete RLS tests cannot yet run against `uygidabjpzbcmmgwnrku`. Once E5 runs:
1. Query `pg_policies where schemaname = 'storage' and tablename = 'objects'` to confirm all 4 policies exist (and were not skipped by `insufficient_privilege`).
2. Test public anonymous HTTP `GET` of uploaded test image in `trek-images`.
3. Test `super_admin` / `content_admin` upload (`<= 5 MB` PNG/JPEG/WebP) + delete succeeds.
4. Test unauthorized (`anon`, normal customer `role='user'`, `read_only_auditor`, `booking_admin`) upload/delete is rejected (`403` / RLS violation).
5. Test oversize (`> 5 MB`) and disallowed MIME (`application/javascript`, `image/svg+xml`, `text/html`) upload rejection (`415` / `400`).
