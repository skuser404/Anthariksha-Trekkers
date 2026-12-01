# Legal Review & Business Confirmation Checklist

Items below are intentionally marked `[PENDING BUSINESS CONFIRMATION]` or `[PENDING LEGAL REVIEW]` in [`src/config/complianceConfig.js`](../src/config/complianceConfig.js) and cannot be fabricated by code:

1. **Legal Entity & Registration (`BUSINESS_IDENTITY`):**
   - [ ] Registered Legal Entity Name (e.g., LLP / Pvt Ltd / Proprietorship name)
   - [ ] CIN / Registration Number / Udyam Registration Number
   - [ ] GSTIN (if registered)
   - [ ] Full Registered Office Street Address in Bengaluru, Karnataka
2. **Grievance Officer & Privacy Contacts (India DPDP Act):**
   - [ ] Designated Grievance Officer full name
   - [ ] Dedicated privacy / grievance email inbox (e.g., `privacy@...` or support inbox)
   - [ ] SLA response window confirmation for deletion / grievance tickets
3. **Counsel Review Items:**
   - [ ] Review Privacy Policy, Terms & Conditions, and Outdoor Liability Waiver language under Indian Contract Act & Consumer Protection rules
   - [ ] Confirm statutory financial/booking retention threshold (currently configured at `7` years in Stage 4 SQL default)
   - [ ] Review Refund & Cancellation slab percentages and forest-permit non-refundable rules
   - [ ] Confirm cross-border transfer notices for US/global subprocessors (Supabase, Vercel, Google) under DPDP Act rules
   - [ ] Sign DPAs with Supabase and Vercel
4. **Infrastructure Configuration Pending:**
   - [ ] Apply Stage 3 SQL migration: `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql`
   - [ ] Apply Stage 4 SQL migration: `supabase/migrations/20261126_stage4_privacy_consent_compliance.sql`
   - [ ] Configure Google OAuth Client ID/Secret in Supabase Dashboard
