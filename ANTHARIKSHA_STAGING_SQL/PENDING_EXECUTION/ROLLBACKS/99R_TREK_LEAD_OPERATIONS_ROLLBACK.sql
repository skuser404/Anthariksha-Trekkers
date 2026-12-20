-- =============================================================================
-- STEP 99 ROLLBACK — Trek Lead Operations Suite
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- =============================================================================

begin;

drop function if exists public.admin_review_plan_report(uuid, text, text);
drop function if exists public.lead_submit_plan_report(uuid, jsonb);
drop function if exists public.lead_submit_plan_collection(uuid, uuid, integer, text, text, text, text, text);
drop function if exists public.lead_record_plan_attendance(uuid, text, integer, integer, integer, jsonb, jsonb, text);
drop function if exists public.resolve_lead_plan_token(text);
drop function if exists public.fn_lead_can_access_plan(uuid);
drop function if exists public.fn_can_manage_trek_operations();

drop table if exists public.trek_lead_evidence_photos;
drop table if exists public.trek_lead_report_versions;
drop table if exists public.trek_lead_completion_reports;
drop table if exists public.trek_lead_plan_collections;
drop table if exists public.trek_lead_attendance_logs;
drop table if exists public.trek_lead_plan_tokens;
drop table if exists public.trek_lead_plan_participants;
drop table if exists public.trek_lead_plan_guides;
drop table if exists public.trek_lead_plans;

commit;
