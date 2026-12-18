# Owner Configuration & Credentials Checklist

**Date:** 2026-12-15  
**Target Environments:** Staging (`uygidabjpzbcmmgwnrku`) & Production (`nyeuhreixmpajemmhhwb`)

Every item below requires explicit **owner decision, real business data, or credential provisioning** before production sign-off. No placeholder or invented legal/commercial data was promoted to live configuration.

## 1. Business Identity, Legal & Indian Compliance (`src/config/complianceConfig.js`)

- [ ] Official Registered Legal Entity Name (`BUSINESS_IDENTITY.legalEntityName`)
- [ ] CIN / Partnership / Proprietorship / Udyam Registration Number (`registrationNumber`)
- [ ] GSTIN & applicable GST SAC / tax rate if registered (`gstNumber`)
- [ ] Registered Office Street Address (`registeredAddress`)
- [ ] Official Support & Privacy Email (`supportEmail`, `privacyEmail`) — non-personal mailbox
- [ ] Named Grievance Officer & direct Grievance contact under Consumer Protection (E-Commerce) Rules, 2020 (`grievanceOfficerName`, `grievanceOfficerContact`)
- [ ] Legal counsel review of Terms, Privacy Policy, Cancellation Policy, and DPDP Act 2023 / Rules 2025 notices, then set `POLICY_VERSIONS.approvedForPublication = true` & `effectiveDateDisplay`

## 2. Commercial Policy & Catalogue Pricing Confirmations

- [ ] Confirm advance-payment percentage / partial payment rules & cancellation slab structure (`src/config/cancellationPolicy.js`)
- [ ] Confirm exact Kudremukh (`₹4,499`) and Coorg (`₹6,999`) staging price reconciliation (optional Step 64)
- [ ] Confirm Gokarna Beachside New Year 2027 pricing (`₹7,000` regular / `₹5,499` via `ATNEWYEAR2027`) & Merthi Gudda / Kumara Parvatha district metadata (`Dakshina Kannada` vs `Kodagu`) for Step 54
- [ ] Review Research Import separation policy (Steps 55–57 vs Steps 58/65 verified workflow)

## 3. WhatsApp Business Cloud API & Email Delivery Secrets (Server-Side Only)

- [ ] Supply Official WhatsApp Business support number in CMS Site Settings (`whatsapp_phone`, `support_phone`)
- [ ] Meta Business verification, WABA ID, Phone Number ID & System User permanent token (stored strictly in Supabase Edge Secrets when activating live Cloud API dispatch; never commit to repo or `VITE_*` env vars)
- [ ] Submit WhatsApp utility/marketing templates (`WHATSAPP_MESSAGE_TEMPLATE_CATALOGUE.md`) for Meta approval
- [ ] Configure live transactional email provider credentials (SMTP / Resend / AWS SES) in Supabase Edge Secrets and verify sender domain DKIM/SPF/DMARC records

## 4. Google Search Console, Auth & Hosting

- [ ] Add `antharikshatrekkers.com` Domain Property in Google Search Console & add DNS TXT verification record
- [ ] Submit `https://antharikshatrekkers.com/sitemap.xml` inside Search Console after production deploy
- [ ] Confirm Supabase Auth Site URL & Redirect URLs include both `https://antharikshatrekkers.com/login` (and staging preview URLs in Staging)
- [ ] Confirm Google OAuth consent screen & authorized redirect URIs match project IDs cleanly

## 5. Deferred Payment Provider

- [ ] Razorpay Merchant onboarding & KYC (explicitly deferred — keep `payment_gateway_settings.online_payments_enabled = false`)
