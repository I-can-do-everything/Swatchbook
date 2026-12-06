import { describe, expect, it } from 'vitest';
import { chunk, linkGlsl, noiseGlsl } from '../../materials/glsl';
import { fbm, hash2, noiseSeed, valueNoise } from '../../materials/noise';
import { createRandom } from '../../runtime/random';

describe('noise', () => {
  it('hashes into [0, 1) across the whole range, the way the GLSL uint hash does', () => {
    let low = 1;
    let high = 0;
    for (let x = -300; x < 300; x += 7) {
      for (let y = -300; y < 300; y += 11) {
        const value = hash2(x, y);
        low = Math.min(low, value);
        high = Math.max(high, value);
      }
    }
    expect(low).toBeGreaterThanOrEqual(0);
    expect(low).toBeLessThan(0.02);
    expect(high).toBeLessThan(1);
    expect(high).toBeGreaterThan(0.98);
  });

  it('gives the same values for the same seed and different ones for another', () => {
    const a = noiseSeed(createRandom(4));
    const b = noiseSeed(createRandom(4));
    const c = noiseSeed(createRandom(5));
    expect(a).toEqual(b);
    expect(fbm(3.3, 7.1, a)).toBe(fbm(3.3, 7.1, b));
    expect(fbm(3.3, 7.1, a)).not.toBe(fbm(3.3, 7.1, c));
  });

  it('is continuous, so textures made from it have no seams inside a tile', () => {
    const seed = noiseSeed(createRandom(1));
    for (let x = 0; x < 4; x += 0.25) {
      expect(Math.abs(valueNoise(x + 1e-4, 0.5, seed) - valueNoise(x, 0.5, seed))).toBeLessThan(
        0.01,
      );
    }
  });

  it('repeats with a period, so a tile wraps', () => {
    const seed = noiseSeed(createRandom(2));
    for (let x = 0; x < 8; x += 0.7) {
      expect(fbm(x, 1.3, seed, 3, 8)).toBeCloseTo(fbm(x + 8, 1.3, seed, 3, 8), 10);
    }
  });

  it('keeps fbm within [0, 1] and centered near a half', () => {
    const seed = noiseSeed(createRandom(3));
    let sum = 0;
    let count = 0;
    for (let x = 0; x < 40; x += 0.37) {
      for (let y = 0; y < 40; y += 0.41) {
        const value = fbm(x, y, seed);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
        sum += value;
        count++;
      }
    }
    expect(sum / count).toBeGreaterThan(0.4);
    expect(sum / count).toBeLessThan(0.6);
  });
});

describe('linkGlsl', () => {
  it('writes each chunk once, after what it needs', () => {
    const a = chunk('float a() { return sbHash(ivec2(0)); }', noiseGlsl);
    const b = chunk('float b() { return a(); }', a, noiseGlsl);
    const source = linkGlsl(b, a);
    expect(source.match(/float sbHash/g)).toHaveLength(1);
    expect(source.indexOf('float sbHash')).toBeLessThan(source.indexOf('float a()'));
    expect(source.indexOf('float a()')).toBeLessThan(source.indexOf('float b()'));
  });
});
