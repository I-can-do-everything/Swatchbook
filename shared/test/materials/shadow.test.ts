import { describe, expect, it } from 'vitest';
import {
  castShadow,
  cssShadow,
  DESK_LIGHT,
  penumbraWidth,
  shadowReach,
  WINDOW_LIGHT,
} from '../../materials/shadow';

describe('shadow model', () => {
  it('widens the penumbra in step with the gap and with the size of the light', () => {
    expect(penumbraWidth(0, DESK_LIGHT)).toBe(0);
    expect(penumbraWidth(20, DESK_LIGHT)).toBeCloseTo(penumbraWidth(10, DESK_LIGHT) * 2, 10);
    expect(penumbraWidth(20, DESK_LIGHT)).toBeGreaterThan(penumbraWidth(20, WINDOW_LIGHT));
  });

  it('moves the shadow away from the light, further for a lower light', () => {
    const reach = shadowReach(10, DESK_LIGHT);
    expect(Math.atan2(reach.y, reach.x)).toBeCloseTo(DESK_LIGHT.direction, 10);
    const low = shadowReach(10, { ...DESK_LIGHT, elevation: 20 });
    expect(Math.hypot(low.x, low.y)).toBeGreaterThan(Math.hypot(reach.x, reach.y));
  });

  it('softens, moves and pales the key shadow as the gap grows', () => {
    // The key layer is the one moved furthest from the caster.
    const key = (gap: number) =>
      castShadow(gap).reduce((a, b) => (Math.hypot(b.x, b.y) > Math.hypot(a.x, a.y) ? b : a));
    const near = key(4);
    const far = key(30);
    expect(far.blur).toBeGreaterThan(near.blur);
    expect(Math.hypot(far.x, far.y)).toBeGreaterThan(Math.hypot(near.x, near.y));
    expect(far.alpha).toBeLessThan(near.alpha);
  });

  it('keeps a dark contact line only while layers nearly touch', () => {
    const contact = (gap: number) =>
      castShadow(gap).filter((layer) => layer.alpha > 0.3 && layer.blur < 2);
    expect(contact(1).length).toBeGreaterThan(0);
    expect(contact(40)).toHaveLength(0);
  });

  it('writes CSS shadows that mix the token color with transparency', () => {
    const css = cssShadow(castShadow(6), 'var(--sb-paper-shadow)');
    expect(css).toContain('color-mix(in srgb, var(--sb-paper-shadow)');
    expect(css.split('),').length).toBe(castShadow(6).length);
  });
});
