/**
 * Parses staging SQL steps 15–22 with the real PostgreSQL 17 parser (libpg_query).
 *   npm run validate:sql
 *
 * Optional dependency (not installed by default):
 *   npm install --save-dev --save-exact @libpg-query/parser@17.8.0
 * Without it the script prints SKIPPED and exits 0 — it never reports a pass it did not run.
 *
 * Checks: whole-file parse; every PL/pgSQL function and DO body; every LANGUAGE sql
 * body; every $p$...$p$ / format('create policy ...') dynamic-SQL text.
 * It cannot check that referenced tables / columns exist (no database is used).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// ANTH_SQL_DIR lets a copy of this script run from a folder where the parser is installed.
const SQL_DIR = process.env.ANTH_SQL_DIR || path.join(ROOT, 'ANTHARIKSHA_STAGING_SQL');
const STEPS = ['15_', '16_', '17_', '18_', '19_', '20_', '21_', '22_'];

let parser;
try {
  parser = await import('@libpg-query/parser');
} catch {
  console.log('SKIPPED: @libpg-query/parser is not installed (see the header of scripts/validate_sql.mjs).');
  process.exit(0);
}
const { loadModule, parseSync, parsePlPgSQLSync } = parser;
await loadModule();

const fill = (t) => t.replace(/%I/g, 'x_ident').replace(/%L/g, "'x'").replace(/%s/g, 'true');
let errors = 0;

for (const prefix of STEPS) {
  const name = fs.readdirSync(SQL_DIR).find((f) => f.startsWith(prefix) && f.endsWith('.sql'));
  const text = fs.readFileSync(path.join(SQL_DIR, name), 'utf8').replace(/\r\n/g, '\n');
  const buf = Buffer.from(text, 'utf8');
  let tree;
  try {
    tree = parseSync(text);
  } catch (err) {
    errors++;
    const pos = err.sqlDetails?.cursorPosition;
    // Error cursorPosition is a CHARACTER offset (statement locations are bytes).
    const line = pos != null ? text.slice(0, pos).split('\n').length : '?';
    console.log(`FAIL ${name}: ${err.message} (line ${line})`);
    continue;
  }
  let fns = 0, dos = 0, dyn = 0;
  for (const raw of tree.stmts) {
    // stmt_location / stmt_len are UTF-8 byte offsets.
    const loc = raw.stmt_location || 0;
    const stmtText = buf.subarray(loc, raw.stmt_len ? loc + raw.stmt_len : buf.length).toString('utf8');
    const line = buf.subarray(0, loc).toString('utf8').split('\n').length;
    const st = raw.stmt;
    if (st.CreateFunctionStmt) {
      fns++;
      const opts = (st.CreateFunctionStmt.options || []).map((o) => o.DefElem);
      const lang = opts.find((d) => d.defname === 'language')?.arg?.String?.sval;
      const body = opts.find((d) => d.defname === 'as')?.arg?.List?.items?.[0]?.String?.sval;
      const fname = st.CreateFunctionStmt.funcname.map((n) => n.String.sval).join('.');
      try {
        if (lang === 'plpgsql') parsePlPgSQLSync(stmtText);
        else if (lang === 'sql' && body != null) parseSync(body);
      } catch (err) {
        errors++;
        console.log(`FAIL ${name}:${line} ${lang} ${fname}: ${err.message}`);
      }
    }
    if (st.DoStmt) {
      dos++;
      const body = st.DoStmt.args.map((a) => a.DefElem).find((d) => d.defname === 'as')?.arg?.String?.sval || '';
      try {
        parsePlPgSQLSync(`create function pg_temp.x_do() returns void language plpgsql as $x_do$${body}$x_do$;`);
      } catch (err) {
        errors++;
        console.log(`FAIL ${name}:${line} DO block: ${err.message}`);
      }
      const texts = [
        ...[...body.matchAll(/\$p\$([\s\S]*?)\$p\$/g)].map((m) => m[1]),
        ...[...body.matchAll(/format\('((?:create|drop) (?:policy|trigger)[^']*(?:''[^']*)*)'/gi)].map((m) => m[1].replace(/''/g, "'"))
      ];
      for (const t of texts) {
        dyn++;
        try { parseSync(fill(t)); } catch (err) { errors++; console.log(`FAIL ${name}:${line} dynamic SQL: ${err.message}`); }
      }
    }
  }
  console.log(`OK   ${name}: ${tree.stmts.length} statements, ${fns} functions, ${dos} DO blocks, ${dyn} dynamic SQL texts`);
}
console.log(errors ? `\nFAILED: ${errors} parse error(s).` : '\nALL PASSED: steps 15–22 parse with the PostgreSQL 17 parser.');
if (errors) process.exitCode = 1;
