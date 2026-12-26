/**
 * Maps verified `EXPLORE_PLACES` slugs to their real destination directory IDs
 * (`src/data/demo/geography.demo.js`). Kept separate from `explorePlaces.js` so
 * NY27 baseline integrity checks on `explorePlaces.js` remain untouched.
 */
export const EXPLORE_PLACE_DESTINATION_ID = Object.freeze({
  horanadu: 'att-horanadu-temple',
  kalaseshwara: 'att-kalaseshwara',
  'hanging-bridge': 'att-hanging-bridge',
  'samse-tea': 'att-samse-tea',
  'somavathi-falls': 'att-somavathi'
});

export function explorePlaceDestinationUrl(slug) {
  const destId = EXPLORE_PLACE_DESTINATION_ID[slug];
  return destId ? `/destinations/${destId}` : null;
}
