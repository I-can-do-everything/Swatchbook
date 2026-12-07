import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runInSlices } from '../runtime/slices.ts';

// A clock that moves only when a step says it took time.
let clock = 0;

beforeEach(() => {
  clock = 0;
  vi.useFakeTimers();
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function* work(log: number[], steps: number, cost = 0): Generator<void, string> {
  for (let step = 0; step < steps; step++) {
    log.push(step);
    clock += cost;
    yield;
  }
  return 'done';
}

describe('runInSlices', () => {
  it('starts in a later task and hands the result to done', () => {
    const log: number[] = [];
    const done = vi.fn();
    runInSlices(work(log, 3), done);
    expect(log).toEqual([]);
    vi.runAllTimers();
    expect(log).toEqual([0, 1, 2]);
    expect(done).toHaveBeenCalledWith('done');
  });

  it('gives the thread back once a slice has used its budget', () => {
    const log: number[] = [];
    const done = vi.fn();
    // Each step costs 4 ms, so a 10 ms slice runs three of them.
    runInSlices(work(log, 7, 4), done, 10);
    vi.advanceTimersToNextTimer();
    expect(log).toEqual([0, 1, 2]);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersToNextTimer();
    expect(log).toEqual([0, 1, 2, 3, 4, 5]);
    vi.runAllTimers();
    expect(done).toHaveBeenCalledOnce();
  });

  it('runs nothing more once cancelled', () => {
    const log: number[] = [];
    const done = vi.fn();
    const cancel = runInSlices(work(log, 7, 4), done, 10);
    vi.advanceTimersToNextTimer();
    cancel();
    vi.runAllTimers();
    expect(log).toEqual([0, 1, 2]);
    expect(done).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
