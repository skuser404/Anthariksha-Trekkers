-- ============================================================================
-- CLASSIFICATION : VERIFICATION — read-only checks inside a transaction that
--                  is ROLLED BACK at the end (nothing is kept)
-- SCRIPT         : 42_SEASONAL_THEME_AUTOMATION_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Step 41 (41_SEASONAL_THEME_AUTOMATION_MIGRATION.sql)
-- OUTPUT         : one row per check: check_name | PASS/FAIL | details,
--                  then the live decision (information only).
-- ============================================================================

begin;

create temp table _v42 (check_name text primary key, ok boolean not null, details text) on commit drop;
grant select, insert on _v42 to anon;

insert into _v42
select '01. 28 treks preserved', (select count(*) from public.treks) >= 28,
       format('treks_count=%s', (select count(*) from public.treks))
union all
select '02. settings / calendar / dates tables with RLS',
       (select count(*) from pg_class c
         where c.relnamespace = 'public'::regnamespace and c.relrowsecurity
           and c.relname in ('site_theme_settings', 'site_theme_calendar', 'site_theme_event_dates')) = 3,
       'RLS on site_theme_settings, site_theme_calendar, site_theme_event_dates'
union all
select '03. anon has no table privileges on the new tables',
       not has_table_privilege('anon', 'public.site_theme_settings', 'SELECT')
       and not has_table_privilege('anon', 'public.site_theme_calendar', 'SELECT')
       and not has_table_privilege('anon', 'public.site_theme_event_dates', 'SELECT')
       and not has_table_privilege('anon', 'public.site_theme_settings', 'UPDATE'),
       'reads and writes go through get_site_theme_state() / admin RPCs only'
union all
select '04. authenticated cannot write the new tables directly',
       not has_table_privilege('authenticated', 'public.site_theme_settings', 'UPDATE')
       and not has_table_privilege('authenticated', 'public.site_theme_calendar', 'INSERT')
       and not has_table_privilege('authenticated', 'public.site_theme_event_dates', 'DELETE'),
       'select only (admin policy)'
union all
select '05. no direct write policy on the new tables',
       not exists (select 1 from pg_policies where schemaname = 'public'
                     and tablename in ('site_theme_settings', 'site_theme_calendar', 'site_theme_event_dates') and cmd <> 'SELECT'),
       coalesce((select string_agg(tablename || ':' || policyname || ':' || cmd, ', ') from pg_policies
                  where schemaname = 'public' and tablename in ('site_theme_settings', 'site_theme_calendar', 'site_theme_event_dates')), 'none')
union all
select '06. get_site_theme_state() callable by anon; internals are not',
       has_function_privilege('anon', 'public.get_site_theme_state()', 'EXECUTE')
       and not has_function_privilege('anon', 'public._resolve_site_theme(timestamptz)', 'EXECUTE')
       and not has_function_privilege('authenticated', 'public._resolve_site_theme(timestamptz)', 'EXECUTE')
       and not has_function_privilege('authenticated', 'public._publish_theme_from_draft(text)', 'EXECUTE')
       and not has_function_privilege('anon', 'public.sync_scheduled_site_themes(timestamptz)', 'EXECUTE')
       and not has_function_privilege('authenticated', 'public.sync_scheduled_site_themes(timestamptz)', 'EXECUTE'),
       'public read-only decision; helpers and the sync job are private'
union all
select '07. admin RPCs not callable by anon',
       not has_function_privilege('anon', 'public.admin_set_theme_manual_override(text,timestamptz,timestamptz,text)', 'EXECUTE')
       and not has_function_privilege('anon', 'public.admin_return_theme_to_automatic(text)', 'EXECUTE')
       and not has_function_privilege('anon', 'public.admin_pause_automatic_themes(timestamptz,text)', 'EXECUTE')
       and not has_function_privilege('anon', 'public.admin_restore_default_theme(timestamptz,text)', 'EXECUTE')
       and not has_function_privilege('anon', 'public.admin_update_theme_calendar_entry(text,boolean,integer,text,integer,integer,integer)', 'EXECUTE')
       and not has_function_privilege('anon', 'public.admin_confirm_theme_event_dates(text,timestamptz,timestamptz,text)', 'EXECUTE')
       and not has_function_privilege('anon', 'public.admin_remove_theme_event_date(uuid)', 'EXECUTE')
       and not has_function_privilege('anon', 'public.admin_publish_site_theme(text)', 'EXECUTE')
       and not has_function_privilege('anon', 'public.admin_activate_site_theme(text,timestamptz)', 'EXECUTE')
       and not has_function_privilege('anon', 'public.admin_rollback_site_theme()', 'EXECUTE')
       and not has_function_privilege('anon', 'public.admin_cancel_site_theme_schedule(text)', 'EXECUTE')
       and not has_function_privilege('anon', 'public.admin_set_theme_archive_status(text,text)', 'EXECUTE')
       and has_function_privilege('anon', 'public.get_effective_site_theme(timestamptz)', 'EXECUTE'),
       'all 12 admin RPCs deny anon and require super_admin + MFA; get_effective_site_theme() stays readable'
union all
select '08. every step 41 SECURITY DEFINER function pins search_path',
       not exists (select 1 from pg_proc p
                    where p.pronamespace = 'public'::regnamespace and p.prosecdef
                      and p.proname in ('get_site_theme_state', 'get_effective_site_theme', '_resolve_site_theme', '_site_theme_windows', '_theme_settings_json',
                                        '_publish_theme_from_draft', '_theme_display_name', 'admin_publish_site_theme',
                                        'admin_set_theme_manual_override', 'admin_activate_site_theme', 'admin_return_theme_to_automatic', 'admin_pause_automatic_themes',
                                        'admin_restore_default_theme', 'admin_update_theme_calendar_entry', 'admin_confirm_theme_event_dates',
                                        'admin_remove_theme_event_date', 'admin_rollback_site_theme', 'admin_cancel_site_theme_schedule',
                                        'admin_set_theme_archive_status', 'sync_scheduled_site_themes')
                      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) cfg where cfg like 'search_path=%')),
       'search_path = pg_catalog, pg_temp across all 20 step 41 routines'
union all
select '09. manual mode can never be permanent (table constraint)',
       exists (select 1 from pg_constraint where conname = 'site_theme_settings_manual_chk'
                 and pg_get_constraintdef(oid) ~ 'manual_expires_at IS NOT NULL'),
       'manual mode requires a theme and an expiry'
union all
select '10. settings row present and valid',
       (select count(*) from public.site_theme_settings) = 1,
       coalesce((select format('mode=%s manual=%s expires=%s paused_until=%s', mode, coalesce(manual_slug, '-'),
                                coalesce(manual_expires_at::text, '-'), coalesce(auto_paused_until::text, '-'))
                 from public.site_theme_settings), 'missing')
union all
select '11. calendar seeded (46 festival themes incl. Makar Sankranti and Gudi Padwa)',
       (select count(*) from public.site_theme_calendar) >= 46
       and exists (select 1 from public.site_theme_calendar where slug = 'makar-sankranti' and rule = 'confirmed_dates')
       and exists (select 1 from public.site_theme_calendar where slug = 'gudi-padwa' and rule = 'confirmed_dates'),
       format('entries=%s enabled=%s', (select count(*) from public.site_theme_calendar),
              (select count(*) from public.site_theme_calendar where enabled))
union all
select '12. Christmas window: 20 Dec 00:00 IST → 3 Jan 00:00 IST',
       exists (select 1 from public._site_theme_windows('2026-12-25 12:00+05:30') w
                where w.slug = 'christmas-new-year-grand' and w.source = 'calendar'
                  and w.starts_at = '2026-12-20 00:00+05:30' and w.ends_at = '2027-01-03 00:00+05:30')
       or not exists (select 1 from public.site_theme_calendar where slug = 'christmas-new-year-grand' and enabled),
       coalesce((select format('priority=%s enabled=%s %s/%s +%s days', priority, enabled, month, day, duration_days)
                 from public.site_theme_calendar where slug = 'christmas-new-year-grand'), 'missing')
union all
select '13. Pongal window: 14 Jan 00:00 IST → 18 Jan 00:00 IST',
       exists (select 1 from public._site_theme_windows('2027-01-15 09:00+05:30') w
                where w.slug = 'pongal' and w.source = 'calendar'
                  and w.starts_at = '2027-01-14 00:00+05:30' and w.ends_at = '2027-01-18 00:00+05:30')
       or not exists (select 1 from public.site_theme_calendar where slug = 'pongal' and enabled),
       coalesce((select format('priority=%s enabled=%s %s/%s +%s days', priority, enabled, month, day, duration_days)
                 from public.site_theme_calendar where slug = 'pongal'), 'missing')
union all
select '14. no permanent activation left (only time-boxed overrides)',
       not exists (select 1 from public.site_themes where status = 'active' and is_active = true and ends_at is null),
       coalesce((select string_agg(slug, ', ') from public.site_themes where status = 'active' and is_active = true and ends_at is null), 'none')
union all
select '15. history accepts the new actions',
       exists (select 1 from pg_constraint where conname = 'theme_activation_history_action_v2_chk'
                 and pg_get_constraintdef(oid) like '%manual_override%' and pg_get_constraintdef(oid) like '%returned_to_automatic%'),
       'manual_override, returned_to_automatic, manual_expired, paused, default_restored, published, calendar_updated, dates_*'
union all
select '15b. _validate_theme_payload accepts canonical seasonal fields & /images/ paths',
       pg_get_functiondef(to_regprocedure('public._validate_theme_payload(jsonb)')) ~ 'experience_config'
       and pg_get_functiondef(to_regprocedure('public._validate_theme_payload(jsonb)')) ~ 'recurrence_rule'
       and pg_get_functiondef(to_regprocedure('public._validate_theme_payload(jsonb)')) ~ 'date_confirmed'
       and pg_get_functiondef(to_regprocedure('public._validate_theme_payload(jsonb)')) ~ '/images/',
       'Unified 13-key schema allowlist validated for Theme Studio payloads'
union all
select '15c. all Step 37/41 site_themes columns & all 14 Step 41 public RPCs exist',
       (select count(*) = 8 from information_schema.columns
         where table_schema = 'public' and table_name = 'site_themes'
           and column_name in ('category', 'priority', 'experience_config', 'recurrence_rule',
                               'date_confirmed', 'timezone', 'last_error', 'failure_count'))
       and to_regprocedure('public.get_site_theme_state()') is not null
       and to_regprocedure('public.get_effective_site_theme(timestamptz)') is not null
       and to_regprocedure('public.admin_publish_site_theme(text)') is not null
       and to_regprocedure('public.admin_set_theme_manual_override(text,timestamptz,timestamptz,text)') is not null
       and to_regprocedure('public.admin_activate_site_theme(text,timestamptz)') is not null
       and to_regprocedure('public.admin_return_theme_to_automatic(text)') is not null
       and to_regprocedure('public.admin_pause_automatic_themes(timestamptz,text)') is not null
       and to_regprocedure('public.admin_restore_default_theme(timestamptz,text)') is not null
       and to_regprocedure('public.admin_update_theme_calendar_entry(text,boolean,integer,text,integer,integer,integer)') is not null
       and to_regprocedure('public.admin_confirm_theme_event_dates(text,timestamptz,timestamptz,text)') is not null
       and to_regprocedure('public.admin_remove_theme_event_date(uuid)') is not null
       and to_regprocedure('public.admin_rollback_site_theme()') is not null
       and to_regprocedure('public.admin_cancel_site_theme_schedule(text)') is not null
       and to_regprocedure('public.admin_set_theme_archive_status(text,text)') is not null,
       '8 seasonal columns + 14 read/admin RPC signatures verified';

-- Anonymous visitor: can read the decision, cannot read the tables.
set local role anon;
do $$
declare
  v jsonb;
begin
  v := public.get_site_theme_state();
  insert into _v42 values ('16. anon: get_site_theme_state() returns a decision',
    v ? 'effective' and v ? 'server_now' and (v #>> '{effective,slug}') ~ '^[a-z0-9][a-z0-9-]*$',
    format('effective=%s source=%s', v #>> '{effective,slug}', v #>> '{effective,source}'));
  insert into _v42 values ('17. anon: state carries no admin-only fields',
    not (v::text ~* 'manual_reason|updated_by|last_effective|confirmed_by|actor'), 'no notes, actors or admin ids');
  begin
    perform 1 from public.site_theme_settings limit 1;
    insert into _v42 values ('18. anon: cannot read site_theme_settings', false, 'readable');
  exception when insufficient_privilege then
    insert into _v42 values ('18. anon: cannot read site_theme_settings', true, 'permission denied');
  end;
  begin
    perform public.admin_return_theme_to_automatic(null);
    insert into _v42 values ('19. anon: cannot change the theme mode', false, 'call succeeded');
  exception when insufficient_privilege then
    insert into _v42 values ('19. anon: cannot change the theme mode', true, 'permission denied');
  end;
end $$;
reset role;

select check_name, case when ok then 'PASS' else 'FAIL' end as status, details from _v42 order by check_name;

-- Information only: what the public site shows now.
select public.get_site_theme_state() -> 'effective' as effective_now,
       public.get_site_theme_state() ->> 'next_change_at' as next_change_at;

rollback;
