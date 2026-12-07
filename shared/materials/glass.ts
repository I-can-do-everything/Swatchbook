import type { Rgba } from '../runtime/color';
import type { Random } from '../runtime/random';
import { blurField, createField, type Field, scratchContext } from './field';

/**
 * Where reeded (fluted) glass shows the scene behind it, for a point `x` in CSS pixels. Each
 * rib is a narrow cylindrical lens: it shows a small strip of the scene around its own center,
 * spread across its width and, with the scene a little way behind, turned around. A negative
 * `magnification` above -1 is what a hand-blown or pressed reeded pane looks like: a scene
 * broken into vertical bands that each hold a mirrored, stretched sliver of it. A blur gives
 * none of this: colors stay sharp inside each rib and jump at the joints.
 */
export function ribSource(x: number, pitch: number, magnification = -0.45): number {
  const center = (Math.floor(x / pitch) + 0.5) * pitch;
  return center + (x - center) * magnification;
}

/**
 * The light on a rib at `x`, from -1 to 1 for shading. Each rib is a cylinder: the half facing
 * the light (`side` -1 for light from the left, 1 from the right) is a little brighter, with a
 * narrow highlight on its shoulder, and the joint between ribs, where the glass turns away from
 * the eye and reflects the darker room, is a soft crease. Evenly spaced lines would read as a
 * pattern laid on top; the gradient across each rib is what makes it read as round glass.
 */
export function ribShade(x: number, pitch: number, side = -1): number {
  const t = ((((x / pitch) % 1) + 1) % 1) * 2 - 1;
  const facing = 0.3 * t * side;
  const highlight = Math.exp(-(((t - side * 0.5) / 0.16) ** 2)) * 0.7;
  const crease = Math.exp(-(((Math.abs(t) - 1) / 0.2) ** 2)) * 0.8;
  return facing + highlight - crease;
}

export interface FlutedOptions {
  ratio: number;
  pitch: number;
  magnification?: number;
  /** -1 when the light comes from the left, 1 from the right. */
  side?: number;
  /** How strong the rib highlights and creases are, 0 to 1. */
  shading?: number;
}

/**
 * Draws `source` (a canvas the size of the region, at device pixels) as seen through reeded
 * glass covering the region at `x`, `y`. It copies one device column at a time from where
 * `ribSource` says, so it costs one draw per column, then lays the rib shading over it. The
 * context should be scaled to CSS pixels.
 */
export function drawFluted(
  context: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  x: number,
  y: number,
  options: FlutedOptions,
): void {
  const { ratio, pitch } = options;
  const magnification = options.magnification ?? -0.45;
  const side = options.side ?? -1;
  const shading = options.shading ?? 0.5;
  const columns = source.width;
  const height = source.height / ratio;
  context.save();
  // Two source columns per screen column: the rib's curve blurs a little across, never down.
  context.imageSmoothingEnabled = true;
  for (let column = 0; column < columns; column++) {
    const cx = (column + 0.5) / ratio;
    const from = Math.min(
      columns - 2,
      Math.max(0, Math.floor(ribSource(cx, pitch, magnification) * ratio - 0.5)),
    );
    context.drawImage(source, from, 0, 2, source.height, x + column / ratio, y, 1 / ratio, height);
  }
  context.restore();
  // The shading for one rib, as a repeating pattern: white for light, black for the creases.
  const ribWidth = Math.max(1, Math.round(pitch * ratio));
  const tile = scratchContext(ribWidth, 1);
  const image = tile.createImageData(ribWidth, 1);
  for (let px = 0; px < ribWidth; px++) {
    const shade = ribShade((px + 0.5) / ratio, ribWidth / ratio, side) * shading;
    const offset = px * 4;
    const level = shade > 0 ? 255 : 0;
    image.data[offset] = level;
    image.data[offset + 1] = level;
    image.data[offset + 2] = level;
    image.data[offset + 3] = Math.min(1, Math.abs(shade)) * 255;
  }
  tile.putImageData(image, 0, 0);
  const pattern = context.createPattern(tile.canvas, 'repeat');
  if (!pattern) return;
  pattern.setTransform(new DOMMatrix().translateSelf(x, 0).scaleSelf(1 / ratio, 1));
  context.save();
  context.fillStyle = pattern;
  context.fillRect(x, y, columns / ratio, height);
  context.restore();
}

/**
 * Where a magnifying lens of `power` (2 doubles) centered at `cx`, `cy` with `radius` shows the
 * scene, for a point inside it. A real reading glass is not a uniform zoom: magnification grows
 * toward the rim (pincushion), which is what makes a lens read as glass and not a zoomed box.
 */
export function lensSource(
  x: number,
  y: number,
  cx: number,
  cy: number,
  radius: number,
  power = 1.8,
): [number, number] {
  const dx = x - cx;
  const dy = y - cy;
  const r = Math.hypot(dx, dy) / radius;
  if (r >= 1) return [x, y];
  const scale = (1 / power) * (1 - 0.22 * r * r);
  return [cx + dx * scale, cy + dy * scale];
}

/**
 * Draws `source` (a canvas of the whole stage, at device pixels) through a lens: each device
 * pixel inside the lens is read from `lensSource`, bilinear, then a thin dark rim and a light
 * catch are drawn on the glass's edge. The context should be scaled to CSS pixels.
 */
export function drawLens(
  context: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  cx: number,
  cy: number,
  radius: number,
  ratio: number,
  power = 1.8,
): void {
  const reader = source.getContext('2d', { willReadFrequently: true });
  if (!reader) return;
  const pixels = reader.getImageData(0, 0, source.width, source.height).data;
  const size = Math.ceil(radius * 2 * ratio);
  const left = Math.floor((cx - radius) * ratio);
  const top = Math.floor((cy - radius) * ratio);
  const out = scratchContext(size, size);
  const image = out.createImageData(size, size);
  const read = (sx: number, sy: number, channel: number) => {
    const fx = Math.min(source.width - 1, Math.max(0, sx));
    const fy = Math.min(source.height - 1, Math.max(0, sy));
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = Math.min(source.width - 1, x0 + 1);
    const y1 = Math.min(source.height - 1, y0 + 1);
    const tx = fx - x0;
    const ty = fy - y0;
    const at = (px: number, py: number) => pixels[(py * source.width + px) * 4 + channel] ?? 0;
    const a = at(x0, y0) + (at(x1, y0) - at(x0, y0)) * tx;
    const b = at(x0, y1) + (at(x1, y1) - at(x0, y1)) * tx;
    return a + (b - a) * ty;
  };
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (left + px + 0.5) / ratio;
      const y = (top + py + 0.5) / ratio;
      const distance = Math.hypot(x - cx, y - cy);
      if (distance > radius) continue;
      const [sx, sy] = lensSource(x, y, cx, cy, radius, power);
      const offset = (py * size + px) * 4;
      for (let channel = 0; channel < 3; channel++) {
        image.data[offset + channel] = read(sx * ratio - 0.5, sy * ratio - 0.5, channel);
      }
      image.data[offset + 3] = Math.min(1, (radius - distance) * ratio) * 255;
    }
  }
  out.putImageData(image, 0, 0);
  context.drawImage(out.canvas, left / ratio, top / ratio, size / ratio, size / ratio);
}

/**
 * The share of light passing a row of slats (a blind, a grille, a pergola) at `x`, when the
 * shadow is blurred over `width` pixels: an exact box filter of the square wave, so a shadow far
 * from its slats turns soft and grey, and once the penumbra passes the period, an even wash,
 * as it does on a real wall. `duty` is the open share of each `period`.
 */
export function stripeCoverage(x: number, period: number, duty: number, width: number): number {
  const open = (u: number) => {
    const cycles = Math.floor(u / period);
    return cycles * duty * period + Math.min(u - cycles * period, duty * period);
  };
  if (width < 1e-6) return ((x % period) + period) % period < duty * period ? 1 : 0;
  return (open(x + width / 2) - open(x - width / 2)) / width;
}

/** One sine wave of a glass or water surface: direction times wavenumber, height and phase. */
export interface Wave {
  kx: number;
  ky: number;
  amplitude: number;
  phase: number;
  /** Radians per second the wave moves, for water; zero for glass. */
  speed: number;
}

/**
 * A seeded set of waves for a rippled water or glass surface. Real water carries a spectrum, not
 * one wave: the lengths here spread from about 0.5 to 2.2 times `wavelength`, in scattered
 * directions, and every wave has about the same steepness. A wave's curvature grows with its
 * steepness over its length, so the short waves focus first and draw the sharp net of lines,
 * while the long ones bend that net and add broad, soft light, which is the hierarchy of bright
 * and faint lines a pool floor shows. Longer waves travel faster, as on deep water, where speed
 * grows with the square root of the length.
 */
export function surfaceWaves(random: Random, count = 12, wavelength = 120, speed = 0.5): Wave[] {
  return Array.from({ length: count }, (_, index) => {
    // Directions are spread evenly with a seeded jitter, so no two waves run together, and
    // stepped through out of order, so the long waves do not all run one way.
    const angle = ((((index * 5) % count) + random.range(0.1, 0.9)) / count) * Math.PI * 2;
    const length = wavelength * 0.5 * 4.4 ** ((index + random.next()) / count);
    const k = (Math.PI * 2) / length;
    return {
      kx: Math.cos(angle) * k,
      ky: Math.sin(angle) * k,
      amplitude: random.range(0.75, 1.25) / (k * Math.sqrt(count) * 6),
      phase: random.range(0, Math.PI * 2),
      speed: speed * Math.sqrt(k * wavelength) * random.range(0.85, 1.15),
    };
  });
}

/** The slope of the surface the waves make at `x`, `y`, at `time`. */
export function waveSlope(
  waves: readonly Wave[],
  x: number,
  y: number,
  time = 0,
): [number, number] {
  let gx = 0;
  let gy = 0;
  for (const wave of waves) {
    const slope =
      wave.amplitude * Math.cos(wave.kx * x + wave.ky * y + wave.phase + wave.speed * time);
    gx += slope * wave.kx;
    gy += slope * wave.ky;
  }
  return [gx, gy];
}

/** The waves as a flat list of vec4 (kx, ky, amplitude, phase + speed * time) for a uniform array. */
export function wavesUniform(waves: readonly Wave[], time = 0): number[] {
  return waves.flatMap((wave) => [
    wave.kx,
    wave.ky,
    wave.amplitude,
    wave.phase + wave.speed * time,
  ]);
}

/**
 * Caustics on a floor under rippled water or glass, as a field of light (1 is the light that
 * arrives with no water in the way), made the way light makes them: rays are cast down from a
 * fine grid, bent by the slope of the surface over a `depth` of travel, and counted where they
 * land. Where the ripples fold the rays over each other the count piles into thin bright lines,
 * and where two folds cross into a brighter knot; elsewhere it thins. The sun is a disc, not a
 * point, so the lines soften with depth: `soften` is that blur in CSS pixels. This is the canvas
 * version, at device pixels; `causticVertex` in `glass-glsl.ts` casts the same rays on the GPU.
 */
export function causticField(
  width: number,
  height: number,
  ratio: number,
  waves: readonly Wave[],
  options: { depth?: number; time?: number; samples?: number; soften?: number } = {},
): Field {
  const depth = options.depth ?? 110;
  const time = options.time ?? 0;
  const samples = options.samples ?? 3;
  const field = createField(width * ratio, height * ratio);
  const step = 1 / (ratio * samples);
  const weight = 1 / (samples * samples);
  // Rays that start beyond the edge can still land inside it.
  const margin = depth * 0.6;
  for (let y = -margin; y < height + margin; y += step) {
    for (let x = -margin; x < width + margin; x += step) {
      const [gx, gy] = waveSlope(waves, x, y, time);
      // Splat the ray where it lands, shared between the four nearest pixels.
      const fx = (x + gx * depth) * ratio - 0.5;
      const fy = (y + gy * depth) * ratio - 0.5;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const tx = fx - x0;
      const ty = fy - y0;
      const add = (px: number, py: number, share: number) => {
        if (px < 0 || py < 0 || px >= field.width || py >= field.height) return;
        const index = py * field.width + px;
        field.data[index] = (field.data[index] ?? 0) + share * weight;
      };
      add(x0, y0, (1 - tx) * (1 - ty));
      add(x0 + 1, y0, tx * (1 - ty));
      add(x0, y0 + 1, (1 - tx) * ty);
      add(x0 + 1, y0 + 1, tx * ty);
    }
  }
  return blurField(field, (options.soften ?? 0.6) * ratio, 2);
}

/**
 * Values up to `knee` pass unchanged, and brighter ones bend smoothly toward `ceiling` without
 * reaching it, so gathered light keeps its shape instead of flattening to a clipped patch. A
 * ceiling below 1 keeps the brightest highlight short of white, as docs/materials.md asks.
 * `sbRollOff` in `glass-glsl.ts` is its twin.
 */
export function rollOff(value: number, knee: number, ceiling = 1): number {
  if (value < knee) return value;
  const room = ceiling - knee;
  return ceiling - room * Math.exp((knee - value) / room);
}

/**
 * The color of a surface of color `base` where a share `amount` of direct light of color `light`
 * falls on it. Direct sun is several times brighter than the light that fills a room's shadows,
 * so in daylight the shade is the surface darkened, not the surface itself, and the lit patch
 * goes toward the light's own color: a patch of sun on a pale wall must still stand out. At night
 * (`dark`) the ground is already the dark of the room, and the lamp's light is added to it.
 * `amount` may pass 1 where light is gathered, as in caustics, and rolls off toward white.
 */
export function sunlit(base: Rgba, light: Rgba, amount: number, dark = false): Rgba {
  return [0, 1, 2]
    .map((channel) => {
      const b = base[channel] ?? 0;
      const l = light[channel] ?? 0;
      const value = dark ? b + l * 0.42 * amount : b * 0.72 + (l - b * 0.72) * 0.9 * amount;
      return rollOff(value, 0.8, 1);
    })
    .concat(1) as Rgba;
}
