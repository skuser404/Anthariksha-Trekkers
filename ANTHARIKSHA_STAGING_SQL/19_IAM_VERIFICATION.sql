-- ============================================================================
-- CLASSIFICATION : READ_ONLY — SELECT only (no DDL / DML)
-- SCRIPT         : 19_IAM_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Steps 15–17 committed (18 optional)
-- REPORTS        : PASS / FAIL / BLOCKED / PENDING / ACCEPTED_RISK / NOT TESTED per check.
--                  FAIL on a REQUIRED control blocks sign-off. BLOCKED = optional
--                  control the platform did not allow (audit only). ACCEPTED_RISK =
--                  required control missing but the owner explicitly enabled the
--                  documented fallback (README step 16 gate).
-- ============================================================================

with fns(sig, req_definer, req_anon, req_auth) as (
  values
    ('public._admin_member_role()', true, false, true),
    ('public.admin_session_valid()', true, false, true),
    ('public.has_admin_role(text[])', true, false, true),
    ('public.is_admin()', true, true, true),
    ('public._admin_effective_permissions(uuid)', true, false, false),
    ('public.has_admin_permission(text,text)', true, false, true),
    ('public.get_my_admin_access()', true, false, true),
    ('public.touch_admin_session(text)', true, false, true),
    ('public.end_my_admin_session()', true, false, true),
    ('public.fn_admin_assignments_guard()', true, false, false),
    ('public.fn_profiles_guard()', false, false, false),
    ('public._audit(text,text,text,text,jsonb,uuid)', true, false, false),
    ('public._require_admin_step_up()', true, false, false),
    ('public._assert_member_target(uuid,text)', true, false, false),
    ('public._revoke_all_admin_sessions(uuid,text)', true, false, false),
    ('public.admin_prepare_invitation(text,text,text)', true, false, true),
    ('public.admin_bind_invitation(uuid,uuid,boolean,uuid)', true, false, false),
    ('public._iam_trigger_installed(text,text,text,integer,text)', true, false, false),
    ('public.admin_auth_trigger_status()', true, false, true),
    ('public.fn_auth_password_changed()', true, false, false),
    ('public.fn_auth_mfa_factor_changed()', true, false, false),
    ('public.fn_auth_identity_linked()', true, false, false),
    ('public.admin_refresh_invitation(uuid)', true, false, true),
    ('public.admin_revoke_invitation(uuid,text)', true, false, true),
    ('public.complete_admin_onboarding()', true, false, true),
    ('public.bootstrap_primary_super_admin(text,text)', true, false, false),
    ('public.admin_set_member_role(uuid,text,text)', true, false, true),
    ('public.admin_set_member_permission(uuid,text,text,timestamptz,text)', true, false, true),
    ('public.admin_suspend_member(uuid,text)', true, false, true),
    ('public.admin_reactivate_member(uuid,text)', true, false, true),
    ('public.admin_remove_member(uuid,text)', true, false, true),
    ('public.admin_revoke_member_sessions(uuid,text)', true, false, true),
    ('public.admin_authorize_mfa_reset(uuid,text)', true, false, true),
    ('public.admin_list_members()', true, false, true),
    ('public.get_iam_overview()', true, false, true),
    ('public.get_auth_audit_events(integer)', true, false, true),
    ('public.admin_update_security_settings(integer,integer,integer,integer,integer,text)', true, false, true),
    ('public.open_privileged_session(text)', true, false, true),
    ('public.generate_admin_recovery_codes()', true, false, true),
    ('public.get_my_recovery_code_status()', true, false, true),
    ('public.consume_admin_recovery_code(uuid,text)', true, false, false),
    ('public.consume_rate_limit(text,integer,integer)', true, false, false),
    ('public.fn_require_publish_permission()', false, false, false),
    ('public.fn_require_booking_approval()', false, false, false),
    ('public.fn_tgp_permission_guard()', false, false, false),
    ('public.fn_tgp_replace_resets_consent()', false, false, false),
    ('public.group_picture_path_in_use(text)', true, false, true),
    ('public.moderate_trek_review(uuid,text,text)', true, false, true),
    ('public.can_view_group_picture(text)', true, true, true),
    ('public.list_visible_group_pictures(text,integer,integer)', true, true, true),
    ('public.admin_update_consent_policy(text,text)', true, false, true),
    ('public.get_consent_stats(integer)', true, false, true)
),
trig as (
  select public.admin_auth_trigger_status() as st
),
checks(check_order, category, check_name, status, details) as (
  select 1, 'FUNCTIONS', 'iam_functions_secdef_search_path_grants',
    case when (
      select count(*) from fns e join pg_proc p on p.oid = to_regprocedure(e.sig)::oid
      where p.prosecdef = e.req_definer
        and p.proconfig = array['search_path=pg_catalog, pg_temp']
        and not exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) ex where ex.grantee = 0)
        and has_function_privilege('anon', p.oid, 'EXECUTE') = e.req_anon
        and has_function_privilege('authenticated', p.oid, 'EXECUTE') = e.req_auth
    ) = (select count(*) from fns) then 'PASS' else 'FAIL' end,
    'failed_or_missing=' || coalesce((
      select string_agg(e.sig, ', ') from fns e left join pg_proc p on p.oid = to_regprocedure(e.sig)::oid
      where p.oid is null or p.prosecdef <> e.req_definer
         or p.proconfig is distinct from array['search_path=pg_catalog, pg_temp']
         or exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) ex where ex.grantee = 0)
         or has_function_privilege('anon', p.oid, 'EXECUTE') <> e.req_anon
         or has_function_privilege('authenticated', p.oid, 'EXECUTE') <> e.req_auth), 'none')

  union all
  select 2, 'RBAC', 'tiers_catalogue_and_templates',
    case when (select count(*) from public.admin_permissions) = 31
          and (select count(distinct role_key) from public.admin_role_permissions) = 9
          and not exists (select 1 from public.admin_role_permissions where role_key in ('super_admin', 'viewer'))
          and pg_get_constraintdef((select oid from pg_constraint where conname = 'admin_role_assignments_role_key_check')) like '%editor%'
    then 'PASS' else 'FAIL' end,
    'permissions=' || (select count(*)::text from public.admin_permissions)
    || ', template_roles=' || (select count(distinct role_key)::text from public.admin_role_permissions)

  union all
  select 3, 'RBAC', 'privilege_escalation_G1_closed',
    case when not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'admin_role_assignments'
                          and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL'))
          and not has_table_privilege('authenticated', 'public.admin_role_assignments', 'INSERT')
          and not has_table_privilege('authenticated', 'public.admin_role_assignments', 'UPDATE')
          and not has_table_privilege('authenticated', 'public.admin_role_assignments', 'DELETE')
          and exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid
                      where c.relname = 'admin_role_assignments' and t.tgname = 'trg_admin_assignments_guard' and t.tgenabled = 'O')
    then 'PASS' else 'FAIL' end,
    'policies=' || coalesce((select string_agg(policyname || ':' || cmd, ', ') from pg_policies
                             where schemaname = 'public' and tablename = 'admin_role_assignments'), 'none')

  union all
  select 4, 'SESSIONS', 'server_enforced_session_and_mfa',
    case when (select count(*) from public.admin_security_settings) = 1
          and (select session_registry_enforced from public.admin_security_settings where id = 1)
          and pg_get_functiondef('public.has_admin_role(text[])'::regprocedure) like '%admin_session_valid%'
          and pg_get_functiondef('public.is_admin()'::regprocedure) like '%admin_session_valid%'
          and pg_get_functiondef('public.admin_session_valid()'::regprocedure) like '%admin_mfa_satisfied%'
    then 'PASS' else 'FAIL' end,
    coalesce((select format('idle=%s min, max=%s h, enforced=%s', idle_timeout_minutes, max_session_hours, session_registry_enforced)
              from public.admin_security_settings where id = 1), 'settings missing')

  union all
  select 5, 'BOOTSTRAP', 'bootstrap_owner_only_and_single_primary',
    case when has_function_privilege('authenticated', 'public.bootstrap_primary_super_admin(text,text)', 'EXECUTE')
              or has_function_privilege('service_role', 'public.bootstrap_primary_super_admin(text,text)', 'EXECUTE')
              or (select count(*) from public.admin_role_assignments where is_primary) > 1
              or exists (select 1 from public.admin_role_assignments where is_primary and (role_key <> 'super_admin' or not require_mfa))
      then 'FAIL'
      when (select count(*) from public.admin_role_assignments where is_primary) = 0 then 'PENDING'
      else 'PASS' end,
    'primary_count=' || (select count(*)::text from public.admin_role_assignments where is_primary)
    || ', bootstrap_rows=' || (select count(*)::text from public.admin_bootstrap_state)

  union all
  select 6, 'ONBOARDING', 'invitations_server_write_only',
    case when (select relrowsecurity from pg_class where oid = 'public.admin_invitations'::regclass)
          and not has_table_privilege('authenticated', 'public.admin_invitations', 'INSERT')
          and not has_table_privilege('authenticated', 'public.admin_invitations', 'UPDATE')
          and not has_table_privilege('anon', 'public.admin_invitations', 'SELECT')
          and exists (select 1 from pg_indexes where indexname = 'admin_invitations_one_pending_uidx')
    then 'PASS' else 'FAIL' end,
    'pending=' || (select count(*)::text from public.admin_invitations where status = 'pending')

  union all
  select 7, 'MFA_RECOVERY', 'recovery_codes_hashed_and_server_only',
    case when not has_table_privilege('authenticated', 'public.admin_mfa_recovery_codes', 'SELECT')
          and not has_function_privilege('authenticated', 'public.consume_admin_recovery_code(uuid,text)', 'EXECUTE')
          and has_function_privilege('service_role', 'public.consume_admin_recovery_code(uuid,text)', 'EXECUTE')
          and not exists (select 1 from public.admin_mfa_recovery_codes where code_hash !~ '^\$2[abxy]\$')
    then 'PASS' else 'FAIL' end,
    'unused_codes=' || (select count(*)::text from public.admin_mfa_recovery_codes where used_at is null and revoked_at is null)

  union all
  select 8, 'REQUIRED_CONTROL', 'password_trigger_forced_password_setup',
    case when (select (st -> 'password_trigger' ->> 'installed')::boolean from trig) then 'PASS'
         when (select (st ->> 'onboarding_fallback_allowed')::boolean from trig) then 'ACCEPTED_RISK'
         else 'FAIL' end,
    'trg_admin_password_changed on auth.users (AFTER UPDATE OF encrypted_password -> fn_auth_password_changed); '
    || 'fallback_allowed=' || (select st ->> 'onboarding_fallback_allowed' from trig)
    || '. FAIL = invited-admin onboarding is blocked (fails closed) — see README step 16 gate.'

  union all
  select 9, 'OPTIONAL_AUDIT', 'mfa_factor_and_identity_triggers',
    case when (select (st -> 'mfa_factor_trigger' ->> 'installed')::boolean
                      and (st -> 'identity_trigger' ->> 'installed')::boolean from trig) then 'PASS'
         else 'BLOCKED' end,
    'mfa_factor=' || (select st -> 'mfa_factor_trigger' ->> 'installed' from trig)
    || ', identity=' || (select st -> 'identity_trigger' ->> 'installed' from trig)
    || ' (optional: audit trail only)'

  union all
  select 10, 'AUDIT', 'audit_log_columns_and_server_write_only',
    case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'audit_log' and column_name = 'result')
          and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'audit_log' and column_name = 'auth_session_id')
          and not has_table_privilege('authenticated', 'public.audit_log', 'INSERT')
    then 'PASS' else 'FAIL' end,
    'audit rows=' || (select count(*)::text from public.audit_log)

  union all
  select 11, 'POLICIES', 'permission_policies_and_triggers',
    case when (select count(*) from pg_policies where schemaname = 'public' and policyname like '%\_perm\_%' escape '\') >= 58
          and (select count(*) from pg_trigger t where t.tgname like 'trg\_%\_publish\_perm' escape '\'
               and t.tgfoid = 'public.fn_require_publish_permission()'::regprocedure
               and (t.tgtype & 2) = 2 and (t.tgtype & 4) = 4 and (t.tgtype & 16) = 16
               and pg_get_triggerdef(t.oid) not like '%UPDATE OF%') = 9
          and exists (select 1 from pg_trigger where tgname = 'trg_tgz_replace_resets_consent')
          and exists (select 1 from pg_trigger where tgname = 'trg_bookings_approval_perm')
          and exists (select 1 from pg_trigger where tgname = 'trg_tgp_permission_guard')
    then 'PASS' else 'FAIL' end,
    'perm_policies=' || (select count(*)::text from pg_policies where schemaname = 'public' and policyname like '%\_perm\_%' escape '\')
    || ', publish_triggers=' || (select count(*)::text from pg_trigger where tgname like 'trg\_%\_publish\_perm' escape '\')

  union all
  select 12, 'CONSENT', 'consent_records_tamper_resistant',
    case when not has_column_privilege('anon', 'public.cookie_consent_logs', 'created_at', 'INSERT')
          and has_column_privilege('anon', 'public.cookie_consent_logs', 'analytics', 'INSERT')
          and not has_table_privilege('anon', 'public.cookie_consent_logs', 'UPDATE')
          and not has_table_privilege('authenticated', 'public.cookie_consent_logs', 'DELETE')
          and (select count(*) from public.consent_policy_settings) = 1
    then 'PASS' else 'FAIL' end,
    'cookie_policy_version=' || coalesce((select cookie_policy_version from public.consent_policy_settings where id = 1), 'missing')

  union all
  select 13, 'STORAGE', 'permission_storage_policies',
    case when (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects'
               and policyname in ('Group pictures perm insert', 'Group pictures perm read', 'Group pictures perm delete',
                                  'Images perm insert', 'Images perm delete')) = 5
          and not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                          and policyname like '%perm%' and cmd = 'UPDATE')
    then 'PASS' else 'BLOCKED' end,
    'expected 5 policies, no permission-tier UPDATE policy; see 00_README step 17B if BLOCKED'

  union all
  select 14, 'SCHEMA_AND_RLS', 'rls_enabled_on_every_public_table',
    case when not exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity)
    then 'PASS' else 'FAIL' end,
    'rls_disabled=' || coalesce((select string_agg(relname, ', ') from pg_class c
                                 where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity), 'none')

  union all
  select 15, 'ONBOARDING', 'invitation_counters_consistent',
    case when not exists (select 1 from public.admin_invitations
                          where (send_count = 0) <> (last_sent_at is null)
                             or (status = 'pending' and send_count > 0 and target_user_id is null))
    then 'PASS' else 'FAIL' end,
    'invitations=' || (select count(*)::text from public.admin_invitations)

  union all
  select 16, 'DATA', 'treks_28_preserved',
    case when (select count(*) from public.treks) = 28 then 'PASS' else 'FAIL' end,
    'treks=' || (select count(*)::text from public.treks)

  union all
  select 18, 'ONBOARDING', 'temporary_password_change_enforced',
    case when pg_get_constraintdef((select oid from pg_constraint where conname = 'admin_role_assignments_onboarding_chk'))
                like '%password_change_required%'
          and pg_get_functiondef('public.bootstrap_primary_super_admin(text,text)'::regprocedure) like '%password_change_required%'
          and pg_get_functiondef('public.fn_auth_password_changed()'::regprocedure) like '%password_change_required%'
          and pg_get_functiondef('public._admin_member_role()'::regprocedure) like '%onboarding_status = ''active''%'
    then 'PASS' else 'FAIL' end,
    'pending_password_changes=' || (select count(*)::text from public.admin_role_assignments
                                    where onboarding_status = 'password_change_required')

  union all
  select 17, 'E2E_RUNTIME', 'invite_password_mfa_google_recovery_flows',
    'NOT TESTED',
    'Requires real emails, TOTP devices and Google OAuth on staging — see docs/enterprise/58 §8 QA checklist.'
)
select check_order, category, check_name, status, details from checks order by check_order;
