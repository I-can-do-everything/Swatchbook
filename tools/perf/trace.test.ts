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
const span = (name: string, start: number, length: number, pid = 1): TraceEvent => ({
  name,
  ph: 'X',
  ts: ms(start),
  dur: ms(length),
  pid,
  tid: 1,
});

const events: TraceEvent[] = [
  thread(1, 1, 'CrRendererMain'),
  thread(2, 1, 'CrRendererMain'),
  thread(1, 2, 'Compositor'),
  span('ThreadControllerImpl::RunTask', 0, 1, 2),
  // A 100 ms task: 60 ms of script, 20 of which wait on the GPU process, then a 25 ms commit.
  span('ThreadControllerImpl::RunTask', 0, 100),
  span('ThreadControllerImpl::RunTask', 5, 1),
  span('FunctionCall', 0, 60),
  span('GpuChannel::WaitForGetOffsetInRange', 10, 20),
  span('CommandBufferProxyImpl::WaitForGetOffset', 12, 15),
  span('WebFrameWidgetImpl::BeginMainFrame', 65, 30),
  span('Commit', 70, 25),
  span('ThreadControllerImpl::RunTask', 118, 10),
  span('WebFrameWidgetImpl::BeginMainFrame', 120, 5),
  span('ThreadControllerImpl::RunTask', 130, 3),
  span('ThreadControllerImpl::RunTask', 149, 2),
  span('WebFrameWidgetImpl::BeginMainFrame', 150, 1),
  { name: 'TimeStamp', ph: 'I', ts: ms(110), pid: 1, tid: 1, args: { data: { message: 'go' } } },
];

describe('mainThreadTasks', () => {
  const tasks = mainThreadTasks(events);

  it('reads the busiest renderer main thread and drops nested tasks', () => {
    expect(tasks.map((task) => task.totalMs)).toEqual([100, 10, 3, 2]);
  });

  it('leaves time blocked in the commit and on the GPU process out of own work', () => {
    expect(tasks[0]).toMatchObject({
      totalMs: 100,
      ownMs: 55,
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
    expect(frameCosts(tasks, starts)).toEqual([55, 13]);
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
