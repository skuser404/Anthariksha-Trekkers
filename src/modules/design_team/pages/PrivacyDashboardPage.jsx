import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Download, ShieldCheck, Mail, Cookie, Trash2, Users,
  CheckCircle2, AlertCircle, Loader2, FileCheck2, Info
} from 'lucide-react';
import { PageHero, Container, ButtonLink } from '../../../design/primitives.jsx';
import { FormField, FormInput, FormSelect, FormTextarea } from '../../../design/forms.jsx';
import { useSession } from '../../../lib/auth.js';
import { POLICY_VERSIONS, RETENTION_RULES } from '../../../config/complianceConfig.js';
import { openCookieSettings, useCookieConsent } from '../../../lib/consent.js';
import {
  buildMyDataExport,
  fetchLegalAcceptances,
  fetchMarketingPreferences,
  fetchMyGuardianConsents,
  fetchMyPrivacyRequests,
  recordLegalAcceptances,
  saveMarketingPreferences,
  submitGuardianConsentRequest,
  submitPrivacyRequest
} from '../../../lib/privacy.js';
import { usePageTitle } from '../../../app/usePageTitle.js';

const STATUS_BADGE = {
  submitted: 'bg-sky-50 text-sky-800 border-sky-200',
  under_review: 'bg-amber-50 text-amber-800 border-amber-200',
  processing: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  completed: 'bg-success-50 text-success border-emerald-200',
  rejected: 'bg-error-50 text-error border-red-200'
};

export default function PrivacyDashboardPage() {
  usePageTitle('Privacy & Data Dashboard');
  const { user } = useSession();
  const { hasFunctional, hasAnalytics, hasMarketing, withdraw } = useCookieConsent();

  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [legalDocs, setLegalDocs] = useState([]);
  const [marketing, setMarketing] = useState({
    promotional_emails: false,
    trekking_offers: false,
    travel_updates: false,
    newsletters: false,
    unsubscribed: false
  });
  const [requests, setRequests] = useState([]);
  const [guardianItems, setGuardianItems] = useState([]);

  const [exportBusy, setExportBusy] = useState(false);
  const [mktState, setMktState] = useState({ busy: false, msg: null, err: null });
  const [reqForm, setReqForm] = useState({ type: 'export', reason: '' });
  const [reqState, setReqState] = useState({ busy: false, msg: null, err: null });
  const [deleteStep, setDeleteStep] = useState(0); // 0 hidden, 1 confirm form
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [guardianForm, setGuardianForm] = useState({
    minorDob: '',
    guardianName: '',
    guardianEmail: '',
    relationship: 'Parent'
  });
  const [guardianState, setGuardianState] = useState({ busy: false, msg: null, err: null });

  async function refreshAll() {
    if (!user) return;
    setLoading(true);
    const [acc, mkt, reqs, gdn] = await Promise.all([
      fetchLegalAcceptances(user),
      fetchMarketingPreferences(user),
      fetchMyPrivacyRequests(user),
      fetchMyGuardianConsents(user)
    ]);
    setLegalDocs(acc.items || []);
    setMarketing(mkt.prefs);
    setRequests(reqs.requests || []);
    setGuardianItems(gdn.items || []);
    setMigrationPending(
      Boolean(acc.migrationPending || mkt.migrationPending || reqs.migrationPending || gdn.migrationPending)
    );
    setLoading(false);
  }

  useEffect(() => {
    refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  async function onDownloadData() {
    setExportBusy(true);
    try {
      const payload = await buildMyDataExport(user);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `anthariksha-personal-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);
    } catch (err) {
      setReqState({ busy: false, msg: null, err: err?.message || 'Could not export your data right now.' });
    } finally {
      setExportBusy(false);
    }
  }

  async function onSaveMarketing(next) {
    setMktState({ busy: true, msg: null, err: null });
    try {
      const res = await saveMarketingPreferences(user, next);
      setMarketing(res.prefs);
      setMktState({
        busy: false,
        err: null,
        msg: res.migrationPending
          ? 'Stage 4 database migration is pending before marketing preferences persist server-side.'
          : 'Communication preferences updated.'
      });
    } catch (err) {
      setMktState({ busy: false, msg: null, err: err.message });
    }
  }

  async function onConfirmCurrentLegal() {
    setReqState({ busy: true, msg: null, err: null });
    try {
      await recordLegalAcceptances(user, [
        { document_type: 'terms', document_version: POLICY_VERSIONS.terms, source: 'privacy_dashboard' },
        { document_type: 'privacy', document_version: POLICY_VERSIONS.privacy, source: 'privacy_dashboard' }
      ]);
      setReqState({ busy: false, msg: 'Current policy acceptance recorded.', err: null });
      refreshAll();
    } catch (err) {
      setReqState({ busy: false, msg: null, err: err?.message || 'Could not record acceptance right now.' });
    }
  }

  async function onSubmitGeneralRequest(e) {
    e.preventDefault();
    setReqState({ busy: true, msg: null, err: null });
    try {
      await submitPrivacyRequest(user, { requestType: reqForm.type, reason: reqForm.reason });
      setReqForm({ type: 'export', reason: '' });
      setReqState({ busy: false, msg: 'Privacy request submitted and queued for review.', err: null });
      refreshAll();
    } catch (err) {
      setReqState({ busy: false, msg: null, err: err.message });
    }
  }

  async function onSubmitDeletion(e) {
    e.preventDefault();
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE MY ACCOUNT') {
      setReqState({ busy: false, msg: null, err: 'Type DELETE MY ACCOUNT exactly to confirm this deletion request.' });
      return;
    }
    setReqState({ busy: true, msg: null, err: null });
    try {
      await submitPrivacyRequest(user, {
        requestType: 'deletion',
        reason: deleteReason || 'Customer requested account erasure via Privacy Dashboard'
      });
      setDeleteStep(0);
      setDeleteConfirmText('');
      setDeleteReason('');
      setReqState({
        busy: false,
        msg: 'Account deletion request submitted. Our coordinator will process profile anonymization and update status below.',
        err: null
      });
      refreshAll();
    } catch (err) {
      setReqState({ busy: false, msg: null, err: err.message });
    }
  }

  async function onSubmitGuardian(e) {
    e.preventDefault();
    if (!guardianForm.minorDob || !guardianForm.guardianName.trim() || !guardianForm.guardianEmail.trim()) {
      setGuardianState({ busy: false, msg: null, err: 'Please fill in minor DOB, guardian name, and guardian email.' });
      return;
    }
    setGuardianState({ busy: true, msg: null, err: null });
    try {
      await submitGuardianConsentRequest(user, guardianForm);
      setGuardianForm({ minorDob: '', guardianName: '', guardianEmail: '', relationship: 'Parent' });
      setGuardianState({
        busy: false,
        msg: 'Guardian consent verification request submitted for coordinator review.',
        err: null
      });
      refreshAll();
    } catch (err) {
      setGuardianState({ busy: false, msg: null, err: err.message });
    }
  }

  return (
    <>
      <PageHero
        eyebrow="Account Privacy"
        title="Privacy & Data Dashboard"
        intro="Export your personal data, adjust cookie and email permissions, manage legal versions, and submit deletion or correction requests."
        image="/images/web/hero-sunrise-1600.webp"
      />

      <section className="bg-mist-50 py-10 sm:py-14">
        <Container className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <ButtonLink to="/profile" variant="secondary" size="sm">My Profile</ButtonLink>
              <ButtonLink to="/my-bookings" variant="secondary" size="sm">My Bookings</ButtonLink>
              <ButtonLink to="/privacy-policy" variant="secondary" size="sm">Privacy Policy</ButtonLink>
            </div>
            <button type="button" onClick={onDownloadData} disabled={exportBusy} className="btn btn-primary">
              {exportBusy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Download size={15} aria-hidden />}
              Download My Data (JSON)
            </button>
          </div>

          {migrationPending && (
            <div className="flex items-start gap-3 rounded-card border border-amber-300 bg-amber-50 p-4 text-[13.5px] text-amber-950">
              <Info size={18} className="mt-0.5 shrink-0 text-amber-700" aria-hidden />
              <div>
                <strong>Stage 4 Compliance Migration Pending:</strong> Server-side privacy tables (`privacy_requests`,
                `user_legal_acceptances`, `user_marketing_preferences`, `guardian_consents`) require applying the SQL
                migration before server writes persist. Local cookie settings and JSON export of existing profile/booking
                records work right now.
              </div>
            </div>
          )}

          {reqState.msg && (
            <div role="status" className="flex items-start gap-3 rounded-card bg-mountain-100 p-4 text-[14px] text-forest-900">
              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-mountain-600" aria-hidden /> {reqState.msg}
            </div>
          )}
          {reqState.err && (
            <div role="alert" className="flex items-start gap-3 rounded-card bg-error-50 p-4 text-[14px] text-error">
              <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden /> {reqState.err}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Marketing Opt-Ins */}
            <div className="surface-card p-6 sm:p-7 space-y-4">
              <div className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.14em] text-mountain-600">
                <Mail size={14} aria-hidden /> Communications
              </div>
              <h2 className="serif text-[22px] font-medium text-forest-900">Marketing Preferences</h2>
              <p className="text-[13.5px] text-muted">
                All promotional channels remain strictly opt-in. Unsubscribing never affects urgent trek booking updates.
              </p>

              <div className="space-y-2.5">
                {[
                  ['promotional_emails', 'Promotional emails'],
                  ['trekking_offers', 'Trekking offers & coupons'],
                  ['travel_updates', 'Departure & route announcements'],
                  ['newsletters', 'Anthariksha Trekkers newsletter']
                ].map(([key, label]) => (
                  <label key={key} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-mist-50 px-4 py-2.5 cursor-pointer">
                    <span className="text-[14px] font-medium text-charcoal">{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(marketing[key])}
                      onChange={(e) =>
                        setMarketing((m) => ({ ...m, [key]: e.target.checked, unsubscribed: false }))
                      }
                      className="h-4 w-4 accent-forest-900"
                    />
                  </label>
                ))}
              </div>

              {mktState.msg && <p className="text-[13px] font-semibold text-mountain-700">{mktState.msg}</p>}
              {mktState.err && <p className="text-[13px] font-semibold text-error">{mktState.err}</p>}

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={mktState.busy}
                  onClick={() => onSaveMarketing({ ...marketing, unsubscribed: false, source: 'privacy_dashboard' })}
                  className="btn btn-primary btn-sm"
                >
                  Save Email Choices
                </button>
                <button
                  type="button"
                  disabled={mktState.busy}
                  onClick={() =>
                    onSaveMarketing({
                      promotional_emails: false,
                      trekking_offers: false,
                      travel_updates: false,
                      newsletters: false,
                      unsubscribed: true,
                      source: 'privacy_dashboard'
                    })
                  }
                  className="btn btn-secondary btn-sm"
                >
                  Unsubscribe From All Marketing
                </button>
              </div>
            </div>

            {/* Cookie & Map Embed Consent + Legal Agreements */}
            <div className="space-y-6">
              <div className="surface-card p-6 sm:p-7 space-y-4">
                <div className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.14em] text-mountain-600">
                  <Cookie size={14} aria-hidden /> Browser &amp; Embed Controls
                </div>
                <h2 className="serif text-[22px] font-medium text-forest-900">Cookie Preferences</h2>
                <div className="grid grid-cols-2 gap-2.5 text-[13px]">
                  <div className="rounded-xl border border-line bg-mist-50 p-3">
                    <div className="text-muted">Necessary</div>
                    <div className="font-bold text-forest-900">Active (Required)</div>
                  </div>
                  <div className="rounded-xl border border-line bg-mist-50 p-3">
                    <div className="text-muted">Functional (Maps)</div>
                    <div className="font-bold text-forest-900">{hasFunctional ? 'Enabled' : 'Blocked'}</div>
                  </div>
                  <div className="rounded-xl border border-line bg-mist-50 p-3">
                    <div className="text-muted">Analytics</div>
                    <div className="font-bold text-forest-900">{hasAnalytics ? 'Consented' : 'Off (No SDK)'}</div>
                  </div>
                  <div className="rounded-xl border border-line bg-mist-50 p-3">
                    <div className="text-muted">Marketing</div>
                    <div className="font-bold text-forest-900">{hasMarketing ? 'Consented' : 'Off (No SDK)'}</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button type="button" onClick={openCookieSettings} className="btn btn-primary btn-sm">
                    Customize Cookies
                  </button>
                  <button type="button" onClick={withdraw} className="btn btn-secondary btn-sm">
                    Withdraw Optional Consent
                  </button>
                </div>
              </div>

              <div className="surface-card p-6 sm:p-7 space-y-3">
                <div className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.14em] text-mountain-600">
                  <FileCheck2 size={14} aria-hidden /> Recorded Legal Acceptances
                </div>
                {loading ? (
                  <p className="text-[13.5px] text-muted">Loading consent history…</p>
                ) : legalDocs.length ? (
                  <ul className="space-y-2 text-[13px]">
                    {legalDocs.slice(0, 6).map((item) => (
                      <li key={item.id} className="flex items-center justify-between gap-2 rounded-lg bg-mist-50 border border-line px-3 py-2">
                        <span className="font-semibold text-forest-900 capitalize">{item.document_type} ({item.document_version})</span>
                        <span className="text-muted">{new Date(item.accepted_at).toLocaleDateString('en-IN')}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-[13.5px] text-muted">
                      No acceptance records saved yet for policy version {POLICY_VERSIONS.terms}.
                    </p>
                    {!migrationPending && (
                      <button type="button" onClick={onConfirmCurrentLegal} className="btn btn-secondary btn-sm">
                        Record Current Policy Acceptance
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Privacy Requests + Guardian Verification + Account Deletion */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Guardian Verification Request (Adult account sponsoring minor trekker) */}
            <div className="surface-card p-6 sm:p-7 space-y-4">
              <div className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.14em] text-mountain-600">
                <Users size={14} aria-hidden /> Minor Trekker Authorization
              </div>
              <h2 className="serif text-[22px] font-medium text-forest-900">Verifiable Guardian Consent</h2>
              <p className="text-[13.5px] text-muted">
                Parents or legal guardians registering an under-18 participant for an expedition can log guardian
                authorization for coordinator verification (no ID scans uploaded online).
              </p>

              <form onSubmit={onSubmitGuardian} noValidate className="grid sm:grid-cols-2 gap-3">
                <FormField id="gd-dob" label="Minor's date of birth" required>
                  <FormInput
                    id="gd-dob"
                    type="date"
                    value={guardianForm.minorDob}
                    onChange={(e) => setGuardianForm((g) => ({ ...g, minorDob: e.target.value }))}
                  />
                </FormField>
                <FormField id="gd-rel" label="Relationship" required>
                  <FormSelect
                    id="gd-rel"
                    value={guardianForm.relationship}
                    onChange={(e) => setGuardianForm((g) => ({ ...g, relationship: e.target.value }))}
                  >
                    <option value="Parent">Parent</option>
                    <option value="Legal Guardian">Legal Guardian</option>
                  </FormSelect>
                </FormField>
                <FormField id="gd-name" label="Guardian full name" required>
                  <FormInput
                    id="gd-name"
                    value={guardianForm.guardianName}
                    onChange={(e) => setGuardianForm((g) => ({ ...g, guardianName: e.target.value }))}
                  />
                </FormField>
                <FormField id="gd-email" label="Guardian email" required>
                  <FormInput
                    id="gd-email"
                    type="email"
                    value={guardianForm.guardianEmail}
                    onChange={(e) => setGuardianForm((g) => ({ ...g, guardianEmail: e.target.value }))}
                  />
                </FormField>
                <div className="sm:col-span-2 space-y-2">
                  {guardianState.msg && <p className="text-[13px] font-semibold text-mountain-700">{guardianState.msg}</p>}
                  {guardianState.err && <p className="text-[13px] font-semibold text-error">{guardianState.err}</p>}
                  <button type="submit" disabled={guardianState.busy} className="btn btn-secondary btn-sm">
                    {guardianState.busy && <Loader2 size={14} className="animate-spin" aria-hidden />}
                    Submit Guardian Verification Request
                  </button>
                </div>
              </form>

              {guardianItems.length > 0 && (
                <ul className="space-y-1.5 pt-2 border-t border-line text-[13px]">
                  {guardianItems.map((g) => (
                    <li key={g.id} className="flex items-center justify-between gap-2">
                      <span>{g.guardian_name} ({g.guardian_relationship})</span>
                      <span className="rounded-full bg-mist-50 border border-line px-2.5 py-0.5 text-[11.5px] font-semibold capitalize">
                        {g.verification_status.replace(/_/g, ' ')}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Submit Data Right Request & Account Deletion */}
            <div className="surface-card p-6 sm:p-7 space-y-5">
              <div>
                <div className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.14em] text-mountain-600">
                  <ShieldCheck size={14} aria-hidden /> Data Subject Requests
                </div>
                <h2 className="serif text-[22px] font-medium text-forest-900 mt-1">Rights &amp; Account Deletion</h2>
              </div>

              <form onSubmit={onSubmitGeneralRequest} noValidate className="space-y-3">
                <FormField id="pr-type" label="Request type">
                  <FormSelect
                    id="pr-type"
                    value={reqForm.type}
                    onChange={(e) => setReqForm((f) => ({ ...f, type: e.target.value }))}
                  >
                    <option value="export">Data Access / Copy Confirmation</option>
                    <option value="correction">Profile / Booking Data Correction</option>
                    <option value="grievance">Privacy Grievance / Redressal</option>
                    <option value="consent_withdrawal">Full Consent Withdrawal</option>
                    <option value="guardian_withdrawal">Withdraw Minor Guardian Consent</option>
                  </FormSelect>
                </FormField>
                <FormField id="pr-reason" label="Details">
                  <FormTextarea
                    id="pr-reason"
                    rows={2}
                    placeholder="Describe your correction or privacy enquiry…"
                    value={reqForm.reason}
                    onChange={(e) => setReqForm((f) => ({ ...f, reason: e.target.value }))}
                  />
                </FormField>
                <button type="submit" disabled={reqState.busy} className="btn btn-secondary btn-sm">
                  Submit Privacy Request
                </button>
              </form>

              <div className="pt-4 border-t border-line space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-[15px] text-error">Request Account Deletion</h3>
                    <p className="text-[12.5px] text-muted">
                      Anonymizes profile details upon verification. Statutory booking/tax and consent audit records remain protected where required by law.
                    </p>
                  </div>
                  {deleteStep === 0 && (
                    <button
                      type="button"
                      onClick={() => setDeleteStep(1)}
                      className="btn btn-sm border border-red-200 bg-error-50 text-error hover:bg-red-100 shrink-0"
                    >
                      <Trash2 size={14} aria-hidden /> Delete Account
                    </button>
                  )}
                </div>

                {deleteStep === 1 && (
                  <form onSubmit={onSubmitDeletion} className="rounded-xl border border-red-200 bg-error-50/70 p-4 space-y-3">
                    <p className="text-[12.5px] text-charcoal leading-relaxed">
                      <strong>Retention Notice:</strong> {RETENTION_RULES[1]?.retentionPeriod} applies to historical booking
                      snapshots &amp; coupon redemptions. Type <code>DELETE MY ACCOUNT</code> below to confirm.
                    </p>
                    <FormInput
                      aria-label="Confirmation phrase"
                      placeholder="Type DELETE MY ACCOUNT"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                    />
                    <FormInput
                      aria-label="Optional deletion reason"
                      placeholder="Optional reason"
                      value={deleteReason}
                      onChange={(e) => setDeleteReason(e.target.value)}
                    />
                    <div className="flex flex-wrap gap-2">
                      <button type="submit" disabled={reqState.busy} className="btn btn-sm bg-error text-white hover:bg-red-700">
                        Confirm Deletion Request
                      </button>
                      <button type="button" onClick={() => setDeleteStep(0)} className="btn btn-secondary btn-sm">
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>

          {/* Privacy Request Tracker */}
          <div className="surface-card p-6 sm:p-7">
            <h2 className="serif text-[22px] font-medium text-forest-900">Your Privacy Request History</h2>
            {requests.length === 0 ? (
              <p className="mt-2 text-[14px] text-muted">No privacy requests submitted on this account yet.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-[13.5px]">
                  <thead className="border-b border-line text-[11.5px] uppercase tracking-wider text-muted">
                    <tr>
                      <th className="py-2.5 pr-4">Type</th>
                      <th className="py-2.5 pr-4">Submitted</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5">Notes / Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {requests.map((r) => (
                      <tr key={r.id}>
                        <td className="py-3 pr-4 font-semibold text-forest-900 capitalize">{r.request_type.replace(/_/g, ' ')}</td>
                        <td className="py-3 pr-4 text-muted">{new Date(r.requested_at).toLocaleDateString('en-IN')}</td>
                        <td className="py-3 pr-4">
                          <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[11.5px] font-bold capitalize ${STATUS_BADGE[r.status] || 'bg-mist-50 border-line'}`}>
                            {r.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 text-charcoal">
                          {r.rejection_reason || r.retention_note || r.reason || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Container>
      </section>
    </>
  );
}
