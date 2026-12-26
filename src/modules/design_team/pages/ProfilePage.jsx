import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  UserRound, ShieldCheck, KeyRound, Mail, Phone, Calendar,
  CheckCircle2, AlertCircle, Loader2, Pencil, Save, X, CalendarCheck, Heart, LogOut
} from 'lucide-react';
import { PageHero, Container, LoadingState, ButtonLink } from '../../../design/primitives.jsx';
import { FormField, FormInput, FormSelect } from '../../../design/forms.jsx';
import { useSession, updatePassword, signOut, displayName, avatarUrlOf, authProviderOf } from '../../../lib/auth.js';
import { customerPasswordProblems, passwordProblemMessage, describeAuthError } from '../../../lib/authFlow.js';
import { triggerCustomerPasswordChangedNotification } from '../../../lib/bookingService.js';
import { fetchCustomerProfile, saveCustomerProfile } from '../../../lib/customer.js';
import { usePageTitle } from '../../../app/usePageTitle.js';

const GENDER_OPTIONS = [
  { value: '', label: 'Prefer not to specify' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'non_binary', label: 'Non-binary' }
];

const fmtDate = (iso) => {
  if (!iso) return 'Not available';
  try {
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return 'Not available';
  }
};

export default function ProfilePage() {
  usePageTitle('My Profile');
  const { user } = useSession();
  const [loading, setLoading] = useState(true);
  const [schemaExtended, setSchemaExtended] = useState(false);
  const [profile, setProfile] = useState(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ full_name: '', phone: '', date_of_birth: '', gender: '' });
  const [errors, setErrors] = useState({});
  const [saveState, setSaveState] = useState({ busy: false, message: null, error: null });

  const [pwForm, setPwForm] = useState({ next: '', confirm: '' });
  const [pwState, setPwState] = useState({ busy: false, message: null, error: null });

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setLoading(true);
    fetchCustomerProfile(user).then(({ profile: loaded, schemaExtended: ext }) => {
      if (cancelled) return;
      setProfile(loaded);
      setSchemaExtended(ext);
      setForm({
        full_name: loaded?.full_name || '',
        phone: loaded?.phone || '',
        date_of_birth: loaded?.date_of_birth || '',
        gender: loaded?.gender || ''
      });
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [user]);

  if (loading) {
    return (
      <>
        <PageHero eyebrow="Account" title="My Profile" />
        <section className="bg-mist-50 py-14"><Container><LoadingState label="Loading your profile…" /></Container></section>
      </>
    );
  }

  const fullName = displayName(user, profile);
  const avatar = avatarUrlOf(user, profile);
  const providerRaw = authProviderOf(user, profile);
  const providerLabel = providerRaw === 'google' ? 'Google OAuth' : 'Email & Password';
  const supportsPasswordChange =
    providerRaw === 'email' || (user?.identities || []).some((i) => i.provider === 'email');
  const initials = fullName.split(/\s+/).filter(Boolean).map((s) => s[0]).join('').slice(0, 2).toUpperCase();
  const todayStr = new Date().toISOString().slice(0, 10);

  function startEdit() {
    setForm({
      full_name: profile?.full_name || '',
      phone: profile?.phone || '',
      date_of_birth: profile?.date_of_birth || '',
      gender: profile?.gender || ''
    });
    setErrors({});
    setSaveState({ busy: false, message: null, error: null });
    setEditing(true);
  }

  function cancelEdit() {
    setErrors({});
    setSaveState({ busy: false, message: null, error: null });
    setEditing(false);
  }

  function validateProfile() {
    const next = {};
    if (form.full_name.trim().length < 2) next.full_name = 'Enter at least 2 characters for your name.';
    if (form.phone.trim()) {
      const digits = form.phone.replace(/\D/g, '');
      if (digits.length < 7 || digits.length > 15) next.phone = 'Enter a valid phone number (7–15 digits).';
    }
    if (form.date_of_birth && form.date_of_birth > todayStr) {
      next.date_of_birth = 'Date of birth cannot be in the future.';
    }
    setErrors(next);
    return !Object.keys(next).length;
  }

  async function onSaveProfile(e) {
    e.preventDefault();
    if (!validateProfile()) return;
    setSaveState({ busy: true, message: null, error: null });
    try {
      const res = await saveCustomerProfile(user, form);
      setProfile((prev) => ({
        ...prev,
        ...(res.profile || {}),
        full_name: form.full_name.trim(),
        phone: form.phone.trim() || null,
        date_of_birth: form.date_of_birth || null,
        gender: form.gender || null
      }));
      setEditing(false);
      setSaveState({
        busy: false,
        error: null,
        message: res.migrationPending
          ? 'Saved to your session metadata (apply the Stage 3 database migration to store extended fields in public.profiles).'
          : 'Profile updated successfully.'
      });
    } catch (err) {
      setSaveState({ busy: false, message: null, error: err.message || 'Could not update profile.' });
    }
  }

  async function onChangePassword(e) {
    e.preventDefault();
    setPwState({ busy: false, message: null, error: null });
    const problem = passwordProblemMessage(customerPasswordProblems(pwForm.next, { email: user?.email }));
    if (problem) {
      return setPwState({ busy: false, message: null, error: problem });
    }
    if (pwForm.next !== pwForm.confirm) {
      return setPwState({ busy: false, message: null, error: 'Passwords do not match.' });
    }
    setPwState({ busy: true, message: null, error: null });
    try {
      await updatePassword(pwForm.next);
      if (user) triggerCustomerPasswordChangedNotification(user);
      setPwForm({ next: '', confirm: '' });
      setPwState({ busy: false, error: null, message: 'Your password has been updated and a security alert is queued.' });
    } catch (err) {
      setPwState({ busy: false, message: null, error: describeAuthError(err, 'update').message });
    }
  }

  return (
    <>
      <PageHero
        eyebrow="Customer Account"
        title="My Profile"
        intro="Manage your personal trekker details, security settings, and saved account preferences."
        breadcrumb={[{ label: 'Home', to: '/' }, { label: 'My Profile' }]}
      >
        <div className="mt-5 flex flex-wrap gap-2.5">
          <ButtonLink to="/my-bookings" variant="primary" size="sm">
            <CalendarCheck size={15} aria-hidden /> My Bookings
          </ButtonLink>
          <ButtonLink to="/wishlist" variant="secondary" size="sm">
            <Heart size={15} aria-hidden /> Wishlist
          </ButtonLink>
        </div>
      </PageHero>

      <section className="bg-mist-50 py-10 lg:py-14">
        <Container className="max-w-[1040px] space-y-6">
          {/* Header summary banner */}
          <div className="surface-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 sm:h-20 sm:w-20 shrink-0 overflow-hidden rounded-full bg-forest-900 text-sand-100 grid place-items-center text-[22px] font-bold ring-2 ring-mountain-600/25">
                {avatar ? (
                  <img src={avatar} alt={fullName} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                ) : (
                  initials || <UserRound size={26} aria-hidden />
                )}
              </div>
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-surface-green px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em] text-mountain-700">
                  <ShieldCheck size={11} aria-hidden /> {profile?.account_status === 'suspended' ? 'Suspended' : 'Active Member'}
                </div>
                <h2 className="serif mt-1.5 text-[24px] sm:text-[28px] font-medium text-forest-900 truncate">{fullName}</h2>
                <p className="text-[14px] text-muted truncate">{user.email}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {!editing && (
                <button type="button" onClick={startEdit} className="btn btn-primary">
                  <Pencil size={15} aria-hidden /> Update Profile
                </button>
              )}
              <button type="button" onClick={() => signOut()} className="btn btn-secondary text-error">
                <LogOut size={15} aria-hidden /> Sign Out
              </button>
            </div>
          </div>

          {!schemaExtended && (
            <div className="flex items-start gap-2.5 rounded-card border border-sky-500/20 bg-sky-100/70 px-4 py-3 text-[13.5px] text-charcoal">
              <AlertCircle size={16} className="mt-[2px] shrink-0 text-sky-700" aria-hidden />
              <span>
                Extended profile columns (`phone`, `date_of_birth`, `gender`, `avatar_url`) require applying the Stage 3 SQL migration in Supabase; edits save safely to account metadata in the meantime.
              </span>
            </div>
          )}

          {saveState.message && (
            <div role="status" className="flex items-start gap-2.5 rounded-card border border-mountain-500/30 bg-surface-green px-4 py-3 text-[14px] text-forest-900">
              <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-mountain-600" aria-hidden />
              <span>{saveState.message}</span>
            </div>
          )}
          {saveState.error && (
            <div role="alert" className="flex items-start gap-2.5 rounded-card border border-error/30 bg-error-50 px-4 py-3 text-[14px] text-error">
              <AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden />
              <span>{saveState.error}</span>
            </div>
          )}

          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Personal information */}
            <div className="lg:col-span-7 surface-card p-6 sm:p-7">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-line">
                <div>
                  <p className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-mountain-600">Personal Information</p>
                  <h3 className="serif mt-1 text-[22px] font-medium text-forest-900">Trekker details</h3>
                </div>
                {!editing && (
                  <button type="button" onClick={startEdit} className="text-[13px] font-bold text-sky-700 hover:underline">
                    Edit
                  </button>
                )}
              </div>

              {editing ? (
                <form onSubmit={onSaveProfile} noValidate className="mt-5 space-y-4">
                  <FormField id="pf-name" label="Full name" required error={errors.full_name}>
                    <FormInput
                      id="pf-name"
                      value={form.full_name}
                      onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                      maxLength={120}
                      error={errors.full_name}
                    />
                  </FormField>

                  <FormField id="pf-email" label="Email address" hint="Managed via authentication sign-in">
                    <FormInput id="pf-email" value={user.email || ''} disabled className="bg-mist-50 text-muted" />
                  </FormField>

                  <FormField id="pf-phone" label="Phone number" error={errors.phone} hint="Used by our team to coordinate trek pickups">
                    <FormInput
                      id="pf-phone"
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="+91 98765 43210"
                      maxLength={24}
                      error={errors.phone}
                    />
                  </FormField>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <FormField id="pf-dob" label="Date of birth" error={errors.date_of_birth} hint="Optional">
                      <FormInput
                        id="pf-dob"
                        type="date"
                        max={todayStr}
                        value={form.date_of_birth || ''}
                        onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                        error={errors.date_of_birth}
                      />
                    </FormField>

                    <FormField id="pf-gender" label="Gender" hint="Optional">
                      <FormSelect
                        id="pf-gender"
                        value={form.gender || ''}
                        onChange={(e) => setForm({ ...form, gender: e.target.value })}
                      >
                        {GENDER_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </FormSelect>
                    </FormField>
                  </div>

                  <div className="pt-2 flex flex-wrap gap-2.5">
                    <button type="submit" disabled={saveState.busy} className="btn btn-primary">
                      {saveState.busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Save size={15} aria-hidden />}
                      Save Changes
                    </button>
                    <button type="button" onClick={cancelEdit} disabled={saveState.busy} className="btn btn-secondary">
                      <X size={15} aria-hidden /> Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <dl className="mt-5 grid sm:grid-cols-2 gap-5 text-[14.5px]">
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Full Name</dt>
                    <dd className="mt-1 font-semibold text-forest-900">{fullName}</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
                      <Mail size={12} aria-hidden /> Email Address
                    </dt>
                    <dd className="mt-1 font-semibold text-charcoal break-all">{user.email}</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
                      <Phone size={12} aria-hidden /> Phone Number
                    </dt>
                    <dd className="mt-1 font-semibold text-charcoal">{profile?.phone || 'Not provided yet'}</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
                      <Calendar size={12} aria-hidden /> Date of Birth
                    </dt>
                    <dd className="mt-1 font-semibold text-charcoal">
                      {profile?.date_of_birth ? fmtDate(profile.date_of_birth) : 'Not provided'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Gender</dt>
                    <dd className="mt-1 font-semibold text-charcoal">
                      {GENDER_OPTIONS.find((g) => g.value === (profile?.gender || ''))?.label || 'Not specified'}
                    </dd>
                  </div>
                </dl>
              )}
            </div>

            {/* Account status & security */}
            <div className="lg:col-span-5 space-y-6">
              <div className="surface-card p-6 sm:p-7">
                <p className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-mountain-600">Account Information</p>
                <h3 className="serif mt-1 text-[22px] font-medium text-forest-900">Sign-in details</h3>
                <dl className="mt-4 space-y-3.5 text-[14px]">
                  <div className="flex items-center justify-between gap-3 py-2 border-b border-line">
                    <dt className="text-muted">Authentication provider</dt>
                    <dd className="font-bold text-forest-900">{providerLabel}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2 border-b border-line">
                    <dt className="text-muted">Account created</dt>
                    <dd className="font-semibold text-charcoal">{fmtDate(profile?.created_at || user.created_at)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-muted">Account status</dt>
                    <dd className="inline-flex items-center gap-1.5 rounded-full bg-success-50 px-2.5 py-0.5 text-[12px] font-bold text-success capitalize">
                      <ShieldCheck size={13} aria-hidden /> {profile?.account_status || 'active'}
                    </dd>
                  </div>
                </dl>
                <div className="mt-4 pt-3 border-t border-line">
                  <ButtonLink to="/account/privacy" variant="secondary" size="sm" className="w-full justify-center">
                    <ShieldCheck size={14} aria-hidden /> Privacy &amp; Data Dashboard
                  </ButtonLink>
                </div>
              </div>

              <div className="surface-card p-6 sm:p-7">
                <div className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.14em] text-mountain-600">
                  <KeyRound size={13} aria-hidden /> Security
                </div>
                <h3 className="serif mt-1 text-[22px] font-medium text-forest-900">Change password</h3>

                {supportsPasswordChange ? (
                  <form onSubmit={onChangePassword} noValidate className="mt-4 space-y-3.5">
                    <FormField id="pf-new-pw" label="New password" hint="Minimum 8 characters">
                      <FormInput
                        id="pf-new-pw"
                        type="password"
                        autoComplete="new-password"
                        value={pwForm.next}
                        onChange={(e) => setPwForm({ ...pwForm, next: e.target.value })}
                      />
                    </FormField>
                    <FormField id="pf-confirm-pw" label="Confirm new password">
                      <FormInput
                        id="pf-confirm-pw"
                        type="password"
                        autoComplete="new-password"
                        value={pwForm.confirm}
                        onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })}
                      />
                    </FormField>
                    {pwState.error && <p role="alert" className="text-[13px] font-semibold text-error">{pwState.error}</p>}
                    {pwState.message && <p role="status" className="text-[13px] font-semibold text-mountain-700">{pwState.message}</p>}
                    <button type="submit" disabled={pwState.busy} className="btn btn-secondary w-full">
                      {pwState.busy && <Loader2 size={15} className="animate-spin" aria-hidden />}
                      Update Password
                    </button>
                  </form>
                ) : (
                  <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
                    This account signs in through <strong>{providerLabel}</strong>. Password management is handled by your Google account security settings.
                  </p>
                )}
              </div>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
