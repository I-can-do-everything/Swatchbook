import { describe, expect, it } from 'vitest';
import { blurField, createField, insideDistance, sampleField } from '../../materials/field';
import { roughEdge } from '../../materials/paper';
import { createRandom } from '../../runtime/random';

function square(size: number, from: number, to: number) {
  const field = createField(size, size);
  for (let y = from; y < to; y++) for (let x = from; x < to; x++) field.data[y * size + x] = 1;
  return field;
}

describe('fields', () => {
  it('measures the distance in from the edge', () => {
    const distance = insideDistance(square(20, 4, 16));
    expect(distance.data[0]).toBe(0);
    expect(distance.data[4 * 20 + 4]).toBeCloseTo(1, 0);
    expect(distance.data[10 * 20 + 10]).toBeGreaterThan(5);
  });

  it('measures the distance outside a shape without the border counting as an edge', () => {
    const outside = square(20, 4, 16);
    outside.data.forEach((value, index) => {
      outside.data[index] = 1 - value;
    });
    const distance = insideDistance(outside, 0.5, true);
    expect(distance.data[0]).toBeGreaterThan(5);
    expect(distance.data[10 * 20 + 10]).toBe(0);
    expect(insideDistance(outside).data[0]).toBeLessThanOrEqual(1);
  });

  it('blurs without moving the total much and samples between pixels', () => {
    const field = square(40, 10, 30);
    const before = field.data.reduce((a, b) => a + b, 0);
    blurField(field, 2);
    const after = field.data.reduce((a, b) => a + b, 0);
    expect(after).toBeCloseTo(before, 0);
    expect(field.data[20 * 40 + 20]).toBeCloseTo(1, 2);
    expect(sampleField(field, 9.5, 20)).toBeGreaterThan(0.3);
    expect(sampleField(field, 9.5, 20)).toBeLessThan(0.7);
  });
});

describe('roughEdge', () => {
  it('keeps the ends in place and is the same for the same seed', () => {
    const a = roughEdge(createRandom(6), [0, 0], [120, 0]);
    const b = roughEdge(createRandom(6), [0, 0], [120, 0]);
    expect(a).toEqual(b);
    expect(a[0]).toEqual([0, 0]);
    expect(a[a.length - 1]).toEqual([120, 0]);
    expect(a.some(([, y]) => Math.abs(y) > 1)).toBe(true);
  });

  it('wanders less for a deckle than for a tear', () => {
    const spread = (roughness: number) => {
      const points = roughEdge(createRandom(1), [0, 0], [200, 0], { roughness, amplitude: 6 });
      let total = 0;
      for (let index = 1; index < points.length; index++) {
        total += Math.abs((points[index]?.[1] ?? 0) - (points[index - 1]?.[1] ?? 0));
      }
      return total;
    };
    expect(spread(0.1)).toBeLessThan(spread(0.9));
  });
});
