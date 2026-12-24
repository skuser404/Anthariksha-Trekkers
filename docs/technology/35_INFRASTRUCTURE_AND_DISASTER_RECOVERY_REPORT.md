# 35 — Infrastructure, Backup & Disaster Recovery Report

**Staging:** `uygidabjpzbcmmgwnrku` (PG `17.12`, dedicated) · **Production:** `nyeuhreixmpajemmhhwb` (PG `17.11`, **shared DB w/ 7 other-app tables**)

## 1. Phase 2 Backup Coverage & Critical Fix
- **Critical P0 fix applied (`CloudAndBackupView.jsx:183-192`):** The admin UI previously discarded `saltHex`, `kdf`, and `encryptionVersion` returned by v2 HKDF-SHA256 `admin-secure-ops/handler.ts`, producing **permanently undecryptable `.enc.json` files** once deployed. Fixed to write `format: 'anthariksha-aes256gcm-v2'`, `encryptionVersion: 2`, `kdf: 'HKDF-SHA256'`, `saltHex`, `aad`, and `restorableVerified`.
- **Plaintext export pagination fixed (`CloudAndBackupView.jsx:121-170`):** Replaced silent 1,000-row cap with paginated reads up to `50,000` rows, explicit `truncatedTables` warning header/toast, delayed `URL.revokeObjectURL`, and surfaced `backup_records` insert failure instead of empty `catch {}`.

### Verified Backup Coverage Matrix (Exact Repo SQL Counts)
| Category | Tables in Repo SQL | Backed Up by `ANTHARIKSHA_BACKUP_TABLES` | Gap | Risk |
|---|---:|---:|---:|---|
| Core Catalogue, Content & Settings | 22 | 22 (`treks`, `batches`, `trek_pricing`, `trek_images`, `trek_itinerary_days`, `destinations`, `homepage_*`, `promotional_banners`, `faqs`, `testimonials`, `site_*`, `visual_pages`, `announcements`, `gallery_images`, `nearby_places`, `social_links`, `terms_documents`, `trek_guidelines`, `trip_categories`) | 0 | Low |
| Core Users, Bookings, Coupons, Leads | 5 | 5 (`profiles`, `bookings`, `coupon_redemptions`, `planning_requests`, `contact_messages`) | 0 | Low |
| **Bookings Ledger Extensions** (`enquiries`, `payments`, `documents`, `tickets`, `travellers`, `cancellations`, `refunds`, `invoices`, history) | ~12 | **0** | ~12 | **CRITICAL** |
| **Payment Gateway** (`orders`, `events`, `settings`) | 3 | **0** | 3 | **High** (once live) |
| **Privacy / DPDP Consents & Suppression** | ~8 | **0** | ~8 | **CRITICAL** |
| **Comms, Email & WhatsApp Logs/Templates** | ~10 | **0** | ~10 | **High** |
| **IAM, Sessions, Recovery Codes & `audit_log`** | ~10 | **0** | ~10 | **CRITICAL** |
| **Certificates, Reviews Extensions & Trek Lead Ops** | ~94 | **0** | ~94 | **High** |
| **TOTAL (vs `mig+stg+prod` / vs all 4 incl. `database-management/`)** | **`145` / `164`** | **`27`** | **`118` / `137`** | **`18.6%` / `16.5%` coverage** |

## 2. Safe Restore-Drill Plan (Zero Customer Data Exposure)
1. **Provision isolated throwaway PG 17 instance** (local Docker or dedicated temporary Staging branch — never Production).
2. **Run Anthariksha-scoped `pg_dump`** (`--schema=public` excluding the 7 other-app marker tables on Production) stored encrypted via KMS/HKDF-SHA256 in an immutable private bucket (`retention >= 30 days`).
3. **Restore into throwaway PG 17** and reconcile: table count, row counts per table, FK integrity, `email_events` / `coupon_redemptions` / `refunds` constraints, and RLS enabled status.
4. **Update `restorable_verified`** only after a signed drill transcript records exact RPO/RTO timings (current target: RPO `<= 24h`, RTO `<= 2h`; tighten with PITR on shared Production coordinating with the co-hosted app owner).
5. **Destroy throwaway instance** and delete any temporary decrypted artifact.

## 3. Infrastructure, CI/CD & Media Status
- **CI (`.github/workflows/ci.yml`) upgraded:** now runs `test_itinerary_and_coupon.mjs`, `test_phase2_hardening.mjs`, AND an **offline Vite `build:staging` gate** on every PR/push (Node `24`). *Still needs GitHub push + branch protection activation.*
- **Vercel (`vercel.json`):** HSTS preload, `DENY`, `nosniff`, `Permissions-Policy`, COOP/CORP, CSP, `no-referrer` on `/review`, `/trek-lead`, `/lead-portal`, asset `404` exclusion (no SPA fallback for missing `/assets/*`).
- **Media bloat (`audit_platform_health.mjs`):** `public/` is **`164.39 MB`** across `197` files (`17` filenames with spaces; largest: `public/Kudremukh Trek.mp4` 19.81 MB, `public/green_hilltop.mp4` 13.36 MB, `public/images/blue-sky-ridge.jpg` 11.49 MB, `public/tags-background.mp4` 10.48 MB, `public/images/green-ridge.jpg` 9.45 MB). Recommend CDN/object-storage offload + WebP compression.
- **Monitoring:** `scripts/health_probe.mjs` ready (`14/14` local checks); **zero live uptime probes, Sentry, or APM active yet.**
