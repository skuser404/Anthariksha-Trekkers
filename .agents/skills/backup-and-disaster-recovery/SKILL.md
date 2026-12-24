---
name: backup-and-disaster-recovery
description: >-
  Use this skill when designing, auditing, or validating database backups,
  PITR, encrypted exports, off-site storage, RPO/RTO targets, or restore drills
  for Anthariksha Trekkers (respecting the shared Production database).
---

# Backup & Disaster Recovery

## Purpose
Ensure Anthariksha Trekkers data can be reliably backed up and restored within defined RPO/RTO targets without corrupting or exposing the co-hosted Production application.

## When to Activate
- Reviewing `admin-secure-ops/handler.ts` backup manifest logic, `CloudAndBackupView.jsx`, `backup_policies`, Supabase PITR settings, or recovery runbooks (`docs/enterprise/43_*`).

## Required Inspection Steps
1. Verify current coverage of `ANTHARIKSHA_BACKUP_TABLES` (`27` of `145` tables) vs actual schema tables.
2. Check encryption algorithm, KDF (`SHA-256` single-pass vs target HKDF/versioned metadata), memory caps (`50,000` rows), and `restorable_verified` flag.
3. Confirm Production DB (`nyeuhreixmpajemmhhwb`) co-hosts 7 other-app tables so PITR blast radius is documented.

## Engineering Standards
- Define explicit RPO (target `<= 24h`; tighter once PITR active) and RTO (target `<= 2h`), retention (`30` days), and recovery owners.
- Keep backup exports cloud-agnostic and table-scoped so Anthariksha data can be restored cleanly without overwriting the co-hosted application.
- Never hardcode `restorable_verified: true` without an actual timestamped restore test log.

## Security Requirements
- Encrypt off-site backups using strong authenticated encryption (AES-256-GCM) with salted/HKDF-derived keys and key-version metadata.
- Store backup keys outside the database and repository; never run destructive restore drills against Production.

## Validation Procedures
1. Run `npm.cmd run test:p0` (verifies mock encrypted manifest logic).
2. Perform restore drills strictly on an isolated throwaway Postgres/Staging database and record row counts + SHA-256 checksum matches.

## Common Failure Patterns
- Treating a `27`-table Edge JSON export as a full `145`-table database backup.
- Running full-database PITR restore on shared Production without coordinating the co-hosted app owner.
- Assuming backups work without executing a real restore test.

## Acceptance Criteria
- Automated backup covers 100% of Anthariksha tables + Storage bucket inventory + config checklist.
- At least one documented isolated restore drill passes end-to-end before flipping `restorable_verified`.

## References to Official Documentation
- Supabase Database Backups & PITR: https://supabase.com/docs/guides/platform/backups
- PostgreSQL `pg_dump` / `pg_restore`: https://www.postgresql.org/docs/17/app-pgdump.html
- NIST SP 800-34 (Contingency Planning): https://csrc.nist.gov/pubs/sp/800/34/r1/final
