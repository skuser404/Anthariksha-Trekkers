/**
 * Finds records that still reference a storage object's public URL, so the
 * Media Library never deletes an image that a trek, gallery item, destination,
 * itinerary day or theme is still displaying.
 *
 * Fail-safe: if any lookup errors (table missing, RLS, network), the result is
 * marked `incomplete` and callers must NOT delete.
 */
import { supabase, supabaseEnabled } from './supabase.js';

const TEXT_COLUMNS = [
  { table: 'treks', column: 'image', label: (r) => `Trek cover · ${r.name || r.id}`, select: 'id, name' },
  { table: 'gallery_images', column: 'src', label: (r) => `Gallery item · ${r.caption || r.id}`, select: 'id, caption' },
  { table: 'trek_images', column: 'image_url', label: (r) => `Trek image · ${r.trek_id}`, select: 'id, trek_id' },
  { table: 'trek_itinerary_days', column: 'image_url', label: (r) => `Itinerary day · ${r.trek_id}`, select: 'id, trek_id' },
  { table: 'destinations', column: 'cover_image_url', label: (r) => `Destination · ${r.name || r.id}`, select: 'id, name' },
  { table: 'site_themes', column: 'hero_image_override', label: (r) => `Theme hero · ${r.name || r.slug}`, select: 'id, name, slug' },
  { table: 'site_themes', column: 'logo_override', label: (r) => `Theme logo · ${r.name || r.slug}`, select: 'id, name, slug' }
];

export async function findMediaReferences(publicUrl) {
  if (!supabaseEnabled || !supabase || !publicUrl) {
    return { references: [], incomplete: true, errors: ['Backend unavailable'] };
  }

  const references = [];
  const errors = [];

  const textLookups = TEXT_COLUMNS.map(async (spec) => {
    const { data, error } = await supabase.from(spec.table).select(spec.select).eq(spec.column, publicUrl).limit(20);
    if (error) {
      errors.push(`${spec.table}.${spec.column}: ${error.message}`);
      return;
    }
    for (const row of data || []) references.push(spec.label(row));
  });

  // treks.gallery is a jsonb array of URLs.
  const galleryLookup = (async () => {
    const { data, error } = await supabase
      .from('treks')
      .select('id, name')
      .filter('gallery', 'cs', JSON.stringify([publicUrl]))
      .limit(20);
    if (error) {
      errors.push(`treks.gallery: ${error.message}`);
      return;
    }
    for (const row of data || []) references.push(`Trek gallery · ${row.name || row.id}`);
  })();

  await Promise.all([...textLookups, galleryLookup]);
  return { references, incomplete: errors.length > 0, errors };
}
