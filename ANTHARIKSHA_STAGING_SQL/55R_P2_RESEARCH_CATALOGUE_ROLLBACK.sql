-- ============================================================================
-- CLASSIFICATION : ROLLBACK — restores pre-Step-55 state on Staging ONLY
-- SCRIPT         : 55R_P2_RESEARCH_CATALOGUE_ROLLBACK.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- ============================================================================

begin;

drop function if exists public.admin_rollback_import_batch(uuid, text);

-- Archive any treks created strictly by P2 research import rather than deleting customer-referenced rows
update public.treks
   set publication_status = 'archived', is_active = false, is_open = false, bookable = false
 where research_package_id is not null
   and id not in (select distinct trek_id from public.bookings where trek_id is not null);

drop index if exists public.faqs_unique_question_scope_uidx;
drop index if exists public.treks_verification_phase_idx;

commit;
