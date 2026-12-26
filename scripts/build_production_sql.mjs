#!/usr/bin/env node
/**
 * Builds the PRODUCTION admin-recovery SQL package (ANTHARIKSHA_PRODUCTION_SQL/)
 * from the reviewed staging migrations. Nothing here connects to a database.
 *
 *   node scripts/build_production_sql.mjs           write the package
 *   node scripts/build_production_sql.mjs --check   fail if the files on disk are stale
 *
 * Each migration body is copied from its reviewed source. Only these changes
 * are made: the source's own BEGIN/COMMIT lines are removed (the production
 * wrapper owns the transaction) and its "TARGET: STAGING ONLY" header lines
 * are relabelled. Step 09 is adapted (see adaptStep09) because the staging
 * version rewrites schema-wide defaults and aborts on another application's
 * objects. The wrapper adds, inside the same transaction:
 *   - a production gate (the shared production database's fingerprint, ordered
 *     steps through a ledger in public.audit_log, refusal to run twice);
 *   - a fingerprint of every object that does NOT belong to Anthariksha (the
 *     other application in the same project) that must be identical at the end;
 *   - data preservation checks (trek ids unchanged, no row counts decrease);
 *   - for steps that ran after step 09 on staging, staging-equivalent default
 *     privileges for objects created by the step, restored before COMMIT.
 * Any failed check raises, so PostgreSQL rolls the whole step back.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'ANTHARIKSHA_PRODUCTION_SQL');
const OBJ = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'production_sql_objects.json'), 'utf8'));
const PKG = '2026-12-01.p1';
const PROD_REF = 'nyeuhreixmpajemmhhwb';
const STAGING_REF = 'uygidabjpzbcmmgwnrku';
const PREFIX = 'PRODUCTION_ADMIN_RECOVERY_';
const LEDGER_ACTION = 'production_migration_step_applied';
const LEDGER_ENTITY = 'anthariksha_production_package';
// Objects of the unrelated application that shares the production project
// (docs/enterprise/16 §1.3, confirmed by a read-only probe on 2026-12-01).
const CLINICAL = ['attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
  'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'];

const sqlArr = (xs) => `array[${xs.map((x) => `'${String(x).replace(/'/g, "''")}'`).join(', ')}]::text[]`;
const ANTH_RELS = sqlArr(Object.keys(OBJ.relations));
const ANTH_FUNCS = sqlArr(Object.keys(OBJ.functions));
const ANTH_STORAGE_POLICIES = sqlArr(OBJ.storage_policies);
const ANTH_BUCKETS = sqlArr(OBJ.buckets);
const ANTH_PLATFORM_TRIGGERS = sqlArr(OBJ.platform_triggers.map((t) => t.split('.').pop()));
const CLINICAL_ARR = sqlArr(CLINICAL);

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const sha256 = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

function replaceOnce(text, find, repl, what) {
  const i = text.indexOf(find);
  if (i < 0 || text.indexOf(find, i + 1) >= 0) throw new Error(`${what}: anchor not found exactly once`);
  return text.slice(0, i) + repl + text.slice(i + find.length);
}

function cutBetween(text, startAnchor, endAnchor, repl, what) {
  const a = text.indexOf(startAnchor);
  const b = text.indexOf(endAnchor, a + 1);
  if (a < 0 || b < 0 || text.indexOf(startAnchor, a + 1) >= 0) throw new Error(`${what}: anchors not found exactly once`);
  return text.slice(0, a) + repl + text.slice(b);
}

/** Removes the source's single top-level BEGIN;/COMMIT; and relabels staging header lines. */
function stripTransaction(body, rel, expectTxn) {
  const lines = body.split('\n');
  const b = lines.filter((l) => /^begin;\s*$/i.test(l)).length;
  const c = lines.filter((l) => /^commit;\s*$/i.test(l)).length;
  if (expectTxn && (b !== 1 || c !== 1)) throw new Error(`${rel}: expected exactly one BEGIN; and one COMMIT; (found ${b}/${c})`);
  if (!expectTxn && (b !== 0 || c !== 0)) throw new Error(`${rel}: expected no transaction lines`);
  let afterCommit = [];
  let mainLines = lines;
  if (expectTxn) {
    const ci = lines.findIndex((l) => /^commit;\s*$/i.test(l));
    mainLines = lines.slice(0, ci).filter((l) => !/^begin;\s*$/i.test(l));
    afterCommit = lines.slice(ci + 1);
  }
  const relabel = (l) => l
    .replace(/^-- TARGET\s+: Anthariksha Trekkers STAGING ONLY \(uygidabjpzbcmmgwnrku\)$/, '-- [source header] written for staging; this production copy runs only behind the PRODUCTION GATE above')
    .replace(/^-- NEVER RUN ON\s+: Production \(nyeuhreixmpajemmhhwb\)$/, '-- [source header] the staging copy of this file must still never be run on production');
  return { main: mainLines.map(relabel).join('\n'), after: afterCommit.join('\n') };
}

/** Production adaptation of staging step 09 (least privilege) — Anthariksha objects only. */
function adaptStep09(src) {
  let s = src;
  // 1+2. The staging preflight aborts on ANY extra function/sequence in public. Production's
  //      public schema also holds another application's objects, which this package never touches.
  s = cutBetween(s,
    "  select string_agg('public.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', ', ' order by p.proname)\n  into v_extra_funcs",
    '  select prosrc into v_is_admin_src',
    '  -- [production] staging-only "unexpected function in public" check removed: another application owns functions here.\n\n',
    'step09 extra functions check');
  s = cutBetween(s,
    "  select string_agg(c.relname, ', ' order by c.relname) into v_extra_seqs",
    '  select string_agg(t, \', \' order by t) into v_no_rls',
    '  -- [production] staging-only "unexpected sequence in public" check removed: another application owns sequences here.\n\n',
    'step09 extra sequences check');
  // 3. Schema-wide CREATE hardening affects every application in the schema: not applied here
  //    (reported by the inventory instead).
  s = replaceOnce(s,
    'revoke create on schema public from public, anon, authenticated;\ngrant usage on schema public to anon, authenticated, service_role;\ngrant all on schema public to postgres;\n',
    '-- [production] schema-wide statements removed: they would change privileges for every application in this schema.\n',
    'step09 section 0C');
  // 4. Permanent default-privilege changes would change every future table/function of the other
  //    application. Production applies staging-equivalent defaults only inside each later step.
  s = cutBetween(s,
    '-- ----------------------------------------------------------------------------\n-- SECTION 4: FUTURE-OBJECT DEFAULT PRIVILEGES',
    '-- ----------------------------------------------------------------------------\n-- SECTION 5:',
    '-- [production] SECTION 4 (permanent default privileges) removed. Later production steps apply\n-- staging-equivalent default privileges only for the duration of their own transaction.\n\n',
    'step09 section 4');
  // 5. Postconditions about schema-wide state that this production step deliberately does not change.
  s = cutBetween(s,
    "  if has_schema_privilege('anon', 'public', 'CREATE')",
    "  select string_agg(c.relname || ':' || coalesce(nullif(ex.grantee, 0)::text, 'PUBLIC') || ':' || ex.privilege_type, ', ')",
    '  -- [production] schema-wide CREATE postconditions removed (schema ACL is not changed by this step).\n\n',
    'step09 schema postconditions');
  s = cutBetween(s,
    '  if exists (\n    select 1 from pg_default_acl d cross join lateral aclexplode(d.defaclacl) ex',
    'end $$;\n\ncommit;',
    '  -- [production] pg_default_acl postcondition removed (defaults are restored unchanged by the wrapper).\n',
    'step09 default ACL postcondition');
  return s;
}

/** Rows describing every object that is NOT Anthariksha's. Must be identical before and after a step. */
const FOREIGN_FINGERPRINT = `
  select 'rel'::text as k, c.relname::text as n,
         c.relkind::text || '|owner=' || pg_get_userbyid(c.relowner) || '|rls=' || c.relrowsecurity || '|force=' || c.relforcerowsecurity
         || '|acl=' || coalesce((select string_agg(e.grantee::regrole::text || ':' || e.privilege_type || ':' || e.is_grantable, ',' order by 1)
                                 from aclexplode(c.relacl) e), '<default>') as d
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f')
    and c.relname <> all(${ANTH_RELS})
  union all
  select 'col', c.relname || '.' || a.attname,
         format_type(a.atttypid, a.atttypmod) || '|nn=' || a.attnotnull || '|def=' || coalesce(pg_get_expr(ad.adbin, ad.adrelid), '')
         || '|acl=' || coalesce((select string_agg(e.grantee::regrole::text || ':' || e.privilege_type, ',' order by 1) from aclexplode(a.attacl) e), '')
  from pg_attribute a join pg_class c on c.oid = a.attrelid
  left join pg_attrdef ad on ad.adrelid = a.attrelid and ad.adnum = a.attnum
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
    and c.relname <> all(${ANTH_RELS}) and a.attnum > 0 and not a.attisdropped
  union all
  select 'con', c.relname || '.' || k.conname, pg_get_constraintdef(k.oid)
  from pg_constraint k join pg_class c on c.oid = k.conrelid
  where c.relnamespace = 'public'::regnamespace and c.relname <> all(${ANTH_RELS})
  union all
  select 'pol', p.tablename || '.' || p.policyname, p.cmd || '|' || array_to_string(p.roles, ',') || '|' || p.permissive
         || '|q=' || coalesce(p.qual, '') || '|c=' || coalesce(p.with_check, '')
  from pg_policies p
  where p.schemaname = 'public' and p.tablename <> all(${ANTH_RELS})
  union all
  select 'trg', c.relname || '.' || t.tgname, t.tgfoid::regprocedure::text || '|type=' || t.tgtype || '|en=' || t.tgenabled::text
  from pg_trigger t join pg_class c on c.oid = t.tgrelid
  where not t.tgisinternal and c.relnamespace = 'public'::regnamespace and c.relname <> all(${ANTH_RELS})
  union all
  select 'fn', p.oid::regprocedure::text,
         md5(p.prosrc) || '|owner=' || pg_get_userbyid(p.proowner) || '|secdef=' || p.prosecdef
         || '|cfg=' || coalesce(array_to_string(p.proconfig, ';'), '')
         || '|acl=' || coalesce((select string_agg(e.grantee::regrole::text || ':' || e.privilege_type, ',' order by 1) from aclexplode(p.proacl) e), '<default>')
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.proname <> all(${ANTH_FUNCS})
    and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  union all
  select 'platform_trg', c.oid::regclass::text || '.' || t.tgname, t.tgfoid::regprocedure::text || '|en=' || t.tgenabled::text
  from pg_trigger t join pg_class c on c.oid = t.tgrelid
  where not t.tgisinternal and c.relnamespace in (select oid from pg_namespace where nspname in ('auth', 'storage'))
    and t.tgname <> all(${ANTH_PLATFORM_TRIGGERS})
  union all
  select 'storage_pol', p.tablename || '.' || p.policyname, p.cmd || '|' || array_to_string(p.roles, ',') || '|q=' || coalesce(p.qual, '') || '|c=' || coalesce(p.with_check, '')
  from pg_policies p
  where p.schemaname = 'storage' and p.policyname <> all(${ANTH_STORAGE_POLICIES})
  union all
  select 'nsp', n.nspname, pg_get_userbyid(n.nspowner) || '|' || coalesce((select string_agg(e.grantee::regrole::text || ':' || e.privilege_type, ',' order by 1) from aclexplode(n.nspacl) e), '<default>')
  from pg_namespace n where n.nspname = 'public'
  union all
  select 'ext', e.extname, e.extversion || '|' || e.extnamespace::regnamespace::text from pg_extension e
  union all
  select 'defacl', pg_get_userbyid(d.defaclrole) || '/' || coalesce(nullif(d.defaclnamespace, 0)::regnamespace::text, 'GLOBAL') || '/' || d.defaclobjtype::text,
         coalesce((select string_agg(e.grantee::regrole::text || ':' || e.privilege_type || ':' || e.is_grantable, ',' order by 1) from aclexplode(d.defaclacl) e), '')
  from pg_default_acl d`;

// aclexplode reports PUBLIC as grantee 0; 0::regrole prints '-'.

const BUCKET_FINGERPRINT = `
  select 'bucket'::text as k, b.id::text as n, coalesce(b.public::text, '') || '|' || coalesce(b.file_size_limit::text, '') || '|' || coalesce(array_to_string(b.allowed_mime_types, ','), '') as d
  from storage.buckets b where b.id <> all(${ANTH_BUCKETS})`;

const DEFACL_ITEMS = `
  select d.defaclnamespace::oid as ns, d.defaclobjtype::text as objtype, e.grantee::oid as grantee, e.privilege_type::text as priv, e.is_grantable as grantable
  from pg_default_acl d cross join lateral aclexplode(d.defaclacl) e
  where d.defaclrole = 'postgres'::regrole and d.defaclnamespace = 'public'::regnamespace and d.defaclobjtype in ('r', 'S', 'f')
  union all
  select 0::oid, 'f', e.grantee::oid, e.privilege_type::text, e.is_grantable
  from aclexplode(coalesce((select d.defaclacl from pg_default_acl d
                            where d.defaclrole = 'postgres'::regrole and d.defaclnamespace = 0 and d.defaclobjtype = 'f'),
                           acldefault('f', 'postgres'::regrole))) e`;

function gate(step) {
  const prevCheck = step.prev
    ? `  if not exists (select 1 from public.audit_log where action = '${LEDGER_ACTION}' and entity = '${LEDGER_ENTITY}' and entity_id = '${step.prev}') then
    raise exception 'PRODUCTION GATE (zero changes): step ${step.prev} has not been applied. Run the package files in order.';
  end if;`
    : `  if exists (select 1 from public.audit_log where action = '${LEDGER_ACTION}' and entity = '${LEDGER_ENTITY}') then
    raise exception 'PRODUCTION GATE (zero changes): package steps are already recorded. P01 runs only once, first.';
  end if;`;
  const req = (step.requireRel || []).length
    ? `  select string_agg(t, ', ') into v_missing from unnest(${sqlArr(step.requireRel)}) t where to_regclass(t) is null;
  if v_missing is not null then
    raise exception 'PRODUCTION GATE (zero changes): required object(s) missing: %. Review the inventory (file 00).', v_missing;
  end if;`
    : '';
  const absent = (step.absent || []).map((a) => {
    const test = a.endsWith(')') ? `to_regprocedure('${a}') is not null` : `to_regclass('${a}') is not null`;
    return `  if ${test} then
    raise exception 'PRODUCTION GATE (zero changes): % already exists, so this step appears to be applied already. Do not re-run it.', '${a}';
  end if;`;
  }).join('\n');
  return `do $anth_prod_gate$
declare
  v_missing text;
begin
  -- 1. This must be the shared PRODUCTION database (${PROD_REF}). Staging has none of these tables.
  select string_agg(t, ', ') into v_missing from unnest(${CLINICAL_ARR}) t where to_regclass('public.' || t) is null;
  if v_missing is not null then
    raise exception 'PRODUCTION GATE (zero changes): this is not the production database (expected table(s) missing: %). Production files never run on staging.', v_missing;
  end if;
  if to_regclass('public.audit_log') is null or to_regclass('public.treks') is null then
    raise exception 'PRODUCTION GATE (zero changes): public.audit_log / public.treks missing.';
  end if;
  if current_user <> 'postgres' then
    raise exception 'PRODUCTION GATE (zero changes): run this from the Supabase SQL editor as postgres (current_user is %).', current_user;
  end if;
  -- 2. Ordering and run-once.
${prevCheck}
  if exists (select 1 from public.audit_log where action = '${LEDGER_ACTION}' and entity = '${LEDGER_ENTITY}' and entity_id = '${step.id}') then
    raise exception 'PRODUCTION GATE (zero changes): step ${step.id} is already recorded as applied. Do not re-run it.';
  end if;
${req}
${absent}
  raise notice 'PRODUCTION GATE PASSED for ${step.id} (package ${PKG}).';
end $anth_prod_gate$;`;
}

function snapshotBefore(step) {
  return `-- ── PRODUCTION SNAPSHOT (temporary, dropped at COMMIT) ─────────────────────────
drop table if exists pg_temp._anth_foreign_before, pg_temp._anth_trek_ids_before, pg_temp._anth_counts_before, pg_temp._anth_defacl_before;
create temp table _anth_foreign_before on commit drop as
${FOREIGN_FINGERPRINT}
  union all
${BUCKET_FINGERPRINT};
create temp table _anth_trek_ids_before on commit drop as select id::text as id from public.treks;
create temp table _anth_counts_before (tbl text primary key, n bigint not null) on commit drop;
create temp table _anth_defacl_before on commit drop as
${DEFACL_ITEMS};
do $anth_prod_counts$
declare
  v_t text;
  v_n bigint;
begin
  foreach v_t in array ${ANTH_RELS} loop
    if exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relname = v_t and relkind in ('r', 'p')) then
      execute format('select count(*) from public.%I', v_t) into v_n;
      insert into _anth_counts_before values (v_t, v_n);
    end if;
  end loop;
end $anth_prod_counts$;
${step.tighten ? `
-- ── STAGING-EQUIVALENT DEFAULT PRIVILEGES (this transaction only) ─────────────
-- On staging, step 09 had already removed default grants to PUBLIC/anon/authenticated
-- before this step ran. Production keeps its Supabase defaults (they also apply to the
-- other application), so the same defaults are applied here and restored before COMMIT.
alter default privileges for role postgres in schema public revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from public, anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public, anon, authenticated;
alter default privileges for role postgres grant execute on functions to service_role;
` : ''}`;
}

function postChecks(step) {
  return `${step.tighten ? `
-- ── RESTORE DEFAULT PRIVILEGES EXACTLY ────────────────────────────────────────
do $anth_defacl_restore$
declare
  r record;
  v_scope text;
  v_obj text;
  v_who text;
begin
  for r in (select * from _anth_defacl_before except select * from (${DEFACL_ITEMS}) cur) loop
    v_scope := case when r.ns = 0 then '' else ' in schema public' end;
    v_obj := case r.objtype when 'r' then 'tables' when 'S' then 'sequences' else 'functions' end;
    v_who := case when r.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(r.grantee)) end;
    execute format('alter default privileges for role postgres%s grant %s on %s to %s%s', v_scope, r.priv, v_obj, v_who,
                   case when r.grantable then ' with grant option' else '' end);
  end loop;
  for r in (select * from (${DEFACL_ITEMS}) cur except select * from _anth_defacl_before) loop
    v_scope := case when r.ns = 0 then '' else ' in schema public' end;
    v_obj := case r.objtype when 'r' then 'tables' when 'S' then 'sequences' else 'functions' end;
    v_who := case when r.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(r.grantee)) end;
    execute format('alter default privileges for role postgres%s revoke %s on %s from %s', v_scope, r.priv, v_obj, v_who);
  end loop;
end $anth_defacl_restore$;
` : ''}
-- ── PRODUCTION POSTCONDITIONS (any failure rolls this whole step back) ────────
do $anth_prod_post$
declare
  v_diff text;
  v_lost bigint;
  v_added bigint;
begin
  -- Default privileges are exactly as before this step.
  select string_agg(format('%s/%s/%s/%s', ns, objtype, grantee, priv), ', ') into v_diff from (
    (select * from _anth_defacl_before except select * from (${DEFACL_ITEMS}) a)
    union all
    (select * from (${DEFACL_ITEMS}) b except select * from _anth_defacl_before)) x;
  if v_diff is not null then
    raise exception 'PRODUCTION POSTCONDITION FAILED: default privileges changed: %', v_diff;
  end if;

  -- Nothing that belongs to another application changed.
  create temp table _anth_foreign_after on commit drop as
${FOREIGN_FINGERPRINT}
    union all
${BUCKET_FINGERPRINT};
  select string_agg(k || ':' || n, ', ') into v_diff from (
    (select k, n, d from _anth_foreign_before except select k, n, d from _anth_foreign_after)
    union
    (select k, n, d from _anth_foreign_after except select k, n, d from _anth_foreign_before)
    limit 20) x;
  if v_diff is not null then
    raise exception 'PRODUCTION POSTCONDITION FAILED: objects outside Anthariksha changed: %', v_diff;
  end if;

  -- Every trek record is preserved (same ids, none added or removed).
  select count(*) into v_lost from (select id from _anth_trek_ids_before except select id::text from public.treks) x;
  select count(*) into v_added from (select id::text from public.treks except select id from _anth_trek_ids_before) x;
  if v_lost <> 0 or v_added <> 0 then
    raise exception 'PRODUCTION POSTCONDITION FAILED: trek records changed (removed=%, added=%).', v_lost, v_added;
  end if;

  -- No existing Anthariksha table lost rows.
  select string_agg(b.tbl || ' ' || b.n || '->' || coalesce(a.n::text, 'missing'), ', ') into v_diff
  from _anth_counts_before b
  left join lateral (
    select (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', b.tbl), false, true, '')))[1]::text::bigint as n
    where to_regclass('public.' || quote_ident(b.tbl)) is not null
  ) a on true
  where a.n is null or a.n < b.n;
  if v_diff is not null then
    raise exception 'PRODUCTION POSTCONDITION FAILED: rows lost in: %', v_diff;
  end if;

  insert into public.audit_log (action, entity, entity_id, meta)
  values ('${LEDGER_ACTION}', '${LEDGER_ENTITY}', '${step.id}',
          jsonb_build_object('package', '${PKG}', 'file', '${step.file}', 'source', '${step.src}',
                             'source_sha256', '${step.srcSha}', 'db_role', session_user, 'treks', (select count(*) from public.treks)));
  raise notice 'PRODUCTION_${step.id}_COMMITTED (treks preserved=%, objects outside Anthariksha unchanged, default privileges unchanged).',
    (select count(*) from public.treks);
end $anth_prod_post$;`;
}

function header({ cls, file, title, src, srcSha, requires, notes = [] }) {
  return `-- ============================================================================
-- CLASSIFICATION : ${cls}
-- SCRIPT         : ${file}
-- PURPOSE        : ${title}
-- TARGET         : Anthariksha Trekkers PRODUCTION ONLY (${PROD_REF})
-- NEVER RUN ON   : Staging (${STAGING_REF}); the production gate refuses it there
-- STATUS         : DRAFT — NOT APPROVED. Run only after the owner has reviewed the
--                  output of ${PREFIX}00_READ_ONLY_INVENTORY.sql and approved this
--                  file in writing. One file per SQL editor run.
-- PACKAGE        : ${PKG} — generated by scripts/build_production_sql.mjs (do not hand-edit)
${src ? `-- SOURCE         : ${src}\n-- SOURCE SHA-256 : ${srcSha}\n` : ''}${requires ? `-- REQUIRES       : ${requires}\n` : ''}${notes.map((n) => `-- NOTE           : ${n}`).join('\n')}${notes.length ? '\n' : ''}-- ============================================================================
`;
}

const S = 'ANTHARIKSHA_STAGING_SQL/';
const MIGRATIONS = [
  { id: 'P01', name: 'STAGE3_CUSTOMERS_BOOKINGS_COUPONS', src: 'supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql', txn: false,
    title: 'Stage 3: customer profiles, booking ownership, coupons, server-side pricing RPCs',
    requireRel: ['public.profiles', 'public.treks', 'public.bookings', 'public.trip_categories', 'public.planning_requests', 'public.contact_messages'],
    absent: ['public.coupons', 'public.coupon_redemptions'],
    notes: ['The exact file (same SHA-256) that staging ran for Stage 3. It had no transaction of its own; the wrapper adds one.'] },
  { id: 'P02', name: 'STAGE4_PRIVACY_CONSENT', src: S + '01_STAGE4_PRIVACY_CONSENT_MIGRATION.sql', prev: 'P01', title: 'Stage 4: privacy, consent and compliance', absent: ['public.cookie_consent_logs'] },
  { id: 'P03', name: 'STAGE5_PUBLIC_CMS', src: S + '03_STAGE5_CMS_MIGRATION.sql', prev: 'P02', title: 'Stage 5: public CMS tables and trek extensions (slug backfill; every trek preserved)', absent: ['public.site_settings'] },
  { id: 'P04', name: 'STAGE6_ADMIN_RBAC', src: S + '05_STAGE6_ADMIN_MIGRATION.sql', prev: 'P03', title: 'Stage 6: admin RBAC, revisions, dual approval, privileged sessions (no admin is promoted)', absent: ['public.admin_role_assignments'] },
  { id: 'P05', name: 'LEAST_PRIVILEGE_ANTHARIKSHA_ONLY', src: S + '09_LEAST_PRIVILEGE_REMEDIATION.sql', prev: 'P04', adapt: adaptStep09,
    title: 'Least privilege for the 49 Anthariksha tables and 17 functions (staging step 09, production-scoped)',
    notes: ['Adapted: schema-wide and default-privilege statements and the "unexpected object" aborts are removed (see the [production] markers).'] },
  { id: 'P06', name: 'ADMIN_AUTH_AUDIT_HARDENING', src: S + '11_ADMIN_AUTH_AUDIT_HARDENING_MIGRATION.sql', prev: 'P05', tighten: true, title: 'Step 11: server-side MFA rule, session-bound step-up, server-only audit log', absent: ['public.admin_mfa_satisfied()'] },
  { id: 'P07', name: 'REVIEWS_CONSENT_RATINGS', src: S + '12_REVIEWS_CONSENT_RATINGS_MIGRATION.sql', prev: 'P06', tighten: true, title: 'Step 12: consent-gated reviews and ratings', absent: ['public.moderate_trek_review(uuid,text,text)'] },
  { id: 'P08', name: 'GROUP_PICTURES_STORAGE', src: S + '13_GROUP_PICTURES_STORAGE_MIGRATION.sql', prev: 'P07', tighten: true, title: 'Step 13: private group pictures (storage part may need the storage owner; see notices)', absent: ['public.trek_group_pictures'] },
  { id: 'P09', name: 'ADMIN_IAM_CORE', src: S + '15_ADMIN_IAM_CORE_MIGRATION.sql', prev: 'P08', tighten: true, title: 'IAM step 15: role tiers, permissions, server session registry, AAL2, primary-admin guard', absent: ['public.admin_sessions'] },
  { id: 'P10', name: 'ADMIN_MEMBERS_ONBOARDING_RECOVERY', src: S + '16_ADMIN_MEMBERS_ONBOARDING_RECOVERY_MIGRATION.sql', prev: 'P09', tighten: true, title: 'IAM step 16: invitations, onboarding, bootstrap function, recovery codes, rate limits, auth triggers', absent: ['public.admin_invitations'] },
  { id: 'P11', name: 'PERMISSION_POLICIES_CONSENT', src: S + '17_PERMISSION_POLICIES_AND_CONSENT_MIGRATION.sql', prev: 'P10', tighten: true, title: 'IAM step 17: permission RLS policies, publish guard, storage policies, consent hardening', absent: ['public.consent_policy_settings'] },
  { id: 'P15', name: 'EDITOR_THEMES_SOCIAL_GUIDELINES', src: S + '20_EDITOR_THEMES_SOCIAL_GUIDELINES_MIGRATION.sql', prev: 'P11', tighten: true, title: 'Editor step 20: Theme Studio, social links, per-trek guidelines (after admin login is verified)', absent: ['public.site_theme_drafts'] },
  { id: 'P16', name: 'DUAL_APPROVAL_THEME_FIX', src: S + '22_DUAL_APPROVAL_THEME_ACTIVATION_FIX.sql', prev: 'P15', tighten: true, title: 'Editor step 22: dual-approval theme activation fix', absent: ['public._apply_approved_site_theme(text,jsonb)'] }
];

const fileNo = (id) => id.slice(1);

function buildMigration(m) {
  const raw = read(m.src);
  const srcSha = sha256(raw);
  const body0 = m.adapt ? m.adapt(raw) : raw;
  const { main, after } = stripTransaction(body0, m.src, m.txn !== false);
  const file = `${PREFIX}${fileNo(m.id)}_${m.name}.sql`;
  const step = { ...m, file, srcSha };
  const text = `${header({ cls: 'PRODUCTION MIGRATION (single transaction, fail-closed)', file, title: m.title, src: m.src, srcSha,
    requires: m.prev ? `${m.prev} recorded in the production ledger (public.audit_log)` : 'Production Stage 1-2 only (inventory file 00 says READY_FOR_P01)',
    notes: [...(m.notes || []), ...(m.tighten ? ['Objects created here get the same default privileges they got on staging (applied and restored inside this transaction).'] : [])] })}
begin;

${gate(step)}

${snapshotBefore(step)}
-- ════════════════════════════════════════════════════════════════════════════
-- REVIEWED SOURCE BODY (${m.src}${m.adapt ? ', production-adapted' : ''})
-- ════════════════════════════════════════════════════════════════════════════
${main.trim()}

-- ════════════════════════════════════════════════════════════════════════════
-- END OF SOURCE BODY
-- ════════════════════════════════════════════════════════════════════════════
${postChecks(step)}

commit;
${after.trim() ? `\n-- ── Source read-outs after COMMIT (read-only) ─────────────────────────────────\n${after.trim()}\n` : ''}`;
  return { file, text };
}

const IDENTITY_CHECK = `do $anth_prod_identity$
begin
  if exists (select 1 from unnest(${CLINICAL_ARR}) t where to_regclass('public.' || t) is null) then
    raise exception 'This is not the production database (${PROD_REF}). Stop.';
  end if;
end $anth_prod_identity$;`;

/** Production adaptation of staging step 19, check 14: RLS is checked on Anthariksha tables only. */
function adaptStep19(src) {
  const scoped = "c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity";
  const cnt = src.split(scoped).length - 1;
  if (cnt !== 2) throw new Error(`step19 check 14: expected 2 anchors, found ${cnt}`);
  let s = src.split(scoped).join(`${scoped}
                 and c.relname = any(${ANTH_RELS}) /* [production] Anthariksha tables only */`);
  s = replaceOnce(s, "  select 14, 'SCHEMA_AND_RLS', 'rls_enabled_on_every_public_table',",
    "  -- [production] another application's tables share this schema; they are reported by file 00, not judged here.\n  select 14, 'SCHEMA_AND_RLS', 'rls_enabled_on_every_anthariksha_table',", 'step19 check 14 label');
  return s;
}

function buildReadOnlyCopy(id, name, src, title, adapt = null) {
  const raw0 = read(src);
  const file = `${PREFIX}${fileNo(id)}_${name}.sql`;
  const { main } = stripTransaction(adapt ? adapt(raw0) : raw0, src, false);
  return { file, text: `${header({ cls: 'READ_ONLY verification (SELECT only; changes nothing)', file, title, src, srcSha: sha256(raw0) })}
-- Production identity check (raises only; changes nothing).
${IDENTITY_CHECK}

${main.trim()}
` };
}

function buildPrecheck() {
  const file = `${PREFIX}12_PRIMARY_ADMIN_PRECHECK.sql`;
  return { file, text: `${header({ cls: 'READ_ONLY (SELECT only; changes nothing)', file,
    title: 'Confirms the ONE existing Auth account that will become the primary super administrator, without printing personal data',
    requires: 'P11 applied; the owner completed "Forgot your password?" from /control-room AFTER P10 (see the README)',
    notes: ['Type the email address ONLY inside the Supabase SQL editor at run time. Never save it in this file (the repository is public).'] })}
with input as (
  select lower(btrim('__ADMIN_EMAIL__')) as email   -- replace in the SQL editor only; never commit it
),
target as (
  select u.* from auth.users u, input i where lower(u.email) = i.email
)
select
  (select email <> '__admin_email__' and email ~ '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$' from input)            as email_was_typed,
  (select count(*) from target)                                                                          as matching_auth_accounts_must_be_1,
  (select count(*) from target where email_confirmed_at is not null)                                     as email_confirmed,
  (select count(*) from target where coalesce(encrypted_password, '') <> '')                             as has_password,
  (select count(*) from target where banned_until is not null and banned_until > now())                  as banned,
  (select count(*) from target t join auth.mfa_factors f on f.user_id = t.id where f.status = 'verified') as verified_mfa_factors,
  (select string_agg(distinct i.provider, ',') from target t join auth.identities i on i.user_id = t.id)  as sign_in_providers,
  (select string_agg(p.role, ',') from target t join public.profiles p on p.id = t.id)                    as legacy_profile_role,
  (select count(*) from target t join public.admin_password_events e on e.user_id = t.id)                as password_events_since_p10,
  (select count(*) from target t join public.admin_role_assignments a on a.user_id = t.id)               as existing_admin_assignment,
  (select count(*) from public.admin_role_assignments where is_primary)                                  as primary_admins_now_must_be_0,
  (select count(*) from public.admin_bootstrap_state)                                                    as bootstrap_state_rows_must_be_0,
  (select public.admin_auth_trigger_status() -> 'password_trigger' ->> 'installed')                      as password_trigger_installed,
  case
    when (select count(*) from target) <> 1 then 'STOP: expected exactly one Auth account with that email (invite it from Authentication → Users if it does not exist)'
    when (select count(*) from target where email_confirmed_at is null) > 0 then 'STOP: email not confirmed yet'
    when (select count(*) from target where coalesce(encrypted_password, '') = '') > 0 then 'STOP: no password set yet (complete the reset / invitation link first)'
    when (select count(*) from public.admin_role_assignments where is_primary) > 0 then 'STOP: a primary super administrator already exists'
    when (select count(*) from target t join public.admin_password_events e on e.user_id = t.id) = 0
      then 'READY, but the bootstrap will record password_change_required (no password reset since P10)'
    else 'READY: the bootstrap will activate this account (MFA enrolment still required at first sign-in)'
  end as verdict;
` };
}

function buildBootstrap() {
  const file = `${PREFIX}13_PRIMARY_ADMIN_BOOTSTRAP.sql`;
  return { file, text: `${header({ cls: 'MANUAL_ONE_TIME (designates the primary super administrator; transactional)', file,
    title: 'Designates ONE existing, verified Auth account as the primary super administrator',
    requires: 'P11 applied; file 12 verdict READY; owner approval for this exact run',
    notes: ['Uses public.bootstrap_primary_super_admin() from P10: owner-only (SQL editor, no JWT), one-time, requires a confirmed email and a password, never creates an account.',
      'No password is set or stored here. MFA (authenticator app) and recovery codes are enforced by the database at first sign-in.',
      'Type the email ONLY in the SQL editor. Never commit it (the repository is public).'] })}
begin;

${gate({ id: 'P13', prev: 'P11', requireRel: ['public.admin_role_assignments', 'public.admin_bootstrap_state', 'public.admin_password_events'] })}

do $anth_bootstrap$
declare
  v_email    text := '__ADMIN_EMAIL__';      -- replace in the SQL editor only
  v_username text := '__ADMIN_USERNAME__';   -- optional; leave as is to skip
  v_result   jsonb;
begin
  if v_email = '__ADMIN_EMAIL__' or position('@' in v_email) = 0 then
    raise exception 'Edit v_email in the SQL editor before running (do not commit it).';
  end if;
  if v_username = '__ADMIN_USERNAME__' then
    v_username := null;
  end if;
  v_result := public.bootstrap_primary_super_admin(v_email, v_username);
  insert into public.audit_log (action, entity, entity_id, meta)
  values ('${LEDGER_ACTION}', '${LEDGER_ENTITY}', 'P13', jsonb_build_object('package', '${PKG}', 'file', '${file}', 'db_role', session_user));
  raise notice 'PRODUCTION_P13_BOOTSTRAP_DONE mfa_required=% password_change_required=%',
    v_result ->> 'mfa_required', v_result ->> 'password_change_required';
end $anth_bootstrap$;

commit;

-- Confirmation read-out (no email printed)
select ara.role_key, ara.is_primary, ara.require_mfa, ara.is_active, ara.onboarding_status, s.bootstrapped_at
from public.admin_role_assignments ara
left join public.admin_bootstrap_state s on s.primary_user_id = ara.user_id
where ara.is_primary;

-- ROLLBACK (owner only, only if the wrong account was designated). One transaction:
--   begin;
--   with p as (update public.admin_role_assignments set is_primary = false, is_active = false where is_primary returning user_id)
--   insert into public.audit_log (action, entity, entity_id, meta)
--   select 'primary_super_admin_bootstrap_reverted', 'admin_role_assignments', user_id::text, jsonb_build_object('db_role', session_user) from p;
--   delete from public.admin_bootstrap_state where id = 1;
--   delete from public.audit_log where action = '${LEDGER_ACTION}' and entity = '${LEDGER_ENTITY}' and entity_id = 'P13';
--   commit;
` };
}

function buildInventory() {
  const file = `${PREFIX}00_READ_ONLY_INVENTORY.sql`;
  const rels = Object.entries(OBJ.relations);
  const relValues = rels.map(([n, s]) => `('${n}', '${s}')`).join(',\n    ');
  const fnValues = Object.entries(OBJ.functions).map(([n, s]) => `('${n}', '${s}')`).join(',\n    ');
  const colValues = OBJ.stage1_2_columns.map(([t, c, ty]) => `('${t}', '${c}', '${ty}')`).join(',\n    ');
  const edge = ['admin_role_assignments', 'privileged_sessions', 'admin_sessions', 'profiles', 'audit_log', 'email_settings', 'email_delivery_logs',
    'marketing_suppression_list', 'user_marketing_preferences', 'backup_records'];
  const edgeRpc = ['admin_session_valid', 'admin_revoke_invitation', 'admin_bind_invitation', 'consume_admin_recovery_code', 'consume_rate_limit'];
  return { file, text: `-- ============================================================================
-- CLASSIFICATION : READ_ONLY INVENTORY (one SELECT statement; changes nothing)
-- SCRIPT         : ${file}
-- TARGET         : Anthariksha Trekkers PRODUCTION (${PROD_REF}); also safe on staging for comparison
-- PACKAGE        : ${PKG} — generated by scripts/build_production_sql.mjs (do not hand-edit)
-- HOW TO RUN     : Supabase Dashboard → (production project) → SQL Editor → paste → Run.
--                  Then "Export → CSV" (or copy the grid) and share it for review.
-- SAFE OUTPUT    : No emails, names, phone numbers, user ids, password hashes, tokens,
--                  secrets or function bodies. Personal data appears only as counts.
--                  Tables of the other application are listed by name only (no row counts).
-- READ-ONLY      : A single SELECT. It reads catalogs and counts rows; dynamic counts use
--                  query_to_xml('select count(*) …') on Anthariksha tables only.
-- ============================================================================
with
anth_rel(name, stage) as (values
    ${relValues}
),
anth_fn(name, stage) as (values
    ${fnValues}
),
stage12_cols(tbl, col, typ) as (values
    ${colValues}
),
clinical(name) as (select unnest(${CLINICAL_ARR})),
pub_rel as (
  select c.oid, c.relname::text as name, c.relkind::text as kind, c.relrowsecurity as rls, c.relforcerowsecurity as force_rls,
         (select count(*) from pg_policy p where p.polrelid = c.oid) as policies
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f')
),
pub_fn as (
  select p.oid, p.proname::text as name, p.oid::regprocedure::text as sig, p.prosecdef, p.proconfig, p.proacl
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
),
cnt as (  -- exact row counts, Anthariksha tables only
  select r.name, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', r.name), false, true, '')))[1]::text::bigint as n
  from pub_rel r join anth_rel a on a.name = r.name where r.kind in ('r', 'p')
),
legacy_admin as (
  select p.id from public.profiles p where p.role = 'admin'
),
inv(ord, section, item, status, detail) as (
  -- 01 IDENTITY ---------------------------------------------------------------
  select 1, '01 identity', 'database / role', current_database(), 'current_user=' || current_user || ' session_user=' || session_user
         || ' superuser=' || (select rolsuper from pg_roles where rolname = current_user)
  union all select 1, '01 identity', 'server_version', current_setting('server_version'), ''
  union all select 1, '01 identity', 'production fingerprint (other app tables)',
         case when (select count(*) from clinical c where to_regclass('public.' || c.name) is not null) = 7 then 'PRODUCTION' else 'NOT_PRODUCTION' end,
         (select count(*) from clinical c where to_regclass('public.' || c.name) is not null) || ' of 7 present'
  union all select 1, '01 identity', 'package ledger rows (audit_log)',
         coalesce((select string_agg(entity_id, ',' order by entity_id) from public.audit_log
                   where action = '${LEDGER_ACTION}' and entity = '${LEDGER_ENTITY}'), 'none'),
         'production package steps already applied'
  -- 02 ANTHARIKSHA RELATIONS BY STAGE --------------------------------------------
  union all
  select 2, '02 anthariksha objects', a.stage || ' · ' || a.name,
         case when r.name is null then 'MISSING' else 'PRESENT' end,
         case when r.name is null then '' else 'kind=' || r.kind || ' rls=' || r.rls || ' force=' || r.force_rls || ' policies=' || r.policies
              || coalesce(' rows=' || cnt.n, '') end
  from anth_rel a left join pub_rel r on r.name = a.name left join cnt on cnt.name = a.name
  union all
  select 2, '02 anthariksha objects', 'summary · ' || a.stage,
         count(r.name) || '/' || count(*) || ' present',
         case when count(r.name) = 0 then 'NOT INSTALLED' when count(r.name) = count(*) then 'COMPLETE' else 'PARTIAL — investigate' end
  from anth_rel a left join pub_rel r on r.name = a.name group by a.stage
  -- 03 OTHER APPLICATION / UNKNOWN OBJECTS (names only) --------------------------
  union all
  select 3, '03 not anthariksha', r.name,
         case when exists (select 1 from clinical c where c.name = r.name) then 'OTHER_APP (known)' else 'UNKNOWN — review' end,
         'kind=' || r.kind || ' rls=' || r.rls || ' policies=' || r.policies
  from pub_rel r where not exists (select 1 from anth_rel a where a.name = r.name)
  union all
  select 3, '03 not anthariksha', 'function ' || f.sig, 'NOT_ANTHARIKSHA', 'secdef=' || f.prosecdef
  from pub_fn f where not exists (select 1 from anth_fn a where a.name = f.name)
  -- 04 STAGE 1-2 COLUMNS vs the reviewed schema -----------------------------------
  union all
  select 4, '04 columns', e.tbl || '.' || e.col,
         case when a.attname is null then 'MISSING_COLUMN'
              when format_type(a.atttypid, a.atttypmod) <> e.typ then 'TYPE_DIFFERS' else 'ok' end,
         'expected ' || e.typ || coalesce(' found ' || format_type(a.atttypid, a.atttypmod), '')
  from stage12_cols e
  left join pg_attribute a on a.attrelid = to_regclass('public.' || e.tbl) and a.attname = e.col and a.attnum > 0 and not a.attisdropped
  where a.attname is null or format_type(a.atttypid, a.atttypmod) <> e.typ
  union all
  select 4, '04 columns', c.relname || '.' || a.attname, 'EXTRA_COLUMN (not in reviewed Stage 1-2 schema)', format_type(a.atttypid, a.atttypmod)
  from pg_attribute a join pg_class c on c.oid = a.attrelid
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped
    and c.relname in (select distinct tbl from stage12_cols)
    and not exists (select 1 from stage12_cols e where e.tbl = c.relname and e.col = a.attname)
  union all
  select 4, '04 columns', 'summary', (select count(*) from stage12_cols) || ' reviewed Stage 1-2 columns checked',
         'rows above list only differences; none = matches the reviewed schema'
  -- 05 FUNCTIONS (Anthariksha) -----------------------------------------------------
  union all
  select 5, '05 functions', a.stage || ' · ' || coalesce(f.sig, a.name),
         case when f.name is null then 'MISSING' else 'PRESENT' end,
         case when f.name is null then '' else 'secdef=' || f.prosecdef || ' search_path=' || coalesce(array_to_string(f.proconfig, ';'), '<none>')
           || ' exec:public=' || (f.proacl is null or exists (select 1 from aclexplode(f.proacl) e where e.grantee = 0))
           || ' anon=' || has_function_privilege('anon', f.oid, 'EXECUTE') || ' authenticated=' || has_function_privilege('authenticated', f.oid, 'EXECUTE') end
  from anth_fn a left join pub_fn f on f.name = a.name
  union all
  select 5, '05 functions', 'is_admin() definition',
         case when to_regprocedure('public.is_admin()') is null then 'MISSING'
              when (select prosrc from pg_proc where oid = to_regprocedure('public.is_admin()')) ilike '%admin_role_assignments%' then 'STAGE6_RBAC'
              when (select prosrc from pg_proc where oid = to_regprocedure('public.is_admin()')) ilike '%account_status%' then 'STAGE3'
              else 'STAGE1 (profiles.role = admin)' end, ''
  -- 06 RLS POLICIES on Anthariksha tables -----------------------------------------
  union all
  select 6, '06 policies', p.tablename || '.' || p.policyname,
         p.cmd || ' to ' || array_to_string(p.roles, ','),
         left('using: ' || coalesce(p.qual, '-') || ' | check: ' || coalesce(p.with_check, '-'), 400)
  from pg_policies p where p.schemaname = 'public' and exists (select 1 from anth_rel a where a.name = p.tablename)
  union all
  select 6, '06 policies', 'risk · profiles self-update without guard trigger',
         case when exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and cmd in ('UPDATE', 'ALL')
                             and coalesce(qual, '') not ilike '%is_admin%' and coalesce(qual, '') not ilike '%has_admin%')
                   and not exists (select 1 from pg_trigger where tgrelid = 'public.profiles'::regclass and tgname = 'trg_profiles_guard')
              then 'RISK: a user could change their own role' else 'ok' end, ''
  union all
  select 6, '06 policies', 'risk · Anthariksha tables with RLS disabled',
         coalesce((select string_agg(r.name, ', ') from pub_rel r join anth_rel a on a.name = r.name where r.kind = 'r' and not r.rls), 'none'), ''
  -- 07 TRIGGERS -------------------------------------------------------------------
  union all
  select 7, '07 triggers', c.oid::regclass::text || '.' || t.tgname, case t.tgenabled when 'D' then 'DISABLED' else 'enabled' end,
         t.tgfoid::regprocedure::text
  from pg_trigger t join pg_class c on c.oid = t.tgrelid
  where not t.tgisinternal and (c.relnamespace in (select oid from pg_namespace where nspname in ('auth', 'storage'))
        or (c.relnamespace = 'public'::regnamespace and exists (select 1 from anth_rel a where a.name = c.relname)))
  union all
  select 7, '07 triggers', 'can postgres create triggers on auth.users (P10 needs it)',
         case when has_table_privilege(current_user, 'auth.users', 'TRIGGER') then 'YES' else 'NO — P10 required trigger would be missing' end,
         'auth.users owner=' || (select pg_get_userbyid(relowner) from pg_class where oid = 'auth.users'::regclass)
  -- 08 PRIVILEGES -----------------------------------------------------------------
  union all
  select 8, '08 privileges', 'table ' || r.name,
         case when has_table_privilege('anon', r.oid, 'TRUNCATE') or has_table_privilege('authenticated', r.oid, 'TRUNCATE')
              then 'BROAD (default Supabase grants)' else 'restricted' end,
         'anon=' || concat_ws('', case when has_table_privilege('anon', r.oid, 'SELECT') then 'S' end, case when has_table_privilege('anon', r.oid, 'INSERT') then 'I' end,
                              case when has_table_privilege('anon', r.oid, 'UPDATE') then 'U' end, case when has_table_privilege('anon', r.oid, 'DELETE') then 'D' end,
                              case when has_table_privilege('anon', r.oid, 'TRUNCATE') then 'T' end)
         || ' authenticated=' || concat_ws('', case when has_table_privilege('authenticated', r.oid, 'SELECT') then 'S' end, case when has_table_privilege('authenticated', r.oid, 'INSERT') then 'I' end,
                              case when has_table_privilege('authenticated', r.oid, 'UPDATE') then 'U' end, case when has_table_privilege('authenticated', r.oid, 'DELETE') then 'D' end,
                              case when has_table_privilege('authenticated', r.oid, 'TRUNCATE') then 'T' end)
  from pub_rel r join anth_rel a on a.name = r.name where r.kind in ('r', 'p')
  union all
  select 8, '08 privileges', 'schema public', 'anon create=' || has_schema_privilege('anon', 'public', 'CREATE') || ' authenticated create=' || has_schema_privilege('authenticated', 'public', 'CREATE'),
         coalesce((select string_agg(e.grantee::regrole::text || ':' || e.privilege_type, ',' order by 1) from pg_namespace n, aclexplode(n.nspacl) e where n.nspname = 'public'), '')
  union all
  select 8, '08 privileges', 'default acl ' || pg_get_userbyid(d.defaclrole) || ' / ' || coalesce(nullif(d.defaclnamespace, 0)::regnamespace::text, 'GLOBAL') || ' / ' || d.defaclobjtype::text,
         'present', coalesce((select string_agg(e.grantee::regrole::text || ':' || e.privilege_type, ',' order by 1) from aclexplode(d.defaclacl) e), '')
  from pg_default_acl d
  -- 09 EXTENSIONS -----------------------------------------------------------------
  union all
  select 9, '09 extensions', e.extname, e.extversion, 'schema=' || e.extnamespace::regnamespace::text from pg_extension e
  union all
  select 9, '09 extensions', 'pgcrypto in schema extensions (P10 needs it)',
         case when to_regprocedure('extensions.crypt(text,text)') is not null and to_regprocedure('extensions.gen_random_bytes(integer)') is not null then 'YES' else 'NO' end, ''
  -- 10 AUTH ACCOUNTS (counts only) -------------------------------------------------
  union all select 10, '10 auth (counts only)', 'auth users', (select count(*) from auth.users)::text, ''
  union all select 10, '10 auth (counts only)', 'confirmed email', (select count(*) from auth.users where email_confirmed_at is not null)::text, ''
  union all select 10, '10 auth (counts only)', 'with a password', (select count(*) from auth.users where coalesce(encrypted_password, '') <> '')::text, ''
  union all select 10, '10 auth (counts only)', 'banned now', (select count(*) from auth.users where banned_until > now())::text, ''
  union all select 10, '10 auth (counts only)', 'verified MFA factors', (select count(*) from auth.mfa_factors where status = 'verified')::text, ''
  union all select 10, '10 auth (counts only)', 'identities by provider', coalesce((select string_agg(provider || '=' || n, ', ') from (select provider, count(*) n from auth.identities group by provider) x), 'none'), ''
  union all select 10, '10 auth (counts only)', 'profiles by role', coalesce((select string_agg(role || '=' || n, ', ') from (select role, count(*) n from public.profiles group by role) x), 'none'), ''
  union all select 10, '10 auth (counts only)', 'legacy admins (profiles.role = admin)', (select count(*) from legacy_admin)::text,
         'with confirmed email + password: ' || (select count(*) from legacy_admin l join auth.users u on u.id = l.id where u.email_confirmed_at is not null and coalesce(u.encrypted_password, '') <> '')
         || '; with verified MFA: ' || (select count(distinct l.id) from legacy_admin l join auth.mfa_factors f on f.user_id = l.id and f.status = 'verified')
         || '. Stage 6 never promotes them automatically.'
  -- 11 STORAGE --------------------------------------------------------------------
  union all
  select 11, '11 storage', 'bucket ' || b.id, case when b.public then 'public' else 'private' end,
         case when b.id = any(${ANTH_BUCKETS}) then 'Anthariksha' else 'not Anthariksha' end
  from storage.buckets b
  union all
  select 11, '11 storage', 'policy ' || p.policyname, p.cmd, case when p.policyname = any(${ANTH_STORAGE_POLICIES}) then 'Anthariksha' else 'not Anthariksha' end
  from pg_policies p where p.schemaname = 'storage' and p.tablename = 'objects'
  union all
  select 11, '11 storage', 'can postgres manage storage.objects policies (P08/P11 storage part)',
         case when pg_has_role(current_user, (select relowner from pg_class where oid = 'storage.objects'::regclass), 'MEMBER') then 'YES' else 'NO — storage part needs the dashboard / storage owner (17B)' end,
         'storage.objects owner=' || (select pg_get_userbyid(relowner) from pg_class where oid = 'storage.objects'::regclass)
  -- 12 DATA PRESERVATION BASELINE ------------------------------------------------
  union all select 12, '12 data baseline', 'treks', (select count(*) from public.treks)::text,
         'active=' || (select count(*) from public.treks where is_active) || ' blank_ids=' || (select count(*) from public.treks where coalesce(btrim(id::text), '') = '')
  union all select 12, '12 data baseline', 'trek ids (public slugs, sorted)', md5(coalesce((select string_agg(id::text, ',' order by id::text) from public.treks), '')),
         coalesce((select string_agg(id::text, ',' order by id::text) from public.treks), '')
  union all select 12, '12 data baseline', 'row counts', 'see section 02 (rows=…)', 'every production step refuses to commit if a count decreases'
  -- 13 EDGE FUNCTION admin-secure-ops: database dependencies ------------------------
  union all
  select 13, '13 edge function deps', 'table ' || t, case when to_regclass('public.' || t) is null then 'MISSING' else 'PRESENT' end, 'used by admin-secure-ops'
  from unnest(${sqlArr(edge)}) t
  union all
  select 13, '13 edge function deps', 'rpc ' || f, case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = f) then 'PRESENT' else 'MISSING' end, 'used by admin-secure-ops'
  from unnest(${sqlArr(edgeRpc)}) f
  -- 14 REALTIME -------------------------------------------------------------------
  union all
  select 14, '14 realtime', coalesce((select string_agg(tablename, ', ' order by tablename) from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public'), 'none'),
         case when exists (select 1 from pg_publication where pubname = 'supabase_realtime') then 'publication present' else 'publication missing' end, ''
  -- 15 READINESS FOR P01 ------------------------------------------------------------
  union all
  select 15, '15 readiness', 'P01 (first production step)',
         case
           when (select count(*) from clinical c where to_regclass('public.' || c.name) is not null) <> 7 then 'BLOCKED: not the production database'
           when exists (select 1 from anth_rel a where a.stage = 'Stage 1-2' and to_regclass('public.' || a.name) is null) then 'BLOCKED: Stage 1-2 incomplete'
           when exists (select 1 from stage12_cols e left join pg_attribute a on a.attrelid = to_regclass('public.' || e.tbl) and a.attname = e.col and not a.attisdropped where a.attname is null)
             then 'REVIEW: Stage 1-2 columns differ from the reviewed schema (section 04)'
           when to_regclass('public.coupons') is not null then 'ALREADY PAST P01 (Stage 3 objects exist)'
           else 'READY_FOR_P01' end,
         'final go needs the owner''s written approval'
)
select section, item, status, detail from inv order by ord, section, item;
` };
}

function buildAll() {
  const files = [buildInventory()];
  for (const m of MIGRATIONS.filter((x) => Number(x.id.slice(1)) <= 11)) files.push(buildMigration(m));
  files.push(buildPrecheck(), buildBootstrap());
  files.push(buildReadOnlyCopy('P14', 'IAM_VERIFICATION', S + '19_IAM_VERIFICATION.sql', 'IAM verification checks (staging step 19) on production; check 14 scoped to Anthariksha tables', adaptStep19));
  for (const m of MIGRATIONS.filter((x) => Number(x.id.slice(1)) > 11)) files.push(buildMigration(m));
  files.push(buildReadOnlyCopy('P17', 'EDITOR_VERIFICATION', S + '21_EDITOR_VERIFICATION.sql', 'Editor verification checks (staging step 21) on production'));
  return files;
}

const files = buildAll();
const check = process.argv.includes('--check');
let stale = 0;
if (!check) fs.mkdirSync(OUT, { recursive: true });
for (const f of files) {
  const p = path.join(OUT, f.file);
  if (check) {
    const exists = fs.existsSync(p);
    const cur = exists ? fs.readFileSync(p, 'utf8') : null;
    if (cur !== f.text) { stale++; console.log(`${exists ? 'STALE' : 'MISSING'} ${f.file}`); }
  } else {
    fs.writeFileSync(p, f.text);
    console.log(`wrote ${f.file} (${f.text.split('\n').length} lines, sha256 ${sha256(f.text).slice(0, 16)}…)`);
  }
}
if (check) {
  if (stale) { console.log(`${stale} production SQL file(s) are out of date. Run: node scripts/build_production_sql.mjs`); process.exit(1); }
  console.log(`production SQL package up to date (${files.length} files)`);
}
