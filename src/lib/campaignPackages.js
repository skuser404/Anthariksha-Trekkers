// Campaign packages (with / without transport) — admin data layer for staging steps 90–95.
// Prices are entered in whole rupees and validated again on the server
// (admin_save_campaign_package). The browser never decides what a customer pays.
import { supabase, supabaseEnabled } from './supabase.js';

export {
  PACKAGE_KEYS, PACKAGE_DEFAULT_LABELS, isPackagesBackendMissing, packagePayloadFromForm, formFromPackage, describePackagePrice
} from './campaignPackageRules.js';

function client() {
  if (!supabaseEnabled || !supabase) throw new Error('Backend disconnected.');
  return supabase;
}

async function call(fn, args) {
  const { data, error } = await client().rpc(fn, args);
  if (error) throw error;
  return data;
}

export const loadCampaignPackages = (slug) => call('admin_get_campaign_packages', { p_campaign_slug: slug });
export const saveCampaignPackage = (payload) => call('admin_save_campaign_package', { p: payload });
export const addCampaignReviewItem = (slug, trekId, item) =>
  call('admin_add_campaign_review_item', { p_campaign_slug: slug, p_trek_id: trekId, p_item: item });
export const resolveCampaignReviewItem = (id, status, note) =>
  call('admin_resolve_campaign_review_item', { p_item_id: id, p_status: status, p_note: note ?? null });
// Departure seats and public listing (step 72). Needs booking-manager permission; audited on the server.
export const saveDepartureSettings = (departureId, settings) =>
  call('admin_save_departure_settings', { p_departure_id: departureId, p: settings });
