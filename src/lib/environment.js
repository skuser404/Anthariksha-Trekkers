/**
 * Which environment this bundle was built for, and which KIND of Supabase
 * project it talks to. Used by the Supabase client guard and the Control Room's
 * environment diagnostics.
 *
 * The facts come from the build (vite.config.js `define` → __ANTH_BUILD_ENV__,
 * computed by scripts/envGuard.mjs): build mode, VITE_APP_ENV and whether the
 * configured project is the production project, the staging project or another
 * one. The bundle never learns the OTHER environment's project ref, and nothing
 * here reads or prints a key.
 */
/* global __ANTH_BUILD_ENV__ */
const BUILT = typeof __ANTH_BUILD_ENV__ !== 'undefined' ? __ANTH_BUILD_ENV__ : null;

export const ENVIRONMENT_LABELS = {
  production: 'Production',
  staging: 'Staging',
  development: 'Local development'
};

const DATABASE_LABELS = {
  production: 'production database',
  staging: 'staging database',
  other: 'unrecognised database'
};

/** Project ref from a Supabase URL (public: it is part of every API request). */
export function refFromUrl(url) {
  try {
    const host = new URL(String(url || '')).hostname.toLowerCase();
    return host.endsWith('.supabase.co') ? host.split('.')[0] : null;
  } catch {
    return null;
  }
}

/** "nyeu…hhwb" — enough for the owner to recognise the project, no more. */
export function maskRef(ref) {
  const r = String(ref || '');
  if (!r) return null;
  if (r.length < 10) return '••••';
  return `${r.slice(0, 4)}…${r.slice(-4)}`;
}

/**
 * @param {{ build?: { mode?: string, appEnv?: string|null, refKind?: string|null } | null, url?: string|null }} [input]
 */
export function describeEnvironment({ build = BUILT, url = null } = {}) {
  const mode = String(build?.mode || 'production').toLowerCase();
  const appEnv = String(build?.appEnv || '').toLowerCase();
  let key = 'production';
  if (appEnv === 'production' || appEnv === 'staging') key = appEnv;
  else if (mode === 'staging') key = 'staging';
  else if (mode === 'development') key = 'development';
  const refKind = build?.refKind || null;
  // A staging build must never talk to production; a production build never to staging.
  const blocked = key === 'staging' && refKind === 'production';
  const mismatch = blocked || (key === 'production' && refKind === 'staging');
  return {
    key,
    label: ENVIRONMENT_LABELS[key],
    refKind,
    databaseLabel: refKind ? DATABASE_LABELS[refKind] : 'database',
    maskedRef: maskRef(refFromUrl(url)),
    blocked,
    mismatch,
    warning: key === 'development' && refKind === 'production'
      ? 'This local build is connected to the production database.'
      : null
  };
}

/**
 * Plain-language, environment-specific explanation for the Control Room when
 * access cannot be granted for a reason that is about the environment rather
 * than the account. Returns null for account-level refusals (not an admin,
 * suspended…), which keep their own message.
 */
export function adminEnvironmentDiagnostic(env, access = {}) {
  if (!env) return null;
  const where = `${env.label} · ${env.databaseLabel}${env.maskedRef ? ` (${env.maskedRef})` : ''}`;
  if (env.mismatch) {
    return {
      code: 'ENV_MISMATCH',
      title: 'Environment mismatch: sign-in blocked',
      where,
      lines: [
        env.key === 'staging'
          ? 'This is a staging build, but it is configured with the production database. The connection is blocked on purpose so that test work can never touch live data.'
          : 'This is a production build, but it is configured with the staging database. The connection is blocked on purpose.'
      ],
      steps: ['The project owner needs to correct the Supabase settings for this deployment and redeploy.']
    };
  }
  if (!access.schemaMissing) return null;
  if (env.key === 'production') {
    return {
      code: 'PROD_ADMIN_NOT_ENABLED',
      title: 'Admin access is not enabled on the live site yet',
      where,
      lines: [
        'You are on the production website, connected to the production database.',
        'Administrator access has not been set up on the production database yet, so the Control Room refuses every sign-in here. This is intentional: it keeps the live site locked until its setup is approved.',
        'Admin accounts created on staging do not exist on production.'
      ],
      steps: [
        'To work in the Control Room now, open the staging preview deployment.',
        'Enabling admin access on production needs the reviewed production database package, which only the project owner can approve and apply.'
      ]
    };
  }
  if (env.key === 'staging') {
    return {
      code: 'STAGING_ADMIN_NOT_SET_UP',
      title: 'Admin access is not set up on the staging database',
      where,
      lines: ['This staging build is connected to the staging database, but administrator access has not been set up there yet.'],
      steps: ['Ask the project owner to apply the staging admin-access migration, then press “Re-check access”.']
    };
  }
  return {
    code: 'LOCAL_ADMIN_NOT_SET_UP',
    title: 'Admin access is not set up on this database',
    where,
    lines: [
      'This local build is connected to a database without administrator access.',
      ...(env.warning ? [env.warning] : [])
    ],
    steps: ['Use `npm run dev` (staging mode) for Control Room work on your machine.']
  };
}
