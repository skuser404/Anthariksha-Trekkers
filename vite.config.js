import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { validateViteEnvironment, buildEnvironmentInfo } from './scripts/envGuard.mjs';
import { assertDevPortFree } from './scripts/devPortGuard.mjs';
import { devOriginPlugin, canonicalLocalOrigin } from './scripts/devOrigin.mjs';
import { sitemapPlugin } from './scripts/sitemapPlugin.mjs';

// One fixed local port. Supabase Auth redirect URLs (invites, password reset,
// Google sign-in) are allow-listed for http://localhost:5173, so the dev server
// must never drift to 5174, 5175… — it stops with a clear message instead.
const DEV_PORT = 5173;
const PREVIEW_PORT = 4173;

export default defineConfig(async ({ command, mode, isPreview }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const envCheck = validateViteEnvironment({ mode, command, env });
  if (command === 'serve' && !isPreview) await assertDevPortFree(DEV_PORT);

  return {
    // sitemapPlugin writes dist/sitemap.xml at the end of every build (scripts/sitemap.mjs).
    plugins: [react(), devOriginPlugin(DEV_PORT), sitemapPlugin()],
    // Build mode + the KIND of Supabase project (production / staging / other) for the
    // Control Room's environment diagnostics (src/lib/environment.js). No refs or keys.
    define: { __ANTH_BUILD_ENV__: JSON.stringify(buildEnvironmentInfo({ mode, env, check: envCheck })) },
    // React Router routes (/control-room, /experiences/:slug, /login?mode=recovery…)
    // are served index.html on direct load and refresh (Vite's default 'spa' app type).
    appType: 'spa',
    // Bind to the IPv4 loopback only: reachable from Chrome and every local tool,
    // not from the network. "localhost" in the browser reaches it as well; the
    // plugin above redirects any other host name to http://localhost:5173.
    server: { host: '127.0.0.1', port: DEV_PORT, strictPort: true, open: canonicalLocalOrigin(DEV_PORT) + '/' },
    preview: { host: '127.0.0.1', port: PREVIEW_PORT, strictPort: true },
    build: {
      sourcemap: false,
      minify: 'esbuild',
      chunkSizeWarningLimit: 800,
      rollupOptions: {
        output: {
          manualChunks: {
            'react-vendor': ['react', 'react-dom', 'react-router-dom'],
            'motion-vendor': ['framer-motion'],
            'lenis-vendor': ['@studio-freight/lenis'],
            'supabase-vendor': ['@supabase/supabase-js'],
            'icons-vendor': ['lucide-react'],
            'themes-data': [
              './src/lib/themeCatalog.js',
              './src/lib/themeCore.js',
              './src/lib/festivalDesigns.js'
            ],
            'catalogue-data': [
              './src/data/trekCatalog.js',
              './src/data/seasonalCampaignCatalog.js',
              './src/data/destinationGuides.js',
              './src/data/demo/geography.demo.js'
            ]
          }
        }
      }
    }
  };
});
