import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [sveltekit({ adapter: adapter({ strict: true }), preprocess: vitePreprocess() })],
  // The page renders every piece, three.js included, so it passes Vite's 500 kB hint. It is a
  // build check and is never shipped.
  build: { chunkSizeWarningLimit: 8000 },
});
