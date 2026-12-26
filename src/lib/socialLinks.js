/**
 * Social media links — the ONE source of truth for the public footer, header
 * menu and the admin Social Media editor. Pure module (no React, no network),
 * unit-tested by scripts/test_site.mjs.
 *
 * Data lives in `public.social_links`. The static fallback below is used only
 * when the backend is not configured or cannot be reached — never to hide an
 * admin's decision (an empty published list stays empty).
 */

export const SOCIAL_PLATFORMS = [
  { value: 'instagram', label: 'Instagram', icon: 'instagram', hosts: ['instagram.com', 'instagr.am'] },
  { value: 'youtube', label: 'YouTube', icon: 'youtube', hosts: ['youtube.com', 'youtu.be'] },
  { value: 'whatsapp', label: 'WhatsApp', icon: 'whatsapp', hosts: ['wa.me', 'api.whatsapp.com', 'whatsapp.com', 'chat.whatsapp.com'] },
  { value: 'facebook', label: 'Facebook', icon: 'facebook', hosts: ['facebook.com', 'fb.me', 'fb.com'] },
  { value: 'linkedin', label: 'LinkedIn', icon: 'linkedin', hosts: ['linkedin.com', 'lnkd.in'] },
  { value: 'twitter', label: 'X (Twitter)', icon: 'twitter', hosts: ['x.com', 'twitter.com'] },
  { value: 'phone', label: 'Phone', icon: 'phone', schemes: ['tel:'] },
  { value: 'email', label: 'Email', icon: 'email', schemes: ['mailto:'] },
  { value: 'google', label: 'Google Business', icon: 'google', hosts: ['google.com', 'g.page', 'share.google', 'goo.gl', 'maps.app.goo.gl', 'g.co'] },
  { value: 'website', label: 'Website', icon: 'website' },
  { value: 'other', label: 'Other', icon: 'website' }
];

/** Icon keys the public site can render (see src/lib/socialIcons.js). */
export const SOCIAL_ICON_KEYS = ['instagram', 'youtube', 'whatsapp', 'facebook', 'linkedin', 'twitter', 'phone', 'email', 'google', 'website', 'map', 'globe', 'message'];

export const FALLBACK_SOCIAL_LINKS = [
  { platform: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/anthariksha_trekkers/', handle: '@anthariksha_trekkers', is_active: true, display_order: 10 },
  { platform: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/company/anthariksha-trekkers/', handle: 'Anthariksha Trekkers', is_active: true, display_order: 25 },
  { platform: 'google', label: 'Google Business', url: 'https://share.google/ufuKbaOOrvE3GrxJg', handle: 'Anthariksha Trekkers', is_active: true, display_order: 40 }
];

export const LIMITS = { label: 60, handle: 80, url: 500 };

export function platformMeta(value) {
  return SOCIAL_PLATFORMS.find((p) => p.value === value) || { value, label: value || 'Link', icon: 'website' };
}

// eslint-disable-next-line no-control-regex
const UNSAFE_CHARS = /[\s<>"'`\\\u0000-\u001F\u007F]/;

function hostMatches(host, allowed) {
  return allowed.some((h) => host === h || host.endsWith(`.${h}`));
}

/**
 * Validates and normalises a link URL for a platform.
 * Allowed: https:// for web platforms, tel: for phone, mailto: for email.
 * Rejects javascript:, data:, http:, vbscript:, file:, protocol-relative URLs,
 * embedded credentials, whitespace/quotes and hosts that do not belong to the platform.
 * Returns { ok, url, error, warning }.
 */
export function validateSocialUrl(rawUrl, platform) {
  const url = String(rawUrl || '').trim();
  const meta = platformMeta(platform);
  if (!url) return { ok: false, error: 'URL is required.' };
  if (url.length > LIMITS.url) return { ok: false, error: `URL must be ${LIMITS.url} characters or fewer.` };
  if (UNSAFE_CHARS.test(url)) return { ok: false, error: 'URL may not contain spaces, quotes, angle brackets or backslashes.' };
  const lower = url.toLowerCase();

  if (meta.value === 'phone') {
    if (!/^tel:\+?[0-9][0-9()-]{5,19}$/.test(url)) return { ok: false, error: 'Phone links must look like tel:+919876543210.' };
    return { ok: true, url, warning: url.startsWith('tel:+') ? null : 'Add the country code (for example tel:+91…) so the link works from any phone.' };
  }
  if (meta.value === 'email') {
    if (!/^mailto:[^@\s]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(url)) return { ok: false, error: 'Email links must look like mailto:hello@example.com.' };
    return { ok: true, url };
  }
  if (!lower.startsWith('https://')) {
    if (/^(javascript|data|vbscript|file|blob):/i.test(url)) return { ok: false, error: 'That link type is not allowed. Use an https:// address.' };
    if (lower.startsWith('http://')) return { ok: false, error: 'Use a secure https:// address.' };
    return { ok: false, error: 'Links must start with https://.' };
  }
  let parsed;
  try { parsed = new URL(url); } catch { return { ok: false, error: 'That is not a valid web address.' }; }
  if (parsed.username || parsed.password) return { ok: false, error: 'Links may not contain a username or password.' };
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (!host.includes('.')) return { ok: false, error: 'That is not a valid web address.' };
  if (meta.hosts && !hostMatches(host, meta.hosts)) {
    return { ok: false, error: `${meta.label} links must point to ${meta.hosts[0]}.` };
  }
  if (meta.value === 'linkedin') {
    const isShort = host === 'lnkd.in' && /^\/[A-Za-z0-9_-]{4,}$/.test(parsed.pathname);
    const isValidPath = /^\/(in|company|school|showcase)\/[A-Za-z0-9][A-Za-z0-9._%-]*\/?$/.test(parsed.pathname);
    if (!isShort && !isValidPath) {
      return { ok: false, error: 'LinkedIn links must point to a profile (/in/...) or company page (/company/...).' };
    }
  }
  let warning = null;
  if (meta.value === 'whatsapp' && host === 'wa.me') {
    const digits = parsed.pathname.replace(/\D/g, '');
    if (digits.length === 10) warning = 'WhatsApp numbers need the country code, for example https://wa.me/91XXXXXXXXXX.';
  }
  return { ok: true, url, warning };
}

/** Full validation of one link. Returns { ok, errors, warnings, value }. */
export function validateSocialLink(link) {
  const errors = [];
  const warnings = [];
  const platform = String(link?.platform || '').trim().toLowerCase();
  if (!/^[a-z][a-z0-9_]{1,30}$/.test(platform)) errors.push('Choose a platform.');
  const label = String(link?.label || '').trim();
  const handle = String(link?.handle || '').trim();
  if (!label) errors.push('Display name is required.');
  if (label.length > LIMITS.label) errors.push(`Display name must be ${LIMITS.label} characters or fewer.`);
  if (handle.length > LIMITS.handle) errors.push(`Handle must be ${LIMITS.handle} characters or fewer.`);
  if (/[<>]/.test(label + handle)) errors.push('Display name and handle must be plain text.');
  const iconKey = link?.icon_key ? String(link.icon_key) : null;
  if (iconKey && !SOCIAL_ICON_KEYS.includes(iconKey)) errors.push('Choose an icon from the list.');
  const order = Number(link?.display_order);
  if (!Number.isInteger(order) || order < 0 || order > 100000) errors.push('Order must be a whole number.');
  const u = validateSocialUrl(link?.url, platform);
  if (!u.ok) errors.push(u.error);
  if (u.warning) warnings.push(u.warning);
  return {
    ok: errors.length === 0,
    errors,
    warnings,
    value: { platform, label, handle: handle || null, url: u.ok ? u.url : String(link?.url || '').trim(), icon_key: iconKey, is_active: link?.is_active !== false, display_order: Number.isInteger(order) ? order : 100 }
  };
}

/** Links the public site renders: active, safe URL, sorted. Invalid rows are skipped, never rendered. */
export function publicSocialLinks(rows) {
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => r && r.is_active !== false && validateSocialUrl(r.url, r.platform).ok)
    .sort((a, b) => (Number(a.display_order) || 0) - (Number(b.display_order) || 0))
    .map((r) => ({
      platform: r.platform,
      label: r.label || platformMeta(r.platform).label,
      handle: r.handle || null,
      url: String(r.url).trim(),
      icon: SOCIAL_ICON_KEYS.includes(r.icon_key) ? r.icon_key : platformMeta(r.platform).icon,
      external: String(r.url).trim().toLowerCase().startsWith('https://')
    }));
}

/** The first active link for a platform (e.g. the header's Instagram tile). */
export function findSocialLink(links, platform) {
  return (links || []).find((l) => l.platform === platform) || null;
}

const COMPARE_FIELDS = ['platform', 'label', 'handle', 'url', 'icon_key', 'is_active', 'display_order'];

/**
 * Differences between the saved rows and the editor's working copy.
 * Working items keep `id` for existing rows; new items have a `tempId` and no `id`;
 * removed rows are simply absent. Returns { inserts, updates, deletes }.
 */
export function diffSocialLinks(original, working) {
  const byId = new Map((original || []).filter((r) => r.id).map((r) => [r.id, r]));
  const keep = new Set();
  const inserts = [];
  const updates = [];
  for (const w of working || []) {
    if (w.id && byId.has(w.id)) {
      keep.add(w.id);
      const o = byId.get(w.id);
      const patch = {};
      for (const f of COMPARE_FIELDS) {
        const a = o[f] ?? null;
        const b = w[f] ?? null;
        if (a !== b) patch[f] = b;
      }
      if (Object.keys(patch).length) updates.push({ id: w.id, patch });
    } else {
      const row = {};
      for (const f of COMPARE_FIELDS) row[f] = w[f] ?? null;
      inserts.push(row);
    }
  }
  const deletes = [...byId.keys()].filter((id) => !keep.has(id));
  return { inserts, updates, deletes };
}

/** Renumbers display_order 10, 20, 30… in the current list order. */
export function renumber(list) {
  return list.map((l, i) => ({ ...l, display_order: (i + 1) * 10 }));
}
