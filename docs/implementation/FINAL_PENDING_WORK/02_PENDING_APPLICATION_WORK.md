# 02 — Pending Application & Integration Work

Work items not yet enabled, awaiting pending database migrations, owner confirmations, or third-party credentials:

## 1. Unbuilt / Future Admin & Customer UI Screens (documented in earlier backend reports)
- **Research Candidate Review Screen:** UI replacement for direct draft creation in `CatalogueImportView` (`CATALOGUE_AND_RESEARCH_APPROVAL_REPORT.md` §5; awaits Staging Step `58 -> 59`).
- **Pay-Online Checkout Button & Gateway Attempts View:** Disabled by design (`Online Payment Coming Soon`) until Razorpay/payment provider agreement, Step `60 -> 61`, and `payment-gateway` Edge Function deployment (`PAYMENT_INTEGRATION_STATUS.md` §5).
- **Dashboard Summary Cards for Operations Reports (Step 62/76):** Full verification outputs of Steps `63` & `77` remain outstanding on Staging before end-to-end QA.

## 2. Features Intentionally Disabled / Deferred
- **WhatsApp Business Cloud API:** Edge function (`supabase/functions/whatsapp-messaging/`) not deployed; `WHATSAPP_ENABLED` unset; Meta templates require Meta Business approval after Step `68` verification (`69`).
- **Razorpay / Online Payment Capture:** Deferred by owner instruction; Step `60` ships with `online_payments_enabled = false`.
- **Automated Emails / Scheduled Departure Reminders:** Awaits verified SMTP domain, Edge Function secrets (`SMTP_SECRET`), and approved email templates (`SMTP_AND_NOTIFICATION_CONFIGURATION_REPORT.md`).

## 3. Business / Legal Pending Actions
- **Legal Publication Sign-Off (`POLICY_VERSIONS.approvedForPublication = false`):** Public legal pages withhold unconfirmed `[PENDING BUSINESS CONFIRMATION]` banners/tags from general customer support displays where inapplicable, while full Terms/Cancellation fee figures and formal CIN/GST/street address require written owner confirmation and Indian lawyer review (`docs/LEGAL_REVIEW_CHECKLIST.md`).
- **Staging QA Execution:** Interactive live-staging QA (`docs/completion/DEFERRED_TESTING_AND_QA_PLAN.md`) against live Staging auth, Step `90`–`97` RPCs, and mobile/desktop viewports remains to be executed after owner runs pending SQL.
