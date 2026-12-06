type VisibilityCallback = (visible: boolean) => void;

const watchers = new Map<Element, Set<VisibilityCallback>>();
const lastSeen = new WeakMap<Element, boolean>();
let observer: IntersectionObserver | undefined;

function getObserver(): IntersectionObserver {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const visible = entry.isIntersecting;
        lastSeen.set(entry.target, visible);
        for (const callback of watchers.get(entry.target) ?? []) callback(visible);
      }
    },
    // A small margin starts pieces just before they scroll into view, so the first frame is ready.
    { rootMargin: '64px' },
  );
  return observer;
}

/**
 * Calls `callback` with true when `element` is on screen and false when it is not.
 * One IntersectionObserver is shared by every piece on the page.
 */
export function observeVisibility(element: Element, callback: VisibilityCallback): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    callback(true);
    return () => {};
  }
  let set = watchers.get(element);
  if (!set) {
    set = new Set();
    watchers.set(element, set);
    getObserver().observe(element);
  } else {
    const known = lastSeen.get(element);
    if (known !== undefined) callback(known);
  }
  set.add(callback);
  return () => {
    const current = watchers.get(element);
    if (!current?.delete(callback) || current.size > 0) return;
    watchers.delete(element);
    lastSeen.delete(element);
    observer?.unobserve(element);
    if (watchers.size === 0) {
      observer?.disconnect();
      observer = undefined;
    }
  };
}

type PageCallback = (hidden: boolean) => void;

const pageCallbacks = new Set<PageCallback>();

function onVisibilityChange(): void {
  const hidden = isPageHidden();
  for (const callback of pageCallbacks) callback(hidden);
}

/** True when the browser tab is in the background or minimized. */
export function isPageHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}

/** Calls `callback` whenever the tab is hidden or shown again. One listener serves every piece. */
export function onPageVisibility(callback: PageCallback): () => void {
  if (typeof document === 'undefined') return () => {};
  if (pageCallbacks.size === 0) document.addEventListener('visibilitychange', onVisibilityChange);
  pageCallbacks.add(callback);
  return () => {
    if (!pageCallbacks.delete(callback) || pageCallbacks.size > 0) return;
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
