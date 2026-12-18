/**
 * Admin data access for the step-50 catalogue tables:
 *   catalogue_states, seasonal_campaigns, campaign_treks, homestays, trek_add_ons.
 *
 * Writes go to the tables directly; row-level security on the server only lets
 * catalogue editors write (public._can_edit_catalogue()), CHECK constraints
 * refuse HTML and unsafe URLs, and triggers record who changed what in the
 * audit log. The checks below only give a faster, clearer message: the server
 * repeats every one of them.
 */
import { platformClient } from '../services/platform/platformClient.js';
import { supabase, supabaseEnabled } from './supabase.js';

export const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,62}$/;
const URL_RE = /^(https:\/\/|\/images\/)[^\s<>"']+$/;
const PHONE_RE = /^\+?[0-9 ]{7,20}$/;
const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export const STATE_VISIBILITY_OPTIONS = [
  { value: 'auto', label: 'Automatic (shown when it has trips or a guide)' },
  { value: 'enabled', label: 'Always shown' },
  { value: 'unavailable', label: 'Currently unavailable (listed, no booking)' },
  { value: 'hidden', label: 'Hidden from the website' }
];

export const CAMPAIGN_STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft (not public)' },
  { value: 'published', label: 'Published' },
  { value: 'archived', label: 'Archived' }
];

export const HOMESTAY_STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft (not public)' },
  { value: 'published', label: 'Published' },
  { value: 'unavailable', label: 'Listed as unavailable' },
  { value: 'archived', label: 'Archived (not public)' }
];

export const HOMESTAY_PRICE_UNITS = [
  { value: 'per_person_per_night', label: 'per person per night' },
  { value: 'per_room_per_night', label: 'per room per night' },
  { value: 'per_night', label: 'per night' }
];

export function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63);
}

/** Missing table or column: step 50 has not been run on this database. */
export function isMissingCatalogueSchema(err) {
  const code = err?.code;
  const msg = String(err?.message || '');
  return Boolean(err?.missingRelation) || code === '42P01' || code === 'PGRST205' || code === 'PGRST204' || code === '42703'
    || /could not find the table|does not exist|schema cache/i.test(msg);
}

/** Server error → sentence an admin can act on. */
export function describeCatalogueError(err) {
  if (isMissingCatalogueSchema(err)) {
    return 'This needs staging step 50. Ask the owner to run 50_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_MIGRATION.sql.';
  }
  const code = err?.code;
  const msg = String(err?.message || '').trim();
  if (code === '23505' || /duplicate key/i.test(msg)) return 'Something with this name or address already exists. Choose another.';
  if (code === '23514' || /violates check constraint/i.test(msg)) {
    return 'The server refused a value: check lengths, remove < and > characters, and use https:// or /images/ links.';
  }
  if (code === '23503' || /foreign key/i.test(msg)) return msg || 'This record is still linked to other records.';
  if (code === '42501' || /row-level security|permission denied|not permitted/i.test(msg)) {
    return 'Permission denied: your role cannot change this, or the record no longer exists. Refresh and try again.';
  }
  return msg || 'The server did not accept this change.';
}

function clean(s) {
  const v = String(s ?? '').trim();
  return v === '' ? null : v;
}

function cleanList(list, maxItems, maxLen) {
  const out = (Array.isArray(list) ? list : String(list || '').split('\n'))
    .map((x) => String(x || '').trim())
    .filter(Boolean);
  if (out.length > maxItems) return { error: `At most ${maxItems} items.` };
  if (out.some((x) => x.length > maxLen || /[<>]/.test(x))) return { error: `Each item must be ${maxLen} characters or fewer, without < or >.` };
  return { value: out };
}

function optionalInt(v, { min, max, label }) {
  if (v === '' || v == null) return { value: null };
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) return { error: `${label} must be a whole number between ${min} and ${max}.` };
  return { value: n };
}

function toIso(localValue) {
  if (!localValue) return null;
  const d = new Date(localValue);
  return Number.isFinite(d.getTime()) ? d.toISOString() : 'invalid';
}

function checkText(value, max, label, required = false, min = 2) {
  const v = clean(value);
  if (!v) return required ? `${label} is required.` : null;
  if (v.length < min || v.length > max) return `${label} must be ${min}–${max} characters.`;
  if (/[<>]/.test(v)) return `${label} cannot contain < or >.`;
  return null;
}

function checkUrl(value, label) {
  const v = clean(value);
  if (!v) return null;
  if (v.length > 500 || !URL_RE.test(v)) return `${label} must start with https:// or /images/.`;
  return null;
}

// ── States ────────────────────────────────────────────────────────────────
export function stateFromForm(form, { isNew }) {
  const problems = [
    checkText(form.name, 80, 'Name', true),
    checkText(form.description, 1000, 'Description', false, 1),
    checkText(form.unavailable_message, 300, 'Unavailable message', false, 1),
    checkUrl(form.hero_image_url, 'Hero image')
  ].filter(Boolean);
  const code = isNew ? (clean(form.code) || slugify(form.name)) : form.code;
  if (isNew && !SLUG_RE.test(code || '')) problems.push('Code must be 2–63 lowercase letters, digits or hyphens.');
  const order = optionalInt(form.display_order, { min: 0, max: 100000, label: 'Display order' });
  if (order.error) problems.push(order.error);
  if (problems.length) return { error: problems[0] };
  const row = {
    visibility: form.visibility || 'auto',
    unavailable_message: clean(form.unavailable_message),
    description: clean(form.description),
    hero_image_url: clean(form.hero_image_url),
    display_order: order.value ?? 100
  };
  if (isNew) {
    Object.assign(row, {
      code,
      name: clean(form.name),
      region_type: form.region_type || 'region',
      zone: clean(form.zone)
    });
  } else if (form.is_custom) {
    row.name = clean(form.name);
  }
  return { value: row };
}

export async function saveState(form, { isNew }) {
  const { value, error } = stateFromForm(form, { isNew });
  if (error) throw new Error(error);
  if (isNew) return platformClient.repository.insert('catalogue_states', value);
  return platformClient.repository.update('catalogue_states', form.code, value, 'code');
}

export async function deleteState(code) {
  return platformClient.repository.remove('catalogue_states', code, 'code');
}

// ── Campaigns ─────────────────────────────────────────────────────────────
export function campaignFromForm(form) {
  const problems = [
    checkText(form.title, 120, 'Title', true, 3),
    checkText(form.subtitle, 200, 'Subtitle', false, 1),
    checkText(form.description, 2000, 'Description', false, 1),
    checkUrl(form.banner_image_url, 'Banner image')
  ].filter(Boolean);
  const slug = clean(form.slug) || slugify(form.title);
  if (!SLUG_RE.test(slug || '')) problems.push('Address (slug) must be 2–63 lowercase letters, digits or hyphens.');
  const phone = clean(form.contact_phone);
  if (phone && !PHONE_RE.test(phone)) problems.push('Contact phone must be 7–20 digits (spaces and a leading + allowed).');
  const highlights = cleanList(form.highlights, 20, 120);
  if (highlights.error) problems.push(`Highlights: ${highlights.error}`);
  const order = optionalInt(form.display_order, { min: 0, max: 100000, label: 'Display order' });
  if (order.error) problems.push(order.error);
  const publishAt = toIso(form.publish_at);
  const startsAt = toIso(form.starts_at);
  const endsAt = toIso(form.ends_at);
  if ([publishAt, startsAt, endsAt].includes('invalid')) problems.push('Enter valid dates.');
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) problems.push('The end must be after the offer start.');
  if (publishAt && endsAt && Date.parse(endsAt) <= Date.parse(publishAt)) problems.push('The end must be after the publication time.');
  if (problems.length) return { error: problems[0] };
  return {
    value: {
      slug,
      title: clean(form.title),
      subtitle: clean(form.subtitle),
      description: clean(form.description),
      status: form.status || 'draft',
      is_enabled: Boolean(form.is_enabled),
      publish_at: publishAt,
      starts_at: startsAt,
      ends_at: endsAt,
      banner_image_url: clean(form.banner_image_url),
      coupon_id: clean(form.coupon_id),
      highlights: highlights.value,
      contact_phone: phone,
      featured_on_homepage: Boolean(form.featured_on_homepage),
      display_order: order.value ?? 100
    }
  };
}

export async function saveCampaign(form) {
  const { value, error } = campaignFromForm(form);
  if (error) throw new Error(error);
  if (form.id) return platformClient.repository.update('seasonal_campaigns', form.id, value);
  return platformClient.repository.insert('seasonal_campaigns', value);
}

export async function deleteCampaign(id) {
  return platformClient.repository.remove('seasonal_campaigns', id);
}

export async function listCampaignTreks(campaignId) {
  const { data, error } = await platformClient.repository.list('campaign_treks', {
    eq: { campaign_id: campaignId }, orderBy: 'display_order', ascending: true, limit: 200
  });
  if (error) throw error;
  return data || [];
}

export function campaignTrekFromForm(form) {
  const promo = optionalInt(form.promo_price_inr, { min: 1, max: 10000000, label: 'Promotional price' });
  if (promo.error) return { error: promo.error };
  const orig = optionalInt(form.original_price_inr, { min: 1, max: 10000000, label: 'Original price' });
  if (orig.error) return { error: orig.error };
  const wtOrig = optionalInt(form.without_transport_original_inr, { min: 1, max: 10000000, label: 'Without-transport original price' });
  if (wtOrig.error) return { error: wtOrig.error };
  const wtPromo = optionalInt(form.without_transport_promo_inr, { min: 1, max: 10000000, label: 'Without-transport campaign price' });
  if (wtPromo.error) return { error: wtPromo.error };
  const transportAdd = optionalInt(form.transport_price_inr, { min: 0, max: 10000000, label: 'Transport price' });
  if (transportAdd.error) return { error: transportAdd.error };
  const slots = optionalInt(form.available_slots, { min: 0, max: 10000, label: 'Available slots' });
  if (slots.error) return { error: slots.error };

  const highlights = cleanList(form.highlights, 12, 120);
  if (highlights.error) return { error: `Trip highlights: ${highlights.error}` };
  const order = optionalInt(form.display_order, { min: 0, max: 100000, label: 'Display order' });
  if (order.error) return { error: order.error };
  return {
    value: {
      promo_price_inr: promo.value,
      original_price_inr: orig.value,
      without_transport_original_inr: wtOrig.value,
      without_transport_promo_inr: wtPromo.value,
      transport_price_inr: transportAdd.value,
      available_slots: slots.value,
      variant_booking_open: form.variant_booking_open !== false,
      highlights: highlights.value,
      is_featured: Boolean(form.is_featured),
      display_order: order.value ?? 100
    }
  };
}

function stripVariantCols(v) {
  return {
    promo_price_inr: v.promo_price_inr,
    highlights: v.highlights,
    is_featured: v.is_featured,
    display_order: v.display_order
  };
}

function requireClient() {
  if (!supabaseEnabled || !supabase) throw new Error('Backend disconnected.');
}

/** Adds or updates one trip in a campaign (composite key campaign_id + trek_id). */
export async function saveCampaignTrek(campaignId, trekId, form, { isNew }) {
  const { value, error } = campaignTrekFromForm(form);
  if (error) throw new Error(error);
  requireClient();
  const isMissingColErr = (err) => err && (err.code === '42703' || err.code === 'PGRST204' || /column .* does not exist/i.test(String(err.message || '')));

  if (isNew) {
    let { data, error: err } = await supabase.from('campaign_treks')
      .insert({ campaign_id: campaignId, trek_id: trekId, ...value }).select('*').maybeSingle();
    if (err && isMissingColErr(err)) {
      ({ data, error: err } = await supabase.from('campaign_treks')
        .insert({ campaign_id: campaignId, trek_id: trekId, ...stripVariantCols(value) }).select('*').maybeSingle());
      if (!err && data) data._variantColsPending = true;
    }
    if (err) throw err;
    return data;
  }
  let { data, error: err } = await supabase.from('campaign_treks').update(value)
    .eq('campaign_id', campaignId).eq('trek_id', trekId).select('*');
  if (err && isMissingColErr(err)) {
    ({ data, error: err } = await supabase.from('campaign_treks').update(stripVariantCols(value))
      .eq('campaign_id', campaignId).eq('trek_id', trekId).select('*'));
    if (!err && Array.isArray(data) && data[0]) data[0]._variantColsPending = true;
  }
  if (err) throw err;
  if (!Array.isArray(data) || data.length === 0) throw Object.assign(new Error('not permitted'), { code: '42501' });
  return data[0];
}

export async function removeCampaignTrek(campaignId, trekId) {
  requireClient();
  const { data, error } = await supabase.from('campaign_treks').delete()
    .eq('campaign_id', campaignId).eq('trek_id', trekId).select('trek_id');
  if (error) throw error;
  if (!Array.isArray(data) || data.length === 0) throw Object.assign(new Error('not permitted'), { code: '42501' });
  return { deleted: true };
}

// ── Homestays ─────────────────────────────────────────────────────────────
export function homestayFromForm(form) {
  const problems = [
    checkText(form.name, 120, 'Name', true),
    checkText(form.short_description, 300, 'Short description', false, 1),
    checkText(form.description, 4000, 'Description', false, 1),
    checkText(form.state, 80, 'State', false, 1),
    checkText(form.district, 80, 'District', false, 1),
    checkText(form.location, 200, 'Location', false, 1),
    checkText(form.price_notes, 300, 'Price notes', false, 1),
    checkText(form.availability_note, 300, 'Availability note', false, 1),
    checkUrl(form.cover_image_url, 'Cover image')
  ].filter(Boolean);
  const slug = clean(form.slug) || slugify(form.name);
  if (!SLUG_RE.test(slug || '')) problems.push('Address (slug) must be 2–63 lowercase letters, digits or hyphens.');
  const mapUrl = clean(form.map_url);
  if (mapUrl && (mapUrl.length > 500 || !/^https:\/\/[^\s<>"']+$/.test(mapUrl))) problems.push('Map link must start with https://.');
  for (const [key, label] of [['contact_phone', 'Phone'], ['contact_whatsapp', 'WhatsApp']]) {
    const v = clean(form[key]);
    if (v && !PHONE_RE.test(v)) problems.push(`${label} must be 7–20 digits (spaces and a leading + allowed).`);
  }
  const email = clean(form.contact_email);
  if (email && (email.length > 254 || !EMAIL_RE.test(email))) problems.push('Enter a valid e-mail address.');
  const price = optionalInt(form.price_inr, { min: 1, max: 1000000, label: 'Price' });
  if (price.error) problems.push(price.error);
  const amenities = cleanList(form.amenities, 40, 80);
  if (amenities.error) problems.push(`Amenities: ${amenities.error}`);
  const gallery = cleanList(form.gallery, 24, 500);
  if (gallery.error) problems.push(`Gallery: ${gallery.error}`);
  else if (gallery.value.some((u) => !URL_RE.test(u))) problems.push('Gallery links must start with https:// or /images/.');
  const order = optionalInt(form.display_order, { min: 0, max: 100000, label: 'Display order' });
  if (order.error) problems.push(order.error);
  if (problems.length) return { error: problems[0] };
  return {
    value: {
      slug,
      name: clean(form.name),
      status: form.status || 'draft',
      short_description: clean(form.short_description),
      description: clean(form.description),
      state: clean(form.state),
      district: clean(form.district),
      location: clean(form.location),
      map_url: mapUrl,
      price_inr: price.value,
      price_unit: form.price_unit || 'per_person_per_night',
      price_notes: clean(form.price_notes),
      is_available: form.is_available !== false,
      availability_note: clean(form.availability_note),
      amenities: amenities.value,
      cover_image_url: clean(form.cover_image_url),
      gallery: gallery.value,
      contact_phone: clean(form.contact_phone),
      contact_whatsapp: clean(form.contact_whatsapp),
      contact_email: email,
      nearby_trek_ids: Array.isArray(form.nearby_trek_ids) ? form.nearby_trek_ids : [],
      display_order: order.value ?? 100
    }
  };
}

export async function saveHomestay(form) {
  const { value, error } = homestayFromForm(form);
  if (error) throw new Error(error);
  if (form.id) return platformClient.repository.update('homestays', form.id, value);
  return platformClient.repository.insert('homestays', value);
}

export async function deleteHomestay(id) {
  return platformClient.repository.remove('homestays', id);
}

// ── Trip extras (optional add-ons) ──────────────────────────────────────────
export function addOnFromForm(form) {
  const problems = [
    checkText(form.title, 120, 'Title', true),
    checkText(form.description, 500, 'Description', false, 1)
  ].filter(Boolean);
  if (!clean(form.trek_id)) problems.push('Choose a trip.');
  const included = Boolean(form.is_included);
  const price = included ? { value: null } : optionalInt(form.price_inr, { min: 0, max: 1000000, label: 'Extra charge' });
  if (price.error) problems.push(price.error);
  const order = optionalInt(form.display_order, { min: 0, max: 100000, label: 'Display order' });
  if (order.error) problems.push(order.error);
  if (problems.length) return { error: problems[0] };
  return {
    value: {
      trek_id: clean(form.trek_id),
      title: clean(form.title),
      description: clean(form.description),
      price_inr: price.value,
      price_unit: form.price_unit === 'per_group' ? 'per_group' : 'per_person',
      is_included: included,
      is_active: form.is_active !== false,
      display_order: order.value ?? 100
    }
  };
}

export async function saveAddOn(form) {
  const { value, error } = addOnFromForm(form);
  if (error) throw new Error(error);
  if (form.id) return platformClient.repository.update('trek_add_ons', form.id, value);
  return platformClient.repository.insert('trek_add_ons', value);
}

export async function deleteAddOn(id) {
  return platformClient.repository.remove('trek_add_ons', id);
}

/** Uploads an image to a public bucket folder and returns its public URL. */
export async function uploadCatalogueImage(bucket, folder, file) {
  const res = await platformClient.storage.uploadImage(bucket, folder, file);
  if (!res?.publicUrl) throw new Error('Upload finished but no public link was returned.');
  return res.publicUrl;
}
