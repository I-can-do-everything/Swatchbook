import { describe, expect, it } from 'vitest';
import { distanceFrom, falloff, type Picture } from './falloff.ts';

const SIZE = 160;

// A dark ground with one bright vertical line, its brightness spread over `spread` px each side.
function line(spread: number, peak = 230): Picture {
  const data = new Uint8Array(SIZE * SIZE * 3);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const offset = Math.abs(x - SIZE / 2);
      const level = offset <= 1 ? 1 : spread > 0 ? Math.exp(-(offset - 1) / spread) : 0;
      const value = Math.round(20 + (peak - 20) * level);
      data.fill(value, (y * SIZE + x) * 3, (y * SIZE + x) * 3 + 3);
    }
  }
  return { data, width: SIZE, height: SIZE, channels: 3 };
}

describe('falloff', () => {
  it('finds next to nothing left a few px from a crisp line', () => {
    const result = falloff(line(0));
    expect(result.halo?.[4]).toBeLessThan(0.02);
    expect(result.clippedShare).toBe(0);
  });

  it('finds a wide share left around a glowing line', () => {
    const result = falloff(line(8));
    expect(result.halo?.[8]).toBeGreaterThan(0.2);
    expect(result.halo?.[16]).toBeLessThan(result.halo?.[8] ?? 0);
  });

  it('counts clipped pixels', () => {
    expect(falloff(line(0, 255)).clippedShare).toBeCloseTo(3 / SIZE, 3);
  });

  it('leaves out broad lit areas, such as the face of a form, and flat pictures', () => {
    const square = line(0);
    for (let y = 0; y < SIZE; y++) square.data.fill(20, (y * SIZE + 70) * 3, (y * SIZE + 90) * 3);
    for (let y = 40; y < 120; y++) square.data.fill(230, (y * SIZE + 40) * 3, (y * SIZE + 120) * 3);
    expect(falloff(square).halo).toBeNull();
    expect(falloff({ ...square, data: new Uint8Array(SIZE * SIZE * 3).fill(128) }).halo).toBeNull();
  });
});

describe('distanceFrom', () => {
  it('measures along rows and diagonals', () => {
    const mask = new Uint8Array(25);
    mask[12] = 1;
    const d = distanceFrom(mask, 5, 5);
    expect(d[12]).toBe(0);
    expect(d[14]).toBe(2);
    expect(d[18]).toBeCloseTo(4 / 3, 5);
  });
});
