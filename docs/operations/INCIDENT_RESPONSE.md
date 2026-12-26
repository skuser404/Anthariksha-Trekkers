# Incident Response Guide — Anthariksha Trekkers

**Last Updated:** 25 Dec 2026 (Phase 2)  
**Logging Standard:** Never record customer emails, phone numbers, bearer tokens, JWTs, webhook secrets, or card details in tickets, logs, or chat messages. Always reference the `correlationId` (`X-Correlation-ID` response header or `(Ref: ...)` shown in ErrorBoundaries).

---

## 1. Severity & Initial Triage

| Severity | Definition | Target Initial Response |
|---|---|---|
| **SEV-1** | Public website down, live payment double-charge/leak, active security breach, or Production DB outage | Immediate (`< 15 min`) |
| **SEV-2** | Bookings, Auth, Control Room, or Trek Lead portal degraded for all users | `< 1 hr` |
| **SEV-3** | Single workflow bug, non-critical email delay, or Preview/Staging defect | Same business day |

First 3 steps for any incident:
1. Check `https://antharikshatrekkers.com/health.json` (CDN/SPA liveness) and Supabase Status (`status.supabase.com`).
2. Capture timestamp (UTC), affected route/endpoint, HTTP status, and `X-Correlation-ID` / UI `Ref`.
3. Contain impact first (disable payments / roll back deploy) before deep root-cause analysis.

---

## 2. Playbooks

### A. Website Unavailable (5xx / DNS / Blank Screen)
- Check `GET /health.json`. If non-200 or timeout, check Vercel Deployment status and DNS records.
- If a recent deploy caused blank screens or `chunk_load_failed` errors (`portal-loader`), immediately **Promote** the previous healthy deployment in Vercel (`docs/infrastructure/ROLLBACK_RUNBOOK.md`).
- Confirm `/`, `/experiences/kudremukh`, and `/sitemap.xml` return HTTP `200`.

### B. Supabase Unavailable (Auth / DB Timeout)
- Check `status.supabase.com` and run read-only probe against Supabase `/auth/v1/health` with the public anon key.
- Verify connection pool saturation and slow queries in Supabase Dashboard (never run ad-hoc destructive SQL).
- Public prerendered SEO pages continue serving from Vercel CDN; inform coordinators that live bookings/admin actions are temporarily paused.

### C. Authentication Failure (Login / OAuth / MFA Lockout)
- Confirm Supabase Auth Redirect URL allowlist matches exact origin (`https://antharikshatrekkers.com` or `http://localhost:5173`).
- For admin MFA (`aal2`) lockouts, verify `admin_sessions` expiry/revocation and `admin_role_assignments.is_active`. Use an MFA recovery code (`IamCenter` / `use_recovery_code`) only through the sanctioned recovery flow.
- Note for Step `112`: `trek_lead_profiles` with `role_tier = 'operations_manager'` require `aal2` — verify MFA enrollment before assuming an auth outage.

### D. Booking Failure (Form Error / RPC `22023` or `42501`)
- Capture the UI error message and correlation `Ref` (no customer PII).
- Check `111_` variant pricing configuration (`with_transport` / `without_transport` configured? `availability_status = 'available'`?).
- Confirm PostgREST schema cache is fresh (`notify pgrst, 'reload schema';`) after any migration.
- Check `audit_log` for blocked transitions (`trg_bookings_status_transition_guard` rejects reversals from `cancelled` or `completed`).

### E. Payment Verification Failure / Late Capture
- **Immediate Containment:** Set Edge secret `PAYMENTS_ENABLED=false` and run `admin_set_online_payments(false, 'payment verification incident')` as MFA-verified admin.
- Inspect `payment_gateway_events` (by `provider_event_id`, `outcome`, `outcome_detail`) and `audit_log` (`gateway_event_needs_review`, `gateway_event_amount_mismatch`, `gateway_event_rejected_signature`).
- Cross-check Razorpay Dashboard settlement status by `provider_order_id` / `provider_payment_id` and `X-Correlation-ID`. Never manually mark a booking `fully_paid` without verified provider settlement or bank UTR.
- For late captures on `cancelled`/`expired` orders (`112_`), issue a manual refund via Razorpay Dashboard and reconcile through the authorized admin cancellation/refund workflow.

### F. Notification Delivery Failure (SMTP / Resend / Outbox)
- Inspect `email_delivery_logs` by `status` (`pending_provider_config`, `failed`, `skipped_invalid`, `sent`) and masked recipient (`recipient_masked`).
- Confirm `ENFORCE_SMTP_ALLOWLIST`, `APPROVED_SMTP_HOSTS`, and `SMTP_SECRET` are set in Supabase Edge secrets (never in `VITE_*`).
- If `ops_send_test_campaign_email` returns HTTP `409`, the recipient is on `marketing_suppression_list` (expected safety behavior).
- Retry failed campaign/lead dispatches using the idempotent retry actions (`ops_retry_failed_campaign_emails` / `ops_process_lead_outbox`).

### G. Database Migration Failure
- **Stop immediately.** Do not blindly re-run partially executed scripts.
- Verify target project reference first (`uygidabjpzbcmmgwnrku` Staging vs `nyeuhreixmpajemmhhwb` Production). All `111_`/`112_` scripts wrap changes in `begin; ... commit;` so syntax/gate failures roll back automatically.
- Run the matching `*V` verification script to inspect actual database state before choosing retry vs `*R` rollback.
- If rolling back Step `109` (`109R`), roll back `admin-secure-ops` at the same time (**`N-6`**).

---

## 3. Post-Incident Review Checklist
- Root cause & timeline (UTC) using correlation IDs only (zero PII/secrets).
- Confirm customer bookings, payments, and `audit_log` integrity.
- Add a regression test in `scripts/test_*.mjs` covering the failure mode.
