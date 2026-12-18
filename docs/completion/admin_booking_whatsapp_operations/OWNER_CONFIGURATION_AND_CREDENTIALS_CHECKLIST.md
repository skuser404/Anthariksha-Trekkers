# Owner configuration and credentials checklist

Date: 2026-12-15. For: the owner. Gemini's version: `docs/enterprise/OWNER_CONFIGURATION_AND_CREDENTIALS_CHECKLIST.md`. Earlier list: `docs/completion/EXTERNAL_CREDENTIALS_AND_OWNER_ACTIONS.md`.

**This lists names only — never values.**
- Never paste a password, key, token or `.env` content into chat, a document, a commit or a `VITE_` variable.
- Secrets go only into the Supabase dashboard (**Edge Functions → Secrets**) or the Supabase CLI (`supabase secrets set`), per project.
- The repository is public.

## 1. Status

| Category | Items |
|---|---|
| Implemented locally | Every place a value is read from is named below; nothing is hard-coded in the new backend |
| Existing functionality preserved | Existing secrets and settings are unchanged |
| Migration prepared but not executed | Steps 66 → 76 create the settings rows in §6; none is run |
| Configuration missing | Everything in §3–§6 that is marked "needed" |
| Owner approval required | Every item |
| Deferred for QA | Testing each setting on staging |
| Deferred for production | Production values, set only after staging sign-off |

## 2. Business and legal inputs (go into `src/config/complianceConfig.js` in a reviewed commit)

| Item | Status |
|---|---|
| Registered legal entity name | needed |
| Registration number (CIN, LLPIN or Udyam) | needed |
| GSTIN, if registered, and GST treatment (from your CA) | needed |
| Registered office address | needed |
| Official support e-mail and privacy e-mail (business mailbox) | needed |
| Grievance officer: name, designation, e-mail, phone | needed |
| Cancellation fees and refund timelines | needed (no value was invented) |
| Advance-payment rule, if any | needed (no percentage was invented) |
| Permits, licences and insurance to mention | needed |
| Lawyer's approval of the policy pages | needed. Then set `approvedForPublication` and the effective date. |
| Which phone number is correct (see the WhatsApp report: one file uses a different number) | needed |

## 3. Supabase Edge Function secrets (names only)

| Function | Secret | Notes |
|---|---|---|
| all | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Provided by Supabase automatically. Never copy them anywhere. |
| `admin-secure-ops` (existing) | `ADMIN_SITE_URL`, `PUBLIC_SITE_URL`, `ALLOWED_ORIGINS`, `APPROVED_SMTP_HOSTS`, `SMTP_SECRET`, `BACKUP_ENCRYPTION_KEY` | Already documented in `ANTHARIKSHA_PRODUCTION_SQL/EDGE_FUNCTION_DEPLOYMENT_CHECKLIST.md` |
| `whatsapp-messaging` (new, not deployed) | `WHATSAPP_ENABLED`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_DISPATCH_TOKEN` | Leave `WHATSAPP_ENABLED` unset until the first test (`supabase/functions/whatsapp-messaging/README.md`) |
| `payment-gateway` (deferred) | `PAYMENTS_ENABLED`, `PAYMENT_PROVIDER`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `ALLOWED_ORIGINS` | **Do not set now.** Razorpay is postponed. |

## 4. Website build variables (Vercel; public by design)

`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_APP_ENV`, `VITE_EXPECTED_SUPABASE_REF`, `VITE_GOOGLE_AUTH_ENABLED`, `VITE_PLATFORM_PROVIDER`.

The anon key is meant to be public; RLS protects the data. **No secret may ever get a `VITE_` name.** A static check enforces this.

## 5. Meta / WhatsApp Business (needed before any API message)

1. Meta Business account, with business verification.
2. WhatsApp Business Account and the business phone number, with the display name approved.
3. An app with the WhatsApp product. From it:
   - the **app secret** → `WHATSAPP_APP_SECRET`;
   - a **system user** with a permanent token that has `whatsapp_business_messaging` → `WHATSAPP_ACCESS_TOKEN`.
4. **Phone number ID** and **Graph API version.** These are not secrets; enter them in the admin WhatsApp settings after step 68.
5. **Webhook:** callback URL `https://<staging project ref>.supabase.co/functions/v1/whatsapp-messaging/webhook`. Use a verify token you invent → `WHATSAPP_WEBHOOK_VERIFY_TOKEN`. Subscribe to `messages`.
6. **Templates:** create each one from `WHATSAPP_MESSAGE_TEMPLATE_CATALOGUE.md` and wait for approval. Then mark it approved in the admin screen with its Meta name.
7. **Dispatch:** a scheduler (Supabase Cron with `pg_net`, or another HTTPS scheduler) to call `/dispatch` with `WHATSAPP_DISPATCH_TOKEN`.

## 6. Settings stored in the database (set in the admin panel after each step)

| After step | Setting | Default |
|---|---|---|
| 68 | Business display name and WhatsApp number, support hours, admin alert numbers, public site URL, phone number ID, business account ID, API version; switches for automated customer, admin and Trek Lead messages and for marketing | empty / off |
| 68 | Master switch "WhatsApp API enabled" (`business_invoice_settings.whatsapp_api_enabled`) | off |
| 70 | Ticket rule: staff confirmation, advance payment or full payment; auto-issue on/off; ticket footer note | staff confirmation; auto-issue on |
| 72 | Capacity, booking cut-off and public listing per departure | no limit; not listed |
| 74 | (grievance officer goes in the website configuration, §2) | — |
| 76 | Who may export: grant `bookings.export` or `analytics.export` only to the people who need it | super admin and finance admin |
| 33 (existing) | GSTIN and tax switch on invoices (`business_invoice_settings`) | empty; tax off |

## 7. Google Search Console

The DNS TXT record (Domain property) or the HTML tag (URL-prefix property). Neither is a secret. See `GOOGLE_SEARCH_CONSOLE_READINESS_REPORT.md` §4.

## 8. Decisions the owner needs to make

1. Approve running steps 66 → 77 on staging, one at a time (`SUPABASE_STAGING_EXECUTION_GUIDE.md`).
2. Run R00 on production (read-only) and share the CSV.
3. Ticket rule.
4. Capacities and which departures are listed.
5. Grievance officer.
6. Template wording, and whether to use the two marketing templates.
7. Who may export.
8. Whether the database template catalogue becomes the single source (with Gemini).
9. Committing and deploying the SEO fixes.
