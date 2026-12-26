import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_REGIONAL_CONTEXT,
  REGIONAL_FESTIVALS,
  getLocalRegionalOverrides,
  getStoredRegionPreference,
  mergeRegionalFestivals,
  resolveRegionalExperience,
  setStoredRegionPreference
} from '../lib/regionalFestivals.js';
import { supabase, supabaseEnabled } from '../lib/supabase.js';

/**
 * Provides the active Karnataka-first regional festival context, greeting
 * sequence, and safe visitor region selector (no geolocation inference).
 * Merges built-in defaults with optional `site_regional_festivals` DB rows
 * (if SQL 119 has been applied) and local admin preview overrides.
 */
export function useRegionalFestival({ previewNow = null, regionOverride = null } = {}) {
  const [storedRegion, setStoredRegion] = useState(() => getStoredRegionPreference());
  const [dbOverrides, setDbOverrides] = useState([]);
  const [localOverrides, setLocalOverrides] = useState(() => getLocalRegionalOverrides());

  useEffect(() => {
    const onRegion = (e) => setStoredRegion(e?.detail?.region || getStoredRegionPreference());
    const onLocal = () => setLocalOverrides(getLocalRegionalOverrides());
    window.addEventListener('anth:region-changed', onRegion);
    window.addEventListener('anth:regional-festivals-changed', onLocal);
    return () => {
      window.removeEventListener('anth:region-changed', onRegion);
      window.removeEventListener('anth:regional-festivals-changed', onLocal);
    };
  }, []);

  useEffect(() => {
    if (!supabaseEnabled || !supabase) return undefined;
    let cancelled = false;
    supabase
      .from('site_regional_festivals')
      .select('id, name, local_name, states, region_label, language, date_mode, month, day, duration_days, start_date, end_date, date_notes, greetings, theme_slug, festival_design, accent_palette, hero_image, cultural_note, priority, enabled')
      .limit(100)
      .then(({ data, error }) => {
        if (!cancelled && !error && Array.isArray(data) && data.length > 0) {
          setDbOverrides(data);
        }
      })
      .catch(() => { /* optional table (SQL 119) not installed yet — built-in registry stays active */ });
    return () => { cancelled = true; };
  }, []);

  const region = regionOverride || storedRegion || DEFAULT_REGIONAL_CONTEXT;

  const festivals = useMemo(
    () => mergeRegionalFestivals(mergeRegionalFestivals(REGIONAL_FESTIVALS, dbOverrides), localOverrides),
    [dbOverrides, localOverrides]
  );

  const experience = useMemo(
    () => resolveRegionalExperience({ now: previewNow ?? Date.now(), region, festivals }),
    [previewNow, region, festivals]
  );

  return {
    ...experience,
    allFestivals: festivals,
    setRegion: (next) => setStoredRegionPreference(next)
  };
}
