import { onMediaChange } from './media';
import { nextFrame } from './ticker';

type ThemeCallback = () => void;

const callbacks = new Set<ThemeCallback>();
let stopMedia: (() => void) | undefined;
let observer: MutationObserver | undefined;
let cancelPending: (() => void) | undefined;

// Sites switch themes by changing a class or data attribute on <html> or <body>, or by
// following the system setting. Watching both covers the common cases without polling.
const THEME_ATTRIBUTES = ['class', 'style', 'data-theme', 'data-mode', 'data-color-scheme'];

function notify(): void {
  // Several attributes often change together, so the callbacks run once on the next frame.
  cancelPending ??= nextFrame(() => {
    cancelPending = undefined;
    for (const callback of callbacks) callback();
  });
}

/**
 * Calls `callback` after the page's theme may have changed, so a piece can read its colors again.
 * One media listener and one MutationObserver serve every piece.
 */
export function onThemeChange(callback: ThemeCallback): () => void {
  if (typeof document === 'undefined') return () => {};
  if (callbacks.size === 0) {
    stopMedia = onMediaChange('(prefers-color-scheme: dark)', notify);
    if (typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(notify);
      const options = { attributes: true, attributeFilter: THEME_ATTRIBUTES };
      observer.observe(document.documentElement, options);
      if (document.body) observer.observe(document.body, options);
    }
  }
  callbacks.add(callback);
  return () => {
    if (!callbacks.delete(callback) || callbacks.size > 0) return;
    stopMedia?.();
    stopMedia = undefined;
    observer?.disconnect();
    observer = undefined;
    cancelPending?.();
    cancelPending = undefined;
  };
}
