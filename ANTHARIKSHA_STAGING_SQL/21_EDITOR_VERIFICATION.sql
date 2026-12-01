-- ============================================================================
-- CLASSIFICATION : READ-ONLY VERIFICATION — changes nothing (BEGIN..ROLLBACK)
-- SCRIPT         : 21_EDITOR_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : 20_EDITOR_THEMES_SOCIAL_GUIDELINES_MIGRATION.sql committed
-- OUTPUT         : One row per check: check_name | result (PASS / FAIL) | detail
-- ============================================================================

begin read only;

with checks(check_name, ok, detail) as (
  select 'treks preserved (28)', (select count(*) from public.treks) = 28,
         (select count(*) from public.treks)::text
  union all
  select 'at most one active theme', (select count(*) from public.site_themes where is_active) <= 1,
         coalesce((select string_agg(slug, ', ') from public.site_themes where is_active), 'none (Forest Standard default)')
  union all
  select 'single-active unique index', to_regclass('public.site_themes_single_active_idx') is not null, ''
  union all
  select 'no direct write policy on site_themes',
         not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'site_themes' and cmd <> 'SELECT'),
         coalesce((select string_agg(policyname || ':' || cmd, ', ') from pg_policies where schemaname = 'public' and tablename = 'site_themes'), '')
  union all
  select 'public theme policy hides drafts / out-of-window rows',
         exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'site_themes'
                 and policyname = 'site_themes_public_read' and qual like '%scheduled%' and qual like '%ends_at%'), ''
  union all
  select 'site_theme_drafts not readable by anon', not has_table_privilege('anon', 'public.site_theme_drafts', 'SELECT'), ''
  union all
  select 'site_theme_drafts RLS on', (select relrowsecurity from pg_class where oid = 'public.site_theme_drafts'::regclass), ''
  union all
  select 'theme RPCs not callable by anon',
         not has_function_privilege('anon', 'public.admin_activate_site_theme(text,timestamptz)', 'EXECUTE')
         and not has_function_privilege('anon', 'public.admin_schedule_site_theme(text,timestamptz,timestamptz)', 'EXECUTE')
         and not has_function_privilege('anon', 'public.admin_cancel_site_theme_schedule(text)', 'EXECUTE')
         and not has_function_privilege('anon', 'public.admin_rollback_site_theme()', 'EXECUTE'), ''
  union all
  select 'theme RPCs callable by authenticated (checks run inside)',
         has_function_privilege('authenticated', 'public.admin_activate_site_theme(text,timestamptz)', 'EXECUTE')
         and has_function_privilege('authenticated', 'public.admin_rollback_site_theme()', 'EXECUTE'), ''
  union all
  select 'theme RPCs require step-up',
         (select bool_and(pg_get_functiondef(p.oid) like '%_require_admin_step_up()%')
          from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('admin_activate_site_theme', 'admin_schedule_site_theme', 'admin_cancel_site_theme_schedule', 'admin_rollback_site_theme')), ''
  union all
  select 'internal helpers not callable by authenticated',
         not has_function_privilege('authenticated', 'public._validate_theme_payload(jsonb)', 'EXECUTE')
         and not has_function_privilege('authenticated', 'public._theme_publisher_ok()', 'EXECUTE')
         and not has_function_privilege('authenticated', 'public._editor_audit()', 'EXECUTE'), ''
  union all
  select 'site_themes CHECK constraints present',
         (select count(*) from pg_constraint where conrelid = 'public.site_themes'::regclass
          and conname in ('site_themes_window_chk', 'site_themes_schedule_chk', 'site_themes_content_chk', 'site_themes_tokens_chk')) = 4,
         coalesce((select string_agg(conname || case when convalidated then '' else ' (NOT VALID)' end, ', ')
                   from pg_constraint where conrelid = 'public.site_themes'::regclass and conname like 'site_themes_%chk'), '')
  union all
  select 'stored theme CSS has no blocked content',
         not exists (select 1 from public.site_themes where sanitized_css ~* '(<|>|@|url[[:space:]]*\(|expression[[:space:]]*\(|javascript[[:space:]]*:)'), ''
  union all
  select 'no overlapping theme schedules',
         not exists (select 1 from public.site_themes a join public.site_themes b
                     on a.slug < b.slug and a.status = 'scheduled' and b.status = 'scheduled'
                     and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(b.starts_at, b.ends_at, '[)')), ''
  union all
  select 'social_links constraints present',
         (select count(*) from pg_constraint where conrelid = 'public.social_links'::regclass
          and conname in ('social_links_url_safe', 'social_links_platform_chk', 'social_links_text_chk', 'social_links_icon_chk')) = 4,
         coalesce((select string_agg(conname || case when convalidated then '' else ' (NOT VALID)' end, ', ')
                   from pg_constraint where conrelid = 'public.social_links'::regclass and conname like 'social_links_%'), '')
  union all
  select 'no unsafe social link URLs',
         not exists (select 1 from public.social_links where url !~* '^(https://|tel:|mailto:)'),
         coalesce((select string_agg(platform, ', ') from public.social_links where url !~* '^(https://|tel:|mailto:)'), '')
  union all
  select 'social link audit + touch triggers',
         (select count(*) from pg_trigger where tgrelid = 'public.social_links'::regclass
          and tgname in ('trg_social_links_touch', 'trg_social_links_audit')) = 2, ''
  union all
  select 'trek_guideline_sets RLS on', (select relrowsecurity from pg_class where oid = 'public.trek_guideline_sets'::regclass), ''
  union all
  select 'trek_guideline_sets has 8 policies',
         (select count(*) from pg_policies where schemaname = 'public' and tablename = 'trek_guideline_sets') = 8, ''
  union all
  select 'public reads published guideline sets only',
         exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'trek_guideline_sets'
                 and policyname = 'tgs_public_read' and qual like '%published%'), ''
  union all
  select 'one draft + one published per trek (unique)',
         exists (select 1 from pg_constraint where conname = 'trek_guideline_sets_trek_state_key'), ''
  union all
  select 'guideline sets reference real treks',
         not exists (select 1 from public.trek_guideline_sets s left join public.treks t on t.id = s.trek_id where t.id is null), ''
  union all
  select 'general guidelines row intact', exists (select 1 from public.trek_guidelines where id = 1), ''
)
select check_name, case when ok then 'PASS' else 'FAIL' end as result, detail
from checks;

-- Informational: current theme rows and trek guideline sets.
select slug, status, is_active, starts_at, ends_at, activated_at from public.site_themes order by updated_at desc;
select trek_id, state, jsonb_array_length(dos) as dos, jsonb_array_length(donts) as donts, updated_at
from public.trek_guideline_sets order by trek_id, state;

rollback;
