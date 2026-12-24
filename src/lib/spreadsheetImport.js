/**
 * Zero-dependency CSV & XLSX spreadsheet parser, strict recipient matcher/validator,
 * and spreadsheet formula-injection safe exporter for Anthariksha Trekkers Operations.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_IMPORT_ROWS = 2500;

export function sanitizeCsvCell(value) {
  const s = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildSanitizedCsv(headers, rows) {
  const lines = [headers.map(sanitizeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(sanitizeCsvCell).join(','));
  }
  return lines.join('\r\n');
}

export function triggerCsvDownload(csvText, fileName = 'export.csv') {
  if (typeof window === 'undefined') return false;
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  return true;
}

export function parseCsvText(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && clean[i + 1] === '\n') i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell !== '')) rows.push(row);
  return rows;
}

const MAX_ZIP_ENTRY_BYTES = 15 * 1024 * 1024;
const MAX_ZIP_TOTAL_BYTES = 30 * 1024 * 1024;

async function inflateRawBytes(compressedBytes, maxBytes = MAX_ZIP_ENTRY_BYTES) {
  if (typeof DecompressionStream === 'function') {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    const writePromise = writer.write(compressedBytes).then(() => writer.close());
    const reader = ds.readable.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel('zip_entry_limit_exceeded').catch(() => {});
          throw new Error('Rejected XLSX entry: decompressed XML exceeds safety limit.');
        }
        chunks.push(value);
      }
      await writePromise;
    } catch (err) {
      await reader.cancel().catch(() => {});
      throw err;
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return merged;
  }
  throw new Error('Deflate decompression is not supported in this runtime.');
}

async function extractZipEntries(uint8) {
  // Find End of Central Directory (PK\x05\x06) scanning backwards from end (up to 65KB comment)
  let eocdOffset = -1;
  const minPos = Math.max(0, uint8.length - 65558);
  for (let i = uint8.length - 22; i >= minPos; i -= 1) {
    if (uint8[i] === 0x50 && uint8[i + 1] === 0x4b && uint8[i + 2] === 0x05 && uint8[i + 3] === 0x06) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Malformed XLSX workbook: missing ZIP directory header.');
  }

  const view = new DataView(uint8.buffer, uint8.byteOffset, uint8.byteLength);
  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  if (cdOffset >= uint8.length || totalEntries > 200) {
    throw new Error('Rejected XLSX workbook: unsafe archive structure.');
  }

  const entries = new Map();
  let ptr = cdOffset;
  let totalDecompressed = 0;
  const decoder = new TextDecoder('utf-8');

  for (let i = 0; i < totalEntries; i += 1) {
    if (ptr + 46 > uint8.length || view.getUint32(ptr, true) !== 0x02014b50) {
      throw new Error('Corrupted XLSX central directory entry.');
    }
    const method = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const uncompressedSize = view.getUint32(ptr + 24, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    if (uncompressedSize > MAX_ZIP_ENTRY_BYTES) {
      throw new Error('Rejected XLSX entry: uncompressed XML exceeds safety limit.');
    }
    if (ptr + 46 + nameLen + extraLen + commentLen > uint8.length) {
      throw new Error('Corrupted XLSX central directory bounds.');
    }

    const name = decoder.decode(uint8.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    if (!name.startsWith('xl/')) continue;
    if (localHeaderOffset + 30 > uint8.length || view.getUint32(localHeaderOffset, true) !== 0x04034b50) continue;

    const lNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    if (dataStart > uint8.length || compressedSize > uint8.length - dataStart) {
      throw new Error('Corrupted XLSX local entry bounds.');
    }
    const rawSlice = uint8.subarray(dataStart, dataStart + compressedSize);

    let fileBytes;
    const remainingBudget = MAX_ZIP_TOTAL_BYTES - totalDecompressed;
    if (remainingBudget <= 0) {
      throw new Error('Rejected XLSX workbook: total decompressed size exceeds safety limit.');
    }
    const entryBudget = Math.min(MAX_ZIP_ENTRY_BYTES, remainingBudget);
    if (method === 0) {
      if (rawSlice.byteLength > entryBudget) {
        throw new Error('Rejected XLSX entry: uncompressed XML exceeds safety limit.');
      }
      fileBytes = rawSlice;
    } else if (method === 8) {
      fileBytes = await inflateRawBytes(rawSlice, entryBudget);
    } else {
      throw new Error(`Unsupported XLSX compression method (${method}).`);
    }
    totalDecompressed += fileBytes.byteLength;
    entries.set(name, decoder.decode(fileBytes));
  }
  return entries;
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parseSharedStringsXml(xml) {
  if (!xml) return [];
  const strings = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m;
  while ((m = siRe.exec(xml))) {
    const tParts = [];
    const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tm;
    while ((tm = tRe.exec(m[1]))) {
      tParts.push(decodeXmlEntities(tm[1]));
    }
    strings.push(tParts.join(''));
  }
  return strings;
}

function colRefToIndex(ref) {
  const letters = String(ref || '').replace(/[^A-Z]/gi, '').toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

function parseSheetXml(xml, sharedStrings) {
  if (!xml) throw new Error('Malformed XLSX: missing worksheet XML.');
  const rows = [];
  const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rm;
  while ((rm = rowRe.exec(xml))) {
    const cells = [];
    const cellRe = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
    let cm;
    while ((cm = cellRe.exec(rm[1]))) {
      const attrs = cm[1];
      const inner = cm[2];
      const refMatch = attrs.match(/\br="([^"]+)"/);
      const typeMatch = attrs.match(/\bt="([^"]+)"/);
      const cellIdx = refMatch ? colRefToIndex(refMatch[1]) : cells.length;
      const cellType = typeMatch ? typeMatch[1] : '';

      let val = '';
      if (cellType === 'inlineStr') {
        const isMatch = inner.match(/<t\b[^>]*>([\s\S]*?)<\/t>/);
        val = isMatch ? decodeXmlEntities(isMatch[1]) : '';
      } else {
        const vMatch = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        const rawV = vMatch ? decodeXmlEntities(vMatch[1]) : '';
        if (cellType === 's') {
          val = sharedStrings[Number(rawV)] ?? '';
        } else {
          val = rawV;
        }
      }
      cells[cellIdx] = String(val).trim();
    }
    if (cells.some((c) => c && c.trim() !== '')) {
      rows.push(cells.map((c) => c ?? ''));
    }
  }
  return rows;
}

function normalizeHeader(name) {
  const h = String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (['customername', 'name', 'fullname', 'passengername', 'participantname', 'trekkername'].includes(h)) return 'customer_name';
  if (['emailaddress', 'email', 'mail', 'participantemail'].includes(h)) return 'email';
  if (['phonenumber', 'phone', 'mobile', 'mobilenumber', 'contact', 'contactnumber'].includes(h)) return 'phone';
  if (['trekname', 'trek', 'package', 'packagename'].includes(h)) return 'trek_name';
  if (['departuredate', 'trekdate', 'date', 'traveldate'].includes(h)) return 'departure_date';
  if (['bookingid', 'bookingcode', 'bookingref', 'bookingreference'].includes(h)) return 'booking_id';
  if (['customerid', 'userid', 'accountid'].includes(h)) return 'customer_id';
  if (['travellercount', 'travellers', 'partysize', 'pax', 'people'].includes(h)) return 'traveller_count';
  if (['expectedamount', 'expectedamountinr', 'expectedinr', 'expected', 'totalamount', 'totalinr', 'fee'].includes(h)) return 'expected_amount_inr';
  if (['paidamount', 'paidamountinr', 'paidinr', 'paid', 'amountpaid', 'advancepaid'].includes(h)) return 'paid_amount_inr';
  if (['pendingamount', 'pendingamountinr', 'pendinginr', 'pending', 'balance', 'balanceinr', 'dueamount'].includes(h)) return 'pending_amount_inr';
  if (['pickup', 'pickuplocation', 'pickuppoint', 'boardingpoint'].includes(h)) return 'pickup_location';
  if (['emergencycontact', 'emergencyphone', 'soscontact'].includes(h)) return 'emergency_contact';
  if (['paymentstatus', 'status'].includes(h)) return 'payment_status';
  if (['notes', 'remarks', 'comment'].includes(h)) return 'notes';
  return h;
}

function parseSpreadsheetMlXml(xmlText) {
  const rows = [];
  const rowRe = /<(?:ss:)?Row\b[^>]*>([\s\S]*?)<\/(?:ss:)?Row>/gi;
  let rm;
  while ((rm = rowRe.exec(xmlText))) {
    const cells = [];
    const cellRe = /<(?:ss:)?Cell\b([^>]*)>([\s\S]*?)<\/(?:ss:)?Cell>/gi;
    let cm;
    let colIdx = 0;
    while ((cm = cellRe.exec(rm[1]))) {
      const idxMatch = /ss:Index="(\d+)"/i.exec(cm[1] || '');
      if (idxMatch) colIdx = Math.max(colIdx, Number(idxMatch[1]) - 1);
      const dataMatch = /<(?:ss:)?Data\b[^>]*>([\s\S]*?)<\/(?:ss:)?Data>/i.exec(cm[2] || '');
      cells[colIdx] = dataMatch ? decodeXmlEntities(dataMatch[1]).trim() : '';
      colIdx += 1;
    }
    if (cells.some((c) => c !== '' && c !== undefined)) {
      rows.push(cells.map((c) => c ?? ''));
    }
  }
  return rows;
}

function normalizeDateCell(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // Excel 1900 serial date number
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const serial = Math.floor(Number(s));
    const utcMs = Date.UTC(1899, 11, 30) + serial * 86400_000;
    return new Date(utcMs).toISOString().slice(0, 10);
  }
  const parsed = Date.parse(s);
  if (Number.isFinite(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return s;
}

/**
 * Parses `.csv` or `.xlsx` bytes safely with strict validation and size caps.
 */
export async function parseSpreadsheetBuffer(bufferOrBytes, fileName = 'upload.csv') {
  const uint8 = bufferOrBytes instanceof Uint8Array ? bufferOrBytes : new Uint8Array(bufferOrBytes);
  if (uint8.byteLength === 0) throw new Error('Uploaded file is empty.');
  if (uint8.byteLength > MAX_UPLOAD_BYTES) throw new Error('Uploaded file exceeds 5 MB limit.');

  const lowerName = String(fileName || '').toLowerCase();
  if (!lowerName.endsWith('.csv') && !lowerName.endsWith('.xlsx') && !lowerName.endsWith('.xls')) {
    throw new Error('Only .xlsx, .xls, and .csv spreadsheets are permitted.');
  }

  let matrix;
  if (lowerName.endsWith('.csv')) {
    const text = new TextDecoder('utf-8').decode(uint8);
    matrix = parseCsvText(text);
  } else if (lowerName.endsWith('.xls') && (uint8[0] !== 0x50 || uint8[1] !== 0x4b)) {
    // Support XML Spreadsheet 2003 (.xls); explicitly detect legacy BIFF binary OLE2 header (D0 CF 11 E0)
    if (uint8[0] === 0xd0 && uint8[1] === 0xcf && uint8[2] === 0x11 && uint8[3] === 0xe0) {
      throw new Error('Legacy binary .xls (Excel 97-2003) format cannot be parsed directly in-browser. Open the file and Save As ".xlsx" or ".csv", then upload again.');
    }
    const text = new TextDecoder('utf-8').decode(uint8);
    if (/<Workbook\b/i.test(text)) {
      matrix = parseSpreadsheetMlXml(text);
    } else if (/[,;\t]/.test(text.split(/\r?\n/)[0] || '')) {
      matrix = parseCsvText(text);
    } else {
      throw new Error('Unrecognized .xls structure. Please save as .xlsx or .csv and retry.');
    }
  } else {
    if (uint8[0] !== 0x50 || uint8[1] !== 0x4b) {
      throw new Error('Invalid .xlsx binary signature.');
    }
    const entries = await extractZipEntries(uint8);
    const shared = parseSharedStringsXml(entries.get('xl/sharedStrings.xml'));
    const sheetKey = [...entries.keys()].find((k) => /^xl\/worksheets\/sheet1\.xml$/i.test(k))
      || [...entries.keys()].find((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k));
    if (!sheetKey) throw new Error('Malformed XLSX: no worksheet found inside archive.');
    matrix = parseSheetXml(entries.get(sheetKey), shared);
  }

  if (!matrix || matrix.length < 2) {
    throw new Error('Spreadsheet must contain a header row and at least one customer row.');
  }
  if (matrix.length - 1 > MAX_IMPORT_ROWS) {
    throw new Error(`Spreadsheet exceeds maximum ${MAX_IMPORT_ROWS} row safety limit.`);
  }

  const headers = matrix[0].map(normalizeHeader);
  if (!headers.includes('email') || !headers.includes('customer_name')) {
    throw new Error('Required columns missing: spreadsheet must include "Customer name" and "Email address".');
  }

  return matrix.slice(1).map((cells, idx) => {
    const rec = { rowNumber: idx + 2 };
    headers.forEach((key, colIdx) => {
      if (!key) return;
      rec[key] = cells[colIdx] ?? '';
    });
    rec.customer_name = String(rec.customer_name || '').trim();
    rec.email = String(rec.email || '').trim().toLowerCase();
    rec.phone = String(rec.phone || '').trim();
    rec.trek_name = String(rec.trek_name || '').trim();
    rec.departure_date = normalizeDateCell(rec.departure_date);
    rec.booking_id = String(rec.booking_id || '').trim();
    rec.customer_id = String(rec.customer_id || '').trim();
    rec.traveller_count = Math.max(1, Number(rec.traveller_count || 1) || 1);
    return rec;
  });
}

/**
 * Validates imported customer rows against authoritative DB booking records & target departure.
 * Never discards rows silently and never allows spreadsheet columns to overwrite booking totals.
 */
export function validateImportedRecipients(
  rows,
  { selectedTrekId = '', selectedTrekName = '', selectedDepartureDate = '', existingBookings = [] } = {}
) {
  const seenEmails = new Set();
  const norm = (v) => String(v || '').trim().toLowerCase();
  const normSelectedTrek = norm(selectedTrekName);
  const normSelectedDate = String(selectedDepartureDate || '').slice(0, 10);

  const byCode = new Map();
  const byEmail = new Map();
  for (const b of existingBookings || []) {
    if (b.booking_code) byCode.set(norm(b.booking_code), b);
    if (b.booking_ref) byCode.set(norm(b.booking_ref), b);
    if (b.id) byCode.set(norm(b.id), b);
    if (b.customer_email) {
      const k = norm(b.customer_email);
      if (!byEmail.has(k)) byEmail.set(k, b);
    }
  }

  const results = rows.map((row) => {
    let matchedBooking = row.booking_id ? byCode.get(norm(row.booking_id)) || null : null;
    if (!matchedBooking && row.email) {
      matchedBooking = byEmail.get(row.email) || null;
    }

    let validation_status = 'valid';
    let validation_error = '';

    if (!row.customer_name || row.customer_name.length < 2) {
      validation_status = 'missing_name';
      validation_error = 'Missing or too-short customer name.';
    } else if (!EMAIL_RE.test(row.email)) {
      validation_status = 'invalid_email';
      validation_error = 'Invalid email address format.';
    } else if (seenEmails.has(row.email)) {
      validation_status = 'duplicate_email';
      validation_error = 'Duplicate email address detected in upload.';
    } else if (
      row.trek_name &&
      normSelectedTrek &&
      norm(row.trek_name) !== normSelectedTrek &&
      norm(row.trek_name) !== norm(selectedTrekId)
    ) {
      validation_status = 'trek_mismatch';
      validation_error = `Trek "${row.trek_name}" does not match selected "${selectedTrekName}".`;
    } else if (row.departure_date && normSelectedDate && row.departure_date !== normSelectedDate) {
      validation_status = 'date_mismatch';
      validation_error = `Departure date "${row.departure_date}" does not match "${normSelectedDate}".`;
    } else if (row.booking_id && !matchedBooking) {
      validation_status = 'unmatched_booking';
      validation_error = `Booking ID "${row.booking_id}" not found in booking records.`;
    } else if (matchedBooking) {
      const dbTrek = norm(matchedBooking.trek_name || matchedBooking.trek_id);
      const dbDate = String(matchedBooking.trek_date || '').slice(0, 10);
      if (normSelectedTrek && dbTrek && dbTrek !== normSelectedTrek && norm(matchedBooking.trek_id) !== norm(selectedTrekId)) {
        validation_status = 'trek_mismatch';
        validation_error = `Matched booking belongs to "${matchedBooking.trek_name || matchedBooking.trek_id}", not "${selectedTrekName}".`;
      } else if (normSelectedDate && dbDate && dbDate !== normSelectedDate) {
        validation_status = 'date_mismatch';
        validation_error = `Matched booking departure "${dbDate}" does not match "${normSelectedDate}".`;
      }
    }

    if (row.email) seenEmails.add(row.email);

    return {
      ...row,
      matched_booking_id: matchedBooking?.id || null,
      matched_booking_code: matchedBooking?.booking_code || matchedBooking?.booking_ref || row.booking_id || null,
      authoritative_name: matchedBooking?.full_name || row.customer_name,
      authoritative_traveller_count: matchedBooking?.party_size || row.traveller_count,
      validation_status,
      validation_error,
    };
  });

  const validRows = results.filter((r) => r.validation_status === 'valid');
  const invalidRows = results.filter((r) => r.validation_status !== 'valid');

  return {
    rows: results,
    validRows,
    invalidRows,
    summary: {
      total: results.length,
      valid: validRows.length,
      invalid: invalidRows.length,
    },
  };
}

export function buildImportErrorCsv(invalidRows = []) {
  return buildSanitizedCsv(
    ['Row', 'Customer Name', 'Email', 'Booking ID', 'Trek Name', 'Departure Date', 'Status', 'Error'],
    invalidRows.map((r) => [
      r.rowNumber,
      r.customer_name,
      r.email,
      r.booking_id || '',
      r.trek_name || '',
      r.departure_date || '',
      r.validation_status,
      r.validation_error,
    ])
  );
}
