# 46 — Staging Backup & Restore Validation

**Date:** 2026-12-23 · **Mode:** Executed full isolated **synthetic** end-to-end backup → encrypt → decrypt → restore drill locally in PGlite (`backup_restore_drill_local.mjs`). **Zero customer data exported or exposed.**

## 1. Executed Local End-to-End Restore Drill Result: **`PASS`**
| Drill Stage | Result | Exact Evidence |
|---|:---:|---|
| Synthetic source DB export (`treks`, `bookings`, `communication_consent_events`) | **PASS** | `2`, `2`, `1` rows exported cleanly |
| HKDF-SHA256 + 16B random salt + 12B IV + AAD AES-256-GCM v2 encryption | **PASS** | `format: "anthariksha-aes256gcm-v2"`, `encryptionVersion: 2`, `kdf: "HKDF-SHA256"` |
| Serialized JSON envelope metadata preservation (matches `CloudAndBackupView.jsx`) | **PASS** | `saltHex` (`32` hex chars), `ivHex`, `aad`, `sha256Checksum`, `rowCounts` preserved |
| Decrypt & SHA-256 integrity verification | **PASS** | `sha256Matched: true` |
| Restore into **fresh isolated throwaway PGlite database** | **PASS** | `restoreElapsedMs: 1769` ms |
| Row-count reconciliation (`treks`, `bookings`, `communication_consent_events`) | **PASS** | `{"treks":2,"bookings":2,"communication_consent_events":1}` exact match |

## 2. Live Staging Backup/Restore Status: **`NOT TESTED` (Blocked on Redeploy & Full `pg_dump`)**
- Live Staging `admin-secure-ops` (`v2`) has **NOT** yet been redeployed with the Phase 2/3 fixes (`saltHex`/`kdf`/`encryptionVersion` v2 output).
- Edge manifest covers **`27 / 164`** live Staging public tables (`16.5%`). Full off-site automated `pg_dump` covering all `164` tables + Storage buckets + live Staging restore drill remains **pending owner infrastructure setup** (`restorable_verified` remains honestly **`false`** for hosted DBs).
