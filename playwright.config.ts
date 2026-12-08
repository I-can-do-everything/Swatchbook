import { defineConfig } from '@playwright/test';

// CI uses the browser that Playwright installs. A machine with its own Chromium build can point
// PW_CHROMIUM_PATH at it instead.
const executablePath = process.env.PW_CHROMIUM_PATH;
// Outside CI a run reuses a server already on its port, so two checkouts tested at once need
// different ports, or one would silently test the other's build.
const port = Number(process.env.SB_TEST_PORT || 4600);
if (!Number.isInteger(port) || port <= 0) throw new Error('SB_TEST_PORT must be a port number.');

export default defineConfig({
  testDir: 'tools',
  testMatch: ['contract/*.spec.ts', 'pieces/*.spec.ts'],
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
    launchOptions: {
      ...(executablePath ? { executablePath } : {}),
      // Software WebGL, so shader pieces render the same on every machine and in CI.
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: {
    command: 'node tools/lib/serve.ts',
    url: `http://127.0.0.1:${port}/vanilla/index.html`,
    env: { PORT: String(port) },
    reuseExistingServer: !process.env.CI,
  },
});
