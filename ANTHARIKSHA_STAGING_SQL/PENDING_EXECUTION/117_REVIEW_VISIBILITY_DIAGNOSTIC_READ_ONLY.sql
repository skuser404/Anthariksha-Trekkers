-- =============================================================================
-- STEP 117 — Review Visibility & Publication Diagnostic (STRICTLY READ-ONLY)
-- TARGET PROJECT  : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PURPOSE         : Diagnose exactly why any review shows "approved but NOT public"
--                   or does not appear on the homepage / selected trek detail page.
-- PREREQUISITES   : Steps 12, 45, 96, 98, 110, 114 (public.testimonials columns & RPCs).
-- DATA MODE       : READ-ONLY (SELECT-only). Zero INSERT/UPDATE/DELETE/DDL. Zero PII
--                   (no email, no phone, no review body, no private traveller name).
-- EXPECTED OUTPUT : 5 result sets — (1) per-review visibility_diagnosis, (2) active
--                   review RPC signatures/grants, (3) reviews.* role permissions,
--                   (4) testimonials RLS policies + review-photos bucket privacy,
--                   (5) anon-visible get_public_trek_reviews() count.
-- OWNER APPROVAL  : Safe for manual read-only execution in Staging SQL Editor.
-- EXECUTION ORDER : Order 1 of 2 initial diagnostics (run before 118; do not rerun
--                   migrations until reviewing both outputs).
-- =============================================================================

-- 1. Non-PII per-review visibility diagnosis
select
  t.id,
  t.trek_id,
  exists (select 1 from public.treks tr where tr.id = t.trek_id) as trek_exists_in_catalogue,
  t.source,
  t.moderation_status,
  t.is_published,
  t.permission_granted,
  t.permission_source,
  t.public_name_consent,
  t.photo_permission_granted,
  t.photo_moderation_status,
  jsonb_array_length(coalesce(t.photo_paths, '[]'::jsonb)) as photo_count,
  (t.deleted_at is not null) as is_soft_deleted,
  (
    t.is_published = true
    and t.moderation_status = 'approved'
    and t.permission_granted = true
    and t.deleted_at is null
  ) as eligible_for_public_site,
  case
    when t.deleted_at is not null then 'HIDDEN: soft-deleted'
    when t.moderation_status <> 'approved' then 'HIDDEN: moderation_status=' || t.moderation_status
    when not coalesce(t.permission_granted, false) and t.source = 'customer'
      then 'HIDDEN: customer has not granted publication consent (customer can toggle in My Bookings)'
    when not coalesce(t.permission_granted, false) and t.source = 'guest'
      then 'HIDDEN: guest submitted without publication consent (cannot be overridden by admin)'
    when not coalesce(t.permission_granted, false)
      then 'HIDDEN: editorial review lacks written permission (use Approve & record written permission)'
    when not coalesce(t.is_published, false)
      then 'HIDDEN: approved with consent but is_published=false (use Publish with reviews.publish role)'
    when t.trek_id is null or not exists (select 1 from public.treks tr where tr.id = t.trek_id)
      then 'PUBLIC ON HOMEPAGE ONLY: trek_id is missing or does not match public.treks.id'
    else 'VISIBLE ON HOMEPAGE AND /experiences/' || t.trek_id
  end as visibility_diagnosis,
  t.created_at,
  t.moderated_at
from public.testimonials t
order by t.created_at desc
limit 100;

-- 2. Verify review RPCs and active signatures (no mutations)
select
  p.proname,
  pg_get_function_identity_arguments(p.oid) as args,
  p.prosecdef as security_definer,
  coalesce(array_to_string(p.proconfig, ', '), '') as config,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'moderate_trek_review',
    'get_public_trek_reviews',
    'get_trek_rating_summary',
    'submit_open_trek_review',
    'can_view_review_photo',
    'admin_delete_trek_review',
    'admin_set_review_trek'
  )
order by p.proname;

-- 3. Verify which roles hold reviews.moderate and reviews.publish
select role_key, permission_key
from public.admin_role_permissions
where permission_key like 'reviews.%'
order by role_key, permission_key;

-- 4. Verify testimonials RLS policies and review-photos bucket privacy
select tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename = 'testimonials'
order by cmd, policyname;

select id, public as is_public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'review-photos';

-- 5. Dry check of what anon visitors actually receive from get_public_trek_reviews
select
  jsonb_array_length(coalesce(public.get_public_trek_reviews(null, 100, 0), '[]'::jsonb)) as public_reviews_returned;
