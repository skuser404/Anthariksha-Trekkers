/**
 * Trek id → place id in the geography hierarchy (src/lib/geography.js).
 * Derived from each trek's existing `region` label. Placement inherits the
 * DEMO status of the geography dataset until DATABASE ships real locations.
 *
 * `categories` lists the Sector 01 search categories a listing belongs to.
 * `activityTypes` lists explicit verified activity tags per trek (no regex guessing).
 * Every listing also belongs to `explore`.
 */
export const TREK_LOCATIONS = {
  kudremukh: { place: 'dst-kudremukh', categories: ['trekking', 'homestays'], activityTypes: ['sunrise'] },
  kodachadri: { place: 'dst-kodachadri', categories: ['trekking'], activityTypes: ['waterfall'] },
  tadiandamol: { place: 'dst-tadiandamol', categories: ['trekking'], activityTypes: [] },
  'kumara-parvatha': { place: 'dst-kumara-parvatha', categories: ['trekking'], activityTypes: ['sunrise', 'camping'] },
  netravati: { place: 'dst-netravati', categories: ['trekking'], activityTypes: ['waterfall', 'camping'] },
  skandagiri: { place: 'dst-skandagiri', categories: ['trekking', 'activities'], activityTypes: ['night-trek', 'sunrise'] },
  'kunti-betta': { place: 'dst-kunti-betta', categories: ['trekking', 'activities'], activityTypes: ['night-trek', 'sunrise', 'camping'] },
  'ettina-bhuja': { place: 'dst-ettina-bhuja', categories: ['trekking'], activityTypes: [] },
  mullayanagiri: { place: 'dst-mullayanagiri', categories: ['trekking'], activityTypes: [] },
  'narasimha-parvatha': { place: 'dst-narasimha-parvatha', categories: ['trekking'], activityTypes: ['waterfall'] },
  gokarna: { place: 'dst-gokarna', categories: ['trekking', 'activities'], activityTypes: ['beach', 'sunrise', 'camping'] },
  bandaje: { place: 'dst-bandaje', categories: ['trekking', 'activities'], activityTypes: ['waterfall', 'sunrise', 'camping'] },
  kurinjal: { place: 'dst-kurinjal', categories: ['trekking'], activityTypes: [] },
  'ballalarayana-durga': { place: 'dst-ballalarayana', categories: ['trekking'], activityTypes: ['sunrise', 'waterfall', 'camping'] },
  gangadikal: { place: 'dst-gangadikal', categories: ['trekking'], activityTypes: [] },
  valikunja: { place: 'dst-valikunja', categories: ['trekking'], activityTypes: [] },
  seethabumi: { place: 'dst-seethabumi', categories: ['trekking'], activityTypes: [] },
  'baba-budangiri': { place: 'dst-baba-budangiri', categories: ['trekking'], activityTypes: ['waterfall'] },
  'kemmangundi-z-point': { place: 'dst-kemmangundi', categories: ['trekking'], activityTypes: ['sunrise', 'waterfall'] },
  'deviramma-betta': { place: 'dst-deviramma', categories: ['trekking'], activityTypes: ['waterfall'] },
  kyatanamakki: { place: 'dst-kyatanamakki', categories: ['trekking'], activityTypes: ['sunrise'] },
  'chikmagalur-backpacking': { place: 'dst-chikmagalur-hills', categories: ['sightseeing', 'homestays'], activityTypes: ['sunrise', 'waterfall'] },
  coorg: { place: 'dst-coorg', categories: ['trekking', 'sightseeing'], activityTypes: ['sunrise', 'waterfall', 'rafting'] },
  wayanad: { place: 'dst-wayanad', categories: ['trekking', 'sightseeing'], activityTypes: ['waterfall'] },
  manali: { place: 'dst-manali', categories: ['sightseeing', 'activities'], activityTypes: ['waterfall'] },
  gadaikallu: { place: 'ka-dakshina-kannada', categories: ['trekking', 'activities'], activityTypes: ['sunrise'] },
  'bandaje-ballalarayana-durga': { place: 'dst-bandaje', categories: ['trekking', 'activities'], activityTypes: ['waterfall', 'sunrise', 'camping'] },
  'gokarna-beachside-new-year-2027': { place: 'dst-gokarna', categories: ['activities', 'sightseeing', 'explore'], activityTypes: ['beach', 'camping', 'sunrise'] }
};
