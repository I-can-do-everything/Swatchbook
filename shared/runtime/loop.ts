import { onReducedMotionChange, prefersReducedMotion } from './media';
import { createQualityMonitor, type QualityOptions } from './quality';
import { onFrame } from './ticker';
import {
  isOutsideViewport,
  isPageHidden,
  observeVisibility,
  onPageVisibility,
  recheckVisibility,
} from './visibility';

export interface Frame {
  /** Animation time in seconds. It advances only while the piece runs, scaled by `speed`. */
  time: number;
  /** Seconds since the previous frame, capped at 0.1. Zero on still frames. */
  delta: number;
  /** Resolution scale from the frame-cost monitor: 1, 0.75 or 0.5 by default. */
  quality: number;
  /** True for a single frame drawn while the piece is not animating. */
  still: boolean;
  /** True when that still frame is the designed reduced-motion frame. */
  reducedMotion: boolean;
}

export interface LoopSettings {
  /** A fixed time in seconds. When set, the loop draws that one frame and never animates. */
  time?: number | undefined;
  paused?: boolean | undefined;
  /** Multiplies how fast animation time passes. */
  speed?: number | undefined;
}

export interface LoopOptions extends LoopSettings {
  render(frame: Frame): void;
  /** The time drawn under reduced motion, chosen so the still frame looks composed. */
  stillTime?: number;
  /** Frame-time monitor settings, or false for pieces too cheap to need one. */
  quality?: QualityOptions | false;
  /**
   * True while the GPU has not finished the last frame, such as `busy` from `paceGpu` in
   * `gl/pace`. The loop then skips the frame rather than queue another behind it, and counts the
   * wait as the cost of the frame it does draw.
   */
  busy?: () => boolean;
}

export interface Loop {
  /** Changes time, pause or speed. */
  set(settings: LoopSettings): void;
  /** Asks for one more frame, for example after a prop or size change while paused. */
  invalidate(): void;
  readonly running: boolean;
  destroy(): void;
}

/**
 * Drives a piece's animation. It runs only while the element is on screen, the tab is visible,
 * motion is not reduced, the piece is not paused and no fixed time is set. Otherwise it draws
 * at most one still frame, and only when the element can be seen.
 */
export function createLoop(element: Element, options: LoopOptions): Loop {
  const settings: { time: number | undefined; paused: boolean; speed: number } = {
    time: options.time,
    paused: options.paused ?? false,
    speed: options.speed ?? 1,
  };
  let onScreen = false;
  let pageHidden = isPageHidden();
  let reduce = prefersReducedMotion();
  let elapsed = 0;
  let last = -1;
  // Whether a frame was skipped for the GPU since the last one drawn.
  let waited = false;
  let dirty = true;
  let stop: (() => void) | undefined;
  let destroyed = false;
  const monitor =
    options.quality === false
      ? undefined
      : createQualityMonitor({
          ...options.quality,
          onChange(quality) {
            if (options.quality) options.quality.onChange?.(quality);
            dirty = true;
          },
        });

  const shouldRun = () =>
    onScreen && !pageHidden && !reduce && !settings.paused && settings.time === undefined;

  function still(): Frame {
    const time = reduce ? (settings.time ?? options.stillTime ?? 0) : (settings.time ?? elapsed);
    return { time, delta: 0, quality: monitor?.quality ?? 1, still: true, reducedMotion: reduce };
  }

  function frame(now: number): void {
    if (onScreen && isOutsideViewport(element)) {
      // The observer reports a move off screen only after the next rendering update, and later
      // still on a busy machine, so the loop stops here instead of drawing for it. The recheck
      // makes the observer report again in case the element returns before it noticed.
      onScreen = false;
      recheckVisibility(element);
      update();
      return;
    }
    const run = shouldRun();
    if ((run || dirty) && options.busy?.()) {
      waited = true;
      return;
    }
    if (run) {
      const ms = last < 0 ? 0 : now - last;
      last = now;
      const delta = Math.min(ms / 1000, 0.1);
      elapsed += delta * settings.speed;
      dirty = false;
      const quality = monitor?.quality ?? 1;
      // The monitor judges the piece by its own drawing time, not by the display's refresh rate.
      const started = performance.now();
      options.render({ time: elapsed, delta, quality, still: false, reducedMotion: false });
      // A frame the loop had to wait for the GPU to allow is charged with the whole wait.
      monitor?.sample(
        Math.max(performance.now() - started, waited ? ms : 0),
        ms > 0 ? ms : undefined,
      );
      waited = false;
      return;
    }
    stop?.();
    stop = undefined;
    if (dirty) {
      dirty = false;
      options.render(still());
    }
  }

  function update(): void {
    if (destroyed) return;
    const visible = onScreen && !pageHidden;
    if (shouldRun() || (dirty && visible)) {
      if (!stop) {
        last = -1;
        monitor?.reset();
        stop = onFrame(frame);
      }
    } else if (stop) {
      stop();
      stop = undefined;
    }
  }

  const unwatch = [
    observeVisibility(element, (visible) => {
      onScreen = visible;
      update();
    }),
    onPageVisibility((hidden) => {
      pageHidden = hidden;
      update();
    }),
    onReducedMotionChange((matches) => {
      reduce = matches;
      dirty = true;
      update();
    }),
  ];

  return {
    set(next) {
      if ('time' in next) settings.time = next.time;
      if (next.paused !== undefined) settings.paused = next.paused;
      if (next.speed !== undefined) settings.speed = next.speed;
      dirty = true;
      update();
    },
    invalidate() {
      dirty = true;
      update();
    },
    get running() {
      return stop !== undefined && shouldRun();
    },
    destroy() {
      destroyed = true;
      stop?.();
      stop = undefined;
      for (const off of unwatch) off();
    },
  };
}
