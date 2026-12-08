import { describe, expect, it } from 'vitest';
import {
  arrivals,
  type Box,
  layOut,
  MAX_DROPS,
} from '../../pieces/motion/ink-bleed/core/layout.ts';

const desk = {
  text: { x: 432, y: 338, width: 576, height: 224 },
  size: { width: 1440, height: 900 },
  viewport: 900,
};
const phone = {
  text: { x: 24, y: 280, width: 342, height: 290 },
  size: { width: 390, height: 844 },
  viewport: 844,
};
const long = {
  text: { x: 24, y: 96, width: 342, height: 3200 },
  size: { width: 390, height: 3392 },
  viewport: 844,
};

/** Points over a box, `count` by `count`. */
function grid(box: Box, count: number): [number, number][] {
  const points: [number, number][] = [];
  for (let row = 0; row <= count; row++) {
    for (let column = 0; column <= count; column++) {
      points.push([box.x + (box.width * column) / count, box.y + (box.height * row) / count]);
    }
  }
  return points;
}

describe('Ink bleed layout', () => {
  it('lays out the same drops for the same seed and different ones for another', () => {
    const { text, size, viewport } = desk;
    expect(layOut(4, text, size, viewport)).toEqual(layOut(4, text, size, viewport));
    expect(layOut(5, text, size, viewport).drops).not.toEqual(
      layOut(4, text, size, viewport).drops,
    );
  });

  it('never lays out more drops than the shader takes, however long the text', () => {
    for (const { text, size, viewport } of [desk, phone, long]) {
      for (const seed of [1, 2, 3]) {
        const { drops } = layOut(seed, text, size, viewport);
        expect(drops.length).toBeGreaterThanOrEqual(1);
        expect(drops.length).toBeLessThanOrEqual(MAX_DROPS);
      }
    }
  });

  it('inks every point of the text from a drop, before the last progress the page reaches', () => {
    for (const { text, size, viewport } of [desk, phone, long]) {
      for (const last of [1, 0.6]) {
        for (const seed of [1, 2, 3, 9]) {
          const bloom = layOut(seed, text, size, viewport, last);
          const at = arrivals(bloom);
          for (const [x, y] of grid(text, 12)) expect(at(x, y)).toBeLessThan(bloom.last);
          expect(bloom.last).toBeLessThanOrEqual(last);
        }
      }
    }
  });

  it('inks each line while it is between 30 and 70 percent of the way down the viewport', () => {
    for (const { text, size, viewport } of [desk, phone, long]) {
      for (const seed of [1, 2, 3, 9]) {
        const bloom = layOut(seed, text, size, viewport);
        const at = arrivals(bloom);
        for (const [x, y] of grid(text, 12)) {
          // Where the point is in the viewport, from 0 at the top to 1 at the bottom, when the
          // ink reaches it.
          const place = (viewport - at(x, y) * (viewport + size.height) + y) / viewport;
          expect(place).toBeLessThan(0.7);
          expect(place).toBeGreaterThan(0.3);
        }
      }
    }
  });

  it('spreads fast at first and slower as it goes', () => {
    const bloom = layOut(1, desk.text, desk.size, desk.viewport);
    const lone = { ...bloom, drops: bloom.drops.slice(0, 1) };
    const drop = lone.drops[0];
    if (!drop) throw new Error('no drop');
    const at = arrivals(lone);
    const step = (from: number) => at(drop.x + from + 20, drop.y) - at(drop.x + from, drop.y);
    expect(step(120)).toBeGreaterThan(step(10));
  });
});
