/**
 * Customer profile & booking-history data access, strictly scoped to the
 * authenticated user's own `user.id` and Supabase RLS.
 *
 * Gracefully handles deployments before the Stage 3 additive SQL migration is
 * applied (never invents records or exposes other users' data).
 */
import { supabase, supabaseEnabled } from './supabase.js';

function isSchemaMissingError(err) {
  if (!err) return false;
  const msg = String(err.message || '');
  return (
    err.code === '42703' ||
    err.code === 'PGRST204' ||
    /column .* does not exist/i.test(msg) ||
    /could not find .* column/i.test(msg)
  );
}

/**
 * Load the signed-in user's profile row merged with safe presentation metadata.
 * Authorization/role still comes exclusively from `public.profiles.role`.
 */
export async function fetchCustomerProfile(user) {
  if (!user) return { profile: null, schemaExtended: false };
  const meta = user.user_metadata || {};
  const fallback = {
    id: user.id,
    email: user.email || '',
    role: 'user',
    full_name: meta.full_name || meta.name || '',
    avatar_url: meta.avatar_url || meta.picture || '',
    phone: meta.phone || '',
    date_of_birth: meta.date_of_birth || '',
    gender: meta.gender || '',
    auth_provider: user.app_metadata?.provider || 'email',
    account_status: 'active',
    created_at: user.created_at || null
  };

  if (!supabaseEnabled || !supabase) {
    return { profile: fallback, schemaExtended: false };
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, role, created_at, full_name, avatar_url, phone, date_of_birth, gender, auth_provider, account_status, updated_at')
    .eq('id', user.id)
    .maybeSingle();

  if (!error && data) {
    return {
      schemaExtended: true,
      profile: {
        ...fallback,
        ...data,
        full_name: data.full_name ?? fallback.full_name,
        avatar_url: data.avatar_url ?? fallback.avatar_url,
        phone: data.phone ?? fallback.phone,
        date_of_birth: data.date_of_birth ?? fallback.date_of_birth,
        gender: data.gender ?? fallback.gender,
        auth_provider: data.auth_provider || fallback.auth_provider
      }
    };
  }

  // Fallback to Stage 1 base columns if Stage 3 migration hasn't been applied yet
  if (isSchemaMissingError(error)) {
    const base = await supabase
      .from('profiles')
      .select('id, email, role, created_at')
      .eq('id', user.id)
      .maybeSingle();

    return {
      schemaExtended: false,
      profile: base.data ? { ...fallback, ...base.data } : fallback
    };
  }

  return { profile: fallback, schemaExtended: false, error };
}

/**
 * Persist customer-editable personal fields cleanly under `auth.uid() = id`.
 * Restricted columns (role, email, account_status) are never sent.
 */
export async function saveCustomerProfile(user, values) {
  if (!supabaseEnabled || !supabase || !user) {
    throw new Error('Sign in required to save profile changes.');
  }

  const cleanName = String(values.full_name || '').trim().slice(0, 120);
  const cleanPhone = String(values.phone || '').trim().slice(0, 24) || null;
  const cleanDob = String(values.date_of_birth || '').trim() || null;
  const cleanGender = String(values.gender || '').trim() || null;

  // Keep auth user_metadata aligned for display/fallback
  const { error: authErr } = await supabase.auth.updateUser({
    data: {
      full_name: cleanName || null,
      phone: cleanPhone,
      date_of_birth: cleanDob,
      gender: cleanGender
    }
  });
  if (authErr) throw authErr;

  const { data, error: dbErr } = await supabase
    .from('profiles')
    .update({
      full_name: cleanName || null,
      phone: cleanPhone,
      date_of_birth: cleanDob,
      gender: cleanGender
    })
    .eq('id', user.id)
    .select('id, email, role, created_at, full_name, avatar_url, phone, date_of_birth, gender, auth_provider, account_status, updated_at')
    .maybeSingle();

  if (dbErr) {
    if (isSchemaMissingError(dbErr)) {
      return { profile: null, migrationPending: true };
    }
    throw dbErr;
  }

  return { profile: data, migrationPending: false };
}

/**
 * Fetch only bookings owned by the authenticated user (`user_id = user.id`).
 * Never returns other users' records or fabricated sample bookings.
 */
export async function fetchMyBookings(user) {
  if (!supabaseEnabled || !supabase || !user) {
    return { bookings: [], migrationPending: false, error: null };
  }

  const { data, error } = await supabase
    .from('bookings')
    .select(
      'id, user_id, booking_ref, trek_id, full_name, phone, trek_date, party_size, pickup_location, notes, status, payment_status, category, currency, unit_price_paise, subtotal_paise, coupon_code, discount_paise, final_amount_paise, created_at'
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) {
    if (isSchemaMissingError(error)) {
      return { bookings: [], migrationPending: true, error: null };
    }
    return { bookings: [], migrationPending: false, error };
  }

  return { bookings: data || [], migrationPending: false, error: null };
}
