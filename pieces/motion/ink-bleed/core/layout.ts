import { createRandom } from '../../../../shared/runtime/random';

/** A box in CSS pixels, measured from the piece's top left corner. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where a drop of ink lands, when (0 to 1 of the reveal) and with which pigment (0 or 1). */
export interface Drop {
  x: number;
  y: number;
  start: number;
  pigment: number;
}

export interface Bloom {
  drops: Drop[];
  /** The distance that sets the pace of the spread, in CSS pixels. */
  span: number;
  /** Scales the spread so the wet area around the text is reached by `LAST`. */
  pace: number;
  /** How far the wet area reaches past the text, in CSS pixels. */
  margin: number;
  /** The direction of the paper's fibers, in radians. */
  fiber: number;
}

/** The most drops the shader takes. */
export const MAX_DROPS = 7;
/** The spread follows distance to this power, so it slows as it goes, like water soaking out. */
export const SPREAD = 1.7;
/**
 * The arrival time, without the paper's unevenness, of the last point of the wet area. The
 * unevenness stretches a few points later, and the reveal ends at 1.
 */
export const LAST = 0.8;

/** The arrival time at `x, y` of ink from `drop`, before the paper bends it. */
export function arrival(drop: Drop, x: number, y: number, bloom: Bloom): number {
  return drop.start + bloom.pace * (Math.hypot(x - drop.x, y - drop.y) / bloom.span) ** SPREAD;
}

/**
 * Lays out the drops that wet the paper around `text`: a first drop near the start of the text,
 * the rest spread along it at slightly later times, alternating loosely between two pigments.
 */
export function layOut(seed: number, text: Box): Bloom {
  const random = createRandom(seed);
  const area = text.width * text.height;
  const count = Math.max(3, Math.min(MAX_DROPS, Math.round(area / 70000) + 2));
  const margin = Math.max(24, Math.min(80, Math.min(text.width, text.height) * 0.2));
  const span = Math.hypot(text.width, text.height) + margin * 2;
  const wide = text.width >= text.height;
  const drops: Drop[] = [];
  for (let index = 0; index < count; index++) {
    // Stratified along the longer side, so the drops cover the text without clumping.
    const along = (index + random.range(index === 0 ? 0.1 : 0.2, index === 0 ? 0.4 : 0.8)) / count;
    const across = random.range(0.15, 0.85);
    drops.push({
      x: text.x + text.width * (wide ? along : across),
      y: text.y + text.height * (wide ? across : along),
      start: index === 0 ? 0 : random.range(0.04, 0.3),
      pigment: random.next() < 0.3 ? 1 : 0,
    });
  }
  // The first drop lands where reading starts; the others follow in the order they land.
  drops.sort((a, b) => a.start - b.start);
  const bloom: Bloom = { drops, span, pace: 1, margin, fiber: random.range(-0.5, 0.5) };
  // The pace that brings ink to the last point of the wet area at LAST, found by bisection over
  // a grid of points, since a later drop's start does not scale with the pace.
  const latest = (): number => {
    let last = 0;
    const steps = 16;
    for (let row = 0; row <= steps; row++) {
      for (let column = 0; column <= steps; column++) {
        const x = text.x - margin + ((text.width + margin * 2) * column) / steps;
        const y = text.y - margin + ((text.height + margin * 2) * row) / steps;
        let first = Number.POSITIVE_INFINITY;
        for (const drop of drops) first = Math.min(first, arrival(drop, x, y, bloom));
        last = Math.max(last, first);
      }
    }
    return last;
  };
  let low = 0;
  let high = 64;
  for (let step = 0; step < 22; step++) {
    bloom.pace = (low + high) / 2;
    if (latest() > LAST) high = bloom.pace;
    else low = bloom.pace;
  }
  bloom.pace = low;
  return bloom;
}
