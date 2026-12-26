# 41 — Staging QA & Acceptance Plan (16 End-to-End Scenarios)

**Clear Separation:** `Local Simulation` reflects tests already executed in Phases 1–3. `Live Staging` remains **NOT RUN** until owner approves Step `104`–`109`, Edge deploys, and Vercel Preview.

| # | Scenario | Local Simulation / Unit Result | Live Staging Test Steps (To Run Post-Deploy) | Expected Acceptance Criteria | Live Status |
|---:|---|---:|---|---|:---:|
| 1 | New customer registration | `test:auth` `19/19` PASS | Register fresh test email; verify non-enumerating UX & `profiles.role='user'` | Email confirmation flow works; no self-escalation | NOT RUN |
| 2 | Customer login & sign-in email | `bookingService` fixed & tested | Sign in, verify session persistence across reload, confirm single welcome email event | No duplicate email within UTC hour window | NOT RUN |
| 3 | Trek itinerary & booking enquiry | Chrome E2E `10/10` (25/25 URLs); `BookingModal` unit | Open `/experiences/kudremukh` (no popup), Book Now with coupon & non-variant trek | Full page loads; uses Step `70` atomic RPC; ref returned | NOT RUN |
| 4 | Payment success & failure (sandbox) | `test_payment_gateway` `24/24`, `test_booking_payment_journey` `7/7` | Deferred until Razorpay UI + sandbox keys approved (`OFF` today) | Tampered `amount` ignored; failed sig rejected `400` | BLOCKED (OFF) |
| 5 | Duplicate webhook replay | `test_booking_payment_journey` #5 PASS | Replay signed webhook twice against Staging `payment-gateway` | Second call returns `already_applied`; ledger unchanged | BLOCKED (OFF) |
| 6 | Booking confirmation / receipt email | `bookingOps` fixed (`test_phase2_hardening` #8) | Send receipt with `payment_id` against Staging SMTP sandbox | No `PGRST204` `500`; retry increments `attempt_count` by `+1` | NOT RUN |
| 7 | Admin enquiry alert routing | `test_phase2_hardening` #8 PASS | Retry `enq_admin:<id>` event in Control Room | Delivered to `sender_email`, **never** `customer_email` | NOT RUN |
| 8 | WhatsApp consent (`106` + `68`) | PGlite `sim_106_reconciled` `4/4` PASS | Submit NY27 variant enquiry choosing WhatsApp w/ service & marketing consent | Row in `communication_consent_events`; click-to-chat URL returned | NOT RUN |
| 9 | WhatsApp delivery failures | `test_whatsapp_messaging` `17/17`, `test_phase2_hardening` #11 | Trigger mock failed dispatch or DB error (`OFF` today) | `db_errors` surfaces HTTP `500`; no silent `200` | BLOCKED (OFF) |
| 10 | Refund & cancellation cumulative cap | PGlite `sim_109_phase2` `7/7` PASS | Record 60% partial refund, then attempt 50% partial refund on same booking | Second refund rejected with `22023 Cumulative refund...` | NOT RUN |
| 11 | Review submission (`/review`) | `test:reviews` + `test_enterprise_review_system` PASS | Submit review w/ photo + check `get_review_submission_policy()` | Stored `pending_review`; photo in private bucket | NOT RUN |
| 12 | Review moderation & consent revoke | `104` PG 17.8 parsed | Moderator revokes permission (`true -> false`) & attempts edit of review body | Revoke succeeds; body edit blocked (`42501`) | NOT RUN |
| 13 | Certificate batch approval/dispatch | PGlite `sim_105_106` `12/12` | Direct `UPDATE certificate_batches SET status='approved'` as admin; then via RPC | Direct `UPDATE` blocked (`42501`); RPC succeeds with valid emails | NOT RUN |
| 14 | Backup v2 creation & local decrypt | `backup_verify_local` `5/5`, `test_phase2_hardening` #1 | Download `.enc.json` v2 backup from `/control-room` | Envelope contains `encryptionVersion: 2`, `kdf`, `saltHex`, `aad`; decrypts locally | NOT RUN |
| 15 | Admin 11-role & MFA boundaries | `test:iam` `55/55`, `GroupPicturesManager` fixed | Test `admin` on Group Pictures, `editor` blocked from IAM, `use_recovery_code` | Server denies unauthorized RPCs (`42501`); recovery revokes sessions | NOT RUN |
| 16 | Cross-customer & Trek Lead isolation | `102` Storage `11/11` `[PRIOR-DOC]` | Test Customer A vs B bookings, Lead A vs B `ops-evidence` upload/read | All cross-account & cross-plan accesses return `DENY` (`403`/`404`) | NOT RUN |
