import { reportLater } from './env';

/** Called once per animation frame with the frame's timestamp in milliseconds. */
export type FrameCallback = (now: number) => void;

const callbacks = new Set<FrameCallback>();
let handle = 0;

function tick(now: number): void {
  handle = 0;
  // A snapshot, so callbacks added during this frame start on the next one.
  for (const callback of Array.from(callbacks)) {
    if (!callbacks.has(callback)) continue;
    try {
      callback(now);
    } catch (error) {
      reportLater(error);
    }
  }
  if (callbacks.size > 0 && handle === 0) handle = requestAnimationFrame(tick);
}

/**
 * Runs `callback` on every animation frame until the returned function is called.
 * All pieces share one requestAnimationFrame loop, which stops when nothing is subscribed.
 */
export function onFrame(callback: FrameCallback): () => void {
  callbacks.add(callback);
  if (handle === 0) handle = requestAnimationFrame(tick);
  return () => {
    callbacks.delete(callback);
    if (callbacks.size === 0 && handle !== 0) {
      cancelAnimationFrame(handle);
      handle = 0;
    }
  };
}

/** Runs `callback` once on the next shared frame. The returned function cancels it. */
export function nextFrame(callback: FrameCallback): () => void {
  const off = onFrame((now) => {
    off();
    callback(now);
  });
  return off;
}

/** Number of callbacks subscribed to the shared loop. Used by tests. */
export function frameSubscribers(): number {
  return callbacks.size;
}
