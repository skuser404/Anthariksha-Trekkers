/**
 * Unified Local & CI Quality Gate for Anthariksha Trekkers.
 * Runs static security/hygiene checks, RPC contract verification, SQL validation,
 * and every scripts/test_*.mjs suite (zero silent skips or swallowed failures).
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const hasDist = fs.existsSync(path.join(root, 'dist', 'index.html'));
const env = { ...process.env, SEO_CHECK_DIST: hasDist ? '1' : '0' };

const results = [];
function runStep(name, cmd, args, { optional = false } = {}) {
  const start = Date.now();
  const res = spawnSync(cmd, args, { cwd: root, env, encoding: 'utf8', timeout: 120000 });
  const ms = Date.now() - start;
  const ok = res.status === 0;
  const status = ok ? 'PASS' : optional ? 'SKIP' : 'FAIL';
  results.push({ name, status, exit: res.status, ms, tail: ok ? '' : (res.stderr || res.stdout || '').slice(-350) });
  console.log(`${status.padEnd(4)}  ${name} (${ms} ms)`);
  if (!ok && !optional) {
    console.error(`      exit=${res.status} :: ${results[results.length - 1].tail.trim().replace(/\r?\n/g, ' | ')}`);
  }
}

console.log(`=== Anthariksha Trekkers Quality Gate (dist=${hasDist ? 'present' : 'absent'}) ===`);

runStep('scan:secrets', process.execPath, ['scripts/scan_secrets.mjs']);
runStep('validate:sql', process.execPath, ['scripts/validate_sql.mjs']);
runStep('check_rpc_contracts', process.execPath, ['scripts/check_rpc_contracts.mjs']);
runStep('audit_platform_health', process.execPath, ['scripts/audit_platform_health.mjs']);

const testFiles = fs.readdirSync(path.join(root, 'scripts'))
  .filter((f) => /^test_.*\.mjs$/.test(f))
  .sort();

for (const file of testFiles) {
  if (file === 'test_seo_42.mjs') {
    if (!hasDist) {
      results.push({ name: file, status: 'SKIP', exit: 0, ms: 0, tail: 'dist/ not built yet' });
      console.log(`SKIP  ${file} (dist/ not built yet)`);
      continue;
    }
    runStep(file, process.execPath, [path.join('scripts', file), 'dist']);
  } else {
    runStep(file, process.execPath, [path.join('scripts', file)]);
  }
}

const passCount = results.filter((r) => r.status === 'PASS').length;
const failCount = results.filter((r) => r.status === 'FAIL').length;
const skipCount = results.filter((r) => r.status === 'SKIP').length;
console.log(`\nQUALITY_GATE SUMMARY: total=${results.length} pass=${passCount} fail=${failCount} skip=${skipCount}`);
process.exit(failCount > 0 ? 1 : 0);
