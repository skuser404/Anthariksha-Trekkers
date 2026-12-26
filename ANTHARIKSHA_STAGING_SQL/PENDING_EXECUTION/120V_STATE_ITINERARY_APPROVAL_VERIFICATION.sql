-- =============================================================================
-- 120V — State Tourism Itinerary Approval Workflow Verification (READ-ONLY)
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- =============================================================================

-- 1. Confirm column itinerary_status exists on public.itineraries with default 'tentative'
select
  'itineraries.itinerary_status column' as check_name,
  c.data_type,
  c.is_nullable,
  c.column_default,
  (c.data_type = 'text' and c.is_nullable = 'NO' and c.column_default like '%tentative%') as ok
from information_schema.columns c
where c.table_schema = 'public'
  and c.table_name = 'itineraries'
  and c.column_name = 'itinerary_status';

-- 2. Confirm CHECK constraint itineraries_itinerary_status_chk
select
  'itineraries_itinerary_status_chk constraint' as check_name,
  pg_get_constraintdef(con.oid) as definition,
  (con.oid is not null) as ok
from pg_constraint con
where con.conname = 'itineraries_itinerary_status_chk'
  and con.conrelid = to_regclass('public.itineraries');

-- 3. Confirm distribution (existing rows must NOT have been auto-approved)
select
  'itinerary_status distribution' as check_name,
  coalesce(itinerary_status, '<null>') as itinerary_status,
  publication_status,
  count(*) as row_count
from public.itineraries
group by 2, 3
order by 2, 3;

-- 4. Confirm RPC security definer, locked search_path, and strict grants
select
  'admin_set_state_itinerary_status security & grants' as check_name,
  p.prosecdef as security_definer,
  p.proconfig as config,
  has_function_privilege('anon', 'public.admin_set_state_itinerary_status(text,text,text)', 'EXECUTE') as anon_exec,
  has_function_privilege('authenticated', 'public.admin_set_state_itinerary_status(text,text,text)', 'EXECUTE') as auth_exec,
  (
    p.prosecdef = true
    and array_to_string(coalesce(p.proconfig, array[]::text[]), ',') like '%search_path=pg_catalog, pg_temp%'
    and not has_function_privilege('anon', 'public.admin_set_state_itinerary_status(text,text,text)', 'EXECUTE')
    and has_function_privilege('authenticated', 'public.admin_set_state_itinerary_status(text,text,text)', 'EXECUTE')
  ) as ok
from pg_proc p
where p.oid = to_regprocedure('public.admin_set_state_itinerary_status(text,text,text)');

-- 5. Confirm zero direct anon write access on public.itineraries
select
  'itineraries anon write blocked' as check_name,
  (
    not has_table_privilege('anon', 'public.itineraries', 'INSERT')
    and not has_table_privilege('anon', 'public.itineraries', 'UPDATE')
    and not has_table_privilege('anon', 'public.itineraries', 'DELETE')
  ) as ok;
