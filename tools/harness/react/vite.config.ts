import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [react()],
  // The test app bundles every piece into one file, three.js included, so it passes Vite's
  // 500 kB hint. It is never shipped.
  build: { chunkSizeWarningLimit: 8000 },
  server: { port: 5171, strictPort: true },
});
