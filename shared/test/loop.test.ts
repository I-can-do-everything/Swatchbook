import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLoop, type Frame } from '../runtime/loop.ts';
import { frameSubscribers } from '../runtime/ticker.ts';
import { fakeFrames, fakeIntersection, fakeMedia } from './fakes.ts';

const REDUCE = '(prefers-reduced-motion: reduce)';

let frames: ReturnType<typeof fakeFrames>;
let io: ReturnType<typeof fakeIntersection>;
let media: ReturnType<typeof fakeMedia>;
let element: HTMLElement;

beforeEach(() => {
  frames = fakeFrames();
  io = fakeIntersection();
  media = fakeMedia();
  element = document.createElement('div');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(options: Partial<Parameters<typeof createLoop>[1]> = {}) {
  const seen: Frame[] = [];
  const loop = createLoop(element, { render: (frame) => seen.push({ ...frame }), ...options });
  return { loop, seen };
}

describe('createLoop', () => {
  it('does nothing until the element is on screen, then animates', () => {
    const { loop, seen } = setup();
    expect(frames.pending).toBe(0);
    io.set(element, true);
    frames.step(16);
    frames.step(16);
    frames.step(16);
    expect(seen.map((frame) => frame.still)).toEqual([false, false, false]);
    expect(seen[2]?.time).toBeCloseTo(0.032);
    expect(loop.running).toBe(true);
    loop.destroy();
  });

  it('stops requesting frames when the element leaves the screen or the tab is hidden', () => {
    const { loop } = setup();
    io.set(element, true);
    frames.step();
    io.set(element, false);
    expect(frames.pending).toBe(0);
    io.set(element, true);
    expect(frames.pending).toBe(1);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(frames.pending).toBe(0);
    loop.destroy();
  });

  it('draws one frame at a fixed time and then stops', () => {
    const { loop, seen } = setup({ time: 2.5 });
    io.set(element, true);
    frames.step();
    frames.step();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ time: 2.5, still: true, delta: 0 });
    expect(frames.pending).toBe(0);
    loop.set({ time: 3 });
    frames.step();
    expect(seen[1]?.time).toBe(3);
    loop.destroy();
  });

  it('draws the designed still frame under reduced motion and never animates', () => {
    media.set(REDUCE, true);
    const { loop, seen } = setup({ stillTime: 1.25 });
    io.set(element, true);
    frames.step();
    frames.step();
    expect(seen).toEqual([{ time: 1.25, delta: 0, quality: 1, still: true, reducedMotion: true }]);
    expect(frames.pending).toBe(0);
    media.set(REDUCE, false);
    frames.step();
    frames.step();
    expect(seen.at(-1)?.still).toBe(false);
    loop.destroy();
  });

  it('freezes time while paused and continues from there', () => {
    const { loop, seen } = setup();
    io.set(element, true);
    frames.step(16);
    frames.step(50);
    loop.set({ paused: true });
    frames.step(16);
    const frozen = seen.at(-1);
    expect(frozen?.still).toBe(true);
    expect(frames.pending).toBe(0);
    loop.set({ paused: false });
    frames.step(1000);
    frames.step(16);
    expect(seen.at(-1)?.time).toBeCloseTo((frozen?.time ?? 0) + 0.016);
    loop.destroy();
  });

  it('scales time by speed', () => {
    const { loop, seen } = setup({ speed: 2 });
    io.set(element, true);
    frames.step(16);
    frames.step(20);
    expect(seen.at(-1)?.time).toBeCloseTo(0.04);
    loop.destroy();
  });

  it('waits to draw an invalidated still frame until the element is visible', () => {
    const { loop, seen } = setup({ paused: true });
    loop.invalidate();
    frames.step();
    expect(seen).toHaveLength(0);
    io.set(element, true);
    frames.step();
    expect(seen).toHaveLength(1);
    loop.destroy();
  });

  /** A render callback that takes `ms` of the clock, the way a slow piece would. */
  function costly(seen: Frame[], cost: { ms: number }) {
    let clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    return (frame: Frame) => {
      clock += cost.ms;
      seen.push({ ...frame });
    };
  }

  it("lowers quality when the piece's own drawing runs long", () => {
    const onChange = vi.fn();
    const seen: Frame[] = [];
    const loop = createLoop(element, {
      render: costly(seen, { ms: 30 }),
      quality: { window: 5, onChange },
    });
    io.set(element, true);
    for (let index = 0; index < 10; index++) frames.step(40);
    expect(onChange).toHaveBeenCalledWith(0.75);
    expect(seen.at(-1)?.quality).toBeLessThan(1);
    loop.destroy();
  });

  it('keeps full quality on a 30 Hz display when the piece draws quickly', () => {
    const seen: Frame[] = [];
    const loop = createLoop(element, { render: costly(seen, { ms: 3 }) });
    io.set(element, true);
    for (let index = 0; index < 200; index++) frames.step(1000 / 30);
    expect(seen.at(-1)?.quality).toBe(1);
    loop.destroy();
  });

  it('raises quality again on a 60 Hz display once the piece is fast again', () => {
    const seen: Frame[] = [];
    const cost = { ms: 30 };
    const loop = createLoop(element, { render: costly(seen, cost) });
    io.set(element, true);
    for (let index = 0; index < 40; index++) frames.step(1000 / 30);
    expect(seen.at(-1)?.quality).toBe(0.75);
    cost.ms = 4;
    for (let index = 0; index < 5000; index++) frames.step(1000 / 60);
    expect(seen.at(-1)?.quality).toBe(1);
    loop.destroy();
  });

  it('skips frames while the GPU is busy, keeps asking for frames, and counts the wait', () => {
    const onChange = vi.fn();
    const seen: Frame[] = [];
    const gpu = { busy: false };
    const loop = createLoop(element, {
      render: costly(seen, { ms: 1 }),
      busy: () => gpu.busy,
      quality: { window: 5, onChange },
    });
    io.set(element, true);
    frames.step(16);
    for (let drawn = 0; drawn < 5; drawn++) {
      // The GPU takes 20 display frames to finish each frame the piece draws.
      gpu.busy = true;
      for (let index = 0; index < 19; index++) frames.step(16);
      expect(frames.pending).toBe(1);
      gpu.busy = false;
      frames.step(16);
    }
    expect(seen).toHaveLength(6);
    expect(seen.at(-1)?.delta).toBeCloseTo(0.1);
    expect(onChange).toHaveBeenCalledWith(0.75);
    loop.destroy();
  });

  it('removes every subscription when destroyed', () => {
    const { loop } = setup();
    io.set(element, true);
    frames.step();
    loop.destroy();
    expect(frames.pending).toBe(0);
    expect(frameSubscribers()).toBe(0);
    expect(io.observers).toBe(0);
    expect(media.listeners(REDUCE)).toBe(0);
  });
});
