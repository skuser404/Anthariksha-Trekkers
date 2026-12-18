/**
 * Public homestay listings (staging step 50: public.homestays).
 *
 * Row-level security returns only published and "unavailable" homestays to
 * visitors; drafts and archived rows never reach the browser. Before step 50
 * the table does not exist and the hook returns { homestays: [], available: false }.
 */
import { useEffect, useState } from 'react';
import { platformClient } from '../services/platform/platformClient.js';

const PUBLIC_COLUMNS = [
  'id', 'slug', 'name', 'status', 'short_description', 'description', 'state', 'district', 'location', 'map_url',
  'price_inr', 'price_unit', 'price_notes', 'is_available', 'availability_note', 'amenities', 'cover_image_url',
  'gallery', 'contact_phone', 'contact_whatsapp', 'contact_email', 'nearby_trek_ids', 'display_order'
].join(', ');

export const HOMESTAY_PRICE_UNIT_LABELS = {
  per_person_per_night: 'per person per night',
  per_room_per_night: 'per room per night',
  per_night: 'per night'
};

/** Whether visitors can book this stay now (published and marked available). */
export function homestayBookable(h) {
  return Boolean(h) && h.status === 'published' && h.is_available !== false;
}

export async function fetchPublicHomestays() {
  if (!platformClient.isConfigured?.()) return { homestays: [], available: false };
  try {
    const { data, error } = await platformClient.repository.list('homestays', {
      select: PUBLIC_COLUMNS, orderBy: 'display_order', ascending: true, limit: 200
    });
    if (error) return { homestays: [], available: false };
    return { homestays: (data || []).filter((h) => h.status === 'published' || h.status === 'unavailable'), available: true };
  } catch {
    return { homestays: [], available: false };
  }
}

/** { homestays, available, loading } */
export function usePublicHomestays() {
  const [state, setState] = useState({ homestays: [], available: false, loading: true });
  useEffect(() => {
    let alive = true;
    fetchPublicHomestays().then((d) => { if (alive) setState({ ...d, loading: false }); });
    return () => { alive = false; };
  }, []);
  return state;
}
