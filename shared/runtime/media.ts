type MediaCallback = (matches: boolean) => void;

interface SharedQuery {
  list: MediaQueryList;
  callbacks: Set<MediaCallback>;
  listener: () => void;
}

const queries = new Map<string, SharedQuery>();

/** Whether a media query matches now. False on the server. */
export function matchesMedia(query: string): boolean {
  return typeof matchMedia === 'function' && matchMedia(query).matches;
}

/**
 * Calls `callback` when the media query starts or stops matching.
 * Pieces that watch the same query share one listener.
 */
export function onMediaChange(query: string, callback: MediaCallback): () => void {
  if (typeof matchMedia !== 'function') return () => {};
  let shared = queries.get(query);
  if (!shared) {
    const list = matchMedia(query);
    const callbacks = new Set<MediaCallback>();
    const listener = () => {
      for (const each of callbacks) each(list.matches);
    };
    list.addEventListener('change', listener);
    shared = { list, callbacks, listener };
    queries.set(query, shared);
  }
  shared.callbacks.add(callback);
  return () => {
    const current = queries.get(query);
    if (!current?.callbacks.delete(callback) || current.callbacks.size > 0) return;
    current.list.removeEventListener('change', current.listener);
    queries.delete(query);
  };
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/** True when the person has asked their system to reduce motion. */
export function prefersReducedMotion(): boolean {
  return matchesMedia(REDUCED_MOTION);
}

/** Calls `callback` when the reduced-motion preference changes. */
export function onReducedMotionChange(callback: (reduce: boolean) => void): () => void {
  return onMediaChange(REDUCED_MOTION, callback);
}
