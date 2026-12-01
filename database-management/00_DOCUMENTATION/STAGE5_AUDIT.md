# Stage 5 Audit — Public CMS Architecture, Destinations & Pricing

**Stage Source:** [`supabase/migrations/20261126_stage5_public_cms_architecture.sql`](../supabase/migrations/20261126_stage5_public_cms_architecture.sql)  
**Migration Wrapper:** [`sql/05_STAGE5_MIGRATION.sql`](./sql/05_STAGE5_MIGRATION.sql) (`MIGRATION — manual approval required`)  
**Verification Script:** [`sql/05_STAGE5_VERIFICATION.sql`](./sql/05_STAGE5_VERIFICATION.sql) (`READ ONLY`)  
**Current Staging Status:** **`BLOCKED` / `REQUIRES MANUAL APPROVAL` (All 8 Stage 5 tables & CMS columns currently missing on Staging)**

---

## 1. Stage 1 vs. Stage 5 Distinction

- `public.treks`, `public.testimonials`, and `public.gallery_images` are **Stage 1** tables (their presence does **not** mean Stage 5 is applied).
- **Stage 5** creates **8 new CMS tables** (`site_settings` singleton `id=1`, `destinations`, `trek_pricing`, `trek_images`, `trek_itinerary_days`, `faqs`, `homepage_sections`, `promotional_banners`), **extends** those 3 Stage 1 tables with normalized CMS/moderation columns, creates `treks_slug_uidx`, tightens `treks_public_read` (`publication_status = 'published'`) and `testimonials_public_read` (`moderation_status = 'approved'`), and adds all 8 new tables to `supabase_realtime`.

---

## 2. Data Compatibility & Migration Risk Review

1. **Trek Slug Backfill:** `update public.treks set slug = id where slug is null;` backfills all 28 Stage 1 treks deterministically using primary key `treks.id` (guaranteed unique non-null), ensuring `treks_slug_uidx` creation succeeds without conflict.
2. **Testimonials Default Moderation State:** Adding `moderation_status text not null default 'pending'` means any existing rows in `testimonials` would become hidden from public `SELECT` (`testimonials_public_read`) until approved by an admin (`moderation_status = 'approved'`). On current Staging baseline, `testimonials_count = 0`, so zero existing reviews are impacted.
3. **Public Read vs. Admin Write Policies:** Uses `public.is_admin()` initially (`*_admin_all`), then Stage 6 (`06_STAGE6_MIGRATION.sql`) splits every table into role-scoped `SELECT` and `FOR ALL` write policies excluding `read_only_auditor`.
4. **Frontend Integration ([`src/lib/cms.js`](../src/lib/cms.js#L147-L158)):** Queries all 8 Stage 5 tables directly under RLS (`publication_status = 'published'`).
