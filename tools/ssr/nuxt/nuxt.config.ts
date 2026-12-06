// Prerenders the one page, so the build renders every piece on the server.
export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  ssr: true,
  devtools: { enabled: false },
  telemetry: false,
  // A fixed preset, so the output lands in .output/public wherever the build runs.
  nitro: { preset: 'static', prerender: { routes: ['/'], failOnError: true } },
});
