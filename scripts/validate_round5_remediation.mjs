import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Reproducible Round 5 PostgreSQL Security Remediation Validator & ACL Simulator.
 * Zero network calls, zero DB connections, zero remote mutations.
 */

const REPO_ROOT = process.cwd();
const STAGING_REF = 'uygidabjpzbcmmgwnrku';
const PROD_REF = 'nyeuhreixmpajemmhhwb';

const EXPECTED_49_TABLES = new Set([
  'profiles', 'bookings', 'coupons', 'coupon_redemptions',
  'treks', 'gallery_images', 'nearby_places', 'testimonials', 'homepage_settings',
  'batches', 'park_info', 'park_trails', 'park_wildlife', 'announcements',
  'social_links', 'terms_documents', 'trek_guidelines', 'trip_categories',
  'planning_requests', 'contact_messages', 'cookie_consent_logs',
  'user_legal_acceptances', 'user_marketing_preferences', 'marketing_suppression_list',
  'guardian_consents', 'privacy_requests', 'compliance_settings',
  'site_settings', 'destinations', 'trek_pricing', 'trek_images',
  'trek_itinerary_days', 'faqs', 'homepage_sections', 'promotional_banners',
  'admin_role_assignments', 'visual_pages', 'content_revisions', 'publish_requests',
  'site_themes', 'privileged_sessions', 'security_incidents', 'email_settings',
  'email_templates', 'email_delivery_logs', 'cloud_migration_plans',
  'backup_policies', 'backup_records', 'audit_log'
]);

const EXPECTED_17_FUNCS = new Set([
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
]);

const EXPECTED_49_TABLES_CHECKED = true;

function sha256File(relPath) {
  const bytes = fs.readFileSync(path.join(REPO_ROOT, relPath));
  return crypto.createHash('sha256').update(bytes).digest('hex').toUpperCase();
}

function normSig(s) {
  return s.replace(/\s+/g, '').toLowerCase();
}

function extractSingleQuotedTokens(blockText) {
  const out = [];
  const re = /'([a-z0-9_]+)'/g;
  let m;
  while ((m = re.exec(blockText)) !== null) {
    out.push(m[1]);
  }
  return new Set(out);
}

function extractParenSingleQuotedValues(blockText) {
  const out = [];
  const re = /\(\s*'([a-z0-9_]+)'\s*\)/g;
  let m;
  while ((m = re.exec(blockText)) !== null) {
    out.push(m[1]);
  }
  return new Set(out);
}

function extractStageTablePairs(blockText) {
  const out = [];
  const re = /\(\s*'Stage[^']+'\s*,\s*'([a-z0-9_]+)'\s*\)/g;
  let m;
  while ((m = re.exec(blockText)) !== null) {
    out.push(m[1]);
  }
  return new Set(out);
}

function extractFuncSigs(blockText) {
  const out = [];
  const re = /'(public\.[a-z0-9_]+\([^']*\))'/gi;
  let m;
  while ((m = re.exec(blockText)) !== null) {
    out.push(normSig(m[1]));
  }
  return new Set(out);
}

function assertDollarQuoteBalance(sqlText, label) {
  const stripped = sqlText
    .split(/\r?\n/)
    .map((line) => line.replace(/--.*$/, ''))
    .join('\n');
  const tags = [];
  const re = /\$([A-Za-z_][A-Za-z0-9_]*)?\$/g;
  let m;
  while ((m = re.exec(stripped)) !== null) {
    const tag = m[0];
    if (tags.length === 0) {
      tags.push(tag);
    } else if (tags[tags.length - 1] === tag) {
      tags.pop();
    } else {
      tags.push(tag);
    }
  }
  assert.equal(tags.length, 0, `${label}: Unbalanced dollar-quote tags: ${tags.join(', ')}`);
}

/**
 * PG 17 ACL & pg_default_acl semantics model used for simulation & defect verification.
 */
const pg17Sim = {
  // Existing pg_proc object: pg_default_acl NEVER applies retroactively when proacl is null!
  existingFunctionPublicExecute(proacl /* string[] | null */, _defaultAclsIgnored) {
    if (proacl === null) {
      return true; // acldefault('f', owner) built-in grants PUBLIC=X
    }
    return proacl.some((item) => item.grantee === 'PUBLIC' && item.privilege === 'EXECUTE');
  },

  // Future pg_proc creation: merges global (0) + schema defaults additively
  futureFunctionPublicExecute(globalFuncAcl /* string[] | null */, schemaFuncAcl /* string[] | null */) {
    const globalAllowsPublic = globalFuncAcl === null
      ? true
      : globalFuncAcl.some((i) => i.grantee === 'PUBLIC' && i.privilege === 'EXECUTE');
    const schemaAllowsPublic = schemaFuncAcl !== null
      && schemaFuncAcl.some((i) => i.grantee === 'PUBLIC' && i.privilege === 'EXECUTE');
    return globalAllowsPublic || schemaAllowsPublic;
  },

  // Future pg_class table/sequence creation: built-in owner-only; additive global + schema defaults
  futureRelationHasRole(globalRelAcl, schemaRelAcl, roleName) {
    const inGlobal = (globalRelAcl || []).some((i) => i.grantee === roleName);
    const inSchema = (schemaRelAcl || []).some((i) => i.grantee === roleName);
    return inGlobal || inSchema;
  },

  // Baseline Snapshot B filter validation (defaclnamespace = 0 is global, NOT NULL)
  snapshotMatchesDefaultRow(row, usesZeroNotNull) {
    if (usesZeroNotNull) {
      return row.defaclnamespace === 0 || row.defaclnamespace === 'public_oid';
    }
    return row.defaclnamespace === null || row.defaclnamespace === 'public_oid';
  },

  // Grantor-aware REVOKE simulation
  simulateRevoke(aclItems, actingRole, actingRoleIsSuper, roleSetMemberships, targetGrantee) {
    const kept = [];
    const warnings = [];
    for (const item of aclItems) {
      if (item.grantee !== targetGrantee) {
        kept.push(item);
        continue;
      }
      const canActAsGrantor = actingRoleIsSuper || item.grantor === actingRole || roleSetMemberships.includes(item.grantor);
      if (canActAsGrantor) {
        // revoked cleanly
      } else {
        kept.push(item);
        warnings.push(`no privileges could be revoked from ${targetGrantee} (grantor=${item.grantor})`);
      }
    }
    return { kept, warnings };
  }
};

/**
 * Core validator accepting an in-memory file map so both real repo and negative tests share the exact rules!
 */
export function validatePackage(files) {
  const setupSql = files['supabase/SETUP_ALL.sql'];
  const upgradeSql = files['supabase/UPGRADE_PLATFORM.sql'];
  const inv52Sql = files['supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql'];
  const add55Sql = files['supabase/remediation/55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql'];
  const remSql = files['supabase/remediation/20261127_staging_least_privilege_remediation.sql'];
  const verSql = files['supabase/remediation/20261127_staging_privilege_verification.sql'];
  const plan50Md = files['docs/enterprise/50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md'];
  const review51Md = files['docs/enterprise/51_REMEDIATION_INDEPENDENT_REVIEW_AND_CORRECTIONS.md'];

  assert.ok(setupSql && upgradeSql && inv52Sql && add55Sql && remSql && verSql && plan50Md && review51Md, 'Required deliverable files must exist');

  // 1. Zero Production project references in remediation/inventory/verification SQL & no self-authorization phrases
  for (const [name, content] of Object.entries(files)) {
    if (name.startsWith('supabase/remediation/') && content.endsWith('') && name !== 'supabase/remediation/55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql') {
      assert.equal(content.includes(PROD_REF), false, `${name} must NEVER contain Production reference ${PROD_REF}`);
    }
    assert.equal(content.includes(STAGING_REF) || name.startsWith('supabase/migrations') || name.endsWith('SETUP_ALL.sql') || name.endsWith('UPGRADE_PLATFORM.sql') || name.startsWith('docs/'), true);
    if (name.endsWith('.md')) {
      assert.equal(/PRODUCTION READY/i.test(content), false, `${name} must never claim PRODUCTION READY`);
    }
  }
  assert.equal(/NOT APPROVED FOR EXECUTION/i.test(remSql), true, 'Remediation SQL must be marked NOT APPROVED FOR EXECUTION / pending authorization');

  // 2. Dollar-quote balance & transaction structure
  assertDollarQuoteBalance(setupSql, 'SETUP_ALL.sql');
  assertDollarQuoteBalance(upgradeSql, 'UPGRADE_PLATFORM.sql');
  assertDollarQuoteBalance(inv52Sql, '52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql');
  assertDollarQuoteBalance(add55Sql, '55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql');
  assertDollarQuoteBalance(remSql, '20261127_staging_least_privilege_remediation.sql');
  assertDollarQuoteBalance(verSql, '20261127_staging_privilege_verification.sql');

  // 3. Remediation fail-fast order: begin; -> Section 0 DO -> Section 0B revoke create -> ... -> Section 6 postcondition -> commit;
  const beginIdx = remSql.search(/\bbegin\s*;/i);
  const sec0Idx = remSql.search(/-- SECTION 0:/i);
  const firstRevokeIdx = remSql.search(/\brevoke\s+create\s+on\s+schema\s+public/i);
  const sec6Idx = remSql.search(/-- SECTION 6:/i);
  const commitIdx = remSql.search(/\bcommit\s*;/i);
  assert.equal(beginIdx >= 0 && sec0Idx > beginIdx && firstRevokeIdx > sec0Idx && sec6Idx > firstRevokeIdx && commitIdx > sec6Idx, true,
    'Remediation SQL must execute begin; -> Section 0 preflight -> mutations -> Section 6 fail-closed postconditions -> commit;');

  // 4. Required Section 0 & Section 6 checks (B4, H1, H2, M1, 8C, 8D)
  assert.equal(/to_regclass\('public\.'\s*\|\|\s*t\)\s+is\s+null/i.test(remSql), true, 'Section 0 must abort on missing tables');
  assert.equal(/c\.relrowsecurity\s+is\s+not\s+true/i.test(remSql), true, 'Section 0 must enforce RLS enabled (relrowsecurity) before grants (H2)');
  assert.equal(/c_legacy_stage6_replaced_policies/i.test(remSql) && /treks:treks_admin_all/.test(remSql), true, 'Section 0 must assert legacy broad Stage 1-5 policies are absent (H1)');
  assert.equal(/not\s+ilike\s+'%admin_role_assignments%'/i.test(remSql), true, 'Section 0 must check Stage 6 RBAC body discriminator');
  assert.equal(/not\s+ilike\s+'%auth_provider%'/i.test(remSql), true, 'Section 0 must check Stage 3 handle_new_user discriminator');
  assert.equal(/deptype\s*=\s*'e'/.test(remSql), true, 'Section 0 must exclude extension objects when flagging unexpected non-extension functions/sequences (8C)');
  assert.equal(/pg_has_role\(current_user,\s*ae\.grantor_name,\s*'SET'\)/i.test(remSql), true, 'Section 0 must enforce grantor authority preflight before revokes (B4)');
  assert.equal(/grant\s+usage\s+on\s+sequence\s+public\.audit_log_id_seq\s+to\s+authenticated/i.test(remSql), true, 'Remediation must harden public.audit_log_id_seq and keep USAGE for authenticated (M1)');
  assert.equal(/revoke\s+all\s+on\s+sequences\s+from\s+public,\s*anon,\s*authenticated/i.test(remSql), true, 'Remediation must harden ON SEQUENCES pg_default_acl (M1)');
  assert.equal(/grant\s+insert\s*\(\s*[\s\S]*full_name,\s*phone,\s*email\s*\)\s+on\s+table\s+public\.planning_requests\s+to\s+anon/i.test(remSql), true, 'Remediation must column-scope anon INSERT on planning_requests excluding status/id/created_at (L5)');
  assert.equal(/grant\s+insert\s*\(\s*full_name,\s*phone,\s*email,\s*subject,\s*message\s*\)\s+on\s+table\s+public\.contact_messages\s+to\s+anon/i.test(remSql), true, 'Remediation must column-scope anon INSERT on contact_messages excluding status/id/created_at (L5)');
  assert.equal(/POSTCONDITION FAILED/i.test(remSql), true, 'Section 6 must execute fail-closed postcondition assertions before COMMIT (B4)');

  const extractArray49 = (src, fromPos = 0) => {
    const slice = src.slice(fromPos);
    const m = slice.match(/c_all_49\s+constant\s+text\[\]\s*:=\s*array\[([\s\S]*?)\];/i);
    assert.ok(m, 'Missing c_all_49 array declaration');
    return extractSingleQuotedTokens(m[1]);
  };

  // 5. 49-table parity across 52, Remediation, Verification, Plan 50
  const inv1Tables = extractStageTablePairs(inv52Sql.slice(inv52Sql.indexOf('INVENTORY 1:'), inv52Sql.indexOf('INVENTORY 2:')));
  const inv2Tables = extractStageTablePairs(inv52Sql.slice(inv52Sql.indexOf('INVENTORY 2:'), inv52Sql.indexOf('INVENTORY 3:')));
  const remSec0Tables = extractArray49(remSql, remSql.indexOf('-- SECTION 0:'));
  const remSec1Tables = extractArray49(remSql, remSql.indexOf('-- SECTION 1:'));
  const remSec6Tables = extractArray49(remSql, remSql.indexOf('-- SECTION 6:'));
  const extractCteAll49 = (src, startMarker) => {
    const slice = src.slice(src.indexOf(startMarker));
    const m = slice.match(/with\s+all_49\(table_name\)\s+as\s*\(\s*values([\s\S]*?)\n\)/i);
    assert.ok(m, `Missing all_49 CTE in ${startMarker}`);
    return extractParenSingleQuotedValues(m[1]);
  };
  const verQ2Tables = extractCteAll49(verSql, '-- QUERY 2B:');
  const verQ3Tables = extractCteAll49(verSql, '-- QUERY 3:');
  const verQ4Tables = extractCteAll49(verSql, '-- QUERY 4:');
  const verQ6Tables = extractCteAll49(verSql, '-- QUERY 6:');
  const planFallbackTables = extractArray49(plan50Md, plan50Md.indexOf('c_all_49 constant'));

  for (const [label, setObj] of [
    ['52 INVENTORY 1', inv1Tables],
    ['52 INVENTORY 2', inv2Tables],
    ['Remediation Sec 0', remSec0Tables],
    ['Remediation Sec 1', remSec1Tables],
    ['Remediation Sec 6', remSec6Tables],
    ['Verification Q2B', verQ2Tables],
    ['Verification Q3', verQ3Tables],
    ['Verification Q4', verQ4Tables],
    ['Verification Q6', verQ6Tables],
    ['Plan 50 Emergency Fallback', planFallbackTables]
  ]) {
    assert.equal(setObj.size, 49, `${label} must contain 49 tables (got ${setObj.size})`);
    for (const t of EXPECTED_49_TABLES) {
      assert.equal(setObj.has(t), true, `${label} is missing table '${t}'`);
    }
  }

  // 6. 17-function parity across 52, 55, Remediation, Verification
  const inv52Funcs = extractFuncSigs(inv52Sql.slice(inv52Sql.indexOf('INVENTORY 3:'), inv52Sql.indexOf('INVENTORY 4:')));
  const add55Funcs = extractFuncSigs(add55Sql.slice(add55Sql.indexOf('-- A5.'), add55Sql.indexOf('-- A6.')));
  const remFuncs = extractFuncSigs(remSql.slice(remSql.indexOf('c_all_17_funcs constant'), remSql.indexOf('c_req_policies constant')));
  const verFuncs = extractFuncSigs(verSql.slice(verSql.indexOf('-- QUERY 8:'), verSql.indexOf('-- QUERY 8B:')));
  const verExtraFuncs = extractFuncSigs(verSql.slice(verSql.indexOf('-- QUERY 8C:'), verSql.indexOf('-- QUERY 9:')));

  for (const [label, setObj] of [
    ['52 INVENTORY 3', inv52Funcs],
    ['55 A5', add55Funcs],
    ['Remediation Sec 0', remFuncs],
    ['Verification Q8', verFuncs],
    ['Verification Q8C', verExtraFuncs]
  ]) {
    assert.equal(setObj.size, 17, `${label} must contain 17 function signatures (got ${setObj.size})`);
    for (const f of EXPECTED_17_FUNCS) {
      assert.equal(setObj.has(normSig(f)), true, `${label} is missing function '${f}'`);
    }
  }

  // 7. Verification B2, L2, M1, L5 checks
  const q8Block = verSql.slice(verSql.indexOf('-- QUERY 8:'), verSql.indexOf('-- QUERY 8B:'));
  assert.equal(/when\s+fr\.proacl\s+is\s+null\s+then\s+true/i.test(q8Block), true, 'Query 8 must treat p.proacl IS NULL as built-in PUBLIC=X (true), NOT pg_default_acl (B2)');
  assert.equal(/owner_global_func_acl|from\s+pg_default_acl/i.test(q8Block.slice(q8Block.indexOf('func_rows as'))), false, 'Query 8 must NOT evaluate pg_default_acl on existing functions (B2)');
  assert.equal(/has_function_privilege\('PUBLIC'/i.test(verSql), false, 'Verification SQL must never call invalid has_function_privilege(PUBLIC, ...)');

  const q8bBlock = verSql.slice(verSql.indexOf('-- QUERY 8B:'), verSql.indexOf('-- QUERY 8C:'));
  assert.equal(/6 TEST VECTORS|ALL 6 test assertions/i.test(q8bBlock) && !/ALL 5 test assertions/i.test(q8bBlock), true, 'Query 8B header must accurately say 6 vectors/assertions (L2)');

  assert.equal(/has_sequence_privilege\('authenticated',\s*'public\.audit_log_id_seq',\s*'USAGE'\)/i.test(verSql), true, 'Query 9 must verify audit_log_id_seq privileges (M1)');
  assert.equal(/has_any_column_privilege\('anon',\s*'public\.contact_messages',\s*'INSERT'\)/i.test(verSql), true, 'Query 9 must verify column-scoped contact_messages anon insert (L5)');

  // 8. Plan 50 B3, M1, M2, M3, L1 & Doc 51 L2 checks
  const snapBBlock = plan50Md.slice(plan50Md.indexOf('-- Snapshot B:'), plan50Md.indexOf('-- Snapshot C:'));
  assert.equal(/defaclnamespace\s*=\s*0/i.test(snapBBlock), true, 'Plan 50 Snapshot B must filter defaclnamespace = 0 (B3)');
  assert.equal(/defaclnamespace\s+is\s+null/i.test(snapBBlock), false, 'Plan 50 Snapshot B must NOT use defaclnamespace is null (B3)');
  assert.equal(/pre_change_baseline_json/i.test(plan50Md) && /restore_sql_statement/i.test(plan50Md), true, 'Plan 50 must provide JSON snapshot and generated restore SQL (B3)');
  assert.equal(/without `IN SCHEMA`/i.test(plan50Md) && /PostGIS/i.test(plan50Md), true, 'Plan 50 must document M2 global function side effect & extension SOP');
  assert.equal(/re-introduces implicit leading `pg_temp`/i.test(plan50Md), true, 'Plan 50 §6.2 must include L1 security-degrading caution');
  assert.equal(/from `public, pg_temp`/i.test(review51Md), false, 'Doc 51 must not claim functions moved from public, pg_temp (L2)');

  // 9. SETUP_ALL & UPGRADE_PLATFORM non-regression guards (8A, 8B)
  assert.equal(setupSql.search(/create\s+table\s+if\s+not\s+exists\s+public\.profiles/i) < setupSql.search(/create\s+or\s+replace\s+function\s+public\.is_admin/i), true);
  assert.equal(/to_regclass\('public\.admin_role_assignments'\)\s+is\s+null/i.test(setupSql), true, 'SETUP_ALL.sql must guard Stage 1 policies/is_admin against Stage 6');
  assert.equal(/column_name\s*=\s*'auth_provider'/i.test(setupSql), true, 'SETUP_ALL.sql must guard handle_new_user() against Stage 3');
  assert.equal(/submit_booking_with_coupon/i.test(setupSql), true, 'SETUP_ALL.sql must guard bookings_anon_insert against Stage 3+');
  assert.equal(/column_name\s*=\s*'publication_status'/i.test(setupSql) && /column_name\s*=\s*'moderation_status'/i.test(setupSql), true, 'SETUP_ALL.sql must guard Stage 5 public policies');
  assert.equal(/to_regclass\('public\.admin_role_assignments'\)\s+is\s+null/i.test(upgradeSql), true, 'UPGRADE_PLATFORM.sql must guard cats_admin_all/plan_admin_all/contact_admin_all against Stage 6');
}

function runPg17SimulationSuite() {
  let simCount = 0;
  // B2 Existing functions: pg_default_acl does NOT clear existing proacl IS NULL
  assert.equal(pg17Sim.existingFunctionPublicExecute(null, { globalFuncAcl: [{ grantee: 'postgres', privilege: 'EXECUTE' }] }), true);
  simCount++;
  assert.equal(pg17Sim.existingFunctionPublicExecute([{ grantee: 'authenticated', privilege: 'EXECUTE' }], null), false);
  simCount++;
  assert.equal(pg17Sim.existingFunctionPublicExecute([{ grantee: 'PUBLIC', privilege: 'EXECUTE' }], { globalFuncAcl: [] }), true);
  simCount++;

  // Future functions: all 6 vectors matching Query 8B
  assert.equal(pg17Sim.futureFunctionPublicExecute(null, null), true); simCount++;
  assert.equal(pg17Sim.futureFunctionPublicExecute([{ grantee: 'postgres', privilege: 'EXECUTE' }], null), false); simCount++;
  assert.equal(pg17Sim.futureFunctionPublicExecute([{ grantee: 'PUBLIC', privilege: 'EXECUTE' }, { grantee: 'postgres', privilege: 'EXECUTE' }], null), true); simCount++;
  assert.equal(pg17Sim.futureFunctionPublicExecute(null, [{ grantee: 'postgres', privilege: 'EXECUTE' }]), true); simCount++; // schema cannot cancel built-in global PUBLIC=X
  assert.equal(pg17Sim.futureFunctionPublicExecute([{ grantee: 'postgres', privilege: 'EXECUTE' }], [{ grantee: 'authenticated', privilege: 'EXECUTE' }]), false); simCount++;
  assert.equal(pg17Sim.futureFunctionPublicExecute([{ grantee: 'postgres', privilege: 'EXECUTE' }], [{ grantee: 'PUBLIC', privilege: 'EXECUTE' }]), true); simCount++;

  // Future tables/sequences: global + schema additive
  assert.equal(pg17Sim.futureRelationHasRole(null, [{ grantee: 'service_role' }], 'anon'), false); simCount++;
  assert.equal(pg17Sim.futureRelationHasRole([{ grantee: 'anon' }], [{ grantee: 'service_role' }], 'anon'), true); simCount++; // schema revoke doesn't cancel global

  // B3 Snapshot B defaclnamespace = 0 vs NULL bug
  const realGlobalRow = { defaclnamespace: 0, defaclobjtype: 'f' };
  assert.equal(pg17Sim.snapshotMatchesDefaultRow(realGlobalRow, false), false, 'Buggy `is null` filter misses global row 0'); simCount++;
  assert.equal(pg17Sim.snapshotMatchesDefaultRow(realGlobalRow, true), true, 'Fixed `= 0` filter captures global row 0'); simCount++;

  // B4 Grantor-sensitive REVOKE
  const mixedAcl = [
    { grantee: 'anon', grantor: 'supabase_admin', privilege: 'SELECT' },
    { grantee: 'anon', grantor: 'postgres', privilege: 'INSERT' }
  ];
  const postgresSession = pg17Sim.simulateRevoke(mixedAcl, 'postgres', false, [], 'anon');
  assert.equal(postgresSession.kept.length, 1);
  assert.equal(postgresSession.kept[0].grantor, 'supabase_admin');
  assert.equal(postgresSession.warnings.length, 1); simCount++;

  const superSession = pg17Sim.simulateRevoke(mixedAcl, 'postgres', true, [], 'anon');
  assert.equal(superSession.kept.length, 0);
  assert.equal(superSession.warnings.length, 0); simCount++;

  return simCount;
}

function runNegativeDefectSuite(baseFiles) {
  const cases = [
    {
      name: 'NEG-01_missing_table_in_rem_sec1',
      mutate: (f) => {
        f['supabase/remediation/20261127_staging_least_privilege_remediation.sql'] =
          f['supabase/remediation/20261127_staging_least_privilege_remediation.sql'].replace("'backup_records','audit_log'", "'audit_log'");
      }
    },
    {
      name: 'NEG-02_missing_schema_create_revoke',
      mutate: (f) => {
        f['supabase/remediation/20261127_staging_least_privilege_remediation.sql'] =
          f['supabase/remediation/20261127_staging_least_privilege_remediation.sql'].replace('revoke create on schema public from public, anon, authenticated;', '-- removed');
      }
    },
    {
      name: 'NEG-03_B2_retroactive_pg_default_acl_in_q8',
      mutate: (f) => {
        f['supabase/remediation/20261127_staging_privilege_verification.sql'] =
          f['supabase/remediation/20261127_staging_privilege_verification.sql'].replace(
            'when fr.proacl is null then true',
            'when fr.proacl is null then exists (select 1 from pg_default_acl d where d.defaclnamespace = 0)'
          );
      }
    },
    {
      name: 'NEG-04_B3_defaclnamespace_is_null_in_plan50',
      mutate: (f) => {
        f['docs/enterprise/50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md'] =
          f['docs/enterprise/50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md'].replace(
            'where d.defaclnamespace = \'public\'::regnamespace or d.defaclnamespace = 0',
            'where d.defaclnamespace = \'public\'::regnamespace or d.defaclnamespace is null'
          );
      }
    },
    {
      name: 'NEG-05_B4_removed_grantor_preflight',
      mutate: (f) => {
        f['supabase/remediation/20261127_staging_least_privilege_remediation.sql'] =
          f['supabase/remediation/20261127_staging_least_privilege_remediation.sql'].replace(/pg_has_role\(current_user,\s*ae\.grantor_name,\s*'SET'\)/gi, 'true');
      }
    },
    {
      name: 'NEG-06_M1_removed_sequence_remediation',
      mutate: (f) => {
        f['supabase/remediation/20261127_staging_least_privilege_remediation.sql'] =
          f['supabase/remediation/20261127_staging_least_privilege_remediation.sql'].replace(/grant\s+usage\s+on\s+sequence\s+public\.audit_log_id_seq\s+to\s+authenticated/i, '-- removed');
      }
    },
    {
      name: 'NEG-07_production_project_id_injected',
      mutate: (f) => {
        f['supabase/remediation/20261127_staging_least_privilege_remediation.sql'] += `\n-- ${PROD_REF}\n`;
      }
    },
    {
      name: 'NEG-08_SETUP_ALL_unguarded_is_admin',
      mutate: (f) => {
        f['supabase/SETUP_ALL.sql'] = f['supabase/SETUP_ALL.sql'].replace(/column_name\s*=\s*'auth_provider'/gi, 'column_name = \'email\'');
      }
    },
    {
      name: 'NEG-09_L2_query8b_comment_mismatch',
      mutate: (f) => {
        f['supabase/remediation/20261127_staging_privilege_verification.sql'] =
          f['supabase/remediation/20261127_staging_privilege_verification.sql'].replace('ALL 6 test assertions', 'ALL 5 test assertions');
      }
    },
    {
      name: 'NEG-10_forbidden_production_ready_claim',
      mutate: (f) => {
        f['docs/enterprise/50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md'] += '\nSTATUS: PRODUCTION READY\n';
      }
    }
  ];

  for (const tc of cases) {
    const cloned = { ...baseFiles };
    tc.mutate(cloned);
    let caught = false;
    try {
      validatePackage(cloned);
    } catch {
      caught = true;
    }
    assert.equal(caught, true, `Negative test FAILED to catch injected defect: ${tc.name}`);
  }
  return cases.length;
}

function main() {
  const targetPaths = [
    'supabase/SETUP_ALL.sql',
    'supabase/UPGRADE_PLATFORM.sql',
    'supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql',
    'supabase/migrations/20261126_stage4_privacy_consent_compliance.sql',
    'supabase/migrations/20261126_stage5_public_cms_architecture.sql',
    'supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql',
    'supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql',
    'supabase/remediation/55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql',
    'supabase/remediation/20261127_staging_least_privilege_remediation.sql',
    'supabase/remediation/20261127_staging_privilege_verification.sql',
    'docs/enterprise/50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md',
    'docs/enterprise/51_REMEDIATION_INDEPENDENT_REVIEW_AND_CORRECTIONS.md'
  ];

  const files = {};
  const hashes = {};
  for (const rel of targetPaths) {
    files[rel] = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
    hashes[rel] = sha256File(rel);
  }

  // Verify Stage 3-6 frozen migration checksums remain untouched
  assert.equal(hashes['supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql'], 'C05B3797844C6D649E274BC220D178646E92922E1C438A1631A86F61F17D115D');
  assert.equal(hashes['supabase/migrations/20261126_stage4_privacy_consent_compliance.sql'], '9151DA832ED18B7B4C7B7863745179127E213D3F46FE69FA9184A7E17871C650');
  assert.equal(hashes['supabase/migrations/20261126_stage5_public_cms_architecture.sql'], '4DE3814485D777254A75DB637175ED27D6E1CA94D85848F72E1FB6903E22C72E');
  assert.equal(hashes['supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql'], '6EC47646BF7A2FC2E865B062BD9C6C8A284EF41BEE02C99AD60958780E45470A');

  validatePackage(files);
  const simPassed = runPg17SimulationSuite();
  const negPassed = runNegativeDefectSuite(files);

  console.log('ROUND5_STATIC_VALIDATION_PASSED');
  console.log(`PG17_ACL_SIMULATION_CASES_PASSED=${simPassed}/${simPassed}`);
  console.log(`NEGATIVE_DEFECT_TESTS_PASSED=${negPassed}/${negPassed}`);
  console.log('\nCURRENT_SHA256_CHECKSUMS:');
  for (const [rel, h] of Object.entries(hashes)) {
    console.log(`${h}  ${rel}`);
  }
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('validate_round5_remediation.mjs')) {
  main();
}
