/**
 * Measures how light falls off around the brightest parts of a picture, to spot glow: a bright
 * line that lands on a surface stops at its edge, and a glowing one fades out over a wide halo.
 * The figures are for a person to read beside the picture. Nothing here passes or fails a piece.
 */

export interface Picture {
  data: Uint8Array;
  width: number;
  height: number;
  /** 3 for RGB, 4 for RGBA. */
  channels: number;
}

export interface Falloff {
  /** Median CIE L* of the picture. */
  groundL: number;
  /** CIE L* of the brightest 0.1 % of pixels. */
  peakL: number;
  /** Share of pixels with a channel at 250 or more, which is where a highlight has gone flat. */
  clippedShare: number;
  /** Median L* of what lies 24 to 48 px from the bright cores, the ground they sit on. */
  nearGroundL: number | null;
  /**
   * For each distance in px from the bright cores, the share of the step from that ground up to
   * the peak that is still there. Null when no bright line or spot stands out from the ground
   * away from broad bright areas.
   */
  halo: Record<number, number> | null;
}

export const HALO_DISTANCES = [2, 4, 8, 16] as const;
const NEAR_GROUND = { from: 24, to: 48 };
// Below this step a highlight does not stand out enough to glow.
const MIN_STEP = 15;
// A pixel belongs to a bright core when it is in the top tenth of the step from ground to peak.
const CORE = 0.9;
// Half way up the step counts as lit, and a lit area wider than twice BROAD px is broad.
const LIT = 0.5;
const BROAD = 12;
// Fewer bright line or spot pixels than this leave nothing to measure.
const MIN_CORE = 200;
const BINS = 1001;

function lightness(r: number, g: number, b: number): number {
  const linear = (value: number) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const y = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  return y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : (24389 / 27) * y;
}

// Medians come from histograms in steps of 0.1 L*, so a full-size screenshot needs no sorting.
class Histogram {
  readonly counts = new Uint32Array(BINS);
  total = 0;
  add(value: number) {
    const bin = Math.max(0, Math.min(BINS - 1, Math.round(value * 10)));
    this.counts[bin] = (this.counts[bin] ?? 0) + 1;
    this.total++;
  }
  quantile(q: number): number | null {
    if (this.total === 0) return null;
    const target = q * (this.total - 1);
    let seen = 0;
    for (let bin = 0; bin < BINS; bin++) {
      seen += this.counts[bin] ?? 0;
      if (seen > target) return bin / 10;
    }
    return (BINS - 1) / 10;
  }
}

/**
 * Distance in px from every pixel to the nearest pixel in the mask, by the 3-4 chamfer, which is
 * within 8 % of the true distance and takes two passes.
 */
export function distanceFrom(mask: Uint8Array, width: number, height: number): Float32Array {
  const far = 3 * (width + height);
  const d = new Float32Array(width * height);
  for (let i = 0; i < d.length; i++) d[i] = mask[i] ? 0 : far;
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height ? far : (d[y * width + x] ?? far);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      d[i] = Math.min(
        d[i] ?? far,
        at(x - 1, y) + 3,
        at(x, y - 1) + 3,
        at(x - 1, y - 1) + 4,
        at(x + 1, y - 1) + 4,
      );
    }
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      d[i] = Math.min(
        d[i] ?? far,
        at(x + 1, y) + 3,
        at(x, y + 1) + 3,
        at(x + 1, y + 1) + 4,
        at(x - 1, y + 1) + 4,
      );
    }
  }
  for (let i = 0; i < d.length; i++) d[i] = (d[i] ?? far) / 3;
  return d;
}

export function falloff(picture: Picture): Falloff {
  const { data, width, height, channels } = picture;
  const count = width * height;
  const l = new Float32Array(count);
  const all = new Histogram();
  let clipped = 0;
  for (let i = 0; i < count; i++) {
    const r = data[i * channels] ?? 0;
    const g = data[i * channels + 1] ?? 0;
    const b = data[i * channels + 2] ?? 0;
    const value = lightness(r, g, b);
    l[i] = value;
    all.add(value);
    if (r >= 250 || g >= 250 || b >= 250) clipped++;
  }
  const groundL = all.quantile(0.5) ?? 0;
  const peakL = all.quantile(0.999) ?? 0;
  const result = { groundL, peakL, clippedShare: clipped / count, nearGroundL: null, halo: null };
  if (peakL - groundL < MIN_STEP) return result;

  const step0 = peakL - groundL;
  const lit = new Uint8Array(count);
  for (let i = 0; i < count; i++) lit[i] = (l[i] ?? 0) < groundL + LIT * step0 ? 1 : 0;
  // Broad lit areas, such as the lit face of a form or a moon, shade off into their surroundings
  // by design, so they and the ground near them are left out and only lines and spots are
  // measured. They are what is left of the half-lit area after an opening: shrink it by BROAD px,
  // which removes a line however much it glows, then grow it back.
  const inside = distanceFrom(lit, width, height);
  const shrunk = new Uint8Array(count);
  for (let i = 0; i < count; i++) shrunk[i] = (inside[i] ?? 0) > BROAD ? 1 : 0;
  const toBroad = distanceFrom(shrunk, width, height);
  const threshold = groundL + CORE * step0;
  const cores = new Uint8Array(count);
  let coreCount = 0;
  for (let i = 0; i < count; i++) {
    cores[i] = (l[i] ?? 0) >= threshold && (toBroad[i] ?? 0) > BROAD ? 1 : 0;
    coreCount += cores[i] ?? 0;
  }
  if (coreCount < MIN_CORE) return result;
  const distance = distanceFrom(cores, width, height);

  const rings = new Map(HALO_DISTANCES.map((d) => [d, new Histogram()]));
  const near = new Histogram();
  for (let i = 0; i < count; i++) {
    if ((toBroad[i] ?? 0) <= BROAD + NEAR_GROUND.to) continue;
    const d = distance[i] ?? 0;
    const value = l[i] ?? 0;
    rings.get(Math.round(d) as (typeof HALO_DISTANCES)[number])?.add(value);
    if (d >= NEAR_GROUND.from && d <= NEAR_GROUND.to) near.add(value);
  }
  // Where the cores are too dense to leave a clear ground near them, the picture's median stands in.
  const nearGroundL = near.total >= count * 0.005 ? (near.quantile(0.5) ?? groundL) : groundL;
  const step = peakL - nearGroundL;
  if (step < MIN_STEP) return { ...result, nearGroundL };
  const halo: Record<number, number> = {};
  for (const [d, ring] of rings) {
    const median = ring.quantile(0.5);
    if (median !== null) halo[d] = (median - nearGroundL) / step;
  }
  return { ...result, nearGroundL, halo: Object.keys(halo).length > 0 ? halo : null };
}
