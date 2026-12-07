import { createGlSurface, type GlProgram, type GlSurface } from '../../../../shared/gl/surface';
import { holdAnimations, pageAnimations } from '../../../../shared/runtime/animation';
import { type Rgba, readColors } from '../../../../shared/runtime/color';
import { onReducedMotionChange, prefersReducedMotion } from '../../../../shared/runtime/media';
import {
  claimRoot,
  type OptionsInput,
  type PieceInstance,
  withDefaults,
} from '../../../../shared/runtime/options';
import { observeSize } from '../../../../shared/runtime/resize';
import {
  observeViewProgress,
  supportsScrollTimeline,
  viewProgress,
} from '../../../../shared/runtime/scroll';
import { onThemeChange } from '../../../../shared/runtime/theme';
import { nextFrame } from '../../../../shared/runtime/ticker';
import { observeVisibility } from '../../../../shared/runtime/visibility';
import { type Box, layOut, MAX_DROPS } from './layout';
import { FRAGMENT } from './shader';

export interface InkBleedOptions {
  /** Seed for where the drops land: the same seed always draws the same blooms. */
  seed: number;
  /**
   * Holds the effect at this point of the scroll, from 0 as the piece enters at the bottom of
   * the viewport to 1 as it leaves at the top. Left unset, the piece follows the page.
   */
  progress: number | undefined;
  intensity: number;
}

export const defaults: InkBleedOptions = {
  seed: 1,
  progress: undefined,
  intensity: 0.6,
};

const COLORS = [
  'var(--sb-ink-bleed-paper)',
  'var(--sb-ink-bleed-text)',
  'var(--sb-ink-bleed-wash)',
  'var(--sb-ink-bleed-accent)',
];

const rgb = (color: Rgba): number[] => color.slice(0, 3);
const luminance = ([r, g, b]: Rgba): number =>
  0.2126 * r ** 2.2 + 0.7152 * g ** 2.2 + 0.0722 * b ** 2.2;

/**
 * The text stays ordinary DOM text from start to end. The dried wash is drawn once, in WebGL,
 * behind it. Above it lies a veil: a grey map of when the ink reaches each point, copied out of
 * the same WebGL context, under a CSS filter that turns it into a sharp mask. The veil shows the
 * paper where the ink has not yet arrived and lets the text and the wash through where it has;
 * it blends with `lighten` over dark text, or is inverted and blends with `darken` over pale
 * text, so it never draws anything the page did not already have.
 *
 * The filter is a CSS animation that runs on a view timeline where the browser has one. Where it
 * does not, or when a fixed progress is set, the script marks the piece with `data-sb-scroll`,
 * which takes the animation off the view timeline, and holds it at the scroll progress itself, so
 * both paths draw the same picture. Under reduced motion the veil is gone and the text sits on
 * the dried wash.
 */
export function mount(
  element: HTMLElement,
  input: OptionsInput<InkBleedOptions> = {},
): PieceInstance<InkBleedOptions> {
  let options = withDefaults(defaults, input);
  const releaseRoot = claimRoot(element, 'sb-ink-bleed');
  const veil = document.createElement('div');
  veil.className = 'sb-ink-bleed__veil';
  veil.setAttribute('aria-hidden', 'true');
  const map = document.createElement('canvas');
  map.className = 'sb-ink-bleed__map';
  const cover = document.createElement('div');
  cover.className = 'sb-ink-bleed__cover';
  veil.append(map, cover);
  // The wash gets a layer of its own, because the surface fits its container's content box and
  // the piece has padding.
  const layer = document.createElement('div');
  layer.className = 'sb-ink-bleed__wash';
  layer.setAttribute('aria-hidden', 'true');
  element.append(layer, veil);
  const mapContext = map.getContext('2d');

  let scripted = false;
  let progress = 0;
  let stopFollowing: (() => void) | undefined;
  let stopDraw: (() => void) | undefined;
  let destroyed = false;

  // Made at the first draw, so a piece mounted and gone again within a frame builds nothing.
  let surface: GlSurface | null | undefined;
  let program: GlProgram | undefined;
  const drops = new Float32Array(MAX_DROPS * 4);

  /** The box the text takes up, from the piece's own children, in CSS pixels. */
  function textBox(): Box {
    const frame = element.getBoundingClientRect();
    let left = Number.POSITIVE_INFINITY;
    let top = Number.POSITIVE_INFINITY;
    let right = Number.NEGATIVE_INFINITY;
    let bottom = Number.NEGATIVE_INFINITY;
    for (const child of Array.from(element.children)) {
      if (child === veil || child === layer) continue;
      const box = child.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      left = Math.min(left, box.left - frame.left);
      top = Math.min(top, box.top - frame.top);
      right = Math.max(right, box.right - frame.left);
      bottom = Math.max(bottom, box.bottom - frame.top);
    }
    if (left < right && top < bottom) {
      return { x: left, y: top, width: right - left, height: bottom - top };
    }
    // With nothing inside, the middle of the piece is washed.
    const width = element.clientWidth;
    const height = element.clientHeight;
    return { x: width * 0.2, y: height * 0.25, width: width * 0.6, height: height * 0.5 };
  }

  function draw(): void {
    stopDraw = undefined;
    stale = false;
    const width = element.clientWidth;
    const height = element.clientHeight;
    if (!mapContext || width < 1 || height < 1) return;
    if (surface === undefined) {
      surface = createGlSurface(layer, {
        onRestore: () => schedule(),
        onResize: () => schedule(),
      });
      program = surface?.program(FRAGMENT);
    }
    if (!surface || !program) return;
    const [paper, text, wash, accent] = readColors(element, COLORS) as [Rgba, Rgba, Rgba, Rgba];
    const pale = luminance(text) > luminance(paper);
    const box = textBox();
    const bloom = layOut(options.seed, box);
    drops.fill(0);
    bloom.drops.forEach((drop, index) => {
      drops.set([drop.x, height - drop.y, drop.start, drop.pigment], index * 4);
    });
    program
      .set('uSize', [width, height])
      .set('uBox', [box.x, height - box.y - box.height, box.x + box.width, height - box.y])
      .set('uMargin', bloom.margin)
      .set('uCount', bloom.drops.length)
      .set('uDrop', drops)
      .set('uPace', bloom.pace)
      .set('uSpan', bloom.span)
      .set('uFiber', bloom.fiber)
      .set('uSeed', [(options.seed * 13) % 997, (options.seed * 7) % 991])
      .set('uPaper', rgb(paper))
      .set('uWash', rgb(wash))
      .set('uAccent', rgb(accent))
      .set('uLetters', rgb(text))
      .set('uDark', pale ? 1 : 0)
      .set('uLoad', 0.12 + 0.4 * options.intensity)
      .set('uMode', 0);
    // The map is smooth, so half the resolution is enough under the filter.
    surface.setScale(0.5);
    surface.draw(program);
    if (!surface.ready) return;
    const mapWidth = surface.width;
    const mapHeight = surface.height;
    if (map.width !== mapWidth || map.height !== mapHeight) {
      map.width = mapWidth;
      map.height = mapHeight;
    }
    // A WebGL canvas can be copied until the frame is shown, so this reads the map just drawn.
    mapContext.drawImage(surface.canvas, 0, 0, mapWidth, mapHeight);
    program.set('uMode', 1);
    surface.setScale(1);
    surface.draw(program);
    const [r, g, b] = rgb(paper).map((value) => Math.round((pale ? 1 - value : value) * 255));
    cover.style.backgroundColor = `rgb(${r} ${g} ${b})`;
    element.toggleAttribute('data-sb-ink-pale', pale);
    element.setAttribute('data-sb-ink-ready', '');
  }

  // The wash is drawn the first time the piece is on screen, and again after a change, then not
  // at all while the page scrolls. The first draw waits one more frame, so a piece mounted and
  // removed at once, as a router may do, never builds its shader.
  let onScreen = false;
  let stale = true;
  let first = true;
  function schedule(): void {
    stale = true;
    if (destroyed || !onScreen) return;
    stopDraw ??= first
      ? nextFrame(() => {
          first = false;
          stopDraw = nextFrame(draw);
        })
      : nextFrame(draw);
  }

  // The animation lasts a nominal second, so a progress of 0.4 is 0.4 seconds in.
  const hold = (value: number) => {
    progress = Math.min(1, Math.max(0, value));
    holdAnimations(element, progress);
  };

  function apply(): void {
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
  const stops = [
    observeVisibility(element, (visible) => {
      onScreen = visible;
      if (visible && stale) schedule();
    }),
    onReducedMotionChange(() => apply()),
    onThemeChange(() => schedule()),
    // The text rewraps when its box changes, as when a font arrives, and the wash follows it.
    observeSize(element, () => schedule()),
  ];
  document.fonts?.ready.then(() => schedule());
  apply();
  schedule();

  return {
    update(next) {
      const before = options;
      options = withDefaults(defaults, next);
      if (options.seed !== before.seed || options.intensity !== before.intensity) schedule();
      apply();
    },
    destroy() {
      destroyed = true;
      stopDraw?.();
      stopFollowing?.();
      for (const stop of stops) stop();
      element.removeEventListener('animationstart', onStart);
      element.removeAttribute('data-sb-scroll');
      element.removeAttribute('data-sb-ink-ready');
      element.removeAttribute('data-sb-ink-pale');
      surface?.destroy();
      layer.remove();
      veil.remove();
      releaseRoot();
    },
  };
}
