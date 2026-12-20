/**
 * Google Drive URL helpers.
 *
 * Accepts any Drive share URL and returns a direct viewable image URL.
 * Supported input formats:
 *   - https://drive.google.com/file/d/FILE_ID/view?usp=sharing
 *   - https://drive.google.com/file/d/FILE_ID/preview
 *   - https://drive.google.com/open?id=FILE_ID
 *   - https://drive.google.com/uc?id=FILE_ID
 *   - https://drive.google.com/thumbnail?id=FILE_ID
 *   - raw FILE_ID (33+ alphanumeric chars)
 *
 * Returns the `thumbnail` endpoint by default — most reliable for direct image
 * embedding (the `uc?id=` endpoint is increasingly rate-limited by Google).
 */

import { safeImageUrl } from './imageValidation.js';

const FILE_ID_RX = /(?:\/file\/d\/|[?&](?:id|file)=)([a-zA-Z0-9_-]{20,})/;

export function extractDriveId(url) {
  if (!url) return null;
  const s = String(url).trim();
  const m = s.match(FILE_ID_RX);
  if (m) return m[1];
  // Raw ID (no URL prefix)
  if (/^[a-zA-Z0-9_-]{20,}$/.test(s)) return s;
  return null;
}

/**
 * Convert a Drive URL → reliable direct image URL.
 * Width default 2000px works for hero & card images. Mobile auto-downscales.
 * "-rj" asks Google for a JPEG: a photo uploaded as PNG is otherwise sent as PNG (3.2 MB instead of 0.6 MB at 1200 px).
 */
export function toDriveImageURL(url, width = 2000) {
  if (!url) return '';
  const id = extractDriveId(url);
  // Non-Drive URLs (Supabase, local /images, https CDNs) pass through only when
  // their scheme is safe for <img src>; javascript:, svg data URIs etc. become ''.
  if (!id) return safeImageUrl(String(url)) || '';
  const w = Math.max(100, Math.min(4000, Number(width) || 2000));
  return `https://drive.google.com/thumbnail?id=${id}&sz=w${w}-rj`;
}

/** Shorter direct image URL — used inside the trek card on mobile */
export function toDriveImageURLSmall(url) {
  return toDriveImageURL(url, 1200);
}

/** Return the original Drive share-view URL — for admin reference */
export function toDriveViewURL(url) {
  const id = extractDriveId(url);
  if (!id) return url;
  return `https://drive.google.com/file/d/${id}/view`;
}

export function isDriveURL(url) {
  return !!extractDriveId(url);
}
