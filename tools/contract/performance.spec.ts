import { expect, test } from '@playwright/test';
import { loadPieces } from '../lib/piece.ts';
import { measureTasks, TASK_BUDGET_MS } from '../perf/measure.ts';

/**
 * Pieces known to break the budget today, each with the reason. Playwright expects their check
 * to fail, so a fix makes it report "expected to fail, but passed" until the entry is removed:
 * an entry can never hide a piece that has since gone over again.
 */
const KNOWN_OVER_BUDGET: Record<string, string> = {
  'heroes/diorama':
    'Diorama draws all five paper sheets in one task at mount and again on every resize, about 200 ms at a pixel ratio of 2. Its fixer removes this entry.',
};

// Noise on a shared machine only ever adds time, so a piece gets three tries to come in under.
const ATTEMPTS = 3;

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
