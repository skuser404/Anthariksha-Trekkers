/**
 * Admin invitation links should land on /control-room/setup. If Supabase falls
 * back to the Site URL (redirect URL not allow-listed), the invite tokens arrive
 * on another path; this moves them, untouched, to the setup screen.
 *
 * Only `type=invite` is redirected. Customer password-recovery and sign-up links
 * keep working on their own pages. Tokens are never logged or stored here.
 */
const SETUP_PATH = '/control-room/setup';
const ADMIN_PREFIXES = ['/control-room', '/antariksha-control-panel'];

export function adminSetupRedirect({ pathname = '/', search = '', hash = '' } = {}) {
  if (ADMIN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;
  const q = new URLSearchParams(String(search).replace(/^\?/, ''));
  const h = new URLSearchParams(String(hash).replace(/^#/, ''));
  const queryInvite = q.get('type') === 'invite' && q.has('token_hash');
  const hashInvite = h.get('type') === 'invite' && h.has('access_token');
  if (!queryInvite && !hashInvite) return null;
  return `${SETUP_PATH}${search || ''}${hash || ''}`;
}
