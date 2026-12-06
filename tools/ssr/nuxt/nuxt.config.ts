// Prerenders the one page, so the build renders every piece on the server.
export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  ssr: true,
  devtools: { enabled: false },
  telemetry: false,
  // A fixed preset, so the output lands in .output/public wherever the build runs.
  nitro: { preset: 'static', prerender: { routes: ['/'], failOnError: true } },
  // The page renders every piece, three.js included, so it passes Vite's 500 kB hint. It is a
  // build check and is never shipped.
  vite: { build: { chunkSizeWarningLimit: 8000 } },
  hooks: {
    // Nuxt 4.7's Vite builder always sets css.devSourcemap, which Vite 8 has deprecated in favor
    // of dev.sourcemap.css, so every build warned. This app is only ever built, never served in
    // development, so the option does nothing here and can go.
    'vite:extendConfig'(config) {
      if (config.css) delete config.css.devSourcemap;
    },
  },
});
