import { useCallback, useEffect, useState } from 'react';
import { Globe, ShieldAlert, CheckCircle2, RefreshCw, KeyRound } from 'lucide-react';
import { supabase } from '../../lib/supabase.js';
import { toast } from '../editors/_shared.jsx';
import {
  GOOGLE_OAUTH_SCOPES,
  GOOGLE_REQUIRED_EDGE_SECRETS,
  validateGoogleIntegrationMetadata
} from '../../lib/googleIntegrations.js';

export default function GoogleIntegrationsPanel({ canMutate = false }) {
  const [form, setForm] = useState({
    oauth_client_id: '',
    google_workspace_domain: '',
    gmail_sender_email: '',
    drive_root_folder_id: '',
    enabled_scopes: [GOOGLE_OAUTH_SCOPES[0].id]
  });
  const [status, setStatus] = useState('unconfigured');
  const [secretCheck, setSecretCheck] = useState(null);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadConfig = useCallback(async () => {
    const { data, error } = await supabase
      .from('google_integration_configs')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (error) {
      if (String(error.message || '').includes('does not exist')) setMigrationMissing(true);
      return;
    }
    setMigrationMissing(false);
    if (data) {
      setForm({
        oauth_client_id: data.oauth_client_id || '',
        google_workspace_domain: data.google_workspace_domain || '',
        gmail_sender_email: data.gmail_sender_email || '',
        drive_root_folder_id: data.drive_root_folder_id || '',
        enabled_scopes: Array.isArray(data.enabled_scopes) && data.enabled_scopes.length
          ? data.enabled_scopes
          : [GOOGLE_OAUTH_SCOPES[0].id]
      });
      setStatus(data.connection_status || 'unconfigured');
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  function toggleScope(scopeId) {
    setForm((prev) => {
      const exists = prev.enabled_scopes.includes(scopeId);
      const next = exists
        ? prev.enabled_scopes.filter((s) => s !== scopeId)
        : [...prev.enabled_scopes, scopeId];
      return { ...prev, enabled_scopes: next.length ? next : [GOOGLE_OAUTH_SCOPES[0].id] };
    });
  }

  async function saveMetadata(e) {
    e.preventDefault();
    if (!canMutate) return toast('Read-only preview — unlock editing first.', 'error');
    const v = validateGoogleIntegrationMetadata(form);
    if (!v.ok) return toast(v.error, 'error');

    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-secure-ops', {
        body: { action: 'ops_save_google_integration', ...v.clean }
      });
      if (error || !data?.ok) {
        throw new Error(data?.error || error?.message || 'Failed to save Google metadata.');
      }
      toast('Saved non-secret Google OAuth 2.0 metadata.');
      await loadConfig();
    } catch (err) {
      toast(err?.message || 'Could not save Google OAuth config.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function checkEdgeSecrets() {
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-secure-ops', {
        body: { action: 'ops_check_google_integration' }
      });
      if (error) throw error;
      setSecretCheck(data || null);
      toast(
        data?.ready
          ? 'Google Edge Function OAuth secrets are configured cleanly.'
          : `Pending server secrets: ${(data?.missingSecrets || GOOGLE_REQUIRED_EDGE_SECRETS).join(', ')}`
      );
    } catch (err) {
      toast(err?.message || 'Unable to inspect Edge secret readiness.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-ember flex items-center gap-1.5">
            <Globe size={13} /> Google OAuth 2.0 &amp; Workspace Adapter (Step 100)
          </div>
          <p className="text-[11.5px] text-cream/65 mt-0.5">
            Stores non-secret OAuth Client ID, Workspace domain &amp; Drive folder metadata only. Client Secret &amp; Refresh Token live strictly in Supabase Edge Secrets.
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full border border-amber-400/35 bg-amber-500/10 text-amber-200 text-[11px] font-bold uppercase">
          {status.replace(/_/g, ' ')}
        </span>
      </div>

      {migrationMissing && (
        <div className="rounded-lg border border-amber-400/35 bg-amber-500/10 p-3 text-amber-100 flex items-start gap-2">
          <ShieldAlert size={14} className="shrink-0 mt-0.5 text-amber-300" />
          <span>Run <code>100_GROUP_EMAIL_AND_GOOGLE_INTEGRATIONS.sql</code> manually on Staging SQL Editor to persist Google metadata.</span>
        </div>
      )}

      <form onSubmit={saveMetadata} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[10.5px] text-cream/65 mb-1">Google OAuth Client ID (Non-Secret)</label>
          <input
            placeholder="xxxx.apps.googleusercontent.com"
            value={form.oauth_client_id}
            onChange={(e) => setForm({ ...form, oauth_client_id: e.target.value })}
            className="w-full h-9 px-2.5 rounded-lg bg-base border border-cream/15 text-xs font-mono"
          />
        </div>
        <div>
          <label className="block text-[10.5px] text-cream/65 mb-1">Google Workspace Domain</label>
          <input
            placeholder="antharikshatrekkers.com"
            value={form.google_workspace_domain}
            onChange={(e) => setForm({ ...form, google_workspace_domain: e.target.value })}
            className="w-full h-9 px-2.5 rounded-lg bg-base border border-cream/15 text-xs"
          />
        </div>
        <div>
          <label className="block text-[10.5px] text-cream/65 mb-1">Authorized Gmail Sender Email</label>
          <input
            type="email"
            placeholder="updates@antharikshatrekkers.com"
            value={form.gmail_sender_email}
            onChange={(e) => setForm({ ...form, gmail_sender_email: e.target.value })}
            className="w-full h-9 px-2.5 rounded-lg bg-base border border-cream/15 text-xs"
          />
        </div>
        <div>
          <label className="block text-[10.5px] text-cream/65 mb-1">Google Drive Root Folder ID</label>
          <input
            placeholder="1AbCdEfGhIjK..."
            value={form.drive_root_folder_id}
            onChange={(e) => setForm({ ...form, drive_root_folder_id: e.target.value })}
            className="w-full h-9 px-2.5 rounded-lg bg-base border border-cream/15 text-xs font-mono"
          />
        </div>

        <div className="sm:col-span-2 flex flex-wrap gap-3 pt-1">
          {GOOGLE_OAUTH_SCOPES.map((sc) => (
            <label key={sc.id} className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer text-cream/85">
              <input
                type="checkbox"
                checked={form.enabled_scopes.includes(sc.id)}
                onChange={() => toggleScope(sc.id)}
              />
              <span>{sc.label}</span>
            </label>
          ))}
        </div>

        <div className="sm:col-span-2 flex flex-wrap gap-2 pt-2">
          {canMutate && (
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-ember text-base font-bold text-xs">
              Save OAuth Metadata
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={checkEdgeSecrets}
            className="px-3.5 py-2 rounded-lg border border-cream/25 text-xs inline-flex items-center gap-1.5"
          >
            <RefreshCw size={12} /> Verify Server Secrets
          </button>
        </div>
      </form>

      {secretCheck && (
        <div className={`rounded-xl border p-3 text-[11.5px] flex items-start gap-2 ${secretCheck.ready ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200' : 'border-amber-400/35 bg-amber-500/10 text-amber-100'}`}>
          {secretCheck.ready ? <CheckCircle2 size={14} className="shrink-0 mt-0.5" /> : <KeyRound size={14} className="shrink-0 mt-0.5" />}
          <div>
            {secretCheck.ready
              ? 'Server Edge Function confirmed GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET & GOOGLE_REFRESH_TOKEN are loaded.'
              : `OAuth credentials remain disabled until Supabase Edge Secrets are configured: ${(secretCheck.missingSecrets || []).join(', ')}`}
          </div>
        </div>
      )}
    </div>
  );
}
