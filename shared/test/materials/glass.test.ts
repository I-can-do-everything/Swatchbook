import { describe, expect, it } from 'vitest';
import {
  lensSource,
  ribShade,
  ribSource,
  stripeCoverage,
  surfaceWaves,
  wavesUniform,
} from '../../materials/glass';
import { createRandom } from '../../runtime/random';

describe('glass', () => {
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
});
