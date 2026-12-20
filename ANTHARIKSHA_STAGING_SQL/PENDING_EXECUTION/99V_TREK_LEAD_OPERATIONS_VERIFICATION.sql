-- =============================================================================
-- STEP 99 VERIFICATION (Read-Only) — Trek Lead Operations Suite
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- =============================================================================

select table_name, 'present' as status
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'trek_lead_plans',
    'trek_lead_plan_guides',
    'trek_lead_plan_participants',
    'trek_lead_plan_tokens',
    'trek_lead_attendance_logs',
    'trek_lead_plan_collections',
    'trek_lead_completion_reports',
    'trek_lead_report_versions',
    'trek_lead_evidence_photos'
  )
order by table_name;

select proname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and proname in (
    'fn_can_manage_trek_operations',
    'fn_lead_can_access_plan',
    'resolve_lead_plan_token',
    'lead_record_plan_attendance',
    'lead_submit_plan_collection',
    'lead_submit_plan_report',
    'admin_review_plan_report'
  )
order by proname;

select id, public as is_public, file_size_limit
from storage.buckets
where id = 'ops-evidence';
