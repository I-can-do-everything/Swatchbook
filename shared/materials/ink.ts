import type { Rgba } from '../runtime/color';
import type { Random } from '../runtime/random';
import {
  blurField,
  createField,
  type Field,
  insideDistance,
  maskFromPath,
  scratchContext,
} from './field';
import type { Point } from './line';
import { fbm, type NoiseSeed } from './noise';

export interface WashOptions {
  /** Device pixels per CSS pixel. */
  ratio: number;
  seed?: NoiseSeed;
  /** The direction of the paper's fibers, in radians. Wet ink runs further along them. */
  fiber?: number;
  /** How far the wet front creeps past the brushed shape, in CSS pixels. */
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

/**
 * A watercolor or ink wash brushed into `path`, as a pigment density field. The parts follow
 * what pigment does in water on paper, as Curtis and others described in "Computer-Generated
 * Watercolor" (SIGGRAPH 1997), simplified to run once on a canvas:
 *
 * - the wet front creeps past the brushed shape and stops raggedly, further along the fibers;
 * - pigment is carried to the front as the edge dries first, leaving a darker rim (edge
 *   darkening), which no blur or opacity ever gives;
 * - the body is uneven, pooled where the brush paused;
 * - and heavy pigments granulate, settling into the hollows of the sheet.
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
  const wetEdge = options.wetEdge ?? 0.55;
  const granulation = options.granulation ?? 0.35;
  const flow = options.flow ?? 0.4;
  const load = options.load ?? 0.55;
  const loadAt = typeof load === 'function' ? load : () => load;
  const pad = Math.ceil(bleed * 2.5 + 4);
  const width = bounds.width + pad * 2;
  const height = bounds.height + pad * 2;
  const moved = new Path2D();
  moved.addPath(path, new DOMMatrix().translateSelf(pad - bounds.x, pad - bounds.y));
  const wet = blurField(maskFromPath(moved, width, height, ratio), (bleed * ratio) / 2, 3);
  const area = createField(wet.width, wet.height);
  const cos = Math.cos(fiber);
  const sin = Math.sin(fiber);
  for (let y = 0; y < wet.height; y++) {
    for (let x = 0; x < wet.width; x++) {
      const index = y * wet.width + x;
      const level = wet.data[index] ?? 0;
      if (level < 0.02) continue;
      const cx = x / ratio;
      const cy = y / ratio;
      // Noise stretched along the fibers: the front runs out in long feathers that way.
      const along = (cx * cos + cy * sin) / 10;
      const across = (-cx * sin + cy * cos) / 2.2;
      const front = level + (fbm(along, across, seed, 3) - 0.5) * 1.1;
      area.data[index] = Math.min(1, Math.max(0, (front - 0.5) / 0.05 + 0.5));
    }
  }
  const inside = insideDistance(area);
  const density = createField(area.width, area.height);
  const rim = 2.4 * ratio;
  for (let y = 0; y < area.height; y++) {
    for (let x = 0; x < area.width; x++) {
      const index = y * area.width + x;
      const covered = area.data[index] ?? 0;
      if (covered <= 0) continue;
      const cx = x / ratio;
      const cy = y / ratio;
      const here = loadAt(cx + bounds.x - pad, cy + bounds.y - pad);
      const pooled = 1 + flow * (fbm(cx / 45 + 9, cy / 45 + 4, seed, 3) - 0.5) * 2.6;
      // Past the brushed shape the front carries water more than pigment, so it is paler.
      const carried = 0.45 + 0.55 * Math.min(1, Math.max(0, ((wet.data[index] ?? 0) - 0.2) / 0.7));
      const body = here * Math.max(0.1, pooled) * carried;
      // Grains clump as they settle into the hollows: a medium clump and a fine grain, most
      // visible in a thin wash, where clumps sit apart. A flat noise would read as a filter.
      const grain =
        0.65 * (fbm(cx / 3.5 + 51, cy / 3.5 + 23, seed, 3) - 0.5) +
        0.35 * (fbm(cx / 1.2 + 13, cy / 1.2 + 71, seed, 2) - 0.5);
      const settled = 1 + granulation * grain * 4 * (1.2 - Math.min(1, body));
      const edge = wetEdge * Math.exp(-(inside.data[index] ?? 0) / rim);
      density.data[index] = covered * (body * Math.max(0, settled) + edge * here * 1.4);
    }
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

/** The color a density of `ink` gives: transmittance on light stock, coverage on dark. */
export function inkTransmit(ink: Rgba, density: number, dark: boolean): Rgba {
  if (dark) return [ink[0], ink[1], ink[2], 1 - Math.exp(-1.9 * density)];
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
