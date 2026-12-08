import { expect, type Page, test } from '@playwright/test';
import sharp from 'sharp';
import { relativeLuminance } from '../../shared/runtime/color.ts';

/*
 * Ink bleed promises its text 4.5 to 1 against whatever is under it. This renders the piece on
 * the harness page with the text made transparent, scrolls it through the viewport, and at each
 * step reads every pixel inside the boxes of each line of text from a screenshot: the wash, the
 * veil and the paper as the page shows them. The lowest contrast any of those pixels has with the
 * text color must be 4.5 or more.
 */

const CLAIM = 4.5;
const SIZES = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];
/** The scroll positions checked, as view progress from 0 to 1. */
const STEPS = 20;
/** The default intensity with and without motion, and the most pigment the piece allows. */
const VARIANTS = [
  { motion: 'no-preference', intensity: 0.6 },
  { motion: 'reduce', intensity: 0.6 },
  { motion: 'no-preference', intensity: 1 },
] as const;

interface Line {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The boxes of each line of text in the piece, in viewport pixels, and the text color. */
const measure = (page: Page) =>
  page.evaluate(() => {
    const piece = document.querySelector<HTMLElement>('.sb-ink-bleed');
    if (!piece) throw new Error('no piece');
    const lines: { x: number; y: number; width: number; height: number }[] = [];
    const walker = document.createTreeWalker(piece, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim()) continue;
      range.selectNodeContents(node);
      for (const box of range.getClientRects()) {
        lines.push({ x: box.left, y: box.top, width: box.width, height: box.height });
      }
    }
    const probe = document.createElement('span');
    probe.style.color = 'var(--sb-ink-bleed-text)';
    piece.append(probe);
    const text = getComputedStyle(probe).color;
    probe.remove();
    return { lines, text, top: piece.getBoundingClientRect().top + scrollY };
  });

const parse = (color: string) => {
  const parts = color.match(/[\d.]+/g)?.map(Number) ?? [];
  return [(parts[0] ?? 0) / 255, (parts[1] ?? 0) / 255, (parts[2] ?? 0) / 255, 1] as [
    number,
    number,
    number,
    number,
  ];
};

/** The lowest contrast with `text` of any pixel of the screenshot inside `lines`. */
async function lowest(png: Buffer, lines: Line[], text: number): Promise<number> {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  const luminance = new Map<number, number>();
  let low = Number.POSITIVE_INFINITY;
  for (const line of lines) {
    const left = Math.max(0, Math.floor(line.x));
    const right = Math.min(info.width, Math.ceil(line.x + line.width));
    const top = Math.max(0, Math.floor(line.y));
    const bottom = Math.min(info.height, Math.ceil(line.y + line.height));
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const index = (y * info.width + x) * info.channels;
        const key =
          (data[index] ?? 0) * 65536 + (data[index + 1] ?? 0) * 256 + (data[index + 2] ?? 0);
        let value = luminance.get(key);
        if (value === undefined) {
          value = relativeLuminance([
            (data[index] ?? 0) / 255,
            (data[index + 1] ?? 0) / 255,
            (data[index + 2] ?? 0) / 255,
            1,
          ]);
          luminance.set(key, value);
        }
        const ratio = (Math.max(value, text) + 0.05) / (Math.min(value, text) + 0.05);
        if (ratio < low) low = ratio;
      }
    }
  }
  return low;
}

for (const theme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    for (const { motion, intensity } of VARIANTS) {
      test(`ink-bleed keeps its text at ${CLAIM} to 1 on every pixel under it, ${theme}, ${size.width} wide, motion ${motion}, intensity ${intensity}`, async ({
        page,
      }) => {
        test.setTimeout(120_000);
        await page.setViewportSize(size);
        await page.emulateMedia({ reducedMotion: motion });
        const props = encodeURIComponent(JSON.stringify({ intensity }));
        await page.goto(`/vanilla/index.html?piece=motion/ink-bleed&theme=${theme}&props=${props}`);
        await page.locator('html[data-sb-ready]').waitFor({ state: 'attached' });
        // The harness sets the theme after the piece mounts, and the piece draws again for it.
        const pale = theme === 'dark' ? '' : ':not([data-sb-ink-pale])';
        await page
          .locator(
            `.sb-ink-bleed[data-sb-ink-ready]${theme === 'dark' ? '[data-sb-ink-pale]' : pale}`,
          )
          .waitFor({ state: 'attached' });
        await page.waitForTimeout(500);
        // The text color is read first, while the text still has it.
        const first = await measure(page);
        // The text goes, so the screenshot holds only what is under it, and so do the harness's
        // buttons, which sit over the piece.
        await page.addStyleTag({
          content: [
            '.sb-ink-bleed > :not(.sb-ink-bleed__wash):not(.sb-ink-bleed__veil),',
            '.sb-ink-bleed > :not(.sb-ink-bleed__wash):not(.sb-ink-bleed__veil) * {',
            '  color: transparent !important;',
            '}',
            '#sb-before, #sb-after { display: none; }',
          ].join('\n'),
        });
        const text = relativeLuminance(parse(first.text));
        const height = await page.evaluate(
          () => document.querySelector('.sb-ink-bleed')?.getBoundingClientRect().height ?? 0,
        );
        let low = Number.POSITIVE_INFINITY;
        let checked = 0;
        for (let step = 0; step <= STEPS; step++) {
          const progress = step / STEPS;
          await page.evaluate(
            (y) => window.scrollTo(0, y),
            first.top - size.height + progress * (size.height + height),
          );
          await page.evaluate(
            () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
          );
          const { lines } = await measure(page);
          const seen = lines.filter((line) => line.y + line.height > 0 && line.y < size.height);
          if (seen.length === 0) continue;
          checked += seen.length;
          const png = await page.screenshot();
          low = Math.min(low, await lowest(png, seen, text));
        }
        console.log(
          `ink-bleed ${theme} ${size.width} ${motion} ${intensity}: lowest ${low.toFixed(3)} over ${checked} lines`,
        );
        expect(checked).toBeGreaterThan(0);
        expect(low).toBeGreaterThanOrEqual(CLAIM);
      });
    }
  }
}
