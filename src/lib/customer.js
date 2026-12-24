/**
 * Customer profile & booking-history data access, strictly scoped to the
 * authenticated user's own `user.id` and Supabase RLS.
 *
 * Gracefully handles deployments before the Stage 3 additive SQL migration is
 * applied (never invents records or exposes other users' data).
 */
import { supabase, supabaseEnabled } from './supabase.js';
import { bucketCustomerRecords } from './bookingBuckets.js';

export { bucketCustomerRecords };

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
 * Fetch only records owned by the authenticated user (`user_id = user.id`).
 * Never returns other users' records or fabricated sample bookings.
 */
export async function fetchMyBookings(user) {
  if (!supabaseEnabled || !supabase || !user) {
    return {
      bookings: [],
      enquiries: [],
      payments: [],
      invoices: [],
      documents: [],
      cancellations: [],
      refunds: [],
      migrationPending: false,
      error: null,
    };
  }

  const variantSelect =
    'id, user_id, booking_ref, booking_code, source_enquiry_id, trek_id, trek_name, full_name, customer_email, phone, trek_date, return_date, party_size, pickup_location, accommodation_pref, transport_pref, package_variant, package_price_breakdown, emergency_contact, notes, status, payment_status, category, currency, unit_price_paise, subtotal_paise, coupon_code, discount_paise, final_amount_paise, total_amount_paise, total_paid_paise, outstanding_paise, tax_rate_bps, tax_amount_paise, tax_label, completed_at, created_at';
  const extendedSelect =
    'id, user_id, booking_ref, booking_code, source_enquiry_id, trek_id, trek_name, full_name, customer_email, phone, trek_date, return_date, party_size, pickup_location, accommodation_pref, transport_pref, emergency_contact, notes, status, payment_status, category, currency, unit_price_paise, subtotal_paise, coupon_code, discount_paise, final_amount_paise, total_amount_paise, total_paid_paise, outstanding_paise, tax_rate_bps, tax_amount_paise, tax_label, completed_at, created_at';

  let { data, error } = await supabase
    .from('bookings')
    .select(variantSelect)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  // Graceful fallback on pre-111 databases where package_variant columns are not installed yet
  if (error && isSchemaMissingError(error)) {
    ({ data, error } = await supabase
      .from('bookings')
      .select(extendedSelect)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }));
  }

  if (error && isSchemaMissingError(error)) {
    const legacy = await supabase
      .from('bookings')
      .select(
        'id, user_id, booking_ref, trek_id, full_name, phone, trek_date, party_size, pickup_location, notes, status, payment_status, category, currency, unit_price_paise, subtotal_paise, coupon_code, discount_paise, final_amount_paise, created_at'
      )
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (legacy.error) {
      return {
        bookings: [],
        enquiries: [],
        payments: [],
        invoices: [],
        documents: [],
        cancellations: [],
        refunds: [],
        migrationPending: isSchemaMissingError(legacy.error),
        error: isSchemaMissingError(legacy.error) ? null : legacy.error,
      };
    }
    return {
      bookings: legacy.data || [],
      enquiries: [],
      payments: [],
      invoices: [],
      documents: [],
      cancellations: [],
      refunds: [],
      migrationPending: true,
      error: null,
    };
  }

  if (error) {
    return {
      bookings: [],
      enquiries: [],
      payments: [],
      invoices: [],
      documents: [],
      cancellations: [],
      refunds: [],
      migrationPending: false,
      error,
    };
  }

  const bookingRows = data || [];
  const bookingIds = bookingRows.map((b) => b.id);

  const [enqRes, payRes, invRes, docRes, cancRes, refRes, commRes, certRes] = await Promise.all([
    supabase
      .from('booking_enquiries')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    bookingIds.length > 0
      ? supabase
          .from('booking_payments')
          .select('*')
          .in('booking_id', bookingIds)
          .order('payment_date', { ascending: true })
      : Promise.resolve({ data: [] }),
    bookingIds.length > 0
      ? supabase
          .from('invoices')
          .select('*')
          .in('booking_id', bookingIds)
          .order('issued_at', { ascending: false })
      : Promise.resolve({ data: [] }),
    supabase
      .from('booking_documents')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('cancellations')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    bookingIds.length > 0
      ? supabase
          .from('refunds')
          .select('*')
          .in('booking_id', bookingIds)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] }),
    bookingIds.length > 0
      ? supabase
          .from('email_campaign_recipients')
          .select('id, campaign_id, booking_id, delivery_status, sent_at, created_at')
          .in('booking_id', bookingIds)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] }),
    supabase
      .from('trek_certificates')
      .select('*')
      .eq('user_id', user.id)
      .order('issued_at', { ascending: false })
      .then((r) => r, () => ({ data: [] })),
  ]);

  const secondarySources = [
    ['booking_enquiries', enqRes],
    ['booking_payments', payRes],
    ['invoices', invRes],
    ['booking_documents', docRes],
    ['cancellations', cancRes],
    ['refunds', refRes],
    ['email_campaign_recipients', commRes],
    ['trek_certificates', certRes],
  ];
  const partialErrors = secondarySources
    .filter(([, res]) => Boolean(res?.error))
    .map(([source, res]) => ({ source, code: res.error?.code || 'query_error' }));
  if (partialErrors.length > 0 && typeof console !== 'undefined') {
    console.warn('[customer] partial booking detail load errors:', partialErrors.map((p) => `${p.source}:${p.code}`).join(', '));
  }

  return {
    bookings: bookingRows,
    enquiries: enqRes.data || [],
    payments: payRes.data || [],
    invoices: invRes.data || [],
    documents: docRes.data || [],
    cancellations: cancRes.data || [],
    refunds: refRes.data || [],
    communications: commRes.data || [],
    certificates: certRes?.data || [],
    partialErrors,
    migrationPending: false,
    error: null,
  };
}
