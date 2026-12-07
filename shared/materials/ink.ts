import type { Rgba } from '../runtime/color';
import type { Random } from '../runtime/random';
import { createField, type Field, insideDistance, maskFromPath, scratchContext } from './field';
import type { Point } from './line';
import { fbm, type NoiseSeed } from './noise';

export interface WashOptions {
  /** Device pixels per CSS pixel. */
  ratio: number;
  seed?: NoiseSeed;
  /** The direction of the paper's fibers, in radians. Blooms and grains run along them. */
  fiber?: number;
  /**
   * How wet the paper was, as how far water and pigment run past the brushed shape, in CSS
   * pixels. Under about 4 the wash dries with a crisp, smooth edge; from about 8 it blooms past
   * the edge in pale lobes that dry to a soft tide line.
   */
  bleed?: number;
  /** 0 to 1: the dark band pigment leaves along the edge, where the wash dried last. */
  wetEdge?: number;
  /** 0 to 1: pigment settling into the paper's hollows, most in pale and pooled washes. */
  granulation?: number;
  /** 0 to 1: how unevenly the wash was laid, pooled in places and thin in others. */
  flow?: number;
  /**
   * Pigment load in the body of the wash; 1 gives the ink's own color on white. A function of
   * the point (CSS pixels, in the path's coordinates) lays a graded wash.
   */
  load?: number | ((x: number, y: number) => number);
}

export interface Wash {
  /** Pigment density per device pixel; 0 is clean paper. */
  density: Field;
  /** Where the field lies, in CSS pixels. */
  x: number;
  y: number;
  width: number;
  height: number;
}

const smooth = (edge0: number, edge1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/**
 * Pigment density at `x`, `y` (CSS pixels) of a wash whose brushed shape has signed distance
 * `sd` there (negative inside). `sbInkWash` in `ink-glsl.ts` is the same math, line for line.
 *
 * - The wash stops at a front a little past the brush, along a line that wanders slowly and is
 *   rough only at the scale of the paper's tooth, so a dry edge is crisp but smooth.
 * - As the edge dries first, water flows out to it and carries pigment, which is left as a dark
 *   band a few pixels wide along the edge, wider in places, and the body it came from dries
 *   lighter and even (Curtis and others call this edge darkening). A wetter sheet keeps the
 *   edge open longer and the band is weaker.
 * - On damp paper the water runs on past the front and carries some pigment with it: a pale
 *   bloom in lobes about as wide as it reaches, longer along the fibers, whose outer edge is
 *   scalloped, feathered along the fibers, and dries to a soft tide line where the pigment it
 *   carried was left. This is the backrun, or cauliflower, of a wet-into-wet wash.
 * - Heavy pigment granulates: grains settle into the hollows of the sheet, which run with its
 *   fibers, and gather in clumps, so about a quarter of the paper holds most of them. They
 *   show most in a pale wash and where the wash pooled, because the water stood longest there.
 */
function washAt(
  sd: number,
  x: number,
  y: number,
  seed: NoiseSeed,
  cos: number,
  sin: number,
  bleed: number,
  wetEdge: number,
  granulation: number,
  flow: number,
  load: number,
  aa: number,
): number {
  const s = (k: number): NoiseSeed => [seed[0] + k, seed[1] + k];
  const u = x * cos + y * sin;
  const v = y * cos - x * sin;
  const e =
    sd -
    bleed * 0.3 +
    (fbm(x / 28, y / 28, seed, 2) - 0.5) * (2 + bleed * 0.5) +
    (fbm(x / 2.5, y / 2.5, s(5), 2) - 0.5) * 0.8;
  const soft = aa + bleed * 0.3;
  const body = 1 - smooth(-soft, soft, e);
  const out = Math.max(e, 0);
  const reach =
    bleed *
    (0.35 +
      fbm(u / (bleed * 1.2 + 1), v / (bleed * 0.8 + 1), s(31), 2) +
      0.3 * (fbm(x / (bleed * 0.4 + 1), y / (bleed * 0.4 + 1), s(37), 2) - 0.5));
  const w = 0.8 + bleed * 0.05;
  const tide = Math.exp(-(((reach - w - out) / (1.2 + bleed * 0.06)) ** 2));
  const fringe =
    smooth(5, 14, bleed) *
    (1 - smooth(reach - w, reach + w, out)) *
    (0.6 - 0.45 * Math.min(1, out / (reach + 1e-3)) + 0.5 * tide);
  const inside = Math.max(-e, 0);
  const band = (1.5 + 3 * wetEdge) * (0.6 + 0.8 * fbm(x / 14, y / 14, s(3), 1)) + bleed * 0.1;
  const rim =
    (wetEdge / (1 + bleed * 0.06)) *
    (1 - smooth(band * 0.3, band * 1.3, inside)) *
    (0.6 + 0.6 * Math.exp(-inside / (band * 0.25)));
  const pooled = Math.max(0.1, 1 - flow + 2 * flow * fbm(x / 60 + 9, y / 60 + 4, seed, 3));
  const base = load * pooled * (1 - 0.35 * wetEdge);
  // A fine grain whose threshold drops in clumps and along the hollows between fibers, so grains
  // gather there; on average they hold 30% of the paper, which `- 0.475` balances.
  const settle = 1.1 - 0.65 * fbm(x / 16, y / 16, s(23), 2) - 0.3 * fbm(u / 12, v / 2.4, s(51), 2);
  // The grain's lattice is turned off the pixel grid, so value noise does not show its squares.
  const grains = smooth(
    settle - 0.22,
    settle + 0.22,
    fbm((x * 0.8 - y * 0.6) / 2.2, (x * 0.6 + y * 0.8) / 2.2, s(71), 2),
  );
  const settled = 1 + granulation * pooled * (1.4 - Math.min(1, base)) * (grains * 1.6 - 0.475);
  return (body * (base + load * rim * 1.6) + (1 - body) * load * fringe) * Math.max(0, settled);
}

/**
 * A watercolor or ink wash brushed into `path`, as a pigment density field. The parts follow
 * what pigment does in water on paper, as Curtis and others described in "Computer-Generated
 * Watercolor" (SIGGRAPH 1997), simplified to run once on a canvas: see `washAt`. The shape's
 * signed distance comes from two chamfer distance transforms of its mask, so the canvas and the
 * shader, which takes a distance function, draw the same wash.
 *
 * The work is per pixel: render once, then draw with `washImage`.
 */
export function inkWash(
  path: Path2D,
  bounds: { x: number; y: number; width: number; height: number },
  options: WashOptions,
): Wash {
  const { ratio } = options;
  const seed = options.seed ?? [0, 0];
  const fiber = options.fiber ?? 0;
  const bleed = options.bleed ?? 6;
  const load = options.load ?? 0.55;
  const loadAt = typeof load === 'function' ? load : () => load;
  const pad = Math.ceil(bleed * 1.6 + 6);
  const width = bounds.width + pad * 2;
  const height = bounds.height + pad * 2;
  const moved = new Path2D();
  moved.addPath(path, new DOMMatrix().translateSelf(pad - bounds.x, pad - bounds.y));
  const mask = maskFromPath(moved, width, height, ratio);
  const inside = insideDistance(mask);
  const outside = insideDistance({ ...mask, data: mask.data.map((value) => 1 - value) }, 0.5, true);
  const density = createField(mask.width, mask.height);
  const far = bleed * 1.5 + 4;
  for (let index = 0; index < density.data.length; index++) {
    const sd = ((outside.data[index] ?? 0) - (inside.data[index] ?? 0)) / ratio;
    if (sd > far) continue;
    const x = (index % mask.width) / ratio;
    const y = Math.floor(index / mask.width) / ratio;
    density.data[index] = washAt(
      sd,
      x,
      y,
      seed,
      Math.cos(fiber),
      Math.sin(fiber),
      bleed,
      options.wetEdge ?? 0.55,
      options.granulation ?? 0.35,
      options.flow ?? 0.4,
      loadAt(x + bounds.x - pad, y + bounds.y - pad),
      0.5 / ratio,
    );
  }
  return { density, x: bounds.x - pad, y: bounds.y - pad, width, height };
}

/**
 * How a wash is laid over the paper. On light stock watercolor is transparent: each channel of
 * the paper is filtered by the pigment, more with more pigment (Beer–Lambert), so drawing the
 * image with `multiply` glazes it over whatever is beneath. On dark stock only pale, opaque ink
 * shows, as white ink or gouache does on black paper, so the image carries coverage as alpha and
 * is drawn over: more pigment covers more, and the wet edge reads as a paler rim.
 */
export function inkStyle(dark: boolean): GlobalCompositeOperation {
  return dark ? 'source-over' : 'multiply';
}

/**
 * How fast pale ink covers dark stock as pigment builds up. Gouache and white ink are opaque, so
 * a normal load covers most of the paper and a wash reads as paint, not as a grey film; the rim,
 * with more pigment, covers fully and reads paler than the body.
 */
const OPACITY = 3.2;

/** The color a density of `ink` gives: transmittance on light stock, coverage on dark. */
export function inkTransmit(ink: Rgba, density: number, dark: boolean): Rgba {
  if (dark) return [ink[0], ink[1], ink[2], 1 - Math.exp(-OPACITY * density)];
  return [ink[0] ** density, ink[1] ** density, ink[2] ** density, 1];
}

/** Renders a wash in an ink, to draw at the wash's place with `inkStyle`. */
export function washImage(wash: Wash, ink: Rgba, dark: boolean): HTMLCanvasElement {
  const { density } = wash;
  const context = scratchContext(density.width, density.height);
  const image = context.createImageData(density.width, density.height);
  for (let index = 0; index < density.data.length; index++) {
    image.data.set(
      inkTransmit(ink, density.data[index] ?? 0, dark).map((value) => value * 255),
      index * 4,
    );
  }
  context.putImageData(image, 0, 0);
  return context.canvas;
}

/** Draws a wash made by `inkWash` in `ink`. The context should be scaled to CSS pixels. */
export function drawWash(
  context: CanvasRenderingContext2D,
  wash: Wash,
  ink: Rgba,
  dark: boolean,
): void {
  context.save();
  context.globalCompositeOperation = inkStyle(dark);
  context.drawImage(washImage(wash, ink, dark), wash.x, wash.y, wash.width, wash.height);
  context.restore();
}

export interface BristleOptions {
  random: Random;
  /** Width of the brush at full pressure, in CSS pixels. */
  width: number;
  /** Pressure from 0 to 1 along the stroke, `at` from 0 to 1. Defaults to a press and a lift. */
  pressure?: (at: number) => number;
  /** How many hairs leave a trace. */
  bristles?: number;
  /** 0 to 1: how soon hairs run out of ink. 0 is a loaded brush, 1 a nearly dry one. */
  dryness?: number;
}

/** A brush that lands, holds and lifts: wide early, tapering to a point at the end. */
export const pressAndLift = (at: number) => Math.min(1, at / 0.06) ** 0.6 * (1 - at ** 3 * 0.75);

/**
 * A dry-brush stroke along `points`, drawn as separate hairs, after Strassmann's "Hairy
 * Brushes" (SIGGRAPH 1986). Each hair carries its own ink and runs dry on its own, the hairs at
 * the edges first, so a fast sumi stroke breaks into white streaks along its length, which a
 * stroked line with a texture over it never does. Set the stroke style first.
 */
export function drawBristles(
  context: CanvasRenderingContext2D,
  points: readonly Point[],
  options: BristleOptions,
): void {
  const { random, width } = options;
  const pressure = options.pressure ?? pressAndLift;
  const count = options.bristles ?? 36;
  const dryness = options.dryness ?? 0.45;
  // Resample to about one point per pixel, with the normal at each.
  const samples: Array<{ x: number; y: number; nx: number; ny: number; at: number }> = [];
  let total = 0;
  const lengths = [0];
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1] as Point;
    const b = points[index] as Point;
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    lengths.push(total);
  }
  const steps = Math.max(2, Math.ceil(total));
  let segment = 1;
  for (let step = 0; step <= steps; step++) {
    const distance = (step / steps) * total;
    while (segment < points.length - 1 && (lengths[segment] ?? 0) < distance) segment++;
    const a = points[segment - 1] as Point;
    const b = points[segment] as Point;
    const span = (lengths[segment] ?? 0) - (lengths[segment - 1] ?? 0) || 1;
    const t = (distance - (lengths[segment - 1] ?? 0)) / span;
    const dx = (b[0] - a[0]) / span;
    const dy = (b[1] - a[1]) / span;
    samples.push({
      x: a[0] + (b[0] - a[0]) * t,
      y: a[1] + (b[1] - a[1]) * t,
      nx: -dy,
      ny: dx,
      at: step / steps,
    });
  }
  const seed: NoiseSeed = [random.int(-4096, 4096), random.int(-4096, 4096)];
  const hair = Math.max(0.6, (width / count) * 1.5);
  for (let index = 0; index < count; index++) {
    const lane = (index + random.range(0.2, 0.8)) / count - 0.5;
    // Hairs at the edge of the brush hold less ink and run dry first.
    const load = 1 - dryness * (0.35 + Math.abs(lane) * 1.3) * random.range(0.6, 1.2);
    const runs: Array<Array<[number, number]>> = [];
    let run: Array<[number, number]> | null = null;
    for (const { x, y, nx, ny, at } of samples) {
      const press = pressure(at);
      // Under light pressure only the middle hairs touch the paper.
      const touching = Math.abs(lane) < press * 0.5 + 0.02;
      // Ink runs out along the stroke and catches on the paper's tooth, so a drying hair skips
      // in short streaks: the "flying white" of a fast sumi stroke.
      const ink =
        load - at * dryness * 1.2 + (fbm((at * total) / 6, index * 3.1, seed, 2) - 0.5) * 1.4;
      if (touching && ink > 0.3) {
        const offset = lane * width * press;
        if (!run) {
          run = [];
          runs.push(run);
        }
        run.push([x + nx * offset, y + ny * offset]);
      } else {
        run = null;
      }
    }
    context.lineWidth = hair;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    for (const line of runs) {
      if (line.length < 2) continue;
      context.beginPath();
      for (const [x, y] of line) context.lineTo(x, y);
      context.stroke();
    }
  }
}
