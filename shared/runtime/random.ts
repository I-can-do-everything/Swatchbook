export interface Random {
  /** A float in [0, 1). */
  next(): number;
  /** A float in [min, max). */
  range(min: number, max: number): number;
  /** An integer from `min` to `max`, both included. */
  int(min: number, max: number): number;
  /** One item of a non-empty array. */
  pick<T>(items: readonly T[]): T;
  /** A normally distributed float with the given mean and standard deviation. */
  gaussian(mean?: number, deviation?: number): number;
  /** An independent generator derived from this one, so adding draws here does not shift it. */
  fork(): Random;
}

/** Turns a number or a string into a 32-bit seed. */
export function hashSeed(seed: number | string): number {
  const text = String(seed);
  // FNV-1a: tiny, and spreads similar seeds such as 1 and 2 far apart.
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * A seeded generator (Mulberry32). The same seed gives the same sequence in every browser,
 * which is what makes screenshots reproducible. It is not suitable for anything secret.
 */
export function createRandom(seed: number | string = 1): Random {
  let state = hashSeed(seed);

  function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  const random: Random = {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick(items) {
      if (items.length === 0) throw new RangeError('pick() needs at least one item.');
      return items[Math.floor(next() * items.length)] as (typeof items)[number];
    },
    gaussian(mean = 0, deviation = 1) {
      // Box-Muller; 1 - next() avoids log(0).
      const u = 1 - next();
      const v = next();
      return mean + deviation * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    fork: () => createRandom(Math.floor(next() * 4294967296)),
  };
  return random;
}
