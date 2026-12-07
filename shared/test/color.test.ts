import { describe, expect, it } from 'vitest';
import { clay, glass, ink, line, paper, print } from '../materials/tokens.ts';
import {
  DARK_GROUND_LUMINANCE,
  isDarkGround,
  type Rgba,
  relativeLuminance,
} from '../runtime/color.ts';

const hex = (value: string): Rgba => [
  Number.parseInt(value.slice(1, 3), 16) / 255,
  Number.parseInt(value.slice(3, 5), 16) / 255,
  Number.parseInt(value.slice(5, 7), 16) / 255,
  1,
];

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

describe('relativeLuminance', () => {
  it('follows the WCAG formula', () => {
    expect(relativeLuminance([0, 0, 0, 1])).toBe(0);
    expect(relativeLuminance([1, 1, 1, 1])).toBeCloseTo(1, 10);
    expect(relativeLuminance(hex('#767676'))).toBeCloseTo(0.1812, 3);
  });
});

describe('isDarkGround', () => {
  it('calls a ground dark exactly where light text reads better on it than dark text', () => {
    expect(contrast(1, DARK_GROUND_LUMINANCE)).toBeCloseTo(contrast(0, DARK_GROUND_LUMINANCE), 10);
    for (const value of ['#000000', '#1d1c1a', '#272522', '#2a3440', '#707070']) {
      const luminance = relativeLuminance(hex(value));
      expect(isDarkGround(hex(value)), value).toBe(contrast(1, luminance) > contrast(0, luminance));
    }
    for (const value of ['#ffffff', '#f2ede3', '#f7f3e9', '#808080']) {
      expect(isDarkGround(hex(value)), value).toBe(false);
    }
  });

  it('agrees with the theme of every material palette', () => {
    const palettes = [paper, clay, line, print, ink, glass];
    for (const { ground } of palettes) {
      expect(isDarkGround(hex(ground[0])), ground[0]).toBe(false);
      expect(isDarkGround(hex(ground[1])), ground[1]).toBe(true);
    }
  });
});
