import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { formatText } from '../lib/format.ts';
import { loadPieces, type MainThreadRecord, ROOT } from '../lib/piece.ts';
import { HARNESS_DIST, serveHarnesses } from '../lib/serve.ts';
import {
  BROWSER_ARGS,
  describeEnvironment,
  type FrameResult,
  METHOD,
  measureFrames,
  measureTasks,
  type PhaseResult,
  SLOW_CPU,
  TASK_BUDGET_MS,
} from './measure.ts';
import { withMainThread } from './record.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { write: { type: 'boolean' } },
});
const pieces = loadPieces().filter(
  (piece) =>
    positionals.length === 0 || positionals.includes(piece.id) || positionals.includes(piece.slug),
);
if (pieces.length === 0) {
  console.log(
    positionals.length ? `No piece matches ${positionals.join(', ')}.` : 'There are no pieces yet.',
  );
  process.exit(positionals.length ? 1 : 0);
}
if (!existsSync(path.join(ROOT, HARNESS_DIST.vanilla ?? '', 'index.html'))) {
  console.error('Build the harness apps first: npm run harness:build');
  process.exit(1);
}

const DRIVERS: Record<FrameResult['driver'], string> = {
  pointer: 'dragged over by a pointer',
  scroll: 'scrolled through',
  press: 'pressed every 400 ms',
};

function describe(name: string, result: PhaseResult): string {
  const named = [
    result.commitMs > 0 ? `${result.commitMs} ms in the commit` : '',
    result.gpuMs > 0 ? `${result.gpuMs} ms on the GPU process` : '',
  ].filter(Boolean);
  const waiting =
    result.waitMs > 0
      ? `; it lasted ${result.totalMs} ms, ${result.waitMs} ms of it waiting${named.length ? ` (${named.join(' and ')})` : ''}`
      : '';
  const verdict = result.ownMs > TASK_BUDGET_MS ? `, over the ${TASK_BUDGET_MS} ms budget` : '';
  return `${name}: longest task ${result.ownMs} ms of own work (${result.scriptMs} ms of it JavaScript)${waiting}${verdict}`;
}

const server = await serveHarnesses(0);
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const executablePath = process.env.PW_CHROMIUM_PATH;
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  args: BROWSER_ARGS,
});
let over = 0;
try {
  const environment = await describeEnvironment(browser, base);
  console.log(environment);
  for (const piece of pieces) {
    const full = await measureTasks(browser, base, piece, { throttle: 1 });
    const slow = await measureTasks(browser, base, piece, { throttle: SLOW_CPU });
    const frame = await measureFrames(browser, base, piece, { throttle: SLOW_CPU });
    if (full.mount.ownMs > TASK_BUDGET_MS || full.resize.ownMs > TASK_BUDGET_MS) over++;
    console.log(
      [
        '',
        piece.id,
        `  frames (${DRIVERS[frame.driver]}, CPU slowed ${SLOW_CPU} times): median ${frame.medianMs} ms, 95th percentile ${frame.p95Ms} ms, over ${frame.frames} frames`,
        `  ${describe('mount', full.mount)}`,
        `  ${describe('resize', full.resize)}`,
        `  ${describe(`mount, CPU slowed ${SLOW_CPU} times`, slow.mount)}`,
        `  ${describe(`resize, CPU slowed ${SLOW_CPU} times`, slow.resize)}`,
      ].join('\n'),
    );
    if (values.write) {
      const record: MainThreadRecord = {
        method: METHOD,
        environment,
        measured: new Date().toISOString().slice(0, 10),
        values: {
          driver: frame.driver,
          frames: frame.frames,
          frameMedianMs: frame.medianMs,
          frameP95Ms: frame.p95Ms,
          mountTaskMs: full.mount.ownMs,
          resizeTaskMs: full.resize.ownMs,
          mountTaskSlowCpuMs: slow.mount.ownMs,
          resizeTaskSlowCpuMs: slow.resize.ownMs,
        },
      };
      const file = path.join(piece.dir, 'piece.json');
      writeFileSync(file, formatText(file, withMainThread(readFileSync(file, 'utf8'), record)));
    }
  }
} finally {
  await browser.close();
  server.close();
}
if (over > 0) {
  console.log(
    `\n${over} ${over === 1 ? 'piece has' : 'pieces have'} a task over ${TASK_BUDGET_MS} ms at mount or resize at full CPU speed, which the contract tests reject.`,
  );
}
