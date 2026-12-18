# Backend completion report

Date: 2026-12-15. Backend workstream.

## 1. New in this brief (local only: not executed, not deployed, not committed)

| Deliverable | Files | Status |
|---|---|---|
| Research approval workflow | `ANTHARIKSHA_STAGING_SQL/58_…`, `58R_…`, `59_…` | Implemented locally; database migration prepared but not executed |
| Online payment architecture (OFF) | `60_…`, `60R_…`, `61_…` | Implemented locally; database migration prepared but not executed |
| Payment Edge Function | `supabase/functions/payment-gateway/` (`index.ts`, `handler.ts`, `razorpay.ts`, `README.md`); `supabase/config.toml` entry | Implemented locally; waiting for configuration and deployment |
| Operations reporting | `62_…`, `62R_…`, `63_…` | Implemented locally; database migration prepared but not executed |
| Staging price reconciliation | `64_…`, `64R_…` | Prepared; owner approval required; staging only |
| Research data public-access fix | `65_…`, `65R_…` | Prepared; recommended now |
| Tests | `scripts/test_payment_gateway.mjs` (24 checks), `scripts/test_backend_steps_58_64.mjs` (10 checks, plus optional simulations) | Pass locally |
| Execution guide section for 58–65 | `ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md` (only that section was added) | Done |

## 2. Existing backend preserved (unchanged in this brief)

- **Edge Function `admin-secure-ops`.** Booking emails, notifications, SMTP test, lead operations, campaign batches, encrypted backup manifest and IAM actions.
- **Booking ledger RPCs:**
  - `customer_submit_booking_enquiry(_quoted)`
  - `admin_create_ticket`
  - `admin_record_payment`
  - `customer_request_cancellation`
  - `admin_process_cancellation_refund`
  - `preview_booking_pricing`
- **Catalogue:**
  - `admin_save_trek_pricing`
  - `admin_set_trek_lifecycle`
  - the coupon functions (`admin_delete_coupon` and others)
  - `get_hidden_trek_ids`
- **Operations:**
  - `lead_submit_collection_report`
  - `admin_verify_collection_report`
  - `lead_update_pickup_status`
  - `revoke_expired_trek_lead_assignments`

## 3. API contracts for the frontend workstream

| Area | Contract |
|---|---|
| Research review | `CATALOGUE_AND_RESEARCH_APPROVAL_REPORT.md` §5 |
| Online payment | `PAYMENT_INTEGRATION_STATUS.md` §5 |
| Dashboard and reports | `OPERATIONS_MANAGEMENT_COMPLETION_REPORT.md` §2 |
| Trip status | `docs/enterprise/89_CONSOLIDATED_RECONCILIATION_REPORT.md` §7 |

The general rules for these contracts:

- Errors use Postgres codes:
  - `42501`: no permission or no step-up;
  - `22023`: invalid input or a refused transition;
  - `23505`: duplicate;
  - `P0002`: not found.
- All amounts are integer paise.
- Write calls need the existing step-up dialog.

## 4. Not done, and why

| Item | Reason |
|---|---|
| Automatic departure reminders | Needs verified SMTP, approved templates and a scheduler first |
| WhatsApp automation | Disabled until a provider and approved templates exist |
| Google Sheets sync | Disabled until configured (existing flag) |
| Production database package for steps 43+ | Production lacks step 43. A separate reviewed package is needed; the owner has not approved one. |
| Changes to step 55 or its seed | They belong to the frontend workstream. Findings and the step 65 fix are documented instead. |
