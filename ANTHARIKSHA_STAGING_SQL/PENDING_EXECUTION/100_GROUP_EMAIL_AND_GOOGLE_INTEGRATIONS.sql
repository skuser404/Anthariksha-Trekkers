-- Staging Step 100: Multi-Recipient Group Email Retry & Non-Secret Google OAuth 2.0 Integration Metadata
-- Target: STAGING ONLY (uygidabjpzbcmmgwnrku). Never run automatically; never touch Production.
-- Depends on: Steps 15 (IAM), 35 (Group Campaigns), and 99 (fn_can_manage_trek_operations) committed.
-- Strictly blocks OAuth client secrets / refresh tokens / passwords from DB storage or client APIs.

begin;

do $$
begin
  if to_regclass('public.group_communication_campaigns') is null
     or to_regclass('public.email_campaign_recipients') is null
     or to_regclass('public.audit_log') is null
     or to_regprocedure('public.admin_session_valid()') is null
     or to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public.has_admin_permission(text,text)') is null
     or to_regprocedure('public.fn_can_manage_trek_operations()') is null then
    raise exception 'ABORTED (step 100, zero changes): Steps 15, 35 and 99 prerequisites must be installed first.';
  end if;
end $$;

create table if not exists public.google_integration_configs (
  id integer primary key default 1 check (id = 1),
  oauth_client_id text,
  google_workspace_domain text,
  gmail_sender_email text,
  drive_root_folder_id text,
  enabled_scopes text[] not null default array['https://www.googleapis.com/auth/gmail.send','https://www.googleapis.com/auth/drive.file']::text[],
  connection_status text not null default 'unconfigured'
    check (connection_status in ('unconfigured', 'oauth_metadata_saved', 'pending_server_secrets', 'verified')),
  last_tested_at timestamptz,
  last_error text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.google_integration_configs enable row level security;

revoke all on table public.google_integration_configs from public, anon, authenticated;
grant select on table public.google_integration_configs to authenticated;

drop policy if exists google_integration_admin_read on public.google_integration_configs;
create policy google_integration_admin_read on public.google_integration_configs
  for select to authenticated
  using (
    public.is_admin()
    or (public.has_admin_permission('settings', 'edit') and public.admin_session_valid())
    or public.fn_can_manage_trek_operations()
  );

insert into public.google_integration_configs (id, connection_status)
values (1, 'unconfigured')
on conflict (id) do nothing;

create or replace function public.admin_save_google_integration_metadata(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_key text;
  v_client_id text := nullif(btrim(coalesce(p_payload->>'oauth_client_id', '')), '');
  v_domain text := nullif(lower(btrim(coalesce(p_payload->>'google_workspace_domain', ''))), '');
  v_email text := nullif(lower(btrim(coalesce(p_payload->>'gmail_sender_email', ''))), '');
  v_folder text := nullif(btrim(coalesce(p_payload->>'drive_root_folder_id', '')), '');
  v_scopes text[];
begin
  if v_uid is null or not public.has_admin_permission('settings', 'edit') then
    raise exception 'Settings edit admin permission required.' using errcode = '42501';
  end if;

  if not public.admin_session_valid() then
    raise exception 'Valid admin session required.' using errcode = '42501';
  end if;

  for v_key in select jsonb_object_keys(coalesce(p_payload, '{}'::jsonb)) loop
    if lower(v_key) in ('client_secret', 'oauth_client_secret', 'refresh_token', 'oauth_refresh_token', 'access_token', 'password', 'app_password', 'private_key', 'api_key') then
      raise exception 'Security policy violation: secret key "%" must only be stored in Edge Secrets, never database tables.', v_key using errcode = '42501';
    end if;
  end loop;

  if v_email is not null and v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'Invalid Gmail sender address format.' using errcode = '22023';
  end if;

  select coalesce(array_agg(s::text), array['https://www.googleapis.com/auth/gmail.send']::text[])
  into v_scopes
  from jsonb_array_elements_text(coalesce(p_payload->'enabled_scopes', '["https://www.googleapis.com/auth/gmail.send"]'::jsonb)) s;

  insert into public.google_integration_configs (
    id, oauth_client_id, google_workspace_domain, gmail_sender_email,
    drive_root_folder_id, enabled_scopes, connection_status, updated_by, updated_at
  ) values (
    1, left(v_client_id, 200), left(v_domain, 120), left(v_email, 160),
    left(v_folder, 120), v_scopes, 'pending_server_secrets', v_uid, now()
  )
  on conflict (id) do update
  set oauth_client_id = excluded.oauth_client_id,
      google_workspace_domain = excluded.google_workspace_domain,
      gmail_sender_email = excluded.gmail_sender_email,
      drive_root_folder_id = excluded.drive_root_folder_id,
      enabled_scopes = excluded.enabled_scopes,
      connection_status = 'pending_server_secrets',
      updated_by = v_uid,
      updated_at = now();

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'ops.save_google_integration_metadata', 'google_integration_configs', '1',
          jsonb_build_object('domain', v_domain, 'has_client_id', v_client_id is not null, 'has_folder_id', v_folder is not null));

  return jsonb_build_object('ok', true, 'connection_status', 'pending_server_secrets');
end;
$$;

revoke all on function public.admin_save_google_integration_metadata(jsonb) from public, anon;
grant execute on function public.admin_save_google_integration_metadata(jsonb) to authenticated;

create or replace function public.admin_retry_failed_campaign_emails(p_campaign_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer := 0;
begin
  if v_uid is null or not public.fn_can_manage_trek_operations() then
    raise exception 'Operations permission required.' using errcode = '42501';
  end if;

  update public.email_campaign_recipients
  set delivery_status = 'queued',
      last_error = null
  where campaign_id = p_campaign_id
    and delivery_status in ('failed', 'pending_provider_config')
    and validation_status = 'valid';

  get diagnostics v_count = row_count;

  if v_count > 0 then
    update public.group_communication_campaigns
    set status = 'queued',
        updated_at = now()
    where id = p_campaign_id;
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'ops.retry_failed_campaign_emails', 'group_communication_campaigns', p_campaign_id::text,
          jsonb_build_object('requeued_count', v_count));

  return jsonb_build_object('ok', true, 'requeued_count', v_count);
end;
$$;

revoke all on function public.admin_retry_failed_campaign_emails(uuid) from public, anon;
grant execute on function public.admin_retry_failed_campaign_emails(uuid) to authenticated;

commit;
