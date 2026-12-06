import { describe, expect, it } from 'vitest';
import { inkStyle, inkTransmit, pressAndLift } from '../../materials/ink';

const indigo = [0.24, 0.31, 0.56, 1] as [number, number, number, number];

describe('ink', () => {
  it('filters light more with more pigment on light stock, never below the ink at density 1', () => {
    const thin = inkTransmit(indigo, 0.3, false);
    const full = inkTransmit(indigo, 1, false);
    const heavy = inkTransmit(indigo, 2, false);
    expect(thin[0]).toBeGreaterThan(full[0]);
    expect(full[0]).toBeCloseTo(indigo[0], 10);
    expect(heavy[0]).toBeLessThan(full[0]);
    expect(inkTransmit(indigo, 0, false)).toEqual([1, 1, 1, 1]);
  });

  it('covers more with more pigment on dark stock, keeping the ink color', () => {
    const thin = inkTransmit(indigo, 0.3, true);
    const heavy = inkTransmit(indigo, 2, true);
    expect(heavy[3]).toBeGreaterThan(thin[3]);
    expect(heavy.slice(0, 3)).toEqual(indigo.slice(0, 3));
    // An ordinary load covers most of the paper, so a pale ink reads as paint, not a grey film.
    expect(inkTransmit(indigo, 0.55, true)[3]).toBeGreaterThan(0.75);
    expect(inkStyle(true)).toBe('source-over');
    expect(inkStyle(false)).toBe('multiply');
  });

  it('presses the brush down quickly and lifts it to a point', () => {
    expect(pressAndLift(0)).toBe(0);
    expect(pressAndLift(0.1)).toBeCloseTo(1, 1);
    expect(pressAndLift(1)).toBeLessThan(0.3);
  });
});
