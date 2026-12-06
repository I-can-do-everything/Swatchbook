import { describe, expect, it } from 'vitest';
import { strokeProgress } from '../../materials/draw-on';
import {
  crispCoord,
  crispWidth,
  endAngle,
  endInset,
  fitDashes,
  hatchLayers,
  hatchLines,
  type Point,
  polylineLength,
  slicePolyline,
} from '../../materials/line';
import { createRandom } from '../../runtime/random';

describe('line', () => {
  it('rounds widths to whole device pixels, never below one', () => {
    expect(crispWidth(1.5, 1)).toBe(2);
    expect(crispWidth(1.5, 2)).toBe(1.5);
    expect(crispWidth(0.2, 2)).toBe(0.5);
  });

  it('puts odd widths on pixel centers and even widths on pixel edges', () => {
    expect(crispCoord(10.3, 1, 1)).toBe(10.5);
    expect(crispCoord(10.3, 2, 1)).toBe(10);
    expect(crispCoord(10.3, 0.5, 2)).toBe(10.25);
  });

  it('measures and slices polylines', () => {
    const points: Point[] = [
      [0, 0],
      [10, 0],
      [10, 10],
    ];
    expect(polylineLength(points)).toBe(20);
    expect(slicePolyline(points, 5, 15)).toEqual([
      [5, 0],
      [10, 0],
      [10, 5],
    ]);
    expect(endAngle(points)).toBeCloseTo(Math.PI / 2, 10);
    expect(endAngle(points, true)).toBeCloseTo(Math.PI, 10);
  });

  it('fits dashes so a line starts and ends on a full dash', () => {
    for (const length of [37, 100, 251.3]) {
      const dashes = fitDashes(length, 9, 4);
      expect(dashes[0]?.[0]).toBe(0);
      expect(dashes[dashes.length - 1]?.[1]).toBeCloseTo(length, 10);
      for (const [from, to] of dashes) expect(to - from).toBeCloseTo(9, 10);
    }
    expect(fitDashes(5, 9, 4)).toEqual([[0, 5]]);
  });

  it('shortens a line only for an arrowhead', () => {
    expect(endInset('arrow', 1)).toBeGreaterThan(0);
    expect(endInset('round', 1)).toBe(0);
  });

  it('spaces hatch lines evenly and covers the box at any angle', () => {
    const box = { x: 0, y: 0, width: 100, height: 60 };
    const lines = hatchLines(box, 0, 5);
    expect(lines.length).toBeGreaterThanOrEqual(Math.ceil(Math.hypot(100, 60) / 5));
    const ys = lines.map(([a]) => a[1]);
    expect((ys[1] ?? 0) - (ys[0] ?? 0)).toBeCloseTo(5, 10);
    const a = hatchLines(box, 0.7, 5, { random: createRandom(3), jitter: 0.1 });
    const b = hatchLines(box, 0.7, 5, { random: createRandom(3), jitter: 0.1 });
    expect(a).toEqual(b);
  });

  it('adds hatch directions as the tone deepens', () => {
    expect(hatchLayers(0)).toHaveLength(0);
    expect(hatchLayers(0.3)).toHaveLength(1);
    expect(hatchLayers(0.5)).toHaveLength(2);
    expect(hatchLayers(0.7)).toHaveLength(3);
    expect(hatchLayers(1)).toHaveLength(4);
  });
});

describe('strokeProgress', () => {
  it('draws strokes in order at one speed', () => {
    expect(strokeProgress([10, 30], 0)).toEqual([0, 0]);
    expect(strokeProgress([10, 30], 0.25)).toEqual([1, 0]);
    expect(strokeProgress([10, 30], 0.625)).toEqual([1, 0.5]);
    expect(strokeProgress([10, 30], 1)).toEqual([1, 1]);
  });

  it('leaves a pen lift between strokes', () => {
    const [first, second] = strokeProgress([10, 10], 0.5, 0.25);
    expect(first).toBe(1);
    expect(second).toBe(0);
  });
});
