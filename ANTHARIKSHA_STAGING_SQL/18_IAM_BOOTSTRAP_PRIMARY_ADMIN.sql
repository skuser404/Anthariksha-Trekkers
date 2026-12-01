-- ============================================================================
-- CLASSIFICATION : MANUAL_ONE_TIME — designates the primary super administrator
-- SCRIPT         : 18_IAM_BOOTSTRAP_PRIMARY_ADMIN.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Steps 15–17 committed; new admin frontend deployed to staging
--
-- PRIVACY        : This repository is PUBLIC. The email and username below are
--                  placeholders. Replace them ONLY inside the Supabase SQL editor
--                  at run time. NEVER commit real values to this file.
--
-- BEFORE RUNNING (ownership verification):
--   1. Supabase Dashboard → Authentication → Users → "Invite user" → the
--      administrator's email. Supabase emails a single-use, expiring link.
--   2. The mailbox owner opens the link. It lands on /control-room/setup, which
--      confirms the email and requires a new strong password.
--   3. Then run this script (Dashboard → SQL Editor, staging project only).
--
--   Alternative (temporary password): Auth → Users → "Add user" → "Create new
--   user" with the email, a temporary password typed only into that dialog,
--   and "Auto Confirm User". The bootstrap then records the account as
--   'password_change_required': it has NO admin access until the owner signs in
--   at /control-room, enters the temporary password again and sets a new one.
--   The database (not the browser) confirms the change via the auth.users
--   password trigger. Never put the temporary password in a file or a chat.
--
-- WHAT IT DOES (public.bootstrap_primary_super_admin, step 16):
--   * refuses unless run by the database owner from the SQL editor (no JWT);
--   * refuses if a primary already exists (one-time; duplicate runs fail);
--   * requires exactly one Auth user with that email, email confirmed, a password
--     set, and not banned;
--   * sets profiles.role = 'admin' (+ optional username) and creates the
--     super_admin assignment with is_primary = true and require_mfa = true;
--   * writes 'primary_super_admin_bootstrapped' to the server-side audit log.
--   The administrator must still enroll TOTP (QR + code → AAL2) at first sign-in
--   before any admin data is readable — enforced by the database (step 15).
-- ============================================================================

do $$
declare
  v_email    text := '__ADMIN_EMAIL__';      -- replace in the SQL editor only
  v_username text := '__ADMIN_USERNAME__';
  v_result   jsonb;
begin
  if v_email = '__ADMIN_EMAIL__' or position('@' in v_email) = 0 then
    raise exception 'Edit v_email in the SQL editor before running (do not commit it).';
  end if;
  if v_username = '__ADMIN_USERNAME__' then
    v_username := null;
  end if;
  v_result := public.bootstrap_primary_super_admin(v_email, v_username);
  raise notice 'STEP18_BOOTSTRAP_DONE primary_user_id=% mfa_required=% password_change_required=%',
    v_result ->> 'primary_user_id', v_result ->> 'mfa_required', v_result ->> 'password_change_required';
end $$;

-- Confirmation readout (no email printed)
select ara.user_id, ara.role_key, ara.is_primary, ara.require_mfa, ara.is_active, ara.onboarding_status,
       p.username, s.bootstrapped_at
from public.admin_role_assignments ara
join public.profiles p on p.id = ara.user_id
left join public.admin_bootstrap_state s on s.primary_user_id = ara.user_id
where ara.is_primary;

-- ROLLBACK (owner only, SQL editor, only if the wrong account was designated).
-- Run as ONE transaction. The guard trigger allows these owner-session changes
-- (no JWT). Afterwards step 18 can be run again for the correct account.
--   begin;
--   with p as (
--     update public.admin_role_assignments set is_primary = false, is_active = false
--     where is_primary returning user_id
--   )
--   insert into public.audit_log (action, entity, entity_id, result, meta)
--   select 'primary_super_admin_bootstrap_reverted', 'admin_role_assignments', user_id::text, 'success',
--          jsonb_build_object('db_role', session_user) from p;
--   delete from public.admin_bootstrap_state where id = 1;
--   commit;
--   The account keeps an INACTIVE super_admin row; the owner may delete it:
--     delete from public.admin_role_assignments where user_id = '<uuid>' and not is_primary;
