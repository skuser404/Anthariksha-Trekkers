import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { validateViteEnvironment } from './scripts/envGuard.mjs';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  validateViteEnvironment({ mode, command, env });

  return {
    plugins: [react()],
    server: { port: 5173, open: true },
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
            'icons-vendor': ['lucide-react']
          }
        }
      }
    }
  };
});
