/**
 * Supabase implementation of the Provider-Independent Repository, Auth & Storage Interfaces.
 * Keeps provider-specific SDK calls isolated from business logic and UI components.
 */
import { supabase, supabaseEnabled } from '../../lib/supabase.js';
import { normalizeProviderError } from './contracts.js';
import { validateImageFile, buildSafeObjectPath } from '../../lib/imageValidation.js';

const NOT_PERMITTED =
  'No record was changed. It may not exist any more, or your administrator role is not permitted to modify it.';

export const supabaseAdapter = {
  id: 'supabase',
  isConfigured: () => Boolean(supabaseEnabled && supabase),

  async healthCheck() {
    if (!supabaseEnabled || !supabase) {
      return { ok: false, latencyMs: null, error: 'Supabase environment variables not configured' };
    }
    const t0 = performance.now();
    try {
      const { error } = await supabase.from('treks').select('id', { count: 'exact', head: true });
      const latencyMs = Math.round(performance.now() - t0);
      if (error) return { ok: false, latencyMs, error: error.message };
      return { ok: true, latencyMs, error: null };
    } catch (e) {
      return { ok: false, latencyMs: Math.round(performance.now() - t0), error: e?.message || 'Health check failed' };
    }
  },

  repository: {
    async list(table, { select = '*', eq = {}, orderBy = null, ascending = true, limit = 100, offset = null } = {}) {
      if (!supabaseEnabled || !supabase) return { data: [], error: normalizeProviderError('Supabase disabled') };
      let q = supabase.from(table).select(select);
      for (const [k, v] of Object.entries(eq)) {
        if (v !== undefined) q = q.eq(k, v);
      }
      if (orderBy) q = q.order(orderBy, { ascending });
      if (offset != null && Number.isFinite(Number(offset)) && Number(offset) >= 0) {
        const start = Math.floor(Number(offset));
        const pageLen = Math.max(1, Math.floor(Number(limit) || 100));
        q = q.range(start, start + pageLen - 1);
      } else if (limit) {
        q = q.limit(limit);
      }
      const { data, error } = await q;
      return {
        data: data || [],
        error: error ? normalizeProviderError(error, 'supabase') : null
      };
    },

    async count(table, eq = {}) {
      if (!supabaseEnabled || !supabase) return { count: null, error: null };
      let q = supabase.from(table).select('*', { count: 'exact', head: true });
      for (const [k, v] of Object.entries(eq)) {
        if (v !== undefined) q = q.eq(k, v);
      }
      const { count, error } = await q;
      return { count: count ?? null, error: error ? normalizeProviderError(error, 'supabase') : null };
    },

    async upsert(table, payload, { onConflict } = {}) {
      if (!supabaseEnabled || !supabase) throw new Error('Backend disconnected.');
      const q = onConflict
        ? supabase.from(table).upsert(payload, { onConflict }).select('*')
        : supabase.from(table).upsert(payload).select('*');
      const { data, error } = await q;
      if (error) throw normalizeProviderError(error, 'supabase');
      return data;
    },

    async insert(table, payload) {
      if (!supabaseEnabled || !supabase) throw new Error('Backend disconnected.');
      const { data, error } = await supabase.from(table).insert(payload).select('*').maybeSingle();
      if (error) throw normalizeProviderError(error, 'supabase');
      return data;
    },

    async update(table, id, patch, idColumn = 'id') {
      if (!supabaseEnabled || !supabase) throw new Error('Backend disconnected.');
      const { data, error } = await supabase.from(table).update(patch).eq(idColumn, id).select('*').maybeSingle();
      if (error) throw normalizeProviderError(error, 'supabase');
      // RLS silently filters rows the caller may not update: never report that as success.
      if (!data) throw new Error(NOT_PERMITTED);
      return data;
    },

    async remove(table, id, idColumn = 'id') {
      if (!supabaseEnabled || !supabase) throw new Error('Backend disconnected.');
      const { data, error } = await supabase.from(table).delete().eq(idColumn, id).select(idColumn);
      if (error) throw normalizeProviderError(error, 'supabase');
      if (!Array.isArray(data) || data.length === 0) throw new Error(NOT_PERMITTED);
      return { deleted: true };
    },

    async rpc(fnName, params = {}) {
      if (!supabaseEnabled || !supabase) throw new Error('Backend disconnected.');
      const { data, error } = await supabase.rpc(fnName, params);
      if (error) throw normalizeProviderError(error, 'supabase');
      return data;
    }
  },

  auth: {
    async getSession() {
      if (!supabaseEnabled || !supabase) return null;
      const { data } = await supabase.auth.getSession();
      return data?.session || null;
    },

    async reauthenticatePassword(email, password) {
      if (!supabaseEnabled || !supabase) throw new Error('Auth service unavailable');
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return data;
    },

    async listMfaFactors() {
      if (!supabaseEnabled || !supabase) return { totp: [] };
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw error;
      return data;
    },

    async verifyTotpStepUp(factorId, code) {
      const { data: ch, error: cErr } = await supabase.auth.mfa.challenge({ factorId });
      if (cErr) throw cErr;
      const { data, error: vErr } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: ch.id,
        code: String(code || '').replace(/\s+/g, '')
      });
      if (vErr) throw vErr;
      return data;
    },

    async revokeOtherSessions() {
      if (!supabaseEnabled || !supabase) throw new Error('Auth service unavailable');
      const { error } = await supabase.auth.signOut({ scope: 'others' });
      if (error) throw error;
      return { revoked: true };
    }
  },

  storage: {
    /**
     * Lists files (not folder placeholders) under `prefix`, newest first.
     * Paginated: pass `offset`; `hasMore` is true when a full page came back.
     */
    async listObjects(bucketId, prefix = '', { limit = 60, offset = 0 } = {}) {
      if (!supabaseEnabled || !supabase) return { items: [], hasMore: false };
      const { data, error } = await supabase.storage.from(bucketId).list(prefix, {
        limit,
        offset,
        sortBy: { column: 'created_at', order: 'desc' }
      });
      if (error) throw normalizeProviderError(error, 'supabase');
      const rows = data || [];
      const items = rows
        .filter((f) => f.id) // folder placeholders have no id
        .map((f) => {
          const path = prefix ? `${prefix}/${f.name}` : f.name;
          const { data: pub } = supabase.storage.from(bucketId).getPublicUrl(path);
          return { ...f, bucketId, path, publicUrl: pub?.publicUrl || null };
        });
      return { items, hasMore: rows.length === limit };
    },

    /**
     * Validates an image (magic bytes, extension/MIME agreement, size,
     * dimensions) and uploads it under a generated, collision-free name.
     * Never overwrites an existing object (`upsert: false`).
     * @param folder  '' for a flat bucket root, or e.g. 'themes'
     */
    async uploadImage(bucketId, folder, file, validationOptions = {}) {
      if (!supabaseEnabled || !supabase) throw new Error('Storage unavailable');
      const meta = await validateImageFile(file, validationOptions);
      const path = buildSafeObjectPath(folder, meta.ext);
      const { data, error } = await supabase.storage.from(bucketId).upload(path, file, {
        upsert: false,
        contentType: meta.mime,
        cacheControl: '3600'
      });
      if (error) throw normalizeProviderError(error, 'supabase');
      const { data: pub } = supabase.storage.from(bucketId).getPublicUrl(data.path);
      return { path: data.path, publicUrl: pub?.publicUrl || null, ...meta };
    },

    /** Uploads to an exact, caller-validated path (used where the DB constrains the path). */
    async uploadToPath(bucketId, path, file, mime) {
      if (!supabaseEnabled || !supabase) throw new Error('Storage unavailable');
      const { data, error } = await supabase.storage.from(bucketId).upload(path, file, {
        upsert: false,
        contentType: mime,
        cacheControl: '3600'
      });
      if (error) throw normalizeProviderError(error, 'supabase');
      return { path: data.path };
    },

    async removeObject(bucketId, filePath) {
      if (!supabaseEnabled || !supabase) throw new Error('Storage unavailable');
      const { data, error } = await supabase.storage.from(bucketId).remove([filePath]);
      if (error) throw normalizeProviderError(error, 'supabase');
      if (!Array.isArray(data) || data.length === 0) {
        throw new Error('The file was not deleted — it no longer exists or your role may not delete it.');
      }
      return { deleted: true };
    },

    /** Short-lived signed URLs for private buckets. Returns { [path]: url }. */
    async createSignedUrls(bucketId, paths, expiresInSeconds = 3600) {
      if (!supabaseEnabled || !supabase) return {};
      const unique = [...new Set((paths || []).filter(Boolean))];
      if (!unique.length) return {};
      const { data, error } = await supabase.storage.from(bucketId).createSignedUrls(unique, expiresInSeconds);
      if (error) throw normalizeProviderError(error, 'supabase');
      const map = {};
      for (const row of data || []) {
        if (row?.signedUrl && !row.error && row.path) map[row.path] = row.signedUrl;
      }
      return map;
    }
  },

  realtime: {
    subscribeTable(table, topic, onChange, onError) {
      if (!supabaseEnabled || !supabase) return () => {};
      let ch = null;
      try {
        ch = supabase
          .channel(topic)
          .on('postgres_changes', { event: '*', schema: 'public', table }, onChange)
          .subscribe((_status, err) => {
            if (err && onError) onError(err);
          });
      } catch (err) {
        if (onError) onError(err);
      }
      return () => {
        if (ch) {
          try {
            supabase.removeChannel(ch);
          } catch {
            /* ignore channel cleanup failures */
          }
        }
      };
    }
  },

  functions: {
    async invoke(functionName, body = {}) {
      if (!supabaseEnabled || !supabase) throw new Error('Edge runtime unavailable');
      const { data, error } = await supabase.functions.invoke(functionName, { body });
      if (error) throw normalizeProviderError(error, 'supabase');
      return data;
    }
  }
};
