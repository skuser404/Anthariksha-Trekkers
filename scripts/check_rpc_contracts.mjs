/**
 * Pre-deploy static RPC contract checker.
 * Scans `src/` and `supabase/functions/` for `.rpc('...')` calls and confirms each
 * function has a corresponding `CREATE [OR REPLACE] FUNCTION public.<name>` in SQL.
 * Exits non-zero if a truly missing RPC name is called.
 *
 * Run: `node scripts/check_rpc_contracts.mjs`
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const IGNORE_HELPER_ARGS = new Set(['destination', 'itinerary']); // non-RPC strings passed to runApprovalRpc()

function walk(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === 'dist' || ent.name === '.git') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, exts, out);
    else if (exts.some((ext) => ent.name.endsWith(ext))) out.push(full);
  }
  return out;
}

const sqlFiles = [
  ...walk(path.join(ROOT, 'supabase'), ['.sql']),
  ...walk(path.join(ROOT, 'ANTHARIKSHA_STAGING_SQL'), ['.sql']),
  ...walk(path.join(ROOT, 'ANTHARIKSHA_PRODUCTION_SQL'), ['.sql']),
];
const definedFns = new Set();
const prodFns = new Set();
const fnDefRe = /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-zA-Z0-9_]+)\s*\(/gi;

for (const file of sqlFiles) {
  const txt = fs.readFileSync(file, 'utf8');
  const isProd = file.includes('ANTHARIKSHA_PRODUCTION_SQL');
  let m;
  while ((m = fnDefRe.exec(txt)) !== null) {
    const fn = m[1].toLowerCase();
    definedFns.add(fn);
    if (isProd) prodFns.add(fn);
  }
}

const codeFiles = [
  ...walk(path.join(ROOT, 'src'), ['.js', '.jsx', '.ts', '.tsx']),
  ...walk(path.join(ROOT, 'supabase', 'functions'), ['.ts', '.js']),
];
const rpcCallRe = /\.rpc\(\s*['"]([a-zA-Z0-9_]+)['"]/g;
const wrappedRpcRe = /\b(?:rpc|call|callRpc|platformRpc)\(\s*['"]([a-zA-Z0-9_]+)['"]/g;
const calls = new Map();
for (const file of codeFiles) {
  const txt = fs.readFileSync(file, 'utf8');
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  for (const re of [rpcCallRe, wrappedRpcRe]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(txt)) !== null) {
      const fn = m[1].toLowerCase();
      if (IGNORE_HELPER_ARGS.has(fn)) continue;
      if (!definedFns.has(fn) && !/^[a-z][a-z0-9_]{3,}$/.test(fn)) continue;
      if (re === wrappedRpcRe && !definedFns.has(fn)) continue;
      if (!calls.has(fn)) calls.set(fn, []);
      if (!calls.get(fn).includes(rel)) calls.get(fn).push(rel);
    }
  }
}

const missingEverywhere = [];
const missingInProdSql = [];
for (const [fn, files] of [...calls.entries()].sort()) {
  if (!definedFns.has(fn)) missingEverywhere.push({ fn, files: [...new Set(files)] });
  else if (!prodFns.has(fn)) missingInProdSql.push(fn);
}

console.log(`Scanned ${codeFiles.length} code files and ${sqlFiles.length} SQL files.`);
console.log(`Unique RPCs called: ${calls.size}; SQL functions defined: ${definedFns.size}; In Production SQL: ${prodFns.size}`);
console.log(`Staging-only RPCs (not in ANTHARIKSHA_PRODUCTION_SQL/): ${missingInProdSql.length}`);

if (missingEverywhere.length > 0) {
  console.error('\nMISSING RPC DEFINITIONS:');
  for (const item of missingEverywhere) {
    console.error(`  - ${item.fn} (${item.files.join(', ')})`);
  }
  process.exit(1);
}
console.log('PASS: Every called RPC has a SQL definition in repository.');
