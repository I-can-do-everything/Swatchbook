import type { Rgba } from '../runtime/color';
import type { Random } from '../runtime/random';
import { scratchContext } from './field';
import { fbm, type NoiseSeed } from './noise';

/**
 * A halftone screen: the angle of its rows and the size of one cell in CSS pixels. Presses
 * set two-color work 30 degrees apart, often 45 and 75 or 15 and 45, so the two grids of dots
 * form a fine rosette instead of a coarse moire.
 */
export interface Screen {
  angle: number;
  cell: number;
}

/** Common angles, in radians. */
export const SCREEN_ANGLES = {
  k: Math.PI / 4,
  m: (75 * Math.PI) / 180,
  c: (15 * Math.PI) / 180,
  y: 0,
} as const;

/**
 * Dot gain: ink spreads into the paper, so a dot prints larger than it was set. The spread is
 * worst in the middle tones and nothing at paper white or solid, which is the shape of a press's
 * dot gain curve. `gain` is the gain at 50 percent: 0.12 prints a 50 percent tint at 62.
 */
export function dotGain(tone: number, gain: number): number {
  const t = Math.min(1, Math.max(0, tone));
  return Math.min(1, t + gain * 4 * t * (1 - t));
}

/**
 * The spot function value at cell coordinates `u`, `v` (each -1 to 1 across a cell). It is the
 * cosine dot: round dots in the highlights that grow into a checkerboard at 50 percent and into
 * round holes in the shadows, the way a round or Euclidean dot screen morphs on film.
 */
export function spot(u: number, v: number): number {
  return 0.5 + 0.25 * (Math.cos(Math.PI * u) + Math.cos(Math.PI * v));
}

/**
 * The spot level above which a cell is inked, for a tone. The cosine dot's area does not grow
 * in step with its level, so this is a fitted inverse of its area (within 1 percent of tone),
 * the same polynomial as the GLSL twin, so a tint of 40 covers 40 percent of the cell.
 */
export function spotThreshold(tone: number): number {
  const x = Math.min(1, Math.max(0, tone)) - 0.5;
  const x2 = x * x;
  return 0.5 - x * (0.5453 + x2 * (2.8848 - 4.4432 * x2));
}

/** Cell coordinates of a point under a screen, each from -1 to 1, with the cell's own index. */
export function screenCell(x: number, y: number, screen: Screen): [number, number] {
  const c = Math.cos(screen.angle);
  const s = Math.sin(screen.angle);
  const a = (x * c + y * s) / screen.cell;
  const b = (-x * s + y * c) / screen.cell;
  return [(a - Math.floor(a)) * 2 - 1, (b - Math.floor(b)) * 2 - 1];
}

/**
 * How much of the pixel at `x`, `y` (CSS pixels) is inked for `tone`, with an edge `aa` pixels
 * soft (one device pixel is right). `edge` moves the dot's outline out by that many pixels:
 * pass noise here for the ragged edge ink gets on uncoated stock.
 */
export function halftoneCoverage(
  x: number,
  y: number,
  tone: number,
  screen: Screen,
  aa: number,
  edge = 0,
): number {
  if (tone <= 0.002) return 0;
  if (tone >= 0.998) return 1;
  const [u, v] = screenCell(x, y, screen);
  const level = spot(u, v) - spotThreshold(tone);
  // The level's slope turns it into a distance in pixels, for an antialiased edge.
  const slope =
    (Math.PI * 0.25 * Math.hypot(Math.sin(Math.PI * u), Math.sin(Math.PI * v)) * 2) / screen.cell;
  const distance = level / Math.max(slope, 0.25 / screen.cell) + edge;
  return Math.min(1, Math.max(0, 0.5 + distance / aa));
}

/**
 * A seeded misregistration for one plate: how far it lands from where it was set, in CSS
 * pixels, and a small turn in radians. Riso and letterpress registration wanders by a fraction
 * of a millimeter, which is about `amount` pixels on screen; more than about 3 looks careless.
 */
export function misregister(random: Random, amount = 1.2): { x: number; y: number; turn: number } {
  const angle = random.range(0, Math.PI * 2);
  const distance = amount * (0.5 + random.next() * 0.5);
  return {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance,
    turn: random.range(-1, 1) * amount * 0.0015,
  };
}

/**
 * How plates combine. Transparent process inks over light stock multiply, so two inks make a
 * third, darker color. Inks that show on dark stock are pale and close to opaque, as a screen
 * printer's are: each plate mostly covers what is under it and lets a little through, so an
 * overlap is a muted mix of the two, never the near white that screen or lighten would give.
 */
export function overprintStyle(dark: boolean): { mode: GlobalCompositeOperation; opacity: number } {
  return dark ? { mode: 'source-over', opacity: 0.8 } : { mode: 'multiply', opacity: 1 };
}

export interface PlateOptions {
  /** Device pixels per CSS pixel. */
  ratio: number;
  /** The tone of the plate at a point in CSS pixels, from 0 (no ink) to 1 (solid). */
  tone: (x: number, y: number) => number;
  color: Rgba;
  screen: Screen;
  /** Gain at 50 percent, about 0.1 on coated stock and 0.2 on uncoated. */
  gain?: number;
  /** How ragged dot edges are, in CSS pixels. */
  rough?: number;
  /** 0 to 1: the speckle where too little ink reached the paper, strongest in solids. */
  starve?: number;
  /**
   * 0 to 1: ink squeezed out to the edges of solids, as a rubber stamp or a letterpress form
   * prints it. Edges keep their full density and the middle of a solid thins by up to this share.
   */
  squeeze?: number;
  /**
   * How hard the plate pressed at a point, from 0 to 1 (full). A hand stamp rocks, so one side
   * prints dense and the other thins and breaks up into specks. Leave it out for an even press.
   */
  pressure?: (x: number, y: number) => number;
  seed?: NoiseSeed;
}

// Eight directions at two radii, for how deep inside a solid a pixel lies.
const RING = Array.from({ length: 16 }, (_, index) => {
  const angle = (index * Math.PI) / 4 + (index > 7 ? Math.PI / 8 : 0);
  const radius = index > 7 ? 3.2 : 1.6;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius] as const;
});

/**
 * One plate of a print as an image the size of the region, `width` by `height` CSS pixels, in
 * the plate's ink with coverage as alpha. Draw each plate with `drawPlate`, moved by
 * `misregister`. The work is per pixel, so render once.
 */
export function printPlate(
  width: number,
  height: number,
  options: PlateOptions,
): HTMLCanvasElement {
  const { ratio, tone, color, screen } = options;
  const gain = options.gain ?? 0.14;
  const rough = options.rough ?? 0.35;
  const starve = options.starve ?? 0.35;
  const squeeze = options.squeeze ?? 0;
  const pressure = options.pressure;
  const seed = options.seed ?? [0, 0];
  const w = Math.ceil(width * ratio);
  const h = Math.ceil(height * ratio);
  const context = scratchContext(w, h);
  const image = context.createImageData(w, h);
  const aa = 1 / ratio;
  const [r, g, b] = color;
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const x = (px + 0.5) / ratio;
      const y = (py + 0.5) / ratio;
      const raw = tone(x, y);
      const t = dotGain(raw, gain);
      if (t <= 0.002) continue;
      const edge = rough > 0 ? (fbm(x / 2.2, y / 2.2, seed, 3) - 0.5) * rough * 2 : 0;
      // The antialiased rim of a solid is not a tint: screened, it would print as a saw of
      // half dots. A plate's edge is as sharp as its film, so a rim pixel keeps its coverage.
      const rim =
        raw < 0.98 &&
        Math.max(tone(x - aa, y), tone(x + aa, y), tone(x, y - aa), tone(x, y + aa)) >= 0.98;
      let cover = rim
        ? Math.min(1, Math.max(0, raw + edge / aa))
        : halftoneCoverage(x, y, t, screen, aa, edge);
      if (cover <= 0) continue;
      const press = pressure ? Math.min(1, Math.max(0, pressure(x, y))) : 1;
      if (squeeze > 0 && raw > 0.5) {
        // The plate's edge pushes the ink film outward as it meets the paper, so a solid prints
        // a darker outline around a thinner middle: the halo of letterpress and rubber stamps.
        let inside = 0;
        for (const [dx, dy] of RING) inside += tone(x + dx, y + dy);
        cover *= 1 - squeeze * Math.max(0, (inside / RING.length - 0.75) / 0.25);
      }
      // A light press thins the ink film as well as leaving more of the tooth bare.
      if (pressure) cover *= 0.45 + 0.55 * press;
      if (starve > 0) {
        // Where the paper's tooth is low the roller misses it: small pale specks, more of
        // them in solids, where the ink film is spread thinnest, and where the press is light.
        const tooth = fbm(x / 1.8 + 31, y / 1.8 + 17, seed, 2);
        const level = 0.7 - 0.1 * t - (1 - press) * 0.3;
        const speck = Math.min(1, Math.max(0, (tooth - level) / 0.08));
        // and the drum lays ink unevenly: a slow roll across the sheet and a finer mottle.
        const density =
          0.86 + 0.08 * fbm(x / 60, y / 60, seed, 2) + 0.06 * fbm(x / 7 + 5, y / 7 + 9, seed, 2);
        cover *= (1 - starve * speck) * density;
      }
      const offset = (py * w + px) * 4;
      image.data[offset] = r * 255;
      image.data[offset + 1] = g * 255;
      image.data[offset + 2] = b * 255;
      image.data[offset + 3] = cover * 255;
    }
  }
  context.putImageData(image, 0, 0);
  return context.canvas;
}

/**
 * Draws a plate made by `printPlate` at `x`, `y` with its misregistration, combined with what
 * is already there as `overprintStyle` says. The context should be scaled to CSS pixels.
 */
export function drawPlate(
  context: CanvasRenderingContext2D,
  plate: HTMLCanvasElement,
  x: number,
  y: number,
  ratio: number,
  shift: { x: number; y: number; turn: number },
  style: { mode: GlobalCompositeOperation; opacity: number },
): void {
  const width = plate.width / ratio;
  const height = plate.height / ratio;
  context.save();
  context.globalCompositeOperation = style.mode;
  context.globalAlpha = style.opacity;
  context.translate(x + width / 2 + shift.x, y + height / 2 + shift.y);
  context.rotate(shift.turn);
  context.drawImage(plate, -width / 2, -height / 2, width, height);
  context.restore();
}

/**
 * A tone function from a drawing: draw shapes, gradients or type in any opaque color, and the
 * drawn coverage (alpha) becomes the plate's tone. This is how a plate is made from art, as a
 * film positive is: what is drawn half transparent prints as a tint.
 */
export function toneFromDrawing(
  width: number,
  height: number,
  ratio: number,
  draw: (context: CanvasRenderingContext2D) => void,
): (x: number, y: number) => number {
  const w = Math.ceil(width * ratio);
  const h = Math.ceil(height * ratio);
  const context = scratchContext(w, h);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  draw(context);
  const pixels = context.getImageData(0, 0, w, h).data;
  return (x, y) => {
    const px = Math.min(w - 1, Math.max(0, Math.floor(x * ratio)));
    const py = Math.min(h - 1, Math.max(0, Math.floor(y * ratio)));
    return (pixels[(py * w + px) * 4 + 3] ?? 0) / 255;
  };
}
