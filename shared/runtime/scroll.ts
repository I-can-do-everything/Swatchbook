import { prefersReducedMotion } from './media';
import { onFrame } from './ticker';
import { observeVisibility } from './visibility';

/**
 * Whether the browser runs CSS scroll-driven animations (`animation-timeline: view()`). Pieces
 * use them when it does and follow the scroll with `observeViewProgress` when it does not. False
 * on the server.
 */
export function supportsScrollTimeline(): boolean {
  return (
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('animation-timeline', 'view()')
  );
}

/**
 * How far `element` has travelled through the viewport: 0 when its top edge meets the bottom of
 * the viewport, 1 when its bottom edge leaves at the top. This is the progress of a CSS `view()`
 * timeline over its default range (`cover`), so a scripted fallback matches the native animation.
 */
export function viewProgress(element: Element): number {
  const box = element.getBoundingClientRect();
  const viewport = document.documentElement.clientHeight;
  const distance = viewport + box.height;
  if (distance <= 0) return 0;
  return Math.min(1, Math.max(0, (viewport - box.top) / distance));
}

/**
 * Calls `callback` with the element's view progress when it starts and when it may have changed.
 * It listens to scrolling and resizing only while the element is on screen, reports at most once
 * per frame, and reports once more as the element leaves, so the last value is 0 or 1.
 */
export function observeViewProgress(
  element: Element,
  callback: (progress: number) => void,
): () => void {
  let listening = false;
  let stopFrame: (() => void) | undefined;

  const report = () => {
    stopFrame?.();
    stopFrame = undefined;
    callback(viewProgress(element));
  };
  const schedule = () => {
    stopFrame ??= onFrame(report);
  };
  // Capture catches scrolling in any scroll container, not only the page.
  const listen = (on: boolean) => {
    if (on === listening) return;
    listening = on;
    if (on) {
      window.addEventListener('scroll', schedule, { capture: true, passive: true });
      window.addEventListener('resize', schedule, { passive: true });
    } else {
      window.removeEventListener('scroll', schedule, { capture: true });
      window.removeEventListener('resize', schedule);
    }
  };

  const stopVisibility = observeVisibility(element, (visible) => {
    listen(visible);
    report();
  });
  return () => {
    stopVisibility();
    listen(false);
    stopFrame?.();
    stopFrame = undefined;
  };
}

/**
 * Runs `update`, which changes the page, as a same-document view transition where the browser
 * has them, so the change animates with the piece's `::view-transition` styles. Without them, or
 * when the person prefers reduced motion, it runs `update` alone and the page changes at once;
 * a piece that needs motion there draws its own on an overlay. Resolves when the change is made.
 */
export async function runViewTransition(update: () => void | Promise<void>): Promise<void> {
  if (
    typeof document === 'undefined' ||
    typeof document.startViewTransition !== 'function' ||
    prefersReducedMotion()
  ) {
    await update();
    return;
  }
  await document.startViewTransition(update).updateCallbackDone;
}
