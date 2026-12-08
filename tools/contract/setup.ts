import { chromium } from 'playwright';
import { checkGraphics, LAUNCH_OPTIONS } from '../lib/browser.ts';

/** Playwright's global setup: stops the run before any test if the browser is not CI's kind. */
export default async function setup(): Promise<void> {
  const browser = await chromium.launch(LAUNCH_OPTIONS);
  try {
    console.log(`Browser: ${await checkGraphics(browser)}`);
  } finally {
    await browser.close();
  }
}
