/**
 * Public hook for social links (single source of truth: `public.social_links`).
 * One shared fetch for every component on the page; refreshed when the tab
 * becomes visible again and immediately when the admin editor in this browser
 * publishes changes (BroadcastChannel). Other visitors see published changes on
 * their next page load or tab focus — nothing is cached in storage.
 */
import { useEffect, useState } from 'react';
import { supabase, supabaseEnabled } from './supabase.js';
import { FALLBACK_SOCIAL_LINKS, publicSocialLinks } from './socialLinks.js';

export const SOCIAL_CHANNEL = 'anth-social-links';
const FALLBACK = publicSocialLinks(FALLBACK_SOCIAL_LINKS);

let state = { links: supabaseEnabled ? [] : FALLBACK, loaded: !supabaseEnabled };
const listeners = new Set();
let inflight = null;

function emit(next) {
  state = next;
  for (const l of listeners) l(state);
}

export function refreshSocialLinks() {
  if (!supabaseEnabled || !supabase) return Promise.resolve(state);
  if (inflight) return inflight;
  inflight = (async () => {
    const fallbackTimer = typeof setTimeout === 'function'
      ? setTimeout(() => {
          if (!state.loaded) emit({ links: FALLBACK, loaded: false, fallback: true });
        }, 1800)
      : null;
    try {
      let res = await supabase
        .from('social_links')
        .select('platform, label, url, handle, icon_key, is_active, display_order')
        .eq('is_active', true)
        .order('display_order', { ascending: true });
      // icon_key arrives with staging step 20; older schemas fall back to the original columns
      // ONLY when the error points at a missing column (never double-fetch on network errors).
      const errMsg = String(res.error?.message || '');
      const missingIconCol = Boolean(res.error) && (res.error.code === '42703' || res.error.code === 'PGRST204' || /icon_key/i.test(errMsg));
      if (missingIconCol) {
        res = await supabase
          .from('social_links')
          .select('platform, label, url, handle, is_active, display_order')
          .eq('is_active', true)
          .order('display_order', { ascending: true });
      }
      if (res.error) throw res.error;
      emit({ links: publicSocialLinks(res.data), loaded: true });
    } catch {
      // Backend unreachable: show the static fallback only if nothing was loaded yet.
      if (!state.loaded) emit({ links: FALLBACK, loaded: true, fallback: true });
    } finally {
      if (fallbackTimer) clearTimeout(fallbackTimer);
      inflight = null;
    }
    return state;
  })();
  return inflight;
}

/** Tells other tabs of this browser (e.g. an open public page) to refetch. */
export function announceSocialLinksChanged() {
  try {
    const ch = new BroadcastChannel(SOCIAL_CHANNEL);
    ch.postMessage({ type: 'changed', at: Date.now() });
    ch.close();
  } catch { /* BroadcastChannel unsupported: tabs refresh on focus instead */ }
}

let wired = false;
function wireGlobalRefresh() {
  if (wired || typeof window === 'undefined') return;
  wired = true;
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshSocialLinks(); });
  try {
    const ch = new BroadcastChannel(SOCIAL_CHANNEL);
    ch.onmessage = () => refreshSocialLinks();
  } catch { /* ignore */ }
}

export function useSocialLinks() {
  const [snap, setSnap] = useState(state);
  useEffect(() => {
    listeners.add(setSnap);
    wireGlobalRefresh();
    if (!state.loaded) refreshSocialLinks();
    else setSnap(state);
    return () => { listeners.delete(setSnap); };
  }, []);
  return snap.links;
}
