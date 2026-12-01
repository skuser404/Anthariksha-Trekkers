/**
 * Cookie & Optional Script/Embed Consent Manager (`anth:consent:v1`).
 *
 * - Strictly Necessary cookies/storage always remain active.
 * - Analytics, Marketing, and Functional Preferences default to `false` (opt-in only).
 * - Blocks third-party optional embeds (e.g., Google Maps) and future optional SDKs
 *   until explicit consent is stored for the current cookie policy version.
 * - The current version is published server-side (consent_policy_settings) by a
 *   super administrator; a stored choice for any other version is ignored and
 *   the visitor is asked again. Pure rules live in consentCore.js.
 */
import { useCallback, useEffect, useState } from 'react';
import { POLICY_VERSIONS } from '../config/complianceConfig.js';
import { supabase, supabaseEnabled } from './supabase.js';
import {
  buildConsentRecord, categoryAllowed, consentLogRow, effectivePolicyVersion, isValidPolicyVersion, normalizeConsent
} from './consentCore.js';

const STORAGE_KEY = 'anth:consent:v1';
const SESSION_ID_KEY = 'anth:consent:sid';
const CHANGE_EVENT = 'anth:consent-change';
const OPEN_EVENT = 'anth:open-cookie-settings';
const SERVER_VERSION_KEY = 'anth:consent:server-version';

let serverVersion = (() => {
  try {
    const v = typeof window !== 'undefined' ? window.sessionStorage.getItem(SERVER_VERSION_KEY) : null;
    return isValidPolicyVersion(v) ? v : null;
  } catch {
    return null;
  }
})();
let serverVersionPromise = null;

/** Version a stored choice must match right now. */
export function currentPolicyVersion() {
  return effectivePolicyVersion(serverVersion, POLICY_VERSIONS.cookies);
}

/**
 * Fetches the published cookie policy version once per page load (public,
 * read-only). If it changed, listeners re-read consent and the banner reappears.
 */
export function syncServerPolicyVersion() {
  if (!supabaseEnabled || !supabase || typeof window === 'undefined') return Promise.resolve(currentPolicyVersion());
  if (serverVersionPromise) return serverVersionPromise;
  serverVersionPromise = (async () => {
    try {
      const { data, error } = await supabase
        .from('consent_policy_settings')
        .select('cookie_policy_version')
        .eq('id', 1)
        .maybeSingle();
      const v = !error && isValidPolicyVersion(data?.cookie_policy_version) ? data.cookie_policy_version : null;
      if (v && v !== serverVersion) {
        serverVersion = v;
        try { window.sessionStorage.setItem(SERVER_VERSION_KEY, v); } catch { /* storage unavailable */ }
        window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: null }));
      }
    } catch {
      /* table not migrated yet: keep the build-time version */
    }
    return currentPolicyVersion();
  })();
  return serverVersionPromise;
}

export const COOKIE_CATEGORIES = [
  {
    key: 'necessary',
    label: 'Strictly Necessary',
    required: true,
    description: 'Needed for the site to work: keeping you signed in (anth-auth), secure sign-in links, your wishlist, and remembering your privacy choices. These cannot be switched off.'
  },
  {
    key: 'functional',
    label: 'Functional Preferences',
    required: false,
    description: 'Allows third-party embeds, currently only the Google map on the Contact page. When it is on, Google receives your IP address and may set its own cookies.'
  },
  {
    key: 'analytics',
    label: 'Analytics',
    required: false,
    description: 'Would allow anonymous usage statistics. No analytics tool is installed, so this switch currently has no effect; any future tool will load only when it is on.'
  },
  {
    key: 'marketing',
    label: 'Marketing',
    required: false,
    description: 'Would allow advertising or campaign measurement. No marketing tracker is installed, so this switch currently has no effect.'
  }
];

function getSessionToken() {
  try {
    let sid = window.localStorage.getItem(SESSION_ID_KEY);
    if (!sid) {
      sid = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
      window.localStorage.setItem(SESSION_ID_KEY, sid);
    }
    return sid;
  } catch {
    return 'ephemeral';
  }
}

export function readConsent() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    // Re-prompts automatically when the policy version changes or the record was tampered with.
    return normalizeConsent(JSON.parse(raw), currentPolicyVersion());
  } catch {
    return null;
  }
}

export function hasConsent(category) {
  return categoryAllowed(readConsent(), category);
}

async function logConsentToServer(record) {
  if (!supabaseEnabled || !supabase) return;
  try {
    const { data } = await supabase.auth.getSession();
    const userId = data?.session?.user?.id || null;
    // created_at is set by the database (the column is not client-writable).
    await supabase.from('cookie_consent_logs').insert(consentLogRow(record, getSessionToken(), userId));
  } catch {
    /* Non-blocking if Stage 4 table hasn't been migrated yet */
  }
}

export function saveConsent(prefs, action = 'custom') {
  const record = buildConsentRecord(prefs, action, currentPolicyVersion());
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    /* keep in-memory event */
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: record }));
  logConsentToServer(record);
  return record;
}

export function withdrawOptionalConsent() {
  return saveConsent({ functional: false, analytics: false, marketing: false }, 'withdraw');
}

export function openCookieSettings() {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT));
}

export function useCookieConsent() {
  const [consent, setConsent] = useState(() => readConsent());

  useEffect(() => {
    syncServerPolicyVersion();
  }, []);

  useEffect(() => {
    const sync = (e) => setConsent(e?.detail || readConsent());
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY) setConsent(readConsent());
    };
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const acceptAll = useCallback(
    () => saveConsent({ functional: true, analytics: true, marketing: true }, 'accept_all'),
    []
  );
  const rejectOptional = useCallback(
    () => saveConsent({ functional: false, analytics: false, marketing: false }, 'reject_optional'),
    []
  );
  const saveCustom = useCallback(
    (prefs) => saveConsent(prefs, 'custom'),
    []
  );

  return {
    consent,
    decided: Boolean(consent),
    hasFunctional: Boolean(consent?.functional),
    hasAnalytics: Boolean(consent?.analytics),
    hasMarketing: Boolean(consent?.marketing),
    acceptAll,
    rejectOptional,
    saveCustom,
    withdraw: withdrawOptionalConsent
  };
}

/**
 * Helper to block optional script execution until explicit category consent exists.
 */
export function runWithConsent(category, fn) {
  if (!hasConsent(category)) return false;
  fn();
  return true;
}
