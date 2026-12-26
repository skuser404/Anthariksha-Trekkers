import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * useGuardedSubmit — runs an async function with:
 *   - duplicate-call protection (synchronous ref in-flight lock)
 *   - cooldown after success (debounce, cleaned up on unmount)
 *   - a fingerprint so identical payloads can't double-fire
 *
 * Usage:
 *   const { run, busy, recentlySubmitted } = useGuardedSubmit(async (data) => { ... }, { cooldownMs: 3000 });
 *   <button disabled={busy} onClick={() => run(data)}>Submit</button>
 */
export function useGuardedSubmit(fn, { cooldownMs = 2500 } = {}) {
  const [busy, setBusy] = useState(false);
  const [recentlySubmitted, setRecent] = useState(false);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const cooldownTimerRef = useRef(null);
  const lastFingerprint = useRef(null);
  const lastFiredAt = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (cooldownTimerRef.current !== null) {
        clearTimeout(cooldownTimerRef.current);
        cooldownTimerRef.current = null;
      }
    };
  }, []);

  const run = useCallback(
    async (...args) => {
      const now = Date.now();
      let fp = null;
      try {
        fp = JSON.stringify(args);
      } catch {
        fp = null;
      }
      if (busyRef.current) return { skipped: 'busy' };
      if (fp !== null && fp === lastFingerprint.current && now - lastFiredAt.current < cooldownMs) {
        return { skipped: 'duplicate' };
      }
      busyRef.current = true;
      if (mountedRef.current) setBusy(true);
      try {
        const result = await fn(...args);
        lastFingerprint.current = fp;
        lastFiredAt.current = Date.now();
        if (mountedRef.current) {
          setRecent(true);
          if (cooldownTimerRef.current !== null) clearTimeout(cooldownTimerRef.current);
          cooldownTimerRef.current = setTimeout(() => {
            cooldownTimerRef.current = null;
            if (mountedRef.current) setRecent(false);
          }, cooldownMs);
        }
        return { ok: true, result };
      } catch (err) {
        return { ok: false, error: err };
      } finally {
        busyRef.current = false;
        if (mountedRef.current) setBusy(false);
      }
    },
    [fn, cooldownMs]
  );

  return { run, busy, recentlySubmitted };
}

/**
 * useDebounce — debounce any value (e.g., search input).
 * Returns the latest value after `ms` of inactivity.
 */
export function useDebounce(value, ms = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return debounced;
}
