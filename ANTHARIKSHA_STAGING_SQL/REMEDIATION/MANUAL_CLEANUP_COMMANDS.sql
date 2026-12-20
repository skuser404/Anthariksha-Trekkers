-- =============================================================================
-- ANTHARIKSHA TREKKERS — MANUAL CLEANUP & INSPECTION COMMANDS (STAGING ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- TARGET       : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON : Production (<production-ref>)
-- POLICY       : Zero DROP SCHEMA CASCADE, zero DROP TABLE CASCADE, zero TRUNCATE,
--                zero deletion of customer, booking, payment, audit, review,
--                consent, certificate, or grievance records.
--                Run ONLY the individual approved block you intend to execute;
--                DO NOT run the entire file with "Run All".
-- =============================================================================


-- #############################################################################
-- CATEGORY A — READ-ONLY INSPECTION (SAFE ANYTIME; ZERO MUTATIONS)
-- #############################################################################

-- -----------------------------------------------------------------------------
-- [A1] Inspect Step 84 conflicting objects & dependencies before any cleanup
-- Object(s)   : columns package_variant, variant_label, without_transport_promo_inr,
--               variant_booking_open; trek_certificates.participant_key;
--               batches.batch_code; list_visible_group_pictures(); ATNEWYEAR2027
-- Safe        : YES (pure SELECT)
-- Has Data    : N/A (read-only)
-- Reversible  : N/A
-- -----------------------------------------------------------------------------
select
  table_name,
  column_name,
  data_type
from information_schema.columns
where table_schema = 'public'
  and (
    (table_name in ('booking_enquiries', 'bookings') and column_name in ('package_variant', 'variant_label'))
    or (table_name = 'campaign_treks' and column_name in ('without_transport_promo_inr', 'variant_booking_open'))
    or (table_name = 'trek_certificates' and column_name = 'participant_key')
    or (table_name = 'batches' and column_name = 'batch_code')
  )
order by table_name, column_name;

select
  p.proname,
  pg_get_function_identity_arguments(p.oid) as args,
  position('has_admin_permission(''gallery'', ''view'')' in p.prosrc) > 0 as is_step17_gallery_rule
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'customer_submit_booking_enquiry_variant',
    'preview_booking_pricing_variant',
    'admin_issue_trek_certificate',
    'admin_revoke_trek_certificate',
    'verify_trek_certificate',
    'admin_create_trek_batch',
    'list_visible_group_pictures'
  )
order by p.proname;

select code, eligible_destinations
from public.coupons
where code = 'ATNEWYEAR2027';

-- -----------------------------------------------------------------------------
-- [A2] Inspect leftover temporary guard tables / snapshot rows
-- Object(s)   : pg_class _s54_*, _s64_*, _s90_*, _s94_*;
--               public.catalogue_change_snapshots ('90-coupon-guard')
-- Safe        : YES (pure SELECT)
-- Has Data    : N/A (read-only)
-- -----------------------------------------------------------------------------
select c.relname, c.relpersistence, n.nspname
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where c.relname ~ '^_s(54|64|90|94)_';

select change_set, table_name, count(*) as snapshot_rows, min(created_at), max(created_at)
from public.catalogue_change_snapshots
group by change_set, table_name
order by change_set, table_name;

-- -----------------------------------------------------------------------------
-- [A3] Inspect Step 55 P2 Research Import drafts (204 expected) & Step 65 exposure
-- Object(s)   : public.treks (source_kind = 'research_import'), public.accommodations
-- Safe        : YES (pure SELECT)
-- -----------------------------------------------------------------------------
select
  coalesce(source_kind, '(null)') as source_kind,
  public.trek_lifecycle(t) as lifecycle,
  count(*) as row_count
from public.treks t
group by 1, 2
order by 1, 2;

select schemaname, tablename, policyname, roles, cmd, qual
from pg_policies
where schemaname = 'public' and tablename = 'accommodations'
order by policyname;


-- #############################################################################
-- CATEGORY B — SAFE STRUCTURAL CLEANUP
-- #############################################################################

-- -----------------------------------------------------------------------------
-- [B1] Remove temporary checksum guard rows left if Step 90 aborted mid-run
-- Object      : public.catalogue_change_snapshots rows where change_set = '90-coupon-guard'
-- Reason      : Those rows are transient coupon checksum markers for Step 90;
--               if 04_STEP90_FIX.sql aborted before completion, old markers can be cleared
--               (04_STEP90_FIX.sql also clears and recreates them safely on rerun).
-- Safe        : YES (never affects pricing/catalogue snapshots 54 or 64 or bookings)
-- Has Data    : Ephemeral checksum hashes only
-- Dependencies: None
-- Backup Req  : Not required (regenerated on run)
-- Pre-Check   : SELECT count(*) FROM public.catalogue_change_snapshots WHERE change_set = '90-coupon-guard';
-- Post-Check  : SELECT count(*) FROM public.catalogue_change_snapshots WHERE change_set = '90-coupon-guard'; -- expect 0
-- Reversible  : Re-created cleanly if 04_STEP90_FIX.sql is executed.
-- -----------------------------------------------------------------------------
/* UNCOMMENT AND RUN ONLY IF NEEDED:
begin;
delete from public.catalogue_change_snapshots
where change_set = '90-coupon-guard';
commit;
*/


-- #############################################################################
-- CATEGORY C — DATA-PRESERVING REPAIR
-- #############################################################################

-- -----------------------------------------------------------------------------
-- [C1] Step 84 Safe Conflict Remediation (ONLY IF [A1] SHOWS STEP 84 INSTALLED)
-- Objects     : Step 84 3-arg admin_issue_trek_certificate, Step 84 variant/batch RPCs,
--               unapproved NY27 targets on ATNEWYEAR2027, Step 84 campaign draft visibility
-- Why         : Step 90/92 abort if Step 84 legacy RPCs/columns exist.
-- IMPORTANT   : DO NOT copy 84R's list_visible_group_pictures() replacement if Step 17
--               is installed (it would weaken gallery.view permission checks).
--               Keep all existing columns/rows intact; do NOT drop tables or rows.
-- Safe        : YES when [A1] confirms Step 84 RPCs exist without live Step 84 bookings
-- Has Data    : Checks booking_enquiries/bookings usage before altering campaign/coupon state
-- Dependencies: Replaced subsequently by 04_STEP90_FIX.sql & 92_COMPLETION_CERTIFICATES...sql
-- Backup Req  : Take Supabase Staging snapshot / pg_dump schema+data before altering
-- Pre-Check   : Run [A1] above. Verify zero bookings use Step 84-only package_variant.
-- Post-Check  : Re-run [A1]; confirm 3-arg admin_issue_trek_certificate(uuid,text,text) absent.
-- Reversible  : Yes via backup snapshot.
-- -----------------------------------------------------------------------------
/* UNCOMMENT AND RUN ONLY IF [A1] CONFIRMED STEP 84 CONFLICTS:
begin;
drop function if exists public.customer_submit_booking_enquiry_variant(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text, text);
drop function if exists public.preview_booking_pricing_variant(text, integer, text, text, text, date);
drop function if exists public.admin_issue_trek_certificate(uuid, text, text);
drop function if exists public.admin_revoke_trek_certificate(uuid, text);
drop function if exists public.verify_trek_certificate(text);
drop function if exists public.admin_create_trek_batch(text, text, date, date);

update public.seasonal_campaigns
   set is_enabled = false, status = 'draft'
 where slug = 'new-year-2027';

update public.coupons
   set eligible_destinations = array['gokarna-beachside-new-year-2027'],
       updated_at = now()
 where code = 'ATNEWYEAR2027'
   and eligible_destinations = array[
     'gokarna-beachside-new-year-2027',
     'kudremukh-new-year-2027',
     'kyatanamakki-new-year-2027'
   ];
commit;
*/

-- -----------------------------------------------------------------------------
-- [C2] Hide public access to Step 55 research accommodations (Step 65)
-- Object      : RLS policies on public.accommodations
-- Safe        : YES — data-preserving; locks unverified research rows to staff only
-- Execute via : Run ANTHARIKSHA_STAGING_SQL/65_RESEARCH_DATA_PUBLIC_ACCESS_FIX.sql
-- -----------------------------------------------------------------------------


-- #############################################################################
-- CATEGORY D — DESTRUCTIVE — OWNER APPROVAL REQUIRED
-- #############################################################################

-- -----------------------------------------------------------------------------
-- [D1] Optional Removal of Unused Step 84 Columns (ONLY AFTER STEP 84 CLEANUP [C1]
--      AND ONLY IF ZERO ROWS IN bookings / booking_enquiries USE THEM)
-- Objects     : public.booking_enquiries (package_variant, variant_label),
--               public.bookings (package_variant, variant_label),
--               public.campaign_treks (without_transport_promo_inr, variant_booking_open)
-- Reason      : 04_STEP90_FIX.sql preflight aborts while these Step 84 columns exist.
-- Safe        : ONLY if every non-null count query below returns 0!
-- Has Data    : Check Pre-Check first; DO NOT RUN if count > 0.
-- Backup Req  : Mandatory full Staging database backup/snapshot prior to ALTER TABLE DROP COLUMN.
-- Pre-Check   :
--   SELECT count(*) FROM public.booking_enquiries WHERE package_variant IS NOT NULL OR variant_label IS NOT NULL;
--   SELECT count(*) FROM public.bookings WHERE package_variant IS NOT NULL OR variant_label IS NOT NULL;
--   SELECT count(*) FROM public.campaign_treks WHERE without_transport_promo_inr IS NOT NULL OR variant_booking_open IS NOT NULL;
-- Post-Check  : Re-run [A1]; confirm zero matching columns remain.
-- Reversible  : Column drops are NOT reversible without restoring from backup.
-- -----------------------------------------------------------------------------
/* OWNER APPROVAL + ZERO NON-NULL COUNT REQUIRED BEFORE UNCOMMENTING:
begin;
do $$
begin
  if exists (select 1 from public.booking_enquiries where package_variant is not null or variant_label is not null)
     or exists (select 1 from public.bookings where package_variant is not null or variant_label is not null)
     or exists (select 1 from public.campaign_treks where without_transport_promo_inr is not null or variant_booking_open is not null) then
    raise exception 'ABORTED [D1]: non-null Step 84 data exists. Preserve data and inspect manually.';
  end if;
end $$;
alter table public.booking_enquiries drop column if exists package_variant, drop column if exists variant_label;
alter table public.bookings drop column if exists package_variant, drop column if exists variant_label;
alter table public.campaign_treks drop column if exists without_transport_promo_inr, drop column if exists variant_booking_open;
commit;
*/


-- #############################################################################
-- CATEGORY E — DO NOT RUN
-- #############################################################################
-- 1. NEVER run any file against Production (<production-ref>).
-- 2. NEVER run `84_NY27_VARIANTS_CERTIFICATES_BATCHES_MIGRATION.sql` or blindly execute
--    `84R_NY27_VARIANTS_CERTIFICATES_BATCHES_ROLLBACK.sql` (lines 19-42 revert Step 17
--    `list_visible_group_pictures` permission checks back to Step 13).
-- 3. NEVER run `85_NY27_VERIFICATION.sql` or `DROP SCHEMA CASCADE` / `DROP TABLE CASCADE` /
--    `TRUNCATE` / unconditional `DELETE FROM public.treks` (which would wipe curated trips
--    or 204 research drafts without owner review).
-- 4. NEVER run `ROLLBACKS/*` scripts as forward migrations.
