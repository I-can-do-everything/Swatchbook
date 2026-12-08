import { defineConfig } from '@playwright/test';
import { LAUNCH_OPTIONS } from './tools/lib/browser.ts';

// Outside CI a run reuses a server already on its port, so two checkouts tested at once need
// different ports, or one would silently test the other's build.
const port = Number(process.env.SB_TEST_PORT || 4600);
if (!Number.isInteger(port) || port <= 0) throw new Error('SB_TEST_PORT must be a port number.');

export default defineConfig({
  testDir: 'tools',
  testMatch: ['contract/*.spec.ts', 'pieces/*.spec.ts'],
  // Fails the run at once if the browser does not draw with SwiftShader, as CI's does.
  globalSetup: './tools/contract/setup.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  timeout: 45_000,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    trace: 'off',
    screenshot: 'off',
    // Playwright's chrome-headless-shell, or PW_CHROMIUM_PATH, drawing with SwiftShader.
    launchOptions: LAUNCH_OPTIONS,
  },
  webServer: {
    command: 'node tools/lib/serve.ts',
    url: `http://127.0.0.1:${port}/vanilla/index.html`,
    env: { PORT: String(port) },
    reuseExistingServer: !process.env.CI,
  },
});
