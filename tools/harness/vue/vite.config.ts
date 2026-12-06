import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [vue()],
  // The test app bundles every piece into one file, three.js included, so it passes Vite's
  // 500 kB hint. It is never shipped.
  build: { chunkSizeWarningLimit: 8000 },
  server: { port: 5172, strictPort: true },
});
