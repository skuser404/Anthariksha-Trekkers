#!/usr/bin/env node
/**
 * scripts/audit_platform_health.mjs — Zero-dependency repeatable CTO health & hygiene audit.
 * Strictly read-only. Never prints environment values or secrets.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function walk(dir, filterFn = () => true) {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) return [];
  const out = [];
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(rel, filterFn));
    else if (filterFn(rel)) out.push(rel);
  }
  return out;
}

const codeFiles = [
  ...walk('src', (f) => /\.(js|jsx|ts|tsx)$/.test(f)),
  ...walk('supabase/functions', (f) => /\.(js|ts)$/.test(f)),
];

let dangerousSinks = 0;
let legacyVercelRefs = 0;
let directSupabaseFrom = 0;
let directSupabaseRpc = 0;
let bareNoreferrer = 0;
const bareNoreferrerFiles = [];
let rawErrMessageSites = 0;
let consoleSites = 0;

for (const f of codeFiles) {
  const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith('//') || t.startsWith('*')) continue;
    if (/\b(eval\s*\(|new\s+Function\s*\(|\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML\s*\(|document\.write\s*\()/.test(t)) {
      dangerousSinks += 1;
    }
    if (/anthariksha-trekkers\.vercel\.app/i.test(t)) legacyVercelRefs += 1;
    if (f.startsWith('src')) {
      const mFrom = t.match(/\bsupabase\.from\s*\(/g);
      const mRpc = t.match(/\bsupabase\.rpc\s*\(/g);
      if (mFrom) directSupabaseFrom += mFrom.length;
      if (mRpc) directSupabaseRpc += mRpc.length;
      if (/rel="noreferrer"/.test(t)) {
        bareNoreferrer += 1;
        bareNoreferrerFiles.push(f);
      }
      if (/\b(?:err|error)\??\.message\b/.test(t)) rawErrMessageSites += 1;
      if (/\bconsole\.(?:log|warn|error|info|debug)\s*\(/.test(t)) consoleSites += 1;
    }
  }
}

const publicFiles = walk('public');
let publicBytes = 0;
const mediaBySize = [];
const spaceFilenames = [];
for (const f of publicFiles) {
  const st = fs.statSync(path.join(ROOT, f));
  publicBytes += st.size;
  mediaBySize.push({ file: f, mb: +(st.size / (1024 * 1024)).toFixed(2) });
  if (path.basename(f).includes(' ')) spaceFilenames.push(f);
}
mediaBySize.sort((a, b) => b.mb - a.mb);

const prodSql = walk('ANTHARIKSHA_PRODUCTION_SQL', (f) => f.endsWith('.sql'));
const stagingSql = walk('ANTHARIKSHA_STAGING_SQL', (f) => f.endsWith('.sql'));
const supabaseMigrations = walk('supabase/migrations', (f) => f.endsWith('.sql'));
const prodBeginCommit = prodSql.filter((f) => {
  if (f.includes('ROLLBACK')) return false;
  const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
  return /\bBEGIN\s*;/i.test(s) && /\bCOMMIT\s*;/i.test(s);
}).length;

const agentSkills = walk('.agents/skills', (f) => path.basename(f) === 'SKILL.md');
const claudeSkills = walk('.claude/skills', (f) => path.basename(f) === 'SKILL.md');
const techDocs = walk('docs/technology', (f) => f.endsWith('.md'));

const report = {
  codeFilesScanned: codeFiles.length,
  security: {
    dangerousSinks,
    legacyVercelRefs,
    bareNoreferrer,
    bareNoreferrerFiles: [...new Set(bareNoreferrerFiles)],
  },
  architecture: {
    directSupabaseFrom,
    directSupabaseRpc,
    rawErrMessageSites,
    consoleSites,
  },
  media: {
    publicFileCount: publicFiles.length,
    publicTotalMB: +(publicBytes / (1024 * 1024)).toFixed(2),
    filenamesWithSpaces: spaceFilenames.length,
    top5Largest: mediaBySize.slice(0, 5),
  },
  sqlInventory: {
    supabaseMigrations: supabaseMigrations.length,
    stagingSqlTotal: stagingSql.length,
    prodSqlTotal: prodSql.length,
    prodForwardWithBeginCommit: prodBeginCommit,
  },
  skillsAndDocs: {
    antigravitySkills: agentSkills.length,
    claudeSkillsPreserved: claudeSkills.length,
    docsTechnologyMarkdown: techDocs.length,
  },
};

console.log(JSON.stringify(report, null, 2));

if (dangerousSinks > 0) {
  console.error(`FAIL: Found ${dangerousSinks} dangerous DOM/code execution sink(s).`);
  process.exit(1);
}
if (legacyVercelRefs > 0) {
  console.error(`FAIL: Found ${legacyVercelRefs} legacy vercel.app reference(s).`);
  process.exit(1);
}
console.log('PASS: Static CTO platform health audit completed cleanly.');
