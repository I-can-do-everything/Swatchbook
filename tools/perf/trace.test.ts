import { describe, expect, it } from 'vitest';
import type { MainThreadRecord } from '../lib/piece.ts';
import { withMainThread } from './record.ts';
import {
  frameCosts,
  frameStarts,
  longestTask,
  mainThreadTasks,
  merge,
  percentile,
  stamp,
  type TraceEvent,
} from './trace.ts';

const thread = (pid: number, tid: number, name: string): TraceEvent => ({
  name: 'thread_name',
  ph: 'M',
  ts: 0,
  pid,
  tid,
  args: { name },
});

// Times in the trace are microseconds; `ms` keeps the fixtures readable.
const ms = (value: number) => value * 1000;
const span = (name: string, start: number, length: number, cpu?: number, pid = 1): TraceEvent => ({
  name,
  ph: 'X',
  ts: ms(start),
  dur: ms(length),
  ...(cpu === undefined ? {} : { tdur: ms(cpu) }),
  pid,
  tid: 1,
});

/**
 * A 100 ms task that used the processor for 50 ms: 60 ms of script, 20 of which wait on the GPU
 * process and 2 of which the thread lost to another process, then a 25 ms commit, 3 ms of which
 * run on the main thread. Thread durations are left out when `cpu` is false.
 */
function trace(cpu: boolean): TraceEvent[] {
  const time = (value: number) => (cpu ? value : undefined);
  return [
    thread(1, 1, 'CrRendererMain'),
    thread(2, 1, 'CrRendererMain'),
    thread(1, 2, 'Compositor'),
    span('ThreadControllerImpl::RunTask', 0, 1, time(1), 2),
    span('ThreadControllerImpl::RunTask', 0, 100, time(50)),
    span('ThreadControllerImpl::RunTask', 5, 1, time(1)),
    span('FunctionCall', 0, 60, time(38)),
    span('v8.callFunction', 2, 40, time(30)),
    span('GpuChannel::WaitForGetOffsetInRange', 10, 20, time(0)),
    span('CommandBufferProxyImpl::WaitForGetOffset', 12, 15, time(0)),
    span('WebFrameWidgetImpl::BeginMainFrame', 65, 30, time(12)),
    span('Commit', 70, 25, time(3)),
    span('ThreadControllerImpl::RunTask', 118, 10, time(10)),
    span('WebFrameWidgetImpl::BeginMainFrame', 120, 5, time(5)),
    span('ThreadControllerImpl::RunTask', 130, 3, time(3)),
    span('ThreadControllerImpl::RunTask', 149, 2, time(2)),
    span('WebFrameWidgetImpl::BeginMainFrame', 150, 1, time(1)),
    // Chromium tearing down a widget: the main thread waits 1.8 s for the GPU process, on the
    // compositor thread, in an event the trace does not name as a wait.
    span('ThreadControllerImpl::RunTask', 300, 1800, time(0.7)),
    span('LayerTreeHost::~LayerTreeHost', 300, 1800, time(0.7)),
    span('ProxyMain::Stop', 300, 1800, time(0.6)),
    // The same with the CPU slowed: the throttle spins on the thread while it is blocked.
    span('ThreadControllerImpl::RunTask', 2200, 4000, time(1510)),
    span('LayerTreeHost::~LayerTreeHost', 2200, 4000, time(1510)),
    span('ScopedBlockingCallWithBaseSyncPrimitives', 2205, 3990, time(1500)),
    span('ScopedBlockingCallWithBaseSyncPrimitives', 2206, 3980, time(1499)),
    { name: 'TimeStamp', ph: 'I', ts: ms(110), pid: 1, tid: 1, args: { data: { message: 'go' } } },
  ];
}
const events = trace(true);

describe('mainThreadTasks', () => {
  const tasks = mainThreadTasks(events);

  it('reads the busiest renderer main thread and drops nested tasks', () => {
    expect(tasks.map((task) => task.totalMs)).toEqual([100, 10, 3, 2, 1800, 4000]);
  });

  it('counts the processor time of a task as its own work, and the rest as waiting', () => {
    expect(tasks[0]).toMatchObject({
      totalMs: 100,
      ownMs: 50,
      waitMs: 50,
      scriptMs: 38,
      commitMs: 25,
      gpuMs: 20,
    });
  });

  it('leaves out a wait that the trace does not name', () => {
    expect(tasks[4]).toMatchObject({ totalMs: 1800, ownMs: 0.7, waitMs: 1799.3 });
  });

  it('leaves out the processor time the CPU throttle spins while the thread is blocked', () => {
    expect(tasks[5]).toMatchObject({ totalMs: 4000, ownMs: 10, waitMs: 3990 });
  });

  it('without thread durations, leaves the named waits out of the task length', () => {
    expect(mainThreadTasks(trace(false))[0]).toMatchObject({
      totalMs: 100,
      ownMs: 55,
      waitMs: 45,
      scriptMs: 40,
      commitMs: 25,
      gpuMs: 20,
    });
  });

  it('finds the longest task by own work inside a window', () => {
    expect(longestTask(tasks, { start: ms(110), end: ms(200) })?.totalMs).toBe(10);
    expect(longestTask(tasks, { start: ms(200), end: ms(300) })).toBeUndefined();
  });
});

describe('frameCosts', () => {
  it('charges each frame with its own task and every task until the next frame', () => {
    const tasks = mainThreadTasks(events);
    const starts = frameStarts(events, { start: 0, end: ms(1000) });
    expect(starts).toEqual([ms(65), ms(120), ms(150)]);
    expect(frameCosts(tasks, starts)).toEqual([50, 13]);
  });
});

describe('helpers', () => {
  it('merges overlapping spans', () => {
    expect(
      merge([
        { start: 5, end: 9 },
        { start: 0, end: 6 },
        { start: 10, end: 11 },
      ]),
    ).toEqual([
      { start: 0, end: 9 },
      { start: 10, end: 11 },
    ]);
  });

  it('takes percentiles by nearest rank', () => {
    const values = Array.from({ length: 20 }, (_, index) => index + 1);
    expect(percentile(values, 0.5)).toBe(10);
    expect(percentile(values, 0.95)).toBe(19);
    expect(percentile([], 0.5)).toBe(0);
  });

  it('finds a console.timeStamp label', () => {
    expect(stamp(events, 'go')).toBe(ms(110));
    expect(stamp(events, 'gone')).toBeUndefined();
  });
});

describe('withMainThread', () => {
  const record: MainThreadRecord = {
    method: 'npm run perf',
    environment: 'a test',
    measured: '2026-12-07',
    values: {
      driver: 'pointer',
      frames: 10,
      frameMedianMs: 1,
      frameP95Ms: 2,
      mountTaskMs: 3,
      resizeTaskMs: 4,
      mountTaskSlowCpuMs: 5,
      resizeTaskSlowCpuMs: 6,
    },
  };

  it('replaces the bare frameMs and leaves the rest of the file alone', () => {
    const text = `{\n  "name": "Test",\n  "options": ["a", "b"],\n  "performance": {\n    "notes": "A \\"quoted\\" note { with braces }.",\n    "coreBytes": 100,\n    "frameMs": 16.7\n  },\n  "after": true\n}\n`;
    const out = withMainThread(text, record);
    const json = JSON.parse(out);
    expect(json.performance).toEqual({
      notes: 'A "quoted" note { with braces }.',
      coreBytes: 100,
      mainThread: record,
    });
    expect(out).toContain('"options": ["a", "b"]');
    expect(json.after).toBe(true);
    expect(withMainThread(out, record)).toBe(out);
  });
});
