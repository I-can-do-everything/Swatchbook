import { afterEach, describe, expect, it } from 'vitest';
import { paper, readTokens, tokenValue, ui } from '../../materials/tokens';

const hex = ([r, g, b]: number[]) =>
  `#${[r, g, b]
    .map((channel) =>
      Math.round((channel ?? 0) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

let host: HTMLElement | undefined;
afterEach(() => host?.remove());

function mountHost(scheme: 'light' | 'dark'): HTMLElement {
  host = document.createElement('div');
  host.style.colorScheme = scheme;
  document.body.append(host);
  return host;
}

describe('material tokens', () => {
  it('writes a token with its own light and dark values as the fallback', () => {
    expect(tokenValue('ui', 'focus', ui.focus)).toBe(
      `var(--sb-ui-focus, light-dark(${ui.focus[0]}, ${ui.focus[1]}))`,
    );
  });

  it('reads the light or dark value from the color scheme around the element', () => {
    const light = readTokens(mountHost('light'), 'paper', paper, ['surface', 'ink']);
    expect(hex(light.surface)).toBe(paper.surface[0]);
    expect(hex(light.ink)).toBe(paper.ink[0]);
    host?.remove();
    const dark = readTokens(mountHost('dark'), 'paper', paper, ['surface']);
    expect(hex(dark.surface)).toBe(paper.surface[1]);
  });

  it('keeps the alpha a shadow token carries', () => {
    const { shadow } = readTokens(mountHost('dark'), 'paper', paper, ['shadow']);
    expect(shadow[3]).toBeCloseTo(0xb3 / 255, 2);
  });

  it('follows a value the page sets on the token', () => {
    const element = mountHost('light');
    element.style.setProperty('--sb-paper-surface', '#102030');
    expect(hex(readTokens(element, 'paper', paper, ['surface']).surface)).toBe('#102030');
  });
});
