# 234 — Phase 16A Staging Encrypted Logical Backup Instructions

- **Target:** **Staging ONLY (`uygidabjpzbcmmgwnrku`)** — *Anthariksha Trekkers Staging* (`ap-southeast-2`, PostgreSQL `17.12`, `164` base tables).
- **Cost:** **₹0 / $0** (no subscription upgrade or purchase required).
- **Why Needed:** `supabase backups list --remote=uygidabjpzbcmmgwnrku` returned `walg_enabled: true`, **`pitr_enabled: false`**, **`backups: []`**. Take this local encrypted logical backup **before** manually running Steps `104 → 116` in the Supabase Dashboard SQL Editor.
- **Safety Rule:** Never run these commands against Production (`nyeuhreixmpajemmhhwb`), never commit backup files or passphrases to Git, and never store the encryption passphrase in the same folder as the archive.

---

## 1. Option A (Recommended, Full Schema + Data): Encrypted `pg_dump` / CLI Dump

Run **yourself** in PowerShell (outside the Git repository, e.g., `$HOME\AT-Backups\staging-2026-12-25`):

```powershell
# 1. Create an encrypted-at-rest destination folder outside the repo
$BackupDir = "$HOME\AT-Backups\staging-$(Get-Date -Format 'yyyy-MM-dd-HHmm')"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

# 2. Export schema & data separately (uses your existing authenticated CLI link to uygidabjpzbcmmgwnrku)
#    Note: run ONLY after confirming supabase/.temp/project-ref is uygidabjpzbcmmgwnrku!
supabase db dump --remote=uygidabjpzbcmmgwnrku --schema public -f "$BackupDir\staging_public_schema.sql"
supabase db dump --remote=uygidabjpzbcmmgwnrku --schema public --data-only --use-copy -f "$BackupDir\staging_public_data.sql"

# 3. Also export schema-only for auth metadata (never share publicly) if needed for FK checks
supabase db dump --remote=uygidabjpzbcmmgwnrku --schema storage -f "$BackupDir\staging_storage_schema.sql"
```

> **Note:** `supabase db dump` requires Docker Desktop running locally OR you can use `pg_dump` directly with the Staging Session Pooler connection string from Supabase Dashboard → **Connect** (never paste the password into chat or shell history files).

### Encrypt Immediately & Record SHA-256 Checksum
Use **7-Zip** (AES-256 + header encryption) or **OpenSSL** (AES-256-CBC + PBKDF2):

```powershell
# Option 1: OpenSSL (if installed) — prompts securely for a strong passphrase
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$BackupDir\staging_public_schema.sql" -out "$BackupDir\staging_public_schema.sql.enc"
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$BackupDir\staging_public_data.sql"   -out "$BackupDir\staging_public_data.sql.enc"
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$BackupDir\staging_storage_schema.sql" -out "$BackupDir\staging_storage_schema.sql.enc"

# Remove unencrypted plaintext SQL after confirming .enc files exist & are non-empty
# (Verify file sizes first before deleting plaintext!)
Get-ChildItem $BackupDir -Filter '*.enc' | Select-Object Name, Length

# Record SHA-256 checksums for every encrypted archive
Get-FileHash "$BackupDir\*.enc" -Algorithm SHA256 | Format-Table -AutoSize | Tee-Object -FilePath "$BackupDir\SHA256SUMS.txt"
```

*(If using 7-Zip GUI: right-click → Add to archive → format `7z`, encryption `AES-256`, check **Encrypt file names**, enter a 24+ char passphrase from your password manager, then delete plaintext `.sql` files and run `Get-FileHash <archive>.7z -Algorithm SHA256`.)*

---

## 2. Option B (Fast App-Level Supplement): Admin Control Room Export
1. Sign in to Staging Preview `/control-room` as `super_admin` (MFA/AAL2).
2. Open **Backup & Recovery** → run **Step-Up Root Unlock**.
3. Click **Export Verified JSON Backup (Step-Up)**.
   - Exports 15 core Anthariksha tables with SHA-256 hash logged to `public.backup_records`.
   - **Limitation:** Does **not** include SQL functions, triggers, RLS policies, or Storage binaries — treat as a supplement to Option A, not a full replacement.

---

## 3. Secure Off-Repo Storage & Passphrase Custody
- Store the encrypted `.enc` / `.7z` archive + `SHA256SUMS.txt` in **two separate places** outside Git:
  1. Encrypted local drive / external USB (BitLocker enabled).
  2. Private cloud folder (Google Drive / OneDrive / S3 private bucket with MFA enabled).
- Store the **decryption passphrase** separately in a password manager (Bitwarden / 1Password / KeePassXC) — **never** next to the backup file, **never** in Git, **never** in chat.
- Retain Staging pre-migration backups for at least **30 days** after Phase 16B acceptance.

---

## 4. Checksum Verification Procedure
Before relying on or restoring any archive:
```powershell
Get-FileHash "$BackupDir\*.enc" -Algorithm SHA256
# Compare each Hash character-for-character against SHA256SUMS.txt.
# Any mismatch = corrupted/tampered file — DO NOT restore.
```

---

## 5. Isolated Restore Procedure (Never Restore Over Live DB Directly)
1. Spin up a **disposable empty PostgreSQL 17 database** (local Docker `postgres:17` or a new temporary Supabase project — never `nyeuhreixmpajemmhhwb`!).
2. Verify SHA-256 hashes match `SHA256SUMS.txt`.
3. Decrypt to a temporary directory:
   ```powershell
   openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in staging_public_schema.sql.enc -out restore_schema.sql
   openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in staging_public_data.sql.enc   -out restore_data.sql
   ```
4. Restore schema first, then data (`psql "$ISOLATED_DB_URL" -v ON_ERROR_STOP=1 -f restore_schema.sql` then `restore_data.sql`).
5. Confirm table count (`164` base tables prior to `113`) and row counts (`treks=236`, `testimonials=1`, `coupons=3`).
6. Confirm RLS is enabled on all tables (`SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND NOT c.relrowsecurity;` → expect `0`).
7. Shred/delete temporary decrypted `.sql` files immediately after verification.

---

## 6. Storage Buckets Requiring Separate Protection (Staging `uygidabjpzbcmmgwnrku`)
Database SQL dumps do **not** contain binary objects inside Supabase Storage. Protect these **7 buckets** separately:

| Bucket ID | Visibility | Max Size | Allowed MIME Types | Protection Priority |
|---|---|---|---|---|
| `booking-documents` | **PRIVATE** | 10 MB | `application/pdf` | **Critical** (customer PDFs — keep encrypted offsite) |
| `review-photos` | **PRIVATE** | 5 MB | `image/jpeg, image/png, image/webp` | **High** (consent-gated customer photos) |
| `group-pictures` | **PRIVATE** | 5 MB | `image/jpeg, image/png, image/webp` | **High** (consent-gated batch photos) |
| `ops-evidence` | **PRIVATE** | 5 MB | `image/jpeg, image/png, image/webp, application/pdf` | **High** (lead evidence files) |
| `gallery-images` | Public | 5 MB | `image/jpeg, image/png, image/webp` | Medium (re-uploadable marketing assets) |
| `hero-images` | Public | 5 MB | `image/jpeg, image/png, image/webp` | Medium |
| `trek-images` | Public | 5 MB | `image/jpeg, image/png, image/webp` | Medium |

*(Read-only Staging check on `2026-12-25` returned `0` rows in `storage.objects`; confirm visually in Supabase Dashboard → Storage before running migrations.)*
