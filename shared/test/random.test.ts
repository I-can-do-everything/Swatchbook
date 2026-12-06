import { describe, expect, it } from 'vitest';
import { createRandom, hashSeed } from '../runtime/random.ts';

describe('createRandom', () => {
  it('repeats the same sequence for the same seed', () => {
    const a = createRandom(42);
    const b = createRandom(42);
    expect(Array.from({ length: 20 }, a.next)).toEqual(Array.from({ length: 20 }, b.next));
  });

  it('gives different sequences for neighboring seeds', () => {
    expect(createRandom(1).next()).not.toBe(createRandom(2).next());
    expect(createRandom('paper').next()).not.toBe(createRandom('papes').next());
  });

  it('stays inside the requested ranges', () => {
    const random = createRandom(7);
    const ints = new Set<number>();
    for (let index = 0; index < 2000; index++) {
      const value = random.next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      const ranged = random.range(-3, 5);
      expect(ranged).toBeGreaterThanOrEqual(-3);
      expect(ranged).toBeLessThan(5);
      ints.add(random.int(1, 6));
    }
    expect([...ints].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('spreads values evenly enough for visual noise', () => {
    const random = createRandom(3);
    const buckets = new Array(10).fill(0);
    for (let index = 0; index < 10000; index++) buckets[Math.floor(random.next() * 10)]++;
    for (const count of buckets) expect(Math.abs(count - 1000)).toBeLessThan(150);
  });

  it('draws gaussian values around the mean', () => {
    const random = createRandom(11);
    let sum = 0;
    for (let index = 0; index < 5000; index++) sum += random.gaussian(10, 2);
    expect(sum / 5000).toBeCloseTo(10, 0);
  });

  it('picks items and refuses an empty list', () => {
    const random = createRandom(5);
    expect(['a', 'b', 'c']).toContain(random.pick(['a', 'b', 'c']));
    expect(() => random.pick([])).toThrow(RangeError);
  });

  it('forks a generator that does not move when the parent draws more', () => {
    const first = createRandom(9);
    const fork = first.fork();
    const forkValues = Array.from({ length: 5 }, fork.next);
    const second = createRandom(9);
    const sameFork = second.fork();
    second.next();
    expect(Array.from({ length: 5 }, sameFork.next)).toEqual(forkValues);
  });

  it('hashes seeds to unsigned 32-bit integers', () => {
    expect(hashSeed(0)).toBeGreaterThanOrEqual(0);
    expect(hashSeed('a long seed string')).toBeLessThan(2 ** 32);
    expect(hashSeed(12)).toBe(hashSeed('12'));
  });
});
