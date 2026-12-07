import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';
import sharp from 'sharp';
// For the type of window.__sb, which the harness page defines.
import type { HostOptions } from '../harness/shared/harness.ts';
import {
  defaultProps,
  FRAMEWORKS,
  type Framework,
  loadPieces,
  type Piece,
  type PropValue,
} from '../lib/piece.ts';
import { instrument, type Snapshot } from './instrument.ts';
import { roleKeyFailures } from './keys.ts';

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

/** What a person can Tab to: a component's first one is its control. */
const CONTROL =
  'button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

/** The stage's markup with the values and states of its fields, which markup alone misses. */
const stageMarkup = (page: Page) =>
  page.evaluate(() => {
    const stage = document.querySelector('.harness-stage');
    const fields = [...(stage?.querySelectorAll('input, select, textarea') ?? [])].map((field) => {
      const input = field as HTMLInputElement;
      return `${input.value}|${input.checked}|${input.indeterminate}`;
    });
    return `${stage?.innerHTML ?? ''}\n${fields.join('\n')}`;
  });

interface Activity {
  /** Animation frames requested. */
  frames: number;
  /** Timer callbacks that ran. */
  timers: number;
  /** 2D canvas and WebGL drawing calls. */
  draws: number;
  /** Changes to elements, attributes and text. */
  mutations: number;
}

/** The work the page did during `ms` milliseconds in which nothing happened to it. */
async function activityDuring(page: Page, ms: number): Promise<Activity> {
  const before = await snapshot(page);
  await wait(page, ms);
  const after = await snapshot(page);
  return {
    frames: after.frameCalls - before.frameCalls,
    timers: after.timerCalls - before.timerCalls,
    draws: after.draws - before.draws,
    mutations: after.mutations - before.mutations,
  };
}

/** Whether the work in a quiet half second is more than a stray frame or callback. */
const busy = (activity: Activity) =>
  activity.frames > 3 || activity.timers > 2 || activity.draws > 2 || activity.mutations > 2;

/**
 * CSS and Web Animations inside the stage that are playing on the page's clock. Transitions are
 * left out because they end by themselves, and scroll-driven animations because they move only
 * when the page scrolls.
 */
const runningAnimations = (page: Page) =>
  page.evaluate(() => {
    const stage = document.querySelector('.harness-stage');
    if (!stage) return 0;
    return stage
      .getAnimations({ subtree: true })
      .filter(
        (animation) =>
          animation.playState === 'running' &&
          animation.timeline === document.timeline &&
          !('transitionProperty' in animation),
      ).length;
  });

/** Checks that nothing in the page moves: no frames, timers, drawing, changes or animations. */
async function expectStill(page: Page, where: string): Promise<void> {
  const activity = await activityDuring(page, 500);
  expect(activity.frames, `frames requested ${where}`).toBeLessThanOrEqual(1);
  expect(activity.timers, `timer callbacks ${where}`).toBeLessThanOrEqual(1);
  expect(activity.draws, `canvas or WebGL drawing ${where}`).toBe(0);
  expect(activity.mutations, `changes to the page ${where}`).toBe(0);
  expect(await runningAnimations(page), `animations playing ${where}`).toBe(0);
}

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

/**
 * A value for every prop that differs from its default, to prove props reach the piece. The
 * pictures leave out time and pause, which would stop a piece mid-frame.
 */
function changedProps(piece: Piece, everything = false): Record<string, PropValue> {
  const values: Record<string, PropValue> = {};
  for (const prop of piece.props) {
    if (!everything && (prop.name === 'time' || prop.name === 'paused')) continue;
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
        expect(after.timeouts, 'timeouts still waiting').toBe(before.timeouts);
        expect(after.pendingFrames, 'animation frames still requested').toBe(0);
        expect(after.liveContexts, 'WebGL contexts not released').toBe(0);
        expect(after.bodyChildren, 'elements left in the body').toBe(before.bodyChildren);
        const later = await activityDuring(page, 300);
        expect(later.frames, 'frames requested after unmount').toBe(0);
        expect(later.timers, 'timer callbacks after unmount').toBe(0);
        expect(later.draws, 'drawing after unmount').toBe(0);
        expect(errors).toEqual([]);
      });

      // These two run for every piece, whatever piece.json says, because the tests measure
      // whether a piece moves rather than trusting its "animated" flag.
      test(`${framework}: shows a still frame under reduced motion`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await open(page, framework, piece);
        await wait(page, 400);
        await expectStill(page, 'under reduced motion');
        const stage = page.locator('.harness-stage');
        const first = await stage.screenshot();
        await wait(page, 400);
        const second = await stage.screenshot();
        expect(await difference(first, second), 'the still frame changed').toBe(0);
        if (decorative) expect(await hasDetail(first), 'the still frame is blank').toBe(true);
      });

      test(`${framework}: moves only on screen in a visible tab, as piece.json says`, async ({
        page,
      }) => {
        await open(page, framework, piece);
        await wait(page, 300);
        const running = await activityDuring(page, 500);
        const animates = busy(running) || (await runningAnimations(page)) > 0;
        expect(
          animates,
          piece.animated
            ? 'piece.json says "animated": true, but the piece does not move by itself'
            : 'the piece moves by itself, so piece.json must say "animated": true',
        ).toBe(piece.animated);
        if (running.frames > 3) {
          const names = new Set(piece.props.map((prop) => prop.name));
          expect(
            ['seed', 'time', 'paused'].filter((name) => !names.has(name)),
            'a piece with a frame loop declares seed, time and paused',
          ).toEqual([]);
        }
        if (!animates) return;
        const usesGl = (await snapshot(page)).liveContexts > 0;

        await moveStage(page, '0 300vh');
        await wait(page, 300);
        await expectStill(page, 'off screen');
        if (usesGl) {
          await expect
            .poll(async () => (await snapshot(page)).liveContexts, { timeout: 4000 })
            .toBe(0);
        }
        await moveStage(page, '');
        await wait(page, 300);
        expect(busy(await activityDuring(page, 400)) || (await runningAnimations(page)) > 0).toBe(
          true,
        );
        if (usesGl) {
          await expect
            .poll(async () => (await snapshot(page)).liveContexts, { timeout: 4000 })
            .toBe(1);
        }

        await setHidden(page, true);
        await wait(page, 300);
        await expectStill(page, 'in a hidden tab');
        await setHidden(page, false);
        await wait(page, 300);
        expect(busy(await activityDuring(page, 400)) || (await runningAnimations(page)) > 0).toBe(
          true,
        );
      });

      if (piece.stage === 'page') {
        test(`${framework}: follows the scroll the same way with and without scroll-driven animations`, async ({
          page,
        }) => {
          // Viewport pictures and animation progress at two scroll positions; the harness's
          // scrollFallback makes CSS.supports deny scroll timelines, so the piece uses its script.
          const visit = async (params: Params) => {
            await open(page, framework, piece, params);
            const pictures: Buffer[] = [];
            const progress: string[] = [];
            for (const share of [0.3, 0.9]) {
              await page.evaluate((y) => window.scrollTo(0, y * innerHeight), share);
              await wait(page, 250);
              pictures.push(await page.screenshot());
              progress.push(
                await page.evaluate(() =>
                  (document.querySelector('.harness-stage')?.getAnimations({ subtree: true }) ?? [])
                    .map((animation) => animation.effect?.getComputedTiming().progress?.toFixed(3))
                    .join(' '),
                ),
              );
            }
            return { pictures, progress };
          };
          const native = await visit({});
          const fallback = await visit({ scrollFallback: 1 });
          for (const [index, picture] of native.pictures.entries()) {
            expect(
              await difference(picture, fallback.pictures[index] as Buffer),
              `the scripted fallback draws what scroll-driven animations draw (position ${index + 1})`,
            ).toBeLessThan(0.002);
          }
          if (piece.template === 'scroll') {
            expect(native.progress[0], 'the animations follow the scroll').not.toBe(
              native.progress[1],
            );
            expect(fallback.progress[0], 'the fallback follows the scroll').not.toBe(
              fallback.progress[1],
            );
          }
        });
      }

      test(`${framework}: passes every prop to the piece`, async ({ page }) => {
        await open(page, framework, piece);
        const changed = changedProps(piece, true);
        const update = (props: Record<string, PropValue>) =>
          page.evaluate(async (values) => {
            await window.__sb?.update(values);
          }, props);
        const latest = async () => {
          const calls = await page.evaluate(() =>
            (
              window as unknown as { __sbResolved(): Array<Record<string, unknown>> }
            ).__sbResolved(),
          );
          const names = piece.props.map((prop) => prop.name);
          return calls.findLast((call) => names.some((name) => name in call));
        };
        const markup = () => stageMarkup(page);
        const picture = () => page.locator('.harness-stage').screenshot();

        await update(changed);
        const after = await latest();
        // A core that resolves its options with withDefaults shows exactly what arrived.
        const viaCore = new Set(
          piece.props.map((prop) => prop.name).filter((name) => after && name in after),
        );
        for (const name of viaCore) {
          expect(after?.[name], `${name} does not reach the core`).toEqual(changed[name]);
        }
        if (viaCore.size > 0) {
          await update({});
          const reset = await latest();
          for (const name of viaCore) {
            const prop = piece.props.find((candidate) => candidate.name === name);
            expect(reset?.[name] ?? null, `${name} does not go back to its default`).toEqual(
              prop?.default ?? null,
            );
          }
        }

        // Any other prop has to change the markup or the picture on its own.
        const rest = piece.props.filter((prop) => !viaCore.has(prop.name));
        for (const prop of rest) {
          await update({});
          const plainMarkup = await markup();
          const plainPicture = await picture();
          await update({ [prop.name]: changed[prop.name] as PropValue });
          const changedMarkup = await markup();
          const reached =
            changedMarkup !== plainMarkup || (await difference(plainPicture, await picture())) > 0;
          expect(reached, `${prop.name} changes nothing in ${framework}`).toBe(true);
        }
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
        test(`${framework}: a click handler that calls preventDefault stops the component and its form`, async ({
          page,
        }) => {
          await open(page, framework, piece, { idle: 1 });
          const remount = (host: HostOptions) =>
            page.evaluate(
              async ({ id, host }) => {
                await window.__sb?.mount(id, undefined, undefined, host);
              },
              { id: piece.id, host },
            );
          const outcome = async (host: HostOptions) => {
            await remount(host);
            const before = await stageMarkup(page);
            const target = page.locator(`.harness-stage :is(${CONTROL})`).first();
            const pressable = await target.evaluate((element) =>
              element.matches(
                'button, input[type="checkbox"], input[type="radio"], [role="button"], [role="switch"], [role="checkbox"], [role="radio"], [role="tab"], [role="option"], [role="menuitem"]',
              ),
            );
            await target.click();
            await wait(page, 150);
            return {
              pressable,
              events: await page.evaluate(() => window.__sb?.events.length ?? 0),
              submissions: await page.evaluate(() => window.__sb?.submissions.length ?? 0),
              changed: (await stageMarkup(page)) !== before,
            };
          };
          const plain = await outcome({ form: true });
          if (plain.pressable) {
            expect(
              plain.events > 0 || plain.submissions > 0 || plain.changed,
              'a click with no handler does something, so the test below means something',
            ).toBe(true);
          }
          const canceled = await outcome({ form: true, cancelClick: true });
          expect(canceled, 'after preventDefault in a click handler').toEqual({
            pressable: plain.pressable,
            events: 0,
            submissions: 0,
            changed: false,
          });
        });

        test(`${framework}: puts the page's attributes on its control and its class around it`, async ({
          page,
        }) => {
          await open(page, framework, piece, { idle: 1 });
          const attributes = {
            id: 'sb-test-control',
            title: 'Set by the page',
            'data-test-user': 'yes',
            'aria-describedby': 'sb-after',
          };
          await page.evaluate(
            async ({ id, host }) => {
              await window.__sb?.mount(id, undefined, undefined, host);
            },
            { id: piece.id, host: { attributes, className: 'sb-test-user' } },
          );
          const found = await page.evaluate(
            ({ names, control }) => {
              const stage = document.querySelector('.harness-stage');
              const element = stage?.querySelector(control);
              return {
                attributes: Object.fromEntries(
                  names.map((name) => [name, element?.getAttribute(name) ?? null]),
                ),
                classAround: Boolean(element?.closest('.sb-test-user')),
                copies: stage?.querySelectorAll('[data-test-user]').length ?? 0,
              };
            },
            { names: Object.keys(attributes), control: CONTROL },
          );
          expect(found.attributes, 'attributes on the control').toEqual(attributes);
          expect(found.classAround, 'the class is on the control or an element around it').toBe(
            true,
          );
          expect(found.copies, 'attributes are moved, not copied').toBe(1);
        });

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
          expect(
            await roleKeyFailures(page),
            'every element answers the keys its role calls for',
          ).toEqual([]);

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
                // A custom element or an Angular component answers a click one task later.
                await expect
                  .poll(() => page.evaluate(() => window.__sb?.events ?? []), {
                    message: step.name,
                  })
                  .toContainEqual({ name: expectation.event, detail: expectation.detail });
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
