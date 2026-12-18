/**
 * Customer & session helpers over the existing Supabase Auth client.
 * Supports Email + Password authentication and genuine Google OAuth (PKCE)
 * whenever the Google provider is activated in Supabase Auth settings.
 */
import { useEffect, useState } from 'react';
import { supabase, supabaseEnabled } from './supabase.js';
import { flushPendingRegistrationConsent } from './privacy.js';
import { triggerCustomerSignInNotification, clearPendingBookingTrek } from './bookingService.js';
import { safeInternalPath } from './safeRedirect.js';
import { authCallbackUrl } from './authFlow.js';

// Only a successful answer is cached. A failed check is retried on the next call, so one
// network hiccup can no longer mark Google as "not configured" for the rest of the visit.
let settingsCache = null;
let settingsInflight = null;
// Google is offered only when the connected Supabase project reports it enabled. (The
// old VITE_GOOGLE_AUTH_ENABLED override is no longer read: forcing the button on when
// the provider is off sent customers to a raw Supabase error page.)

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function requestAuthSettings() {
  const url = String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;
  for (let attempt = 0; attempt < 3; attempt++) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 6000) : null;
    try {
      const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: anon }, signal: ctrl?.signal });
      if (res.ok) {
        const body = await res.json();
        const external = body?.external || {};
        return {
          status: 'ready',
          google: Boolean(external.google),
          email: external.email !== false,
          signup: body?.disable_signup !== true
        };
      }
    } catch {
      // retried below
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (attempt < 2) await wait(700 * (attempt + 1));
  }
  return { status: 'offline', google: false, email: true, signup: true };
}

/**
 * Which sign-in methods the connected Supabase project offers (public
 * /auth/v1/settings). status: 'ready' | 'offline' (could not be checked) | 'unavailable'
 * (this deployment has no Supabase connection).
 */
export async function getAuthProviders() {
  if (!supabaseEnabled) return { status: 'unavailable', google: false, email: false, signup: false };
  if (settingsCache) return settingsCache;
  if (!settingsInflight) {
    settingsInflight = requestAuthSettings()
      .then((s) => {
        if (s.status === 'ready') settingsCache = s;
        return s;
      })
      .finally(() => { settingsInflight = null; });
  }
  return settingsInflight;
}

function providersState(s, loading) {
  return {
    status: loading ? 'checking' : s.status,
    loading,
    enabled: supabaseEnabled,
    googleEnabled: s.status === 'ready' && s.google,
    emailEnabled: s.email,
    signupEnabled: s.signup
  };
}

export function useAuthProviders() {
  const [state, setState] = useState(() => (settingsCache
    ? providersState(settingsCache, false)
    : providersState(supabaseEnabled
      ? { status: 'checking', google: false, email: true, signup: true }
      : { status: 'unavailable', google: false, email: false, signup: false }, supabaseEnabled)));
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!supabaseEnabled) return undefined;
    let cancelled = false;
    getAuthProviders().then((s) => { if (!cancelled) setState(providersState(s, false)); });
    return () => { cancelled = true; };
  }, [round]);

  return { ...state, retry: () => { setState((s) => ({ ...s, status: 'checking', loading: true })); setRound((n) => n + 1); } };
}

export function useSession() {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(!supabaseEnabled);
  const [recoveryMode, setRecoveryMode] = useState(false);

  useEffect(() => {
    if (!supabaseEnabled || !supabase) return;
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      const s = data?.session || null;
      setSession(s);
      if (s?.user) flushPendingRegistrationConsent(s.user);
      setReady(true);
    }).catch(() => { if (!cancelled) setReady(true); });

    const { data: sub } = supabase.auth.onAuthStateChange((evt, s) => {
      if (evt === 'PASSWORD_RECOVERY') setRecoveryMode(true);
      if (evt === 'SIGNED_OUT') setRecoveryMode(false);
      setSession(s || null);
      if (s?.user) {
        flushPendingRegistrationConsent(s.user);
        if ((evt === 'SIGNED_IN' || evt === 'USER_UPDATED') && !s.user.is_anonymous) {
          triggerCustomerSignInNotification(s.user);
        }
      }
    });
    return () => {
      cancelled = true;
      sub?.subscription?.unsubscribe();
    };
  }, []);

  return {
    session,
    user: session?.user || null,
    ready,
    enabled: supabaseEnabled,
    recoveryMode,
    clearRecovery: () => setRecoveryMode(false)
  };
}

export async function signIn(email, password) {
  if (!supabaseEnabled) throw new Error('Accounts are not available on this deployment yet.');
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

/**
 * Starts Google sign-in. The browser leaves for Supabase's /authorize endpoint and
 * Google, then comes back to THIS origin's /login page (where the PKCE verifier saved
 * in this browser is found), which exchanges the one-time code and continues to
 * `redirectPath`. Supabase only honours the return URL if it is on the project's
 * Redirect URLs allow-list, so the allow-list is the server-side open-redirect guard;
 * the path is checked here as well.
 *
 * Only Google's basic scopes are requested and no Google refresh token
 * (no access_type=offline): the site never calls Google APIs for the customer.
 */
export async function signInWithGoogle(redirectPath = '/') {
  if (!supabaseEnabled || !supabase) throw new Error('Accounts are not available on this deployment yet.');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: authCallbackUrl(window.location.origin, { next: redirectPath }),
      queryParams: { prompt: 'select_account' }
    }
  });
  if (error) throw error;
  return data;
}

export async function signUp(email, password, fullName, returnPath = null) {
  if (!supabaseEnabled) throw new Error('Accounts are not available on this deployment yet.');
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName || null },
      // The confirmation link returns the customer to the page they registered from.
      emailRedirectTo: authCallbackUrl(window.location.origin, { next: returnPath })
    }
  });
  if (error) throw error;
  return data; // data.session is null when e-mail confirmation is required
}

export async function resetPassword(email, returnPath = null) {
  if (!supabaseEnabled) throw new Error('Accounts are not available on this deployment yet.');
  // Only same-site paths; the admin form passes '/control-room'.
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: authCallbackUrl(window.location.origin, { next: safeInternalPath(returnPath, null), recovery: true })
  });
  if (error) throw error;
}

export async function updatePassword(password) {
  if (!supabaseEnabled) throw new Error('Accounts are not available on this deployment yet.');
  const { data, error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
  return data;
}

/**
 * Ends the session on this device and revokes the user's refresh tokens on the server
 * (supabase-js default scope 'global'), then drops any half-finished enquiry context
 * so the next person on a shared device does not inherit it. An access token that was
 * already issued stays valid until it expires (Supabase default: 1 hour).
 * Resolves to { error } (null on success); it never throws.
 */
export async function signOut() {
  clearPendingBookingTrek();
  if (!supabaseEnabled || !supabase) return { error: null };
  let error = null;
  try {
    // Default scope: the server revokes this account's refresh tokens.
    ({ error } = await supabase.auth.signOut());
  } catch (err) {
    error = err;
  }
  if (error) dropLocalSession();
  return { error: error || null };
}

// supabase-js keeps the stored session when the logout request fails (offline, 5xx). The
// device must still be signed out, so remove the stored session and reload without it.
// The server-side session then ends when its refresh token expires.
function dropLocalSession() {
  try {
    Object.keys(localStorage).forEach((k) => {
      if (k === 'anth-auth' || k.startsWith('anth-auth-')) localStorage.removeItem(k);
    });
  } catch { /* storage unavailable */ }
  try { window.location.replace('/'); } catch { /* not in a browser */ }
}

export function displayName(user, profile = null) {
  if (profile?.full_name) return profile.full_name;
  if (!user) return '';
  return user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split('@')[0] || 'Traveller';
}

export function shortName(user, profile = null) {
  const full = displayName(user, profile).trim();
  if (!full) return '';
  return full.split(/\s+/)[0];
}

export function avatarUrlOf(user, profile = null) {
  const url = profile?.avatar_url || user?.user_metadata?.avatar_url || user?.user_metadata?.picture || '';
  return typeof url === 'string' && /^https?:\/\//i.test(url) ? url : null;
}

export function authProviderOf(user, profile = null) {
  return profile?.auth_provider || user?.app_metadata?.provider || 'email';
}
