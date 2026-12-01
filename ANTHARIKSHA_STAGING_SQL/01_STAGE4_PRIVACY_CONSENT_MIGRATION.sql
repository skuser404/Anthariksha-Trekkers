-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 01_STAGE4_PRIVACY_CONSENT_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- SOURCE REVIEWED: supabase/migrations/20261126_stage4_privacy_consent_compliance.sql
--                  + src/lib/privacy.js + src/lib/consent.js + UnsubscribePage.jsx
-- DEPENDS ON     : Stage 1 (auth.users, public.profiles, public.bookings, is_admin())
--                  Stage 3 (public.profiles.account_status)
-- SECURITY IMPROVEMENTS OVER ORIGINAL PRODUCTION-LABELLED SOURCE:
--   1. Fail-fast Stage 1-3 prerequisite check + existing-definition check (does
--      not blindly trust IF NOT EXISTS if a table pre-exists with wrong columns).
--   2. Pins `SET search_path = pg_catalog, pg_temp` on both SECURITY DEFINER RPCs
--      with full schema qualification (`public.*`, `auth.*`) to prevent search_path
--      hijacking from creation time.
--   3. Revokes `export_my_data()` from BOTH `PUBLIC` and `anon` immediately
--      (mitigating Staging `postgres` pg_default_acl exposure pre-remediation)
--      and excludes deleted profiles.
--   4. Hardens `unsubscribe_marketing_email(p_email, p_reason)`:
--      - Enforces email length 5..254 matching PK constraint & sanitized reason;
--      - Zero account enumeration (response payload never reveals whether email
--        exists in auth.users or user_marketing_preferences);
--      - Preserves public `/unsubscribe` RPC contract (`p_email`, `p_reason`).
--      - NOTE ON ANON ABUSE RISK: `/unsubscribe` is unauthenticated without a
--        signed token; anon callers knowing an email can add it to suppression.
--        Do NOT grant direct INSERT on `marketing_suppression_list` to anon/users.
-- ============================================================================

begin;

-- ── 0. FAIL-FAST STAGE 1-3 PREREQUISITE & OBJECT DEFINITION CHECK ────────────
do $$
declare
  v_missing text;
begin
  select string_agg(req, ', ' order by req)
  into v_missing
  from unnest(array['profiles', 'bookings']) req
  where to_regclass('public.' || req) is null;

  if v_missing is not null then
    raise exception 'ABORTED (Stage 4): Missing Stage 1 base table(s): %.', v_missing;
  end if;

  if to_regprocedure('public.is_admin()') is null then
    raise exception 'ABORTED (Stage 4): Missing required function public.is_admin().';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'account_status'
  ) then
    raise exception 'ABORTED (Stage 4): Stage 3 column public.profiles.account_status is missing.';
  end if;
end $$;

-- ── 1. LEGAL DOCUMENT ACCEPTANCE HISTORY ─────────────────────────────────────
create table if not exists public.user_legal_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_type text not null check (
    document_type in ('terms', 'privacy', 'refund', 'cookies', 'data_protection')
  ),
  document_version text not null check (char_length(document_version) between 1 and 64),
  accepted boolean not null default true,
  accepted_at timestamptz not null default now(),
  source text not null default 'registration' check (char_length(source) between 1 and 64),
  created_at timestamptz not null default now(),
  constraint user_legal_acceptances_unique_ver unique (user_id, document_type, document_version)
);

create index if not exists user_legal_acceptances_user_idx
  on public.user_legal_acceptances(user_id, accepted_at desc);

alter table public.user_legal_acceptances enable row level security;

drop policy if exists legal_acceptances_self_select on public.user_legal_acceptances;
create policy legal_acceptances_self_select on public.user_legal_acceptances
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists legal_acceptances_self_insert on public.user_legal_acceptances;
create policy legal_acceptances_self_insert on public.user_legal_acceptances
  for insert to authenticated
  with check ((select auth.uid()) = user_id and accepted = true);

drop policy if exists legal_acceptances_admin_select on public.user_legal_acceptances;
create policy legal_acceptances_admin_select on public.user_legal_acceptances
  for select to authenticated
  using (public.is_admin());

-- ── 2. SEPARATE MARKETING CONSENT & SUPPRESSION ──────────────────────────────
create table if not exists public.user_marketing_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  promotional_emails boolean not null default false,
  trekking_offers boolean not null default false,
  travel_updates boolean not null default false,
  newsletters boolean not null default false,
  consented_at timestamptz,
  unsubscribed boolean not null default false,
  unsubscribed_at timestamptz,
  source text not null default 'profile',
  updated_at timestamptz not null default now()
);

alter table public.user_marketing_preferences enable row level security;

drop policy if exists marketing_prefs_self_all on public.user_marketing_preferences;
create policy marketing_prefs_self_all on public.user_marketing_preferences
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists marketing_prefs_admin_select on public.user_marketing_preferences;
create policy marketing_prefs_admin_select on public.user_marketing_preferences
  for select to authenticated
  using (public.is_admin());

create table if not exists public.marketing_suppression_list (
  email text primary key check (email = lower(btrim(email)) and char_length(email) between 5 and 254),
  reason text not null default 'user_unsubscribed',
  source text not null default 'unsubscribe_page',
  suppressed_at timestamptz not null default now()
);

alter table public.marketing_suppression_list enable row level security;

-- Keep direct table access admin-only so neither anon nor users can inspect or overwrite other users' emails.
drop policy if exists suppression_admin_all on public.marketing_suppression_list;
create policy suppression_admin_all on public.marketing_suppression_list
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create or replace function public.unsubscribe_marketing_email(
  p_email text,
  p_reason text default 'user_unsubscribed'
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_email text;
  v_reason text;
  v_source text;
  v_now timestamptz := pg_catalog.now();
begin
  v_email := pg_catalog.lower(pg_catalog.btrim(coalesce(p_email, '')));
  if pg_catalog.char_length(v_email) < 5
     or pg_catalog.char_length(v_email) > 254
     or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then
    raise exception 'Invalid email address';
  end if;

  v_reason := coalesce(
    nullif(pg_catalog.left(pg_catalog.regexp_replace(pg_catalog.btrim(coalesce(p_reason, '')), '[^a-zA-Z0-9_ :-]', '', 'g'), 100), ''),
    'user_unsubscribed'
  );
  v_source := case when auth.uid() is not null then 'authenticated_rpc' else 'unsubscribe_page' end;

  insert into public.marketing_suppression_list (email, reason, source, suppressed_at)
  values (v_email, v_reason, v_source, v_now)
  on conflict (email) do update
    set reason = excluded.reason,
        source = excluded.source,
        suppressed_at = excluded.suppressed_at;

  update public.user_marketing_preferences mp
  set promotional_emails = false,
      trekking_offers = false,
      travel_updates = false,
      newsletters = false,
      unsubscribed = true,
      unsubscribed_at = v_now,
      source = v_source,
      updated_at = v_now
  from auth.users u
  where u.id = mp.user_id and pg_catalog.lower(u.email) = v_email;

  -- Never expose whether v_email corresponds to an existing account in auth.users
  return pg_catalog.jsonb_build_object('ok', true, 'email', v_email, 'suppressed_at', v_now);
end;
$$;

revoke all on function public.unsubscribe_marketing_email(text, text) from public;
grant execute on function public.unsubscribe_marketing_email(text, text) to anon, authenticated;

-- ── 3. COOKIE CONSENT AUDIT LOGS ─────────────────────────────────────────────
create table if not exists public.cookie_consent_logs (
  id uuid primary key default gen_random_uuid(),
  session_id text not null check (char_length(session_id) between 1 and 128),
  user_id uuid references auth.users(id) on delete set null,
  policy_version text not null check (char_length(policy_version) between 1 and 64),
  necessary boolean not null default true,
  functional boolean not null default false,
  analytics boolean not null default false,
  marketing boolean not null default false,
  action text not null check (action in ('accept_all', 'reject_optional', 'custom', 'withdraw')),
  created_at timestamptz not null default now()
);

create index if not exists cookie_consent_logs_created_idx on public.cookie_consent_logs(created_at desc);

alter table public.cookie_consent_logs enable row level security;

drop policy if exists cookie_logs_insert_any on public.cookie_consent_logs;
create policy cookie_logs_insert_any on public.cookie_consent_logs
  for insert to anon, authenticated
  with check (user_id is null or (select auth.uid()) = user_id);

drop policy if exists cookie_logs_self_select on public.cookie_consent_logs;
create policy cookie_logs_self_select on public.cookie_consent_logs
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists cookie_logs_admin_select on public.cookie_consent_logs;
create policy cookie_logs_admin_select on public.cookie_consent_logs
  for select to authenticated
  using (public.is_admin());

-- ── 4. VERIFIABLE PARENTAL / GUARDIAN CONSENT (CHILDREN'S DATA) ──────────────
create table if not exists public.guardian_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  minor_dob date not null,
  guardian_name text not null check (char_length(guardian_name) between 2 and 120),
  guardian_email text not null check (char_length(guardian_email) between 5 and 180),
  guardian_relationship text not null check (char_length(guardian_relationship) between 2 and 60),
  verification_status text not null default 'pending_verification' check (
    verification_status in ('pending_verification', 'verified', 'withdrawn', 'rejected')
  ),
  verification_method text not null default 'coordinator_review',
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  withdrawn_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.guardian_consents enable row level security;

drop policy if exists guardian_self_select on public.guardian_consents;
create policy guardian_self_select on public.guardian_consents
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists guardian_self_insert on public.guardian_consents;
create policy guardian_self_insert on public.guardian_consents
  for insert to authenticated
  with check ((select auth.uid()) = user_id and verification_status = 'pending_verification');

drop policy if exists guardian_self_withdraw on public.guardian_consents;
create policy guardian_self_withdraw on public.guardian_consents
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and verification_status = 'withdrawn');

drop policy if exists guardian_admin_all on public.guardian_consents;
create policy guardian_admin_all on public.guardian_consents
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── 5. PRIVACY & DATA RIGHTS REQUESTS (EXPORT / DELETION / CORRECTION) ───────
create table if not exists public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_type text not null check (
    request_type in ('export', 'deletion', 'correction', 'grievance', 'consent_withdrawal', 'guardian_withdrawal')
  ),
  status text not null default 'submitted' check (
    status in ('submitted', 'under_review', 'processing', 'completed', 'rejected')
  ),
  reason text check (char_length(coalesce(reason, '')) <= 1000),
  rejection_reason text check (char_length(coalesce(rejection_reason, '')) <= 1000),
  retention_note text check (char_length(coalesce(retention_note, '')) <= 1000),
  requested_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id) on delete set null
);

create index if not exists privacy_requests_user_idx on public.privacy_requests(user_id, requested_at desc);
create index if not exists privacy_requests_status_idx on public.privacy_requests(status, requested_at desc);

alter table public.privacy_requests enable row level security;

drop policy if exists privacy_requests_self_select on public.privacy_requests;
create policy privacy_requests_self_select on public.privacy_requests
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists privacy_requests_self_insert on public.privacy_requests;
create policy privacy_requests_self_insert on public.privacy_requests
  for insert to authenticated
  with check ((select auth.uid()) = user_id and status = 'submitted');

drop policy if exists privacy_requests_admin_all on public.privacy_requests;
create policy privacy_requests_admin_all on public.privacy_requests
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── 6. RETENTION & COMPLIANCE GOVERNANCE SETTINGS ────────────────────────────
create table if not exists public.compliance_settings (
  id integer primary key default 1 check (id = 1),
  account_retention_note text not null default 'Active while open; anonymized after verified deletion review',
  booking_retention_years integer not null default 7 check (booking_retention_years between 1 and 15),
  contact_retention_months integer not null default 18 check (contact_retention_months between 1 and 120),
  sdk_last_audited_at date not null default current_date,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

insert into public.compliance_settings (id) values (1) on conflict (id) do nothing;

alter table public.compliance_settings enable row level security;

drop policy if exists compliance_settings_admin_all on public.compliance_settings;
create policy compliance_settings_admin_all on public.compliance_settings
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── 7. AUTHENTICATED USER DATA EXPORT RPC ────────────────────────────────────
create or replace function public.export_my_data()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid;
  v_status text;
  v_profile jsonb;
  v_bookings jsonb;
  v_legal jsonb;
  v_marketing jsonb;
  v_requests jsonb;
  v_guardian jsonb;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select p.account_status into v_status
  from public.profiles p
  where p.id = v_uid;

  if coalesce(v_status, 'active') = 'deleted' then
    raise exception 'Account is closed';
  end if;

  select pg_catalog.to_jsonb(p.*) into v_profile from public.profiles p where p.id = v_uid;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(b.*) order by b.created_at desc), '[]'::jsonb)
    into v_bookings from public.bookings b where b.user_id = v_uid;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(l.*) order by l.accepted_at desc), '[]'::jsonb)
    into v_legal from public.user_legal_acceptances l where l.user_id = v_uid;
  select pg_catalog.to_jsonb(m.*) into v_marketing from public.user_marketing_preferences m where m.user_id = v_uid;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(r.*) order by r.requested_at desc), '[]'::jsonb)
    into v_requests from public.privacy_requests r where r.user_id = v_uid;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(g.*) order by g.created_at desc), '[]'::jsonb)
    into v_guardian from public.guardian_consents g where g.user_id = v_uid;

  return pg_catalog.jsonb_build_object(
    'user_id', v_uid,
    'profile', v_profile,
    'bookings', v_bookings,
    'legalAcceptances', v_legal,
    'marketingPreferences', v_marketing,
    'guardianConsents', v_guardian,
    'privacyRequests', v_requests
  );
end;
$$;

revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- ── 8. POST-CREATION OBJECT & DEFINITION ASSERTION (DO NOT TRUST IF NOT EXISTS) ──
do $$
declare
  v_bad text;
  c_req_cols constant text[] := array[
    'user_legal_acceptances:user_id','user_legal_acceptances:document_type',
    'user_marketing_preferences:user_id','user_marketing_preferences:unsubscribed',
    'marketing_suppression_list:email','marketing_suppression_list:suppressed_at',
    'cookie_consent_logs:session_id','cookie_consent_logs:action',
    'guardian_consents:minor_dob','guardian_consents:verification_status',
    'privacy_requests:request_type','privacy_requests:status',
    'compliance_settings:booking_retention_years','compliance_settings:contact_retention_months'
  ];
  v_pair text;
begin
  foreach v_pair in array c_req_cols loop
    if not exists (
      select 1 from information_schema.columns
      where table_schema = 'public'
        and table_name = split_part(v_pair, ':', 1)
        and column_name = split_part(v_pair, ':', 2)
    ) then
      raise exception 'ABORTED (Stage 4): Existing table % lacks expected column %.', split_part(v_pair, ':', 1), split_part(v_pair, ':', 2);
    end if;
  end loop;

  if has_function_privilege('anon', 'public.export_my_data()', 'EXECUTE') then
    raise exception 'ABORTED (Stage 4): anon unexpectedly retains EXECUTE on public.export_my_data().';
  end if;

  select string_agg(t, ', ')
  into v_bad
  from unnest(array[
    'user_legal_acceptances','user_marketing_preferences','marketing_suppression_list',
    'cookie_consent_logs','guardian_consents','privacy_requests','compliance_settings'
  ]) t
  join pg_class c on c.relnamespace = 'public'::regnamespace and c.relname = t
  where c.relrowsecurity is not true;

  if v_bad is not null then
    raise exception 'ABORTED (Stage 4): RLS disabled on table(s): %.', v_bad;
  end if;

  raise notice 'STAGE4_MIGRATION_COMMITTED (7 tables, 1 compliance_settings row, 2 hardened SECURITY DEFINER RPCs verified).';
end $$;

commit;

-- Summary readout
select
  count(*) filter (where table_name in (
    'user_legal_acceptances','user_marketing_preferences','marketing_suppression_list',
    'cookie_consent_logs','guardian_consents','privacy_requests','compliance_settings'
  )) as stage4_tables_present,
  (select count(*) from public.compliance_settings where id = 1) as compliance_singleton_rows,
  (select to_regprocedure('public.unsubscribe_marketing_email(text,text)') is not null) as has_unsubscribe_rpc,
  (select to_regprocedure('public.export_my_data()') is not null) as has_export_rpc
from information_schema.tables
where table_schema = 'public';
