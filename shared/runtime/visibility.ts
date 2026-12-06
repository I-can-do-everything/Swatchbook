type VisibilityCallback = (visible: boolean) => void;

const watchers = new Map<Element, Set<VisibilityCallback>>();
const lastSeen = new WeakMap<Element, boolean>();
let observer: IntersectionObserver | undefined;

// A small margin starts pieces just before they scroll into view, so the first frame is ready.
const MARGIN = 64;

function getObserver(): IntersectionObserver {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const visible = entry.isIntersecting;
        lastSeen.set(entry.target, visible);
        for (const callback of watchers.get(entry.target) ?? []) callback(visible);
      }
    },
    { rootMargin: `${MARGIN}px` },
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

/**
 * True when `element`'s box lies wholly outside the viewport and the margin that
 * `observeVisibility` uses. The observer reports such a move in a task after the next rendering
 * update, and on a busy machine a frame or more later than that, so a piece that is about to
 * draw checks this first. Where this says the element is inside but the observer says it is
 * not, for example when a scrolling ancestor clips it, the observer's answer stands. Without
 * IntersectionObserver nothing would report the element's return, so this is always false.
 */
export function isOutsideViewport(element: Element): boolean {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return false;
  const box = element.getBoundingClientRect();
  return (
    box.bottom < -MARGIN ||
    box.right < -MARGIN ||
    box.top > window.innerHeight + MARGIN ||
    box.left > window.innerWidth + MARGIN
  );
}

/**
 * Asks the observer to report on `element` again after the next rendering update, even if
 * nothing changed in its own view. Call it after acting on `isOutsideViewport`: if the element
 * came back before the observer looked, the observer would otherwise never report it.
 */
export function recheckVisibility(element: Element): void {
  if (!observer || !watchers.has(element)) return;
  observer.unobserve(element);
  observer.observe(element);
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
