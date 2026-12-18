/**
 * Optional trip extras for a trip page (staging step 50: public.trek_add_ons).
 * Visitors see active extras of visible trips only (row-level security).
 * An extra is never added to a price in the browser: the page only states
 * whether it is included, charged separately, or confirmed by the team.
 */
import { useEffect, useState } from 'react';
import { platformClient } from '../services/platform/platformClient.js';

export function describeTripExtra(a) {
  if (!a) return '';
  if (a.is_included) return 'Included in the package price';
  if (a.price_inr == null) return 'Optional extra · charge confirmed by our team';
  return `Optional extra · ₹${Number(a.price_inr).toLocaleString('en-IN')} ${a.price_unit === 'per_group' ? 'per group' : 'per person'}`;
}

/** { extras, available, loading } for one trip id. */
export function useTripExtras(trekId) {
  const [state, setState] = useState({ extras: [], available: false, loading: true });
  useEffect(() => {
    let alive = true;
    if (!trekId || !platformClient.isConfigured?.()) {
      setState({ extras: [], available: false, loading: false });
      return undefined;
    }
    platformClient.repository
      .list('trek_add_ons', {
        select: 'id, title, description, price_inr, price_unit, is_included, display_order',
        eq: { trek_id: trekId, is_active: true },
        orderBy: 'display_order',
        ascending: true,
        limit: 50
      })
      .then(({ data, error }) => {
        if (alive) setState({ extras: error ? [] : data || [], available: !error, loading: false });
      })
      .catch(() => { if (alive) setState({ extras: [], available: false, loading: false }); });
    return () => { alive = false; };
  }, [trekId]);
  return state;
}
