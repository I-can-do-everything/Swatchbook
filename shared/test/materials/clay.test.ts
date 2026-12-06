import { describe, expect, it } from 'vitest';
import { clayColor } from '../../materials/clay';
import { createWeighted, dropAt, springEasing } from '../../materials/clay-motion';

const terracotta = [0.71, 0.38, 0.25, 1] as [number, number, number, number];
const ground = [0.9, 0.88, 0.84, 1] as [number, number, number, number];
const luminance = ([r, g, b]: number[]) =>
  0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);

describe('clay shading', () => {
  it('is lighter facing the light than facing away, without going black on the shadow side', () => {
    const lit = clayColor([-0.48, -0.62, 0.62], 0, { base: terracotta, bounce: ground });
    const away = clayColor([0.6, 0.6, 0.5], 0, { base: terracotta, bounce: ground });
    expect(luminance(lit)).toBeGreaterThan(luminance(away));
    expect(luminance(away)).toBeGreaterThan(0.05);
  });

  it('turns warmer and more saturated at thin edges, as light through the skin does', () => {
    const n = [0.5, 0.5, Math.SQRT1_2] as const;
    const thick = clayColor(n, 0, { base: terracotta, bounce: ground });
    const thin = clayColor(n, 1, { base: terracotta, bounce: ground });
    const chroma = ([r, g, b]: number[]) =>
      Math.max(r ?? 0, g ?? 0, b ?? 0) - Math.min(r ?? 0, g ?? 0, b ?? 0);
    expect(chroma(thin)).toBeGreaterThan(chroma(thick));
  });

  it('fills the shadow side less in a dark room', () => {
    const n = [0.6, 0.6, 0.5] as const;
    const day = clayColor(n, 0, { base: terracotta, bounce: ground });
    const night = clayColor(n, 0, { base: terracotta, bounce: [0.12, 0.12, 0.11, 1] });
    expect(luminance(night)).toBeLessThan(luminance(day));
  });
});

describe('clay motion', () => {
  it('drops, lands without bouncing back up and settles to its own shape', () => {
    expect(dropAt(0).lift).toBe(160);
    const landed = dropAt(0.6);
    expect(landed.lift).toBe(0);
    expect(dropAt(0.37).scaleY).toBeLessThan(1);
    const rest = dropAt(4);
    expect(rest.scaleY).toBeCloseTo(1, 2);
    expect(rest.scaleX * rest.scaleY).toBeCloseTo(1, 10);
  });

  it('squashes a heavier fall more', () => {
    const squash = (height: number) => {
      let least = 1;
      for (let t = 0; t < 1.5; t += 0.002) least = Math.min(least, dropAt(t, { height }).scaleY);
      return 1 - least;
    };
    expect(squash(220)).toBeGreaterThan(squash(80));
  });

  it('keeps the area of a moving shape while it stretches', () => {
    const value = createWeighted(0, 'light', { scale: 100 });
    value.spring.target = 200;
    let stretched = false;
    for (let index = 0; index < 120; index++) {
      const { along, across } = value.step(1 / 60);
      expect(along * across).toBeCloseTo(1, 10);
      if (along > 1.01) stretched = true;
    }
    expect(stretched).toBe(true);
  });

  it('writes a CSS linear() easing that starts at 0, ends at 1 and takes longer for heavy clay', () => {
    const light = springEasing('light');
    const heavy = springEasing('heavy');
    expect(light.easing.startsWith('linear(0, ')).toBe(true);
    expect(light.easing.endsWith(', 1)')).toBe(true);
    expect(heavy.ms).toBeGreaterThan(light.ms);
  });
});
