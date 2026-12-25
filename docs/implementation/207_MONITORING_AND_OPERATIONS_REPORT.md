# 207 — Monitoring, Alerts & Operational Health Report (Phase 15)

- **Date:** `2026-12-25`
- **Source Modules Audited:** `src/lib/systemHealth.js`, `src/lib/adminAlerts.js`, `src/admin/Dashboard.jsx`, `src/admin/modules/CloudAndBackupView.jsx`, `scripts/health_probe.mjs`, `src/lib/logger.js`, `src/lib/resilience.js`, `public/health.json`, and SQL Step `116`.

## 1. Defect Found & Fixed During Phase 15 Audit
- **Bug:** Phase 14's `Dashboard.jsx`, `adminAlerts.js`, and `116_OPERATIONAL_ALERTS_AND_HEALTH.sql` queried `trek_group_pictures.is_published`, which does **not** exist on Staging or Production. Live schema reconciliation confirmed the real column is **`publication_status`** (`'private' | 'published'`).
- **Fix Applied Locally:** Updated all 3 files + added a regression assertion in `scripts/test_phase14_ops_monitoring_continuity.mjs`.

## 2. Monitoring Capability Matrix

| Capability | Status | Evidence |
|---|---|---|
| Honest 4-state health model (`operational` / `degraded` / `unavailable` / `not_verified`) | **PASS (local)** | `test_phase14_ops_monitoring_continuity.mjs` verifies static `/health.json` HTTP 200 never marks DB/Auth/APIs green |
| Canonical trek detail probe (`/experiences/kudremukh`) | **PASS (local)** | Verified in `dist/sitemap.xml` and Chromium smoke test (`Kudremukh Trek`) |
| PII-free alert deduplication & section routing | **PASS (local)** | `dedupeOperationalAlerts()` + `redactText()` tested; zero alerts on empty inputs |
| External synthetic probe CLI (`scripts/health_probe.mjs`) | **PASS (local)** | Exit codes `0` / `1` / `2` verified with `--json` & `--strict` |
| Structured redacted logging + correlation IDs | **PASS (local)** | `logger.js`, `bookingService.js` (`logWarn`), `ReviewPage.jsx` (`logError` + `sanitizeUserErrorMessage`) |
| Persistent DB alert dedup (`staff_notifications.dedup_key`) & `admin_system_health_snapshot()` | **BLOCKED (Staging SQL `116`)** | Patched locally; awaiting backup gate & Staging execution |
| Scheduled external uptime runner (cron / GitHub Action) | **NOT CONFIGURED** | Owner must supply scheduled runner & alert destination (no secrets committed) |
| Live Edge Function health (`payment-gateway`, `whatsapp-messaging`) | **`not_verified`** | Honestly reported as `not_verified` until deployed & configured |

## 3. Christmas 2026 Temporary Announcement Verification (Section 17)
- Verified `DEFAULT_CHRISTMAS_CONFIG` in [announcements.js](../../src/lib/announcements.js):
  - Window: **`2026-12-24T00:00:00+05:30` → `2026-12-27T00:00:00+05:30`** (active today, `2026-12-25` IST — **NOT** removed prematurely!).
  - `homepage_only=true`, `show_popup=true`, `dismiss_hours=24`, popup suppressed on `/review`, `/control-room`, `/login`, `/register`, `/profile`, and all non-homepage routes.
  - Auto-expires immediately after `2026-12-27T00:00:00+05:30` without manual code removal.
  - Persistent DB announcement fields require Staging Step **`115`** (`115_ANNOUNCEMENTS_ALERTS_AND_ITINERARY_STATUS.sql`).
