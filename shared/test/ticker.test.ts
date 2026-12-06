import { afterEach, describe, expect, it, vi } from 'vitest';
import { frameSubscribers, nextFrame, onFrame } from '../runtime/ticker.ts';
import { fakeFrames } from './fakes.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('onFrame', () => {
  it('runs every subscriber from one requestAnimationFrame', () => {
    const frames = fakeFrames();
    const a = vi.fn();
    const b = vi.fn();
    const offA = onFrame(a);
    const offB = onFrame(b);
    expect(frames.pending).toBe(1);
    frames.step();
    frames.step();
    expect(a).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenCalledTimes(2);
    expect(frames.pending).toBe(1);
    offA();
    offB();
    expect(frames.pending).toBe(0);
    expect(frameSubscribers()).toBe(0);
  });

  it('passes the frame timestamp', () => {
    const frames = fakeFrames();
    const times: number[] = [];
    const off = onFrame((now) => times.push(now));
    frames.step(10);
    frames.step(20);
    off();
    expect(times).toEqual([10, 30]);
  });

  it('keeps running the other pieces when one throws, and reports the error', () => {
    const frames = fakeFrames();
    const queued: Array<() => void> = [];
    vi.stubGlobal('queueMicrotask', (task: () => void) => queued.push(task));
    const good = vi.fn();
    const offBad = onFrame(() => {
      throw new Error('broken piece');
    });
    const offGood = onFrame(good);
    frames.step();
    offBad();
    offGood();
    expect(good).toHaveBeenCalledTimes(1);
    expect(queued).toHaveLength(1);
    expect(() => queued[0]?.()).toThrow('broken piece');
  });

  it('starts callbacks added during a frame on the next frame', () => {
    const frames = fakeFrames();
    const late = vi.fn();
    let offLate = () => {};
    const off = onFrame(() => {
      offLate = onFrame(late);
      off();
    });
    frames.step();
    expect(late).not.toHaveBeenCalled();
    frames.step();
    expect(late).toHaveBeenCalledTimes(1);
    offLate();
    expect(frames.pending).toBe(0);
  });

  it('runs nextFrame once, and not at all when cancelled', () => {
    const frames = fakeFrames();
    const once = vi.fn();
    const cancelled = vi.fn();
    nextFrame(once);
    nextFrame(cancelled)();
    frames.step();
    frames.step();
    expect(once).toHaveBeenCalledTimes(1);
    expect(cancelled).not.toHaveBeenCalled();
    expect(frames.pending).toBe(0);
  });
});
