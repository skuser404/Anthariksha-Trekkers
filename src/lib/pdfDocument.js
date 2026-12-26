import { BUSINESS_IDENTITY } from '../config/complianceConfig.js';
import { CANCELLATION_POLICY } from '../config/cancellationPolicy.js';

/**
 * Zero-dependency A4 `%PDF-1.4` builder for Anthariksha Trekkers transactional documents.
 * Distinguishes five explicit document kinds so an unpaid enquiry is never labelled as a paid invoice:
 * - `enquiry_ack`
 * - `booking_confirmation`
 * - `advance_receipt`
 * - `final_receipt`
 * - `cancellation_refund`
 */

export const DOCUMENT_KIND_META = Object.freeze({
  enquiry_ack: {
    code: 'enquiry_ack',
    title: 'ENQUIRY ACKNOWLEDGEMENT',
    subtitle: 'Preliminary Trek Enquiry — Not a Confirmed Ticket or Paid Invoice',
    accentRgb: [0.18, 0.35, 0.56],
    showReceiptStamp: false,
  },
  booking_confirmation: {
    code: 'booking_confirmation',
    title: 'BOOKING CONFIRMATION',
    subtitle: 'Official Anthariksha Trekkers Trip & Ticket Summary',
    accentRgb: [0.06, 0.42, 0.34],
    showReceiptStamp: false,
  },
  advance_receipt: {
    code: 'advance_receipt',
    title: 'ADVANCE PAYMENT RECEIPT',
    subtitle: 'Verified Partial / Advance Payment Acknowledgement',
    accentRgb: [0.68, 0.38, 0.08],
    showReceiptStamp: true,
  },
  final_receipt: {
    code: 'final_receipt',
    title: 'FINAL PAYMENT RECEIPT & TAX INVOICE',
    subtitle: 'Settled Booking Statement & Payment Receipt',
    accentRgb: [0.07, 0.46, 0.27],
    showReceiptStamp: true,
  },
  cancellation_refund: {
    code: 'cancellation_refund',
    title: 'CANCELLATION & REFUND STATEMENT',
    subtitle: 'Cancellation Review & Refund Ledger Record',
    accentRgb: [0.58, 0.16, 0.16],
    showReceiptStamp: false,
  },
});

function sanitizePdfText(value) {
  return String(value ?? '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u20B9/g, 'INR ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/\s+/g, ' ')
    .trim();
}

function wrapText(text, maxChars = 88) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const words = clean.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line ? line.length + 1 : 0) + w.length <= maxChars) {
      line = line ? `${line} ${w}` : w;
    } else {
      if (line) lines.push(line);
      line = w.length > maxChars ? `${w.slice(0, maxChars - 3)}...` : w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function formatInrPdf(paise = 0, currency = 'INR') {
  const numeric = Number(paise || 0) / 100;
  const formatted = numeric.toLocaleString('en-IN', {
    minimumFractionDigits: numeric % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${currency || 'INR'} ${formatted}`;
}

function formatDateDisplay(value) {
  if (!value) return 'N/A';
  const str = String(value);
  return str.length >= 10 ? str.slice(0, 10) : str;
}

/**
 * Assemble valid `%PDF-1.4` bytes from one or more page content streams using Helvetica / Helvetica-Bold.
 */
function buildRawPdfFromStreams(pageStreams) {
  const encoder = new TextEncoder();
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  // Reserve 1: Catalog, 2: Pages, 3: Font Regular, 4: Font Bold
  const catalogId = addObj('');
  const pagesId = addObj('');
  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  const pageIds = [];
  for (const streamContent of pageStreams) {
    const streamBytes = encoder.encode(streamContent);
    const contentId = addObj(
      `<< /Length ${streamBytes.length} >>\nstream\n${streamContent}\nendstream`
    );
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] >>`;

  const chunks = ['%PDF-1.4\n%\xFF\xFF\xFF\xFF\n'];
  const offsets = [0];
  let runningLength = encoder.encode(chunks[0]).length;

  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(runningLength);
    const objStr = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    chunks.push(objStr);
    runningLength += encoder.encode(objStr).length;
  }

  const xrefStart = runningLength;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
  for (let i = 1; i < offsets.length; i += 1) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  chunks.push(xrefLines.join(''), trailer);

  return encoder.encode(chunks.join(''));
}

/**
 * Generates an Anthariksha Trekkers PDF document returning `{ bytes, blob, base64, fileName, kindMeta }`.
 */
function resolvePdfBusinessInfo(biz = null, taxRateBps = 0, fallbackTaxLabel = null) {
  return {
    brandName: biz?.brand_name || 'ANTHARIKSHA TREKKERS',
    legalName: biz?.legal_entity_name || BUSINESS_IDENTITY.legalEntityName,
    address: biz?.registered_address || BUSINESS_IDENTITY.registeredAddress,
    phone: biz?.support_phone || BUSINESS_IDENTITY.supportPhone,
    email: biz?.support_email || BUSINESS_IDENTITY.supportEmail,
    website: biz?.website_url || BUSINESS_IDENTITY.websiteUrl,
    taxEnabled: Boolean(biz?.tax_enabled && taxRateBps > 0),
    taxLabel: biz?.tax_label || fallbackTaxLabel || null,
    taxRegistration: biz?.tax_registration_no || null,
  };
}

export function generateBookingPdfDocument(payload = {}) {
  const kindMeta = DOCUMENT_KIND_META[payload.documentKind] || DOCUMENT_KIND_META.booking_confirmation;
  const isUnpaidEnquiry = kindMeta.code === 'enquiry_ack';
  const [r, g, b] = kindMeta.accentRgb;

  const business = resolvePdfBusinessInfo(payload.business, payload.taxRateBps, payload.taxLabel);

  const currency = payload.currency || 'INR';
  const totalPaise = Number(payload.totalAmountPaise || 0);
  const taxPaise = business.taxEnabled ? Number(payload.taxAmountPaise || 0) : 0;
  const paidPaise = Number(payload.totalPaidPaise || 0);
  const outstandingPaise = Math.max(0, totalPaise + taxPaise - paidPaise);
  const paymentRows = Array.isArray(payload.payments) ? payload.payments : [];
  const termsSummary = payload.termsSummary
    || (CANCELLATION_POLICY.approved
      ? 'Approved cancellation & trek terms apply per published policy.'
      : CANCELLATION_POLICY.fallbackSummary);

  const ops = [];
  const text = (x, y, str, { size = 10, bold = false, rgb = [0.12, 0.14, 0.18] } = {}) => {
    const clean = sanitizePdfText(str);
    if (!clean) return;
    ops.push(
      `BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb[0]} ${rgb[1]} ${rgb[2]} rg 1 0 0 1 ${x} ${y} Tm (${clean}) Tj ET`
    );
  };
  const rect = (x, y, w, h, rgb) => {
    ops.push(`${rgb[0]} ${rgb[1]} ${rgb[2]} rg ${x} ${y} ${w} ${h} re f`);
  };
  const line = (x1, y1, x2, y2, rgb = [0.84, 0.86, 0.90]) => {
    ops.push(`${rgb[0]} ${rgb[1]} ${rgb[2]} RG 0.75 w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  // Top Header Band
  rect(0, 742, 595, 100, [0.06, 0.11, 0.17]);
  rect(0, 738, 595, 4, [r, g, b]);
  // Geometric summit mark in header
  rect(40, 766, 36, 36, [r, g, b]);
  text(48, 779, 'AT', { size: 15, bold: true, rgb: [1, 1, 1] });
  text(88, 795, business.brandName, { size: 16, bold: true, rgb: [1, 1, 1] });
  text(88, 778, kindMeta.title, { size: 11, bold: true, rgb: [0.96, 0.72, 0.36] });
  text(88, 763, kindMeta.subtitle, { size: 8.5, rgb: [0.80, 0.85, 0.90] });
  text(410, 795, `Doc ID: ${payload.invoiceNumber || payload.enquiryRef || 'DRAFT'}`, {
    size: 9,
    bold: true,
    rgb: [1, 1, 1],
  });
  text(410, 780, `Issued: ${formatDateDisplay(payload.issuedAt || new Date().toISOString())}`, {
    size: 8.5,
    rgb: [0.84, 0.88, 0.92],
  });

  // Document Meta & Customer Card
  let y = 716;
  text(40, y, 'BOOKING & CUSTOMER DETAILS', { size: 9.5, bold: true, rgb: [r, g, b] });
  line(40, y - 5, 555, y - 5);
  y -= 22;

  const leftMeta = [
    ['Customer Name', payload.customerName || 'N/A'],
    ['Email Address', payload.customerEmail || 'N/A'],
    ['Contact Number', payload.contactPhone || 'N/A'],
    ['Pickup Location', payload.pickupLocation || 'To be confirmed'],
    ['Accommodation / Transport', `${payload.accommodationPref || 'Standard'} / ${payload.transportPref || 'Standard'}`],
  ];
  const rightMeta = [
    [isUnpaidEnquiry ? 'Enquiry Ref' : 'Booking ID', payload.bookingCode || payload.enquiryRef || 'N/A'],
    ['Bill / Invoice ID', isUnpaidEnquiry ? 'Not Applicable (Unpaid Enquiry)' : (payload.invoiceNumber || 'N/A')],
    ['Trek / Package', payload.trekName || 'N/A'],
    ['Package Option', payload.packageVariantLabel || (payload.transportPref === 'self_arrival' ? 'Without Transport' : 'Standard')],
    ['Travel Dates / Pax', `${formatDateDisplay(payload.departureDate)}${payload.returnDate ? ` to ${formatDateDisplay(payload.returnDate)}` : ''} (${Number(payload.travellerCount || 1)} pax)`],
  ];

  leftMeta.forEach(([label, val], idx) => {
    const rowY = y - idx * 15;
    text(40, rowY, `${label}:`, { size: 8.5, bold: true, rgb: [0.35, 0.40, 0.46] });
    text(155, rowY, String(val).slice(0, 34), { size: 8.5 });
  });
  rightMeta.forEach(([label, val], idx) => {
    const rowY = y - idx * 15;
    text(318, rowY, `${label}:`, { size: 8.5, bold: true, rgb: [0.35, 0.40, 0.46] });
    text(412, rowY, String(val).slice(0, 32), { size: 8.5 });
  });

  y -= 92;
  // Financial / Status Summary Box
  rect(40, y - 84, 515, 92, [0.96, 0.97, 0.99]);
  line(40, y + 8, 555, y + 8, [r, g, b]);

  if (isUnpaidEnquiry) {
    text(52, y - 8, 'ENQUIRY STATUS: PENDING ADMIN REVIEW (NOT A CONFIRMED TICKET / UNPAID)', {
      size: 9.5,
      bold: true,
      rgb: [0.68, 0.25, 0.12],
    });
    text(
      52,
      y - 26,
      'This enquiry has been recorded safely. No seat reservation, online payment charge, or confirmed ticket is issued until verified by an Anthariksha Trekkers coordinator.',
      { size: 8.5 }
    );
    text(
      52,
      y - 44,
      `Estimated Quote / Catalogue Ref: ${totalPaise > 0 ? formatInrPdf(totalPaise, currency) : 'Admin quote upon confirmation'}`,
      { size: 8.5, bold: true }
    );
    text(52, y - 62, 'Amount Paid: INR 0 | Payment Status: Unpaid Enquiry', {
      size: 8.5,
      bold: true,
      rgb: [0.55, 0.18, 0.18],
    });
  } else {
    text(52, y - 8, `FINANCIAL & PAYMENT SUMMARY (${String(payload.paymentStatus || 'unpaid').replace(/_/g, ' ').toUpperCase()})`, {
      size: 9.5,
      bold: true,
      rgb: [r, g, b],
    });
    text(52, y - 28, 'Base Booking Amount:', { size: 9, bold: true });
    text(210, y - 28, formatInrPdf(totalPaise, currency), { size: 9 });
    text(52, y - 44, 'Verified Tax / GST:', { size: 9, bold: true });
    text(
      210,
      y - 44,
      business.taxEnabled
        ? `${formatInrPdf(taxPaise, currency)} (${business.taxLabel || 'Tax'}${business.taxRegistration ? ` - ${business.taxRegistration}` : ''})`
        : 'Not charged / pending tax configuration',
      { size: 9 }
    );
    text(52, y - 60, 'Verified Amount Received:', { size: 9, bold: true });
    text(210, y - 60, formatInrPdf(paidPaise, currency), { size: 9, bold: true, rgb: [0.06, 0.45, 0.25] });
    text(52, y - 76, 'Outstanding Balance:', { size: 9, bold: true });
    text(210, y - 76, formatInrPdf(outstandingPaise, currency), {
      size: 9.5,
      bold: true,
      rgb: outstandingPaise > 0 ? [0.68, 0.22, 0.12] : [0.06, 0.45, 0.25],
    });
  }

  y -= 108;
  // Payment Ledger Table (or Refund Summary)
  text(40, y, kindMeta.code === 'cancellation_refund' ? 'CANCELLATION & REFUND LEDGER' : 'VERIFIED PAYMENT HISTORY', {
    size: 9.5,
    bold: true,
    rgb: [r, g, b],
  });
  line(40, y - 5, 555, y - 5);
  y -= 20;

  if (kindMeta.code === 'cancellation_refund') {
    const refundSummary = [
      `Cancellation Reason: ${payload.cancellationReason || 'Customer / Admin requested'}`,
      `Cancellation Status: ${payload.cancellationStatus || 'requested'} | Refund Status: ${payload.refundStatus || 'refund_pending'}`,
      `Recorded Refund Amount: ${payload.refundAmountPaise != null ? formatInrPdf(payload.refundAmountPaise, currency) : 'Pending manual finance approval'}`,
      `Refund Reference: ${payload.refundReference || 'Pending verification'}`,
    ];
    for (const row of refundSummary) {
      text(44, y, row, { size: 8.5 });
      y -= 14;
    }
  } else if (paymentRows.length === 0) {
    text(44, y, isUnpaidEnquiry ? 'No payments collected on an unpaid enquiry.' : 'No verified payment entries recorded yet.', {
      size: 8.5,
      rgb: [0.42, 0.46, 0.52],
    });
    y -= 18;
  } else {
    rect(40, y - 4, 515, 16, [0.92, 0.94, 0.97]);
    text(46, y, 'Date', { size: 8, bold: true });
    text(118, y, 'Stage', { size: 8, bold: true });
    text(196, y, 'Method', { size: 8, bold: true });
    text(270, y, 'Reference ID', { size: 8, bold: true });
    text(402, y, 'Verified', { size: 8, bold: true });
    text(480, y, 'Amount', { size: 8, bold: true });
    y -= 16;

    for (const p of paymentRows.slice(0, 7)) {
      text(46, y, formatDateDisplay(p.payment_date || p.created_at), { size: 8 });
      text(118, y, String(p.payment_stage || 'payment').slice(0, 14), { size: 8 });
      text(196, y, String(p.payment_method || '-').slice(0, 14), { size: 8 });
      text(270, y, String(p.payment_reference || '-').slice(0, 22), { size: 8 });
      text(402, y, p.verification_status === 'verified' ? 'Verified' : String(p.verification_status || 'Pending'), { size: 8 });
      text(480, y, formatInrPdf(p.amount_paise || 0, currency), { size: 8, bold: true });
      y -= 14;
    }
    if (paymentRows.length > 7) {
      text(46, y, `... ${paymentRows.length - 7} additional payment entry(ies) omitted from page 1; view full ledger online.`, {
        size: 7.5,
        rgb: [0.45, 0.35, 0.15],
      });
      y -= 12;
    }
  }

  y -= 10;
  // Terms & Conditions
  text(40, y, 'TERMS, CANCELLATION & BUSINESS IDENTITY', { size: 9.5, bold: true, rgb: [r, g, b] });
  line(40, y - 5, 555, y - 5);
  y -= 18;

  for (const l of wrapText(termsSummary, 95).slice(0, 4)) {
    text(40, y, l, { size: 8 });
    y -= 12;
  }

  // Footer
  line(40, 68, 555, 68);
  text(40, 54, `${business.brandName} | Legal Entity: ${business.legalName}`, { size: 7.5, bold: true });
  text(40, 42, `Address: ${business.address}`, { size: 7.5, rgb: [0.40, 0.44, 0.50] });
  text(40, 30, `Support: ${business.phone} | Email: ${business.email} | Web: ${business.website}`, {
    size: 7.5,
    rgb: [0.40, 0.44, 0.50],
  });

  const streamContent = ops.join('\n');
  const bytes = buildRawPdfFromStreams([streamContent]);
  const blob = typeof Blob !== 'undefined' ? new Blob([bytes], { type: 'application/pdf' }) : null;

  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 = typeof btoa === 'function' ? btoa(binary) : '';
  const safeRef = String(payload.invoiceNumber || payload.bookingCode || payload.enquiryRef || 'document')
    .replace(/[^a-zA-Z0-9_-]/g, '_');

  return {
    bytes,
    blob,
    base64,
    fileName: `${safeRef}-${kindMeta.code}.pdf`,
    kindMeta,
  };
}

/**
 * Printable A4 Operational Summary PDF generator (`%PDF-1.4`) for Rosters & Reconciliation Reports.
 */
export function generateOperationsSummaryPdf({ title = 'Operations Report', subtitle = '', summaryLines = [], columns = [], rows = [] }) {
  const ops = [];
  const text = (x, y, str, { size = 9, bold = false, rgb = [0.12, 0.14, 0.18] } = {}) => {
    const clean = sanitizePdfText(str);
    if (!clean) return;
    ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb[0]} ${rgb[1]} ${rgb[2]} rg 1 0 0 1 ${x} ${y} Tm (${clean}) Tj ET`);
  };
  const rect = (x, y, w, h, rgb) => {
    ops.push(`${rgb[0]} ${rgb[1]} ${rgb[2]} rg ${x} ${y} ${w} ${h} re f`);
  };
  const line = (x1, y1, x2, y2, rgb = [0.82, 0.85, 0.88]) => {
    ops.push(`${rgb[0]} ${rgb[1]} ${rgb[2]} RG 0.7 w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  rect(0, 760, 595, 82, [0.06, 0.11, 0.17]);
  rect(0, 756, 595, 4, [0.06, 0.42, 0.34]);
  text(40, 804, 'ANTHARIKSHA TREKKERS — OPERATIONS REPORT', { size: 12, bold: true, rgb: [1, 1, 1] });
  text(40, 786, title, { size: 10.5, bold: true, rgb: [0.96, 0.72, 0.36] });
  if (subtitle) text(40, 770, subtitle, { size: 8, rgb: [0.80, 0.85, 0.90] });
  text(430, 804, `Generated: ${formatDateDisplay(new Date().toISOString())}`, { size: 8, rgb: [0.85, 0.90, 0.95] });

  let y = 735;
  for (const sLine of summaryLines.slice(0, 4)) {
    text(40, y, sLine, { size: 8.5, bold: true });
    y -= 13;
  }
  y -= 6;
  line(40, y + 6, 555, y + 6);

  const colCount = Math.max(1, columns.length);
  const colWidth = Math.floor(515 / colCount);
  if (columns.length > 0) {
    rect(40, y - 5, 515, 16, [0.92, 0.94, 0.97]);
    columns.forEach((c, idx) => text(44 + idx * colWidth, y, String(c).slice(0, 18), { size: 7.5, bold: true }));
    y -= 16;
  }

  let renderedRows = 0;
  for (const r of rows.slice(0, 40)) {
    if (y < 68) break;
    r.forEach((cell, idx) => text(44 + idx * colWidth, y, String(cell ?? '').slice(0, 20), { size: 7.5 }));
    y -= 13;
    renderedRows += 1;
  }
  if (rows.length > renderedRows) {
    text(44, Math.max(54, y), `... ${rows.length - renderedRows} additional row(s) omitted from this summary PDF; export CSV/XLSX for full data.`, {
      size: 7.5,
      rgb: [0.45, 0.35, 0.15],
    });
  }

  line(40, 45, 555, 45);
  text(40, 32, 'Confidential Anthariksha Trekkers Internal Operational Printout', { size: 7.5, rgb: [0.4, 0.44, 0.5] });

  const bytes = buildRawPdfFromStreams([ops.join('\n')]);
  const blob = typeof Blob !== 'undefined' ? new Blob([bytes], { type: 'application/pdf' }) : null;
  const safeName = String(title).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return { bytes, blob, fileName: `${safeName}-${new Date().toISOString().slice(0, 10)}.pdf` };
}

export function generateCompletionCertificatePdf({
  certificateRef = 'AT-CERT-DRAFT',
  participantName = 'Trekker',
  trekName = 'Anthariksha Expedition',
  batchCode = '',
  trekDate = '',
  issuedAt = new Date().toISOString(),
  bookingCode = '',
  verificationUrl = 'https://antharikshatrekkers.com/verify-certificate',
}) {
  const business = resolvePdfBusinessInfo();
  const ops = [];
  const text = (x, y, str, { size = 10, bold = false, rgb = [0.12, 0.14, 0.18] } = {}) => {
    const clean = sanitizePdfText(str);
    if (!clean) return;
    ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb[0]} ${rgb[1]} ${rgb[2]} rg 1 0 0 1 ${x} ${y} Tm (${clean}) Tj ET`);
  };
  const rect = (x, y, w, h, rgb) => {
    ops.push(`${rgb[0]} ${rgb[1]} ${rgb[2]} rg ${x} ${y} ${w} ${h} re f`);
  };
  const line = (x1, y1, x2, y2, rgb = [0.76, 0.60, 0.25], width = 1.2) => {
    ops.push(`${rgb[0]} ${rgb[1]} ${rgb[2]} RG ${width} w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  // Formal dark forest border & inner parchment frame
  rect(24, 24, 547, 794, [0.985, 0.975, 0.945]);
  line(28, 28, 567, 28, [0.07, 0.24, 0.19], 2.5);
  line(28, 814, 567, 814, [0.07, 0.24, 0.19], 2.5);
  line(28, 28, 28, 814, [0.07, 0.24, 0.19], 2.5);
  line(567, 28, 567, 814, [0.07, 0.24, 0.19], 2.5);

  rect(28, 700, 539, 114, [0.06, 0.11, 0.17]);
  rect(28, 694, 539, 6, [0.85, 0.64, 0.22]);

  rect(50, 738, 42, 42, [0.85, 0.64, 0.22]);
  text(60, 753, 'AT', { size: 17, bold: true, rgb: [0.06, 0.11, 0.17] });
  text(106, 770, business.brandName, { size: 19, bold: true, rgb: [1, 1, 1] });
  text(106, 750, 'TREK EXPLORE DISCOVER', { size: 9, bold: true, rgb: [0.85, 0.64, 0.22] });
  text(106, 733, 'OFFICIAL CERTIFICATE OF TREK COMPLETION', { size: 10.5, bold: true, rgb: [0.84, 0.90, 0.88] });

  text(52, 650, 'THIS CERTIFIES THAT', { size: 11, bold: true, rgb: [0.42, 0.45, 0.48] });
  text(52, 614, participantName || 'Verified Participant', { size: 24, bold: true, rgb: [0.06, 0.24, 0.18] });
  line(52, 602, 540, 602, [0.85, 0.64, 0.22], 1.5);

  text(52, 572, 'has successfully completed the guided expedition:', { size: 12, rgb: [0.22, 0.25, 0.29] });
  text(52, 538, trekName || 'Anthariksha Expedition', { size: 18, bold: true, rgb: [0.06, 0.11, 0.17] });

  rect(52, 405, 490, 105, [0.95, 0.97, 0.96]);
  line(52, 510, 542, 510, [0.07, 0.24, 0.19], 1);
  text(70, 484, 'Certificate Reference:', { size: 10, bold: true, rgb: [0.35, 0.39, 0.44] });
  text(220, 484, certificateRef, { size: 10.5, bold: true, rgb: [0.06, 0.24, 0.18] });
  text(70, 462, 'Batch / Expedition ID:', { size: 10, bold: true, rgb: [0.35, 0.39, 0.44] });
  text(220, 462, batchCode || 'Standard Verified Batch', { size: 10 });
  text(70, 440, 'Trek Departure Date:', { size: 10, bold: true, rgb: [0.35, 0.39, 0.44] });
  text(220, 440, formatDateDisplay(trekDate), { size: 10 });
  text(70, 418, 'Booking Reference:', { size: 10, bold: true, rgb: [0.35, 0.39, 0.44] });
  text(220, 418, bookingCode || 'Verified Booking', { size: 10 });

  text(52, 345, 'Issued Only Upon Verified Expedition Completion & Admin Audit.', { size: 9.5, bold: true, rgb: [0.18, 0.32, 0.26] });
  text(52, 326, `Certificate Issue Date: ${formatDateDisplay(issuedAt)}`, { size: 9.5, rgb: [0.32, 0.36, 0.40] });

  text(52, 240, 'ONLINE VERIFICATION:', { size: 9, bold: true, rgb: [0.35, 0.39, 0.44] });
  text(52, 224, `${verificationUrl}${verificationUrl.includes('?') ? '&' : '?'}ref=${encodeURIComponent(certificateRef)}`, { size: 8.5, rgb: [0.08, 0.32, 0.56] });

  line(52, 130, 230, 130, [0.35, 0.39, 0.44], 0.8);
  text(52, 114, `${business.brandName} Operations Desk`, { size: 9, bold: true });
  text(52, 100, 'Authorized Digital Completion Record', { size: 8, rgb: [0.42, 0.45, 0.48] });

  line(40, 72, 555, 72, [0.80, 0.83, 0.86], 0.8);
  text(48, 56, `${business.brandName} | Legal Entity: ${business.legalName}`, { size: 7.5, bold: true });
  text(48, 44, `Support: ${business.phone} | Website: ${business.website}`, { size: 7.5, rgb: [0.40, 0.44, 0.50] });

  const bytes = buildRawPdfFromStreams([ops.join('\n')]);
  const blob = typeof Blob !== 'undefined' ? new Blob([bytes], { type: 'application/pdf' }) : null;
  const safeRef = String(certificateRef || 'certificate').replace(/[^a-zA-Z0-9_-]/g, '_');
  return { bytes, blob, fileName: `${safeRef}-completion-certificate.pdf` };
}

export function triggerPdfDownload(pdfResult) {
  if (typeof window === 'undefined' || !pdfResult?.blob) return false;
  const url = URL.createObjectURL(pdfResult.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = pdfResult.fileName || 'anthariksha-document.pdf';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

export default {
  DOCUMENT_KIND_META,
  formatInrPdf,
  generateBookingPdfDocument,
  generateCompletionCertificatePdf,
  generateOperationsSummaryPdf,
  triggerPdfDownload,
};
