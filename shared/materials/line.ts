import type { Random } from '../runtime/random';

export type Point = readonly [number, number];

/**
 * A stroke width that covers a whole number of device pixels, at least one. A 1.5 px line at a
 * ratio of 1 is drawn as two half-covered pixels and looks grey and soft; rounding to device
 * pixels keeps every line as dark and as sharp as the pen that drew it, at every ratio.
 */
export function crispWidth(width: number, ratio: number): number {
  return Math.max(1, Math.round(width * ratio)) / ratio;
}

/**
 * Moves a coordinate so a horizontal or vertical line of `width` (already crisp) lies on whole
 * device pixels: on a pixel center for an odd number of device pixels, on a pixel edge for even.
 */
export function crispCoord(value: number, width: number, ratio: number): number {
  const device = Math.round(width * ratio);
  return device % 2 === 1
    ? (Math.floor(value * ratio) + 0.5) / ratio
    : Math.round(value * ratio) / ratio;
}

/**
 * How a line ends. A drafter chooses each one: `butt` stops dead at the point, `round` and
 * `square` reach half the width past it, `tick` is the slash architects put on dimension lines,
 * `arrow` the narrow filled head engineers use, `dot` a small disc for a datum or a leader, and
 * `bar` a short stroke across the line, for an extent.
 */
export type LineEnd = 'butt' | 'round' | 'square' | 'tick' | 'arrow' | 'dot' | 'bar';

/**
 * Draws the end mark of a line at `point`, where the line arrives travelling at `angle`. The
 * line itself should be stroked with a butt cap, and shortened with `endInset` for an arrow.
 */
export function drawEnd(
  context: CanvasRenderingContext2D,
  point: Point,
  angle: number,
  end: LineEnd,
  width: number,
): void {
  if (end === 'butt') return;
  const [x, y] = point;
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.beginPath();
  if (end === 'round' || end === 'dot') {
    context.arc(0, 0, end === 'dot' ? Math.max(1.8, width * 1.6) : width / 2, 0, Math.PI * 2);
    context.fill();
  } else if (end === 'square') {
    context.rect(0, -width / 2, width / 2, width);
    context.fill();
  } else if (end === 'arrow') {
    // About 3 to 1, as drafting standards draw them, and never smaller than the eye can read.
    const length = arrowLength(width);
    context.moveTo(0, 0);
    context.lineTo(-length, -length / 6);
    context.lineTo(-length, length / 6);
    context.closePath();
    context.fill();
  } else {
    const reach = Math.max(5, width * 3);
    context.lineWidth = width;
    context.lineCap = 'butt';
    if (end === 'tick') {
      context.moveTo(-reach * 0.7, reach * 0.7);
      context.lineTo(reach * 0.7, -reach * 0.7);
    } else {
      context.moveTo(0, -reach);
      context.lineTo(0, reach);
    }
    context.stroke();
  }
  context.restore();
}

const arrowLength = (width: number) => Math.max(9, width * 5);

/** How far to shorten a line before an end, so the stroke does not poke through an arrowhead. */
export function endInset(end: LineEnd, width: number): number {
  return end === 'arrow' ? arrowLength(width) * 0.6 : 0;
}

/** Total length of a polyline. */
export function polylineLength(points: readonly Point[]): number {
  let total = 0;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1] as Point;
    const b = points[index] as Point;
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return total;
}

/**
 * The part of a polyline between `from` and `to`, as distances along it. Use it to draw a line
 * on (`to` growing from 0 to the length) or to cut dashes.
 */
export function slicePolyline(points: readonly Point[], from: number, to: number): Point[] {
  const out: Point[] = [];
  let walked = 0;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1] as Point;
    const b = points[index] as Point;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const start = walked;
    const end = walked + length;
    walked = end;
    if (end < from || length === 0) continue;
    if (start > to) break;
    const at = (distance: number): Point => {
      const t = Math.min(1, Math.max(0, (distance - start) / length));
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    };
    if (out.length === 0) out.push(at(Math.max(from, start)));
    out.push(at(Math.min(to, end)));
  }
  return out;
}

/** The angle a polyline travels at its end (or, with `atStart`, its start), for `drawEnd`. */
export function endAngle(points: readonly Point[], atStart = false): number {
  const [a, b] = atStart
    ? [points[1] ?? points[0], points[0]]
    : [points[points.length - 2] ?? points[0], points[points.length - 1]];
  if (!a || !b) return 0;
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

/**
 * Dash intervals along a line of `length` that begin and end on a full dash, as a drafter
 * spaces them by eye: the gap is stretched or squeezed a little so the dashes fit, instead of
 * the line stopping in the middle of a gap or on a stub. Returns [start, end] pairs.
 */
export function fitDashes(length: number, dash: number, gap: number): Array<[number, number]> {
  if (length <= dash) return [[0, length]];
  const count = Math.max(2, Math.round((length + gap) / (dash + gap)));
  const fitted = (length - count * dash) / (count - 1);
  return Array.from({ length: count }, (_, index) => {
    const start = index * (dash + fitted);
    return [start, start + dash] as [number, number];
  });
}

/** Strokes `points` as dashes from `fitDashes`. Set the stroke style and width first. */
export function strokeDashed(
  context: CanvasRenderingContext2D,
  points: readonly Point[],
  dash: number,
  gap: number,
): void {
  const length = polylineLength(points);
  context.beginPath();
  for (const [from, to] of fitDashes(length, dash, gap)) {
    slicePolyline(points, from, to).forEach(([x, y], index) => {
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
  }
  context.stroke();
}

/**
 * Parallel hatch lines at `angle` across a rectangle, `spacing` apart, as [from, to] segments.
 * Clip to the shape being shaded. With a `random`, each line wanders by up to `jitter` of the
 * spacing and starts and stops a little short of the edge, as a hand-ruled hatch does.
 */
export function hatchLines(
  box: { x: number; y: number; width: number; height: number },
  angle: number,
  spacing: number,
  options: { random?: Random; jitter?: number; phase?: number } = {},
): Array<[Point, Point]> {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const reach = Math.hypot(box.width, box.height) / 2;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const jitter = (options.jitter ?? 0) * spacing;
  const lines: Array<[Point, Point]> = [];
  const phase = ((options.phase ?? 0) % 1) * spacing;
  for (let offset = -reach + phase; offset <= reach; offset += spacing) {
    const shift = options.random ? options.random.range(-jitter, jitter) : 0;
    const trimA = options.random ? options.random.range(0, jitter * 2) : 0;
    const trimB = options.random ? options.random.range(0, jitter * 2) : 0;
    const ox = cx - uy * (offset + shift);
    const oy = cy + ux * (offset + shift);
    lines.push([
      [ox - ux * (reach - trimA), oy - uy * (reach - trimA)],
      [ox + ux * (reach - trimB), oy + uy * (reach - trimB)],
    ]);
  }
  return lines;
}

/**
 * The hatch layers for a tone from 0 (paper) to 1 (solid), the way an engraver builds tone with
 * lines of one width: one direction for the light half-tones, crossed for the middle, and a
 * third and fourth direction only in the deepest shadow. Each layer is an angle in radians.
 */
export function hatchLayers(tone: number, angle = Math.PI / 4): number[] {
  const layers: number[] = [];
  if (tone > 0.12) layers.push(angle);
  if (tone > 0.38) layers.push(angle + Math.PI / 2);
  if (tone > 0.62) layers.push(angle - Math.PI / 4);
  if (tone > 0.84) layers.push(angle + Math.PI / 4);
  return layers;
}
