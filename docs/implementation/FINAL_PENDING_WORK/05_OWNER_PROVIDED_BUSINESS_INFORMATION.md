# 05 — Owner-Provided Business Information & Pending Confirmations

Only owner-confirmed facts recorded in repository rules and prompts are listed as confirmed below. Zero identifiers, GST numbers, street addresses, or pricing values have been invented.

---

## 1. Confirmed Brand & Organizational Facts

| Item | Verified Value | Source |
|---|---|---|
| Brand Name | **Anthariksha Trekkers** | Website & `complianceConfig.js` |
| Official Tagline | **Born to Trek, Built to Explore** | Owner Master Execution Prompt |
| Operating Base / City | **Bangalore, Karnataka, India** | Owner Master Prompt & `complianceConfig.js` |
| Production Website | `https://antharikshatrekkers.com/` | Owner Master Prompt |
| Company LinkedIn | `https://www.linkedin.com/company/anthariksha-trekkers/home/?viewAsMember=true` | Owner Master Prompt |
| Instagram Handle | `https://www.instagram.com/anthariksha_trekkers/` (`@anthariksha_trekkers`) | `socialLinks.js` & `complianceConfig.js` |
| Support / WhatsApp Number (code baseline) | `+91 99027 04361` | `DEFAULT_SITE_SETTINGS` & `complianceConfig.js` |
| Leadership Attribution | **G. Sunil Kumar** (`Founder & CEO`, `Cybersecurity & Web Developer`) · **Anushka** (`Co-Founder`, `Data Analytics & AI`) | Owner Final Update Prompt |
| Founded Year (owner milestone) | `2024` | Owner Master Prompt |
| Company Milestones (CMS-editable claims) | `10K+` Happy Trekkers · `900+` Batches Completed *(labeled as CMS-configurable organizational milestones, separate from live database row counts)* | Owner Master Prompt |
| Gokarna NY 2027 Offer | Regular `₹7,000` · Coupon `ATNEWYEAR2027` (`₹5,499` per person) | Step `50` & `seasonalCampaignCatalog.js` |
| NY 2027 Kudremukh / Kyatanamakki Prices (with transport) | Kudremukh `₹6,499 -> ₹3,549` · Kyatanamakki `₹5,999 -> ₹3,499` (via Admin / `ATNEWYEAR2027`) | `00_SUMMARY.md` & `seasonalCampaignCatalog.js` |
| Preloaded Trek Leaders (Admin-configurable) | `Manoj`, `Harsh`, `Hari Krishna`, `Sunil`, `Devaraju` | Step `96` & Enterprise Review Prompt |

---

## 2. Still Pending Owner Input (Never Fabricated in Code)

| Category | Needed From Owner | Where Applied |
|---|---|---|
| Legal & Statutory Entity Details | Legal entity name (e.g., LLP/Pvt Ltd/Proprietorship), CIN/Udyam/GSTIN (if applicable), full street address in Bengaluru, official domain support/privacy/grievance emails, Grievance Officer name, lawyer-approved cancellation/refund fees & publication date | `src/config/complianceConfig.js`, `src/config/cancellationPolicy.js`, `src/modules/legal/LegalPages.jsx` (`approvedForPublication`) |
| NY 2027 Campaign Finalization (Admin) | Without-transport prices, coupon expiry/limits, departure dates/seats, resolution of the 19 verification review items (15 Kyatanamakki + 4 Kudremukh) | Admin → Seasonal Campaigns (`05_OWNER_CONFIRMATIONS.md`) |
| Grand Winter Twin Pricing & Dates | Approved pricing, itinerary, and departure schedule for **Manali & Dharamshala** (combo) and **Kedarkantha** if bookable departures are desired | Admin Catalogue & `ExperienceCampaignBand.jsx` |
| WhatsApp Business & Email Activation | Meta Business verification, Meta-approved templates, WhatsApp secrets, verified custom-domain SMTP (`SMTP_SECRET`) | Supabase Edge Function Secrets & Admin WhatsApp/Email views |
| Razorpay Payment Gateway | Merchant agreement, KYC, `RAZORPAY_*` server secrets (remains deferred) | Supabase Edge Function Secrets |
