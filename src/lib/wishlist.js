/**
 * Device-only wishlist (localStorage).
 *
 * There is no `wishlists` table yet (planned in docs/02 §5.1). Until the
 * DATABASE sector adds it, saved items live only in this browser, and the UI
 * says so. Every storage access is guarded: private mode or blocked storage
 * simply means an empty list.
 */
import { useCallback, useEffect, useState } from 'react';

const KEY = 'anth:wishlist:v1';
const EVENT = 'anth:wishlist-change';

function read() {
  try {
    const raw = window.localStorage.getItem(KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((s) => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

function write(list) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable — keep the in-memory state only */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: list }));
}

export function useWishlist() {
  const [items, setItems] = useState(() => (typeof window === 'undefined' ? [] : read()));

  useEffect(() => {
    const sync = (e) => setItems(Array.isArray(e?.detail) ? e.detail : read());
    const onStorage = (e) => { if (e.key === KEY) setItems(read()); };
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const toggle = useCallback((slug) => {
    setItems((prev) => {
      const next = prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug];
      write(next);
      return next;
    });
  }, []);

  const has = useCallback((slug) => items.includes(slug), [items]);

  return { items, has, toggle, count: items.length };
}
