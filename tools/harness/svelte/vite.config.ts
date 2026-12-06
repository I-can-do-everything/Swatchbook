import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [svelte()],
  // The test app bundles every piece into one file, three.js included, so it passes Vite's
  // 500 kB hint. It is never shipped.
  build: { chunkSizeWarningLimit: 8000 },
  server: { port: 5173, strictPort: true },
});
