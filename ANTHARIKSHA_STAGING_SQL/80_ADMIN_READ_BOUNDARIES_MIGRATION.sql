-- =============================================================================
-- STEP 80 — Admin read boundaries: audit log and customer profiles (STAGING ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target:   STAGING (project uygidabjpzbcmmgwnrku). Never run this file on production.
-- Requires: 05 (policies below), 15 (has_admin_permission, member deny/grant), 17 (audit_log_perm_select).
-- Kind:     two SELECT policies. No table, column, function, grant or data is changed.
--
-- SF-04 audit_log has two permissive SELECT policies, combined with OR:
--         audit_admin_read      (step 05) has_admin_role(super_admin, security_admin, root_infra_admin, read_only_auditor)
--         audit_log_perm_select (step 17) has_admin_permission('audit', 'view')
--       For the default role templates both give the same people. But the role-based policy ignores
--       the permission system: a member-level DENY of audit.view (admin_member_permissions) does not
--       stop a security admin or auditor, and removing audit.view from a role template changes nothing.
--       Fix: drop audit_admin_read. audit_log_perm_select stays and decides alone. With the default
--       templates the same roles keep access (super_admin, security_admin, root_infra_admin,
--       read_only_auditor), and a member-level deny or grant now takes effect.
--
-- SF-05 profiles_admin_read (step 05) = has_admin_role(NULL): every admin role except editor and viewer
--       can read every customer's name, e-mail and phone, including content_admin. The admin app reads
--       customer profiles only on the Tickets screen (bookings module). Admin-member screens use
--       SECURITY DEFINER functions.
--       Fix: customer profiles need bookings.view; admin-member profiles (role = 'admin') also need
--       members.view. Own profile: unchanged (profiles_self_read).
--       Who changes (default templates): content_admin no longer reads customer profiles;
--       security_admin and root_infra_admin read admin-member profiles only. super_admin, admin,
--       booking_admin, finance_admin, support_admin and read_only_auditor are unchanged.
--       OWNER DECISION: confirm security_admin does not need customer profiles (see 08_OWNER_CONFIRMATIONS).
--
-- Rollback: 80R (recreates both step 05 policies exactly). Verify: 81 (read-only).
-- =============================================================================

begin;

do $$
begin
  if to_regprocedure('public.has_admin_permission(text, text)') is null then
    raise exception 'STEP80 PREFLIGHT: step 15 (has_admin_permission) is not installed.';
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'audit_log' and policyname = 'audit_log_perm_select') then
    raise exception 'STEP80 PREFLIGHT: audit_log_perm_select (step 17) is missing. Dropping audit_admin_read would hide the audit log from everyone. Stop and review.';
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'profiles_self_read') then
    raise exception 'STEP80 PREFLIGHT: profiles_self_read is missing. Stop and review.';
  end if;
end $$;

-- ── SF-04: the audit log is read through the permission system only ────────────
drop policy if exists audit_admin_read on public.audit_log;

-- ── SF-05: customer profiles need bookings.view ─────────────────────────────────
drop policy if exists profiles_admin_read on public.profiles;
create policy profiles_admin_read on public.profiles
  for select to authenticated
  using (
    (select public.has_admin_permission('bookings', 'view'))
    or (role = 'admin' and (select public.has_admin_permission('members', 'view')))
  );

do $$
begin
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'audit_log' and policyname = 'audit_admin_read') then
    raise exception 'STEP80 POST-CHECK: audit_admin_read is still present.';
  end if;
  if not exists (select 1 from pg_class where oid = 'public.audit_log'::regclass and relrowsecurity)
     or not exists (select 1 from pg_class where oid = 'public.profiles'::regclass and relrowsecurity) then
    raise exception 'STEP80 POST-CHECK: row level security is off on audit_log or profiles.';
  end if;
  raise notice 'STEP80_OK';
end $$;

commit;
