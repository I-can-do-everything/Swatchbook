/**
 * Reads a Chromium performance trace and works out how much of the renderer's main thread a
 * piece used. Pure functions over the trace's events, so they are tested without a browser.
 *
 * A main-thread task's own work is its length less the time the thread spent blocked on work
 * done elsewhere: the compositor commit (where this headless Chromium, with software GL, copies
 * canvases and reads back WebGL pictures to composite them) and synchronous calls that wait for
 * the GPU process (shader compile and link status, readPixels, getError, finish). What remains
 * is the piece's JavaScript, the garbage collection it causes, and the style, layout and paint
 * it asks for.
 */

export interface TraceEvent {
  name: string;
  cat?: string;
  ph: string;
  ts: number;
  dur?: number;
  pid: number;
  tid: number;
  args?: Record<string, unknown>;
}

/** A span of time in microseconds on the trace clock. */
export interface Span {
  start: number;
  end: number;
}

export interface Task extends Span {
  /** Task length in milliseconds. */
  totalMs: number;
  /** The part that was not spent blocked on the compositor or the GPU process. */
  ownMs: number;
  /** Time blocked in the compositor commit. */
  commitMs: number;
  /** Time blocked on synchronous calls to the GPU process outside the commit. */
  gpuMs: number;
  /** Own JavaScript time, garbage collection included. */
  scriptMs: number;
}

const TASK = 'ThreadControllerImpl::RunTask';
const FRAME = 'WebFrameWidgetImpl::BeginMainFrame';
const COMMIT = /^(Commit|ProxyMain::BeginMainFrame::commit)$/;
const GPU_WAIT =
  /^(GpuChannel::WaitFor|CommandBufferProxyImpl::WaitFor|ImplementationBase::WaitForCmd$|CommandBufferHelper::Finish$|.*EstablishGpuChannelSync$)/;
const SCRIPT =
  /^(FunctionCall|EvaluateScript|v8\.compile|v8\.callFunction|v8\.run|RunMicrotasks|MinorGC|MajorGC|V8\.GC_SCAVENGER|V8\.GC_MARK_COMPACTOR)$/;

/** The category list to trace with. */
export const TRACE_CATEGORIES = [
  'toplevel',
  'blink',
  'gpu',
  'mojom',
  'v8',
  'v8.execute',
  'devtools.timeline',
  'disabled-by-default-devtools.timeline',
];

const ms = (microseconds: number) => microseconds / 1000;

/** The page's renderer main thread: the CrRendererMain thread that ran the most tasks. */
export function mainThread(events: TraceEvent[]): { pid: number; tid: number } | undefined {
  const mains = events.filter(
    (event) =>
      event.ph === 'M' && event.name === 'thread_name' && event.args?.name === 'CrRendererMain',
  );
  let best: { pid: number; tid: number } | undefined;
  let bestCount = -1;
  for (const main of mains) {
    const count = events.filter(
      (event) => event.pid === main.pid && event.tid === main.tid && event.name === TASK,
    ).length;
    if (count > bestCount) {
      best = { pid: main.pid, tid: main.tid };
      bestCount = count;
    }
  }
  return best;
}

/** Merges overlapping spans and returns them sorted. */
export function merge(spans: Span[]): Span[] {
  const sorted = [...spans].sort((a, b) => a.start - b.start);
  const out: Span[] = [];
  for (const span of sorted) {
    const last = out.at(-1);
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end);
    else out.push({ ...span });
  }
  return out;
}

/** Microseconds of `spans` (merged) that fall inside `within`. */
export function overlap(spans: Span[], within: Span): number {
  let total = 0;
  for (const span of spans) {
    const start = Math.max(span.start, within.start);
    const end = Math.min(span.end, within.end);
    if (end > start) total += end - start;
  }
  return total;
}

function spansOf(events: TraceEvent[], pattern: RegExp): Span[] {
  return merge(
    events
      .filter((event) => event.ph === 'X' && pattern.test(event.name))
      .map((event) => ({ start: event.ts, end: event.ts + (event.dur ?? 0) })),
  );
}

/** The top-level tasks of the main thread, each split into own work and blocked time. */
export function mainThreadTasks(events: TraceEvent[]): Task[] {
  const thread = mainThread(events);
  if (!thread) return [];
  const own = events.filter((event) => event.pid === thread.pid && event.tid === thread.tid);
  const commits = spansOf(own, COMMIT);
  const waits = spansOf(own, GPU_WAIT);
  const blocked = merge([...commits, ...waits]);
  const scripts = spansOf(own, SCRIPT);
  // Nested run loops put tasks inside tasks; only the outermost one blocks the thread.
  const candidates = own
    .filter((event) => event.ph === 'X' && event.name === TASK)
    .map((event) => ({ start: event.ts, end: event.ts + (event.dur ?? 0) }))
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const tasks: Task[] = [];
  let reach = -Infinity;
  for (const span of candidates) {
    if (span.end <= reach) continue;
    reach = span.end;
    const total = span.end - span.start;
    const blockedTime = overlap(blocked, span);
    const commitTime = overlap(commits, span);
    const scriptTime = Math.max(0, overlap(scripts, span) - overlapWithin(scripts, blocked, span));
    tasks.push({
      ...span,
      totalMs: ms(total),
      ownMs: ms(total - blockedTime),
      commitMs: ms(commitTime),
      gpuMs: ms(blockedTime - commitTime),
      scriptMs: ms(scriptTime),
    });
  }
  return tasks;
}

/** Microseconds where spans `a` and `b` (both merged) overlap inside `within`. */
function overlapWithin(a: Span[], b: Span[], within: Span): number {
  let total = 0;
  for (const first of a) {
    const start = Math.max(first.start, within.start);
    const end = Math.min(first.end, within.end);
    if (end > start) total += overlap(b, { start, end });
  }
  return total;
}

/** Trace time of the first `console.timeStamp(label)` call, if the page made one. */
export function stamp(events: TraceEvent[], label: string): number | undefined {
  return events.find(
    (event) =>
      event.name === 'TimeStamp' &&
      (event.args?.data as { message?: string } | undefined)?.message === label,
  )?.ts;
}

/** Start times of the main-thread frames (BeginMainFrame) inside `within`. */
export function frameStarts(events: TraceEvent[], within: Span): number[] {
  const thread = mainThread(events);
  if (!thread) return [];
  return events
    .filter(
      (event) =>
        event.pid === thread.pid &&
        event.tid === thread.tid &&
        event.ph === 'X' &&
        event.name === FRAME &&
        event.ts >= within.start &&
        event.ts < within.end,
    )
    .map((event) => event.ts)
    .sort((a, b) => a - b);
}

/**
 * The main thread's own work per frame: every task that starts between one frame's start and
 * the next is charged to that frame, so input handling and timers count with the frame they
 * feed. The last frame has no end and is left out.
 */
export function frameCosts(tasks: Task[], starts: number[]): number[] {
  // A frame begins inside a task, and that whole task belongs to the frame.
  const bounds = starts.map(
    (start) => tasks.find((task) => task.start <= start && task.end > start)?.start ?? start,
  );
  const costs: number[] = [];
  for (let index = 0; index + 1 < bounds.length; index++) {
    const from = bounds[index] as number;
    const to = bounds[index + 1] as number;
    let cost = 0;
    for (const task of tasks) if (task.start >= from && task.start < to) cost += task.ownMs;
    costs.push(cost);
  }
  return costs;
}

/** The value below which `share` of `values` fall, by the nearest-rank method. */
export function percentile(values: number[], share: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(sorted.length, Math.max(1, Math.ceil(share * sorted.length)));
  return sorted[rank - 1] as number;
}

/** The task with the most own work in `within`, or undefined if none ran. */
export function longestTask(tasks: Task[], within: Span): Task | undefined {
  let longest: Task | undefined;
  for (const task of tasks) {
    if (task.end <= within.start || task.start >= within.end) continue;
    if (!longest || task.ownMs > longest.ownMs) longest = task;
  }
  return longest;
}
