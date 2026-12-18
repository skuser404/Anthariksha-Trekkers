/**
 * Public seasonal-campaign feed (staging step 50: get_live_campaigns()).
 *
 * The server returns only campaigns that are published, enabled, past their
 * publication time and not ended, with their published trips and prices it
 * computed itself: list price, campaign price, and the price after the
 * campaign's coupon for one person (only while that coupon is live). The
 * browser displays these figures; it never calculates a discount.
 *
 * Before step 50 the function does not exist: the hook returns
 * { campaigns: [], available: false } and callers keep their own fallback.
 */
import { useEffect, useState } from 'react';
import { platformClient } from '../services/platform/platformClient.js';

const cache = new Map(); // homepageOnly → { at, data }
const TTL_MS = 60_000;

export async function fetchLiveCampaigns({ homepageOnly = false } = {}) {
  const key = homepageOnly ? 'home' : 'all';
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data;
  if (!platformClient.isConfigured?.()) return { campaigns: [], available: false };
  try {
    const rows = await platformClient.repository.rpc('get_live_campaigns', { p_homepage_only: Boolean(homepageOnly) });
    const data = { campaigns: Array.isArray(rows) ? rows : [], available: true };
    cache.set(key, { at: Date.now(), data });
    return data;
  } catch {
    return { campaigns: [], available: false };
  }
}

/** { campaigns, available, loading } */
export function useLiveCampaigns({ homepageOnly = false } = {}) {
  const [state, setState] = useState({ campaigns: [], available: false, loading: true });
  useEffect(() => {
    let alive = true;
    fetchLiveCampaigns({ homepageOnly }).then((data) => {
      if (alive) setState({ ...data, loading: false });
    });
    return () => { alive = false; };
  }, [homepageOnly]);
  return state;
}

/** One live campaign by slug, plus the entry for one of its trips (optional). */
export function useLiveCampaign(slug, trekId = null) {
  const { campaigns, available, loading } = useLiveCampaigns();
  const campaign = campaigns.find((c) => c.slug === slug) || null;
  const trip = campaign && trekId ? (campaign.treks || []).find((t) => t.trek_id === trekId) || null : null;
  return { campaign, trip, available, loading };
}

/** Rupees from paise for display (null stays null). */
export function paiseToRupees(paise) {
  return paise == null ? null : Math.round(Number(paise) / 100);
}
