/**
 * Trek group pictures (migration 13).
 *
 * Images live in the PRIVATE `group-pictures` bucket. Nobody gets a public URL:
 * viewers receive short-lived signed URLs, and Storage RLS signs an object only
 * when public.can_view_group_picture() allows it (published + approved +
 * consent recorded, or participant/admin access). Uploads, replacements and
 * deletions are admin-only in Storage RLS and table RLS.
 *
 * Ordering guarantees (no record ever points at a missing file):
 *   upload  : storage object → row;   row insert fails → object removed
 *   replace : new object → row update → old object removed;  update fails → new object removed
 *   delete  : row → object;  object removal fails → reported as a warning with its path
 */
import { platformClient } from '../services/platform/platformClient.js';
import { validateImageFile, safePathSegment, ImageValidationError } from './imageValidation.js';

export const GROUP_BUCKET = 'group-pictures';
export const GROUP_MIN_DIMENSION = 200;
const SIGNED_URL_TTL_SECONDS = 60 * 60;

export const CONSENT_LABELS = {
  not_recorded: 'Consent not recorded',
  all_participants_consented: 'All participants consented',
  withdrawn: 'Consent withdrawn'
};

/** Returns a real batch code/label for a group picture (never invents one). */
export function resolveGroupPictureBatchLabel(row, batchById = {}) {
  const direct = String(row?.batch_code || row?.batch_label || '').trim();
  if (direct) return direct;
  const linked = row?.batch_id ? batchById?.[row.batch_id] : null;
  const fromBatch = String(linked?.batch_code || linked?.date_label || '').trim();
  return fromBatch || null;
}

const GROUP_SYNC_CHANNEL = 'anth-group-pictures-sync';
const GROUP_SYNC_STORAGE_KEY = 'anth:group-pictures:updated_at';
const groupInvalidationListeners = new Set();
let groupBroadcastChannel = null;
let groupCrossTabAttached = false;

function getGroupBroadcastChannel() {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!groupBroadcastChannel) {
    try {
      groupBroadcastChannel = new BroadcastChannel(GROUP_SYNC_CHANNEL);
      if (typeof groupBroadcastChannel.unref === 'function') groupBroadcastChannel.unref();
    } catch {
      return null;
    }
  }
  return groupBroadcastChannel;
}

function notifyLocalGroupListeners() {
  groupInvalidationListeners.forEach((fn) => {
    try { fn(); } catch { /* ignore listener errors */ }
  });
}

function ensureCrossTabGroupSync() {
  if (groupCrossTabAttached || typeof window === 'undefined') return;
  groupCrossTabAttached = true;
  const ch = getGroupBroadcastChannel();
  if (ch && typeof ch.addEventListener === 'function') {
    ch.addEventListener('message', (event) => {
      if (event?.data?.type === 'group_pictures_updated') notifyLocalGroupListeners();
    });
  }
  window.addEventListener('storage', (event) => {
    if (event.key === GROUP_SYNC_STORAGE_KEY && event.newValue) notifyLocalGroupListeners();
  });
}

/** Notify mounted public group photo galleries (Homepage & About Us) in this tab and other tabs. */
export function invalidatePublicGroupPictures({ broadcast = true } = {}) {
  notifyLocalGroupListeners();
  if (!broadcast) return;
  const stamp = String(Date.now());
  const ch = getGroupBroadcastChannel();
  if (ch) {
    try { ch.postMessage({ type: 'group_pictures_updated', at: stamp }); } catch {}
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    try { window.localStorage.setItem(GROUP_SYNC_STORAGE_KEY, stamp); } catch {}
  }
}

export function subscribeGroupPicturesInvalidation(onInvalidate) {
  if (typeof onInvalidate !== 'function') return () => {};
  ensureCrossTabGroupSync();
  groupInvalidationListeners.add(onInvalidate);
  return () => { groupInvalidationListeners.delete(onInvalidate); };
}

export function subscribeGroupPicturesRealtime(channelName, onChange) {
  if (!platformClient.isConfigured() || typeof onChange !== 'function' || typeof platformClient.realtime?.subscribeTable !== 'function') {
    return () => {};
  }
  let timer = null;
  const trigger = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { onChange(); }, 300);
  };
  const unsub = platformClient.realtime.subscribeTable('trek_group_pictures', channelName, trigger);
  return () => {
    if (timer) clearTimeout(timer);
    unsub?.();
  };
}

function uuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  throw new Error('Secure random IDs are unavailable in this browser.');
}

/** Path format enforced by the DB check constraint and Storage insert policy. */
export function buildGroupPicturePath(trekId, ext, trekDate) {
  const seg = safePathSegment(trekId, '');
  if (!seg || seg !== String(trekId).toLowerCase()) {
    throw new ImageValidationError(`Trek id "${trekId}" cannot be used in a storage path.`);
  }
  if (!['jpg', 'png', 'webp'].includes(ext)) throw new ImageValidationError('Unsupported image type.');
  const year = /^\d{4}-\d{2}-\d{2}$/.test(String(trekDate || '')) ? String(trekDate).slice(0, 4) : String(new Date().getUTCFullYear());
  return `group/${seg}/${year}/${uuid()}.${ext}`;
}

async function attachSignedUrls(rows) {
  const paths = rows.map((r) => r.storage_path).filter(Boolean);
  if (!paths.length) return rows;
  let urls = {};
  try {
    urls = await platformClient.storage.createSignedUrls(GROUP_BUCKET, paths, SIGNED_URL_TTL_SECONDS);
  } catch {
    urls = {};
  }
  return rows.map((r) => ({ ...r, signedUrl: urls[r.storage_path] || null }));
}

function friendly(err, fallback) {
  const msg = String(err?.message || '');
  if (/list_visible_group_pictures|trek_group_pictures|PGRST20[25]|does not exist/i.test(msg)) {
    return new Error('Group pictures are not available yet on this environment (database migration pending).');
  }
  return new Error(msg || fallback);
}

// ── Public / participant ─────────────────────────────────────────────────────

export async function listVisibleGroupPictures({ trekId = null, limit = 48, offset = 0 } = {}) {
  if (!platformClient.isConfigured()) return [];
  let rows;
  try {
    rows = await platformClient.repository.rpc('list_visible_group_pictures', { p_trek_id: trekId, p_limit: limit, p_offset: offset });
  } catch (err) {
    throw friendly(err, 'Could not load group pictures.');
  }
  return attachSignedUrls(Array.isArray(rows) ? rows : []);
}

// ── Admin ────────────────────────────────────────────────────────────────────

export async function listAdminGroupPictures() {
  const { data, error } = await platformClient.repository.list('trek_group_pictures', {
    select: '*',
    orderBy: 'created_at',
    ascending: false,
    limit: 500
  });
  if (error) throw friendly(error, 'Could not load group pictures.');
  return attachSignedUrls(data || []);
}

export async function validateGroupPictureFile(file) {
  return validateImageFile(file, { minWidth: GROUP_MIN_DIMENSION, minHeight: GROUP_MIN_DIMENSION });
}

export async function createTrekBatch({ trekId, batchCode, startDate, endDate = null }) {
  if (!trekId) throw new Error('Choose a trek for the batch.');
  const code = String(batchCode || '').trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(code)) {
    throw new Error('Enter a valid batch number (e.g. AT-KUD-001 or AT-KYA-001).');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(startDate || ''))) {
    throw new Error('Select a valid start date.');
  }
  try {
    return await platformClient.repository.rpc('admin_create_trek_batch', {
      p_trek_id: trekId,
      p_batch_code: code,
      p_start_date: startDate,
      p_end_date: endDate || startDate,
    });
  } catch (err) {
    const msg = String(err?.message || '');
    if (!/admin_create_trek_batch|PGRST202|could not find the function/i.test(msg)) throw err;
    return platformClient.repository.insert('batches', {
      trek_id: trekId,
      start_date: startDate,
      end_date: endDate || startDate,
      date_label: code,
      is_active: true,
    });
  }
}

export async function uploadGroupPicture({ file, trekId, batchId = null, trekDate = null, caption = '', description = '', isFeatured = false }) {
  if (!trekId) throw new Error('Choose the trek this picture belongs to.');
  const meta = await validateGroupPictureFile(file);
  const path = buildGroupPicturePath(trekId, meta.ext, trekDate);

  await platformClient.storage.uploadToPath(GROUP_BUCKET, path, file, meta.mime);
  try {
    const baseRow = {
      trek_id: trekId,
      batch_id: batchId || null,
      trek_date: trekDate || null,
      storage_path: path,
      mime_type: meta.mime,
      file_size_bytes: meta.size,
      width: meta.width,
      height: meta.height,
      caption: caption.trim().slice(0, 160) || null,
      description: description.trim().slice(0, 1000) || null
    };
    if (isFeatured) baseRow.is_featured = true;
    try {
      const inserted = await platformClient.repository.insert('trek_group_pictures', baseRow);
      invalidatePublicGroupPictures();
      return inserted;
    } catch (colErr) {
      if (baseRow.is_featured && /is_featured|PGRST204|column/i.test(String(colErr?.message || ''))) {
        const { is_featured: _drop, ...fallbackRow } = baseRow;
        const inserted = await platformClient.repository.insert('trek_group_pictures', fallbackRow);
        invalidatePublicGroupPictures();
        return inserted;
      }
      throw colErr;
    }
  } catch (insertErr) {
    try {
      await platformClient.storage.removeObject(GROUP_BUCKET, path);
    } catch (cleanupErr) {
      throw new Error(`${insertErr.message} — and the uploaded file (${path}) could not be removed: ${cleanupErr.message}`);
    }
    throw insertErr;
  }
}

/** Returns { row, warning } — warning set when the old object could not be removed. */
export async function replaceGroupPicture(row, file) {
  const meta = await validateGroupPictureFile(file);
  const newPath = buildGroupPicturePath(row.trek_id, meta.ext, row.trek_date);
  await platformClient.storage.uploadToPath(GROUP_BUCKET, newPath, file, meta.mime);

  let updated;
  try {
    updated = await platformClient.repository.update('trek_group_pictures', row.id, {
      storage_path: newPath,
      mime_type: meta.mime,
      file_size_bytes: meta.size,
      width: meta.width,
      height: meta.height
    });
  } catch (updateErr) {
    try {
      await platformClient.storage.removeObject(GROUP_BUCKET, newPath);
    } catch (cleanupErr) {
      throw new Error(`${updateErr.message} — and the new file (${newPath}) could not be removed: ${cleanupErr.message}`);
    }
    throw updateErr;
  }

  try {
    await platformClient.storage.removeObject(GROUP_BUCKET, row.storage_path);
    invalidatePublicGroupPictures();
    return { row: updated, warning: null };
  } catch (err) {
    invalidatePublicGroupPictures();
    return { row: updated, warning: `Picture replaced, but the previous file (${row.storage_path}) could not be deleted: ${err.message}` };
  }
}

/** Returns { warning } — warning set when the storage object could not be removed. */
export async function deleteGroupPicture(row) {
  await platformClient.repository.remove('trek_group_pictures', row.id);
  invalidatePublicGroupPictures();
  try {
    await platformClient.storage.removeObject(GROUP_BUCKET, row.storage_path);
    return { warning: null };
  } catch (err) {
    return { warning: `Record deleted, but its private file (${row.storage_path}) could not be removed: ${err.message}` };
  }
}

const EDITABLE = new Set([
  'caption', 'description', 'batch_id', 'trek_date', 'display_order',
  'moderation_status', 'moderation_reason', 'consent_status', 'consent_notes',
  'share_with_participants', 'publication_status', 'is_featured'
]);

export async function updateGroupPicture(id, patch) {
  const clean = Object.fromEntries(Object.entries(patch).filter(([k]) => EDITABLE.has(k)));
  if (!Object.keys(clean).length) throw new Error('Nothing to update.');
  const updated = await platformClient.repository.update('trek_group_pictures', id, clean);
  invalidatePublicGroupPictures();
  return updated;
}
