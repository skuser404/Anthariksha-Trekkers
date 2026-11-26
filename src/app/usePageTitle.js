import { useEffect } from 'react';

const BASE = 'Anthariksha Trekkers';
const HOME = 'Anthariksha Trekkers — Treks, Homestays & Adventures from Bangalore';

/** Sets document.title for the current route. */
export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ${BASE}` : HOME;
  }, [title]);
}
