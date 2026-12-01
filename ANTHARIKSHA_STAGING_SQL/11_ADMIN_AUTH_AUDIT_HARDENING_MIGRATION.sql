-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 11_ADMIN_AUTH_AUDIT_HARDENING_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Steps 01–10 complete (Stage 1–6 + 09 least-privilege remediation)
-- PURPOSE        :
--   1. public.admin_mfa_satisfied(): one server-side MFA rule for admins
--      (AAL2 required when require_mfa = true OR a verified TOTP factor exists).
--   2. Privileged step-up sessions are bound to the Supabase Auth session that
--      opened them (JWT `session_id`). Signing out, or using another browser,
--      no longer carries a privileged session across.
--   3. open_privileged_session(): validates scope, requires an active admin
--      assignment and MFA, and allows content_admin (needed by
--      restore_content_revision, which content_admin may already call).
--   4. validate/revoke_privileged_session(): enforce binding, MFA and an active
--      assignment; revocation is audited.
--   5. restore_content_revision(): requires a privileged session bound to the
--      CURRENT auth session plus current-JWT MFA.
--   6. audit_log becomes server-write-only: the legacy `audit_admin_insert`
--      policy (any admin could insert rows with any `actor`) is dropped and
--      INSERT/UPDATE/DELETE are revoked from anon/authenticated. All audit rows
--      are written by SECURITY DEFINER functions/triggers or the service role.
--   7. gallery_public_read also requires publication_status = 'published'.
-- DATA SAFETY    : No rows are deleted. Existing privileged_sessions rows have no
--                  auth_session_id and therefore stop validating (they expire
--                  within 15 minutes anyway). Admins simply step up again.
-- ROLLBACK       : See the ROLLBACK block at the end of this file (manual).
-- ============================================================================

begin;

-- ── 0. PREFLIGHT (fail closed, zero changes on failure) ──────────────────────
do $$
declare
  v_missing text;
begin
  select string_agg(t, ', ') into v_missing
  from unnest(array['admin_role_assignments', 'privileged_sessions', 'audit_log',
                    'gallery_images', 'profiles', 'content_revisions']) t
  where to_regclass('public.' || t) is null;
  if v_missing is not null then
    raise exception 'ABORTED (step 11, zero changes): missing table(s): %. Run steps 01–10 first.', v_missing;
  end if;

  if to_regprocedure('public.has_admin_role(text[])') is null
     or to_regprocedure('public.fn_apply_revision_payload(text,text,jsonb)') is null then
    raise exception 'ABORTED (step 11, zero changes): Stage 6 functions missing. Run step 05 first.';
  end if;

  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'gallery_images' and column_name = 'publication_status') then
    raise exception 'ABORTED (step 11, zero changes): gallery_images.publication_status missing. Run step 03 first.';
  end if;
end $$;

-- ── 1. SERVER-SIDE ADMIN MFA RULE ────────────────────────────────────────────
create or replace function public.admin_mfa_satisfied()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select case
    when auth.uid() is null then false
    when coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' then true
    else not exists (
           select 1 from public.admin_role_assignments ara
           where ara.user_id = auth.uid() and ara.is_active = true and ara.require_mfa = true
         )
         and not exists (
           select 1 from auth.mfa_factors f
           where f.user_id = auth.uid() and f.status = 'verified'
         )
  end;
$$;

revoke all on function public.admin_mfa_satisfied() from public, anon;
grant execute on function public.admin_mfa_satisfied() to authenticated;

-- ── 2. BIND PRIVILEGED SESSIONS TO THE AUTH SESSION ──────────────────────────
alter table public.privileged_sessions
  add column if not exists auth_session_id uuid;

comment on column public.privileged_sessions.auth_session_id is
  'Supabase Auth session (JWT session_id claim) that opened this step-up session. Validation requires the current JWT to carry the same session_id.';

create index if not exists privileged_sessions_user_auth_session_idx
  on public.privileged_sessions (user_id, auth_session_id)
  where revoked_at is null;

-- ── 3. OPEN ─────────────────────────────────────────────────────────────────
create or replace function public.open_privileged_session(p_scope text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_aal text := coalesce(auth.jwt() ->> 'aal', 'aal1');
  v_sid_text text := auth.jwt() ->> 'session_id';
  v_sid uuid;
  v_scope text := btrim(coalesce(p_scope, 'root_ops'));
  v_exp timestamptz := now() + interval '15 minutes';
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Unauthorized: sign in required.' using errcode = '42501';
  end if;

  if not public.has_admin_role(array['super_admin', 'root_infra_admin', 'security_admin', 'finance_admin', 'content_admin']) then
    raise exception 'Permission denied: an active administrator role that may perform privileged operations is required.' using errcode = '42501';
  end if;

  if v_scope !~ '^[a-z0-9_:.-]{1,80}$' then
    raise exception 'Invalid privileged scope.' using errcode = '22023';
  end if;

  if v_sid_text is null or v_sid_text !~ '^[0-9a-fA-F-]{36}$' then
    raise exception 'Unauthorized: the access token carries no auth session id. Sign in again.' using errcode = '42501';
  end if;
  v_sid := v_sid_text::uuid;

  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required to open a privileged session.' using errcode = '42501';
  end if;

  insert into public.privileged_sessions (user_id, aal_level, operation_scope, expires_at, auth_session_id)
  values (v_uid, v_aal, v_scope, v_exp, v_sid)
  returning id into v_id;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'privileged_step_up', 'privileged_sessions', v_id::text,
          jsonb_build_object('scope', v_scope, 'aal', v_aal, 'auth_session_id', v_sid));

  return jsonb_build_object('ok', true, 'session_id', v_id, 'aal', v_aal, 'scope', v_scope, 'expires_at', v_exp);
end;
$$;

revoke all on function public.open_privileged_session(text) from public, anon;
grant execute on function public.open_privileged_session(text) to authenticated;

-- ── 4. VALIDATE ─────────────────────────────────────────────────────────────
create or replace function public.validate_privileged_session(p_session_id uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce((
    select jsonb_build_object(
      'valid', true,
      'session_id', ps.id,
      'aal', ps.aal_level,
      'scope', ps.operation_scope,
      'expires_at', ps.expires_at
    )
    from public.privileged_sessions ps
    where ps.user_id = auth.uid()
      and ps.revoked_at is null
      and ps.expires_at > now()
      and ps.auth_session_id is not null
      and ps.auth_session_id::text = (auth.jwt() ->> 'session_id')
      and (p_session_id is null or ps.id = p_session_id)
      and public.has_admin_role(null)
      and public.admin_mfa_satisfied()
    order by ps.created_at desc
    limit 1
  ), jsonb_build_object('valid', false));
$$;

revoke all on function public.validate_privileged_session(uuid) from public, anon;
grant execute on function public.validate_privileged_session(uuid) to authenticated;

-- ── 5. REVOKE (audited) ─────────────────────────────────────────────────────
create or replace function public.revoke_privileged_session(p_session_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer := 0;
begin
  if v_uid is null then
    raise exception 'Unauthorized: sign in required.' using errcode = '42501';
  end if;

  update public.privileged_sessions
  set revoked_at = now()
  where user_id = v_uid
    and revoked_at is null
    and (p_session_id is null or id = p_session_id);
  get diagnostics v_count = row_count;

  if v_count > 0 then
    insert into public.audit_log (actor, action, entity, entity_id, meta)
    values (v_uid, 'privileged_session_revoked', 'privileged_sessions',
            coalesce(p_session_id::text, 'all'), jsonb_build_object('revoked_count', v_count));
  end if;

  return jsonb_build_object('ok', true, 'revoked_count', v_count);
end;
$$;

revoke all on function public.revoke_privileged_session(uuid) from public, anon;
grant execute on function public.revoke_privileged_session(uuid) to authenticated;

-- ── 6. RESTORE CONTENT REVISION (bound step-up + current-JWT MFA) ────────────
create or replace function public.restore_content_revision(p_revision_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_sid_text text := auth.jwt() ->> 'session_id';
  v_email text;
  v_rev record;
  v_next_ver integer;
  v_new_id uuid;
  v_has_priv boolean;
begin
  if v_uid is null or not public.has_admin_role(array['super_admin', 'content_admin', 'finance_admin', 'root_infra_admin']) then
    raise exception 'Permission denied: insufficient privileges to restore revisions.' using errcode = '42501';
  end if;

  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required to restore revisions.' using errcode = '42501';
  end if;

  select exists (
    select 1 from public.privileged_sessions ps
    where ps.user_id = v_uid
      and ps.revoked_at is null
      and ps.expires_at > now()
      and ps.auth_session_id is not null
      and ps.auth_session_id::text = v_sid_text
  ) into v_has_priv;

  if not v_has_priv then
    raise exception 'A privileged step-up session opened in this sign-in session is required to restore revisions.' using errcode = '42501';
  end if;

  select * into v_rev from public.content_revisions where id = p_revision_id;
  if not found then
    raise exception 'Revision snapshot % not found.', p_revision_id using errcode = 'P0002';
  end if;

  if v_rev.entity_type = 'site_theme' and not public.has_admin_role(array['super_admin']) then
    raise exception 'Permission denied: only super_admin may restore site_theme revisions.' using errcode = '42501';
  elsif v_rev.entity_type in ('visual_page', 'site_settings') and not public.has_admin_role(array['super_admin', 'content_admin', 'root_infra_admin']) then
    raise exception 'Permission denied: role cannot restore % revisions.', v_rev.entity_type using errcode = '42501';
  elsif v_rev.entity_type = 'treks' and not public.has_admin_role(array['super_admin', 'content_admin', 'finance_admin']) then
    raise exception 'Permission denied: role cannot restore trek revisions.' using errcode = '42501';
  end if;

  perform public.fn_apply_revision_payload(v_rev.entity_type, v_rev.entity_id, v_rev.payload);

  select email into v_email from public.profiles where id = v_uid;
  select coalesce(max(version_number), 0) + 1 into v_next_ver
  from public.content_revisions
  where entity_type = v_rev.entity_type and entity_id = v_rev.entity_id;

  insert into public.content_revisions (
    entity_type, entity_id, version_number, status, payload, previous_payload,
    change_summary, risk_level, editor_id, editor_email
  ) values (
    v_rev.entity_type, v_rev.entity_id, v_next_ver, 'published', v_rev.payload, v_rev.previous_payload,
    format('Restored snapshot v%s', v_rev.version_number), 'high', v_uid, v_email
  ) returning id into v_new_id;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'revision_restored', v_rev.entity_type, v_rev.entity_id,
          jsonb_build_object('restored_from', p_revision_id, 'new_revision_id', v_new_id, 'version', v_next_ver));

  return jsonb_build_object('ok', true, 'restored_revision_id', v_new_id, 'entity_type', v_rev.entity_type,
                            'entity_id', v_rev.entity_id, 'version', v_next_ver);
end;
$$;

revoke all on function public.restore_content_revision(uuid) from public, anon;
grant execute on function public.restore_content_revision(uuid) to authenticated;

-- ── 7. AUDIT LOG: SERVER-WRITE-ONLY ──────────────────────────────────────────
-- Legacy SETUP_ALL policy let any admin insert rows with an arbitrary actor.
drop policy if exists audit_admin_insert on public.audit_log;
revoke insert, update, delete, truncate on table public.audit_log from public, anon, authenticated;
-- Reads stay governed by Stage 6 audit_admin_read (super/security/root_infra/auditor).

-- ── 8. GALLERY VISIBILITY RESPECTS PUBLICATION STATUS ───────────────────────
drop policy if exists gallery_public_read on public.gallery_images;
create policy gallery_public_read on public.gallery_images
  for select using (is_active = true and publication_status = 'published');

-- ── 9. POST-CONDITIONS (abort + roll back on any mismatch) ───────────────────
do $$
begin
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'audit_log' and cmd in ('INSERT', 'ALL')) then
    raise exception 'ABORTED (step 11): an INSERT-capable policy remains on audit_log.';
  end if;
  if has_table_privilege('authenticated', 'public.audit_log', 'INSERT')
     or has_table_privilege('anon', 'public.audit_log', 'INSERT') then
    raise exception 'ABORTED (step 11): client roles still hold INSERT on audit_log (grant made by another grantor?).';
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'privileged_sessions' and column_name = 'auth_session_id') then
    raise exception 'ABORTED (step 11): privileged_sessions.auth_session_id missing.';
  end if;
  if has_function_privilege('anon', 'public.open_privileged_session(text)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.open_privileged_session(text)', 'EXECUTE') then
    raise exception 'ABORTED (step 11): open_privileged_session EXECUTE grants are wrong.';
  end if;
  raise notice 'STEP11_MIGRATION_COMMITTED (admin_mfa_satisfied, session-bound step-up, audit_log server-write-only, gallery publication gate).';
end $$;

commit;

-- ============================================================================
-- ROLLBACK (manual — run only if step 11 must be undone on Staging):
--   1. Re-run sections 2 (open/validate/revoke_privileged_session) and the
--      restore_content_revision definition from 05_STAGE6_ADMIN_MIGRATION.sql.
--   2. drop function if exists public.admin_mfa_satisfied();
--   3. alter table public.privileged_sessions drop column if exists auth_session_id;
--      (drops only the binding column; no session rows are deleted)
--   4. Audit insert path was intentionally removed; restoring it re-opens actor
--      spoofing. If truly required:
--        grant insert on table public.audit_log to authenticated;
--        create policy audit_admin_insert on public.audit_log for insert to authenticated
--          with check (public.is_admin() and actor = auth.uid());
--   5. drop policy if exists gallery_public_read on public.gallery_images;
--      create policy gallery_public_read on public.gallery_images for select using (is_active = true);
-- ============================================================================
