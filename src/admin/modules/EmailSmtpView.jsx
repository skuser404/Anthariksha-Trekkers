/**
 * Email & SMTP Management (`email_settings`, `email_templates`, `email_delivery_logs`).
 * Never accepts or stores plaintext SMTP passwords in browser-readable database tables;
 * references server-side secret manager key (`ENV:SMTP_SECRET`) verified by Edge Function.
 */
import { useEffect, useState } from 'react';
import { Mail, Lock, Send, Save, ShieldCheck } from 'lucide-react';
import { platformClient } from '../../services/platform/platformClient.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, Field, TextInput, TextArea, Select, Button, toast, useTable } from '../editors/_shared.jsx';

export default function EmailSmtpView() {
  const { user, requestStepUp, canMutate: canMutateFn } = useAdminControl();
  const canMutate = () => canMutateFn('security', 'manage');
  const settings = useTable('email_settings', { limit: 1 });
  const templates = useTable('email_templates', { order: 'category' });
  const logs = useTable('email_delivery_logs', { order: 'created_at', ascending: false, limit: 50 });

  const [tab, setTab] = useState('smtp');
  const [form, setForm] = useState({
    provider_type: 'custom_smtp',
    smtp_host: '',
    smtp_port: 587,
    encryption: 'starttls',
    sender_name: 'Anthariksha Trekkers',
    sender_email: '',
    smtp_username: '',
    secret_manager_ref: 'ENV:SMTP_SECRET'
  });
  const [busy, setBusy] = useState(false);
  const [testRecipient, setTestRecipient] = useState(user?.email || '');

  useEffect(() => {
    if (settings.rows[0]) setForm((f) => ({ ...f, ...settings.rows[0] }));
  }, [settings.rows]);

  useEffect(() => {
    if (!testRecipient && user?.email) setTestRecipient(user.email);
  }, [user?.email, testRecipient]);

  async function saveSmtp(e) {
    e.preventDefault();
    if (!canMutate()) return toast('Read-only auditor cannot change SMTP.', 'error');
    setBusy(true);
    try {
      await requestStepUp('smtp_configuration');
      await platformClient.repository.upsert('email_settings', {
        id: 1,
        provider_type: form.provider_type,
        smtp_host: form.smtp_host,
        smtp_port: Number(form.smtp_port) || 587,
        encryption: form.encryption,
        sender_name: form.sender_name,
        sender_email: form.sender_email,
        smtp_username: form.smtp_username,
        secret_manager_ref: form.secret_manager_ref || 'ENV:SMTP_SECRET',
        updated_by: user?.id || null,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });
      toast('SMTP routing metadata saved safely (credentials remain server-side).');
      settings.reload();
    } catch (err) {
      toast(err?.message || 'Stage 6 migration required to persist email_settings.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function testConnection() {
    if (!canMutate()) return toast('Read-only auditor cannot run SMTP diagnostics.', 'error');
    setBusy(true);
    try {
      const priv = await requestStepUp('smtp_test');
      const data = await platformClient.functions.invoke('admin-secure-ops', {
        action: 'test_smtp',
        privileged_session_id: priv?.sessionId || ''
      });
      toast(data?.message || 'Edge check completed.', data?.ok === false ? 'error' : 'info');
      settings.reload();
    } catch (err) {
      toast(err?.message || 'Save SMTP config first and verify Edge Function `admin-secure-ops`.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function sendLiveTestEmail() {
    if (!canMutate()) return toast('Read-only auditor cannot send test emails.', 'error');
    if (!testRecipient || !testRecipient.includes('@')) {
      return toast('Enter a valid recipient email address for test dispatch.', 'error');
    }
    setBusy(true);
    try {
      const priv = await requestStepUp('smtp_live_test_dispatch');
      const data = await platformClient.functions.invoke('admin-secure-ops', {
        action: 'send_test_email',
        privileged_session_id: priv?.sessionId || '',
        recipient_email: testRecipient.trim(),
        category: 'transactional'
      });
      toast(data?.message || 'Live test email dispatched.');
      settings.reload();
      logs.reload();
    } catch (err) {
      toast(err?.message || 'Save SMTP config first and verify Edge Function deployment & SMTP_SECRET.', 'error');
      logs.reload();
    } finally {
      setBusy(false);
    }
  }

  async function saveTemplate(tpl) {
    if (!canMutate()) return;
    try {
      await platformClient.repository.upsert('email_templates', {
        ...tpl,
        updated_by: user?.id || null,
        updated_at: new Date().toISOString()
      }, { onConflict: 'template_key' });
      toast(`Saved template "${tpl.name}"`);
      templates.reload();
    } catch (err) {
      toast(err?.message || 'Failed to save template', 'error');
    }
  }

  return (
    <EditorShell
      title="Email & SMTP Management"
      subtitle="Configure transactional email routing cleanly. Passwords stay inside server Edge secrets (`SMTP_SECRET`) and are never returned to the browser."
    >
      <div className="flex flex-wrap gap-2 mb-6">
        {[
          ['smtp', 'Provider & Secret Ref'],
          ['templates', 'Editable Templates'],
          ['logs', 'Delivery Logs']
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-4 py-2 rounded-full text-xs font-medium border ${tab === k ? 'bg-ember text-cream border-ember' : 'border-cream/15 bg-cream/[0.03] text-cream/70'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'smtp' && (
        <form onSubmit={saveSmtp} className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-6 space-y-5 max-w-3xl">
          <div className="flex items-start gap-3 rounded-xl border border-moss/30 bg-moss/10 p-3.5 text-xs text-cream/85">
            <ShieldCheck size={16} className="text-moss shrink-0 mt-0.5" />
            <span>
              <strong>Zero-Exposure Rule:</strong> Passwords/API keys are stored only in server secrets (`supabase secrets set SMTP_SECRET=...` or AWS Secrets Manager / Key Vault) and referenced via <code>{form.secret_manager_ref}</code>.
            </span>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Provider Type">
              <Select
                value={form.provider_type}
                onChange={(v) => setForm({ ...form, provider_type: v })}
                options={[
                  { value: 'custom_smtp', label: 'Custom SMTP Relay' },
                  { value: 'amazon_ses', label: 'Amazon SES' },
                  { value: 'google_workspace', label: 'Google Workspace SMTP / Gmail API' },
                  { value: 'microsoft_365', label: 'Microsoft 365 / Graph API' },
                  { value: 'resend', label: 'Resend API' }
                ]}
              />
            </Field>
            <Field label="Encryption Mode">
              <Select
                value={form.encryption}
                onChange={(v) => setForm({ ...form, encryption: v })}
                options={[
                  { value: 'starttls', label: 'STARTTLS (587)' },
                  { value: 'tls', label: 'TLS / SSL (465)' }
                ]}
              />
            </Field>
            <Field label="SMTP Host"><TextInput value={form.smtp_host || ''} onChange={(v) => setForm({ ...form, smtp_host: v })} placeholder="smtp.gmail.com / email-smtp.ap-south-1.amazonaws.com" /></Field>
            <Field label="SMTP Port"><TextInput type="number" value={form.smtp_port} onChange={(v) => setForm({ ...form, smtp_port: v })} /></Field>
            <Field label="Sender Display Name"><TextInput value={form.sender_name || ''} onChange={(v) => setForm({ ...form, sender_name: v })} /></Field>
            <Field label="Sender Email"><TextInput type="email" value={form.sender_email || ''} onChange={(v) => setForm({ ...form, sender_email: v })} placeholder="bookings@yourdomain.com" /></Field>
            <Field label="Username / Client ID"><TextInput value={form.smtp_username || ''} onChange={(v) => setForm({ ...form, smtp_username: v })} /></Field>
            <Field label="Server Secret Reference (Masked)"><TextInput value="•••••••••••• (Managed in Server Secret Manager)" disabled /></Field>
          </div>

          <div className="pt-2 border-t border-cream/10 grid sm:grid-cols-[1fr_auto] gap-3 items-end">
            <Field label="Send Live Test Email To">
              <TextInput
                type="email"
                value={testRecipient}
                onChange={setTestRecipient}
                placeholder="admin@yourdomain.com"
              />
            </Field>
            <Button type="button" variant="ghost" onClick={sendLiveTestEmail} loading={busy}>
              <Mail size={14} /> Send Live Test Email
            </Button>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={busy}><Save size={14} /> Save SMTP Config (Step-Up)</Button>
            <Button type="button" variant="ghost" onClick={testConnection} loading={busy}><Send size={14} /> Verify Edge Connection</Button>
          </div>
        </form>
      )}

      {tab === 'templates' && (
        <div className="space-y-4">
          {templates.rows.map((tpl) => (
            <TemplateCard key={tpl.template_key} tpl={tpl} onSave={saveTemplate} />
          ))}
        </div>
      )}

      {tab === 'logs' && (
        <div className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5">
          <h3 className="text-sm font-semibold text-cream mb-3 flex items-center gap-2"><Mail size={14} className="text-ember" /> Recent Delivery Events</h3>
          {logs.rows.length === 0 ? (
            <p className="text-xs text-cream/55">No email delivery logs recorded yet.</p>
          ) : (
            <div className="divide-y divide-cream/10 text-xs">
              {logs.rows.map((l) => (
                <div key={l.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="text-cream">{l.template_key} → {l.recipient_masked}</span>
                    {l.error_message && <div className="text-[11px] text-amber-200/80 mt-0.5">{l.error_message}</div>}
                  </div>
                  <div className="text-right">
                    <span className="text-ember uppercase font-semibold">{l.status}</span>
                    {l.created_at && <div className="text-[11px] text-cream/45">{new Date(l.created_at).toLocaleString('en-IN')}</div>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </EditorShell>
  );
}

function TemplateCard({ tpl, onSave }) {
  const [subject, setSubject] = useState(tpl.subject);
  const [bodyText, setBodyText] = useState(tpl.body_text);

  return (
    <div className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-3">
      <div className="flex justify-between items-center">
        <div>
          <span className="text-[11px] uppercase tracking-wider text-ember">{tpl.category}{tpl.requires_marketing_consent ? ' · Requires Marketing Opt-In' : ''}</span>
          <h4 className="font-semibold text-cream">{tpl.name}</h4>
        </div>
        <Button variant="ghost" onClick={() => onSave({ ...tpl, subject, body_text: bodyText })}>Save Template</Button>
      </div>
      <Field label="Subject Line"><TextInput value={subject} onChange={setSubject} /></Field>
      <Field label="Body"><TextArea rows={3} value={bodyText} onChange={setBodyText} /></Field>
    </div>
  );
}
