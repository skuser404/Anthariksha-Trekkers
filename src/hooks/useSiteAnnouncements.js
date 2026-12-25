import { useEffect, useState } from 'react';
import { supabase, supabaseEnabled } from '../lib/supabase.js';
import { isAnnouncementLive } from '../lib/announcements.js';

const CORE_COLS = 'id, title, body, link_url, link_label, tone, display_as, is_active, starts_at, ends_at, display_order';
const EXTENDED_COLS = `${CORE_COLS}, announcement_type, display_location, show_popup, show_right_alert, homepage_only, dismiss_hours`;

let listeners = new Set();
let cachedState = { rawRows: [], liveRows: [], extendedSchema: true, ready: !supabaseEnabled };
let activeFetch = null;
let realtimeChannel = null;
let realtimeSeq = 0;

function notifyAll() {
  listeners.forEach((fn) => {
    try { fn(cachedState); } catch { /* ignore listener error */ }
  });
}

async function fetchAnnouncementsShared() {
  if (!supabaseEnabled || !supabase) {
    cachedState = { rawRows: [], liveRows: [], extendedSchema: true, ready: true };
    notifyAll();
    return cachedState;
  }
  if (activeFetch) return activeFetch;
  activeFetch = (async () => {
    try {
      let extendedSchema = cachedState.extendedSchema;
      let res = extendedSchema
        ? await supabase
            .from('announcements')
            .select(EXTENDED_COLS)
            .order('display_order', { ascending: true })
            .limit(30)
        : { error: { code: 'SKIP' } };

      if (res.error) {
        if (extendedSchema && /column|PGRST204|42703/i.test(`${res.error.code || ''} ${res.error.message || ''}`)) {
          extendedSchema = false;
        }
        res = await supabase
          .from('announcements')
          .select(CORE_COLS)
          .order('display_order', { ascending: true })
          .limit(30);
      }
      if (!res.error && Array.isArray(res.data)) {
        const now = Date.now();
        cachedState = {
          rawRows: res.data,
          liveRows: res.data.filter((a) => isAnnouncementLive(a, now)),
          extendedSchema,
          ready: true
        };
      } else {
        cachedState = { ...cachedState, ready: true };
      }
    } catch {
      cachedState = { ...cachedState, ready: true };
    } finally {
      activeFetch = null;
      notifyAll();
    }
    return cachedState;
  })();
  return activeFetch;
}

function ensureRealtime() {
  if (realtimeChannel || !supabaseEnabled || !supabase) return;
  try {
    realtimeChannel = supabase
      .channel(`realtime:announcements-shared:${++realtimeSeq}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, () => {
        fetchAnnouncementsShared();
      })
      .subscribe();
  } catch {
    realtimeChannel = null;
  }
}

export function refreshSiteAnnouncements() {
  return fetchAnnouncementsShared();
}

export function useSiteAnnouncements() {
  const [state, setState] = useState(cachedState);
  useEffect(() => {
    listeners.add(setState);
    if (supabaseEnabled && supabase) {
      ensureRealtime();
      fetchAnnouncementsShared();
    }
    return () => {
      listeners.delete(setState);
    };
  }, []);
  return state;
}
