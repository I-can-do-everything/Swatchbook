import { describe, expect, it, vi } from 'vitest';
import { createQualityMonitor } from '../runtime/quality.ts';

function feed(monitor: ReturnType<typeof createQualityMonitor>, ms: number, frames: number) {
  for (let index = 0; index < frames; index++) monitor.sample(ms);
}

describe('createQualityMonitor', () => {
  it('keeps full quality while frames are inside the budget', () => {
    const monitor = createQualityMonitor();
    feed(monitor, 16.7, 500);
    expect(monitor.quality).toBe(1);
  });

  it('steps down one level at a time when frames take longer than 20 ms', () => {
    const onChange = vi.fn();
    const monitor = createQualityMonitor({ onChange });
    feed(monitor, 28, 30);
    expect(monitor.quality).toBe(0.75);
    feed(monitor, 28, 30);
    expect(monitor.quality).toBe(0.5);
    feed(monitor, 28, 300);
    expect(monitor.quality).toBe(0.5);
    expect(onChange.mock.calls).toEqual([[0.75], [0.5]]);
  });

  it('ignores a few slow frames among fast ones', () => {
    const monitor = createQualityMonitor();
    for (let index = 0; index < 300; index++) monitor.sample(index % 10 === 0 ? 40 : 16);
    expect(monitor.quality).toBe(1);
  });

  it('ignores stalls such as a hidden tab', () => {
    const monitor = createQualityMonitor();
    feed(monitor, 1000, 100);
    expect(monitor.quality).toBe(1);
  });

  it('raises quality after a long run of fast frames, and waits longer after a failed raise', () => {
    const monitor = createQualityMonitor({ recover: 100 });
    feed(monitor, 30, 30);
    expect(monitor.quality).toBe(0.75);
    feed(monitor, 10, 100);
    expect(monitor.quality).toBe(1);
    feed(monitor, 30, 30);
    expect(monitor.quality).toBe(0.75);
    feed(monitor, 10, 150);
    expect(monitor.quality).toBe(0.75);
    feed(monitor, 10, 50);
    expect(monitor.quality).toBe(1);
  });
});
