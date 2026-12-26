# 204 — Backup & Recovery Readiness Report (Phase 15)

- **Date:** `2026-12-25`
- **Companion Runbook:** [188_BACKUP_AND_RECOVERY_RUNBOOK.md](188_BACKUP_AND_RECOVERY_RUNBOOK.md)

## 1. Live Hosted Backup Inspection (Supabase CLI `3.7.0`)

| Project | Region | `walg_enabled` | `pitr_enabled` | Listed Backups (`supabase backups list`) | Readiness |
|---|---|---|---|---|---|
| **Staging (`uygidabjpzbcmmgwnrku`)** | `ap-southeast-2` | `true` | **`false`** | **`[]` (`0` backups)** | **INADEQUATE (blocks hosted DDL until snapshot/approval)** |
| **Production (`nyeuhreixmpajemmhhwb`)** | `ap-southeast-2` | `true` | **`false`** | **`[]` (`0` backups)** | **INADEQUATE (blocks Production GO)** |

> [!CAUTION]
> Neither project currently lists a downloadable physical backup or Point-in-Time Recovery (PITR) snapshot via Supabase CLI. **Do not claim managed backups or PITR exist.** Upgrading to Supabase Pro (+ PITR add-on for Production) or establishing scheduled encrypted `pg_dump` + offsite storage backups is a mandatory prerequisite before Production launch.

## 2. Cryptographic Export Verification (Local Isolated Drill — Observed)
- `node scripts/backup_verify_local.mjs`: **PASS (`5/5`, exit `0`)** on `2026-12-25`:
  - HKDF-SHA256 + AES-256-GCM v2 round-trip decrypt & SHA-256 match
  - Fresh random 16-byte salt & 12-byte IV per export
  - Wrong secret rejected by GCM auth tag
  - Tampered ciphertext rejected by GCM auth tag
  - Tampered HKDF salt rejected
- **Not yet executed:** Live hosted database dump/restore drill into a clean isolated Postgres project (`restorable_verified = false` remains truthfully displayed in `CloudAndBackupView.jsx`).

## 3. Private Storage Backup Status
- Observed read-only bucket inventory: Staging (`7` buckets, `4` private), Production (`6` buckets, `3` private).
- Read-only `storage.objects` aggregation returned `[]` (no objects returned on either project).
- **Gap:** Automated offsite encrypted object-storage sync (S3/R2/GCS with versioning + Object Lock) is **not yet configured**.

## 4. Owner Actions Required
1. **Before Staging `104 → 116`:** Take a manual logical backup/export (or accept explicit non-prod risk via written approval) for `uygidabjpzbcmmgwnrku`.
2. **Before Production GO:** Enable Supabase Pro daily backups (and evaluate PITR for `nyeuhreixmpajemmhhwb`), record a verified restore drill timestamp in `backup_policies.last_restore_tested_at`, store `BACKUP_ENCRYPTION_KEY` in a separate password manager/KMS, and configure offsite encrypted Storage backup.
