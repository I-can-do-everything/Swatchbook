export interface QualityOptions {
  /** Frame time in milliseconds above which quality drops. The contract sets 20. */
  budget?: number;
  /** Quality levels from best to cheapest, as a resolution scale. */
  levels?: readonly number[];
  /** How many frames to look at before deciding. */
  window?: number;
  /** How many frames in a row must be comfortably fast before quality rises again. */
  recover?: number;
  onChange?: (quality: number) => void;
}

export interface QualityMonitor {
  readonly quality: number;
  /** Feeds the time since the previous frame, in milliseconds. Returns the current quality. */
  sample(frameMs: number): number;
  /** Forgets recent frames, for example after the piece was paused. */
  reset(): void;
}

// Gaps this long are a paused tab or a debugger, not a slow piece.
const STALL_MS = 250;

/**
 * Watches frame times and steps quality down when frames take longer than the budget,
 * then back up after a long run of fast frames.
 */
export function createQualityMonitor(options: QualityOptions = {}): QualityMonitor {
  const { budget = 20, levels = [1, 0.75, 0.5], window = 30, recover = 240, onChange } = options;
  const recent: number[] = [];
  let level = 0;
  let fastFrames = 0;
  // Each time a raised level proves too slow, wait twice as long before trying again.
  let patience = recover;
  let raised = false;

  function setLevel(next: number): void {
    if (next === level) return;
    level = next;
    recent.length = 0;
    fastFrames = 0;
    onChange?.(levels[level] ?? 1);
  }

  return {
    get quality() {
      return levels[level] ?? 1;
    },
    sample(frameMs) {
      if (!(frameMs > 0) || frameMs > STALL_MS) return levels[level] ?? 1;
      recent.push(frameMs);
      if (recent.length > window) recent.shift();
      fastFrames = frameMs < budget * 0.7 ? fastFrames + 1 : 0;
      if (recent.length === window) {
        const sorted = [...recent].sort((a, b) => a - b);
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
      recent.length = 0;
      fastFrames = 0;
    },
  };
}
