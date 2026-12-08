import { type NoiseSeed, valueNoise } from '../../../../shared/materials/noise';
import { createRandom } from '../../../../shared/runtime/random';

/** A box in CSS pixels, measured from the piece's top left corner. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Where a drop of ink lands (CSS pixels from the piece's top left), when (in view progress, 0 as
 * the piece enters at the bottom of the viewport and 1 as it leaves at the top), how far its
 * bloom spreads before it meets the others, and how much pigment it carries.
 */
export interface Drop {
  x: number;
  y: number;
  start: number;
  radius: number;
  load: number;
  /** 1 for a drop that lands wetter than the paper round it, and runs back into its neighbors. */
  wet: number;
}

/** A round bloom of the second pigment, in CSS pixels: where it was dropped and how far it ran. */
export interface Stain {
  x: number;
  y: number;
  radius: number;
}

export interface Bloom {
  drops: Drop[];
  /**
   * The second pigment, dropped into the first while it was wet: a few overlapping blooms that
   * the shader joins into one irregular patch.
   */
  stains: Stain[];
  /** The distance a bloom spreads in `pace`, in CSS pixels. */
  reach: number;
  /** The view progress a bloom takes to spread `reach`. */
  pace: number;
  /** The direction of the paper's fibers, in radians. */
  fiber: number;
  /** How far apart the drops land, in CSS pixels. */
  spacing: number;
  /** The view progress by which every point has its ink, whatever the drops say. */
  last: number;
  seed: NoiseSeed;
}

/** The most drops the shader takes. */
export const MAX_DROPS = 40;
/** The most blooms of the second pigment the shader takes. */
export const MAX_STAINS = 8;
/** A bloom spreads with distance to this power, so it slows as it goes, like water soaking out. */
export const SPREAD = 1.7;
/** Where a line is in the viewport when its drop lands: this share of the way down from the top. */
export const LAND = 0.58;
/** How far up the viewport a line travels while its bloom spreads `REACH`, as a share of it. */
export const BLOOM = 0.2;
/** The reach a bloom covers while its line rises `BLOOM` of the viewport, in CSS pixels. */
const REACH = 180;
/** A bloom spreads further along the fibers than across them, by this much. */
export const ALONG = 1.25;
/** How far the paper's unevenness pushes the blooms about, in CSS pixels. */
export const WARP = 36;

/**
 * Lays out the drops that wet the paper around `text`, in a piece `size` big seen through a
 * viewport `viewport` pixels tall. The drops land on a loose grid over the text and a margin
 * round it, the corners now and then left dry so the wash is not a box; each lands when its
 * line is `LAND` of the way down the viewport, a little sooner or later. Pigments come in
 * patches rather than one drop in one color and the next in the other. `last` is the view
 * progress the page can reach (1 if it can scroll the piece all the way out): no point waits
 * for ink past it.
 */
export function layOut(
  seed: number,
  text: Box,
  size: { width: number; height: number },
  viewport: number,
  last = 1,
): Bloom {
  const random = createRandom(seed);
  const noise: NoiseSeed = [Math.floor(random.range(0, 9000)), Math.floor(random.range(0, 9000))];
  const travel = Math.max(1, viewport + size.height);
  const area = (text.width + 160) * (text.height + 160);
  let spacing = Math.min(220, Math.max(110, Math.sqrt(area / 16)));
  let margin = 0;
  let columns = 1;
  let rows = 1;
  // Wider spacing until the grid fits the shader.
  for (;;) {
    margin = spacing * 0.4;
    columns = Math.max(1, Math.round((text.width + margin * 2) / spacing));
    rows = Math.max(1, Math.round((text.height + margin * 2) / spacing));
    if (columns * rows <= MAX_DROPS) break;
    spacing *= 1.1;
  }
  const cellWidth = (text.width + margin * 2) / columns;
  const cellHeight = (text.height + margin * 2) / rows;
  const cell = Math.max(cellWidth, cellHeight);
  const drops: Drop[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const edgeX = column === 0 || column === columns - 1;
      const edgeY = row === 0 || row === rows - 1;
      // A corner left dry, now and then, where the grid is big enough to spare it.
      if (edgeX && edgeY && columns > 2 && rows > 2 && random.next() < 0.5) continue;
      const x = text.x - margin + (column + 0.5 + random.range(-0.3, 0.3)) * cellWidth;
      const y = text.y - margin + (row + 0.5 + random.range(-0.3, 0.3)) * cellHeight;
      drops.push({
        x,
        y,
        start: 0,
        // Drops on the outside run further out or stop short, so the edge is lobed.
        radius: cell * (edgeX || edgeY ? random.range(0.6, 1.05) : random.range(0.8, 1)),
        load: random.range(0.85, 1.15),
        wet: random.next() < 0.2 ? 1 : 0,
      });
    }
  }
  // A wider bloom takes longer, so its front keeps the same speed up the page.
  const pace = ((BLOOM * viewport) / travel) * Math.max(1, cell / REACH);
  const end = Math.max(0.05, Math.min(1, last) - 0.02);
  for (const drop of drops) {
    // A wet drop comes a little after the others round it, into paper that has begun to dry.
    const late = drop.wet ? 0.06 : 0;
    const lands = (viewport * (1 - LAND + late + random.range(-0.03, 0.03)) + drop.y) / travel;
    drop.start = Math.min(end - pace * 1.2, Math.max(0.01, lands));
  }
  const stains: Stain[] = [];
  // The second pigment lands on one drop, sometimes two, and runs out from it in a main bloom
  // and a few smaller lobes at uneven angles and distances, so the patch it leaves is lumpy and
  // never takes the shape of the grid.
  // It lands on the text rather than at its sides, where it could run off the piece.
  const inner = drops.filter(
    (drop) =>
      drop.x > text.x + text.width * 0.15 &&
      drop.x < text.x + text.width * 0.85 &&
      drop.y > text.y &&
      drop.y < text.y + text.height,
  );
  const landing = inner.length > 0 ? inner : drops;
  const patches = drops.length > 8 && random.next() < 0.5 ? 2 : 1;
  for (let patch = 0; patch < patches; patch++) {
    const centre = landing[Math.floor(random.next() * landing.length)];
    if (!centre) break;
    const main = cell * (patch === 0 ? random.range(0.8, 1.05) : random.range(0.4, 0.55));
    stains.push({ x: centre.x, y: centre.y, radius: main });
    const lobes = patch === 0 ? 4 : 1;
    const turn = random.range(0, Math.PI * 2);
    for (let lobe = 0; lobe < lobes; lobe++) {
      const angle = turn + ((lobe + random.range(-0.35, 0.35)) * Math.PI * 2) / lobes;
      const distance = main * random.range(0.6, 1.05);
      stains.push({
        x: centre.x + Math.cos(angle) * distance,
        y: centre.y + Math.sin(angle) * distance,
        radius: main * random.range(0.3, 0.65),
      });
    }
  }
  drops.sort((a, b) => a.start - b.start);
  return {
    drops,
    stains,
    reach: cell,
    pace,
    fiber: random.range(-0.5, 0.5),
    spacing: cell,
    last: end,
    seed: noise,
  };
}

/** Octave seeds for the warp and the fray, made once rather than for every point. */
function octaves(seed: NoiseSeed, offset: number, count: number): NoiseSeed[] {
  return Array.from({ length: count }, (_, octave) => [
    seed[0] + offset + octave * 131,
    seed[1] + offset + octave * 71,
  ]);
}

/** `fbm` with its octave seeds given, which allocates nothing. */
function sum(x: number, y: number, seeds: NoiseSeed[]): number {
  let total = 0;
  let weight = 0.5;
  let scale = 1;
  let weights = 0;
  for (const seed of seeds) {
    total += weight * valueNoise(x * scale, y * scale, seed);
    weights += weight;
    weight *= 0.5;
    scale *= 2;
  }
  return total / weights;
}

/**
 * Times when the ink reaches points of the piece, for the veil. `at(x, y)` is the view progress
 * at which the first bloom gets there: the start of a drop plus `pace` times the distance to it,
 * over `reach`, to the power `SPREAD`. Distances are stretched along the fibers and taken on
 * paper the unevenness has pushed about (the same warp the shader uses, so the fronts end where
 * the blooms meet), and the front is frayed a little along the fibers, so it fingers out.
 */
export function arrivals(bloom: Bloom): (x: number, y: number) => number {
  const warp = octaves(bloom.seed, 3, 3);
  const warpY = octaves(bloom.seed, 5, 3);
  const fray = octaves(bloom.seed, 9, 2);
  const cos = Math.cos(bloom.fiber);
  const sin = Math.sin(bloom.fiber);
  const far = (bloom.reach * 2.4) ** 2;
  const { drops, pace, reach, last } = bloom;
  return (x, y) => {
    const wx = x + WARP * (sum(x / 150, y / 150, warp) - 0.5);
    const wy = y + WARP * (sum(x / 150 + 7.3, y / 150, warpY) - 0.5);
    const along = (x * cos + y * sin) / 30;
    const across = (y * cos - x * sin) / 9;
    const frayed = 1 + 0.16 * (sum(along, across, fray) - 0.5);
    let first = last;
    for (const drop of drops) {
      if (drop.start >= first) continue;
      const dx = wx - drop.x;
      const dy = wy - drop.y;
      if (dx * dx + dy * dy > far) continue;
      const u = (dx * cos + dy * sin) / ALONG;
      const v = dy * cos - dx * sin;
      const t = drop.start + pace * ((Math.sqrt(u * u + v * v) * frayed) / reach) ** SPREAD;
      if (t < first) first = t;
    }
    return first;
  };
}
