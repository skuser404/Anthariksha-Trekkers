/**
 * Pure ISO/IEC 18004 Byte-mode QR Code Encoder (Versions 1–8, ECC Level M).
 *
 * Implements full UTF-8 Byte mode with Reed-Solomon GF(256) (primitive poly 0x11d),
 * single/multi-block interleaving, finder + separator + timing + alignment patterns,
 * BCH format (all versions) & BCH version (V7–V8), ISO 8-mask selection with all four
 * N1–N4 penalty rules, and strict structural matrix verification.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(ecCount);
  for (const byte of data) {
    const factor = byte ^ res[0];
    res.copyWithin(0, 1);
    res[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let i = 0; i < ecCount; i += 1) {
        res[i] ^= gfMul(gen[i + 1], factor);
      }
    }
  }
  return res;
}

// Level M capacity table for Versions 1..8 (single/multi RS blocks per ISO/IEC 18004 Table 9)
export const QR_VERSION_SPEC = Object.freeze([
  null,
  { size: 21, dataBytes: 16, ecPerBlock: 10, blocks: [16], align: [] },
  { size: 25, dataBytes: 28, ecPerBlock: 16, blocks: [28], align: [6, 18] },
  { size: 29, dataBytes: 44, ecPerBlock: 26, blocks: [44], align: [6, 22] },
  { size: 33, dataBytes: 64, ecPerBlock: 18, blocks: [32, 32], align: [6, 26] },
  { size: 37, dataBytes: 86, ecPerBlock: 24, blocks: [43, 43], align: [6, 30] },
  { size: 41, dataBytes: 108, ecPerBlock: 16, blocks: [27, 27, 27, 27], align: [6, 34] },
  { size: 45, dataBytes: 124, ecPerBlock: 18, blocks: [31, 31, 31, 31], align: [6, 22, 38] },
  { size: 49, dataBytes: 154, ecPerBlock: 22, blocks: [38, 38, 39, 39], align: [6, 24, 42] }
]);

function selectVersion(byteLen) {
  if (byteLen <= 0) {
    throw new Error('QR payload cannot be empty.');
  }
  for (let v = 1; v < QR_VERSION_SPEC.length; v += 1) {
    // Byte mode header for V1..V9 is 4-bit mode + 8-bit char count (= 12 bits).
    // With 4-bit terminator + padding, byteLen UTF-8 bytes always require 2 + byteLen bytes.
    if (2 + byteLen <= QR_VERSION_SPEC[v].dataBytes) return v;
  }
  throw new Error('QR payload exceeds supported length (max 152 UTF-8 bytes).');
}

function buildCodewords(bytes, spec) {
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode indicator
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  const totalBits = spec.dataBytes * 8;
  const term = Math.min(4, totalBits - bits.length);
  for (let i = 0; i < term; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j += 1) v = (v << 1) | bits[i + j];
    data.push(v);
  }
  let padToggle = 0;
  while (data.length < spec.dataBytes) {
    data.push(padToggle % 2 === 0 ? 0xec : 0x11);
    padToggle += 1;
  }

  // Split into RS blocks & interleave data + error-correction codewords
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (const bLen of spec.blocks) {
    const slice = data.slice(offset, offset + bLen);
    offset += bLen;
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeEcc(slice, spec.ecPerBlock));
  }

  const interleaved = [];
  const maxD = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxD; i += 1) {
    for (const blk of dataBlocks) if (i < blk.length) interleaved.push(blk[i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (const ec of ecBlocks) interleaved.push(ec[i]);
  }
  return interleaved;
}

function makeEmptyMatrix(size) {
  return Array.from({ length: size }, () => new Int8Array(size).fill(-1));
}

function placeFinder(m, reserved, row, col) {
  const size = m.length;
  for (let r = -1; r <= 7; r += 1) {
    for (let c = -1; c <= 7; c += 1) {
      const rr = row + r;
      const cc = col + c;
      if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
      const on =
        r >= 0 && r <= 6 && c >= 0 && c <= 6 &&
        (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
      m[rr][cc] = on ? 1 : 0;
      reserved[rr][cc] = 1;
    }
  }
}

function placeAlignment(m, reserved, centerR, centerC) {
  for (let r = -2; r <= 2; r += 1) {
    for (let c = -2; c <= 2; c += 1) {
      if (reserved[centerR + r][centerC + c]) return;
    }
  }
  for (let r = -2; r <= 2; r += 1) {
    for (let c = -2; c <= 2; c += 1) {
      const on = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
      m[centerR + r][centerC + c] = on ? 1 : 0;
      reserved[centerR + r][centerC + c] = 1;
    }
  }
}

export function computeFormatBits(maskId) {
  // ECC Level M = 00
  const data = (0b00 << 3) | (maskId & 0b111);
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let bit = 14; bit >= 10; bit -= 1) {
    if ((rem >> bit) & 1) rem ^= poly << (bit - 10);
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

export function computeVersionBits(version) {
  if (version < 7) return 0;
  let rem = version << 12;
  const poly = 0b1111100100101;
  for (let bit = 17; bit >= 12; bit -= 1) {
    if ((rem >> bit) & 1) rem ^= poly << (bit - 12);
  }
  return (version << 12) | rem;
}

function formatPositions(size) {
  const stripA = []; // around top-left finder
  const stripB = []; // top-right & bottom-left
  for (let i = 0; i < 15; i += 1) {
    const rA = i < 6 ? i : i < 8 ? i + 1 : size - 15 + i;
    stripA.push([rA, 8]);
    const cB = i < 8 ? size - 1 - i : i < 9 ? 7 : 14 - i;
    stripB.push([8, cB]);
  }
  return { stripA, stripB };
}

function writeFormatInfo(m, maskId) {
  const size = m.length;
  const fmt = computeFormatBits(maskId);
  const { stripA, stripB } = formatPositions(size);
  for (let i = 0; i < 15; i += 1) {
    const bit = (fmt >> i) & 1;
    m[stripA[i][0]][stripA[i][1]] = bit;
    m[stripB[i][0]][stripB[i][1]] = bit;
  }
}

function writeVersionInfo(m, reserved, version) {
  if (version < 7) return;
  const bits = computeVersionBits(version);
  const size = m.length;
  for (let i = 0; i < 18; i += 1) {
    const bit = (bits >> i) & 1;
    const r = Math.floor(i / 3);
    const c = size - 11 + (i % 3);
    m[r][c] = bit;
    reserved[r][c] = 1;
    m[c][r] = bit;
    reserved[c][r] = 1;
  }
}

const MASK_FNS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
];

function penaltyScore(m) {
  const n = m.length;
  let score = 0;

  // N1: 5+ adjacent same-color modules row & col
  for (let r = 0; r < n; r += 1) {
    let runLen = 1;
    for (let c = 1; c < n; c += 1) {
      if (m[r][c] === m[r][c - 1]) runLen += 1;
      else {
        if (runLen >= 5) score += runLen - 2;
        runLen = 1;
      }
    }
    if (runLen >= 5) score += runLen - 2;
  }
  for (let c = 0; c < n; c += 1) {
    let runLen = 1;
    for (let r = 1; r < n; r += 1) {
      if (m[r][c] === m[r - 1][c]) runLen += 1;
      else {
        if (runLen >= 5) score += runLen - 2;
        runLen = 1;
      }
    }
    if (runLen >= 5) score += runLen - 2;
  }

  // N2: 2x2 same-color blocks
  for (let r = 0; r < n - 1; r += 1) {
    for (let c = 0; c < n - 1; c += 1) {
      const v = m[r][c];
      if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) score += 3;
    }
  }

  // N3: 1:1:3:1:1 finder-like sequence preceded or followed by 4 white modules
  const isPat = (line, start) =>
    line[start] === 1 &&
    line[start + 1] === 0 &&
    line[start + 2] === 1 &&
    line[start + 3] === 1 &&
    line[start + 4] === 1 &&
    line[start + 5] === 0 &&
    line[start + 6] === 1;
  const checkLineN3 = (line) => {
    let pts = 0;
    for (let i = 0; i <= n - 11; i += 1) {
      const leftPad = line[i] === 0 && line[i + 1] === 0 && line[i + 2] === 0 && line[i + 3] === 0 && isPat(line, i + 4);
      const rightPad = isPat(line, i) && line[i + 7] === 0 && line[i + 8] === 0 && line[i + 9] === 0 && line[i + 10] === 0;
      if (leftPad || rightPad) pts += 40;
    }
    return pts;
  };
  for (let r = 0; r < n; r += 1) score += checkLineN3(m[r]);
  const col = new Int8Array(n);
  for (let c = 0; c < n; c += 1) {
    for (let r = 0; r < n; r += 1) col[r] = m[r][c];
    score += checkLineN3(col);
  }

  // N4: Dark module balance around 50%
  let dark = 0;
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) if (m[r][c] === 1) dark += 1;
  }
  const pct = (dark * 100) / (n * n);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

/**
 * Generates an ISO/IEC 18004 QR matrix (`number[][]` of 0/1 modules, `size`, `version`, `mask`).
 */
export function encodeQrMatrix(text) {
  if (typeof text !== 'string' || !text.length) {
    throw new Error('QR payload must be a non-empty string.');
  }
  const utf8 = new TextEncoder().encode(text);
  const version = selectVersion(utf8.length);
  const spec = QR_VERSION_SPEC[version];
  const size = spec.size;
  const codewords = buildCodewords(utf8, spec);

  const base = makeEmptyMatrix(size);
  const reserved = Array.from({ length: size }, () => new Int8Array(size));

  placeFinder(base, reserved, 0, 0);
  placeFinder(base, reserved, 0, size - 7);
  placeFinder(base, reserved, size - 7, 0);

  for (const r of spec.align) {
    for (const c of spec.align) placeAlignment(base, reserved, r, c);
  }

  for (let i = 8; i < size - 8; i += 1) {
    if (!reserved[6][i]) { base[6][i] = i % 2 === 0 ? 1 : 0; reserved[6][i] = 1; }
    if (!reserved[i][6]) { base[i][6] = i % 2 === 0 ? 1 : 0; reserved[i][6] = 1; }
  }

  base[size - 8][8] = 1;
  reserved[size - 8][8] = 1;

  // Reserve version info cells (Versions 7+) before data placement
  if (version >= 7) writeVersionInfo(base, reserved, version);

  // Reserve format info cells
  const { stripA, stripB } = formatPositions(size);
  for (let i = 0; i < 15; i += 1) {
    reserved[stripA[i][0]][stripA[i][1]] = 1;
    reserved[stripB[i][0]][stripB[i][1]] = 1;
  }

  // Place codeword bits in zigzag columns (LSB remainder cells stay 0)
  const bitStream = [];
  for (const cw of codewords) {
    for (let b = 7; b >= 0; b -= 1) bitStream.push((cw >> b) & 1);
  }

  let bitIdx = 0;
  let upward = true;
  for (let rightCol = size - 1; rightCol > 0; rightCol -= 2) {
    if (rightCol === 6) rightCol -= 1;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (const dc of [0, -1]) {
        const c = rightCol + dc;
        if (!reserved[r][c]) {
          base[r][c] = bitIdx < bitStream.length ? bitStream[bitIdx] : 0;
          bitIdx += 1;
        }
      }
    }
    upward = !upward;
  }

  // Pick minimum-penalty mask
  let bestMask = 0;
  let bestScore = Infinity;
  let bestMatrix = null;
  for (let maskId = 0; maskId < 8; maskId += 1) {
    const candidate = base.map((row) => Int8Array.from(row));
    const fn = MASK_FNS[maskId];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!reserved[r][c] && fn(r, c)) candidate[r][c] ^= 1;
      }
    }
    writeFormatInfo(candidate, maskId);
    const score = penaltyScore(candidate);
    if (score < bestScore) {
      bestScore = score;
      bestMask = maskId;
      bestMatrix = candidate;
    }
  }

  return {
    version,
    size,
    mask: bestMask,
    modules: bestMatrix.map((row) => Array.from(row))
  };
}

/**
 * Rigorous structural ISO/IEC 18004 verifier:
 * validates dimensions, binary values, version-size pairing, finder + separator patterns,
 * timing patterns, alignment patterns, dark module, format BCH bits, and version BCH bits.
 */
export function verifyQrMatrix(qr) {
  if (!qr || typeof qr !== 'object') return { ok: false, reason: 'Missing QR matrix object' };
  const { version, size, mask, modules: m } = qr;
  const spec = Number.isInteger(version) ? QR_VERSION_SPEC[version] : null;
  if (!spec) return { ok: false, reason: 'Unsupported or invalid QR version' };
  if (!Number.isInteger(size) || size !== spec.size) {
    return { ok: false, reason: `Version/size mismatch: V${version} expects ${spec.size}, got ${size}` };
  }
  if (!Number.isInteger(mask) || mask < 0 || mask > 7) {
    return { ok: false, reason: 'Invalid QR mask index' };
  }
  if (!Array.isArray(m) || m.length !== size) {
    return { ok: false, reason: 'Invalid matrix row dimensions' };
  }
  for (let r = 0; r < size; r += 1) {
    if (!Array.isArray(m[r]) || m[r].length !== size) {
      return { ok: false, reason: `Invalid matrix column dimensions at row ${r}` };
    }
    for (let c = 0; c < size; c += 1) {
      if (m[r][c] !== 0 && m[r][c] !== 1) {
        return { ok: false, reason: `Invalid module value at (${r},${c})` };
      }
    }
  }

  const checkFinderAndSep = (r0, c0) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const rr = r0 + r;
        const cc = c0 + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const expected =
          r >= 0 && r <= 6 && c >= 0 && c <= 6 &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4))
            ? 1
            : 0;
        if (m[rr][cc] !== expected) return false;
      }
    }
    return true;
  };
  if (!checkFinderAndSep(0, 0) || !checkFinderAndSep(0, size - 7) || !checkFinderAndSep(size - 7, 0)) {
    return { ok: false, reason: 'Finder or separator pattern verification failed' };
  }

  for (let i = 8; i < size - 8; i += 1) {
    const exp = i % 2 === 0 ? 1 : 0;
    if (m[6][i] !== exp || m[i][6] !== exp) {
      return { ok: false, reason: 'Timing pattern verification failed' };
    }
  }

  // Alignment patterns (skip corners overlapping finders)
  for (const cr of spec.align) {
    for (const cc of spec.align) {
      const overlapsFinder = (cr <= 8 && cc <= 8) || (cr <= 8 && cc >= size - 9) || (cr >= size - 9 && cc <= 8);
      if (overlapsFinder) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const exp = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0) ? 1 : 0;
          if (m[cr + dr][cc + dc] !== exp) {
            return { ok: false, reason: `Alignment pattern check failed at (${cr},${cc})` };
          }
        }
      }
    }
  }

  if (m[size - 8][8] !== 1) return { ok: false, reason: 'Dark module check failed' };

  const expectedFmt = computeFormatBits(mask);
  const { stripA, stripB } = formatPositions(size);
  for (let i = 0; i < 15; i += 1) {
    const bit = (expectedFmt >> i) & 1;
    if (m[stripA[i][0]][stripA[i][1]] !== bit || m[stripB[i][0]][stripB[i][1]] !== bit) {
      return { ok: false, reason: 'Format information BCH verification failed' };
    }
  }

  if (version >= 7) {
    const expectedVer = computeVersionBits(version);
    for (let i = 0; i < 18; i += 1) {
      const bit = (expectedVer >> i) & 1;
      const r = Math.floor(i / 3);
      const c = size - 11 + (i % 3);
      if (m[r][c] !== bit || m[c][r] !== bit) {
        return { ok: false, reason: 'Version information BCH verification failed' };
      }
    }
  }

  return { ok: true, size, version, mask };
}

/** Renders crisp inline SVG string with standard 4-module white quiet zone. */
export function renderQrSvg(qr, { fg = '#0B1A33', bg = '#FFFFFF', quietZone = 4 } = {}) {
  const n = qr.size;
  const total = n + quietZone * 2;
  const rects = [];
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (qr.modules[r][c] === 1) {
        rects.push(`<rect x="${c + quietZone}" y="${r + quietZone}" width="1" height="1" />`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="Scannable review QR code"><rect width="${total}" height="${total}" fill="${bg}"/><g fill="${fg}">${rects.join('')}</g></svg>`;
}
