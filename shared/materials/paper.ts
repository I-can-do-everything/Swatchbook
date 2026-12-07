import type { Rgba } from '../runtime/color';
import type { Random } from '../runtime/random';
import { scratchContext } from './field';
import { fbm, type NoiseSeed } from './noise';
import { castShadow, DESK_LIGHT, drawShadow, type Light } from './shadow';

export interface PaperTextureOptions {
  seed: NoiseSeed;
  /** Random for the fibers. Fork it from the piece's random so the texture does not shift it. */
  random: Random;
  /** Device pixels per CSS pixel. Fibers are drawn at their real width at this ratio. */
  ratio: number;
  /** Tile size in CSS pixels. It repeats without a seam. */
  size?: number;
  /** The direction light comes from, in radians, the opposite of where shadows fall. */
  light?: number;
  /** Share of fibers lighter than the sheet. Undyed fibers show light in a dark stock. */
  lightFibers?: number;
  /** Overall strength, 1 for a fine uncoated stock. */
  strength?: number;
  /** Fibers per 100 by 100 CSS pixels. */
  fibers?: number;
}

/**
 * A tile that gives any flat color the surface of paper, laid over it with the `soft-light`
 * composite (see `fillPaper`). Mid grey leaves the color alone; darker and lighter values shade it.
 *
 * It is built from what makes paper read as paper at arm's length rather than a noise overlay:
 * formation, the cloudy unevenness of pulp a few millimeters across; tooth, the fine relief of
 * the surface, shaded by a raking light from one side so it reads as relief and not as grain;
 * and fibers, short curved threads lying in the sheet, each lit on one side and shaded on the
 * other.
 */
export function paperTexture(options: PaperTextureOptions): HTMLCanvasElement {
  const steps = paperTextureSteps(options);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/**
 * `paperTexture` in steps, for a piece that builds its paper over several tasks so the main
 * thread is never held for long: it pauses after every band of `rows` pixel rows and every 64
 * fibers, and returns the tile when it is done. Run it to the end with `runInSlices`.
 */
export function* paperTextureSteps(
  options: PaperTextureOptions,
  rows = 8,
): Generator<void, HTMLCanvasElement> {
  const size = options.size ?? 256;
  const ratio = options.ratio;
  const strength = options.strength ?? 1;
  const light = options.light ?? DESK_LIGHT.direction - Math.PI;
  const pixels = Math.max(8, Math.round(size * ratio));
  const context = scratchContext(pixels, pixels);
  const image = context.createImageData(pixels, pixels);
  const { seed } = options;
  const lx = Math.cos(light);
  const ly = Math.sin(light);
  // The tooth's lattice is about 2.5 px, adjusted so a whole number of cells fills the tile.
  const toothPeriod = Math.max(1, Math.round(size / 2.5));
  const toothCell = size / toothPeriod;
  const tooth = (x: number, y: number) => fbm(x / toothCell, y / toothCell, seed, 3, toothPeriod);
  // Formation repeats every tile; its lattice cells are 32 px, so the tile size must divide by 32.
  const cells = Math.max(1, Math.round(size / 32));
  for (let py = 0; py < pixels; py++) {
    if (py % rows === rows - 1) yield;
    for (let px = 0; px < pixels; px++) {
      const x = (px + 0.5) / ratio;
      const y = (py + 0.5) / ratio;
      const formation = fbm(x / 32, y / 32, [seed[0] + 7, seed[1] + 3], 3, cells) - 0.5;
      // Raking light: a slope that rises toward the light faces away from it and is shaded.
      const slope = tooth(x + lx * 0.4, y + ly * 0.4) - tooth(x - lx * 0.4, y - ly * 0.4);
      const value = 128 + strength * (formation * 26 - slope * 80);
      const index = (py * pixels + px) * 4;
      // Image data clamps to 0 to 255 and rounds as it stores, so the value needs neither.
      image.data[index] = value;
      image.data[index + 1] = value;
      image.data[index + 2] = value;
      image.data[index + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  const random = options.random;
  const count = Math.round(((options.fibers ?? 40) * size * size) / 10000);
  const share = options.lightFibers ?? 0.35;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.lineCap = 'round';
  // Fibers in machine-made paper lean slightly toward the direction the web ran.
  const grain = random.range(0, Math.PI);
  for (let index = 0; index < count; index++) {
    if (index % 64 === 63) yield;
    const x = random.range(0, size);
    const y = random.range(0, size);
    const angle = grain + random.gaussian(0, 0.9);
    const length = random.range(3, 13);
    const bend = random.range(-0.5, 0.5) * length;
    const width = random.range(0.45, 0.9);
    const lighter = random.next() < share;
    const alpha = random.range(0.07, 0.2) * strength;
    const dx = (Math.cos(angle) * length) / 2;
    const dy = (Math.sin(angle) * length) / 2;
    const cx = -Math.sin(angle) * bend;
    const cy = Math.cos(angle) * bend;
    // Each fiber is drawn three times: a highlight on the lit side, a shade on the other, and its
    // body; then again across each tile edge it crosses, so the tile has no seam.
    const strokes: Array<[number, number, number]> = [
      [0.35, 255, alpha * 0.9],
      [-0.35, 0, alpha * 0.9],
      [0, lighter ? 255 : 0, alpha * 1.4],
    ];
    for (const [shift, tone, a] of strokes) {
      context.strokeStyle = `rgb(${tone} ${tone} ${tone} / ${a})`;
      context.lineWidth = width;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const sx = x + ox + lx * shift;
          const sy = y + oy + ly * shift;
          if (sx < -length || sx > size + length || sy < -length || sy > size + length) continue;
          context.beginPath();
          context.moveTo(sx - dx, sy - dy);
          context.quadraticCurveTo(sx + cx, sy + cy, sx + dx, sy + dy);
          context.stroke();
        }
      }
    }
  }
  return context.canvas;
}

/**
 * Fills `path` with a flat color and then lays the paper texture over it, so each layer of a
 * piece is its own sheet. `offset` moves the texture, so stacked sheets do not share fibers.
 */
export function fillPaper(
  context: CanvasRenderingContext2D,
  path: Path2D,
  color: Rgba,
  texture: CanvasImageSource | null,
  ratio: number,
  offset: readonly [number, number] = [0, 0],
): void {
  context.fillStyle = rgb(color);
  context.fill(path);
  if (!texture) return;
  const pattern = context.createPattern(texture, 'repeat');
  if (!pattern) return;
  pattern.setTransform(new DOMMatrix().translateSelf(offset[0], offset[1]).scaleSelf(1 / ratio));
  context.save();
  context.clip(path);
  context.globalCompositeOperation = 'soft-light';
  context.fillStyle = pattern;
  context.fill(path);
  context.restore();
}

const rgb = ([r, g, b, a]: Rgba, alpha = a) =>
  `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)} / ${alpha})`;

const mix = (a: Rgba, b: Rgba, t: number): Rgba => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
  1,
];

const lightness = ([r, g, b]: Rgba) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * The color of a sheet's cut face. On a light stock the face is turned from the light and shows
 * a shade darker. A dark stock is usually dyed on the surface over a paler core, so its cut face
 * shows lighter: on black board the cut edge is what catches the eye, not the shadow.
 */
export function cutEdgeColor(face: Rgba, shadow: Rgba): Rgba {
  return lightness(face) < 0.25
    ? mix(face, [1, 0.97, 0.92, 1], 0.2)
    : mix(face, [shadow[0], shadow[1], shadow[2], 1], 0.22);
}

/**
 * The color of the core a tear exposes. A tear splits the sheet through its thickness and shows
 * much more of the core than a clean cut does, so it is paler still: nearly white on a dyed light
 * stock, a muted tint of the color on dark board.
 */
export function tearCoreColor(face: Rgba): Rgba {
  return mix(face, [0.98, 0.96, 0.92, 1], lightness(face) < 0.25 ? 0.42 : 0.72);
}

export interface CutLayerOptions {
  /** Height above the layer below, in CSS pixels. Sets the shadow's offset and softness. */
  gap: number;
  face: Rgba;
  shadow: Rgba;
  texture?: CanvasImageSource | null;
  ratio: number;
  light?: Light;
  /** Visible thickness of the board's cut face, in CSS pixels. Card is about 1.2. */
  thickness?: number;
  /** Moves the texture for this sheet. */
  offset?: readonly [number, number];
  /** The cut face color; `cutEdgeColor` when left out. */
  edge?: Rgba;
}

/**
 * Draws a cut-paper layer: its cast shadow on what is below, the sliver of cut face that a slight
 * angle of view shows on the side away from the light, the textured top face, and a hairline
 * where the top edge catches the light.
 */
export function drawCutLayer(
  context: CanvasRenderingContext2D,
  path: Path2D,
  options: CutLayerOptions,
): void {
  drawShadow(context, path, castShadow(options.gap, options.light ?? DESK_LIGHT), options.shadow);
  drawCutFace(context, path, options);
}

/**
 * The sheet of `drawCutLayer` without its shadow: the cut face, the lit rim and the textured top
 * face. Pieces that draw each sheet on its own canvas use it, and draw the shadows on the sheets
 * that receive them, where they stay when the viewpoint moves and the sheets slide apart.
 */
export function drawCutFace(
  context: CanvasRenderingContext2D,
  path: Path2D,
  options: Omit<CutLayerOptions, 'gap' | 'shadow'> & { shadow?: Rgba },
): void {
  const light = options.light ?? DESK_LIGHT;
  const thickness = options.thickness ?? 1.2;
  const ex = Math.cos(light.direction) * thickness;
  const ey = Math.sin(light.direction) * thickness;
  for (const [shift, color] of [
    [1, options.edge ?? cutEdgeColor(options.face, options.shadow ?? [0, 0, 0, 1])],
    [-0.35, mix(options.face, [1, 1, 1, 1], 0.35)],
  ] as const) {
    context.save();
    context.translate(ex * shift, ey * shift);
    context.fillStyle = rgb(color);
    context.fill(path);
    context.restore();
  }
  fillPaper(
    context,
    path,
    options.face,
    options.texture ?? null,
    options.ratio,
    options.offset ?? [0, 0],
  );
}

export interface RoughEdgeOptions {
  /** How far the edge wanders from the straight line, in CSS pixels. */
  amplitude?: number;
  /**
   * 0 to 1. Low values give a deckle, the soft wavy edge of handmade paper; high values give a
   * tear, which is jagged at every scale.
   */
  roughness?: number;
  /** Distance between points, in CSS pixels. About 1.5 keeps a tear crisp at any ratio. */
  step?: number;
}

/**
 * Points along a torn or deckled edge from `from` to `to`, by midpoint displacement: each level
 * halves the segments and moves their midpoints sideways by a random amount that shrinks by
 * `roughness` per level, which is what gives a tear detail at every scale. The ends stay put, so
 * edges join up into closed shapes.
 */
export function roughEdge(
  random: Random,
  from: readonly [number, number],
  to: readonly [number, number],
  options: RoughEdgeOptions = {},
): Array<[number, number]> {
  const amplitude = options.amplitude ?? 6;
  const roughness = options.roughness ?? 0.6;
  const step = options.step ?? 1.5;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy);
  const nx = -dy / (length || 1);
  const ny = dx / (length || 1);
  let offsets = [0, 0];
  let spread = amplitude;
  while ((offsets.length - 1) * step < length) {
    const next: number[] = [];
    for (let index = 0; index < offsets.length - 1; index++) {
      const a = offsets[index] ?? 0;
      const b = offsets[index + 1] ?? 0;
      next.push(a, (a + b) / 2 + random.gaussian(0, spread * 0.5));
    }
    next.push(offsets[offsets.length - 1] ?? 0);
    offsets = next;
    spread *= 0.35 + roughness * 0.45;
  }
  const last = offsets.length - 1;
  return offsets.map((offset, index) => {
    const t = index / last;
    return [from[0] + dx * t + nx * offset, from[1] + dy * t + ny * offset];
  });
}

/** A closed path through points. */
export function pathFromPoints(points: ReadonlyArray<readonly [number, number]>): Path2D {
  const path = new Path2D();
  points.forEach(([x, y], index) => {
    if (index === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  });
  path.closePath();
  return path;
}

/**
 * Draws the pale, fibrous fringe that shows along a tear in a dyed sheet, where the paper split
 * through its thickness and the undyed core shows. Draw it just before the sheet's face, from the
 * same points; the face covers its inner half.
 */
export function drawTearFringe(
  context: CanvasRenderingContext2D,
  random: Random,
  points: ReadonlyArray<readonly [number, number]>,
  core: Rgba,
  width = 5,
): void {
  context.save();
  context.lineJoin = 'round';
  context.lineCap = 'round';
  // The fringe widens and narrows smoothly along the tear, because a tear pulls more fiber out in
  // some places than in others: random widths, low-passed in both directions. The second pass
  // runs over the reversed list, and the second reverse puts it back in order.
  const widths = points.map(() => random.next());
  for (let pass = 0; pass < 2; pass++) {
    let previous = widths[0] ?? 0.5;
    for (let index = 0; index < widths.length; index++) {
      previous += ((widths[index] ?? 0.5) - previous) * 0.12;
      widths[index] = previous;
    }
    widths.reverse();
  }
  // A loose, translucent outer feather, then the denser core band inside it.
  for (const [scale, alpha] of [
    [1.7, 0.3],
    [1, 1],
  ] as const) {
    context.strokeStyle = rgb(core, alpha);
    for (let index = 1; index < points.length; index++) {
      const a = points[index - 1] as readonly [number, number];
      const b = points[index] as readonly [number, number];
      const variation = ((widths[index] ?? 0.5) - 0.5) * 5 + 1;
      context.lineWidth = Math.max(0.4, width * scale * variation * random.range(0.85, 1.15));
      context.beginPath();
      context.moveTo(a[0], a[1]);
      context.lineTo(b[0], b[1]);
      context.stroke();
    }
  }
  // Loose fibers stand out of the fringe here and there.
  for (let index = 1; index < points.length; index++) {
    if (random.next() > 0.3) continue;
    const a = points[index - 1] as readonly [number, number];
    const b = points[index] as readonly [number, number];
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2 + random.gaussian(0, 0.7);
    const reach = width * random.range(1, 2.8) * (random.next() < 0.5 ? -1 : 1);
    const bend = random.gaussian(0, width * 0.6);
    context.lineWidth = random.range(0.25, 0.55);
    context.strokeStyle = rgb(core, random.range(0.45, 0.9));
    context.beginPath();
    context.moveTo(a[0], a[1]);
    context.quadraticCurveTo(
      a[0] + Math.cos(angle) * reach * 0.5 + bend,
      a[1] + Math.sin(angle) * reach * 0.5 - bend,
      a[0] + Math.cos(angle) * reach,
      a[1] + Math.sin(angle) * reach,
    );
    context.stroke();
  }
  context.restore();
}
