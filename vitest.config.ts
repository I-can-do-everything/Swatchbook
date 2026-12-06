import { svelte } from '@sveltejs/vite-plugin-svelte';
import vue from '@vitejs/plugin-vue';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// CI uses the browser that Playwright installs. A machine with its own Chromium build can point
// PW_CHROMIUM_PATH at it instead.
const executablePath = process.env.PW_CHROMIUM_PATH;

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'runtime',
          include: ['shared/**/*.test.ts'],
          exclude: ['shared/**/*.browser.test.ts'],
          environment: 'happy-dom',
        },
      },
      {
        test: {
          name: 'browser',
          include: ['shared/**/*.browser.test.ts'],
          browser: {
            enabled: true,
            headless: true,
            screenshotFailures: false,
            provider: playwright({
              launchOptions: {
                ...(executablePath ? { executablePath } : {}),
                args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
              },
            }),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
      {
        test: {
          name: 'tools',
          include: ['tools/**/*.test.ts'],
          exclude: ['tools/harness/**', 'tools/ssr/**', 'tools/contract/**'],
          environment: 'node',
        },
      },
      {
        // The static half of the contract tests. The browser half runs in Playwright.
        plugins: [vue(), svelte()],
        test: {
          name: 'contract',
          include: ['tools/contract/*.test.ts'],
          environment: 'node',
          testTimeout: 30_000,
        },
      },
    ],
  },
});
