# 11 — Backup and Disaster Recovery

**Date:** 2026-12-22 · **Status:** `Partially implemented` — **backups NOT yet verified restorable (`restorable_verified: false`).**

## 1. Current Reality & Critical Gaps

| Dimension | Actual Current State | Risk |
| --- | --- | :---: |
| **Table Coverage** | Edge `ANTHARIKSHA_BACKUP_TABLES` (`admin-secure-ops/handler.ts`) exports only **`27` of `145` tables** (omits certificates, tickets, payments extensions, consents, privacy, comms, IAM, reviews, ops) | **HIGH** |
| **Memory Limit** | Buffers up to `50,000` rows/table in Edge RAM (OOM risk as data grows) | **MEDIUM** |
| **Encryption KDF** | AES-256-GCM using single-pass unsalted `SHA-256(rawSecret)` (needs HKDF + salt + key-version metadata) | **MEDIUM–HIGH** |
| **Automated Off-Site `pg_dump`** | **None** configured in repo/CI | **HIGH** |
| **Restore Verification** | `restorable_verified: false` hardcoded; **zero** restore drills completed | **HIGH** |
| **Storage Buckets** | No automated backup/sync of private buckets (`review-photos`, `ops-evidence`, `booking-documents`, `group-pictures`) or public media | **MEDIUM–HIGH** |
| **Shared Production DB** | `nyeuhreixmpajemmhhwb` co-hosts 7 other-app tables; platform PITR affects **both** apps | **HIGH** |

## 2. Targets vs Proven Status (`docs/enterprise/43_CLOUD_PORTABILITY_AND_DISASTER_RECOVERY.md`)

- **RPO Target:** `1440 min` (`24 h`) policy row (tighten via Supabase PITR once enabled & verified). **Proven:** Unverified.
- **RTO Target:** `120 min` (`2 h`). **Proven:** Unverified.
- **Retention Target:** `30 days`. **Proven:** Policy schema only.
- **Recovery Ownership:** Owner / Technology & Operations Lead (`G. Sunil Kumar`), coordinated with co-hosted application owner for any Production DB restore.

## 3. Target Recovery Architecture & Safe Drill Plan (Pending Owner Approval)

1. **Automated Full Logical Backups:** Scheduled `pg_dump` (GitHub Actions or dedicated ops host, explicit table-list/exclude-list isolating Anthariksha tables from the 7 other-app tables), AES-256-GCM + HKDF encryption, uploaded to immutable off-site object storage (e.g., R2/S3/B2 with versioning).
2. **Pre-Migration Snapshots:** Continue running `00S_PROD_PRE_ROLLOUT_SNAPSHOT.sql` and downloading snapshots off-Supabase before every Production DDL change.
3. **Storage & Config Inventory:** Periodically sync Storage buckets off-site and maintain encrypted runbook checklist of Vercel/Supabase secret *names* (never committed in git).
4. **Quarterly Isolated Restore Drill:** Restore latest encrypted dump into a **throwaway local/isolated Postgres 17 instance** (never Production!), verify SHA-256 checksums, table row counts, RLS enabled count, and critical RPC execution. Update `backup_policies.last_restore_tested_at` **only after** documented pass.
