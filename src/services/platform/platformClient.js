/**
 * External Cloud Provider BFF Gateway Adapter & Platform Client Facade.
 *
 * Notice: AWS (API Gateway/Lambda), GCP (Cloud Run), and Azure (Azure Functions)
 * never receive IAM/DB/SMTP secrets from the browser. When configured, requests go
 * cleanly through a verified HTTPS BFF Gateway authenticated via OIDC bearer tokens.
 */
import { PLATFORM_PROVIDERS } from './contracts.js';
import { supabaseAdapter } from './supabaseAdapter.js';

export function createGatewayAdapter(providerId, baseUrl, { getAuthToken = null } = {}) {
  const cleanUrl = String(baseUrl || '').replace(/\/+$/, '');
  const isConfigured = () => /^https:\/\//i.test(cleanUrl);

  async function request(method, path, body) {
    if (!isConfigured()) {
      throw new Error(`${providerId.toUpperCase()} BFF API gateway URL is not configured.`);
    }
    const headers = { 'Content-Type': 'application/json' };
    if (typeof getAuthToken === 'function') {
      const token = await getAuthToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(`${cleanUrl}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    if (!res.ok) {
      const msg = await res.text().catch(() => res.statusText);
      throw new Error(msg || `HTTP ${res.status}`);
    }
    return res.json().catch(() => ({}));
  }

  return {
    id: providerId,
    isConfigured,
    async healthCheck() {
      if (!isConfigured()) return { ok: false, latencyMs: null, error: 'Gateway URL pending configuration' };
      const t0 = performance.now();
      try {
        await request('GET', '/health');
        return { ok: true, latencyMs: Math.round(performance.now() - t0), error: null };
      } catch (e) {
        return { ok: false, latencyMs: Math.round(performance.now() - t0), error: e.message };
      }
    },
    repository: {
      list: (table, opts) => request('POST', `/repo/${table}/list`, opts).then((data) => ({ data, error: null })),
      count: (table, eq) => request('POST', `/repo/${table}/count`, { eq }).then((r) => ({ count: r.count ?? null, error: null })),
      upsert: (table, payload) => request('PUT', `/repo/${table}`, payload),
      insert: (table, payload) => request('POST', `/repo/${table}`, payload),
      update: (table, id, patch) => request('PATCH', `/repo/${table}/${id}`, patch),
      remove: (table, id) => request('DELETE', `/repo/${table}/${id}`),
      rpc: (fn, params) => request('POST', `/rpc/${fn}`, params)
    },
    realtime: {
      subscribeTable: () => () => {}
    },
    functions: {
      invoke: (fnName, body) => request('POST', `/functions/${fnName}`, body)
    }
  };
}

export function getActiveProviderId() {
  const envProvider = import.meta.env.VITE_PLATFORM_PROVIDER || 'supabase';
  return PLATFORM_PROVIDERS.some((p) => p.id === envProvider) ? envProvider : 'supabase';
}

export function getPlatformClient(overrideProviderId = null) {
  const pid = overrideProviderId || getActiveProviderId();
  if (pid === 'supabase') return supabaseAdapter;
  const gatewayUrl = import.meta.env.VITE_PLATFORM_API_BASE_URL || '';
  return createGatewayAdapter(pid, gatewayUrl);
}

export const platformClient = getPlatformClient();
