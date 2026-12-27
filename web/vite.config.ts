import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const api = process.env.REQLAB_API ?? 'http://127.0.0.1:5050';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // The app imports ../shared/types.ts, so the dev server must be allowed to read the repo root.
    fs: { allow: [repoRoot] },
    proxy: {
      '/api': { target: api },
      '/proxy': { target: api },
      '/health': { target: api },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
  worker: { format: 'es' },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
