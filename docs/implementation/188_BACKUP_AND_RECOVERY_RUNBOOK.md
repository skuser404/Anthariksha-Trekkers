# 188 — Backup & Disaster Recovery Runbook (Phase 14)

- **Scope:** Database backup strategy, private storage backup strategy, retention, integrity verification, isolated restore drill evidence, PITR prerequisites, ownership, and emergency recovery steps.
- **Safety Rule:** Never run destructive restore commands against Production (`nyeuhreixmpajemmhhwb`). Always restore into an **isolated** non-production environment first.

## 1. Current Backup Architecture & Verified Evidence
| Layer | Mechanism | Integrity Check | Current Verified Status |
|---|---|---|---|
| **Application Export (Client, Step-Up)** | `CloudAndBackupView.jsx` (`exportVerifiedBackup`) exports 15 core Anthariksha tables as JSON/CSV under MFA Step-Up Auth and logs manifest in `public.backup_records` | SHA-256 (`crypto.subtle.digest`) + truncation warning (`MAX_ROWS=50000`) | Implemented locally; live hosted manifest check requires Staging/Prod access |
| **Server-Encrypted Archive (Edge, Step-Up)** | `admin-secure-ops` (`generate_encrypted_backup_manifest`) exports 27 Anthariksha tables (`ANTHARIKSHA_BACKUP_TABLES`) encrypted with **HKDF-SHA256 + AES-256-GCM v2 + AAD (`anthariksha-backup-v2`)** | Random 16-byte salt + 12-byte IV + GCM auth tag + SHA-256 plaintext hash | **Local drill PASS (`5/5`)** via `node scripts/backup_verify_local.mjs` on 2026-12-25 |
| **Managed Postgres Backups / PITR** | Supabase managed daily backups / Point-in-Time Recovery (plan-dependent) | Supabase dashboard timestamp & restore test | **Not verified on hosted tier** (UI truthfully notes Free Tier manual exports unless upgraded) |
| **Private Storage Buckets** | `review-photos`, `group-pictures`, `booking-documents`, `ops-evidence` | Object path manifest + periodic encrypted bucket sync | **Strategy documented; automated offsite sync pending owner storage target** |

## 2. Local Cryptographic Restore Drill Evidence (2026-12-25)
Command executed: `node scripts/backup_verify_local.mjs` (exit `0`, isolated synthetic data — zero Production connection):
1. `PASS` HKDF-SHA256 + AES-256-GCM v2 round-trip decrypt & SHA-256 match
2. `PASS` Fresh random salt & IV produce unique ciphertext each run
3. `PASS` Wrong decryption key rejected by AES-GCM tag
4. `PASS` Tampered ciphertext rejected by AES-GCM auth tag
5. `PASS` Tampered HKDF salt rejected

## 3. Recommended Retention & Objectives
Configured via `public.backup_policies` (editable under Step-Up Auth in **Admin → Backup & Recovery**):
- **Target RPO:** `1440` min (24h) on daily exports; `<= 5` min once Supabase Pro PITR is enabled.
- **Target RTO:** `120` min (2h) for full restore + smoke verification.
- **Retention:** `30` days encrypted offsite copies (keep `BACKUP_ENCRYPTION_KEY` in a separate password manager / KMS — **never** next to the backup archives or in Git).

## 4. Storage Backup Procedure (Private Buckets)
Database exports do **not** include binary objects inside Supabase Storage. Schedule an owner-run encrypted sync to offsite object storage (S3/R2/GCS with versioning + Object Lock):
1. Authenticate with least-privilege backup token (never commit keys).
2. Enumerate and copy objects from `review-photos`, `group-pictures`, `booking-documents`, and `ops-evidence` preserving exact bucket/path keys.
3. Generate SHA-256 manifest JSON alongside the backup batch and store encrypted.
4. Keep bucket access strictly private; verify zero public URLs are created.

## 5. Emergency Recovery Runbook (Isolated First!)
1. **Declare Incident & Freeze Writes:** Open an incident in **Admin → Security Centre & SOC** (`security_incidents`). Record UTC time, affected tables/routes, and correlation IDs.
2. **Verify Backup Integrity:** Confirm the archive's `sha256Checksum` matches the logged `backup_records` manifest. Never decrypt with keys stored in shell history.
3. **Provision Isolated Target:** Restore into a clean temporary Staging/recovery Postgres project (never overwrite Production directly). Note that Production (`nyeuhreixmpajemmhhwb`) is shared with 7 clinical rotation tables — filter strictly to `ANTHARIKSHA_BACKUP_TABLES`.
4. **Restore Schema & Data:** Apply reviewed migrations (`BEGIN`/`COMMIT`) before loading row data in FK dependency order. Re-run `*V` verification SQL scripts.
5. **Reconcile Counts & Security:** Compare row counts against `rowCounts` manifest, verify RLS is enabled on every table (`inspect_database_readiness`), confirm `public` / `anon` lack write access.
6. **Re-point & Smoke Test:** Run `node scripts/health_probe.mjs --base <recovery-url> --supabase-url <recovery-supa> --check-headers --strict --json`. Only after passing smoke checks and owner approval, update DNS/Vercel env vars (60s TTL rollback available) and record `last_restore_tested_at`.

## 6. Ownership & Credential Custody
- **Primary Technology & Recovery Lead:** G. Sunil Kumar (Technology & Operations Lead)
- **Business Escalation & Approval Authority:** R. Manoj (Founder & Lead Organizer)
- **Required Off-Repo Credentials:** Supabase Dashboard Owner/PITR access, `BACKUP_ENCRYPTION_KEY`, offsite encrypted storage credentials, Vercel Project Admin, GitHub Repository Admin.
