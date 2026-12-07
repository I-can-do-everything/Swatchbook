import { describe, expect, it } from 'vitest';
import { arrival, LAST, layOut, MAX_DROPS } from '../../pieces/motion/ink-bleed/core/layout.ts';

const text = { x: 120, y: 200, width: 640, height: 220 };

/** The first arrival at a point, before the paper bends it. */
function first(bloom: ReturnType<typeof layOut>, x: number, y: number): number {
  return Math.min(...bloom.drops.map((drop) => arrival(drop, x, y, bloom)));
}

describe('Ink bleed layout', () => {
  it('lays out the same drops for the same seed and different ones for another', () => {
    expect(layOut(4, text)).toEqual(layOut(4, text));
    expect(layOut(5, text).drops).not.toEqual(layOut(4, text).drops);
  });

  it('drops between three and the most the shader takes, all on the text, the first at once', () => {
    for (const box of [text, { x: 0, y: 0, width: 200, height: 120 }, { ...text, width: 1600 }]) {
      const { drops } = layOut(2, box);
      expect(drops.length).toBeGreaterThanOrEqual(3);
      expect(drops.length).toBeLessThanOrEqual(MAX_DROPS);
      expect(drops[0]?.start).toBe(0);
      for (const drop of drops) {
        expect(drop.x).toBeGreaterThanOrEqual(box.x);
        expect(drop.x).toBeLessThanOrEqual(box.x + box.width);
        expect(drop.y).toBeGreaterThanOrEqual(box.y);
        expect(drop.y).toBeLessThanOrEqual(box.y + box.height);
        expect(drop.start).toBeLessThan(LAST);
      }
    }
  });

  it('reaches every point of the text by LAST, and the last of the wet area at about LAST', () => {
    for (const seed of [1, 2, 3, 9]) {
      const bloom = layOut(seed, text);
      let latest = 0;
      for (let row = 0; row <= 10; row++) {
        for (let column = 0; column <= 10; column++) {
          const t = first(
            bloom,
            text.x + (text.width * column) / 10,
            text.y + (text.height * row) / 10,
          );
          expect(t).toBeLessThanOrEqual(LAST + 1e-6);
          latest = Math.max(latest, t);
        }
      }
      const { margin } = bloom;
      let wet = 0;
      for (let row = 0; row <= 16; row++) {
        for (let column = 0; column <= 16; column++) {
          const x = text.x - margin + ((text.width + margin * 2) * column) / 16;
          const y = text.y - margin + ((text.height + margin * 2) * row) / 16;
          wet = Math.max(wet, first(bloom, x, y));
        }
      }
      expect(latest).toBeLessThan(wet);
      expect(wet).toBeGreaterThan(LAST - 0.01);
    }
  });

  it('spreads fast at first and slower as it goes', () => {
    const bloom = layOut(1, text);
    const drop = bloom.drops[0];
    if (!drop) throw new Error('no drop');
    const step = (from: number) =>
      arrival(drop, drop.x + from + 40, drop.y, bloom) -
      arrival(drop, drop.x + from, drop.y, bloom);
    expect(step(200)).toBeGreaterThan(step(0));
  });
});
