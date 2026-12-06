import { afterEach, describe, expect, it, vi } from 'vitest';
import { onReducedMotionChange, prefersReducedMotion } from '../runtime/media.ts';
import { fakeMedia } from './fakes.ts';

const QUERY = '(prefers-reduced-motion: reduce)';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('reduced motion', () => {
  it('reads the preference', () => {
    fakeMedia({ [QUERY]: true });
    expect(prefersReducedMotion()).toBe(true);
  });

  it('shares one listener and removes it after the last subscriber', () => {
    const media = fakeMedia();
    const a = vi.fn();
    const stopA = onReducedMotionChange(a);
    const stopB = onReducedMotionChange(() => {});
    expect(media.listeners(QUERY)).toBe(1);
    media.set(QUERY, true);
    expect(a).toHaveBeenCalledWith(true);
    stopA();
    stopB();
    expect(media.listeners(QUERY)).toBe(0);
  });

  it('does nothing without matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(prefersReducedMotion()).toBe(false);
    onReducedMotionChange(() => {})();
  });
});
