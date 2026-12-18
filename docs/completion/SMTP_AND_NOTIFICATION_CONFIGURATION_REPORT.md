# SMTP and notification configuration report

Date: 2026-12-15.

**Email delivery is not confirmed working.** Its credentials have not been verified by this workstream, and no email was sent.

## 1. What exists

| Item | Status |
|---|---|
| Sending path in the `admin-secure-ops` Edge Function: SMTP (nodemailer) or Resend, chosen by the trusted `email_settings` row | Existing implementation preserved |
| Credential handling: the password or API key lives only in the function secret `SMTP_SECRET`; the host must be in `APPROVED_SMTP_HOSTS`; admin screens show masked values only | Existing implementation preserved |
| Idempotent `email_events` log (queued / sent / pending_provider_config / failed / suppressed; masked recipient) | Existing implementation preserved |
| Branded templates (29 keys): account verification, welcome, sign-in and password notices, enquiry acknowledgement, admin enquiry alert, booking confirmation, advance/additional/final receipts, cancellation, refund status, trek welcome, pre-trek instructions, things to carry, dos and don'ts, pickup, transport, weather and safety, postponement, trek updates, thank-you, and six trek-lead notices | Existing implementation preserved |
| Sender identities and template versions (step 35); owner-only sender management | Existing implementation preserved |
| `test_smtp` action (sends a test to the signed-in admin) | Existing implementation preserved |
| Edge Function deployment of the current code | **Waiting for deployment.** Deployment state is not verified in this brief. |
| Supabase Auth emails (sign-up confirmation, password reset) | Configuration required: custom SMTP in the Supabase dashboard (the built-in sender is rate-limited) |
| Departure reminders, payment receipts for online payments | Not automated (see the operations report) |
| WhatsApp automation | Disabled until a provider and approved templates exist |

## 2. Activation steps (owner + developer)

1. **Owner:** choose a provider, either an SMTP relay or Resend. Verify the sending domain (SPF, DKIM, DMARC) for the business domain.
2. **Developer, staging first:** set the function secrets `SMTP_SECRET`, `APPROVED_SMTP_HOSTS`, `ALLOWED_ORIGINS`, `PUBLIC_SITE_URL` and `ADMIN_SITE_URL` with the Supabase CLI. Never put them in `.env`, `VITE_` variables or chat.
3. **Admin:** save the non-secret SMTP settings (host, port, encryption, username, from-address) on the Email & SMTP screen, then run **Test SMTP**.
4. **Developer:** deploy `admin-secure-ops` to staging and send one booking email to a test booking.
5. **Owner (Supabase dashboard):** configure custom SMTP for Auth emails on staging, then production.
6. **QA:** follow the notification cases in `DEFERRED_TESTING_AND_QA_PLAN.md`.

The public site links in emails must point at the production domain, not the `vercel.app` host. `PUBLIC_SITE_URL` controls this.
