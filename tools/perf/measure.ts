import os from 'node:os';
import type { Browser, Page } from 'playwright';
import type { Piece } from '../lib/piece.ts';
import {
  frameCosts,
  frameStarts,
  longestTask,
  mainThreadTasks,
  percentile,
  stamp,
  type Task,
  TRACE_CATEGORIES,
  type TraceEvent,
} from './trace.ts';

/** The contract's limit on the piece's own work in one main-thread task at mount or resize. */
export const TASK_BUDGET_MS = 50;

/** The laptop the plan budgets for: 1440 by 900 CSS pixels at a pixel ratio of 2. */
export const VIEWPORT = { width: 1440, height: 900 };
export const PIXEL_RATIO = 2;
/** The size the window changes to for the resize measurement. */
export const RESIZED = { width: 1180, height: 820 };
/** How much the frame measurement slows the CPU, to stand in for a mid-range phone. */
export const SLOW_CPU = 4;

/** Chromium flags for software WebGL, the same as the contract tests and screenshots use. */
export const BROWSER_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

export type Driver = 'pointer' | 'scroll' | 'press';

export interface PhaseResult {
  /** The piece's own work in its longest main-thread task, in milliseconds. */
  ownMs: number;
  /** That task's whole length, waiting included. */
  totalMs: number;
  /** Of that task: own JavaScript, all waiting, and the waits in the commit and on the GPU. */
  scriptMs: number;
  waitMs: number;
  commitMs: number;
  gpuMs: number;
}

export interface TaskResult {
  mount: PhaseResult;
  resize: PhaseResult;
}

export interface FrameResult {
  driver: Driver;
  frames: number;
  medianMs: number;
  p95Ms: number;
}

/** How the frame measurement drives a piece: by scrolling, pressing, or moving a pointer. */
export function driverFor(piece: Piece): Driver {
  if (piece.stage === 'page') return 'scroll';
  if (piece.accessibility.role === 'interactive') return 'press';
  return 'pointer';
}

// Runs in the page: records when the last long task ended, so a phase can end once it is quiet.
function watchLongTasks(): void {
  const state = { last: 0 };
  (window as unknown as { __sbLongTasks: typeof state }).__sbLongTasks = state;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      state.last = Math.max(state.last, entry.startTime + entry.duration);
    }
  }).observe({ type: 'longtask', buffered: true });
}

/** Waits until no long task has run for `quietMs`, or `limitMs` passes. */
async function settle(page: Page, quietMs: number, limitMs: number): Promise<void> {
  const started = Date.now();
  await page.waitForTimeout(quietMs);
  // An animated WebGL piece can keep producing long tasks here, because software GL makes every
  // frame's commit long; the limit ends the phase for those.
  while (Date.now() - started < limitMs) {
    const quiet = await page.evaluate(
      (ms) =>
        performance.now() -
          (window as unknown as { __sbLongTasks: { last: number } }).__sbLongTasks.last >
        ms,
      quietMs,
    );
    if (quiet) return;
    await page.waitForTimeout(200);
  }
}

async function traced(
  browser: Browser,
  page: Page,
  action: () => Promise<void>,
): Promise<TraceEvent[]> {
  await browser.startTracing(page, { categories: TRACE_CATEGORIES });
  let buffer: Buffer;
  try {
    await action();
  } finally {
    // A failed action still has to stop the trace, or the next one cannot start.
    buffer = await browser.stopTracing();
  }
  return (JSON.parse(buffer.toString()) as { traceEvents: TraceEvent[] }).traceEvents;
}

const round = (value: number) => Math.round(value * 10) / 10;

function phase(task: Task | undefined): PhaseResult {
  return {
    ownMs: round(task?.ownMs ?? 0),
    totalMs: round(task?.totalMs ?? 0),
    scriptMs: round(task?.scriptMs ?? 0),
    waitMs: round(task?.waitMs ?? 0),
    commitMs: round(task?.commitMs ?? 0),
    gpuMs: round(task?.gpuMs ?? 0),
  };
}

/** The trace between the page's `sb:start` and `sb:end` time stamps. */
function windowOf(events: TraceEvent[]) {
  return {
    start: stamp(events, 'sb:start') ?? Number.NEGATIVE_INFINITY,
    end: stamp(events, 'sb:end') ?? Number.POSITIVE_INFINITY,
  };
}

function longestIn(events: TraceEvent[]): Task | undefined {
  return longestTask(mainThreadTasks(events), windowOf(events));
}

function address(base: string, piece: Piece, params: Record<string, string>): string {
  const search = new URLSearchParams({ piece: piece.id, bare: '1', ...params });
  return `${base}/vanilla/index.html?${search}`;
}

async function slowDown(page: Page, rate: number): Promise<void> {
  if (rate === 1) return;
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate });
}

export interface TaskOptions {
  /** CPU slowdown: 1 measures at the machine's own speed. */
  throttle: number;
  /** How long the page must go without a long task before a phase ends. */
  quietMs?: number;
  /** The longest a phase may take. */
  limitMs?: number;
  /** A script to run in the page before the harness, as the contract's self-check does. */
  initScript?: () => void;
}

/**
 * The longest main-thread task at mount, from the mount call until the page is quiet, and at a
 * resize of the window after that. It uses the plain HTML version, so no framework's own work
 * is counted against the piece.
 */
export async function measureTasks(
  browser: Browser,
  base: string,
  piece: Piece,
  options: TaskOptions,
): Promise<TaskResult> {
  const quietMs = options.quietMs ?? 1000;
  const limitMs = options.limitMs ?? 3000 * options.throttle;
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: PIXEL_RATIO,
  });
  try {
    const page = await context.newPage();
    await page.addInitScript(watchLongTasks);
    if (options.initScript) await page.addInitScript(options.initScript);
    await page.goto(address(base, piece, { idle: '1' }));
    await page.locator('html[data-sb-ready]').waitFor({ state: 'attached' });
    await slowDown(page, options.throttle);
    const mount = await traced(browser, page, async () => {
      await page.evaluate(async (id) => {
        console.timeStamp('sb:start');
        await window.__sb?.mount(id);
      }, piece.id);
      await settle(page, quietMs, limitMs);
      await page.evaluate(() => console.timeStamp('sb:end'));
    });
    const resize = await traced(browser, page, async () => {
      await page.evaluate(() => console.timeStamp('sb:start'));
      await page.setViewportSize(RESIZED);
      await settle(page, quietMs, limitMs);
      await page.evaluate(() => console.timeStamp('sb:end'));
    });
    return { mount: phase(longestIn(mount)), resize: phase(longestIn(resize)) };
  } finally {
    await context.close();
  }
}

async function drive(page: Page, driver: Driver, until: number): Promise<void> {
  if (driver === 'scroll') {
    // Down until the piece has passed through the viewport, then back up, and again.
    let direction = 1;
    while (Date.now() < until) {
      for (let step = 0; step < 10; step++) {
        const y = await page.evaluate(() => scrollY);
        if (y > VIEWPORT.height * 2.2) direction = -1;
        if (y <= 0) direction = 1;
        await page.mouse.wheel(0, 40 * direction);
        await page.waitForTimeout(16);
      }
    }
    return;
  }
  if (driver === 'press') {
    const target = page
      .locator('.harness-stage')
      .locator('button, input, select, textarea, a[href], [tabindex]')
      .first();
    while (Date.now() < until) {
      await target.click();
      await page.waitForTimeout(400);
    }
    return;
  }
  const stage = await page.locator('.harness-stage').boundingBox();
  if (!stage) throw new Error('The harness stage is not on the page.');
  const width = Math.min(stage.width, VIEWPORT.width);
  const height = Math.min(stage.height, VIEWPORT.height);
  const cx = stage.x + width / 2;
  const cy = stage.y + height / 2;
  const started = Date.now();
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  while (Date.now() < until) {
    for (let step = 0; step < 10; step++) {
      const t = (Date.now() - started) / 1000;
      await page.mouse.move(
        cx + width * 0.35 * Math.sin(t * 3.7),
        cy + height * 0.3 * Math.sin(t * 5.3),
      );
      await page.waitForTimeout(16);
    }
  }
  await page.mouse.up();
}

export interface FrameOptions {
  throttle: number;
  /** How long to drive the piece. Software GL draws few frames a second, so it is long. */
  durationMs?: number;
}

/**
 * Main-thread work per frame while the piece is driven: scrolled through for a page piece,
 * pressed for an interactive one, and dragged over by a pointer otherwise, which also measures
 * the idle animation of a piece that ignores the pointer.
 */
export async function measureFrames(
  browser: Browser,
  base: string,
  piece: Piece,
  options: FrameOptions,
): Promise<FrameResult> {
  const driver = driverFor(piece);
  const durationMs = options.durationMs ?? 10_000;
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: PIXEL_RATIO,
  });
  try {
    const page = await context.newPage();
    await page.addInitScript(watchLongTasks);
    await page.goto(address(base, piece, {}));
    await page.locator('html[data-sb-ready]').waitFor({ state: 'attached' });
    await settle(page, 1000, 3000);
    await slowDown(page, options.throttle);
    const until = Date.now() + durationMs;
    const events = await traced(browser, page, async () => {
      await page.evaluate(() => console.timeStamp('sb:start'));
      await drive(page, driver, until);
      await page.evaluate(() => console.timeStamp('sb:end'));
    });
    const costs = frameCosts(mainThreadTasks(events), frameStarts(events, windowOf(events)));
    return {
      driver,
      frames: costs.length,
      medianMs: round(percentile(costs, 0.5)),
      p95Ms: round(percentile(costs, 0.95)),
    };
  } finally {
    await context.close();
  }
}

/** Where the numbers came from: browser, GL renderer, operating system and processor. */
export async function describeEnvironment(browser: Browser, base: string): Promise<string> {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto(`${base}/vanilla/index.html?idle=1`);
    const renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      const name = info && gl ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'no WebGL2';
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      return name;
    });
    const gl = /SwiftShader/i.test(renderer) ? 'SwiftShader software WebGL' : renderer;
    const cpus = os.cpus();
    const cpu = cpus[0]?.model.replace(/\s+/g, ' ').trim() ?? 'an unknown processor';
    return `Chromium ${browser.version()} headless with ${gl}, ${os.type()} ${os.arch()}, ${cpu} with ${cpus.length} threads`;
  } finally {
    await context.close();
  }
}

/** What `npm run perf -- --write` records as the method, so the numbers can be compared. */
export const METHOD = `npm run perf: a Chromium trace of the plain HTML version at ${VIEWPORT.width} by ${VIEWPORT.height} and a pixel ratio of ${PIXEL_RATIO}. Frame figures are the main thread's own work per frame while the piece is driven, with the CPU slowed ${SLOW_CPU} times. Mount and resize figures are the own work of the longest single task, at the machine's own speed and slowed ${SLOW_CPU} times. Own work is the processor time the main thread spent on the task, read from the trace's thread durations, so time blocked on the compositor, the GPU process or anything else is left out.`;
