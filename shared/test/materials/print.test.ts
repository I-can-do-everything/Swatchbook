import { describe, expect, it } from 'vitest';
import {
  dotGain,
  halftoneCoverage,
  misregister,
  overprintStyle,
  screenCell,
  spot,
  spotThreshold,
} from '../../materials/print';
import { createRandom } from '../../runtime/random';

describe('print', () => {
  it('gains most in the middle tones and none at paper or solid', () => {
    expect(dotGain(0, 0.2)).toBe(0);
    expect(dotGain(1, 0.2)).toBe(1);
    expect(dotGain(0.5, 0.12)).toBeCloseTo(0.62, 10);
    expect(dotGain(0.5, 0.12) - 0.5).toBeGreaterThan(dotGain(0.1, 0.12) - 0.1);
  });

  it('inks the share of a cell its tone asks for, within a percent', () => {
    for (const tone of [0.05, 0.2, 0.4, 0.5, 0.65, 0.9]) {
      let inked = 0;
      const n = 200;
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          if (spot(((i + 0.5) / n) * 2 - 1, ((j + 0.5) / n) * 2 - 1) > spotThreshold(tone)) inked++;
        }
      }
      expect(Math.abs(inked / (n * n) - tone)).toBeLessThan(0.012);
    }
  });

  it('covers nothing at no tone, everything when solid and averages the tone between', () => {
    const screen = { angle: Math.PI / 4, cell: 6 };
    expect(halftoneCoverage(3, 3, 0, screen, 0.5)).toBe(0);
    expect(halftoneCoverage(3, 3, 1, screen, 0.5)).toBe(1);
    let sum = 0;
    let count = 0;
    for (let y = 0; y < 60; y += 0.25) {
      for (let x = 0; x < 60; x += 0.25) {
        sum += halftoneCoverage(x, y, 0.3, screen, 0.25);
        count++;
      }
    }
    expect(sum / count).toBeCloseTo(0.3, 1);
  });

  it('places cells on the screen angle', () => {
    const screen = { angle: Math.PI / 4, cell: 10 };
    const step = 10 / Math.SQRT2;
    const [u, v] = screenCell(step, step, screen);
    const [u0, v0] = screenCell(0, 0, screen);
    expect(u).toBeCloseTo(u0, 6);
    expect(v).toBeCloseTo(v0, 6);
  });

  it('misregisters by a seeded amount no larger than asked', () => {
    const a = misregister(createRandom(9), 1.5);
    expect(misregister(createRandom(9), 1.5)).toEqual(a);
    expect(Math.hypot(a.x, a.y)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(a.turn)).toBeLessThan(0.01);
  });

  it('multiplies on light stock and lays pale ink over on dark', () => {
    expect(overprintStyle(false).mode).toBe('multiply');
    expect(overprintStyle(true).mode).toBe('source-over');
    expect(overprintStyle(true).opacity).toBeLessThan(1);
  });
});
