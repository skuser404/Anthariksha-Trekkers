/**
 * Customer & session helpers over the existing Supabase Auth client.
 * Supports Email + Password authentication and genuine Google OAuth (PKCE)
 * whenever the Google provider is activated in Supabase Auth settings.
 */
import { useEffect, useState } from 'react';
import { supabase, supabaseEnabled } from './supabase.js';
import { flushPendingRegistrationConsent } from './privacy.js';
import { triggerCustomerSignInNotification } from './bookingService.js';
import { safeInternalPath } from './safeRedirect.js';

let cachedSettingsPromise = null;

async function fetchAuthSettings() {
  if (!supabaseEnabled) return { external: { email: false, google: false } };
  if (cachedSettingsPromise) return cachedSettingsPromise;
  const url = import.meta.env.VITE_SUPABASE_URL;
  const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;
  cachedSettingsPromise = fetch(`${url.replace(/\/+$/, '')}/auth/v1/settings`, {
    headers: { apikey: anon }
  })
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}));
  return cachedSettingsPromise;
}

export function useAuthProviders() {
  const envForce = import.meta.env.VITE_GOOGLE_AUTH_ENABLED === 'true';
  const [state, setState] = useState({
    googleEnabled: envForce,
    emailEnabled: supabaseEnabled,
    loading: supabaseEnabled && !envForce
  });

  useEffect(() => {
    if (!supabaseEnabled) return;
    let cancelled = false;
    fetchAuthSettings().then((settings) => {
      if (cancelled) return;
      const ext = settings?.external || {};
      setState({
        googleEnabled: Boolean(envForce || ext.google),
        emailEnabled: ext.email !== false,
        loading: false
      });
    });
    return () => { cancelled = true; };
  }, [envForce]);

  return state;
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

export async function signInWithGoogle(redirectPath = '/login') {
  if (!supabaseEnabled || !supabase) throw new Error('Accounts are not available on this deployment yet.');
  const safePath = safeInternalPath(redirectPath, '/login');
  const target = `${window.location.origin}/login?next=${encodeURIComponent(safePath)}`;
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: target,
      queryParams: { access_type: 'offline', prompt: 'select_account' }
    }
  });
  if (error) throw error;
  return data;
}

export async function signUp(email, password, fullName) {
  if (!supabaseEnabled) throw new Error('Accounts are not available on this deployment yet.');
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName || null },
      emailRedirectTo: `${window.location.origin}/login`
    }
  });
  if (error) throw error;
  return data; // data.session is null when e-mail confirmation is required
}

export async function resetPassword(email, returnPath = null) {
  if (!supabaseEnabled) throw new Error('Accounts are not available on this deployment yet.');
  // Only same-site paths; the admin form passes '/control-room'.
  const safeReturn = safeInternalPath(returnPath, null);
  const next = safeReturn ? `&next=${encodeURIComponent(safeReturn)}` : '';
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/login?mode=recovery${next}`
  });
  if (error) throw error;
}

export async function updatePassword(password) {
  if (!supabaseEnabled) throw new Error('Accounts are not available on this deployment yet.');
  const { data, error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
  return data;
}

export async function signOut() {
  if (!supabaseEnabled) return;
  await supabase.auth.signOut();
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
