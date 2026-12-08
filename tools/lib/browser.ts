import path from 'node:path';
import type { Browser } from 'playwright';

/**
 * Everything draws with SwiftShader, a software GL in Chromium's GPU process: WebGL, canvas,
 * rasterizing and compositing alike, so pictures and timings are the same on every machine and
 * in CI, which has no GPU.
 */
export const BROWSER_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

/**
 * The browser every tool and test launches. By default it is the chrome-headless-shell that
 * `npx playwright install chromium` puts in place, as in CI. A machine that cannot download it
 * points PW_CHROMIUM_PATH at a build of its own, which `checkGraphics` then holds to the same
 * graphics.
 */
export const LAUNCH_OPTIONS = {
  ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
  args: BROWSER_ARGS,
};

interface SystemInfo {
  gpu: { devices: Array<{ deviceString?: string }>; featureStatus: Record<string, string> };
  commandLine: string;
}

/**
 * Checks that the browser composites and draws WebGL on SwiftShader, as CI's does, and returns
 * a line that names the browser and its graphics. It throws when a launch script or a build of
 * the browser dropped the GL switches: such a browser rasterizes and composites in software
 * instead, and its timings and pictures differ from CI's.
 */
export async function checkGraphics(browser: Browser): Promise<string> {
  const session = await browser.newBrowserCDPSession();
  try {
    const info = (await session.send('SystemInfo.getInfo')) as unknown as SystemInfo;
    const status = info.gpu.featureStatus;
    const device = info.gpu.devices[0]?.deviceString ?? 'no GPU device';
    // The program's name without an extension, such as .exe.
    const program = path.parse(info.commandLine.trim().split(/\s+/)[0] ?? 'chromium').name;
    const name = `${program} ${browser.version()}`;
    if (
      status.gpu_compositing !== 'enabled' ||
      status.webgl !== 'enabled' ||
      !/SwiftShader/i.test(device)
    ) {
      throw new Error(
        `${name} does not draw with SwiftShader (compositing ${status.gpu_compositing}, WebGL ${status.webgl}, ${device}). The tests and the perf tool expect --use-angle=swiftshader to reach the browser, as it does in CI. Unset PW_CHROMIUM_PATH to use Playwright's chrome-headless-shell, or point it at a browser that keeps that switch.`,
      );
    }
    return `${name} headless, compositing and WebGL on SwiftShader`;
  } finally {
    await session.detach();
  }
}
