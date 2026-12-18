# whatsapp-messaging (Supabase Edge Function)

Status: **prepared, not deployed, OFF by default.**

Sends approved WhatsApp template messages from the database outbox (`communication_messages`,
step 68) through the WhatsApp Cloud API. It also records Meta's delivery statuses and STOP replies.
The website never holds a WhatsApp token. Click-to-chat links (`wa.me`) work without this function.

## Routes

| Route | Caller | What it does |
|---|---|---|
| `GET /whatsapp-messaging/webhook` | Meta (once, when you subscribe) | Answers `hub.challenge` when `hub.verify_token` matches `WHATSAPP_WEBHOOK_VERIFY_TOKEN`. |
| `POST /whatsapp-messaging/webhook` | Meta | Checks `X-Hub-Signature-256` (HMAC-SHA256 of the raw body with the app secret). Records `sent` / `delivered` / `read` / `failed` through `svc_whatsapp_record_status`. A customer reply of STOP, STOP ALL, UNSUBSCRIBE or OPT OUT withdraws marketing consent through `svc_whatsapp_record_opt_out`. Message text is not stored. Other replies are ignored. |
| `POST /whatsapp-messaging/dispatch` | A scheduled job | Needs `Authorization: Bearer <WHATSAPP_DISPATCH_TOKEN>`. Claims queued messages (`svc_whatsapp_claim`), sends each as a template message, then calls `svc_whatsapp_mark_sent` or `svc_whatsapp_mark_failed`. Temporary errors are retried with back-off; after 5 attempts the message is marked failed. |

"Sent" means Meta accepted the message. A message counts as delivered or read only when Meta's
signed status callback says so. The admin panel must show these words as they are.

## Three switches (all must be on before anything is sent)

1. Edge Function secret `WHATSAPP_ENABLED=true`.
2. The admin setting "WhatsApp API enabled" (`business_invoice_settings.whatsapp_api_enabled`),
   checked inside `svc_whatsapp_claim`.
3. Each template must be **approved by Meta**. Its Meta template name goes in
   `communication_templates.provider_template_name` and its `approval_status` must be `approved`.
   Until then, messages stay `held_disabled` and the admin panel shows the click-to-chat link instead.

Consent and opt-outs are checked in the database when a message is queued. Customer messages
without WhatsApp consent for that purpose are `suppressed`.

## Secrets (set in the Supabase dashboard → Edge Functions → Secrets, never in the website)

| Name | Where it comes from |
|---|---|
| `WHATSAPP_ENABLED` | `true` to allow sending; anything else keeps sending off |
| `WHATSAPP_ACCESS_TOKEN` | Meta Business → System user → permanent token with `whatsapp_business_messaging` |
| `WHATSAPP_APP_SECRET` | Meta app → App settings → Basic → App secret |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Any long random string you choose; type the same string in Meta's webhook settings |
| `WHATSAPP_DISPATCH_TOKEN` | Any long random string; used only by the scheduled job that calls `/dispatch` |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Provided by Supabase automatically |

Do not paste any of these into chat, code, `.env` files that go to the browser, or `VITE_` variables.

The phone number ID and the Graph API version (for example `v21.0`) are **not secrets**. They are
saved in the admin WhatsApp settings (`whatsapp_settings.phone_number_id`, `graph_api_version`).

## Meta templates

Create each template in WhatsApp Manager with **numbered** body variables (`{{1}}`, `{{2}}`, …) in
the same order as `communication_templates.variables` for that template. The wording in the database
(step 68) is the reference text. The template catalogue report lists every template, its category
(utility, authentication or marketing) and its variables.

## Activation order (staging first)

1. Run steps 68 → 69 on staging and check every row reads PASS.
2. Deploy: `supabase functions deploy whatsapp-messaging --project-ref <staging ref>`. `verify_jwt` is
   `false` in `supabase/config.toml` because Meta cannot send a Supabase JWT; every route checks its own
   secret or signature instead.
3. Set the secrets above, with `WHATSAPP_ENABLED` left unset at first.
4. In Meta → WhatsApp → Configuration, set the callback URL
   `https://<staging ref>.supabase.co/functions/v1/whatsapp-messaging/webhook`, enter the verify token,
   and subscribe to the `messages` field.
5. Save the phone number ID and API version in the admin WhatsApp settings. Mark only Meta-approved
   templates as approved.
6. Schedule `/dispatch` (for example every minute) with the dispatch token. Supabase Cron with `pg_net`,
   or any scheduler that can send an HTTPS POST, will work.
7. Set `WHATSAPP_ENABLED=true`, turn on the admin switch, send one message to a staff test number, and
   check its status reaches `delivered` in the admin panel.
8. Production only after staging is checked, with the production ref and production secrets.

## Local checks

`node scripts/test_whatsapp_messaging.mjs` runs the handler against mocks. It does not contact Meta,
Supabase or the network.
