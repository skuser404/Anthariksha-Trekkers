# 26 — Monitoring and Recovery Readiness

**Date:** 2026-12-22 · **Mode:** Local verification of synthetic probe and HKDF-SHA256 backup encryption. **Zero paid subscriptions activated; zero Production restore tests executed.**

## 1. Executable Tooling Built & Tested Locally

### A. Synthetic Health & Security-Header Probe (`scripts/health_probe.mjs`)
- PII-free zero-dep Node probe verifying HTTP `2xx/3xx`, response time, `HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `CSP`, `Referrer-Policy: no-referrer` on `/review` & `/trek-lead`, `Cache-Control: no-store` on `/trek-lead` & `/control-room`, and optional read-only `get_review_submission_policy()` check.
- Exits `1` on failure so GitHub Actions cron or uptime runners can alert automatically.
- **Verified locally** against synthetic HTTP header test server (`test_health_probe.mjs`).

### B. Encrypted Backup v2 Verifier (`scripts/backup_verify_local.mjs`)
- Upgraded `encryptAes256Gcm()` in [handler.ts](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/supabase/functions/admin-secure-ops/handler.ts) from unsalted single-pass `SHA-256` to **HKDF-SHA256 + random 16-byte salt + random 12-byte IV + AAD (`anthariksha-backup-v2`) + `encryptionVersion: 2`**.
- **Executed `5 passed, 0 failed` (`EXIT=0`):**
  1. Round-trip decrypt matches exact plaintext & SHA-256 checksum.
  2. Fresh random salt & IV produce distinct ciphertexts per export.
  3. Wrong secret key rejected by AES-GCM auth tag.
  4. Tampered ciphertext rejected by AES-GCM auth tag.
  5. Tampered HKDF salt rejected.

## 2. What Is STILL NOT Operational (Honest Status)

| Capability | Current Status | Required Owner Action |
| --- | :---: | --- |
| Live uptime monitoring & alerting (`/` + `/review` RPC) | **NOT ACTIVE** | Schedule `health_probe.mjs` via GitHub Actions cron or free UptimeRobot/Better Stack |
| Frontend error tracking (Sentry / APM) | **NOT ACTIVE** | Approve provider + configure `beforeSend` PII scrubbing |
| Full `145`-table automated off-site `pg_dump` | **NOT ACTIVE** | Edge manifest still covers `27/145` tables; configure Anthariksha-scoped `pg_dump` + immutable bucket |
| Verified database restore drill (`restorable_verified`) | **`false`** | Run isolated throwaway Postgres 17 restore test & document row-count reconciliation |
| Supabase Auth Leaked Password Protection | **OFF (Staging WARN)** | Enable in Supabase Auth Dashboard |
| Recommended RPO / RTO | Target `<= 24h` / `<= 2h` | Tighten RPO with PITR (coordinating co-hosted Production app owner!) |
