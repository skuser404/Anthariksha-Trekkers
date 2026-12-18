# External credentials and owner actions

Date: 2026-12-15.

This report lists **names only**. Never paste a key, password, token or `.env` content into chat, a document or a ticket. Each secret goes straight into the provider dashboard, or is set with the Supabase CLI as a function secret.

## 1. External credentials and accounts

| # | What | Where it goes | Who | Unlocks | Status |
|---|---|---|---|---|---|
| EC-01 | Razorpay merchant account and KYC; **test-mode** keys first, live keys later | Razorpay dashboard | Owner | Online payments | Owner action required |
| EC-02 | Function secrets `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `PAYMENT_PROVIDER`, `PAYMENTS_ENABLED` | Supabase function secrets (staging first) | Developer | `payment-gateway` function | Configuration required |
| EC-03 | Webhook registration: `https://<staging-ref>.supabase.co/functions/v1/payment-gateway/webhook`, events `payment.captured`, `payment.failed`, `order.paid` | Razorpay dashboard | Owner and developer | Payment confirmation | Configuration required |
| EC-04 | SMTP relay or Resend account; sending domain verified (SPF, DKIM, DMARC) | Provider dashboard and DNS | Owner | Booking and notification emails | Owner action required |
| EC-05 | Function secrets `SMTP_SECRET` and `APPROVED_SMTP_HOSTS` | Supabase function secrets | Developer | `admin-secure-ops` email actions | Configuration required |
| EC-06 | Function settings `ALLOWED_ORIGINS`, `PUBLIC_SITE_URL`, `ADMIN_SITE_URL` (not secret, but environment-specific) | Supabase function secrets | Developer | CORS and email links for both functions | Configuration required |
| EC-07 | Custom SMTP for Supabase Auth emails (sign-up confirmation, password reset) | Supabase dashboard → Auth | Owner | Reliable Auth emails (the built-in sender is rate-limited) | Owner action required |
| EC-08 | Google OAuth consent-screen brand verification (the chooser currently shows the project id) | Google Cloud console | Owner | Branded Google sign-in | Owner action required |
| EC-09 | WhatsApp Business provider and approved message templates | Provider | Owner | WhatsApp notifications. **No integration exists, and it stays disabled until these exist.** | Owner action required |
| EC-10 | Vercel Preview environment pointing at staging (publishable key only) | Vercel project settings | Owner | Preview checks before production | Fixed on 2026-12-14; re-check before QA |
| EC-11 | GitHub branch protection on `main` (the repository is public) | GitHub settings | Owner | Safe merges | Owner action required |
| EC-12 | Search Console access: URL exports and sitemap resubmission | Search Console | Owner | SEO follow-up | Owner action required |
| EC-13 | Google Sheets sync (optional) | Existing settings flag | Owner | Sheet export | Disabled; optional |

`SUPABASE_URL` and the service key reach Edge Functions automatically from Supabase. They must never appear in frontend code or `VITE_` variables, and `scripts/scan_secrets.mjs` checks for this.

## 2. Approvals needed before anything runs

| # | Action | Environment | Recommendation |
|---|---|---|---|
| AP-01 | Run **step 65** (research data public-access fix; RLS only, no data change), then check that public reads are reduced | Staging | **Approve now.** It closes RS-01 (112 unverified third-party accommodation rows are publicly readable). |
| AP-02 | Run **step 54** (Coming soon set, Merthi Gudda record if missing; priority trips untouched), then 53 | Staging | Approve when ready (was OI-B1) |
| AP-03 | Run the audit-log query in the step 64 header, then **step 64** (Kudremukh ₹2,000 → ₹4,499, Coorg ₹7,997 → ₹6,999) | Staging only, never production | Approve only if the query shows no authorised staging price change |
| AP-04 | Run **58 → 59** (research review workflow) and **62 → 63** (reports) | Staging | Approve; no data change |
| AP-05 | Run **60 → 61** (payment architecture, switched off) | Staging | After EC-01 exists |
| AP-06 | Prepare a **production reconciliation package** (production lacks step 43 onwards) | Production | Approve preparation only; a separate review comes first (was OI-14) |
| AP-07 | Commit the local work in reviewed groups, with no push to `main` until reviewed (was OI-15) | Git | Owner and both workstreams |
| AP-08 | Deploy the frontend (sign-in fixes from reports 85/86, SEO fixes from 88) after a Preview check | Vercel | After AP-07 |
| AP-09 | The permanent redirect from the `vercel.app` address to the main domain (OI-10) | Vercel | Approve; prepared in `vercel.json` |

## 3. Business decisions

| # | Decision | Blocks |
|---|---|---|
| OD-01 (OI-D1) | Mark the 31 existing trips `verified` (step 55 labelled every trip `needs_verification`). The one-line update is in `DATABASE_RECONCILIATION_REPORT.md`. | Clear separation of approved inventory from research |
| OD-02 (OI-C1) | Remove the research rows already on staging (112 accommodations and any research drafts) or keep them hidden after step 65. Removal needs explicit approval. No delete has been prepared. | Clean staging data |
| OD-03 | Confirm the frontend research import (steps 55–57 and the seed) stays on hold, and that future imports go through step 58 review | Research workflow |
| OD-04 | Review the 40 public `catalogue_regions` descriptions for copied text | Content originality |
| OD-05 | Advance or part-payment rule (today an online order is always the full outstanding amount) | Online checkout design |
| OD-06 | Cancellation fees and refund timelines (legal checklist, OI-11); fee values are `null` in the drafts | Legal pages, refund automation |
| OD-07 | GST treatment and GSTIN on invoices | Invoice format |
| OD-08 | Whether the `admin` tier keeps the legacy read wildcards | Least privilege |
| OD-09 | Whether staff may add an enquiry by hand for a trip that is not Booking open (OI-13; currently refused) | Guard behaviour |
| OD-10 | Pricing master sheet and itinerary documents (OI-01) | Further price checks and itinerary content |
| OD-11 | Search Console URL exports (OI-09) | Targeted SEO fixes |
| OD-12 | Removing the old personal email from commit history (needs a history rewrite) | Privacy |

**Resolved in this brief.** Kumara Parvatha district is Dakshina Kannada (step 54 already uses it). A Merthi Gudda record is created only if missing. No Belum Caves record is created. Kudremukh ₹4,499 and Coorg ₹6,999 are the commercial values. The Gokarna NY ₹5,499 coupon outcome stays unchanged. Gokarna, Gokarna NY 2027, Kudremukh and Netravati are priority trips and are never disabled.
