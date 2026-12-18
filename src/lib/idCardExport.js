/**
 * Print-ready Trek Leader QR & ID-Card Back Exports (PNG & Vector PDF-1.4).
 *
 * Strictly verifies the generated QR matrix before producing downloadable assets;
 * enforces Anthariksha Trekkers Navy (#0B1A33) & Gold (#D4A843) branding with
 * exact tagline "Born to Trek, Built to Explore" and ISO 18004 4-module quiet zone.
 */
import { encodeQrMatrix, verifyQrMatrix } from './qrCode.js';

export const BRAND_TAGLINE = 'Born to Trek, Built to Explore';
export const QR_SCAN_INSTRUCTION = 'Scan to Share Your Trek Experience';

const NAVY_HEX = '#0B1A33';
const GOLD_HEX = '#D4A843';

function safePdfStr(val) {
  return String(val ?? '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Approximate Helvetica proportional character width factor for crisp PDF centering. */
function estimateHelveticaWidth(text, fontSize, bold = false) {
  let units = 0;
  for (const ch of text) {
    if ('il.,;:|!\' '.includes(ch)) units += 0.28;
    else if ('MW@#%&QGO'.includes(ch)) units += bold ? 0.82 : 0.78;
    else if (ch >= 'A' && ch <= 'Z') units += bold ? 0.68 : 0.65;
    else units += bold ? 0.54 : 0.50;
  }
  return units * fontSize;
}

export function buildVerifiedQrPayload(url) {
  const qr = encodeQrMatrix(url);
  const check = verifyQrMatrix(qr);
  if (!check.ok) {
    throw new Error(`QR verification failed: ${check.reason}`);
  }
  return { qr, verification: check };
}

function drawFallbackCompassEmblem(ctx, cx, cy, r) {
  ctx.save();
  ctx.fillStyle = '#0E2242';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = GOLD_HEX;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.45, cy + r * 0.35);
  ctx.lineTo(cx, cy - r * 0.45);
  ctx.lineTo(cx + r * 0.45, cy + r * 0.35);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

/**
 * Generates a high-DPI PNG Blob of either the standalone QR code (`mode: 'qr'`)
 * or the complete Navy (#0B1A33) & Gold (#D4A843) Trek Leader ID card back (`mode: 'idcard'`).
 */
export async function buildQrPngBlob({ url, leaderName, mode = 'idcard', logoSrc = '/images/logo.png' }) {
  if (typeof document === 'undefined') throw new Error('PNG export requires a browser canvas.');
  const { qr } = buildVerifiedQrPayload(url);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const canvasToPngBlob = () =>
    new Promise((resolve, reject) => {
      try {
        canvas.toBlob((blob) => {
          if (!blob) reject(new Error('Canvas failed to encode PNG blob.'));
          else resolve(blob);
        }, 'image/png');
      } catch (err) {
        reject(new Error(err?.message || 'Canvas export blocked (tainted canvas).'));
      }
    });

  if (mode === 'qr') {
    const px = 960;
    const quiet = 4; // ISO 18004 standard 4-module quiet zone
    const totalMods = qr.size + quiet * 2;
    const scale = Math.max(8, Math.floor(px / totalMods));
    const out = totalMods * scale;
    canvas.width = out;
    canvas.height = out;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, out, out);
    ctx.fillStyle = NAVY_HEX;
    for (let r = 0; r < qr.size; r += 1) {
      for (let c = 0; c < qr.size; c += 1) {
        if (qr.modules[r][c] === 1) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
    return canvasToPngBlob();
  }

  // Portrait CR80-proportioned ID-card back @ 300+ DPI equivalent (720 x 1120)
  const W = 720;
  const H = 1120;
  canvas.width = W;
  canvas.height = H;

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, NAVY_HEX);
  grad.addColorStop(1, '#0F2547');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = GOLD_HEX;
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, W - 48, H - 48);
  ctx.strokeStyle = 'rgba(212, 168, 67, 0.38)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 36, W - 72, H - 72);

  let logoImg = null;
  if (logoSrc) {
    logoImg = await new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, 3500);
      const img = new Image();
      if (/^https?:\/\//i.test(logoSrc) && typeof window !== 'undefined' && !logoSrc.startsWith(window.location.origin)) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(img);
      };
      img.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(null);
      };
      img.src = logoSrc;
    });
  }

  if (logoImg) {
    try {
      ctx.save();
      ctx.beginPath();
      ctx.arc(W / 2, 128, 48, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(logoImg, W / 2 - 48, 80, 96, 96);
      ctx.restore();
      ctx.strokeStyle = GOLD_HEX;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(W / 2, 128, 49, 0, Math.PI * 2);
      ctx.stroke();
    } catch {
      drawFallbackCompassEmblem(ctx, W / 2, 128, 48);
    }
  } else {
    drawFallbackCompassEmblem(ctx, W / 2, 128, 48);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#F7F1E1';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('ANTHARIKSHA TREKKERS', W / 2, 224);

  ctx.fillStyle = '#E6C265';
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillText(BRAND_TAGLINE, W / 2, 260);

  ctx.strokeStyle = GOLD_HEX;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(140, 290);
  ctx.lineTo(W - 140, 290);
  ctx.stroke();

  ctx.fillStyle = 'rgba(247, 241, 225, 0.72)';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('TREK LEADER', W / 2, 338);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.fillText(String(leaderName || 'Trek Leader').slice(0, 36), W / 2, 392);

  // White plate with >= 4-module quiet zone around crisp navy QR modules
  const plateSize = 468;
  const plateX = (W - plateSize) / 2;
  const plateY = 434;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(plateX, plateY, plateSize, plateSize);

  const quiet = 4;
  const totalMods = qr.size + quiet * 2;
  const cell = Math.floor(plateSize / totalMods);
  const qrDraw = totalMods * cell;
  const qrX = (W - qrDraw) / 2;
  const qrY = plateY + (plateSize - qrDraw) / 2;
  ctx.fillStyle = NAVY_HEX;
  for (let r = 0; r < qr.size; r += 1) {
    for (let c = 0; c < qr.size; c += 1) {
      if (qr.modules[r][c] === 1) {
        ctx.fillRect(qrX + (c + quiet) * cell, qrY + (r + quiet) * cell, cell, cell);
      }
    }
  }

  ctx.fillStyle = '#E6C265';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(QR_SCAN_INSTRUCTION, W / 2, 962);

  ctx.fillStyle = 'rgba(247, 241, 225, 0.74)';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Verified Feedback · Rating & Certificate Request', W / 2, 1004);

  return canvasToPngBlob();
}

/**
 * Pure vector `%PDF-1.4` Uint8Array builder for print-ready Trek Leader ID-card back.
 * Uses exact UTF-8 byte offsets via TextEncoder for valid xref/trailer/stream lengths.
 */
export function buildLeaderIdCardPdfBytes({ url, leaderName }) {
  const { qr } = buildVerifiedQrPayload(url);
  const encoder = new TextEncoder();

  // A5 portrait centered print sheet (420 x 595 pt)
  const pageW = 420;
  const pageH = 595;
  const cardW = 280;
  const cardH = 436;
  const cx = (pageW - cardW) / 2;
  const cy = (pageH - cardH) / 2;

  const cmds = [];
  // Navy background (#0B1A33 = 11/255, 26/255, 51/255)
  cmds.push('0.0431 0.1020 0.2000 rg');
  cmds.push(`${cx} ${cy} ${cardW} ${cardH} re f`);

  // Gold outer & inner frame (#D4A843 = 212/255, 168/255, 67/255)
  cmds.push('0.8314 0.6588 0.2627 RG 1.8 w');
  cmds.push(`${cx + 10} ${cy + 10} ${cardW - 20} ${cardH - 20} re S`);
  cmds.push('0.8314 0.6588 0.2627 RG 0.6 w');
  cmds.push(`${cx + 15} ${cy + 15} ${cardW - 30} ${cardH - 30} re S`);

  const centerText = (font, size, yPos, text, rgb, bold = false) => {
    const clean = safePdfStr(text);
    const width = estimateHelveticaWidth(clean, size, bold);
    const tx = pageW / 2 - width / 2;
    cmds.push(`${rgb} rg BT ${font} ${size} Tf ${tx.toFixed(2)} ${yPos.toFixed(2)} Td (${clean}) Tj ET`);
  };

  centerText('/F2', 14, cy + cardH - 52, 'ANTHARIKSHA TREKKERS', '0.9686 0.9451 0.8824', true);
  centerText('/F3', 10, cy + cardH - 70, BRAND_TAGLINE, '0.8314 0.6588 0.2627', false);

  cmds.push('0.8314 0.6588 0.2627 RG 1 w');
  cmds.push(`${cx + 52} ${cy + cardH - 84} m ${cx + cardW - 52} ${cy + cardH - 84} l S`);

  centerText('/F2', 8.5, cy + cardH - 108, 'TREK LEADER', '0.8314 0.6588 0.2627', true);
  centerText('/F2', 18, cy + cardH - 134, String(leaderName || 'Trek Leader'), '1 1 1', true);

  // White plate with standard 4-module quiet zone and crisp navy vector QR rectangles
  const plateSize = 188;
  const px = (pageW - plateSize) / 2;
  const py = cy + 90;
  cmds.push('1 1 1 rg');
  cmds.push(`${px} ${py} ${plateSize} ${plateSize} re f`);

  const quiet = 4;
  const totalMods = qr.size + quiet * 2;
  const cell = plateSize / totalMods;
  cmds.push('0.0431 0.1020 0.2000 rg');
  for (let r = 0; r < qr.size; r += 1) {
    for (let c = 0; c < qr.size; c += 1) {
      if (qr.modules[r][c] === 1) {
        const rx = px + (c + quiet) * cell;
        const ry = py + plateSize - (r + quiet + 1) * cell;
        cmds.push(`${rx.toFixed(3)} ${ry.toFixed(3)} ${cell.toFixed(3)} ${cell.toFixed(3)} re f`);
      }
    }
  }

  centerText('/F2', 10.5, cy + 56, QR_SCAN_INSTRUCTION, '0.8314 0.6588 0.2627', true);
  centerText('/F1', 8, cy + 36, 'Verified Trek Feedback & Certificate Request', '0.8500 0.8500 0.8500', false);

  const streamContent = cmds.join('\n');
  const streamBytes = encoder.encode(streamContent);

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 7 0 R >> >> >>`,
    `<< /Length ${streamBytes.length} >>\nstream\n${streamContent}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique >>'
  ];

  // Assemble exact byte chunks (standard %PDF-1.4 header + ASCII/UTF-8 safe offsets)
  const parts = [];
  let runningBytes = 0;
  const pushStr = (s) => {
    const b = encoder.encode(s);
    parts.push(b);
    runningBytes += b.length;
  };
  const pushBytes = (b) => {
    parts.push(b);
    runningBytes += b.length;
  };

  pushStr('%PDF-1.4\n');
  pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // PDF binary comment marker

  const offsets = [0];
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(runningBytes);
    pushStr(`${i + 1} 0 obj\n${objects[i]}\nendobj\n`);
  }

  const xrefOffset = runningBytes;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
  for (let i = 1; i < offsets.length; i += 1) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(xrefLines.join(''));
  pushStr(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const out = new Uint8Array(runningBytes);
  let pos = 0;
  for (const chunk of parts) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}

export function buildLeaderIdCardPdf({ url, leaderName }) {
  const bytes = buildLeaderIdCardPdfBytes({ url, leaderName });
  return new Blob([bytes], { type: 'application/pdf' });
}
