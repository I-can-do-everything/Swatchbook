export interface QualityOptions {
  /** A frame's cost in milliseconds above which quality drops. The contract sets 20. */
  budget?: number;
  /** Quality levels from best to cheapest, as a resolution scale. */
  levels?: readonly number[];
  /** How many frames to look at before deciding. */
  window?: number;
  /** How many frames in a row must fit the budget at the next level up before quality rises. */
  recover?: number;
  onChange?: (quality: number) => void;
}

export interface QualityMonitor {
  readonly quality: number;
  /**
   * Feeds one frame: `workMs` is the time the piece spent drawing it, and `gapMs` the time since
   * the previous frame, if there was one. Returns the current quality.
   */
  sample(workMs: number, gapMs?: number): number;
  /**
   * Forgets recent frames, for example after the piece was paused. The level stays, so a slow
   * piece does not start every return to the screen with a run of slow frames.
   */
  reset(): void;
}

// Gaps this long are a paused tab or a debugger, not a slow piece.
const STALL_MS = 250;

/**
 * Watches what each frame costs and steps quality down when the median cost passes the budget,
 * then back up after a long run of frames that would still fit the budget one level up.
 *
 * A frame's cost is the larger of the piece's own drawing time and the time the display waited
 * beyond its usual frame interval, which catches work the GPU does after the piece's code returns.
 * The usual interval is the shortest gap in the recent window, so a 30 Hz display, or a browser
 * that throttles frames to save power, is not mistaken for a slow piece.
 */
export function createQualityMonitor(options: QualityOptions = {}): QualityMonitor {
  const { budget = 20, levels = [1, 0.75, 0.5], window = 30, recover = 240, onChange } = options;
  const costs: number[] = [];
  const gaps: number[] = [];
  let level = 0;
  let fastFrames = 0;
  // Each time a raised level proves too slow, wait twice as long before trying again.
  let patience = recover;
  let raised = false;

  function setLevel(next: number): void {
    if (next === level) return;
    level = next;
    costs.length = 0;
    fastFrames = 0;
    onChange?.(levels[level] ?? 1);
  }

  function costOf(workMs: number, gapMs: number | undefined): number {
    const work = Math.max(workMs, 0);
    if (gapMs === undefined || !(gapMs > 0) || gapMs > STALL_MS) return work;
    gaps.push(gapMs);
    if (gaps.length > window) gaps.shift();
    return Math.max(work, gapMs - Math.min(...gaps));
  }

  return {
    get quality() {
      return levels[level] ?? 1;
    },
    sample(workMs, gapMs) {
      const cost = costOf(workMs, gapMs);
      costs.push(cost);
      if (costs.length > window) costs.shift();
      // Drawing cost grows with the number of pixels, which is the square of the scale.
      const growth = ((levels[level - 1] ?? 1) / (levels[level] ?? 1)) ** 2;
      fastFrames = cost * growth < budget ? fastFrames + 1 : 0;
      if (costs.length === window) {
        const sorted = [...costs].sort((a, b) => a - b);
        const median = sorted[Math.floor(window / 2)] ?? 0;
        if (median > budget && level < levels.length - 1) {
          if (raised) patience *= 2;
          raised = false;
          setLevel(level + 1);
        }
      }
      if (fastFrames >= patience && level > 0) {
        raised = true;
        setLevel(level - 1);
      }
      return levels[level] ?? 1;
    },
    reset() {
      costs.length = 0;
      gaps.length = 0;
      fastFrames = 0;
    },
  };
}
