-- =============================================================================
-- PHASE 11 — Read-Only Database Integrity & Cleanup Audit Report SQL
-- =============================================================================
-- CLASSIFICATION : READ-ONLY AUDIT (ZERO mutations — SELECT statements only)
-- TARGET         : Anthariksha Trekkers Staging (uygidabjpzbcmmgwnrku) first;
--                  review separately before running read-only on Production.
-- PII SAFETY     : Returns counts, IDs, statuses, paths, and constraint flags
--                  only. Never selects emails, phone numbers, names, or bodies.
-- CLEANUP POLICY : Do NOT run DELETE/UPDATE/DROP based on this report without
--                  a verified backup/PITR timestamp and explicit owner approval.
-- =============================================================================

-- 1. Table row counts & duplicate/orphan checks for reviews
select '01_testimonials_status_breakdown' as check_name,
       moderation_status,
       is_published,
       permission_granted,
       (deleted_at is not null) as is_soft_deleted,
       count(*) as row_count
from public.testimonials
group by 1, 2, 3, 4, 5
order by moderation_status, is_published;

-- 2. Reviews exceeding the 5-photo hard cap or missing photo_paths array shape
select '02_reviews_invalid_photo_arrays' as check_name,
       count(*) as row_count
from public.testimonials
where photo_paths is not null
  and (
    jsonb_typeof(photo_paths) <> 'array'
    or jsonb_array_length(photo_paths) > 5
  );

-- 3. Reviews referencing a trek_id that no longer exists in public.treks
select '03_reviews_orphan_trek_id' as check_name,
       t.id as review_id,
       t.trek_id,
       t.moderation_status
from public.testimonials t
left join public.treks tr on tr.id = t.trek_id
where t.trek_id is not null
  and t.trek_id <> 'custom-trek'
  and tr.id is null
limit 50;

-- 4. Duplicate review idempotency keys (should be 0 due to unique partial indexes)
select '04_duplicate_review_idempotency_keys' as check_name,
       idempotency_key,
       count(*) as dup_count
from public.testimonials
where idempotency_key is not null
group by 1, 2
having count(*) > 1
limit 50;

-- 5. Testimonials published without approval OR without consent (security invariant; should be 0)
select '05_published_without_approval_or_consent' as check_name,
       count(*) as violation_count
from public.testimonials
where is_published = true
  and (
    moderation_status <> 'approved'
    or coalesce(permission_granted, false) = false
    or deleted_at is not null
  );

-- 6. Group pictures workflow breakdown & mandatory batch-number audit
select '06_group_pictures_status_breakdown' as check_name,
       moderation_status,
       consent_status,
       publication_status,
       (batch_id is not null) as has_batch_link,
       count(*) as row_count
from public.trek_group_pictures
group by 1, 2, 3, 4, 5
order by publication_status desc, moderation_status;

-- 7. Published group pictures missing a linked batch_id / batch_code (owner must link before next release)
select '07_published_group_pictures_missing_batch' as check_name,
       g.id,
       g.trek_id,
       g.trek_date,
       g.batch_id,
       b.batch_code,
       b.date_label
from public.trek_group_pictures g
left join public.batches b on b.id = g.batch_id
where g.publication_status = 'published'
  and (
    g.batch_id is null
    or (coalesce(btrim(b.batch_code), '') = '' and coalesce(btrim(b.date_label), '') = '')
  )
limit 100;

-- 8. Group pictures whose trek_id does not match linked batch.trek_id (should be 0)
select '08_group_pictures_batch_trek_mismatch' as check_name,
       g.id,
       g.trek_id as picture_trek_id,
       b.trek_id as batch_trek_id
from public.trek_group_pictures g
join public.batches b on b.id = g.batch_id
where g.trek_id is distinct from b.trek_id
limit 50;

-- 9. Orphan storage objects in review-photos and group-pictures (no matching DB row)
select '09_orphan_group_picture_objects' as check_name,
       o.name as storage_path,
       o.created_at
from storage.objects o
left join public.trek_group_pictures g on g.storage_path = o.name
where o.bucket_id = 'group-pictures'
  and g.id is null
order by o.created_at desc
limit 100;

select '10_orphan_review_photo_objects' as check_name,
       o.name as storage_path,
       o.created_at
from storage.objects o
where o.bucket_id = 'review-photos'
  and not exists (
    select 1
    from public.testimonials t
    where t.photo_paths is not null
      and jsonb_typeof(t.photo_paths) = 'array'
      and t.photo_paths ? o.name
  )
order by o.created_at desc
limit 100;

-- 11. Storage bucket privacy posture check (both review-photos & group-pictures MUST have public = false)
select '11_private_bucket_posture' as check_name,
       id,
       public,
       file_size_limit,
       allowed_mime_types
from storage.buckets
where id in ('review-photos', 'group-pictures', 'ops-evidence')
order by id;

-- 12. RLS posture across review & group-picture tables
select '12_rls_enabled_check' as check_name,
       c.relname as table_name,
       c.relrowsecurity as rls_enabled,
       c.relforcerowsecurity as rls_forced
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'testimonials',
    'review_system_settings',
    'review_submission_rate_limits',
    'review_account_cooldowns',
    'trek_leaders',
    'review_qr_tokens',
    'trek_group_pictures',
    'batches',
    'trek_certificates'
  )
order by c.relname;
