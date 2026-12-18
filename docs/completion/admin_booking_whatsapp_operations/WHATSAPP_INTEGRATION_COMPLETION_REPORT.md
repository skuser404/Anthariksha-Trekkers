# WhatsApp integration completion report (backend)

Date: 2026-12-15. Files:
- `ANTHARIKSHA_STAGING_SQL/68_COMMUNICATIONS_AND_WHATSAPP_MIGRATION.sql`, with its rollback `68R` and verification `69`;
- `supabase/functions/whatsapp-messaging/` (`handler.ts`, `index.ts`, `README.md`);
- `scripts/test_whatsapp_messaging.mjs`.

Gemini's frontend report: `docs/enterprise/WHATSAPP_INTEGRATION_COMPLETION_REPORT.md`. **Nothing is deployed, switched on or sent.**

## 1. Status

| Category | Items |
|---|---|
| Implemented locally | Central WhatsApp settings; 33 templates; consent ledger; message outbox with delivery log; in-app notifications; the customer's channel choice after Book Now; staff click-to-chat hand-off; an Edge Function that sends approved templates and records Meta's signed status callbacks and STOP replies; purge of message text after a set number of days (default 365, never under 30) |
| Existing functionality preserved | All `wa.me` click-to-chat links keep working. E-mail (`admin-secure-ops`, `email_events`) is unchanged. |
| Migration prepared but not executed | Step 68 on staging |
| Configuration missing | Meta Business verification, WhatsApp Business number, permanent system-user token, app secret, webhook verify token, dispatch token, phone number ID, approved templates, a scheduler for `/dispatch` (`OWNER_CONFIGURATION_AND_CREDENTIALS_CHECKLIST.md`) |
| Owner approval required | Running step 68; deploying the function; each template's wording; admin alert numbers; switching the API on |
| Deferred for QA | A real send to a staff test number on staging; webhook signature with Meta's real payloads; STOP handling |
| Deferred for production | Everything |

## 2. One central configuration — no number in code

`whatsapp_settings` (one row) holds:
- the business display name, the business WhatsApp number and support hours;
- the admin notification numbers;
- the public site URL;
- the phone number ID, business account ID and Graph API version (none is a secret);
- an on/off switch for each audience.

The website reads public values through `get_public_contact_config()`. Staff change them with `admin_save_whatsapp_settings` (admin + MFA, audited). **Access tokens and app secrets are never stored in the database**; they are Edge Function secrets only.

**Still hard-coded in frontend files** (Gemini's files; not edited). Business number in code:
- `src/components/CTABanner.jsx`, `Footer.jsx` (3 places), `Hero.jsx`, `Navbar.jsx`, `WhatsAppFloat.jsx` (3);
- `src/config/complianceConfig.js` (4);
- `src/components/auth/CustomerAuthPanel.jsx` and `src/modules/design_team/pages/UnsubscribePage.jsx` (in visible text);
- `src/lib/integrations.js` and `src/lib/groupTemplates.js` (fallbacks);
- `src/trekLead/TrekLeadPortal.jsx`, `src/admin/modules/GroupUpdatesView.jsx` and `TrekLeadManagementView.jsx` (emergency-contact defaults).

Notes on the rest:
- `src/lib/cms.js` holds the default used by `useContactChannels()`. One fallback there is reasonable.
- `src/data/seasonalCampaignCatalog.js` uses a **different** number from the rest of the site. The owner should confirm which is correct.
- Example placeholders, which are fine: `SocialLinksEditor.jsx`, `ContactSection.jsx`, `PlanTrip.jsx`, `ProfilePage.jsx`, `socialLinks.js`.

**Recommendation:** these files should use `useContactChannels()` (it already exists, and `BookingModal.jsx` uses it). That hook can read `get_public_contact_config()` after step 68.

## 3. Message states — what each one means

| State | Meaning | Shown to staff as |
|---|---|---|
| `held_disabled` | Queued, but the API or the template is not ready | "Not sent — WhatsApp API off" |
| `suppressed` | The recipient has no consent for this purpose, or opted out | "Not sent — no consent" |
| `queued` / `sending` | Waiting for, or being handled by, the dispatcher | "Queued" |
| `sent` | **Meta accepted the message.** Not proof of delivery. | "Sent" |
| `delivered` / `read` | Only from Meta's **signed** status callback | "Delivered" / "Read" |
| `failed` | Meta refused it, or 5 attempts failed | "Failed" + error code |
| `handoff_prepared` / `handoff_opened` | A person opened WhatsApp with a prepared text. **Can never become sent, delivered or read.** | "Opened in WhatsApp" |
| `cancelled` | Withdrawn before sending | "Cancelled" |

This answers the brief's rule: *"Never claim an API message was delivered when it was only opened in WhatsApp."* A check constraint on `communication_messages` refuses any click-to-chat message in a sent, delivered or read state. Test HO-02 shows even the service role cannot do it.

## 4. Consent and opt-out

- **After Book Now** the customer chooses WhatsApp or e-mail (`customer_set_enquiry_contact_channel`, called inside `customer_submit_booking_request`).
  - Service consent (booking updates) and marketing consent are **two separate, unticked choices**.
  - A trigger stops a client from pre-setting consent flags on an enquiry.
- Every consent change is a row in `communication_consent_events`: the number (stored hashed and masked), purpose, granted or withdrawn, source, policy version and time.
- Customers manage both choices later through `customer_set_contact_preferences`.
- **STOP replies.** A reply of STOP, STOP ALL, UNSUBSCRIBE, OPT OUT, OPTOUT or STOP MESSAGES withdraws **marketing** consent for that number. Service messages about an existing booking continue. Message text is never stored.
- **Before every queued customer message**, consent is checked. No consent → `suppressed`. Staff can send a single hand-off message without consent only by giving a reason, which is audited (`p_consent_override_reason`).

## 5. Edge Function `whatsapp-messaging`

| Route | Protection | Action |
|---|---|---|
| `GET /webhook` | Verify token; challenge must match `^[A-Za-z0-9_-]{1,200}$` | Meta's subscription check |
| `POST /webhook` | `X-Hub-Signature-256` (HMAC-SHA256, constant-time compare). Unsigned or wrongly signed requests are refused and nothing is stored. | Records statuses (idempotent per Meta event) and STOP replies. Returns 500 on a database error so Meta retries. |
| `POST /dispatch` | `Bearer WHATSAPP_DISPATCH_TOKEN` | Claims due messages and sends each as a template. 10-second timeout. Retries on 429, 5xx, network errors and Meta's temporary codes, with back-off; after 5 attempts the message is failed. |

- Sending stays off unless `WHATSAPP_ENABLED=true` **and** all four secrets are set **and** the database switch is on **and** the template is approved.
- The function logs nothing about recipients or content.
- `supabase/config.toml` sets `verify_jwt = false` for this function only. Meta cannot send a Supabase JWT, so each route checks its own secret or signature instead.

## 6. Contract issue with the browser catalogue

| | Database (step 68) | Browser (`src/lib/whatsappTemplates.js`) |
|---|---|---|
| Count | 33 (16 customer, 11 admin, 6 Trek Lead) | 32 (15, 11, 6) |
| Keys | `customer_…`, `admin_…`, `lead_…` | `cust_…`, `adm_…`, `lead_…` |
| Wording | Reference text for Meta | Different drafts |

The mapping is in `WHATSAPP_MESSAGE_TEMPLATE_CATALOGUE.md` §5. **Proposal for agreement:** the database is authoritative for anything sent or recorded, and the browser uses it for click-to-chat drafts after step 68. Until then the browser file stays as it is.

## 7. Checks run (not QA)

| Check | Result |
|---|---|
| `t_step68.mjs` (PGlite) | 58/58: consent, suppression, held messages, hand-off states that can never become delivered, opt-out, idempotent status callbacks, retry back-off, access control, rollback |
| `scripts/test_whatsapp_messaging.mjs` (mocks; no network) | 17/17: signature maths, refusal of bad signatures, challenge, OFF behaviour, dispatch with success, temporary and permanent errors, STOP words, no secrets in responses |
| `scripts/test_backend_steps_66_76.mjs` | 16/16 (no WhatsApp secret in `src/`, no `VITE_` secret) |

None of these contacted Meta or Supabase.

## 8. WhatsApp Business policy points for the owner

- **Templates.** Business-started messages outside the 24-hour customer-service window must use **approved templates**.
- **Opt-in.** Meta requires opt-in before business-started messages. The consent ledger records it.
- **Marketing.** Marketing templates need marketing consent and an easy opt-out. Both are in place.
- **Pricing.** Meta charges per message by category. Pricing is the owner's account matter; no figure is assumed here.
- **Display name and number.** The business display name and the number need Meta's approval in WhatsApp Manager.
