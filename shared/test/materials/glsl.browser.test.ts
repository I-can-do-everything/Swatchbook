import { describe, expect, it } from 'vitest';
import { ditherGlsl, linkGlsl } from '../../materials/glsl';
import { renderFragment } from './render';

describe('sbDither', () => {
  it('moves each pixel by at most half a level, up as often as down', async () => {
    const pixels = await renderFragment(
      `${linkGlsl(ditherGlsl)}
void main() {
  outColor = vec4(vec3(0.5) + sbDither(gl_FragCoord.xy), 1.0);
}`,
      32,
      32,
    );
    const counts = new Map<number, number>();
    for (let index = 0; index < pixels.length; index += 4) {
      const value = pixels[index] ?? 0;
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    expect([...counts.keys()].sort()).toEqual([127, 128]);
    const share = (counts.get(128) ?? 0) / (32 * 32);
    expect(share).toBeGreaterThan(0.4);
    expect(share).toBeLessThan(0.6);
  });
});
