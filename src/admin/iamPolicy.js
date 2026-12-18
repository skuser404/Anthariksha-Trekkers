/**
 * Pure mirror of the IAM rules enforced in Postgres (migrations 15–17).
 *
 * The DATABASE is authoritative (has_admin_permission, the assignment guard,
 * the member RPCs). This module exists so the UI can show the right controls
 * and so tests can verify the mirror matches the SQL seeds
 * (scripts/test_iam.mjs parses 15_ADMIN_IAM_CORE_MIGRATION.sql).
 */

export const ROLE_TIERS = ['super_admin', 'admin', 'editor', 'viewer'];
export const LEGACY_ROLES = [
  'root_infra_admin', 'security_admin', 'content_admin', 'booking_admin',
  'finance_admin', 'support_admin', 'read_only_auditor'
];
export const ALL_ROLES = [...ROLE_TIERS, ...LEGACY_ROLES];

export const ROLE_LABELS = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  editor: 'Editor',
  viewer: 'Viewer',
  root_infra_admin: 'Infrastructure (legacy)',
  security_admin: 'Security (legacy)',
  content_admin: 'Content (legacy)',
  booking_admin: 'Bookings (legacy)',
  finance_admin: 'Finance (legacy)',
  support_admin: 'Support (legacy)',
  read_only_auditor: 'Auditor (legacy)'
};

export const PERMISSIONS = [
  { key: 'treks.view', label: 'View treks' },
  { key: 'treks.create', label: 'Create treks' },
  { key: 'treks.edit', label: 'Edit treks & media' },
  { key: 'treks.publish', label: 'Publish treks' },
  { key: 'treks.delete', label: 'Delete treks' },
  { key: 'bookings.view', label: 'View bookings' },
  { key: 'bookings.update', label: 'Update bookings' },
  { key: 'bookings.approve', label: 'Confirm bookings' },
  { key: 'bookings.export', label: 'Export bookings' },
  { key: 'reviews.view', label: 'View reviews' },
  { key: 'reviews.moderate', label: 'Moderate reviews' },
  { key: 'reviews.publish', label: 'Publish reviews' },
  { key: 'reviews.unpublish', label: 'Unpublish reviews' },
  { key: 'gallery.view', label: 'View gallery' },
  { key: 'gallery.upload', label: 'Upload pictures' },
  { key: 'gallery.approve', label: 'Approve pictures / consent' },
  { key: 'gallery.publish', label: 'Publish pictures' },
  { key: 'gallery.delete', label: 'Delete pictures' },
  { key: 'cms.view', label: 'View CMS' },
  { key: 'cms.create', label: 'Create CMS content' },
  { key: 'cms.edit', label: 'Edit CMS content' },
  { key: 'cms.publish', label: 'Publish / delete CMS content' },
  { key: 'members.view', label: 'View members', superOnly: false },
  { key: 'members.invite', label: 'Invite members', superOnly: true },
  { key: 'members.suspend', label: 'Suspend members', superOnly: true },
  { key: 'members.manage_roles', label: 'Manage roles & permissions', superOnly: true },
  { key: 'analytics.view', label: 'View analytics' },
  { key: 'analytics.export', label: 'Export analytics' },
  { key: 'security.view', label: 'View security' },
  { key: 'security.manage', label: 'Manage security', superOnly: true },
  { key: 'audit.view', label: 'View audit log' }
];
export const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);
export const SUPER_ONLY_PERMISSIONS = new Set(PERMISSIONS.filter((p) => p.superOnly).map((p) => p.key));

const expand = (module, actions) => actions.map((a) => `${module}.${a}`);

/** Must equal the admin_role_permissions seed in migration 15 (tested). */
export const ROLE_TEMPLATES = {
  super_admin: PERMISSION_KEYS,
  admin: [
    ...expand('treks', ['view', 'create', 'edit', 'publish', 'delete']),
    ...expand('bookings', ['view', 'update', 'approve']),
    ...expand('reviews', ['view', 'moderate', 'publish', 'unpublish']),
    ...expand('gallery', ['view', 'upload', 'approve', 'publish', 'delete']),
    ...expand('cms', ['view', 'create', 'edit', 'publish']),
    'analytics.view', 'members.view', 'security.view'
  ],
  editor: [
    ...expand('treks', ['view', 'create', 'edit']),
    ...expand('cms', ['view', 'create', 'edit']),
    ...expand('gallery', ['view', 'upload']),
    'reviews.view'
  ],
  viewer: [],
  content_admin: [
    ...expand('treks', ['view', 'create', 'edit', 'publish', 'delete']),
    ...expand('cms', ['view', 'create', 'edit', 'publish']),
    ...expand('gallery', ['view', 'upload', 'approve', 'publish', 'delete']),
    ...expand('reviews', ['view', 'moderate', 'publish', 'unpublish']),
    'analytics.view'
  ],
  finance_admin: [
    ...expand('treks', ['view', 'edit', 'publish']),
    ...expand('cms', ['view', 'edit', 'publish']),
    ...expand('bookings', ['view', 'update', 'approve', 'export']),
    ...expand('analytics', ['view', 'export'])
  ],
  booking_admin: [...expand('bookings', ['view', 'update', 'approve']), 'analytics.view'],
  support_admin: expand('bookings', ['view', 'update', 'approve']),
  security_admin: ['security.view', 'security.manage', 'audit.view', 'members.view'],
  root_infra_admin: ['security.view', 'security.manage', 'audit.view', 'members.view', ...expand('cms', ['view', 'edit', 'publish'])],
  read_only_auditor: ['treks.view', 'bookings.view', 'reviews.view', 'gallery.view', 'cms.view', 'analytics.view', 'security.view', 'audit.view']
};

/** Template ∪ active grants − active denies (super_admin: everything, no denies). */
export function effectivePermissions(roleKey, overrides = [], now = Date.now()) {
  if (roleKey === 'super_admin') return [...PERMISSION_KEYS].sort();
  const active = (o) => !o.expires_at || Date.parse(o.expires_at) > now;
  const set = new Set(ROLE_TEMPLATES[roleKey] || []);
  for (const o of overrides) if (o.effect === 'grant' && active(o)) set.add(o.permission || o.permission_key);
  for (const o of overrides) if (o.effect === 'deny' && active(o)) set.delete(o.permission || o.permission_key);
  return [...set].filter((k) => PERMISSION_KEYS.includes(k)).sort();
}

/**
 * Mirrors _assert_member_target + admin_set_member_role + the assignment guard.
 * Returns null when allowed, or a reason string.
 */
export function roleChangeDenial({ callerId, callerRole, callerIsPrimary, callerPermissions = [], target, newRole }) {
  if (!target) return 'That user is not an administrator.';
  if (target.user_id === callerId) return 'Administrators cannot change their own role.';
  if (!callerPermissions.includes('members.manage_roles') && callerRole !== 'super_admin') return 'members.manage_roles is required.';
  if (target.is_primary) return 'The primary super administrator is protected.';
  if (target.role_key === 'super_admin' && !callerIsPrimary) return 'Only the primary super administrator can manage a super administrator.';
  if (callerRole !== 'super_admin' && !['editor', 'viewer'].includes(target.role_key)) return `Only a super administrator can manage ${target.role_key} members.`;
  if (!ALL_ROLES.includes(newRole)) return 'Unknown role.';
  if (newRole === 'super_admin' && !callerIsPrimary) return 'Only the primary super administrator can create a super administrator.';
  if (callerRole !== 'super_admin' && !['editor', 'viewer'].includes(newRole)) return `Only a super administrator can assign the ${newRole} role.`;
  return null;
}

/** Roles the caller may offer in the invite form (never super_admin). */
export function invitableRoles(callerRole) {
  return callerRole === 'super_admin'
    ? ALL_ROLES.filter((r) => r !== 'super_admin')
    : ['editor', 'viewer'];
}

/** Mirrors touch_admin_session / admin_session_valid timing rules. */
export function sessionStatus({ createdAt, lastSeenAt, revokedAt = null, idleMinutes, maxHours, now = Date.now() }) {
  if (revokedAt) return 'revoked';
  if (now - Date.parse(createdAt) >= maxHours * 3_600_000) return 'expired_max_lifetime';
  if (now - Date.parse(lastSeenAt) >= idleMinutes * 60_000) return 'expired_idle';
  return 'active';
}

/** Mirrors complete_admin_onboarding invitation checks. */
export function invitationStatus({ status, expiresAt, now = Date.now() }) {
  if (status !== 'pending') return status === 'accepted' ? 'already_used' : status;
  if (Date.parse(expiresAt) <= now) return 'expired';
  return 'valid';
}

/** Minimum admin password policy (Supabase Auth also enforces its own settings). */
export function passwordProblems(password, { email = '' } = {}) {
  const p = String(password || '');
  const problems = [];
  if (p.length < 12) problems.push('at least 12 characters');
  if (!/[a-z]/.test(p)) problems.push('a lowercase letter');
  if (!/[A-Z]/.test(p)) problems.push('an uppercase letter');
  if (!/[0-9]/.test(p)) problems.push('a digit');
  if (!/[^A-Za-z0-9]/.test(p)) problems.push('a symbol');
  const local = String(email).split('@')[0].toLowerCase();
  if (local.length >= 4 && p.toLowerCase().includes(local)) problems.push('not containing your email name');
  return problems;
}

/** Navigation capability → permission(s) that unlock it for permission-based roles. */
export const CAPABILITY_PERMISSIONS = {
  overview: [],
  cms: ['cms.view'],
  page_builder: ['cms.edit'],
  themes: [],
  media: ['gallery.view', 'treks.edit'],
  group_pictures: ['gallery.view'],
  reviews: ['reviews.view'],
  pricing: ['treks.edit'],
  itineraries: ['treks.edit'],
  treks: ['treks.view'],
  destinations: ['cms.view'],
  // Step 50 catalogue screens: the server lets catalogue editors (treks.edit / cms.edit) write them.
  states: ['treks.edit', 'cms.edit'],
  campaigns: ['treks.edit', 'cms.edit'],
  homestays: ['cms.edit', 'treks.edit'],
  trek_extras: ['treks.edit'],
  packages: ['treks.view'],
  bookings: ['bookings.view'],
  planning: ['bookings.view'],
  customers: [],
  coupons: [],
  finance: ['analytics.view'],
  messages: ['bookings.view'],
  security: ['security.view'],
  roles: ['members.view'],
  audit: ['audit.view'],
  privacy: [],
  revisions: ['cms.edit'],
  iam: ['members.view', 'security.view', 'audit.view'], // + self-service MFA tab for every admin (see canAccess)
  settings: [],
  email: [], cloud: [], migration: [], database: [], backup: []
};

/**
 * Screens the server authorises by role rather than by permission key
 * (public._can_manage_coupons(): super_admin, admin, finance_admin, booking_admin).
 * Tier roles listed here see the screen; the server still checks every call.
 */
export const ROLE_GATED_CAPABILITIES = {
  coupons: ['admin']
};

export function roleGatedCapability(cap, roleKey) {
  return (ROLE_GATED_CAPABILITIES[cap] || []).includes(roleKey);
}

export function capabilityAllowed(cap, permissions = []) {
  const needs = CAPABILITY_PERMISSIONS[cap];
  if (!needs) return false;
  if (needs.length === 0) return cap === 'overview';
  return needs.some((p) => permissions.includes(p));
}
