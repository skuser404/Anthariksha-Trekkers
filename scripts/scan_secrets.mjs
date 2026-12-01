/**
 * Repository secret scanner. Prints TYPE, SEVERITY, LOCATION and a short
 * SHA-256 fingerprint — NEVER the secret value itself.
 *
 *   npm run scan:secrets                 # tracked + untracked (not ignored) files, plus dist/
 *   node scripts/scan_secrets.mjs --history   # also scans every commit diff
 *
 * Exit code 1 when any CRITICAL or HIGH finding exists.
 * Publishable / anon keys are reported as INFO: they are public by design,
 * but must still be the STAGING key in staging builds.
 */
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_BYTES = 5 * 1024 * 1024;
const BINARY_EXT = /\.(png|jpe?g|gif|webp|avif|ico|mp4|mov|webm|woff2?|ttf|otf|eot|pdf|zip|gz|lock)$/i;
const SELF = 'scripts/scan_secrets.mjs';

const NOT_PLACEHOLDER = String.raw`(?!\$\{|<|your|YOUR|placeholder|PLACEHOLDER|xxx|\*\*\*|process\.env|Deno\.env|deps\.getEnv|import\.meta)`;
const PATTERNS = [
  ['supabase_secret_key', /sb_secret_[A-Za-z0-9_-]{20,}/g, 'CRITICAL'],
  ['supabase_publishable_key', /sb_publishable_(?!YOUR)[A-Za-z0-9_-]{20,}/g, 'INFO'],
  ['jwt', /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, 'CHECK'],
  ['postgres_url_with_password', /postgres(?:ql)?:\/\/[^:\s/'"]+:(?!\[?YOUR|<)[^@\s'"]{4,}@[^\s'"]+/g, 'CRITICAL'],
  ['google_oauth_client_secret', /GOCSPX-[A-Za-z0-9_-]{20,}/g, 'CRITICAL'],
  ['google_api_key', /AIza[0-9A-Za-z_-]{35}/g, 'HIGH'],
  ['private_key_block', /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g, 'CRITICAL'],
  ['aws_access_key', /AKIA[0-9A-Z]{16}/g, 'CRITICAL'],
  ['github_token', /gh[pousr]_[A-Za-z0-9]{30,}/g, 'CRITICAL'],
  ['resend_api_key', /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}/g, 'HIGH'],
  ['assigned_secret_env', new RegExp(String.raw`\b(?:SUPABASE_SERVICE_ROLE_KEY|SERVICE_ROLE_KEY|SMTP_SECRET|SMTP_PASSWORD|BACKUP_ENCRYPTION_KEY|JWT_SECRET|GOOGLE_CLIENT_SECRET|DB_PASSWORD|DATABASE_URL)\s*[=:]\s*['"]?${NOT_PLACEHOLDER}[A-Za-z0-9_+/=.-]{12,}`, 'g'), 'CRITICAL'],
  ['secret_in_vite_var', /\bVITE_[A-Z0-9_]*(?:SECRET|SERVICE_ROLE|PASSWORD|PRIVATE)[A-Z0-9_]*\s*=\s*\S+/g, 'CRITICAL']
];

const fp = (v) => crypto.createHash('sha256').update(v).digest('hex').slice(0, 10);

function jwtRole(token) {
  try {
    const p = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return p.role || 'none';
  } catch {
    return 'undecodable';
  }
}

const findings = new Map();
function scanText(text, location) {
  for (const [type, re, severity] of PATTERNS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      const val = m[0];
      let sev = severity;
      let extra = '';
      if (type === 'jwt') {
        const role = jwtRole(val);
        extra = `role=${role}`;
        sev = role === 'service_role' ? 'CRITICAL' : role === 'anon' ? 'INFO' : 'CHECK';
      }
      const key = `${type}|${fp(val)}`;
      if (!findings.has(key)) findings.set(key, { type, severity: sev, fingerprint: fp(val), extra, locations: new Set() });
      findings.get(key).locations.add(location);
    }
  }
}

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(path.relative(ROOT, p).split(path.sep).join('/'));
  }
  return out;
}

const files = new Set([
  ...git(['ls-files', '-co', '--exclude-standard']).split('\n').filter(Boolean),
  ...walk(path.join(ROOT, 'dist'))
]);
let scanned = 0;
for (const rel of files) {
  if (rel === SELF || BINARY_EXT.test(rel) || rel.startsWith('node_modules/')) continue;
  const abs = path.join(ROOT, rel);
  let stat;
  try { stat = fs.statSync(abs); } catch { continue; }
  if (!stat.isFile() || stat.size > MAX_BYTES) continue;
  scanText(fs.readFileSync(abs, 'utf8'), rel);
  scanned++;
}

if (process.argv.includes('--history')) {
  let commit = '?';
  let file = '?';
  for (const line of git(['log', '-p', '--all', '--no-color']).split('\n')) {
    if (line.startsWith('commit ')) { commit = line.slice(7, 14); continue; }
    if (line.startsWith('+++ b/')) { file = line.slice(6); continue; }
    if ((line.startsWith('+') || line.startsWith('-')) && file !== SELF) scanText(line, `history ${commit}:${file}`);
  }
}

const order = { CRITICAL: 0, HIGH: 1, CHECK: 2, INFO: 3 };
const rows = [...findings.values()].sort((a, b) => order[a.severity] - order[b.severity]);
for (const f of rows) {
  const locs = [...f.locations];
  console.log(`${f.severity.padEnd(9)} ${f.type.padEnd(28)} fp=${f.fingerprint} ${f.extra.padEnd(10)} ${locs.slice(0, 5).join(', ')}${locs.length > 5 ? ` (+${locs.length - 5} more)` : ''}`);
}
const blocking = rows.filter((f) => f.severity === 'CRITICAL' || f.severity === 'HIGH');
console.log(`\nScanned ${scanned} files. ${rows.length} distinct finding(s); ${blocking.length} blocking (CRITICAL/HIGH).`);
console.log('INFO = publishable/anon keys (public by design). Values are never printed.');
if (blocking.length) process.exitCode = 1;
