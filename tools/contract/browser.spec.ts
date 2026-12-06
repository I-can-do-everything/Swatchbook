import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';
import sharp from 'sharp';
// For the type of window.__sb, which the harness page defines.
import type {} from '../harness/shared/harness.ts';
import {
  defaultProps,
  FRAMEWORKS,
  type Framework,
  loadPieces,
  type Piece,
  type PropValue,
} from '../lib/piece.ts';
import { instrument, type Snapshot } from './instrument.ts';

const pieces = loadPieces();

// Chrome's software renderer logs these about readback speed; they are not page errors.
const NOISE = /GL Driver Message|GPU stall|WebGL-/;

const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      page.on('console', (message) => {
        if (message.type() === 'error' && !NOISE.test(message.text())) errors.push(message.text());
      });
      await page.addInitScript(instrument);
      await use(errors);
      expect(errors, 'the page logged errors').toEqual([]);
    },
    { auto: true },
  ],
});

// Listeners a framework adds once for the whole page, the first time it renders anything.
// They belong to the framework, so the leak check ignores them.
const FRAMEWORK_LISTENERS: Record<Framework, string[]> = {
  react: ['document:selectionchange'],
  vue: [],
  svelte: [],
  angular: [],
  vanilla: [],
};

type Params = Record<string, string | number | undefined>;

function address(framework: Framework, piece: Piece, params: Params = {}): string {
  const search = new URLSearchParams({ piece: piece.id });
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, String(value));
  }
  return `/${framework}/index.html?${search}`;
}

async function open(page: Page, framework: Framework, piece: Piece, params: Params = {}) {
  await page.goto(address(framework, piece, params));
  await page.locator('html[data-sb-ready]').waitFor({ state: 'attached' });
}

const snapshot = (page: Page) =>
  page.evaluate(() => (window as unknown as { __sbSnapshot(): Snapshot }).__sbSnapshot());

const wait = (page: Page, ms: number) => page.waitForTimeout(ms);

/** Animation frames requested during `ms` milliseconds. */
async function framesDuring(page: Page, ms: number): Promise<number> {
  const before = (await snapshot(page)).frameCalls;
  await wait(page, ms);
  return (await snapshot(page)).frameCalls - before;
}

/** Infinite CSS or Web Animations inside the stage that are still playing. */
const runningAnimations = (page: Page) =>
  page.evaluate(() => {
    const stage = document.querySelector('.harness-stage');
    if (!stage) return 0;
    return stage
      .getAnimations({ subtree: true })
      .filter(
        (animation) =>
          animation.playState === 'running' &&
          animation.effect?.getTiming().iterations === Number.POSITIVE_INFINITY,
      ).length;
  });

const moveStage = (page: Page, translate: string) =>
  page.evaluate((value) => {
    const stage = document.querySelector<HTMLElement>('.harness-stage');
    if (stage) stage.style.translate = value;
  }, translate);

const setHidden = (page: Page, hidden: boolean) =>
  page.evaluate((value) => {
    (window as unknown as { __sbSetHidden(hidden: boolean): void }).__sbSetHidden(value);
  }, hidden);

async function pixels(png: Buffer) {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  return { data, info };
}

/** Share of pixels whose color differs by more than a small rounding tolerance. */
async function difference(a: Buffer, b: Buffer): Promise<number> {
  const [first, second] = await Promise.all([pixels(a), pixels(b)]);
  if (first.info.width !== second.info.width || first.info.height !== second.info.height) return 1;
  let different = 0;
  const channels = first.info.channels;
  for (let index = 0; index < first.data.length; index += channels) {
    for (let channel = 0; channel < 3; channel++) {
      const delta = Math.abs(
        (first.data[index + channel] ?? 0) - (second.data[index + channel] ?? 0),
      );
      if (delta > 10) {
        different++;
        break;
      }
    }
  }
  return different / (first.data.length / channels);
}

/** Whether an image has some detail rather than one flat color. */
async function hasDetail(png: Buffer): Promise<boolean> {
  const stats = await sharp(png).stats();
  return stats.channels.slice(0, 3).some((channel) => channel.stdev > 2);
}

/** A value for every prop that differs from its default, to prove props reach the piece. */
function changedProps(piece: Piece): Record<string, PropValue> {
  const values: Record<string, PropValue> = {};
  for (const prop of piece.props) {
    if (prop.name === 'time' || prop.name === 'paused') continue;
    if (prop.type === 'boolean') values[prop.name] = true;
    else if (prop.type === 'enum') {
      values[prop.name] = prop.options?.find((option) => option !== prop.default) ?? '';
    } else if (prop.type === 'string') values[prop.name] = 'Swatchbook';
    else {
      const min = prop.min ?? 0;
      const max = prop.max ?? (Number(prop.default ?? 0) + 1) * 2;
      const step = prop.step ?? 0.01;
      let value = Math.round((min + (max - min) * 0.73) / step) * step;
      if (value === prop.default) value = Math.min(max, value + step);
      values[prop.name] = Number(value.toFixed(6));
    }
  }
  return values;
}

function screenshotParams(piece: Piece): Params {
  return {
    seed: piece.screenshot?.seed,
    time: piece.screenshot?.time,
    bare: 1,
  };
}

for (const piece of pieces) {
  const decorative = piece.accessibility.role === 'decorative';
  const usesGl = piece.template === 'shader';

  test.describe(piece.id, () => {
    for (const framework of FRAMEWORKS) {
      test(`${framework}: cleans up completely after fifty mounts`, async ({ page, errors }) => {
        await open(page, framework, piece, { idle: 1 });
        const before = await snapshot(page);
        await page.evaluate(async (id) => {
          const api = window.__sb;
          if (!api) throw new Error('The harness did not start.');
          await api.mount(id);
        }, piece.id);
        await wait(page, 200);
        const mounted = await snapshot(page);
        expect(mounted.liveContexts, 'a piece holds at most one WebGL context').toBeLessThanOrEqual(
          1,
        );
        await page.evaluate(async (id) => {
          const api = window.__sb;
          if (!api) return;
          await api.unmount();
          for (let cycle = 0; cycle < 50; cycle++) {
            await api.mount(id);
            // Long enough for observers to report and the first frame to be requested.
            await new Promise((resolve) => setTimeout(resolve, 20));
            await api.unmount();
          }
        }, piece.id);
        await wait(page, 200);
        const after = await snapshot(page);
        const owned = FRAMEWORK_LISTENERS[framework];
        expect(
          after.listenerDetail.filter((listener) => !owned.includes(listener)),
          'event listeners left behind',
        ).toEqual(before.listenerDetail);
        expect(after.observed, 'observers still watching').toBe(before.observed);
        expect(after.intervals, 'intervals still running').toBe(before.intervals);
        expect(after.pendingFrames, 'animation frames still requested').toBe(0);
        expect(after.liveContexts, 'WebGL contexts not released').toBe(0);
        expect(after.bodyChildren, 'elements left in the body').toBe(before.bodyChildren);
        expect(await framesDuring(page, 300), 'frames requested after unmount').toBe(0);
        expect(errors).toEqual([]);
      });

      test.describe(() => {
        test.skip(!piece.animated, 'not animated');

        test(`${framework}: shows a still frame under reduced motion`, async ({ page }) => {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await open(page, framework, piece);
          await wait(page, 400);
          expect(await framesDuring(page, 600), 'frames requested under reduced motion').toBe(0);
          expect(await runningAnimations(page), 'infinite animations under reduced motion').toBe(0);
          const stage = page.locator('.harness-stage');
          const first = await stage.screenshot();
          await wait(page, 400);
          const second = await stage.screenshot();
          expect(await difference(first, second), 'the still frame changed').toBe(0);
          if (decorative) expect(await hasDetail(first), 'the still frame is blank').toBe(true);
        });

        test(`${framework}: pauses off screen and in a hidden tab`, async ({ page }) => {
          await open(page, framework, piece);
          await wait(page, 300);
          const usesFrames = (await framesDuring(page, 400)) > 3;
          const usesCss = (await runningAnimations(page)) > 0;
          expect(usesFrames || usesCss, 'an animated piece should animate').toBe(true);

          await moveStage(page, '0 300vh');
          await wait(page, 300);
          expect(await framesDuring(page, 500), 'frames requested off screen').toBeLessThanOrEqual(
            1,
          );
          expect(await runningAnimations(page), 'animations playing off screen').toBe(0);
          if (usesGl) {
            await expect
              .poll(async () => (await snapshot(page)).liveContexts, { timeout: 4000 })
              .toBe(0);
          }
          await moveStage(page, '');
          await wait(page, 400);
          if (usesFrames) expect(await framesDuring(page, 400)).toBeGreaterThan(3);
          if (usesGl) {
            await expect
              .poll(async () => (await snapshot(page)).liveContexts, { timeout: 4000 })
              .toBe(1);
          }

          await setHidden(page, true);
          await wait(page, 300);
          expect(
            await framesDuring(page, 500),
            'frames requested in a hidden tab',
          ).toBeLessThanOrEqual(1);
          expect(await runningAnimations(page), 'animations playing in a hidden tab').toBe(0);
          await setHidden(page, false);
          await wait(page, 300);
          if (usesFrames) expect(await framesDuring(page, 400)).toBeGreaterThan(3);
        });
      });

      test(`${framework}: works with touch`, async ({ browser }) => {
        const context = await browser.newContext({ hasTouch: true });
        const page = await context.newPage();
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(String(error)));
        await open(page, framework, piece);
        const box = await page.locator('.harness-stage').boundingBox();
        if (box) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
        await wait(page, 200);
        expect(errors).toEqual([]);
        await context.close();
      });

      test(`${framework}: passes axe in both themes and right to left`, async ({ page }) => {
        for (const params of [
          { theme: 'light' },
          { theme: 'dark' },
          { theme: 'light', dir: 'rtl' },
        ]) {
          await open(page, framework, piece, { ...params, ...(piece.animated ? { time: 1 } : {}) });
          const results = await new AxeBuilder({ page })
            .include('.harness-stage')
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
            .analyze();
          expect(
            results.violations.map((violation) => `${violation.id}: ${violation.help}`),
            JSON.stringify(params),
          ).toEqual([]);
        }
      });

      if (decorative) {
        test(`${framework}: stays out of the way of assistive technology`, async ({ page }) => {
          await open(page, framework, piece);
          const exposed = await page.evaluate(() => {
            const stage = document.querySelector('.harness-stage');
            return [...(stage?.querySelectorAll('canvas, svg, img, video') ?? [])]
              .filter((element) => !element.closest('[aria-hidden="true"]'))
              .map((element) => element.tagName.toLowerCase());
          });
          expect(exposed, 'drawn elements must be aria-hidden').toEqual([]);
          await page.locator('#sb-before').focus();
          await page.keyboard.press('Tab');
          const children = piece.example?.children ?? '';
          if (!/<(a|button|input|select|textarea)\b|tabindex/i.test(children)) {
            await expect(
              page.locator('#sb-after'),
              'a decorative piece takes no focus',
            ).toBeFocused();
          }
        });
      } else {
        test(`${framework}: works with a keyboard`, async ({ page }) => {
          await open(page, framework, piece);
          await page.locator('#sb-before').focus();
          await page.keyboard.press('Tab');
          const inside = () =>
            page.evaluate(() => Boolean(document.activeElement?.closest('.harness-stage')));
          expect(await inside(), 'Tab moves into the component').toBe(true);
          const ring = await page.evaluate(() => {
            const style = getComputedStyle(document.activeElement as Element);
            return (
              (style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) >= 1) ||
              style.boxShadow !== 'none'
            );
          });
          expect(ring, 'the focused element shows a focus indicator').toBe(true);
          let escaped = false;
          for (let press = 0; press < 20 && !escaped; press++) {
            await page.keyboard.press('Tab');
            escaped = await page.evaluate(() => document.activeElement?.id === 'sb-after');
          }
          expect(escaped, 'Tab leaves the component').toBe(true);
          let back = false;
          for (let press = 0; press < 20 && !back; press++) {
            await page.keyboard.press('Shift+Tab');
            back = await inside();
          }
          expect(back, 'Shift+Tab moves back into the component').toBe(true);

          await open(page, framework, piece);
          for (const step of piece.accessibility.keyboard ?? []) {
            await page.evaluate(() => {
              if (window.__sb) window.__sb.events.length = 0;
            });
            if (step.focus) await page.locator(`.harness-stage ${step.focus}`).first().focus();
            for (const key of step.keys) await page.keyboard.press(key);
            for (const expectation of step.expect) {
              if (expectation.focused) {
                await expect(
                  page.locator(`.harness-stage ${expectation.focused}`).first(),
                  step.name,
                ).toBeFocused();
              }
              if (expectation.selector && expectation.attribute) {
                const target = page.locator(`.harness-stage ${expectation.selector}`).first();
                if (expectation.equals === null) {
                  await expect(target, step.name).not.toHaveAttribute(expectation.attribute);
                } else {
                  await expect(target, step.name).toHaveAttribute(
                    expectation.attribute,
                    expectation.equals ?? '',
                  );
                }
              }
              if (expectation.event) {
                const events = await page.evaluate(() => window.__sb?.events ?? []);
                expect(events, step.name).toContainEqual({
                  name: expectation.event,
                  detail: expectation.detail,
                });
              }
            }
          }
        });
      }
    }

    test('looks the same in every framework, and props and themes reach it', async ({ page }) => {
      test.setTimeout(60_000);
      const props = changedProps(piece);
      const params = { ...screenshotParams(piece), props: JSON.stringify(props) };
      const shots = new Map<Framework, Buffer>();
      for (const framework of FRAMEWORKS) {
        await open(page, framework, piece, params);
        await wait(page, 400);
        shots.set(framework, await page.locator('.harness-stage').screenshot());
      }
      const reference = shots.get('react') as Buffer;
      for (const framework of FRAMEWORKS) {
        const share = await difference(reference, shots.get(framework) as Buffer);
        expect(share, `${framework} differs from React`).toBeLessThan(0.002);
      }

      const tunable = Object.keys(props).filter((name) => name !== 'seed');
      if (decorative && tunable.length > 0) {
        await open(page, 'vanilla', piece, {
          ...screenshotParams(piece),
          props: JSON.stringify({ ...defaultProps(piece), seed: props.seed }),
        });
        await wait(page, 400);
        const defaults = await page.locator('.harness-stage').screenshot();
        expect(await difference(reference, defaults), 'props change nothing').toBeGreaterThan(0);
      }

      await open(page, 'vanilla', piece, { ...params, theme: 'dark' });
      await wait(page, 400);
      const dark = await page.locator('.harness-stage').screenshot();
      expect(await difference(reference, dark), 'the dark theme looks the same').toBeGreaterThan(
        0.01,
      );
    });
  });
}
