-- =============================================================================
-- STEP 97 — Read-Only Verification for Enterprise Traveller Review System
-- =============================================================================

-- 1. Seeded leaders & table existence + Realtime publication check
select
  count(*) filter (where slug in ('manoj', 'harsh', 'hari-krishna', 'sunil', 'devaraju')) as preloaded_leaders,
  count(*) as total_leaders,
  to_regclass('public.trek_leaders') is not null as trek_leaders_ok,
  to_regclass('public.review_qr_tokens') is not null as qr_tokens_ok,
  to_regclass('public.review_account_cooldowns') is not null as cooldowns_ok,
  exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'testimonials'
  ) as testimonials_realtime_enabled
from public.trek_leaders;

-- 2. Private storage bucket & policy presence
select
  b.id as bucket_id,
  b.public as is_public_bucket,
  b.file_size_limit,
  b.allowed_mime_types,
  exists (
    select 1 from pg_policies p
    where p.schemaname = 'storage' and p.tablename = 'objects' and p.policyname = 'review_photos_author_upload'
  ) as upload_policy_ok,
  exists (
    select 1 from pg_policies p
    where p.schemaname = 'storage' and p.tablename = 'objects' and p.policyname = 'review_photos_authorized_read'
  ) as read_policy_ok
from storage.buckets b
where b.id = 'review-photos';

-- 3. Least-privilege column & table checks (all booleans MUST be false)
select
  has_column_privilege('anon', 'public.testimonials', 'certificate_email', 'SELECT') as anon_reads_cert_email,
  has_column_privilege('anon', 'public.testimonials', 'certificate_full_name', 'SELECT') as anon_reads_cert_name,
  has_column_privilege('anon', 'public.testimonials', 'private_traveller_name', 'SELECT') as anon_reads_private_name,
  has_column_privilege('anon', 'public.testimonials', 'general_suggestion', 'SELECT') as anon_reads_general_suggestion,
  has_table_privilege('anon', 'public.review_qr_tokens', 'SELECT') as anon_reads_qr_tokens,
  has_column_privilege('authenticated', 'public.review_qr_tokens', 'token_hash', 'SELECT') as auth_reads_qr_hash,
  has_table_privilege('anon', 'public.review_account_cooldowns', 'SELECT') as anon_reads_cooldowns,
  has_table_privilege('authenticated', 'public.review_account_cooldowns', 'SELECT') as auth_reads_cooldowns,
  exists (
    select 1 from pg_policies p
    where p.schemaname = 'public' and p.tablename = 'testimonials'
      and p.policyname = 'testimonials_public_read'
      and p.roles = array['anon']::name[]
  ) as testimonials_public_read_anon_only;

-- 4. Security definer functions, pinned search_path, MFA export gate & execution privileges
select
  p.proname,
  p.prosecdef,
  p.proconfig,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec,
  case when p.proname = 'admin_export_certificate_reviews'
       then (position('admin_mfa_satisfied' in p.prosrc) > 0 and position('review_certificate_export' in p.prosrc) > 0)
       else true end as export_mfa_audit_ok
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname in (
    'can_view_review_photo', 'resolve_review_qr_token', 'admin_upsert_trek_leader',
    'admin_issue_review_qr_token', 'admin_revoke_review_qr_token', 'get_my_review_eligibility',
    '_submit_review_core', 'submit_trek_review', 'submit_detailed_trek_review',
    'admin_delete_trek_review', 'admin_moderate_review_photos', 'admin_get_review_overview',
    'admin_export_certificate_reviews', 'get_public_trek_reviews'
  )
order by p.proname;
