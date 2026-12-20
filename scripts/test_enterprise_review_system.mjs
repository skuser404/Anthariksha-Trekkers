/**
 * Independent Verification Suite for the Enterprise Traveller Review,
 * ISO/IEC 18004 QR Encoder, Vector PDF Exporter, CSV Security & SQL Hardening.
 *
 *   node scripts/test_enterprise_review_system.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  QR_VERSION_SPEC,
  computeFormatBits,
  encodeQrMatrix,
  renderQrSvg,
  verifyQrMatrix
} from '../src/lib/qrCode.js';
import {
  BRAND_TAGLINE,
  QR_SCAN_INSTRUCTION,
  buildLeaderIdCardPdfBytes
} from '../src/lib/idCardExport.js';
import {
  buildCertificateExcelCsv,
  computeCategoryAverage,
  normalizeCertificateName,
  normalizeStarOrNull,
  resolvePublicReviewerName,
  sanitizeReviewText,
  validateDetailedReviewPayload
} from '../src/lib/reviewCompliance.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL: ${name}\n  ${err?.stack || err?.message || err}`);
  }
}

// ── Independent ISO/IEC 18004 QR Decoder & GF(256) Syndrome Verifier ──────────
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
}
function gfMul(a, b) {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}
function polyEval(coeffs, x) {
  let y = coeffs[0];
  for (let i = 1; i < coeffs.length; i += 1) y = gfMul(y, x) ^ coeffs[i];
  return y;
}

const DECODER_MASKS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
];

function independentDecodeQr(modules) {
  const size = modules.length;
  const version = (size - 17) / 4;
  const spec = QR_VERSION_SPEC[version];
  assert.ok(spec, `Unsupported decoded size ${size}`);

  // Read Format Info around top-left finder
  let rawFmt = 0;
  for (let i = 0; i < 15; i += 1) {
    const r = i < 6 ? i : i < 8 ? i + 1 : size - 15 + i;
    rawFmt |= (modules[r][8] & 1) << i;
  }
  const unmaskedFmt = rawFmt ^ 0b101010000010010;
  const eccLevelBits = (unmaskedFmt >> 13) & 0b11;
  const maskId = (unmaskedFmt >> 10) & 0b111;
  assert.equal(eccLevelBits, 0b00, 'Expected ECC Level M (00)');
  assert.equal(rawFmt, computeFormatBits(maskId), 'Format BCH bits mismatch');

  // Build independent reserved map
  const reserved = Array.from({ length: size }, () => new Uint8Array(size));
  const markBox = (r0, c0, h, w) => {
    for (let r = Math.max(0, r0); r < Math.min(size, r0 + h); r += 1) {
      for (let c = Math.max(0, c0); c < Math.min(size, c0 + w); c += 1) reserved[r][c] = 1;
    }
  };
  markBox(0, 0, 9, 9); // top-left finder + sep + format
  markBox(0, size - 8, 9, 8); // top-right
  markBox(size - 8, 0, 8, 9); // bottom-left
  for (let i = 8; i < size - 8; i += 1) {
    reserved[6][i] = 1;
    reserved[i][6] = 1;
  }
  for (const r of spec.align) {
    for (const c of spec.align) {
      const overlaps = (r <= 8 && c <= 8) || (r <= 8 && c >= size - 9) || (r >= size - 9 && c <= 8);
      if (!overlaps) markBox(r - 2, c - 2, 5, 5);
    }
  }
  if (version >= 7) {
    markBox(0, size - 11, 6, 3);
    markBox(size - 11, 0, 3, 6);
  }

  const bits = [];
  const maskFn = DECODER_MASKS[maskId];
  let upward = true;
  for (let rightCol = size - 1; rightCol > 0; rightCol -= 2) {
    if (rightCol === 6) rightCol -= 1;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (const dc of [0, -1]) {
        const c = rightCol + dc;
        if (!reserved[r][c]) {
          let bit = modules[r][c] & 1;
          if (maskFn(r, c)) bit ^= 1;
          bits.push(bit);
        }
      }
    }
    upward = !upward;
  }

  const totalCodewords = spec.dataBytes + spec.blocks.length * spec.ecPerBlock;
  const codewords = [];
  for (let i = 0; i < totalCodewords; i += 1) {
    let cw = 0;
    for (let b = 0; b < 8; b += 1) cw = (cw << 1) | bits[i * 8 + b];
    codewords.push(cw);
  }

  // De-interleave data & EC blocks
  const dataBlocks = spec.blocks.map((len) => new Array(len));
  const maxD = Math.max(...spec.blocks);
  let pos = 0;
  for (let i = 0; i < maxD; i += 1) {
    for (let b = 0; b < spec.blocks.length; b += 1) {
      if (i < spec.blocks[b]) dataBlocks[b][i] = codewords[pos++];
    }
  }
  const ecBlocks = spec.blocks.map(() => new Array(spec.ecPerBlock));
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (let b = 0; b < spec.blocks.length; b += 1) {
      ecBlocks[b][i] = codewords[pos++];
    }
  }

  // Verify Reed-Solomon zero syndromes for EVERY block
  for (let b = 0; b < spec.blocks.length; b += 1) {
    const fullBlock = [...dataBlocks[b], ...ecBlocks[b]];
    for (let root = 0; root < spec.ecPerBlock; root += 1) {
      const syn = polyEval(fullBlock, GF_EXP[root]);
      assert.equal(syn, 0, `Non-zero RS syndrome in block ${b} root ${root}`);
    }
  }

  // Reconstruct data bitstream & decode Byte mode UTF-8 payload
  const dataBits = [];
  for (const cw of dataBlocks.flat()) {
    for (let b = 7; b >= 0; b -= 1) dataBits.push((cw >> b) & 1);
  }
  const take = (n) => {
    let v = 0;
    for (let i = 0; i < n; i += 1) v = (v << 1) | dataBits.shift();
    return v;
  };
  const mode = take(4);
  assert.equal(mode, 0b0100, 'Expected Byte mode (0100)');
  const count = take(8);
  const outBytes = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) outBytes[i] = take(8);
  return { version, maskId, decoded: new TextDecoder().decode(outBytes) };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

await test('QR: encodes & independently decodes V1..V8 across normal URLs, long URLs, UTF-8, special chars & 152-byte max', () => {
  const cases = [
    ['V1 short URL', 'https://at.in', 1],
    ['Normal leader QR URL', 'https://antharikshatrekkers.com/review?leader=AbCdEfGhIjKlMnOpQrStUvWxYz0123456789', 5],
    ['Special chars query', 'https://antharikshatrekkers.com/review?leader=X_1-2&tag=ny27+kudremukh&step=3', 5],
    ['UTF-8 multilingual', 'नमस्ते 🏔️ Anthariksha Trekkers — G. Sunil Kumar & Anushka', 4],
    ['Long URL (130 chars)', 'https://antharikshatrekkers.com/review?leader=' + 'A1b2C3d4_'.repeat(9), 7],
    ['Exact max capacity (152 UTF-8 bytes)', 'https://antharikshatrekkers.com/r/' + 'k'.repeat(118), 8]
  ];
  for (const [label, payload, expectedMinVersion] of cases) {
    const qr = encodeQrMatrix(payload);
    assert.ok(qr.version >= expectedMinVersion, `${label} version ${qr.version}`);
    const check = verifyQrMatrix(qr);
    assert.equal(check.ok, true, `${label}: ${check.reason}`);
    const { decoded } = independentDecodeQr(qr.modules);
    assert.equal(decoded, payload, `Decoded payload mismatch for ${label}`);
    const svg = renderQrSvg(qr);
    assert.match(svg, /^<svg [^>]*viewBox="0 0 \d+ \d+"/);
  }
});

await test('QR: rejects empty, non-string and >152-byte overflow payloads cleanly', () => {
  assert.throws(() => encodeQrMatrix(''), /empty/i);
  assert.throws(() => encodeQrMatrix(null), /non-empty string/i);
  assert.throws(() => encodeQrMatrix('x'.repeat(153)), /exceeds supported length/i);
  // Multi-byte UTF-8 overflow (51 three-byte chars = 153 bytes)
  assert.throws(() => encodeQrMatrix('✓'.repeat(51)), /exceeds supported length/i);
});

await test('QR: verifyQrMatrix catches corrupted finder/separator, timing, alignment, format, version & dimensions', () => {
  const baseV7 = encodeQrMatrix('https://antharikshatrekkers.com/review?leader=' + 'Z'.repeat(80));
  assert.equal(baseV7.version >= 7, true);
  assert.equal(verifyQrMatrix(baseV7).ok, true);

  const clone = () => ({ ...baseV7, modules: baseV7.modules.map((r) => [...r]) });

  // Bad dimension / version mismatch
  assert.equal(verifyQrMatrix({ ...clone(), size: 21 }).ok, false);
  assert.equal(verifyQrMatrix({ ...clone(), version: 99 }).ok, false);

  // Non-binary module value
  const badCell = clone(); badCell.modules[10][10] = 2;
  assert.equal(verifyQrMatrix(badCell).ok, false);

  // Corrupted finder separator
  const badSep = clone(); badSep.modules[7][0] = 1;
  assert.equal(verifyQrMatrix(badSep).ok, false);

  // Corrupted timing bit
  const badTim = clone(); badTim.modules[6][9] ^= 1;
  assert.equal(verifyQrMatrix(badTim).ok, false);

  // Corrupted alignment center (V7 center at (22, 22))
  const badAlign = clone(); badAlign.modules[22][22] = 0;
  assert.equal(verifyQrMatrix(badAlign).ok, false);

  // Corrupted dark module
  const badDark = clone(); badDark.modules[baseV7.size - 8][8] = 0;
  assert.equal(verifyQrMatrix(badDark).ok, false);

  // Corrupted format BCH bit
  const badFmt = clone(); badFmt.modules[0][8] ^= 1;
  assert.equal(verifyQrMatrix(badFmt).ok, false);

  // Corrupted V7 version info bit
  const badVer = clone(); badVer.modules[0][baseV7.size - 11] ^= 1;
  assert.equal(verifyQrMatrix(badVer).ok, false);
});

await test('PDF: independent byte-offset PDF parser validates xref table, lengths, colors, tagline, and decodes vector QR rects', () => {
  const url = 'https://antharikshatrekkers.com/review?leader=kY7_xQmP9zR2vT8wL4nN6bC1fH5jK3';
  const bytes = buildLeaderIdCardPdfBytes({ url, leaderName: 'Hari Krishna — Lead' });
  const raw = Buffer.from(bytes);

  assert.equal(raw.subarray(0, 8).toString('latin1'), '%PDF-1.4');
  const txt = raw.toString('latin1');
  assert.match(txt, /%%EOF\s*$/);

  const sxMatch = txt.match(/startxref\n(\d+)\n%%EOF/);
  assert.ok(sxMatch, 'Missing startxref');
  const xrefPos = Number(sxMatch[1]);
  assert.equal(raw.subarray(xrefPos, xrefPos + 5).toString('latin1'), 'xref\n', 'xref exact byte offset');

  // Verify every object byte offset recorded in xref matches actual byte position in buffer
  const xrefBlock = txt.slice(xrefPos, txt.indexOf('trailer\n', xrefPos));
  const entries = [...xrefBlock.matchAll(/(\d{10}) (\d{5}) ([fn]) /g)];
  assert.equal(entries.length, 8, 'Header 0 + 7 PDF objects');
  for (let i = 1; i < entries.length; i += 1) {
    const off = Number(entries[i][1]);
    assert.equal(entries[i][3], 'n');
    const objPrefix = `${i} 0 obj\n`;
    assert.equal(raw.subarray(off, off + objPrefix.length).toString('latin1'), objPrefix, `Object ${i} byte offset`);
  }

  // Verify Catalog, Pages, MediaBox and exact Content Stream length
  assert.match(txt, /\/Type \/Catalog \/Pages 2 0 R/);
  assert.match(txt, /\/MediaBox \[0 0 420 595\]/);
  const lenMatch = txt.match(/4 0 obj\n<< \/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/);
  assert.ok(lenMatch, 'Missing object 4 content stream');
  const declaredLen = Number(lenMatch[1]);
  const streamText = lenMatch[2];
  assert.equal(Buffer.byteLength(streamText, 'utf8'), declaredLen, 'Exact stream byte length');

  // Verify Navy #0B1A33, Gold #D4A843, exact tagline & leader name
  assert.match(streamText, /0\.0431 0\.1020 0\.2000 rg/);
  assert.match(streamText, /0\.8314 0\.6588 0\.2627 R[gG]/);
  assert.ok(streamText.includes(BRAND_TAGLINE), 'Brand tagline rendered');
  assert.ok(streamText.includes(QR_SCAN_INSTRUCTION), 'Scan instruction rendered');
  assert.ok(streamText.includes('Hari Krishna - Lead'), 'Sanitized leader name rendered');

  // Reconstruct QR matrix solely from the PDF's vector rectangle draw commands and decode it!
  const qrCmdSection = streamText.slice(streamText.indexOf('0.0431 0.1020 0.2000 rg', streamText.indexOf('1 1 1 rg')));
  const rectCmds = [...qrCmdSection.matchAll(/^(\d+\.\d{3}) (\d+\.\d{3}) (\d+\.\d{3}) (\d+\.\d{3}) re f$/gm)];
  assert.ok(rectCmds.length > 200, 'Vector QR modules rendered in PDF');

  const expectedQr = encodeQrMatrix(url);
  const plateSize = 188;
  const pageW = 420;
  const cy = (595 - 436) / 2;
  const px = (pageW - plateSize) / 2;
  const py = cy + 90;
  const quiet = 4;
  const cell = plateSize / (expectedQr.size + quiet * 2);

  const extracted = Array.from({ length: expectedQr.size }, () => new Array(expectedQr.size).fill(0));
  for (const m of rectCmds) {
    const rx = Number(m[1]);
    const ry = Number(m[2]);
    const col = Math.round((rx - px) / cell - quiet);
    const row = Math.round((py + plateSize - ry) / cell - quiet - 1);
    assert.ok(row >= 0 && row < expectedQr.size && col >= 0 && col < expectedQr.size);
    extracted[row][col] = 1;
  }
  const { decoded } = independentDecodeQr(extracted);
  assert.equal(decoded, url, 'PDF vector QR decodes directly back to exact original URL');
});

await test('CSV & Compliance: blocks formula injection, preserves Unicode, deduplicates, enforces N/A & Anonymous', () => {
  const csv = buildCertificateExcelCsv([
    {
      review_id: 'r1',
      booking_ref: '=CMD|" /C calc"!A0',
      trek_name: 'Kudremukh — Peak',
      batch_label: 'NY-2027',
      certificate_full_name: '  =HYPERLINK("http://evil") ',
      certificate_email: 'user@example.com',
      moderation_status: 'pending',
      submitted_at: '2026-12-18T10:00:00Z'
    },
    {
      // duplicate review_id should be ignored
      review_id: 'r1',
      booking_ref: 'AT-DUP',
      trek_name: 'Duplicate',
      certificate_full_name: 'Duplicate'
    },
    {
      review_id: 'r2',
      booking_ref: 'AT-102',
      trek_name: 'Kyatanamakki',
      batch_label: 'Dec 2026',
      certificate_full_name: 'Anushka S.',
      certificate_email: '   +anushka@example.com',
      moderation_status: 'approved',
      submitted_at: '2026-12-18T11:00:00Z'
    }
  ]);
  assert.ok(csv.startsWith('\uFEFF'), 'UTF-8 BOM present for Excel');
  const rows = csv.slice(1).split('\r\n');
  assert.equal(rows.length, 3, 'Header + 2 deduplicated rows');
  assert.ok(!rows[1].startsWith('='));
  assert.ok(rows[1].includes("'=CMD"));
  assert.ok(rows[1].includes("'  =HYPERLINK"));
  assert.ok(rows[2].includes("'   +anushka@example.com"));

  assert.equal(normalizeStarOrNull('not_applicable'), null);
  assert.equal(normalizeStarOrNull(0), null);
  assert.equal(computeCategoryAverage([{ bus_rating: 5 }, { bus_rating: null }, { bus_rating: 0 }, { bus_rating: 3 }], 'bus_rating').average, 4);
  assert.equal(resolvePublicReviewerName({ reviewer_name: 'Riya', public_name_consent: false }), 'Anonymous');
  assert.equal(resolvePublicReviewerName({ reviewer_name: 'Riya', public_name_consent: true }), 'Riya');
  assert.equal(sanitizeReviewText('<b>Hello</b>', 50), 'bHello/b');
  assert.equal(normalizeCertificateName('  G.   Sunil  Kumar '), 'G. Sunil Kumar');
  assert.ok(validateDetailedReviewPayload({ booking_id: 'b1', rating: 5, certificate_full_name: 'Name' })?.includes('email'));
});

await test('Security & SQL 96/96R/97: hashed tokens, expiry, ownership photo guard, consent fix & referrer scrubbing', () => {
  const m96 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql');
  const r96 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/96R_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_ROLLBACK.sql');
  const v97 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/97_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_VERIFICATION.sql');

  // QR token hash-only storage & lookup + expiry
  assert.match(m96, /token_hash text not null unique/);
  assert.doesNotMatch(m96, /\btoken text not null unique\b/);
  assert.match(m96, /expires_at timestamptz not null default/);
  assert.match(m96, /encode\(extensions\.digest\(convert_to\(.*'UTF8'\), 'sha256'\), 'hex'\)/);
  assert.doesNotMatch(m96, /grant select on table public\.review_qr_tokens/i, 'Never grant SELECT * on QR table');

  // Legacy consent fix & photo ownership check
  assert.match(m96, /submit_trek_review[\s\S]*?p_permission_granted => coalesce\(p_permission_granted, false\)/);
  assert.match(m96, /'\^reviews\/' \|\| v_uid::text \|\| '\/\[A-Za-z0-9\._-\]\+\\\.\(jpg\|jpeg\|png\|webp\)\$'/);

  // Cooldown clear only on delete & concurrency lock
  assert.match(m96, /pg_advisory_xact_lock/);
  assert.match(m96, /delete from public\.review_account_cooldowns where active_review_id = p_review_id/);

  // Rollback restores prior RPCs & anon column grants
  for (const fn of ['fn_testimonials_guard', 'get_my_review_eligibility', 'submit_trek_review', 'admin_delete_trek_review', 'get_public_trek_reviews']) {
    assert.ok(r96.includes(`create or replace function public.${fn}`), `96R restores ${fn}`);
  }
  // Verification strictly read-only
  const vCode = v97.replace(/--[^\n]*/g, '');
  assert.ok(!/\b(insert|update|delete|alter|create|drop|grant|revoke|truncate)\b/i.test(vCode), '97 verification is strictly read-only');
  assert.match(vCode, /from pg_proc p/);

  // Client token scrubbing & safe rotation order
  const revPage = read('src/modules/reviews/ReviewPage.jsx');
  assert.match(revPage, /window\.history\.replaceState/);
  const qrPanel = read('src/admin/editors/ReviewQrAndExportPanel.jsx');
  assert.match(qrPanel, /revokeExisting:\s*false/);
  const vercel = read('vercel.json');
  assert.match(vercel, /"source": "\/review"[\s\S]*?"Referrer-Policy",\s*"value": "no-referrer"/);
});

console.log(`\nALL FINISHED: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
