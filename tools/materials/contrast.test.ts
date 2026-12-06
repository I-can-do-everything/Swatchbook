import { describe, expect, it } from 'vitest';
import { apcaContrast, chroma, composite, contrastRatio, luminance, parseHex } from './contrast.ts';

const black = parseHex('#000');
const white = parseHex('#ffffff');

describe('contrast', () => {
  it('reads short, long and translucent hex colors', () => {
    expect(parseHex('#fa0')).toEqual([1, 170 / 255, 0, 1]);
    expect(parseHex('#00000080')[3]).toBeCloseTo(0.502, 3);
    expect(() => parseHex('red')).toThrow();
  });

  it('gives the WCAG ratios of the extremes and of a known mid grey', () => {
    expect(contrastRatio(black, white)).toBeCloseTo(21, 5);
    expect(contrastRatio(white, white)).toBe(1);
    // #767676 is the lightest grey that reaches 4.5:1 on white.
    expect(contrastRatio(parseHex('#767676'), white)).toBeCloseTo(4.54, 2);
    expect(contrastRatio(white, parseHex('#767676'))).toBeCloseTo(4.54, 2);
  });

  it('gives the published APCA figures for black and white', () => {
    expect(apcaContrast(black, white)).toBeCloseTo(106.04, 1);
    expect(apcaContrast(white, black)).toBeCloseTo(-107.88, 1);
    expect(apcaContrast(white, white)).toBe(0);
  });

  it('lays a translucent color over the one below', () => {
    const half = composite(parseHex('#00000080'), white);
    expect(half[0]).toBeCloseTo(0.498, 2);
    expect(half[3]).toBe(1);
    expect(luminance(half)).toBeLessThan(luminance(white));
  });

  it('measures saturation as OKLCH chroma, zero for greys', () => {
    expect(chroma(parseHex('#808080'))).toBeLessThan(1e-4);
    expect(chroma(parseHex('#ff00ff'))).toBeGreaterThan(0.3);
  });
});
