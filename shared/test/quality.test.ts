import { describe, expect, it, vi } from 'vitest';
import { createQualityMonitor } from '../runtime/quality.ts';

type Monitor = ReturnType<typeof createQualityMonitor>;

/** Feeds `frames` frames that each took `work` ms to draw and arrived `gap` ms apart. */
function feed(monitor: Monitor, work: number, gap: number | undefined, frames: number) {
  for (let index = 0; index < frames; index++) monitor.sample(work, gap);
}

const HZ_60 = 1000 / 60;
const HZ_30 = 1000 / 30;

describe('createQualityMonitor', () => {
  it('keeps full quality while frames are inside the budget', () => {
    const monitor = createQualityMonitor();
    feed(monitor, 6, HZ_60, 500);
    expect(monitor.quality).toBe(1);
  });

  it("steps down one level at a time when the piece's own work passes 20 ms", () => {
    const onChange = vi.fn();
    const monitor = createQualityMonitor({ onChange });
    feed(monitor, 28, HZ_30, 30);
    expect(monitor.quality).toBe(0.75);
    feed(monitor, 28, HZ_30, 30);
    expect(monitor.quality).toBe(0.5);
    feed(monitor, 28, HZ_30, 300);
    expect(monitor.quality).toBe(0.5);
    expect(onChange.mock.calls).toEqual([[0.75], [0.5]]);
  });

  it('holds full quality on a 30 Hz display when the piece itself is fast', () => {
    const monitor = createQualityMonitor();
    feed(monitor, 5, HZ_30, 200);
    expect(monitor.quality).toBe(1);
  });

  it('does not treat a browser that drops from 60 to 30 frames a second as a slow piece', () => {
    const monitor = createQualityMonitor();
    feed(monitor, 5, HZ_60, 100);
    feed(monitor, 5, HZ_30, 300);
    expect(monitor.quality).toBe(1);
  });

  it('counts the frames the display skipped while the piece kept the GPU busy', () => {
    const monitor = createQualityMonitor();
    // Two of every three frames miss two display refreshes; the piece's own code stays quick.
    for (let index = 0; index < 30; index++) monitor.sample(3, index % 3 === 0 ? HZ_60 : 50);
    expect(monitor.quality).toBe(0.75);
  });

  it('raises quality again on a 60 Hz display after a slow stretch', () => {
    const monitor = createQualityMonitor();
    feed(monitor, 30, HZ_30, 30);
    expect(monitor.quality).toBe(0.75);
    feed(monitor, 4, HZ_60, 5000);
    expect(monitor.quality).toBe(1);
  });

  it('stays down while the next level up would not fit the budget', () => {
    const monitor = createQualityMonitor();
    feed(monitor, 30, HZ_30, 30);
    // 14 ms at three quarters of the resolution is about 25 ms at full resolution.
    feed(monitor, 14, HZ_60, 5000);
    expect(monitor.quality).toBe(0.75);
  });

  it('ignores a few slow frames among fast ones', () => {
    const monitor = createQualityMonitor();
    for (let index = 0; index < 300; index++) monitor.sample(index % 10 === 0 ? 40 : 6, HZ_60);
    expect(monitor.quality).toBe(1);
  });

  it('ignores stalls such as a hidden tab', () => {
    const monitor = createQualityMonitor();
    feed(monitor, 2, 1000, 100);
    expect(monitor.quality).toBe(1);
  });

  it('raises quality after a long run of fast frames, and waits longer after a failed raise', () => {
    const monitor = createQualityMonitor({ recover: 100 });
    feed(monitor, 30, HZ_60, 30);
    expect(monitor.quality).toBe(0.75);
    feed(monitor, 4, HZ_60, 100);
    expect(monitor.quality).toBe(1);
    feed(monitor, 30, HZ_60, 30);
    expect(monitor.quality).toBe(0.75);
    feed(monitor, 4, HZ_60, 150);
    expect(monitor.quality).toBe(0.75);
    feed(monitor, 4, HZ_60, 50);
    expect(monitor.quality).toBe(1);
  });

  it('keeps its level across a reset but forgets the frames before it', () => {
    const monitor = createQualityMonitor({ recover: 100 });
    feed(monitor, 30, HZ_60, 30);
    expect(monitor.quality).toBe(0.75);
    feed(monitor, 4, HZ_60, 60);
    monitor.reset();
    expect(monitor.quality).toBe(0.75);
    feed(monitor, 4, HZ_60, 60);
    expect(monitor.quality).toBe(0.75);
    feed(monitor, 4, HZ_60, 40);
    expect(monitor.quality).toBe(1);
  });
});
