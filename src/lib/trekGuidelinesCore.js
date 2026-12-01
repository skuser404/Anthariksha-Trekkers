/**
 * Trek-specific Do's & Don'ts — pure validation shared by the admin Trek
 * Guidelines Manager and the public trek pages. Unit-tested in scripts/test_site.mjs.
 *
 * Storage: `public.trek_guideline_sets` (staging step 20), one row per
 * (trek_id, state) where state is 'draft' or 'published'. A trek without a
 * published row shows the general guidelines (`public.trek_guidelines`, id 1).
 */

export const GUIDELINE_LIMITS = { items: 30, itemLength: 240, intro: 400 };

const key = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Validates one list (Do's or Don'ts). Blank rows are reported, not silently dropped,
 * so the admin sees exactly what will be published.
 * Returns { items, errors: [{ index, message }] }.
 */
export function validateGuidelineList(list, label = 'item') {
  const errors = [];
  const items = [];
  const seen = new Map();
  (Array.isArray(list) ? list : []).forEach((raw, index) => {
    const text = String(raw ?? '').trim().replace(/\s+/g, ' ');
    if (!text) {
      errors.push({ index, message: `${label} ${index + 1} is empty — fill it in or remove it.` });
      return;
    }
    if (text.length > GUIDELINE_LIMITS.itemLength) {
      errors.push({ index, message: `${label} ${index + 1} is longer than ${GUIDELINE_LIMITS.itemLength} characters.` });
    }
    if (/[<>]/.test(text)) errors.push({ index, message: `${label} ${index + 1} must be plain text (no < or >).` });
    const k = key(text);
    if (seen.has(k)) errors.push({ index, message: `${label} ${index + 1} duplicates ${label.toLowerCase()} ${seen.get(k) + 1}.` });
    else seen.set(k, index);
    items.push(text);
  });
  if (items.length > GUIDELINE_LIMITS.items) errors.push({ index: -1, message: `Use ${GUIDELINE_LIMITS.items} ${label.toLowerCase()}s or fewer.` });
  return { items, errors };
}

/** Validates a whole guideline set. `forPublish` also requires at least one entry. */
export function validateGuidelineSet({ intro_note, dos, donts }, { forPublish = false } = {}) {
  const d = validateGuidelineList(dos, 'Do');
  const n = validateGuidelineList(donts, "Don't");
  const intro = String(intro_note || '').trim();
  const errors = [...d.errors.map((e) => ({ ...e, list: 'dos' })), ...n.errors.map((e) => ({ ...e, list: 'donts' }))];
  if (intro.length > GUIDELINE_LIMITS.intro) errors.push({ list: 'intro', index: -1, message: `The note must be ${GUIDELINE_LIMITS.intro} characters or fewer.` });
  if (/[<>]/.test(intro)) errors.push({ list: 'intro', index: -1, message: 'The note must be plain text (no < or >).' });
  if (forPublish && d.items.length + n.items.length === 0) errors.push({ list: 'all', index: -1, message: "Add at least one Do or Don't before publishing." });
  return { ok: errors.length === 0, errors, value: { intro_note: intro || null, dos: d.items, donts: n.items } };
}

export function moveItem(list, from, to) {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  const [it] = next.splice(from, 1);
  next.splice(to, 0, it);
  return next;
}

export function sameGuidelineSet(a, b) {
  if (!a || !b) return false;
  const norm = (s) => JSON.stringify({ i: String(s.intro_note || '').trim(), d: (s.dos || []).map(key), n: (s.donts || []).map(key) });
  return norm(a) === norm(b);
}

/** What the public page shows: the trek's published set, else the general guidelines. */
export function effectiveGuidelines({ published, general, fallback }) {
  const usable = (s) => s && (Array.isArray(s.dos) && s.dos.length || Array.isArray(s.donts) && s.donts.length);
  // A trek-specific set replaces the general Do's & Don'ts; the general note (e.g. the lunch-box rule) still shows unless the trek has its own.
  if (usable(published)) return { ...published, intro_note: published.intro_note || general?.intro_note || fallback?.intro_note || null, scope: 'trek' };
  if (usable(general)) return { ...general, scope: 'general' };
  return { ...fallback, scope: 'general' };
}
