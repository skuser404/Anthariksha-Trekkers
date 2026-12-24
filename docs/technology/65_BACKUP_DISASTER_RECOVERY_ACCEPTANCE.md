# 65 — Backup & Disaster Recovery Acceptance Report

**Status:** **`PARTIALLY COMPLETE`** (Encryption v2 + UI envelope + local synthetic restore drill **`PASS`**; **hosted full `164`-table `pg_dump` & isolated hosted restore drill `NOT TESTED`**).

| Control | Current Evidence | Status |
|---|---|:---:|
| **AES-256-GCM v2 (HKDF-SHA256 + 16B salt + 12B IV + AAD)** | `admin-secure-ops/handler.ts` + `backup_verify_local.mjs` (`5/5 PASS`) | **PASS (local)** |
| **UI Envelope Metadata Preservation** | `CloudAndBackupView.jsx` fixed (`encryptionVersion: 2`, `kdf`, `saltHex`, `aad`) | **PASS (local)** |
| **Plaintext Export Pagination & Truncation Warning** | Paginated to `50,000` rows/table; `truncatedTables` warning; logged errors surfaced | **PASS (local)** |
| **Local Isolated Synthetic Restore Drill** | `backup_restore_drill_local.mjs`: exact SHA-256 + row counts reconciled (`1,769 ms`) | **PASS (local)** |
| **Table Coverage** | Edge manifest covers **`27 / 164` (`16.5%`)** live Staging public tables (`137` omitted incl. `payments`, `refunds`, `consent_events`, `audit_log`, `cert_batches`) | **PARTIALLY COMPLETE** |
| **Hosted Staging PITR / Retention** | Must be confirmed by owner in Supabase Dashboard (plan-dependent) | **NOT TESTED** |
| **Automated Off-Site `pg_dump` + Storage Bucket Backup** | Not yet provisioned (recommend encrypted private bucket, `>= 30d` retention) | **NOT TESTED** |
| **Target RPO / RTO** | Target `RPO <= 24h`, `RTO <= 2h` (tighten via PITR coordinating w/ shared Prod app owner) | Documented |
| **Hosted `restorable_verified`** | Honestly remains **`false`** until an isolated hosted Staging restore drill completes | **`false`** |
