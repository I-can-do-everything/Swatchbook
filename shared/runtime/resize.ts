import { onMediaChange } from './media';

export interface Size {
  /** Content-box width in CSS pixels. */
  width: number;
  /** Content-box height in CSS pixels. */
  height: number;
}

type SizeCallback = (size: Size) => void;

const watchers = new Map<Element, Set<SizeCallback>>();
const lastSize = new WeakMap<Element, Size>();
let observer: ResizeObserver | undefined;

function getObserver(): ResizeObserver {
  observer ??= new ResizeObserver((entries) => {
    for (const entry of entries) {
      // contentRect is the content box as width and height; contentBoxSize holds inline and
      // block sizes, which trade places in a vertical writing mode.
      const size = { width: entry.contentRect.width, height: entry.contentRect.height };
      lastSize.set(entry.target, size);
      for (const callback of watchers.get(entry.target) ?? []) callback(size);
    }
  });
  return observer;
}

/**
 * Calls `callback` with the element's size now and whenever it changes.
 * One ResizeObserver is shared by every piece on the page.
 */
export function observeSize(element: Element, callback: SizeCallback): () => void {
  if (typeof ResizeObserver === 'undefined') return () => {};
  let set = watchers.get(element);
  if (!set) {
    set = new Set();
    watchers.set(element, set);
    getObserver().observe(element);
  } else {
    const known = lastSize.get(element);
    if (known) callback(known);
  }
  set.add(callback);
  return () => {
    const current = watchers.get(element);
    if (!current?.delete(callback) || current.size > 0) return;
    watchers.delete(element);
    lastSize.delete(element);
    observer?.unobserve(element);
    if (watchers.size === 0) {
      observer?.disconnect();
      observer = undefined;
    }
  };
}

/** The device pixel ratio, capped so a 3x phone does not render nine times the pixels. */
export function pixelRatio(max = 2): number {
  const ratio = typeof devicePixelRatio === 'number' && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.min(ratio, max);
}

/**
 * Calls `callback` when the device pixel ratio changes, for example when a window moves to
 * another screen or the page is zoomed.
 */
export function onPixelRatioChange(callback: (ratio: number) => void): () => void {
  if (typeof matchMedia !== 'function') return () => {};
  let stop = () => {};
  const watch = () => {
    stop();
    stop = onMediaChange(`(resolution: ${devicePixelRatio}dppx)`, (matches) => {
      if (matches) return;
      callback(devicePixelRatio);
      watch();
    });
  };
  watch();
  return () => stop();
}

/**
 * Sizes a canvas's drawing buffer for its CSS size, the capped pixel ratio and a quality scale.
 * Returns true when the buffer changed, which also clears it.
 */
export function fitCanvas(canvas: HTMLCanvasElement, size: Size, scale = 1, maxRatio = 2): boolean {
  const ratio = pixelRatio(maxRatio) * scale;
  const width = Math.max(1, Math.round(size.width * ratio));
  const height = Math.max(1, Math.round(size.height * ratio));
  if (canvas.width === width && canvas.height === height) return false;
  canvas.width = width;
  canvas.height = height;
  return true;
}
