/**
 * `npm run build` — environment-aware production/staging build.
 *
 * Vercel runs `npm run build` for every deployment and sets VERCEL_ENV:
 *   production → vite build --mode production (production Supabase only)
 *   preview    → vite build --mode staging    (staging Supabase only)
 * In staging mode the env guard (scripts/envGuard.mjs) stops the build when the
 * Preview environment is still configured with the production project, so a
 * staging preview can never fall back to production silently.
 * Outside Vercel this is the same as `vite build` (Vite's default production mode);
 * use `npm run build:staging` for a local staging build.
 * Prints the chosen mode only — never variable values.
 */
import { build } from 'vite';
import { resolveBuildMode } from './envGuard.mjs';

const vercelEnv = process.env.VERCEL_ENV || '';
const mode = resolveBuildMode({ vercelEnv });
console.log(`[build] ${vercelEnv ? `VERCEL_ENV=${vercelEnv}` : 'local build'} → vite build --mode ${mode}`);

try {
  await build({ mode });
} catch (err) {
  console.error(`[build] failed: ${err?.message || err}`);
  process.exit(1);
}
