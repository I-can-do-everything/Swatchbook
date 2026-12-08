import { createGlSurface, type GlProgram, type GlSurface } from '../../../../shared/gl/surface';
import { holdAnimations, pageAnimations } from '../../../../shared/runtime/animation';
import {
  isDarkGround,
  type Rgba,
  readColors,
  relativeLuminance,
} from '../../../../shared/runtime/color';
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
import { arrivals, type Bloom, type Box, layOut, MAX_DROPS, MAX_STAINS, WARP } from './layout';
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

/**
 * The contrast the wash keeps the text at. The piece claims 4.5 to 1 (WCAG AA); the extra is
 * room for the dither and for rounding to 8-bit color.
 */
const RATIO = 4.7;
/** The most points the veil's arrival map holds; the map is smooth and the filter sharpens it. */
const MAP_POINTS = 40000;
/** The most pixels the veil shows the map at, drawn up from the coarse one. */
const FINE_POINTS = 2_400_000;
/** How long one slice of the map may take, in milliseconds, before the rest waits its turn. */
const SLICE_MS = 12;
/**
 * The brightness the reveal's keyframes pass through, evenly spaced, as in the stylesheet: about
 * 0.5 over a level that rises in a straight line from 0.05 to 1, so each 8-bit level of the map
 * is the same share of the reveal and the front moves in even steps of a few pixels.
 */
const BRIGHTNESS = [10, 3.448, 2.083, 1.493, 1.163, 0.952, 0.806, 0.699, 0.617, 0.552, 0.5];

/** The map's level for a point the ink reaches at `share` of the way through the reveal. */
function level(share: number): number {
  const at = Math.min(1, Math.max(0, share)) * (BRIGHTNESS.length - 1);
  const index = Math.min(BRIGHTNESS.length - 2, Math.floor(at));
  const from = BRIGHTNESS[index] ?? 1;
  const to = BRIGHTNESS[index + 1] ?? 1;
  // The filter sharpens round half: the point shows once brightness times level drops below it.
  return 0.5 / (from + (to - from) * (at - index));
}

const rgb = (color: Rgba): number[] => color.slice(0, 3);

/**
 * Runs `callback` in a task of its own as soon as the main thread is free, without waiting for
 * a frame, so work split into short tasks still ends quickly. Returns a function that cancels it.
 */
function soon(callback: () => void): () => void {
  const id = setTimeout(callback, 0);
  return () => clearTimeout(id);
}

/** The wash over the paper at a density, as `sbInkOver` lays it, in sRGB from 0 to 1. */
function over(paper: Rgba, ink: Rgba, density: number, dark: boolean): Rgba {
  const cover = 1 - Math.exp(-3.2 * density);
  return [0, 1, 2].map((channel) => {
    const under = paper[channel] ?? 0;
    const pigment = ink[channel] ?? 0;
    return dark ? under + (pigment - under) * cover : under * pigment ** density;
  }) as Rgba;
}

/** The density at which `ink` on `paper` reaches the luminance `need`, or 20 if it never does. */
function limit(paper: Rgba, ink: Rgba, need: number, dark: boolean): number {
  const fails = (density: number) => {
    const value = relativeLuminance(over(paper, ink, density, dark));
    return dark ? value > need : value < need;
  };
  if (!fails(20)) return 20;
  let low = 0;
  let high = 20;
  for (let step = 0; step < 30; step++) {
    const middle = (low + high) / 2;
    if (fails(middle)) high = middle;
    else low = middle;
  }
  return low;
}

/**
 * The text stays ordinary DOM text from start to end. The dried wash is drawn once, in WebGL,
 * behind it. Above it lies a veil: a grey map of when the ink reaches each point, worked out on
 * the CPU on a coarse grid and drawn up smoothly to the size of the piece (nothing is read back
 * from the GPU), under a CSS filter that turns it into a sharp mask. The veil shows the paper where the ink has not yet arrived and
 * lets the text and the wash through where it has; it blends with `lighten` over dark text, or
 * is inverted and blends with `darken` over pale text, so it never draws anything the page did
 * not already have.
 *
 * The times are view progress, set so a drop lands as its line comes `LAND` of the way down the
 * viewport and blooms while the line rises a fifth of it: the ink spreads where the eye is. If
 * the page cannot scroll the piece that far, the times are pulled in so every line still shows.
 *
 * The filter is a CSS animation that runs over the stretch of the scroll from the first drop to
 * the last point inked, on a view timeline where the browser has one. Where it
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
  // The filter goes on a box round the map, so it sharpens the map after it is scaled up smoothly
  // to the page, not before.
  const front = document.createElement('div');
  front.className = 'sb-ink-bleed__front';
  const map = document.createElement('canvas');
  map.className = 'sb-ink-bleed__map';
  front.append(map);
  // The map is worked out coarse, then drawn up to the page smoothly, so the sharpened edge is a
  // curve rather than a run of steps.
  const coarse = document.createElement('canvas');
  const cover = document.createElement('div');
  cover.className = 'sb-ink-bleed__cover';
  veil.append(front, cover);
  // The wash gets a layer of its own, because the surface fits its container's content box and
  // the piece has padding.
  const layer = document.createElement('div');
  layer.className = 'sb-ink-bleed__wash';
  layer.setAttribute('aria-hidden', 'true');
  element.append(layer, veil);
  const mapContext = map.getContext('2d');
  const coarseContext = coarse.getContext('2d');

  let scripted = false;
  let progress = 0;
  // The stretch of view progress the reveal runs over, from the first drop to the last point inked.
  let from = 0;
  let to = 1;
  let stopFollowing: (() => void) | undefined;
  let stopDraw: (() => void) | undefined;
  let stopMap: (() => void) | undefined;
  let destroyed = false;
  // What the wash and the map were last made from.
  let washed = '';
  let mapped = '';
  let mapping = '';

  // Made at the first draw, so a piece mounted and gone again within a frame builds nothing.
  let surface: GlSurface | null | undefined;
  let program: GlProgram | undefined;
  const drops = new Float32Array(MAX_DROPS * 4);
  const kinds = new Float32Array(MAX_DROPS * 2);
  const stains = new Float32Array(MAX_STAINS * 3);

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

  /** The furthest view progress the page can scroll the piece to. */
  function reachable(viewport: number): number {
    const page = document.scrollingElement ?? document.documentElement;
    const rest = Math.max(0, page.scrollHeight - page.scrollTop - page.clientHeight);
    const box = element.getBoundingClientRect();
    return Math.min(1, Math.max(0, (viewport - (box.top - rest)) / (viewport + box.height)));
  }

  /** Works out the arrival map a slice at a time, then calls `then`. */
  function fillMap(
    bloom: Bloom,
    width: number,
    height: number,
    key: string,
    then: () => void,
  ): void {
    stopMap?.();
    stopMap = undefined;
    mapping = key;
    if (!mapContext || !coarseContext) return;
    const step = Math.max(4, Math.ceil(Math.sqrt((width * height) / MAP_POINTS)));
    const columns = Math.ceil(width / step);
    const rows = Math.ceil(height / step);
    if (coarse.width !== columns || coarse.height !== rows) {
      coarse.width = columns;
      coarse.height = rows;
    }
    const scale = Math.min(1, Math.sqrt(FINE_POINTS / (width * height)));
    const fineWidth = Math.max(1, Math.round(width * scale));
    const fineHeight = Math.max(1, Math.round(height * scale));
    const image = coarseContext.createImageData(columns, rows);
    const times = new Float32Array(columns * rows);
    const at = arrivals(bloom);
    // Only the wash needs the map; past it the veil has nothing to hide.
    let left = Number.POSITIVE_INFINITY;
    let right = Number.NEGATIVE_INFINITY;
    let top = Number.POSITIVE_INFINITY;
    let bottom = Number.NEGATIVE_INFINITY;
    for (const drop of bloom.drops) {
      left = Math.min(left, drop.x - drop.radius);
      right = Math.max(right, drop.x + drop.radius);
      top = Math.min(top, drop.y - drop.radius);
      bottom = Math.max(bottom, drop.y + drop.radius);
    }
    const pad = WARP + 60;
    const first = bloom.drops[0]?.start ?? 0;
    let latest = first;
    let row = 0;
    const slice = () => {
      stopMap = undefined;
      const begun = performance.now();
      for (; row < rows; row++) {
        if (performance.now() - begun > SLICE_MS) {
          stopMap = soon(slice);
          return;
        }
        const y = (row + 0.5) * (height / rows);
        for (let column = 0; column < columns; column++) {
          const x = (column + 0.5) * (width / columns);
          const inside = x > left - pad && x < right + pad && y > top - pad && y < bottom + pad;
          // Outside the wash there is only paper, and the veil has nothing to hide.
          const t = inside ? at(x, y) : -1;
          times[row * columns + column] = t;
          if (t < bloom.last && t > latest) latest = t;
        }
      }
      stopMap = soon(finish);
    };
    const finish = () => {
      stopMap = undefined;
      // The reveal runs from the first drop to the last point any bloom reaches, so the map's 256
      // levels are spent on that stretch alone.
      from = first;
      to = Math.max(first + 0.01, latest);
      for (let index = 0; index < times.length; index++) {
        const t = times[index] ?? -1;
        const value = t < 0 ? 0 : Math.round(level((t - from) / (to - from)) * 255);
        image.data[index * 4] = value;
        image.data[index * 4 + 1] = value;
        image.data[index * 4 + 2] = value;
        image.data[index * 4 + 3] = 255;
      }
      coarseContext.putImageData(image, 0, 0);
      if (map.width !== fineWidth || map.height !== fineHeight) {
        map.width = fineWidth;
        map.height = fineHeight;
      }
      mapContext.imageSmoothingEnabled = true;
      mapContext.imageSmoothingQuality = 'high';
      mapContext.drawImage(coarse, 0, 0, fineWidth, fineHeight);
      element.style.setProperty('--sb-ink-bleed-from', String(from));
      element.style.setProperty('--sb-ink-bleed-to', String(to));
      mapped = key;
      mapping = '';
      stopMap = soon(() => {
        stopMap = undefined;
        then();
      });
    };
    stopMap = soon(slice);
  }

  function draw(): void {
    stopDraw = undefined;
    stale = false;
    const width = element.clientWidth;
    const height = element.clientHeight;
    if (width < 1 || height < 1) return;
    if (surface === undefined) {
      surface = createGlSurface(layer, {
        onRestore: () => {
          washed = '';
          schedule();
        },
        onResize: () => {
          washed = '';
          schedule();
        },
      });
      program = surface?.program(FRAGMENT);
      // The wash is drawn in a task of its own, so making the context and drawing are two short
      // tasks.
      if (surface && program) stopDraw = soon(draw);
      return;
    }
    if (!surface || !program) return;
    const [paper, text, wash, accent] = readColors(element, COLORS) as [Rgba, Rgba, Rgba, Rgba];
    const pale = isDarkGround(paper);
    const letters = relativeLuminance(text);
    const need = pale ? (letters + 0.05) / RATIO - 0.05 : RATIO * (letters + 0.05) - 0.05;
    const viewport = document.documentElement.clientHeight;
    const bloom = layOut(options.seed, textBox(), { width, height }, viewport, reachable(viewport));
    // A change that moves nothing, such as fonts that were already there, draws nothing.
    const key = JSON.stringify([
      width,
      height,
      paper,
      text,
      wash,
      accent,
      options.intensity,
      bloom,
    ]);
    const still = prefersReducedMotion();
    if (key === mapping || (key === washed && (still || key === mapped))) return;
    const dry = () => {
      if (key !== washed) paint(bloom, paper, wash, accent, pale, need, width, height);
      washed = key;
      // The veil shows with the wash it lies on. Its animation starts as it shows, and is held at
      // once where the script moves it.
      element.toggleAttribute('data-sb-ink-pale', pale);
      element.setAttribute('data-sb-ink-ready', '');
      if (scripted) hold(progress);
    };
    // The map comes first and the wash after it, so the work ends with the drawing. Under
    // reduced motion the veil is not shown, so its map waits until motion is allowed.
    if (still || key === mapped) dry();
    else fillMap(bloom, width, height, key, dry);
  }

  /** Draws the dried wash. */
  function paint(
    bloom: Bloom,
    paper: Rgba,
    wash: Rgba,
    accent: Rgba,
    pale: boolean,
    need: number,
    width: number,
    height: number,
  ): void {
    if (!surface || !program) return;
    drops.fill(0);
    kinds.fill(0);
    stains.fill(0);
    for (const [index, stain] of bloom.stains.slice(0, MAX_STAINS).entries()) {
      stains.set([stain.x, stain.y, stain.radius], index * 3);
    }
    for (const [index, drop] of bloom.drops.entries()) {
      drops.set([drop.x, drop.y, drop.start, drop.radius], index * 4);
      kinds.set([drop.load, drop.wet], index * 2);
    }
    program
      .set('uSize', [width, height])
      .set('uCount', bloom.drops.length)
      .set('uDrop', drops)
      .set('uKind', kinds)
      .set('uStains', Math.min(MAX_STAINS, bloom.stains.length))
      .set('uStain', stains)
      .set('uPace', bloom.pace)
      .set('uReach', bloom.reach)
      .set('uFiber', bloom.fiber)
      .set('uSeed', bloom.seed)
      .set('uPaper', rgb(paper))
      .set('uWash', rgb(wash))
      .set('uAccent', rgb(accent))
      .set('uDark', pale ? 1 : 0)
      .set('uLoad', 0.15 + 0.5 * options.intensity)
      .set('uGrain', pale ? 0.3 : 0.25)
      .set('uLimit', [limit(paper, wash, need, pale), limit(paper, accent, need, pale)])
      .set('uNeed', need);
    surface.draw(program);
    const [r, g, b] = rgb(paper).map((value) => Math.round((pale ? 1 - value : value) * 255));
    cover.style.backgroundColor = `rgb(${r} ${g} ${b})`;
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
    stopDraw?.();
    stopDraw = first
      ? nextFrame(() => {
          first = false;
          stopDraw = nextFrame(draw);
        })
      : nextFrame(draw);
  }

  // The animation lasts a nominal second and runs over the reveal's stretch of progress, so the
  // middle of the stretch is half a second in.
  const hold = (value: number) => {
    progress = Math.min(1, Math.max(0, value));
    holdAnimations(element, Math.min(1, Math.max(0, (progress - from) / (to - from))));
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
    onReducedMotionChange(() => {
      apply();
      schedule();
    }),
    onThemeChange(() => schedule()),
    // The text rewraps when its box changes, as when a font arrives, and the wash follows it.
    observeSize(element, () => schedule()),
    // The page's length sets how far it can scroll the piece.
    observeSize(document.documentElement, () => schedule()),
  ];
  // The viewport's height sets the times too.
  const onResize = () => schedule();
  window.addEventListener('resize', onResize, { passive: true });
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
      stopMap?.();
      stopFollowing?.();
      for (const stop of stops) stop();
      element.removeEventListener('animationstart', onStart);
      window.removeEventListener('resize', onResize);
      element.removeAttribute('data-sb-scroll');
      element.removeAttribute('data-sb-ink-ready');
      element.removeAttribute('data-sb-ink-pale');
      element.style.removeProperty('--sb-ink-bleed-from');
      element.style.removeProperty('--sb-ink-bleed-to');
      surface?.destroy();
      layer.remove();
      veil.remove();
      releaseRoot();
    },
  };
}
