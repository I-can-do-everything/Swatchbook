import { holdAnimations, pageAnimations } from '../../../../shared/runtime/animation';
import { onReducedMotionChange, prefersReducedMotion } from '../../../../shared/runtime/media';
import {
  claimRoot,
  type OptionsInput,
  type PieceInstance,
  withDefaults,
} from '../../../../shared/runtime/options';
import {
  observeViewProgress,
  supportsScrollTimeline,
  viewProgress,
} from '../../../../shared/runtime/scroll';

export interface __Pascal__Options {
  /**
   * Holds the effect at this point of the scroll, from 0 as the piece enters at the bottom of
   * the viewport to 1 as it leaves at the top. Left unset, the piece follows the page.
   */
  progress: number | undefined;
  intensity: number;
}

export const defaults: __Pascal__Options = {
  progress: undefined,
  intensity: 0.6,
};

/**
 * The animation lives in the stylesheet and runs on a CSS view timeline where the browser has
 * one. The script steps in only when a fixed progress is set or the browser has no scroll-driven
 * animations: it then marks the piece with `data-sb-scroll`, which takes the animations off the
 * view timeline, and holds them at the scroll progress itself.
 */
export function mount(
  element: HTMLElement,
  input: OptionsInput<__Pascal__Options> = {},
): PieceInstance<__Pascal__Options> {
  let options = withDefaults(defaults, input);
  const releaseRoot = claimRoot(element, 'sb-__slug__');
  const rule = document.createElement('span');
  rule.className = 'sb-__slug____rule';
  rule.setAttribute('aria-hidden', 'true');
  element.append(rule);

  let scripted = false;
  let progress = 0;
  let stopFollowing: (() => void) | undefined;

  // The animations last a nominal second, so a progress of 0.4 is 0.4 seconds in.
  const hold = (value: number) => {
    progress = Math.min(1, Math.max(0, value));
    holdAnimations(element, progress);
  };

  function apply(): void {
    element.style.setProperty('--sb-__slug__-lift', `${(options.intensity * 4).toFixed(2)}rem`);
    stopFollowing?.();
    stopFollowing = undefined;
    const fixed = options.progress;
    const wasScripted = scripted;
    scripted = fixed !== undefined || !supportsScrollTimeline();
    if (scripted) {
      element.setAttribute('data-sb-scroll', '');
      hold(fixed ?? viewProgress(element));
      // Under reduced motion there is nothing to move, so there is nothing to listen to.
      if (fixed === undefined && !prefersReducedMotion()) {
        stopFollowing = observeViewProgress(element, hold);
      }
    } else {
      element.removeAttribute('data-sb-scroll');
      // Animations the script paused stay paused on the view timeline until played again.
      if (wasScripted) {
        for (const animation of element.getAnimations({ subtree: true })) {
          if (animation.playState === 'paused') animation.play();
        }
      }
    }
  }

  // Content added later, such as a framework re-rendering children, starts new animations.
  const onStart = () => {
    if (scripted && pageAnimations(element).some((animation) => animation.playState !== 'paused'))
      hold(progress);
  };
  element.addEventListener('animationstart', onStart);
  const stopMotion = onReducedMotionChange(() => apply());
  apply();

  return {
    update(next) {
      options = withDefaults(defaults, next);
      apply();
    },
    destroy() {
      stopFollowing?.();
      stopMotion();
      element.removeEventListener('animationstart', onStart);
      element.removeAttribute('data-sb-scroll');
      element.style.removeProperty('--sb-__slug__-lift');
      rule.remove();
      releaseRoot();
    },
  };
}
