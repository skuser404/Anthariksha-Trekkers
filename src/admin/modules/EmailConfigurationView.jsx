import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Mail, Lock, CheckCircle2, AlertTriangle, PlusCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, LiveBadge, toast } from '../editors/_shared.jsx';

export default function EmailConfigurationView() {
  const { roleKey, canAccess, requestStepUp } = useAdminControl();
  const isOwner = roleKey === 'super_admin' || roleKey === 'root_infra_admin';

  const [identities, setIdentities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    sender_name: 'Anthariksha Trekkers Operations',
    sender_email: '',
    reply_to_email: '',
    provider_type: 'resend',
    verification_status: 'pending_verification',
    is_default: true,
    oauth_scopes: 'https://www.googleapis.com/auth/gmail.send',
  });

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from('email_sender_identities').select('*').order('is_default', { ascending: false });
    setIdentities(data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!canAccess('email') && !canAccess('bookings')) {
    return (
      <EditorShell title="Email Configuration (Sender Management)" subtitle="Access restricted.">
        <p className="text-xs text-red-300">Permission denied.</p>
      </EditorShell>
    );
  }

  async function saveIdentity(ev) {
    ev.preventDefault();
    if (!isOwner) {
      toast('Owner-level (super_admin / root_infra_admin) permission required to modify verified senders.', 'error');
      return;
    }
    setBusy(true);
    try {
      const stepUp = await requestStepUp('sender_identity_management');
      const { data, error } = await supabase.functions.invoke('admin-secure-ops', {
        body: {
          action: 'ops_save_sender_identity',
          privileged_session_id: stepUp?.sessionId || '',
          ...form,
        },
      });
      if (error || !data?.ok) throw new Error(data?.error || error?.message || 'Could not save sender identity.');
      toast('Verified sender identity recorded & audited');
      setForm((p) => ({ ...p, sender_email: '', reply_to_email: '' }));
      await load();
    } catch (err) {
      toast(err?.message || 'Sender identity update failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <EditorShell
      title="Email Configuration — Verified Sender Management"
      subtitle="Manage approved sender identities, reply-to addresses, OAuth recommendations & branding without storing Gmail passwords."
      actions={<LiveBadge />}
    >
      <div className="space-y-6 text-xs">
        <div className="rounded-2xl border border-moss/35 bg-moss/10 p-4 space-y-1.5 text-cream/90">
          <div className="flex items-center gap-2 font-bold text-moss text-sm">
            <ShieldCheck size={16} /> Security &amp; Deliverability Standard
          </div>
          <p>
            <strong>Zero Gmail Passwords:</strong> Gmail passwords and App Passwords are prohibited in frontend code and database tables.
            Use <strong>Verified-Domain Transactional Email (Resend / Amazon SES)</strong> for reliable bulk pre-trek updates (SPF/DKIM/DMARC),
            or connect Gmail exclusively via server-side <strong>Google OAuth 2.0</strong> consent (`gmail.send` scope).
          </p>
        </div>

        {/* Registered Sender Identities */}
        <div className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-3">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Mail size={15} className="text-ember" /> Approved Sender Identities
          </h3>
          {loading ? (
            <p className="text-cream/60">Loading configured identities…</p>
          ) : identities.length === 0 ? (
            <p className="text-cream/60">No custom sender identities added yet (default system SMTP/Resend settings apply).</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {identities.map((idRow) => (
                <div key={idRow.id} className="rounded-xl border border-cream/15 bg-base p-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">{idRow.sender_name}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${idRow.verification_status === 'verified' ? 'bg-moss/15 text-moss' : 'bg-amber-500/15 text-amber-200'}`}>
                      {idRow.verification_status}
                    </span>
                  </div>
                  <div className="font-mono text-ember">{idRow.sender_email}</div>
                  <div className="text-cream/60">
                    Provider: <strong>{idRow.provider_type}</strong> {idRow.is_default ? '· Default Sender' : ''}
                  </div>
                  {idRow.reply_to_email && <div className="text-cream/60">Reply-To: {idRow.reply_to_email}</div>}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Owner-Only Add/Update Form */}
        {!isOwner ? (
          <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 flex items-center gap-2.5 text-amber-200">
            <Lock size={16} />
            <span>Only Owner / Super Admin (`super_admin` or `root_infra_admin`) with Step-Up MFA may add or change sender identities.</span>
          </div>
        ) : (
          <form onSubmit={saveIdentity} className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-4 max-w-3xl">
            <div className="text-sm font-bold flex items-center gap-2">
              <PlusCircle size={15} className="text-ember" /> Configure Approved Sender (MFA Step-Up Required)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-cream/65 mb-1">Sender Display Name *</label>
                <input required value={form.sender_name} onChange={(e) => setForm({ ...form, sender_name: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-base border border-cream/15" />
              </div>
              <div>
                <label className="block text-cream/65 mb-1">Provider *</label>
                <select value={form.provider_type} onChange={(e) => setForm({ ...form, provider_type: e.target.value })} className="w-full h-9 px-2.5 rounded-lg bg-base border border-cream/15">
                  <option value="resend">Verified Domain — Resend API (Recommended for Bulk)</option>
                  <option value="amazon_ses">Verified Domain — Amazon SES (Recommended for Bulk)</option>
                  <option value="google_oauth_gmail">Google Workspace / Gmail OAuth 2.0 (Lower Daily Limits)</option>
                  <option value="microsoft_365">Microsoft 365 Verified Relay</option>
                  <option value="custom_smtp">Custom Verified SMTP</option>
                </select>
              </div>
              <div>
                <label className="block text-cream/65 mb-1">Sender Email Address *</label>
                <input type="email" required value={form.sender_email} onChange={(e) => setForm({ ...form, sender_email: e.target.value })} placeholder="updates@yourdomain.com" className="w-full h-9 px-3 rounded-lg bg-base border border-cream/15" />
              </div>
              <div>
                <label className="block text-cream/65 mb-1">Reply-To Address</label>
                <input type="email" value={form.reply_to_email} onChange={(e) => setForm({ ...form, reply_to_email: e.target.value })} placeholder="support@yourdomain.com" className="w-full h-9 px-3 rounded-lg bg-base border border-cream/15" />
              </div>
              <div>
                <label className="block text-cream/65 mb-1">Domain / Provider Verification Status</label>
                <select value={form.verification_status} onChange={(e) => setForm({ ...form, verification_status: e.target.value })} className="w-full h-9 px-2.5 rounded-lg bg-base border border-cream/15">
                  <option value="pending_verification">Pending Domain / OAuth Verification</option>
                  <option value="verified">Verified (DNS DKIM/SPF Confirmed)</option>
                </select>
              </div>
              <div className="flex items-end pb-1.5">
                <label className="flex items-center gap-2 text-cream/85 cursor-pointer">
                  <input type="checkbox" checked={form.is_default} onChange={(e) => setForm({ ...form, is_default: e.target.checked })} />
                  <span>Set as Default Operational Sender</span>
                </label>
              </div>
            </div>

            {form.provider_type === 'google_oauth_gmail' && (
              <div className="rounded-lg border border-amber-400/25 bg-amber-500/10 p-3 text-amber-100 flex items-start gap-2">
                <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-300" />
                <span>
                  Google OAuth mode expects server-managed OAuth client secrets (`SMTP_SECRET`) with `gmail.send` consent — never password storage. Standard Gmail daily quotas apply; verified-domain providers are recommended for 100+ recipient batches.
                </span>
              </div>
            )}

            <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-ember text-base font-bold inline-flex items-center gap-2">
              <CheckCircle2 size={14} /> {busy ? 'Authorizing & Saving…' : 'Save Sender Identity (Audited)'}
            </button>
          </form>
        )}
      </div>
    </EditorShell>
  );
}
