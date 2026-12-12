/**
 * Privacy, Terms Acceptance, Marketing Preferences, Guardian Verification,
 * Personal Data Export & Deletion Workflow Client Layer.
 *
 * Gracefully degrades to local/auth fallback hints if Stage 4 Supabase tables
 * have not yet been migrated, without inventing fake consent records.
 */
import { supabase, supabaseEnabled } from './supabase.js';
import { POLICY_VERSIONS } from '../config/complianceConfig.js';
import { fetchCustomerProfile, fetchMyBookings } from './customer.js';
import { readConsent } from './consent.js';

const PENDING_CONSENT_KEY = 'anth:pending-consent:v1';

function isTableOrRpcMissing(err) {
  if (!err) return false;
  const msg = String(err.message || '');
  return (
    err.code === '42P01' ||
    err.code === '42883' ||
    err.code === 'PGRST202' ||
    err.code === 'PGRST205' ||
    /does not exist|could not find the table|could not find the function/i.test(msg)
  );
}

/**
 * Queue pre-verification acceptance & optional marketing choices captured at registration
 * so they flush into `user_legal_acceptances` and `user_marketing_preferences` once authenticated.
 */
export function queueRegistrationConsent({ termsAccepted, privacyAccepted, marketingPrefs, source = 'registration' }) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      PENDING_CONSENT_KEY,
      JSON.stringify({
        termsAccepted: Boolean(termsAccepted),
        privacyAccepted: Boolean(privacyAccepted),
        termsVersion: POLICY_VERSIONS.terms,
        privacyVersion: POLICY_VERSIONS.privacy,
        marketingPrefs: marketingPrefs || null,
        acceptedAt: new Date().toISOString(),
        source
      })
    );
  } catch {
    /* ignore */
  }
}

export async function flushPendingRegistrationConsent(user) {
  if (!user || !supabaseEnabled || !supabase) return;
  let pending = null;
  try {
    const raw = window.localStorage.getItem(PENDING_CONSENT_KEY);
    pending = raw ? JSON.parse(raw) : null;
  } catch {
    return;
  }
  if (!pending) return;

  try {
    if (pending.termsAccepted && pending.privacyAccepted) {
      await recordLegalAcceptances(user, [
        { document_type: 'terms', document_version: pending.termsVersion || POLICY_VERSIONS.terms, source: pending.source || 'registration' },
        { document_type: 'privacy', document_version: pending.privacyVersion || POLICY_VERSIONS.privacy, source: pending.source || 'registration' }
      ]);
    }
    if (pending.marketingPrefs && Object.values(pending.marketingPrefs).some(Boolean)) {
      await saveMarketingPreferences(user, {
        ...pending.marketingPrefs,
        source: pending.source || 'registration'
      });
    }
    window.localStorage.removeItem(PENDING_CONSENT_KEY);
  } catch {
    /* leave queued if offline/pending migration */
  }
}

export async function recordLegalAcceptances(user, docs) {
  if (!user || !supabaseEnabled || !supabase) return { saved: false, migrationPending: true };
  const now = new Date().toISOString();
  const rows = docs.map((d) => ({
    user_id: user.id,
    document_type: d.document_type,
    document_version: d.document_version,
    accepted: true,
    accepted_at: now,
    source: d.source || 'registration'
  }));
  // Acceptance records are write-once evidence. A repeat acceptance of the same version
  // (registration, then each booking) must not fail: ON CONFLICT DO NOTHING keeps the
  // first record and needs no UPDATE permission (finding BK-01, report 83).
  const { error } = await supabase
    .from('user_legal_acceptances')
    .upsert(rows, { onConflict: 'user_id,document_type,document_version', ignoreDuplicates: true });

  if (error) {
    if (isTableOrRpcMissing(error)) return { saved: false, migrationPending: true };
    throw error;
  }
  return { saved: true, migrationPending: false };
}

export async function fetchLegalAcceptances(user) {
  if (!user || !supabaseEnabled || !supabase) return { items: [], migrationPending: false };
  const { data, error } = await supabase
    .from('user_legal_acceptances')
    .select('id, document_type, document_version, accepted, accepted_at, source, created_at')
    .eq('user_id', user.id)
    .order('accepted_at', { ascending: false });
  if (error) {
    if (isTableOrRpcMissing(error)) return { items: [], migrationPending: true };
    return { items: [], error };
  }
  return { items: data || [], migrationPending: false };
}

export async function fetchMarketingPreferences(user) {
  const defaults = {
    promotional_emails: false,
    trekking_offers: false,
    travel_updates: false,
    newsletters: false,
    unsubscribed: false,
    consented_at: null,
    source: 'profile'
  };
  if (!user || !supabaseEnabled || !supabase) return { prefs: defaults, migrationPending: false };

  const { data, error } = await supabase
    .from('user_marketing_preferences')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    if (isTableOrRpcMissing(error)) return { prefs: defaults, migrationPending: true };
    return { prefs: defaults, error };
  }
  return { prefs: data ? { ...defaults, ...data } : defaults, migrationPending: false };
}

export async function saveMarketingPreferences(user, next) {
  if (!user || !supabaseEnabled || !supabase) {
    throw new Error('Authentication required to update marketing preferences.');
  }
  const anyOn = Boolean(
    next.promotional_emails || next.trekking_offers || next.travel_updates || next.newsletters
  );
  const unsubscribed = Boolean(next.unsubscribed);
  const now = new Date().toISOString();

  const payload = {
    user_id: user.id,
    promotional_emails: unsubscribed ? false : Boolean(next.promotional_emails),
    trekking_offers: unsubscribed ? false : Boolean(next.trekking_offers),
    travel_updates: unsubscribed ? false : Boolean(next.travel_updates),
    newsletters: unsubscribed ? false : Boolean(next.newsletters),
    consented_at: !unsubscribed && anyOn ? now : next.consented_at || null,
    unsubscribed,
    unsubscribed_at: unsubscribed ? now : null,
    source: next.source || 'privacy_dashboard',
    updated_at: now
  };

  const { data, error } = await supabase
    .from('user_marketing_preferences')
    .upsert(payload, { onConflict: 'user_id' })
    .select('*')
    .maybeSingle();

  if (error) {
    if (isTableOrRpcMissing(error)) return { prefs: payload, migrationPending: true };
    throw error;
  }

  // Keep minimal suppression list aligned if unsubscribed
  if (unsubscribed && user.email) {
    await supabase.from('marketing_suppression_list').upsert(
      { email: user.email.toLowerCase(), reason: 'user_unsubscribed', source: 'privacy_dashboard', suppressed_at: now },
      { onConflict: 'email' }
    );
  }
  return { prefs: data || payload, migrationPending: false };
}

export async function submitUnsubscribeByEmail(email, reason = 'user_unsubscribed') {
  const clean = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) {
    throw new Error('Please enter a valid email address.');
  }
  if (!supabaseEnabled || !supabase) {
    throw new Error('Online unsubscribe requires a live database connection.');
  }
  const { data, error } = await supabase.rpc('unsubscribe_marketing_email', {
    p_email: clean,
    p_reason: reason
  });
  if (error) {
    if (isTableOrRpcMissing(error)) {
      return { ok: false, migrationPending: true };
    }
    throw error;
  }
  return { ok: true, data };
}

export async function fetchMyPrivacyRequests(user) {
  if (!user || !supabaseEnabled || !supabase) return { requests: [], migrationPending: false };
  const { data, error } = await supabase
    .from('privacy_requests')
    .select('id, request_type, status, reason, rejection_reason, retention_note, requested_at, resolved_at')
    .eq('user_id', user.id)
    .order('requested_at', { ascending: false });

  if (error) {
    if (isTableOrRpcMissing(error)) return { requests: [], migrationPending: true };
    return { requests: [], error };
  }
  return { requests: data || [], migrationPending: false };
}

export async function submitPrivacyRequest(user, { requestType, reason }) {
  if (!user || !supabaseEnabled || !supabase) {
    throw new Error('Authentication required to submit privacy requests.');
  }
  const { data, error } = await supabase
    .from('privacy_requests')
    .insert({
      user_id: user.id,
      request_type: requestType,
      status: 'submitted',
      reason: String(reason || '').trim().slice(0, 600) || null
    })
    .select('id, request_type, status, reason, requested_at')
    .maybeSingle();

  if (error) {
    if (isTableOrRpcMissing(error)) {
      throw new Error('Privacy requests require applying the Stage 4 compliance SQL migration in Supabase.');
    }
    throw error;
  }
  return data;
}

export async function submitGuardianConsentRequest(user, { minorDob, guardianName, guardianEmail, relationship }) {
  if (!user || !supabaseEnabled || !supabase) {
    throw new Error('Sign in required to submit guardian consent.');
  }
  const { data, error } = await supabase
    .from('guardian_consents')
    .insert({
      user_id: user.id,
      minor_dob: minorDob,
      guardian_name: guardianName.trim().slice(0, 120),
      guardian_email: guardianEmail.trim().toLowerCase().slice(0, 180),
      guardian_relationship: relationship.trim().slice(0, 60),
      verification_status: 'pending_verification',
      verification_method: 'coordinator_review'
    })
    .select('*')
    .maybeSingle();

  if (error) {
    if (isTableOrRpcMissing(error)) {
      throw new Error('Guardian verification requires applying the Stage 4 compliance SQL migration in Supabase.');
    }
    throw error;
  }
  return data;
}

export async function fetchMyGuardianConsents(user) {
  if (!user || !supabaseEnabled || !supabase) return { items: [], migrationPending: false };
  const { data, error } = await supabase
    .from('guardian_consents')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });
  if (error) {
    if (isTableOrRpcMissing(error)) return { items: [], migrationPending: true };
    return { items: [], error };
  }
  return { items: data || [], migrationPending: false };
}

/**
 * Compile authenticated user's own structured JSON personal data export.
 * Queries strictly `user.id` records via server RPC (when present) or RLS-scoped client queries.
 */
export async function buildMyDataExport(user) {
  if (!user) throw new Error('Authentication required for data export.');

  if (supabaseEnabled && supabase) {
    const { data: rpcData, error: rpcErr } = await supabase.rpc('export_my_data');
    if (!rpcErr && rpcData) {
      return {
        exportedAt: new Date().toISOString(),
        source: 'supabase_rpc',
        cookiePreferencesDevice: readConsent(),
        ...rpcData
      };
    }
  }

  const [{ profile }, { bookings }, { items: legalAcceptances }, { prefs: marketingPreferences }, { requests: privacyRequests }, { items: guardianConsents }] =
    await Promise.all([
      fetchCustomerProfile(user),
      fetchMyBookings(user),
      fetchLegalAcceptances(user),
      fetchMarketingPreferences(user),
      fetchMyPrivacyRequests(user),
      fetchMyGuardianConsents(user)
    ]);

  return {
    exportedAt: new Date().toISOString(),
    source: 'rls_client_queries',
    account: {
      id: user.id,
      email: user.email,
      created_at: user.created_at,
      auth_provider: user.app_metadata?.provider || 'email'
    },
    profile,
    bookings,
    legalAcceptances,
    marketingPreferences,
    cookiePreferencesDevice: readConsent(),
    guardianConsents,
    privacyRequests
  };
}
