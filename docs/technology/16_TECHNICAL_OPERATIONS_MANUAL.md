# 16 — Technical Operations Manual

**Date:** 2026-12-22 · **Audience:** Founders, Tech/Ops Lead (`G. Sunil Kumar`), Coordinators, Incident Responders

## 1. Daily Operational Workflows

- **Bookings & Enquiries:** Admin Control Room (`/control-room`) → `TicketBookingManagementView` (verify any error toast count after load; manual payment verification remains active until Razorpay is approved).
- **Trek Lead Operations:** `/trek-lead` (least-privilege portal; participant attendance, pickup lists, collection reports awaiting admin verification, private `ops-evidence` uploads).
- **Group Email & Updates:** `GroupUpdatesView` (sandboxes preview safely; atomic batch sending & unified suppression apply once Edge `admin-secure-ops` is redeployed).
- **Certificates:** Batch approval strictly through `admin_approve_certificate_batch` RPC (SQL `105` blocks direct `UPDATE` and blank `recipient_email`).
- **Reviews & Moderation:** `/review` + `ReviewModerationView` (requires `01_PROD` on Production to resolve live outage).
- **WhatsApp Follow-Up:** Manual `wa.me` links using `preferred_contact_channel === 'whatsapp'` (automated Cloud API stays OFF until approved).

## 2. Standard Engineering Checks (PowerShell 5.1)

```powershell
Set-Location 'D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers'
npm.cmd run scan:secrets
node scripts/check_rpc_contracts.mjs
node scripts/audit_platform_health.mjs
node scripts/test_tech_completion_fixes.mjs
node scripts/test_cto_remediation.mjs
npm.cmd run build:staging
```

## 3. Rollback & Incident Quick Guide

1. **Frontend defect:** Vercel dashboard → instant promote previous healthy deployment.
2. **Edge Function defect:** `supabase functions deploy <fn> --project-ref <ref>` from prior good tag.
3. **Database issue:** Stop writes, verify dependent rows, run paired `ROLLBACKS/*R_*.sql`. **Never run PITR on shared Production `nyeuhreixmpajemmhhwb` without coordinating the co-hosted application owner.**
4. **Suspected secret leak:** Do **not** paste secret values into tickets/chat; identify location, assess git history, and have owner rotate immediately.

## 4. Automation Candidates (Requiring Explicit Approval Before Enabling)

- Automated booking-status / payment-failure alerts (PII-free webhook/email).
- Scheduled uptime + `get_review_submission_policy()` synthetic probe.
- Scheduled off-site `pg_dump` (Anthariksha-scoped on shared Prod DB) + weekly freshness check.
- Automated CI checks on GitHub PRs (`.github/workflows/ci.yml`).
- *Never automate customer marketing/transactional sends or financial refunds without explicit business sign-off.*
