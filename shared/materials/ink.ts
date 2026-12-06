import type { Rgba } from '../runtime/color';
import type { Random } from '../runtime/random';
import { createField, type Field, insideDistance, maskFromPath, scratchContext } from './field';
import type { Point } from './line';
import { fbm, type NoiseSeed } from './noise';

export interface WashOptions {
  /** Device pixels per CSS pixel. */
  ratio: number;
  seed?: NoiseSeed;
  /** The direction of the paper's fibers, in radians. Feathers run further along them. */
  fiber?: number;
  /**
   * How wet the paper was, as how far feathers of water and pigment run past the brushed
   * shape, in CSS pixels. Under about 4 the wash dries with a crisp, smooth edge; at 20 and
   * more the edge goes soft and branches out in feathers.
   */
  bleed?: number;
  /** 0 to 1: the dark rim pigment leaves where the wash dried last. */
  wetEdge?: number;
  /** 0 to 1: pigment settling into the paper's hollows, strongest in pale washes. */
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
 * `sd` there (negative inside) and outward normal `nx`, `ny`. `sbInkWash` in `ink-glsl.ts` is
 * the same math, line for line.
 *
 * - The wash stops at a front a little past the brush, along a line that wanders slowly and is
 *   rough only at the scale of the paper's tooth, so a dry edge is crisp but smooth.
 * - As the edge dries first, water flows out to it and carries pigment, which is left as a
 *   narrow dark rim, and the body it came from dries lighter and even (Curtis and others call
 *   this edge darkening). A wetter sheet keeps the edge open longer and the rim is weaker.
 * - On damp paper water wicks out along the fibers past the front: a soft, pale halo, and
 *   feathers whose reach varies along the edge, so they narrow and fade to their tips and
 *   branch instead of tearing.
 * - Heavy pigment granulates, settling into the hollows of the sheet in clumps.
 */
function washAt(
  sd: number,
  nx: number,
  ny: number,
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
  const s = (dx: number, dy: number): NoiseSeed => [seed[0] + dx, seed[1] + dy];
  const e =
    sd -
    bleed * 0.3 +
    (fbm(x / 28, y / 28, seed, 2) - 0.5) * (2 + bleed * 0.5) +
    (fbm(x / 2.5, y / 2.5, s(5, 5), 2) - 0.5) * 0.8;
  const soft = aa + bleed * 0.05;
  const body = 1 - smooth(-soft, soft, e);
  const out = Math.max(e, 0);
  // Feathers grow out from the edge: how far each one reaches is set at the point of the edge it
  // starts from, longer where it runs along the fibers. They wander sideways as they go, so they
  // bend and divide, and they fade toward their tips inside a soft halo of water.
  const bend = (fbm(x / 9, y / 9, s(3, 9), 2) - 0.5) * out * 1.2;
  const ex = x - nx * out - ny * bend;
  const ey = y - ny * out + nx * bend;
  const reach =
    bleed *
      fbm((ex * cos + ey * sin) / 3.5, (ey * cos - ex * sin) / 2, s(31, 31), 3) ** 3 *
      (1.4 + Math.abs(nx * cos + ny * sin)) +
    1e-3;
  const along = out / reach;
  const fringe =
    smooth(3, 16, bleed) *
    (0.3 * Math.exp(-out / (bleed * 0.22 + 1e-3)) +
      0.45 *
        Math.max(0, 1 - along) ** 2 *
        smooth(along * 0.5, along * 0.5 + 0.3, fbm(x / 2.2, y / 2.2, s(7, 3), 2)));
  const rim = (wetEdge / (1 + bleed * 0.08)) * Math.exp(-Math.max(-e, 0) / (1.6 + bleed * 0.05));
  const pooled = 1 + flow * (fbm(x / 60 + 9, y / 60 + 4, seed, 3) - 0.5) * 2;
  const base = load * Math.max(0.1, pooled) * (1 - 0.3 * wetEdge);
  // Grains clump as they settle into the hollows: a medium clump and a fine grain, most
  // visible in a thin wash, where clumps sit apart. A flat noise would read as a filter.
  const grain =
    0.65 * (fbm(x / 3.5 + 51, y / 3.5 + 23, seed, 3) - 0.5) +
    0.35 * (fbm(x / 1.2 + 13, y / 1.2 + 71, seed, 2) - 0.5);
  const settled = 1 + granulation * grain * 4 * (1.2 - Math.min(1, base));
  return (body * (base + load * rim * 2) + (1 - body) * load * fringe) * Math.max(0, settled);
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
  const pad = Math.ceil(bleed * 1.4 + 6);
  const width = bounds.width + pad * 2;
  const height = bounds.height + pad * 2;
  const moved = new Path2D();
  moved.addPath(path, new DOMMatrix().translateSelf(pad - bounds.x, pad - bounds.y));
  const mask = maskFromPath(moved, width, height, ratio);
  const inside = insideDistance(mask);
  const outside = insideDistance({ ...mask, data: mask.data.map((value) => 1 - value) }, 0.5, true);
  const density = createField(mask.width, mask.height);
  const far = bleed * 1.3 + 4;
  const w = mask.width;
  const sd = inside.data.map((value, index) => ((outside.data[index] ?? 0) - value) / ratio);
  const at = (index: number) => sd[Math.min(Math.max(index, 0), sd.length - 1)] ?? 0;
  for (let index = 0; index < sd.length; index++) {
    const here = sd[index] ?? 0;
    if (here > far) continue;
    // The outward normal, from the slope of the distance.
    const gx = at(index + 1) - at(index - 1);
    const gy = at(index + w) - at(index - w);
    const length = Math.hypot(gx, gy) || 1;
    const x = (index % w) / ratio;
    const y = Math.floor(index / w) / ratio;
    density.data[index] = washAt(
      here,
      gx / length,
      gy / length,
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
const OPACITY = 2.6;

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
    const [r, g, b, a] = inkTransmit(ink, density.data[index] ?? 0, dark);
    const offset = index * 4;
    image.data[offset] = r * 255;
    image.data[offset + 1] = g * 255;
    image.data[offset + 2] = b * 255;
    image.data[offset + 3] = a * 255;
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
      line.forEach(([x, y], at) => {
        if (at === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.stroke();
    }
  }
}
