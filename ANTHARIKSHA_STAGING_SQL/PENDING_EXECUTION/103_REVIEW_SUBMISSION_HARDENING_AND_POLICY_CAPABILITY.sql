-- =============================================================================
-- STEP 103 — Review Submission Readiness, Guest Idempotency & Policy Capability
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PREPARED FOR MANUAL OWNER REVIEW & EXECUTION — DO NOT AUTO-RUN.
-- DEPENDS ON    : Steps 12, 15, 17, 45, 96, and 98 committed.
-- VERIFY        : 103V_REVIEW_SUBMISSION_READINESS_VERIFICATION.sql
-- ROLLBACK      : ROLLBACKS/103R_REVIEW_SUBMISSION_HARDENING_ROLLBACK.sql
--
-- PURPOSE (non-destructive, idempotent, preserves all existing reviews):
--   1. Confirms all Step 96 + Step 98 review tables, columns, triggers,
--      extensions.digest(), and RPCs are present on Staging.
--   2. Adds partial unique index `testimonials_guest_idempotency_uidx` so
--      guest (user_id IS NULL) duplicate submissions are blocked at the DB
--      constraint level in addition to pg_advisory_xact_lock.
--   3. Upgrades `public.get_review_submission_policy()` (backward-compatible)
--      to report `submission_available` based on actual DB object & privilege
--      readiness (no private data exposed).
--   4. Re-confirms least-privilege grants & reloads PostgREST schema cache.
-- =============================================================================

begin;

-- ── 0. PREFLIGHT (fails closed with zero changes if prerequisites missing) ───
do $$
declare
  v_dup_count integer;
begin
  if to_regclass('public.testimonials') is null
     or to_regclass('public.review_system_settings') is null
     or to_regclass('public.review_submission_rate_limits') is null
     or to_regclass('public.review_account_cooldowns') is null
     or to_regclass('public.trek_leaders') is null
     or to_regclass('public.review_qr_tokens') is null
     or to_regclass('public.audit_log') is null
     or to_regclass('public.treks') is null
     or to_regprocedure('public.submit_open_trek_review(jsonb)') is null
     or to_regprocedure('public.get_review_submission_policy()') is null
     or to_regprocedure('public.fn_testimonials_guard()') is null
     or to_regprocedure('public.fn_testimonials_audit()') is null
     or to_regprocedure('extensions.digest(bytea,text)') is null then
    raise exception 'ABORTED (step 103, zero changes): Step 96, Step 98, or pgcrypto prerequisites are missing on this database. Execute Steps 96 and 98 first.';
  end if;

  -- Refuse to create unique index if duplicate guest idempotency keys already exist
  select count(*) into v_dup_count
  from (
    select idempotency_key
    from public.testimonials
    where user_id is null and idempotency_key is not null
    group by idempotency_key
    having count(*) > 1
  ) d;

  if v_dup_count > 0 then
    raise exception 'ABORTED (step 103, zero changes): found % duplicate guest idempotency_key value(s) in public.testimonials; review manually before enforcing uniqueness.', v_dup_count;
  end if;
end $$;

-- ── 1. GUEST IDEMPOTENCY UNIQUE INDEX (matches authenticated Step 96 index) ──
create unique index if not exists testimonials_guest_idempotency_uidx
  on public.testimonials (idempotency_key)
  where user_id is null and idempotency_key is not null;

-- ── 2. POLICY RPC WITH LIVE SUBMISSION-CAPABILITY FLAG (backward-compatible) ──
create or replace function public.get_review_submission_policy()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
    'require_customer_login_for_reviews', coalesce(
      (select require_customer_login_for_reviews from public.review_system_settings where id = 1),
      false
    ),
    'updated_at', (select updated_at from public.review_system_settings where id = 1),
    'submission_available', coalesce((
      pg_catalog.to_regprocedure('public.submit_open_trek_review(jsonb)') is not null
      and pg_catalog.to_regclass('public.review_submission_rate_limits') is not null
      and pg_catalog.to_regclass('public.testimonials') is not null
      and pg_catalog.to_regprocedure('extensions.digest(bytea,text)') is not null
      and pg_catalog.has_function_privilege('anon', pg_catalog.to_regprocedure('public.submit_open_trek_review(jsonb)'), 'EXECUTE')
      and pg_catalog.has_function_privilege('authenticated', pg_catalog.to_regprocedure('public.submit_open_trek_review(jsonb)'), 'EXECUTE')
    ), false),
    'schema_version', 'step-103'
  );
$$;

revoke all on function public.get_review_submission_policy() from public;
grant execute on function public.get_review_submission_policy() to anon, authenticated;

-- ── 3. RE-CONFIRM LEAST-PRIVILEGE GRANTS (no direct private PII access) ──────
revoke all on function public.submit_open_trek_review(jsonb) from public;
grant execute on function public.submit_open_trek_review(jsonb) to anon, authenticated;

revoke all on table public.review_submission_rate_limits from public, anon, authenticated;
revoke all on table public.review_account_cooldowns from public, anon, authenticated;
revoke insert, update, delete, truncate on table public.review_system_settings from public, anon, authenticated;
grant select (id, require_customer_login_for_reviews, updated_at) on table public.review_system_settings to anon, authenticated;

-- Ensure anon cannot directly read private review email or moderation notes
revoke select (submitter_email, certificate_email, certificate_full_name, private_traveller_name, internal_moderation_notes)
  on table public.testimonials from anon;

-- ── 4. RELOAD POSTGREST SCHEMA CACHE ─────────────────────────────────────────
notify pgrst, 'reload schema';

commit;
