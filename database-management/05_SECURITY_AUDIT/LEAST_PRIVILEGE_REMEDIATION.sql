-- CLASSIFICATION : REMEDIATION — permission & default-ACL hardening; explicit approval required
-- SCRIPT         : LEAST_PRIVILEGE_REMEDIATION.sql (copied from supabase/remediation/20261127_staging_least_privilege_remediation.sql)
-- ============================================================================
-- Anthariksha Trekkers — Staging Least-Privilege Database Remediation (Round 5)
-- ============================================================================
-- TARGET ENVIRONMENT : Anthariksha Trekkers Staging ONLY
-- TARGET PROJECT REF : uygidabjpzbcmmgwnrku
-- TARGET URL         : https://uygidabjpzbcmmgwnrku.supabase.co
-- REVIEW STATUS      : NOT APPROVED FOR EXECUTION (Round 5 remediation candidate;
--                      pending live read-only Staging 52+55 exports & owner approval)
--
-- STAGING-ONLY NOTICE & STRICT MIGRATION PREREQUISITES:
--   1. Confirmed Round 4 live probe: Staging currently has 21/49 tables
--      (Stages 1–3 only). Stages 4–6 (28 tables) are MISSING. Run read-only
--      inventories (`52` and `55`) FIRST and apply approved Stages 4–6 BEFORE
--      executing this remediation script.
--   2. Capture the complete Round 5 pre-change baseline snapshot
--      (`50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md` §2 + machine-readable JSON +
--      generated restore SQL) BEFORE executing this script.
--   3. Section 0 ABORTS immediately (zero changes) if:
--        - ANY of the 49 Stage 1–6 tables or 17 expected functions is missing;
--        - ANY unexpected non-extension function or sequence exists in `public`;
--        - `is_admin()`, `has_admin_role(text[])`, or `handle_new_user()` lacks
--          its Stage 3/6 body discriminator;
--        - ANY of the 49 tables lacks RLS enabled (`relrowsecurity = true`) or
--          has zero policies (enforcing RLS-before-write);
--        - ANY legacy Stage 1–5 broad `*_admin_all`/`*_admin_write` policy remains;
--        - `current_user` lacks superuser or `SET` authority over any grantor
--          present in target table, schema, column, sequence, or function ACLs
--          (preventing silent PostgreSQL no-op REVOKEs).
--   4. Explicitly remediates `public.audit_log_id_seq` and `ON SEQUENCES`
--      default privileges (`pg_default_acl` `defaclobjtype = 'S'`).
--   5. Enforces column-scoped `anon` INSERT on `planning_requests` and
--      `contact_messages` (excluding `id`, `status`, `created_at`).
--   6. Section 6 verifies every schema, table, column, sequence, function,
--      RLS, policy-absence, and `postgres` default-ACL postcondition INSIDE
--      `BEGIN ... COMMIT`, rolling back atomically on any mismatch.
--   7. Zero references to any non-Staging project.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- SECTION 0: STRICT FAIL-FAST PREFLIGHT (B1, B4, H1, H2, M1, 8C, 8D)
-- Fails cleanly before modifying any database object if Staging is incomplete
-- or if current_user cannot revoke existing ACLs from their grantors.
-- ----------------------------------------------------------------------------
do $$
declare
  v_missing text;
  v_extra_funcs text;
  v_extra_seqs text;
  v_no_rls text;
  v_no_policies text;
  v_legacy_policies text;
  v_bad_grantors text;
  v_is_admin_src text;
  v_has_admin_src text;
  v_new_user_src text;
  v_is_super boolean := false;

  c_all_49 constant text[] := array[
    'profiles','bookings','coupons','coupon_redemptions',
    'treks','gallery_images','nearby_places','testimonials','homepage_settings',
    'batches','park_info','park_trails','park_wildlife','announcements',
    'social_links','terms_documents','trek_guidelines','trip_categories',
    'planning_requests','contact_messages','cookie_consent_logs',
    'user_legal_acceptances','user_marketing_preferences','marketing_suppression_list',
    'guardian_consents','privacy_requests','compliance_settings',
    'site_settings','destinations','trek_pricing','trek_images',
    'trek_itinerary_days','faqs','homepage_sections','promotional_banners',
    'admin_role_assignments','visual_pages','content_revisions','publish_requests',
    'site_themes','privileged_sessions','security_incidents','email_settings',
    'email_templates','email_delivery_logs','cloud_migration_plans',
    'backup_policies','backup_records','audit_log'
  ];
  c_all_17_funcs constant text[] := array[
    'public.is_admin()',
    'public.has_admin_role(text[])',
    'public.handle_new_user()',
    'public.preview_booking_pricing(text,integer,text,text)',
    'public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)',
    'public.unsubscribe_marketing_email(text,text)',
    'public.export_my_data()',
    'public.fn_apply_revision_payload(text,text,jsonb)',
    'public.approve_publish_request(uuid,text,text)',
    'public.restore_content_revision(uuid)',
    'public.open_privileged_session(text)',
    'public.validate_privileged_session(uuid)',
    'public.revoke_privileged_session(uuid)',
    'public.inspect_database_readiness()',
    'public.fn_profiles_guard()',
    'public.fn_bookings_guard()',
    'public.fn_publish_requests_guard()'
  ];
  c_req_policies constant text[] := array[
    'profiles:profiles_self_read',
    'profiles:profiles_self_update',
    'profiles:profiles_admin_read',
    'bookings:bookings_self_select',
    'bookings:bookings_admin_select',
    'bookings:bookings_admin_write',
    'coupons:coupons_admin_select',
    'coupons:coupons_admin_write',
    'coupon_redemptions:coupon_redemptions_self_select',
    'coupon_redemptions:coupon_redemptions_admin_select',
    'coupon_redemptions:coupon_redemptions_admin_write',
    'backup_records:br_priv_select',
    'backup_records:br_priv_write',
    'admin_role_assignments:ara_self_read',
    'admin_role_assignments:ara_admin_manage',
    'planning_requests:plan_admin_select',
    'planning_requests:plan_admin_write',
    'contact_messages:contact_admin_select',
    'contact_messages:contact_admin_write'
  ];
  -- Legacy Stage 1-5 policies that Stage 6 MUST already have dropped (H1)
  c_legacy_stage6_replaced_policies constant text[] := array[
    'treks:treks_admin_all',
    'bookings:bookings_admin_all',
    'coupons:coupons_admin_all',
    'coupon_redemptions:coupon_redemptions_admin_all',
    'planning_requests:plan_admin_all',
    'contact_messages:contact_admin_all',
    'trip_categories:cats_admin_all',
    'batches:batches_admin_all',
    'announcements:ann_admin_all',
    'gallery_images:gallery_admin_all',
    'nearby_places:nearby_admin_all',
    'testimonials:testimonials_admin_all',
    'homepage_settings:homepage_admin_write',
    'park_info:park_info_admin_write',
    'park_trails:park_trails_admin_all',
    'park_wildlife:park_wildlife_admin_all',
    'social_links:social_admin_all',
    'terms_documents:terms_admin_all',
    'trek_guidelines:trek_guidelines_admin_write',
    'site_settings:site_settings_admin_all',
    'compliance_settings:compliance_settings_admin_all',
    'trek_pricing:trek_pricing_admin_all',
    'marketing_suppression_list:suppression_admin_all',
    'guardian_consents:guardian_admin_all',
    'privacy_requests:privacy_requests_admin_all',
    'destinations:destinations_admin_all',
    'trek_images:trek_images_admin_all',
    'trek_itinerary_days:trek_itinerary_admin_all',
    'faqs:faqs_admin_all',
    'homepage_sections:homepage_sections_admin_all',
    'promotional_banners:promo_banners_admin_all'
  ];
  v_pair text;
  v_tbl text;
  v_pol text;
begin
  -- 0.1 Required 49 tables
  select string_agg(t, ', ' order by t)
  into v_missing
  from unnest(c_all_49) as t
  where to_regclass('public.' || t) is null;

  if v_missing is not null then
    raise exception 'ABORTED (zero changes made): Staging is missing Stage 1–6 table(s): %. Run 52/55 read-only inventories and apply approved Stage 4–6 migrations first.', v_missing;
  end if;

  -- 0.2 Required 17 functions
  select string_agg(f, ', ' order by f)
  into v_missing
  from unnest(c_all_17_funcs) as f
  where to_regprocedure(f) is null;

  if v_missing is not null then
    raise exception 'ABORTED (zero changes made): Staging is missing required function signature(s): %. Apply missing migrations first.', v_missing;
  end if;

  -- 0.3 Reject unexpected non-extension functions in schema public (8C)
  select string_agg(
    'public.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
    ', ' order by p.proname
  )
  into v_extra_funcs
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and p.prokind in ('f', 'p')
    and not exists (
      select 1 from pg_depend d
      where d.classid = 'pg_proc'::regclass
        and d.objid = p.oid
        and d.deptype = 'e'
    )
    and not exists (
      select 1 from unnest(c_all_17_funcs) f
      where to_regprocedure(f)::oid = p.oid
    );

  if v_extra_funcs is not null then
    raise exception 'ABORTED (zero changes made): Unexpected non-extension function(s) found in public: %. Review and classify before running least-privilege remediation.', v_extra_funcs;
  end if;

  -- 0.4 Required Stage 3/6 function body discriminators (B1 / 8C)
  select prosrc into v_is_admin_src from pg_proc where oid = to_regprocedure('public.is_admin()');
  select prosrc into v_has_admin_src from pg_proc where oid = to_regprocedure('public.has_admin_role(text[])');
  select prosrc into v_new_user_src from pg_proc where oid = to_regprocedure('public.handle_new_user()');

  if coalesce(v_is_admin_src, '') not ilike '%admin_role_assignments%'
     or coalesce(v_has_admin_src, '') not ilike '%admin_role_assignments%' then
    raise exception 'ABORTED (zero changes made): public.is_admin() / public.has_admin_role(text[]) do not reflect Stage 6 admin_role_assignments RBAC.';
  end if;

  if coalesce(v_new_user_src, '') not ilike '%auth_provider%' then
    raise exception 'ABORTED (zero changes made): public.handle_new_user() does not reflect Stage 3 hardened definition.';
  end if;

  -- 0.5 Required sequence audit_log_id_seq + reject unexpected non-extension sequences (M1 / 8D)
  if to_regclass('public.audit_log_id_seq') is null then
    raise exception 'ABORTED (zero changes made): Expected sequence public.audit_log_id_seq is missing.';
  end if;

  select string_agg(c.relname, ', ' order by c.relname)
  into v_extra_seqs
  from pg_class c
  where c.relnamespace = 'public'::regnamespace
    and c.relkind = 'S'
    and c.relname <> 'audit_log_id_seq'
    and not exists (
      select 1 from pg_depend d
      where d.classid = 'pg_class'::regclass
        and d.objid = c.oid
        and d.deptype = 'e'
    );

  if v_extra_seqs is not null then
    raise exception 'ABORTED (zero changes made): Unexpected non-extension sequence(s) in public: %. Classify explicitly before remediation.', v_extra_seqs;
  end if;

  -- 0.6 RLS-before-write check across ALL 49 tables (H2)
  select string_agg(t, ', ' order by t)
  into v_no_rls
  from unnest(c_all_49) as t
  join pg_class c on c.relnamespace = 'public'::regnamespace and c.relname = t and c.relkind = 'r'
  where c.relrowsecurity is not true;

  if v_no_rls is not null then
    raise exception 'ABORTED (zero changes made): RLS is DISABLED on table(s): %. Enable RLS and policies before granting privileges.', v_no_rls;
  end if;

  select string_agg(t, ', ' order by t)
  into v_no_policies
  from unnest(c_all_49) as t
  where not exists (
    select 1 from pg_policies p
    where p.schemaname = 'public' and p.tablename = t
  );

  if v_no_policies is not null then
    raise exception 'ABORTED (zero changes made): Table(s) have ZERO RLS policies despite RLS enabled: %.', v_no_policies;
  end if;

  -- 0.7 Required Stage 3/6 policies present
  foreach v_pair in array c_req_policies loop
    v_tbl := split_part(v_pair, ':', 1);
    v_pol := split_part(v_pair, ':', 2);
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = v_tbl and policyname = v_pol
    ) then
      raise exception 'ABORTED (zero changes made): Staging is missing required RLS policy "%" on public.%. Apply Stage 3/6 migrations first.', v_pol, v_tbl;
    end if;
  end loop;

  -- 0.8 Legacy Stage 1-5 broad admin policies MUST be absent (H1)
  select string_agg(p_pair, ', ' order by p_pair)
  into v_legacy_policies
  from unnest(c_legacy_stage6_replaced_policies) as p_pair
  where exists (
    select 1 from pg_policies pp
    where pp.schemaname = 'public'
      and pp.tablename = split_part(p_pair, ':', 1)
      and pp.policyname = split_part(p_pair, ':', 2)
  );

  if v_legacy_policies is not null then
    raise exception 'ABORTED (zero changes made): Legacy Stage 1–5 broad admin policy(s) still present (Stage 6 incomplete or regressed): %.', v_legacy_policies;
  end if;

  -- 0.9 Grantor-authority preflight check across schema, tables, columns, sequences, and functions (B4)
  -- Prevents PostgreSQL silent WARNING ("no privileges could be revoked") when current_user
  -- cannot act as an existing ACL entry's grantor role.
  select rolsuper into v_is_super from pg_roles where rolname = current_user;

  if not coalesce(v_is_super, false) then
    with acl_entries as (
      -- Schema public
      select 'schema:public' as target_obj, pg_get_userbyid(ex.grantor) as grantor_name
      from pg_namespace n
      cross join lateral aclexplode(coalesce(n.nspacl, '{}'::aclitem[])) ex
      where n.nspname = 'public'
        and (ex.grantee = 0 or pg_get_userbyid(ex.grantee) in ('anon', 'authenticated'))
        and ex.privilege_type = 'CREATE'
      union all
      -- 49 Tables
      select 'table:' || c.relname, pg_get_userbyid(ex.grantor)
      from pg_class c
      cross join lateral aclexplode(coalesce(c.relacl, '{}'::aclitem[])) ex
      where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname = any(c_all_49)
        and (ex.grantee = 0 or pg_get_userbyid(ex.grantee) in ('anon', 'authenticated'))
      union all
      -- Column attacl
      select 'column:' || c.relname || '.' || a.attname, pg_get_userbyid(ex.grantor)
      from pg_attribute a
      join pg_class c on c.oid = a.attrelid
      cross join lateral aclexplode(coalesce(a.attacl, '{}'::aclitem[])) ex
      where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname = any(c_all_49)
        and a.attnum > 0 and not a.attisdropped
        and (ex.grantee = 0 or pg_get_userbyid(ex.grantee) in ('anon', 'authenticated'))
      union all
      -- Sequence
      select 'sequence:' || c.relname, pg_get_userbyid(ex.grantor)
      from pg_class c
      cross join lateral aclexplode(coalesce(c.relacl, '{}'::aclitem[])) ex
      where c.relnamespace = 'public'::regnamespace and c.relkind = 'S' and c.relname = 'audit_log_id_seq'
        and (ex.grantee = 0 or pg_get_userbyid(ex.grantee) in ('anon', 'authenticated'))
      union all
      -- 17 Functions
      select 'function:' || p.proname, pg_get_userbyid(ex.grantor)
      from pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, '{}'::aclitem[])) ex
      where p.oid = any(array(select to_regprocedure(f)::oid from unnest(c_all_17_funcs) f))
        and (ex.grantee = 0 or pg_get_userbyid(ex.grantee) in ('anon', 'authenticated'))
    )
    select string_agg(distinct ae.target_obj || ' (grantor=' || ae.grantor_name || ')', ', ' order by ae.target_obj || ' (grantor=' || ae.grantor_name || ')')
    into v_bad_grantors
    from acl_entries ae
    where not pg_has_role(current_user, ae.grantor_name, 'SET');

    if v_bad_grantors is not null then
      raise exception 'ABORTED (zero changes made): current_user "%" lacks superuser or SET role membership to revoke ACLs issued by grantor(s) on: %. Run as object owner / grantor-eligible role.', current_user, v_bad_grantors;
    end if;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- SECTION 0B: SCHEMA `public` CREATE HARDENING
-- ----------------------------------------------------------------------------
revoke create on schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
grant all on schema public to postgres;

-- ----------------------------------------------------------------------------
-- SECTION 1: EXPLICIT COLUMN-LEVEL & TABLE-LEVEL CLEANUP ACROSS ALL 49 TABLES
-- ----------------------------------------------------------------------------
do $$
declare
  v_tbl text;
  v_cols text;
  v_residual_attacl text;
  c_all_49 constant text[] := array[
    'profiles','bookings','coupons','coupon_redemptions',
    'treks','gallery_images','nearby_places','testimonials','homepage_settings',
    'batches','park_info','park_trails','park_wildlife','announcements',
    'social_links','terms_documents','trek_guidelines','trip_categories',
    'planning_requests','contact_messages','cookie_consent_logs',
    'user_legal_acceptances','user_marketing_preferences','marketing_suppression_list',
    'guardian_consents','privacy_requests','compliance_settings',
    'site_settings','destinations','trek_pricing','trek_images',
    'trek_itinerary_days','faqs','homepage_sections','promotional_banners',
    'admin_role_assignments','visual_pages','content_revisions','publish_requests',
    'site_themes','privileged_sessions','security_incidents','email_settings',
    'email_templates','email_delivery_logs','cloud_migration_plans',
    'backup_policies','backup_records','audit_log'
  ];
begin
  foreach v_tbl in array c_all_49 loop
    select string_agg(quote_ident(a.attname), ', ' order by a.attnum)
    into v_cols
    from pg_attribute a
    where a.attrelid = ('public.' || v_tbl)::regclass
      and a.attnum > 0
      and not a.attisdropped;

    if v_cols is not null then
      execute format('revoke all (%s) on table public.%I from public, anon, authenticated', v_cols, v_tbl);
    end if;

    execute format('revoke all on table public.%I from public, anon, authenticated', v_tbl);
    execute format('grant all on table public.%I to postgres, service_role', v_tbl);
  end loop;

  select string_agg(c.relname || '.' || a.attname, ', ')
  into v_residual_attacl
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  cross join lateral aclexplode(coalesce(a.attacl, '{}'::aclitem[])) ex
  where c.relnamespace = 'public'::regnamespace
    and c.relname = any(c_all_49)
    and a.attnum > 0
    and not a.attisdropped
    and (ex.grantee = 0 or pg_get_userbyid(ex.grantee) in ('anon', 'authenticated'));

  if v_residual_attacl is not null then
    raise exception 'Unexpected residual column ACLs remain after cleanup: %', v_residual_attacl;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- SECTION 2: CORE 4 AUDITED TABLES — LEAST-PRIVILEGE GRANTS
-- ----------------------------------------------------------------------------

-- 2A. public.profiles (`anon`: none; `authenticated`: SELECT + 4 self-edit cols)
grant select on table public.profiles to authenticated;
grant update (full_name, phone, date_of_birth, gender) on table public.profiles to authenticated;

-- 2B. public.bookings (`anon`: none — uses submit_booking_with_coupon RPC;
--     `authenticated`: SELECT + operational status/logistics UPDATE cols)
drop policy if exists bookings_anon_insert on public.bookings;
grant select on table public.bookings to authenticated;
grant update (status, payment_status, trek_date, party_size, pickup_location, notes) on table public.bookings to authenticated;

-- 2C. public.coupons (`anon`: none; `authenticated`: SELECT + scoped INSERT/UPDATE excluding usage_count/id/created_at)
grant select on table public.coupons to authenticated;
grant insert (
  code, title, description, discount_type, discount_value,
  min_booking_paise, max_discount_paise, starts_at, expires_at,
  usage_limit, per_user_limit, eligible_categories, eligible_destinations, is_active
) on table public.coupons to authenticated;
grant update (
  title, description, discount_type, discount_value,
  min_booking_paise, max_discount_paise, starts_at, expires_at,
  usage_limit, per_user_limit, eligible_categories, eligible_destinations,
  is_active, updated_at
) on table public.coupons to authenticated;

-- 2D. public.coupon_redemptions (`anon`: none; `authenticated`: SELECT only)
grant select on table public.coupon_redemptions to authenticated;

-- ----------------------------------------------------------------------------
-- SECTION 3: REMAINING 45 ANTHARIKSHA `public` TABLES & SEQUENCES — LEAST-PRIVILEGE
-- ----------------------------------------------------------------------------
do $$
declare
  v_tbl text;

  c_public_cms constant text[] := array[
    'treks', 'gallery_images', 'nearby_places', 'testimonials',
    'homepage_settings', 'batches', 'park_info', 'park_trails',
    'park_wildlife', 'announcements', 'social_links', 'terms_documents',
    'trek_guidelines', 'trip_categories', 'site_settings', 'destinations',
    'trek_pricing', 'trek_images', 'trek_itinerary_days', 'faqs',
    'homepage_sections', 'promotional_banners', 'visual_pages', 'site_themes'
  ];

  c_auth_self_service constant text[] := array[
    'user_legal_acceptances', 'user_marketing_preferences',
    'marketing_suppression_list', 'guardian_consents', 'privacy_requests'
  ];

  c_admin_governance constant text[] := array[
    'compliance_settings', 'admin_role_assignments', 'security_incidents',
    'email_settings', 'email_templates', 'cloud_migration_plans', 'backup_policies'
  ];

  c_auth_append_only constant text[] := array[
    'audit_log', 'content_revisions', 'publish_requests', 'backup_records'
  ];

  c_auth_read_only constant text[] := array[
    'privileged_sessions', 'email_delivery_logs'
  ];
begin
  foreach v_tbl in array c_public_cms loop
    execute format('grant select on table public.%I to anon', v_tbl);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', v_tbl);
  end loop;

  -- Lead submission tables (L5 fix): anon INSERT is column-scoped to exclude id, status, created_at;
  -- authenticated (admins under RLS) retain SELECT, INSERT, UPDATE.
  grant insert (
    category, destination, start_date, end_date, people, budget,
    food_pref, stay_type, transport, activities, special_request,
    full_name, phone, email
  ) on table public.planning_requests to anon;
  grant select, insert, update on table public.planning_requests to authenticated;

  grant insert (
    full_name, phone, email, subject, message
  ) on table public.contact_messages to anon;
  grant select, insert, update on table public.contact_messages to authenticated;

  grant insert on table public.cookie_consent_logs to anon;
  grant select, insert on table public.cookie_consent_logs to authenticated;

  foreach v_tbl in array c_auth_self_service loop
    execute format('grant select, insert, update on table public.%I to authenticated', v_tbl);
  end loop;

  foreach v_tbl in array c_admin_governance loop
    execute format('grant select, insert, update on table public.%I to authenticated', v_tbl);
  end loop;

  foreach v_tbl in array c_auth_append_only loop
    execute format('grant select, insert on table public.%I to authenticated', v_tbl);
  end loop;

  foreach v_tbl in array c_auth_read_only loop
    execute format('grant select on table public.%I to authenticated', v_tbl);
  end loop;
end $$;

-- 3B. Sequences remediation (`public.audit_log_id_seq` — M1 / 8D)
-- Revoke excessive PUBLIC and anon grants; allow authenticated USAGE only (for
-- audit_log BIGSERIAL INSERT under RLS) without SELECT/UPDATE on sequence state.
revoke all on sequence public.audit_log_id_seq from public, anon, authenticated;
grant usage on sequence public.audit_log_id_seq to authenticated;
grant all on sequence public.audit_log_id_seq to postgres, service_role;

-- ----------------------------------------------------------------------------
-- SECTION 4: FUTURE-OBJECT DEFAULT PRIVILEGES (`pg_default_acl` — `r`, `f`, `S`)
-- Both global (`defaclnamespace = 0`) AND schema `public` defaults handled
-- cleanly so future tables, functions, and sequences do not inherit excessive
-- PUBLIC/anon/authenticated grants. Note M2 SOP for postgres global functions.
-- ----------------------------------------------------------------------------

-- 4A. Grantor: postgres — Global + Schema `public` Table Defaults (`r`)
do $$
begin
  if exists (
    select 1 from pg_default_acl
    where defaclrole = 'postgres'::regrole
      and defaclnamespace = 0
      and defaclobjtype = 'r'
  ) then
    execute 'alter default privileges for role postgres revoke all on tables from public, anon, authenticated';
  end if;
end $$;

alter default privileges for role postgres in schema public
  revoke all on tables from public, anon, authenticated;

alter default privileges for role postgres in schema public
  grant all on tables to postgres, service_role;

-- 4B. Grantor: postgres — Global + Schema `public` Function Defaults (`f`)
alter default privileges for role postgres
  revoke execute on functions from public, anon, authenticated;

alter default privileges for role postgres
  grant execute on functions to postgres, service_role;

alter default privileges for role postgres in schema public
  revoke all on functions from public, anon, authenticated;

alter default privileges for role postgres in schema public
  grant execute on functions to postgres, service_role;

-- 4C. Grantor: postgres — Global + Schema `public` Sequence Defaults (`S`) (M1)
do $$
begin
  if exists (
    select 1 from pg_default_acl
    where defaclrole = 'postgres'::regrole
      and defaclnamespace = 0
      and defaclobjtype = 'S'
  ) then
    execute 'alter default privileges for role postgres revoke all on sequences from public, anon, authenticated';
  end if;
end $$;

alter default privileges for role postgres in schema public
  revoke all on sequences from public, anon, authenticated;

alter default privileges for role postgres in schema public
  grant all on sequences to postgres, service_role;

-- 4D. Grantor: supabase_admin (`r`, `f`, `S` when authorized by rolsuper or SET)
do $$
declare
  v_is_super boolean := false;
  v_can_set_supabase_admin boolean := false;
begin
  select rolsuper into v_is_super
  from pg_roles
  where rolname = current_user;

  v_can_set_supabase_admin := pg_has_role(current_user, 'supabase_admin', 'SET');

  if coalesce(v_is_super, false) or coalesce(v_can_set_supabase_admin, false) then
    if exists (
      select 1 from pg_default_acl
      where defaclrole = 'supabase_admin'::regrole and defaclnamespace = 0 and defaclobjtype = 'r'
    ) then
      execute 'alter default privileges for role supabase_admin revoke all on tables from public, anon, authenticated';
    end if;

    execute 'alter default privileges for role supabase_admin in schema public revoke all on tables from public, anon, authenticated';
    execute 'alter default privileges for role supabase_admin in schema public grant all on tables to postgres, service_role';

    execute 'alter default privileges for role supabase_admin revoke execute on functions from public, anon, authenticated';
    execute 'alter default privileges for role supabase_admin grant execute on functions to postgres, service_role';
    execute 'alter default privileges for role supabase_admin in schema public revoke all on functions from public, anon, authenticated';
    execute 'alter default privileges for role supabase_admin in schema public grant execute on functions to postgres, service_role';

    if exists (
      select 1 from pg_default_acl
      where defaclrole = 'supabase_admin'::regrole and defaclnamespace = 0 and defaclobjtype = 'S'
    ) then
      execute 'alter default privileges for role supabase_admin revoke all on sequences from public, anon, authenticated';
    end if;

    execute 'alter default privileges for role supabase_admin in schema public revoke all on sequences from public, anon, authenticated';
    execute 'alter default privileges for role supabase_admin in schema public grant all on sequences to postgres, service_role';

    raise notice 'VERIFIED CHANGE: Global and public-schema table/function/sequence pg_default_acl updated for supabase_admin.';
  else
    raise warning 'PARTIAL FUTURE-OBJECT PROTECTION ONLY — supabase_admin pg_default_acl (tables, functions, sequences) REMAINS UNCHANGED: current_user "%" lacks superuser or SET membership in "supabase_admin". Follow Doc 50 §3.2 manual hardening SOP after creating any object via supabase_admin.', current_user;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- SECTION 5: ALL 17 SECURITY & GUARD FUNCTIONS — `pg_catalog, pg_temp` + GRANTS
-- ----------------------------------------------------------------------------
do $$
declare
  v_sig text;
  c_all_17_sigs constant text[] := array[
    'public.is_admin()',
    'public.has_admin_role(text[])',
    'public.handle_new_user()',
    'public.preview_booking_pricing(text,integer,text,text)',
    'public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)',
    'public.unsubscribe_marketing_email(text,text)',
    'public.export_my_data()',
    'public.fn_apply_revision_payload(text,text,jsonb)',
    'public.approve_publish_request(uuid,text,text)',
    'public.restore_content_revision(uuid)',
    'public.open_privileged_session(text)',
    'public.validate_privileged_session(uuid)',
    'public.revoke_privileged_session(uuid)',
    'public.inspect_database_readiness()',
    'public.fn_profiles_guard()',
    'public.fn_bookings_guard()',
    'public.fn_publish_requests_guard()'
  ];
  c_internal_and_trigger_sigs constant text[] := array[
    'public.handle_new_user()',
    'public.fn_apply_revision_payload(text,text,jsonb)',
    'public.fn_profiles_guard()',
    'public.fn_bookings_guard()',
    'public.fn_publish_requests_guard()'
  ];
begin
  foreach v_sig in array c_all_17_sigs loop
    execute format('alter function %s set search_path = pg_catalog, pg_temp', v_sig);
  end loop;

  foreach v_sig in array c_internal_and_trigger_sigs loop
    execute format('revoke all on function %s from public, anon, authenticated', v_sig);
  end loop;
end $$;

-- Explicit EXECUTE permissions on all 12 application RPCs & helpers
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

revoke all on function public.has_admin_role(text[]) from public, anon;
grant execute on function public.has_admin_role(text[]) to authenticated;

revoke all on function public.preview_booking_pricing(text, integer, text, text) from public;
grant execute on function public.preview_booking_pricing(text, integer, text, text) to anon, authenticated;

revoke all on function public.submit_booking_with_coupon(text, text, text, date, integer, text, text, text, text, uuid) from public;
grant execute on function public.submit_booking_with_coupon(text, text, text, date, integer, text, text, text, text, uuid) to anon, authenticated;

revoke all on function public.unsubscribe_marketing_email(text, text) from public;
grant execute on function public.unsubscribe_marketing_email(text, text) to anon, authenticated;

revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

revoke all on function public.approve_publish_request(uuid, text, text) from public, anon;
grant execute on function public.approve_publish_request(uuid, text, text) to authenticated;

revoke all on function public.restore_content_revision(uuid) from public, anon;
grant execute on function public.restore_content_revision(uuid) to authenticated;

revoke all on function public.open_privileged_session(text) from public, anon;
grant execute on function public.open_privileged_session(text) to authenticated;

revoke all on function public.validate_privileged_session(uuid) from public, anon;
grant execute on function public.validate_privileged_session(uuid) to authenticated;

revoke all on function public.revoke_privileged_session(uuid) from public, anon;
grant execute on function public.revoke_privileged_session(uuid) to authenticated;

revoke all on function public.inspect_database_readiness() from public, anon;
grant execute on function public.inspect_database_readiness() to authenticated;

-- ----------------------------------------------------------------------------
-- SECTION 6: FAIL-CLOSED POSTCONDITION ASSERTIONS INSIDE TRANSACTION (B4)
-- Verifies actual effective privileges & catalog state before COMMIT. Any mismatch
-- rolls back the entire remediation transaction cleanly.
-- ----------------------------------------------------------------------------
do $$
declare
  v_bad text;
  c_all_49 constant text[] := array[
    'profiles','bookings','coupons','coupon_redemptions',
    'treks','gallery_images','nearby_places','testimonials','homepage_settings',
    'batches','park_info','park_trails','park_wildlife','announcements',
    'social_links','terms_documents','trek_guidelines','trip_categories',
    'planning_requests','contact_messages','cookie_consent_logs',
    'user_legal_acceptances','user_marketing_preferences','marketing_suppression_list',
    'guardian_consents','privacy_requests','compliance_settings',
    'site_settings','destinations','trek_pricing','trek_images',
    'trek_itinerary_days','faqs','homepage_sections','promotional_banners',
    'admin_role_assignments','visual_pages','content_revisions','publish_requests',
    'site_themes','privileged_sessions','security_incidents','email_settings',
    'email_templates','email_delivery_logs','cloud_migration_plans',
    'backup_policies','backup_records','audit_log'
  ];
  c_all_17_sigs constant text[] := array[
    'public.is_admin()',
    'public.has_admin_role(text[])',
    'public.handle_new_user()',
    'public.preview_booking_pricing(text,integer,text,text)',
    'public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)',
    'public.unsubscribe_marketing_email(text,text)',
    'public.export_my_data()',
    'public.fn_apply_revision_payload(text,text,jsonb)',
    'public.approve_publish_request(uuid,text,text)',
    'public.restore_content_revision(uuid)',
    'public.open_privileged_session(text)',
    'public.validate_privileged_session(uuid)',
    'public.revoke_privileged_session(uuid)',
    'public.inspect_database_readiness()',
    'public.fn_profiles_guard()',
    'public.fn_bookings_guard()',
    'public.fn_publish_requests_guard()'
  ];
  c_anon_auth_rpcs constant text[] := array[
    'public.is_admin()',
    'public.preview_booking_pricing(text,integer,text,text)',
    'public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)',
    'public.unsubscribe_marketing_email(text,text)'
  ];
  c_auth_only_rpcs constant text[] := array[
    'public.has_admin_role(text[])',
    'public.export_my_data()',
    'public.approve_publish_request(uuid,text,text)',
    'public.restore_content_revision(uuid)',
    'public.open_privileged_session(text)',
    'public.validate_privileged_session(uuid)',
    'public.revoke_privileged_session(uuid)',
    'public.inspect_database_readiness()'
  ];
  c_revoked_funcs constant text[] := array[
    'public.handle_new_user()',
    'public.fn_apply_revision_payload(text,text,jsonb)',
    'public.fn_profiles_guard()',
    'public.fn_bookings_guard()',
    'public.fn_publish_requests_guard()'
  ];
begin
  -- 6.1 Schema public privileges
  if has_schema_privilege('anon', 'public', 'CREATE')
     or has_schema_privilege('authenticated', 'public', 'CREATE')
     or not has_schema_privilege('anon', 'public', 'USAGE')
     or not has_schema_privilege('authenticated', 'public', 'USAGE') then
    raise exception 'POSTCONDITION FAILED: Schema public privilege mismatch for anon/authenticated.';
  end if;

  if exists (
    select 1 from pg_namespace n
    cross join lateral aclexplode(coalesce(n.nspacl, '{}'::aclitem[])) ex
    where n.nspname = 'public' and ex.grantee = 0 and ex.privilege_type = 'CREATE'
  ) then
    raise exception 'POSTCONDITION FAILED: Schema public still grants CREATE to PUBLIC.';
  end if;

  -- 6.2 Zero PUBLIC or dangerous privileges on all 49 tables
  select string_agg(c.relname || ':' || coalesce(nullif(ex.grantee, 0)::text, 'PUBLIC') || ':' || ex.privilege_type, ', ')
  into v_bad
  from pg_class c
  cross join lateral aclexplode(coalesce(c.relacl, '{}'::aclitem[])) ex
  where c.relnamespace = 'public'::regnamespace
    and c.relkind = 'r'
    and c.relname = any(c_all_49)
    and (
      ex.grantee = 0
      or (
        pg_get_userbyid(ex.grantee) in ('anon', 'authenticated')
        and ex.privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN')
      )
    );

  if v_bad is not null then
    raise exception 'POSTCONDITION FAILED: Residual PUBLIC or dangerous table ACL(s): %.', v_bad;
  end if;

  -- 6.3 Core 4 & lead-capture table privilege boundaries
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'bookings' and policyname = 'bookings_anon_insert') then
    raise exception 'POSTCONDITION FAILED: Legacy policy bookings_anon_insert still exists.';
  end if;

  if has_any_column_privilege('anon', 'public.profiles', 'SELECT, INSERT, UPDATE')
     or has_any_column_privilege('anon', 'public.bookings', 'SELECT, INSERT, UPDATE')
     or has_any_column_privilege('anon', 'public.coupons', 'SELECT, INSERT, UPDATE')
     or has_any_column_privilege('anon', 'public.coupon_redemptions', 'SELECT, INSERT, UPDATE') then
    raise exception 'POSTCONDITION FAILED: anon retains unexpected access to profiles/bookings/coupons/coupon_redemptions.';
  end if;

  if has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE')
     or has_column_privilege('authenticated', 'public.profiles', 'account_status', 'UPDATE')
     or not has_column_privilege('authenticated', 'public.profiles', 'full_name', 'UPDATE')
     or has_table_privilege('authenticated', 'public.profiles', 'INSERT')
     or has_table_privilege('authenticated', 'public.profiles', 'DELETE') then
    raise exception 'POSTCONDITION FAILED: public.profiles authenticated ACL mismatch.';
  end if;

  if has_column_privilege('authenticated', 'public.bookings', 'final_amount_paise', 'UPDATE')
     or has_column_privilege('authenticated', 'public.bookings', 'user_id', 'UPDATE')
     or has_table_privilege('authenticated', 'public.bookings', 'INSERT')
     or has_table_privilege('authenticated', 'public.bookings', 'DELETE')
     or not has_column_privilege('authenticated', 'public.bookings', 'status', 'UPDATE') then
    raise exception 'POSTCONDITION FAILED: public.bookings authenticated ACL mismatch.';
  end if;

  if has_column_privilege('authenticated', 'public.coupons', 'usage_count', 'INSERT')
     or has_column_privilege('authenticated', 'public.coupons', 'usage_count', 'UPDATE')
     or not has_column_privilege('authenticated', 'public.coupons', 'code', 'INSERT')
     or not has_column_privilege('authenticated', 'public.coupons', 'is_active', 'UPDATE')
     or has_table_privilege('authenticated', 'public.coupons', 'DELETE') then
    raise exception 'POSTCONDITION FAILED: public.coupons authenticated ACL mismatch.';
  end if;

  if not has_table_privilege('authenticated', 'public.coupon_redemptions', 'SELECT')
     or has_any_column_privilege('authenticated', 'public.coupon_redemptions', 'INSERT, UPDATE, DELETE') then
    raise exception 'POSTCONDITION FAILED: public.coupon_redemptions authenticated ACL mismatch.';
  end if;

  if not has_any_column_privilege('anon', 'public.planning_requests', 'INSERT')
     or has_column_privilege('anon', 'public.planning_requests', 'status', 'INSERT')
     or has_any_column_privilege('anon', 'public.planning_requests', 'SELECT, UPDATE, DELETE')
     or not has_any_column_privilege('anon', 'public.contact_messages', 'INSERT')
     or has_column_privilege('anon', 'public.contact_messages', 'status', 'INSERT')
     or has_any_column_privilege('anon', 'public.contact_messages', 'SELECT, UPDATE, DELETE') then
    raise exception 'POSTCONDITION FAILED: Lead table column-scoped anon INSERT boundary mismatch.';
  end if;

  -- 6.4 Unexpected column ACLs
  select string_agg(c.relname || '.' || a.attname || ':' || (case when ex.grantee = 0 then 'PUBLIC' else pg_get_userbyid(ex.grantee) end), ', ')
  into v_bad
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  cross join lateral aclexplode(coalesce(a.attacl, '{}'::aclitem[])) ex
  where c.relnamespace = 'public'::regnamespace
    and c.relkind = 'r'
    and c.relname = any(c_all_49)
    and a.attnum > 0 and not a.attisdropped
    and (
      ex.grantee = 0
      or (pg_get_userbyid(ex.grantee) = 'anon' and c.relname not in ('planning_requests', 'contact_messages'))
      or (pg_get_userbyid(ex.grantee) = 'authenticated' and c.relname not in ('profiles', 'bookings', 'coupons'))
    );

  if v_bad is not null then
    raise exception 'POSTCONDITION FAILED: Unexpected column ACL(s): %.', v_bad;
  end if;

  -- 6.5 Sequence ACL assertions (`audit_log_id_seq`)
  if has_sequence_privilege('anon', 'public.audit_log_id_seq', 'USAGE')
     or has_sequence_privilege('anon', 'public.audit_log_id_seq', 'SELECT')
     or has_sequence_privilege('anon', 'public.audit_log_id_seq', 'UPDATE')
     or not has_sequence_privilege('authenticated', 'public.audit_log_id_seq', 'USAGE')
     or has_sequence_privilege('authenticated', 'public.audit_log_id_seq', 'SELECT')
     or has_sequence_privilege('authenticated', 'public.audit_log_id_seq', 'UPDATE')
     or exists (
       select 1 from pg_class c
       cross join lateral aclexplode(coalesce(c.relacl, '{}'::aclitem[])) ex
       where c.oid = 'public.audit_log_id_seq'::regclass and ex.grantee = 0
     ) then
    raise exception 'POSTCONDITION FAILED: public.audit_log_id_seq ACL does not match USAGE-for-authenticated / zero-for-anon/PUBLIC.';
  end if;

  -- 6.6 Function search_path & explicit ACL assertions across all 17 functions
  select string_agg(f, ', ')
  into v_bad
  from unnest(c_all_17_sigs) f
  join pg_proc p on p.oid = to_regprocedure(f)::oid
  where p.proacl is null
     or p.proconfig is distinct from array['search_path=pg_catalog, pg_temp']
     or exists (select 1 from aclexplode(p.proacl) ex where ex.grantee = 0);

  if v_bad is not null then
    raise exception 'POSTCONDITION FAILED: Function(s) missing explicit proacl, pinned search_path, or still expose PUBLIC EXECUTE: %.', v_bad;
  end if;

  select string_agg(f, ', ') into v_bad from unnest(c_anon_auth_rpcs) f
  where not has_function_privilege('anon', f, 'EXECUTE') or not has_function_privilege('authenticated', f, 'EXECUTE');
  if v_bad is not null then raise exception 'POSTCONDITION FAILED: anon/auth RPC lost EXECUTE: %.', v_bad; end if;

  select string_agg(f, ', ') into v_bad from unnest(c_auth_only_rpcs) f
  where has_function_privilege('anon', f, 'EXECUTE') or not has_function_privilege('authenticated', f, 'EXECUTE');
  if v_bad is not null then raise exception 'POSTCONDITION FAILED: auth-only RPC ACL mismatch: %.', v_bad; end if;

  select string_agg(f, ', ') into v_bad from unnest(c_revoked_funcs) f
  where has_function_privilege('anon', f, 'EXECUTE') or has_function_privilege('authenticated', f, 'EXECUTE');
  if v_bad is not null then raise exception 'POSTCONDITION FAILED: Internal/trigger function remains callable by anon/authenticated: %.', v_bad; end if;

  -- 6.7 postgres default ACL verification (global f; public schema r/f/S)
  if not exists (
    select 1 from pg_default_acl d
    where d.defaclrole = 'postgres'::regrole and d.defaclnamespace = 0 and d.defaclobjtype = 'f'
      and not exists (
        select 1 from aclexplode(d.defaclacl) ex
        where ex.grantee = 0 or pg_get_userbyid(ex.grantee) in ('anon', 'authenticated')
      )
  ) then
    raise exception 'POSTCONDITION FAILED: postgres global function pg_default_acl not hardened.';
  end if;

  if exists (
    select 1 from pg_default_acl d
    cross join lateral aclexplode(d.defaclacl) ex
    where d.defaclrole = 'postgres'::regrole
      and d.defaclobjtype in ('r', 'f', 'S')
      and d.defaclnamespace in (0, 'public'::regnamespace)
      and (ex.grantee = 0 or pg_get_userbyid(ex.grantee) in ('anon', 'authenticated'))
  ) then
    raise exception 'POSTCONDITION FAILED: postgres pg_default_acl retains PUBLIC/anon/authenticated entry.';
  end if;
end $$;

commit;

-- ----------------------------------------------------------------------------
-- POST-COMMIT SUMMARY CHECK: Run full read-only suite immediately afterward:
--   `supabase/remediation/20261127_staging_privilege_verification.sql`
-- ----------------------------------------------------------------------------
select
  coalesce(r.rolname, 'global/default') as grantor_role,
  case when d.defaclnamespace = 0 then 'GLOBAL (*)' else n.nspname end as scope,
  d.defaclobjtype as object_type,
  d.defaclacl::text as default_acl
from pg_default_acl d
left join pg_roles r on r.oid = d.defaclrole
left join pg_namespace n on n.oid = d.defaclnamespace
where d.defaclobjtype in ('r', 'f', 'S')
  and (d.defaclnamespace = 'public'::regnamespace or d.defaclnamespace = 0)
order by object_type, grantor_role, scope;
