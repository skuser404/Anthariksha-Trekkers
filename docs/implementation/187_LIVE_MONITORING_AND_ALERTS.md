# 187 — Live Monitoring & Operational Alerts Architecture (Phase 14)

- **Scope:** Real-time service health checks, external synthetic probing, deduplicated admin operational alerts, and PII-safe structured logging.
- **Core Rule:** Static HTTP `200` on `/health.json` or `/` **never** marks the database, authentication, booking API, review API, or payment gateway as healthy.

## 1. Health Status Model (`src/lib/systemHealth.js`)
Every probe returns exactly one of four honest states:

| Status | Meaning | Overall Aggregation Rule |
|---|---|---|
| `operational` | Live read-only probe succeeded against the real endpoint (`< 1800ms`) | Returned only when all critical checks are `operational` |
| `degraded` | Endpoint reachable but slow (`>= 1800ms`), partial, unexpected JSON (e.g. SPA HTML fallback), or non-critical check unavailable | Dominates `not_verified` and `operational` |
| `unavailable` | Network failure, timeout (`8s` client / `10s` CLI), HTTP `5xx`, or missing critical RPC | Dominates all other states for critical probes |
| `not_verified` | Probe skipped cleanly (offline build, unauthenticated session, or optional external gateway disabled/unset) | Returned when no failures occur but a critical check could not be run |

## 2. Monitored Services (Zero Mutating Writes, Zero PII)
1. **Web SPA Shell (`web_spa`)** — `GET /health.json`, requires exact `{ status: "ok", kind: "static-spa-liveness" }`.
2. **Trek Detail Page (`trek_detail_route`)** — `GET /experiences/kudremukh` (canonical URL verified against `dist/sitemap.xml`).
3. **Database & REST (`supabase_db`)** — Read-only `HEAD` count on public `treks`.
4. **Authentication (`auth_service`)** — `GET /auth/v1/settings` (reports reachability and Google OAuth flag without exposing keys).
5. **Review API (`review_service`)** — `POST /rest/v1/rpc/get_review_submission_policy` (`submission_available=true` required for `operational`).
6. **Group Photos API (`group_photos`, non-critical)** — `list_visible_group_pictures` RPC sample (`p_limit: 1`).
7. **Booking & Enquiry API (`booking_api`)** — Authenticated staff read-only head count on `booking_enquiries` (never creates test enquiries).
8. **Image Upload Storage (`image_upload`, non-critical)** — Authenticated metadata listing (`limit: 1`) on private `review-photos` and `group-pictures` buckets (never uploads test objects).
9. **Payment Gateway Edge (`payment_gateway`, non-critical)** — Authenticated `payment-gateway` `{ action: "config" }` call; disabled/unconfigured reports `not_verified` honestly instead of false failure or false green.

Surfaced in:
- **Admin Overview** (`src/admin/Dashboard.jsx` → *Live System Health* strip with `Re-check` button & timestamp)
- **Cloud & Database Health** (`src/admin/modules/CloudAndBackupView.jsx` → *End-to-End Service Health Matrix*)

## 3. External CLI & Scheduled Monitoring (`scripts/health_probe.mjs`)
Run manually or from an external cron/GitHub Actions uptime schedule (never stores secrets in repo):

```powershell
# Local or Preview web check (unverified backend exits 0; add --strict to exit 2)
node scripts/health_probe.mjs --base http://127.0.0.1:4173 --json

# Full Staging or Production probe with security headers + Supabase backend
$env:HEALTH_SUPABASE_URL = "https://<project-ref>.supabase.co"
$env:HEALTH_ANON_KEY     = "<publishable-anon-key>"
node scripts/health_probe.mjs --base https://antharikshatrekkers.com --check-headers --strict --json
```

Exit codes:
- `0`: Healthy (no `unavailable`; no `degraded`/`not_verified` when `--strict` is omitted)
- `2`: `degraded` or `not_verified` with `--strict` enabled
- `1`: One or more `unavailable` failures

## 4. Deduplicated Operational Alerts (`src/lib/adminAlerts.js` + SQL Step `116`)
- **Reuses existing Step 68 tables:** `public.staff_notifications` and `public.staff_notification_reads` (zero duplicate notification tables).
- **Alert categories:** `booking_new`, `enquiry_new`, `review_new`, `review_pending`, `group_photo_new`, `payment_failure`, `system_failure`, `integration_failure`, `cancellation_requested`, `refund_open`, `security_incident`.
- **Step `116` Staging SQL** (`ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/116_OPERATIONAL_ALERTS_AND_HEALTH.sql`):
  - Adds nullable `dedup_key` + partial unique index `staff_notifications_dedup_uidx`.
  - Adds guarded PII-free triggers: `trg_testimonials_notify_pending`, `trg_group_pictures_notify_new`, `trg_payment_orders_notify_failure`.
  - Adds staff-only read-only `admin_system_health_snapshot()` RPC returning aggregate counts + `last_backup_at` (`search_path = pg_catalog, pg_temp`, revoked from `public, anon`).
- **Frontend guarantees:** `dedupeOperationalAlerts()` deduplicates by `dedupKey`, prioritizes highest severity & newest timestamp, scrubs emails/phones/JWTs/Bearer tokens via `redactText()`, generates zero marketing notifications, and produces zero alerts when underlying queues are empty.

## 5. Structured Redacted Client Logging (`src/lib/logger.js` + `src/lib/resilience.js`)
- `bookingService.js` uses structured `logWarn()` instead of raw `console.warn()`.
- `ReviewPage.jsx` attaches correlation IDs (`revup-*`, `revsub-*`) via `logError()` and sanitizes internal SQL/schema messages via `sanitizeUserErrorMessage()` while preserving clear user validation messages.
