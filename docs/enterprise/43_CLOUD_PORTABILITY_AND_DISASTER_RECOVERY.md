# Cloud-Independent Architecture & Disaster Recovery Report (E11) — Anthariksha Trekkers

**Date:** 2026-11-27  
**Verified Staging Reference:** `uygidabjpzbcmmgwnrku` (`ap-southeast-2`, Postgres `17.12.0.002`)  
**Production Reference (`Untouched`):** `nyeuhreixmpajemmhhwb`  

---

## 1. Provider Abstraction Code Audit (Honest Portability State)

Inspected `src/services/platform/contracts.js`, `src/services/platform/supabaseAdapter.js`, `src/services/platform/platformClient.js`, and all `src/` imports:

| Layer | Current Implementation Reality | Honest Portability Assessment |
|---|---|---|
| **Provider Facade (`platformClient.js`)** | Exposes normalized `healthCheck()`, `repository.{list,count,upsert,insert,update,remove,rpc}`, `realtime.subscribeTable`, `functions.invoke`, `auth`, and `storage`. Supports `supabase` adapter (`supabaseAdapter.js`) or HTTP JSON BFF `createGatewayAdapter(providerId, baseUrl)` via `VITE_PLATFORM_API_BASE_URL`. | **Single Operational Provider (`Supabase`) Today.** No AWS, GCP, Azure, or custom backend BFF exists or has been tested (`createGatewayAdapter` is a client contract stub). We explicitly **do not** claim active multi-cloud portability. |
| **Database Portability** | Schema uses clean standard PostgreSQL 17 DDL (`SETUP_ALL` + `UPGRADE` + `Stages 3–6`). Moving off Supabase requires replacing PostgREST client calls (`auth.uid()` RLS policies and RPCs) with server-side BFF API endpoints enforcing equivalent session & RBAC middleware. | **High schema portability (PostgreSQL standard)**; **medium API refactoring required** (PostgREST + direct RLS assumptions). Direct `supabase` imports remain in `src/lib/{auth,cms,consent,customer,pricing,privacy}.js` and `Dashboard.jsx` (`LiveStatsRow` counts/signOut), whereas all Admin CMS/Security/Cloud/Privacy views route through `platformClient`. |
| **Authentication Portability** | Currently relies directly on Supabase Auth (GoTrue PKCE, OAuth, TOTP MFA `aal1`/`aal2`). `src/lib/auth.js` checks `/auth/v1/settings` and calls `supabase.auth.*`. | Requires an OIDC / Cognito / Identity Platform issuer + backend token verification if migrating off Supabase. |
| **Storage Portability** | Currently uses Supabase Object Storage (`trek-images`, `gallery-images`, `hero-images`) via `platformClient.storage`. Moving to S3 / GCS / Azure Blob requires BFF pre-signed upload endpoints cleanly behind the `storage` contract. | Isolated behind `platformClient.storage` across Admin media managers (`ImageManager`, `GalleryManager`, `MediaLibraryView`, `ThemeStudioView`). |
| **Email Provider Portability** | Completely decoupled at runtime via `email_settings.provider_type` (`custom_smtp`, `amazon_ses`, `google_workspace`, `microsoft_365`, `resend`) inside `admin-secure-ops/index.ts` & `handler.ts` (`nodemailer` + Resend REST), with credentials isolated in server-side `SMTP_SECRET`. | **High portability** cleanly abstracted inside Edge/serverless email dispatcher. |
| **Backup Portability** | Edge `admin-secure-ops` (`generate_encrypted_backup_manifest`) exports all `27` Anthariksha tables cleanly as AES-256-GCM JSON + SHA-256 checksum (`ANTHARIKSHA_BACKUP_TABLES`), excluding clinical attendance tables. For >`50,000` rows per table, `pg_dump` over direct Postgres URI is documented/enforced (`handler.ts:482`). | **Export format is cloud-agnostic JSON/AES-256-GCM**, though **restore verification remains unproven**. |

---

## 2. Disaster Recovery Objectives & Restore Status

| Parameter | Configured Policy / Target (`Stage 6 backup_policies`) | Actual Proven Status |
|---|---|---|
| **RPO Target** | `1440` minutes (`24` hours; `backup_policies` default) | Unverified live (`backup_policies` row not yet applied on empty Staging). |
| **RTO Target** | `120` minutes (`2` hours) | **Unproven** — zero full restore drills have executed yet. |
| **Retention** | `30` days (`backup_policies.retention_days = 30`) | Policy schema defined; automated scheduling requires external cron / CI job + secret storage on paid/ops host. |
| **Application Export Encryption** | AES-256-GCM (`crypto.subtle`) using server secret `BACKUP_ENCRYPTION_KEY` + plaintext SHA-256 verification | Mock-tested in `test_p0_remediation.mjs`; **not yet tested live on Staging**. |
| **Restore Proof Status (`restorable_verified`)** | **`false` (Unverified)** | Explicitly flagged `false` in Edge payload (`handler.ts:497, 538`), audit logs (`line 524`), and Admin UI (`CloudAndBackupView.jsx`). |

---

## 3. Safe Backup & Restore Verification Procedure (To Execute After E5 & E7)

1. Run **E5** migrations (`SETUP_ALL` -> `UPGRADE` -> `Stages 3–6`) and **E7** secrets/deploy (`BACKUP_ENCRYPTION_KEY`) on `uygidabjpzbcmmgwnrku`.
2. Trigger `generate_encrypted_backup_manifest` from Admin `Cloud & Backup` as an `aal2` `super_admin`.
3. Decrypt `.enc.json` locally using Node AES-256-GCM with the Staging `BACKUP_ENCRYPTION_KEY`, recompute SHA-256 over the decrypted plaintext JSON, verify checksum equality, and test clean table row-count reconciliation against an isolated throwaway schema/database (never overwriting active Production or live Staging mid-UAT without a clean snapshot).
4. Update `backup_policies.last_restore_tested_at` **only after** successful restore reconciliation passes end-to-end.
