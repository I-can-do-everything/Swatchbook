import { expect, test } from '@playwright/test';
import { loadPieces } from '../lib/piece.ts';
import { measureTasks, TASK_BUDGET_MS } from '../perf/measure.ts';

/**
 * Pieces known to break the budget today, each with the reason. Playwright expects their check
 * to fail, so a fix makes it report "expected to fail, but passed" until the entry is removed:
 * an entry can never hide a piece that has since gone over again.
 */
const KNOWN_OVER_BUDGET: Record<string, string> = {};

// Noise on a shared machine only ever adds time, so a piece gets three tries to come in under.
const ATTEMPTS = 3;

/**
 * Runs in the page before the harness: when the harness publishes its API, mount is wrapped so
 * it first spins for 80 ms, as a piece would that did 80 ms of its own JavaScript at mount.
 */
function blockMountFor80Ms(): void {
  let api: { mount(id: string): unknown } | undefined;
  Object.defineProperty(window, '__sb', {
    configurable: true,
    get: () => api,
    set(value: { mount(id: string): unknown }) {
      const mount = value.mount.bind(value);
      api = Object.assign(value, {
        mount(id: string) {
          const started = performance.now();
          while (performance.now() - started < 80) {
            // Spinning is the point: this is the work the check must catch.
          }
          return mount(id);
        },
      });
    },
  });
}

const [sample] = loadPieces();
if (sample) {
  test(`catches 80 ms of JavaScript in one task at mount, the same way it measures every piece`, async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    // The thread can lose the processor while it spins, which only lowers the figure, so the
    // highest of three tries is the one that counts.
    let mount = 0;
    for (let attempt = 0; attempt < ATTEMPTS && mount <= TASK_BUDGET_MS; attempt++) {
      const result = await measureTasks(browser, baseURL ?? '', sample, {
        throttle: 1,
        initScript: blockMountFor80Ms,
      });
      mount = Math.max(mount, result.mount.ownMs);
    }
    expect(mount, 'own work in the longest task at mount, in ms').toBeGreaterThan(TASK_BUDGET_MS);
  });
}

for (const piece of loadPieces()) {
  test.describe(piece.id, () => {
    test(`keeps the main thread's own work under ${TASK_BUDGET_MS} ms in every task at mount and resize`, async ({
      browser,
      baseURL,
    }) => {
      const known = KNOWN_OVER_BUDGET[piece.id];
      test.fail(known !== undefined, known);
      test.setTimeout(120_000);
      let mount = Number.POSITIVE_INFINITY;
      let resize = Number.POSITIVE_INFINITY;
      for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
        const result = await measureTasks(browser, baseURL ?? '', piece, { throttle: 1 });
        mount = Math.min(mount, result.mount.ownMs);
        resize = Math.min(resize, result.resize.ownMs);
        if (mount <= TASK_BUDGET_MS && resize <= TASK_BUDGET_MS) break;
      }
      expect(mount, 'own work in the longest task at mount, in ms').toBeLessThanOrEqual(
        TASK_BUDGET_MS,
      );
      expect(resize, 'own work in the longest task at a resize, in ms').toBeLessThanOrEqual(
        TASK_BUDGET_MS,
      );
    });
  });
}
