import { existsSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';
import type { Piece } from '../lib/piece.ts';
import { ROOT } from '../lib/piece.ts';
import { HARNESS_DIST, serveHarnesses } from '../lib/serve.ts';

export const WIDTH = 1600;
export const HEIGHT = 1000;
const THEMES = ['light', 'dark'] as const;

export interface Shot {
  piece: string;
  theme: (typeof THEMES)[number];
  file: string;
  bytes: number;
}

/**
 * Renders each piece with the plain HTML harness at its screenshot seed and time, in both
 * themes, at 1600 by 1000, and writes screenshot-light.webp and screenshot-dark.webp into the
 * piece folder. The vanilla harness must be built first.
 */
export async function capture(pieces: Piece[], quality = 82): Promise<Shot[]> {
  if (!existsSync(path.join(ROOT, HARNESS_DIST.vanilla ?? '', 'index.html'))) {
    throw new Error('Build the harness apps first: npm run harness:build');
  }
  const server = await serveHarnesses(0);
  const { port } = server.address() as AddressInfo;
  const executablePath = process.env.PW_CHROMIUM_PATH;
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const shots: Shot[] = [];
  try {
    const context = await browser.newContext({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    for (const piece of pieces) {
      for (const theme of THEMES) {
        const search = new URLSearchParams({
          piece: piece.id,
          theme,
          bare: '1',
          props: JSON.stringify({ ...piece.example?.props, ...piece.screenshot?.props }),
        });
        for (const key of ['seed', 'time'] as const) {
          const value = piece.screenshot?.[key];
          if (value !== undefined) search.set(key, String(value));
        }
        // Interface components are small, so they are shown larger to fill the frame.
        if (piece.stage === 'center') search.set('zoom', '2');
        await page.goto(`http://127.0.0.1:${port}/vanilla/index.html?${search}`);
        await page.locator('html[data-sb-ready]').waitFor({ state: 'attached' });
        // The harness waits for its font before it reports ready; this confirms it.
        const fonted = await page.evaluate(async () => {
          await document.fonts.ready;
          return document.fonts.check('400 1em "Hanken Grotesk"');
        });
        if (!fonted)
          throw new Error('The harness font did not load, so the screenshot would vary.');
        // Shader pieces draw their first frame once the visibility observer reports.
        await page.waitForTimeout(500);
        const png = await page.screenshot({ type: 'png' });
        const webp = await sharp(png).webp({ quality, effort: 6, smartSubsample: true }).toBuffer();
        const file = path.join(piece.dir, `screenshot-${theme}.webp`);
        writeFileSync(file, webp);
        shots.push({ piece: piece.id, theme, file, bytes: webp.length });
      }
    }
    await context.close();
  } finally {
    await browser.close();
    server.close();
  }
  return shots;
}
