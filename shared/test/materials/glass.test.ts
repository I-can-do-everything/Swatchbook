import { describe, expect, it } from 'vitest';
import {
  lensSource,
  ribShade,
  ribSource,
  rollOff,
  stripeCoverage,
  sunlit,
  surfaceWaves,
  waveSlope,
  wavesUniform,
} from '../../materials/glass';
import { createRandom } from '../../runtime/random';

describe('glass', () => {
  it('rolls bright values off toward a ceiling they never reach', () => {
    expect(rollOff(0.5, 0.8)).toBe(0.5);
    expect(rollOff(0.8, 0.8)).toBeCloseTo(0.8, 10);
    expect(rollOff(0.85, 0.8)).toBeCloseTo(0.844, 3);
    expect(rollOff(1.2, 0.8)).toBeCloseTo(1 - 0.2 * Math.exp(-2), 10);
    let previous = 0;
    for (let value = 0; value < 4; value += 0.05) {
      const out = rollOff(value, 0.7, 0.92);
      expect(out).toBeGreaterThanOrEqual(previous);
      expect(out).toBeLessThan(0.92);
      previous = out;
    }
  });

  it('shows each rib a mirrored sliver of the scene around its own center', () => {
    expect(ribSource(7, 14)).toBe(7);
    expect(ribSource(10, 14, -0.5)).toBe(5.5);
    expect(ribSource(4, 14, -0.5)).toBe(8.5);
    expect(ribSource(21, 14, -0.5)).toBe(21);
  });

  it('darkens the joints between ribs and lights the side toward the light', () => {
    expect(ribShade(0.01, 14)).toBeLessThan(-0.3);
    expect(ribShade(3.5, 14, -1)).toBeGreaterThan(ribShade(10.5, 14, -1));
  });

  it('magnifies inside a lens, more toward the rim, and leaves the outside alone', () => {
    expect(lensSource(200, 0, 0, 0, 100)).toEqual([200, 0]);
    const [near] = lensSource(10, 0, 0, 0, 100, 2);
    const [far] = lensSource(90, 0, 0, 0, 100, 2);
    expect(near).toBeCloseTo(5 * (1 - 0.22 * 0.01), 10);
    expect(far / 90).toBeLessThan(near / 10);
  });

  it('lets the open share of light through slats at any blur, and a wash past the period', () => {
    expect(stripeCoverage(1, 10, 0.6, 0)).toBe(1);
    expect(stripeCoverage(8, 10, 0.6, 0)).toBe(0);
    for (const width of [0.5, 3, 10, 20, 40]) {
      let sum = 0;
      for (let x = 0; x < 100; x += 0.1) sum += stripeCoverage(x, 10, 0.6, width);
      expect(sum / 1000).toBeCloseTo(0.6, 2);
    }
    expect(stripeCoverage(3, 10, 0.6, 20)).toBeCloseTo(0.6, 10);
  });

  it('makes the same waves from the same seed and packs them as vec4s', () => {
    const waves = surfaceWaves(createRandom(2), 5);
    expect(surfaceWaves(createRandom(2), 5)).toEqual(waves);
    const packed = wavesUniform(waves, 1);
    expect(packed).toHaveLength(20);
    expect(packed[3]).toBeCloseTo((waves[0]?.phase ?? 0) + (waves[0]?.speed ?? 0), 10);
  });

  it('spreads the waves over a range of lengths and directions with equal steepness', () => {
    const waves = surfaceWaves(createRandom(4), 12, 120);
    const lengths = waves.map((wave) => (Math.PI * 2) / Math.hypot(wave.kx, wave.ky));
    expect(Math.min(...lengths)).toBeLessThan(80);
    expect(Math.max(...lengths)).toBeGreaterThan(220);
    const steepness = waves.map((wave) => wave.amplitude * Math.hypot(wave.kx, wave.ky));
    expect(Math.max(...steepness) / Math.min(...steepness)).toBeLessThan(1.7);
    // Longer waves travel faster, as on deep water.
    const longest = waves[lengths.indexOf(Math.max(...lengths))];
    const shortest = waves[lengths.indexOf(Math.min(...lengths))];
    expect(
      Math.abs(longest?.speed ?? 0) / Math.hypot(longest?.kx ?? 0, longest?.ky ?? 0),
    ).toBeGreaterThan(
      Math.abs(shortest?.speed ?? 0) / Math.hypot(shortest?.kx ?? 0, shortest?.ky ?? 0),
    );
    // Directions are spread around the circle, so the caustics form a net, not stripes.
    const angles = waves.map((wave) => Math.atan2(wave.ky, wave.kx)).sort((a, b) => a - b);
    const gaps = angles.map(
      (angle, index) => (angles[index + 1] ?? (angles[0] ?? 0) + Math.PI * 2) - angle,
    );
    expect(Math.max(...gaps)).toBeLessThan(Math.PI / 2);
  });

  it('gives the slope of the surface the waves make', () => {
    const waves = surfaceWaves(createRandom(5), 6, 50);
    const height = (x: number, y: number) =>
      waves.reduce(
        (sum, wave) =>
          sum + wave.amplitude * Math.sin(wave.kx * x + wave.ky * y + wave.phase + wave.speed * 2),
        0,
      );
    const [gx, gy] = waveSlope(waves, 13, 21, 2);
    const e = 1e-4;
    expect(gx).toBeCloseTo((height(13 + e, 21) - height(13 - e, 21)) / (2 * e), 6);
    expect(gy).toBeCloseTo((height(13, 21 + e) - height(13, 21 - e)) / (2 * e), 6);
  });

  it('keeps a patch of sun clearly brighter than the shade, even on a pale wall', () => {
    const wall: [number, number, number, number] = [0.92, 0.91, 0.88, 1];
    const sun: [number, number, number, number] = [1, 0.95, 0.85, 1];
    const luminance = (c: number[]) =>
      [0.2126, 0.7152, 0.0722].reduce((sum, w, i) => sum + w * (c[i] ?? 0) ** 2.2, 0);
    const shade = sunlit(wall, sun, 0);
    const lit = sunlit(wall, sun, 1);
    expect(shade[0]).toBeLessThan(wall[0]);
    expect((luminance(lit) + 0.05) / (luminance(shade) + 0.05)).toBeGreaterThan(1.8);
    // Gathered light rolls off toward white and never passes it.
    const knot = sunlit(wall, sun, 6);
    expect(knot[0]).toBeLessThanOrEqual(1);
    expect(knot[1]).toBeGreaterThan(lit[1] ?? 0);
    // At night the ground stays itself and the lamp adds to it.
    const night: [number, number, number, number] = [0.1, 0.11, 0.12, 1];
    expect(sunlit(night, sun, 0, true)).toEqual(night);
    expect(sunlit(night, sun, 1, true)[0]).toBeGreaterThan(0.4);
  });
});
