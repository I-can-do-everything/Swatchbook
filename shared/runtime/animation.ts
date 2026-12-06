import { isPageHidden, observeVisibility, onPageVisibility } from './visibility';

export interface AnimationSettings {
  /**
   * A fixed time in seconds. When set, every animation holds the frame it shows that many
   * seconds after it began, delay included, and does not move.
   */
  time?: number | undefined;
  paused?: boolean | undefined;
  /** Multiplies how fast the animations play. */
  speed?: number | undefined;
}

export interface AnimationControl {
  /** Changes time, pause or speed. Settings left out keep their value. */
  set(settings: AnimationSettings): void;
  /** Applies the current state again, for example after a re-render started new animations. */
  refresh(): void;
  destroy(): void;
}

/**
 * Animations that run on the page's clock. CSS transitions are left alone because they answer
 * a person's action and end on their own, and scroll-driven animations because they only move
 * when the page scrolls.
 */
function timeBased(animation: Animation): boolean {
  return (
    animation.timeline === document.timeline &&
    !('transitionProperty' in animation) &&
    animation.playState !== 'idle'
  );
}

/** The time-based animations on `element` and everything inside it. */
export function pageAnimations(element: Element): Animation[] {
  if (typeof element.getAnimations !== 'function') return [];
  return element.getAnimations({ subtree: true }).filter(timeBased);
}

/**
 * Holds every time-based animation inside `element` at `time` seconds after it began. The
 * harness uses it for pieces that have no `time` prop; pieces use `controlAnimations`.
 */
export function holdAnimations(element: Element, time: number): void {
  for (const animation of pageAnimations(element)) {
    animation.pause();
    animation.currentTime = time * 1000;
  }
}

/**
 * Controls the CSS animations (and Web Animations) of a piece the way `createLoop` controls a
 * frame loop: they play only while the element is on screen, the tab is visible and the piece is
 * not paused, they hold one frame when a fixed time is set, and they follow `speed`.
 *
 * Reduced motion is the stylesheet's job: a `prefers-reduced-motion: reduce` rule removes the
 * animations and leaves the designed still state. Once this controls an animation, pause and play
 * come only from here, so the stylesheet should not set `animation-play-state` itself.
 */
export function controlAnimations(
  element: Element,
  initial: AnimationSettings = {},
): AnimationControl {
  const settings = {
    time: initial.time,
    paused: initial.paused ?? false,
    speed: initial.speed ?? 1,
  };
  // Until the first visibility report the element counts as off screen, so nothing runs unseen.
  let onScreen = false;
  let pageHidden = isPageHidden();
  let destroyed = false;
  const held = new Set<Animation>();

  function apply(): void {
    if (destroyed) return;
    const run = onScreen && !pageHidden && !settings.paused;
    for (const animation of pageAnimations(element)) {
      if (animation.playbackRate !== settings.speed) animation.playbackRate = settings.speed;
      if (settings.time !== undefined) {
        animation.pause();
        animation.currentTime = settings.time * 1000;
        held.add(animation);
      } else if (!run) {
        if (animation.playState === 'running') {
          animation.pause();
          held.add(animation);
        }
      } else if (held.delete(animation) && animation.playState === 'paused') {
        animation.play();
      }
    }
  }

  // An animation that starts later, on an element added or restyled after mount, joins in.
  const onStart = () => apply();
  element.addEventListener('animationstart', onStart);
  const unwatch = [
    observeVisibility(element, (visible) => {
      onScreen = visible;
      apply();
    }),
    onPageVisibility((hidden) => {
      pageHidden = hidden;
      apply();
    }),
  ];
  apply();

  return {
    set(next) {
      if ('time' in next) settings.time = next.time;
      if (next.paused !== undefined) settings.paused = next.paused;
      if (next.speed !== undefined) settings.speed = next.speed;
      apply();
    },
    refresh: apply,
    destroy() {
      destroyed = true;
      element.removeEventListener('animationstart', onStart);
      for (const off of unwatch) off();
      for (const animation of new Set([...held, ...pageAnimations(element)])) {
        animation.playbackRate = 1;
        if (held.has(animation) && animation.playState === 'paused') animation.play();
      }
      held.clear();
    },
  };
}
