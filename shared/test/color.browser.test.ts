import { afterEach, describe, expect, it, vi } from 'vitest';
import { readColor, readColors, rgbaString } from '../runtime/color.ts';
import { onThemeChange } from '../runtime/theme.ts';

afterEach(() => {
  document.body.replaceChildren();
  document.documentElement.removeAttribute('data-theme');
});

function host(style: string): HTMLElement {
  const element = document.createElement('div');
  element.setAttribute('style', style);
  document.body.append(element);
  return element;
}

describe('readColors', () => {
  it('resolves custom properties and light-dark() for the element color scheme', () => {
    const tokens = '--ink: light-dark(#204060, #c0d0e0);';
    const light = host(`color-scheme: light; ${tokens}`);
    const dark = host(`color-scheme: dark; ${tokens}`);
    const [r, g, b, a] = readColor(light, 'var(--ink)');
    expect([r * 255, g * 255, b * 255, a].map(Math.round)).toEqual([32, 64, 96, 1]);
    const [dr] = readColor(dark, 'var(--ink)');
    expect(Math.round(dr * 255)).toBe(192);
  });

  it('converts modern color spaces to sRGB and keeps alpha', () => {
    const element = host('');
    const [white, half] = readColors(element, ['oklch(1 0 0)', 'rgb(255 0 0 / 0.5)']);
    expect(white?.slice(0, 3).map((channel) => Math.round(channel * 255))).toEqual([255, 255, 255]);
    expect(half?.[0]).toBeCloseTo(1, 2);
    expect(half?.[3]).toBeCloseTo(0.5, 2);
  });

  it('keeps every channel between 0 and 1 for translucent modern colors', () => {
    const element = host('');
    const [solid, translucent] = readColors(element, [
      'oklch(0.6 0.15 30)',
      'oklch(0.6 0.15 30 / 0.5)',
    ]);
    expect(translucent?.[3]).toBeCloseTo(0.5, 2);
    for (const channel of [0, 1, 2]) {
      expect(translucent?.[channel]).toBeGreaterThanOrEqual(0);
      expect(translucent?.[channel]).toBeLessThanOrEqual(1);
      // A half-transparent pixel keeps its color to within the rounding of 8-bit storage.
      expect(Math.abs((translucent?.[channel] ?? 0) - (solid?.[channel] ?? 0))).toBeLessThan(0.02);
    }
  });

  it('leaves no probe elements behind', () => {
    const element = host('');
    readColors(element, ['red', 'blue']);
    expect(element.childElementCount).toBe(0);
  });

  it('formats colors for a 2D canvas', () => {
    expect(rgbaString([1, 0.5, 0, 0.25])).toBe('rgb(255 128 0 / 0.25)');
  });
});

describe('onThemeChange', () => {
  it('calls back once per frame after the root theme attributes change', async () => {
    const callback = vi.fn();
    const stop = onThemeChange(callback);
    document.documentElement.setAttribute('data-theme', 'dark');
    document.documentElement.classList.add('dark');
    await vi.waitFor(() => expect(callback).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(callback).toHaveBeenCalledTimes(1);
    stop();
    document.documentElement.classList.remove('dark');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(callback).toHaveBeenCalledTimes(1);
  });
});
