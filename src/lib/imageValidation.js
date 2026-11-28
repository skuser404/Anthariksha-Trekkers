/**
 * Image upload + URL safety helpers (client-side layer).
 *
 * The browser-reported `file.type` is NOT trusted: the real format is detected
 * from the file's magic bytes and must agree with both the extension and the
 * declared MIME type. Storage buckets enforce size + MIME again server-side and
 * Storage RLS enforces who may write, so this layer is defence in depth plus
 * clear error messages — never the only control.
 */

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const FORMATS = {
  jpeg: { mime: 'image/jpeg', ext: 'jpg', exts: ['jpg', 'jpeg'] },
  png: { mime: 'image/png', ext: 'png', exts: ['png'] },
  webp: { mime: 'image/webp', ext: 'webp', exts: ['webp'] }
};

const BLOCKED_EXTENSIONS = new Set([
  'svg', 'svgz', 'html', 'htm', 'xhtml', 'xml', 'js', 'mjs', 'cjs', 'php', 'exe', 'bat', 'cmd', 'sh', 'msi', 'jar', 'gif'
]);

export class ImageValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ImageValidationError';
  }
}

function startsWith(bytes, signature, offset = 0) {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((b, i) => bytes[offset + i] === b);
}

/** Detects JPEG / PNG / WebP from the first bytes. Returns 'jpeg' | 'png' | 'webp' | null. */
export function detectImageFormat(bytes) {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  // "RIFF" ....  "WEBP"
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return 'webp';
  return null;
}

/** True when the bytes look like markup (SVG / HTML / XML), even with a BOM or whitespace. */
function looksLikeMarkup(bytes) {
  let i = 0;
  if (startsWith(bytes, [0xef, 0xbb, 0xbf])) i = 3;
  while (i < bytes.length && (bytes[i] === 0x20 || bytes[i] === 0x09 || bytes[i] === 0x0a || bytes[i] === 0x0d)) i += 1;
  return bytes[i] === 0x3c; // '<'
}

function extensionOf(name) {
  const m = String(name || '').toLowerCase().match(/\.([a-z0-9]{1,8})$/);
  return m ? m[1] : '';
}

async function readHeader(file, length = 32) {
  const blob = file.slice(0, length);
  const buf = typeof blob.arrayBuffer === 'function'
    ? await blob.arrayBuffer()
    : await new Response(blob).arrayBuffer();
  return new Uint8Array(buf);
}

async function readDimensions(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file);
      const dims = { width: bmp.width, height: bmp.height };
      if (typeof bmp.close === 'function') bmp.close();
      return dims;
    } catch {
      /* fall through to <img> decode */
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new ImageValidationError('The image could not be decoded. It may be corrupted or not a real image.'));
    };
    img.src = url;
  });
}

/**
 * Validates an image File for upload.
 * @returns {Promise<{ mime: string, ext: string, width: number, height: number, size: number }>}
 * @throws {ImageValidationError}
 */
export async function validateImageFile(file, {
  maxBytes = MAX_IMAGE_BYTES,
  minWidth = 1,
  minHeight = 1,
  maxWidth = 10000,
  maxHeight = 10000,
  maxPixels = 40_000_000
} = {}) {
  if (!file || typeof file.slice !== 'function') throw new ImageValidationError('No file selected.');
  if (!file.size) throw new ImageValidationError('The selected file is empty.');
  if (file.size > maxBytes) {
    throw new ImageValidationError(`Image is ${(file.size / 1048576).toFixed(1)} MB — the limit is ${(maxBytes / 1048576).toFixed(0)} MB.`);
  }

  const ext = extensionOf(file.name);
  if (BLOCKED_EXTENSIONS.has(ext)) throw new ImageValidationError(`.${ext} files are not allowed. Upload a JPEG, PNG or WebP image.`);

  const header = await readHeader(file);
  if (looksLikeMarkup(header)) throw new ImageValidationError('SVG, HTML and other markup files are blocked. Upload a JPEG, PNG or WebP image.');

  const detected = detectImageFormat(header);
  if (!detected) throw new ImageValidationError('This file is not a valid JPEG, PNG or WebP image (its contents do not match an image signature).');

  const fmt = FORMATS[detected];
  if (!fmt.exts.includes(ext)) {
    throw new ImageValidationError(`File extension ".${ext || 'none'}" does not match its actual format (${detected.toUpperCase()}). Rename the file to .${fmt.ext}.`);
  }
  if (file.type && file.type !== fmt.mime) {
    throw new ImageValidationError(`Declared type ${file.type} does not match the actual ${detected.toUpperCase()} contents.`);
  }

  const { width, height } = await readDimensions(file);
  if (!width || !height) throw new ImageValidationError('Could not read the image dimensions.');
  if (width < minWidth || height < minHeight) {
    throw new ImageValidationError(`Image is ${width}×${height}px — at least ${minWidth}×${minHeight}px is required.`);
  }
  if (width > maxWidth || height > maxHeight || width * height > maxPixels) {
    throw new ImageValidationError(`Image is ${width}×${height}px — the maximum is ${maxWidth}×${maxHeight}px.`);
  }

  return { mime: fmt.mime, ext: fmt.ext, width, height, size: file.size };
}

function randomId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Lower-case slug safe for an object-path segment. */
export function safePathSegment(value, fallback = 'misc') {
  const s = String(value || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  return s || fallback;
}

/**
 * Server-generated-style object name: never uses the user's file name.
 *   folder given  → `<folder>/<yyyy>/<uuid>.<ext>`
 *   no folder     → `<yyyy>-<mm>-<uuid>.<ext>` (flat, for bucket-root libraries)
 */
export function buildSafeObjectPath(folder, ext) {
  if (!['jpg', 'png', 'webp'].includes(ext)) throw new ImageValidationError('Unsupported image extension.');
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const id = randomId();
  if (!folder) return `${yyyy}-${mm}-${id}.${ext}`;
  const cleanFolder = String(folder)
    .split('/')
    .map((seg) => safePathSegment(seg, ''))
    .filter(Boolean)
    .join('/');
  return `${cleanFolder}/${yyyy}/${id}.${ext}`;
}

/**
 * Returns a URL that is safe to put in <img src> / CSS, or null.
 * Allowed: same-origin absolute paths, https:, base64 raster data URIs, and
 * (optionally) blob: previews. Rejects javascript:, vbscript:, data:image/svg+xml,
 * protocol-relative URLs, plain http: and anything unparsable.
 */
export function safeImageUrl(raw, { allowBlob = false } = {}) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;
  if (s.startsWith('/') && !s.startsWith('//') && !s.includes('\\')) return s;
  if (allowBlob && /^blob:https?:\/\//i.test(s)) return s;
  if (/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.protocol === 'https:') return u.href;
  } catch {
    /* not a URL */
  }
  return null;
}

/** Validation helper for admin URL fields: returns an error string or null. */
export function imageUrlError(raw) {
  if (!raw || !String(raw).trim()) return null;
  const s = String(raw).trim();
  if (/^[a-zA-Z0-9_-]{20,}$/.test(s)) return null; // raw Google Drive file id
  return safeImageUrl(s) ? null : 'Use an https:// image URL, a Google Drive share link, or a site path starting with /.';
}
