import { describe, expect, it } from 'vitest';
import { linkGlsl } from '../../materials/glsl';
import { drawBristles, inkWash } from '../../materials/ink';
import { inkGlsl } from '../../materials/ink-glsl';
import type { Point } from '../../materials/line';
import { createRandom } from '../../runtime/random';
import { renderFragment, testContext } from './render';

function disc() {
  const path = new Path2D();
  path.arc(50, 50, 30, 0, Math.PI * 2);
  return path;
}
const bounds = { x: 20, y: 20, width: 60, height: 60 };

describe('ink recipes', () => {
  it('compiles the ink shader chunk', async () => {
    const pixels = await renderFragment(
      `${linkGlsl(inkGlsl)}
void main() {
  vec2 p = gl_FragCoord.xy;
  float density = sbInkWash(length(p - vec2(16.0)) - 10.0, p, vec2(3.0), 0.1, 4.0, 0.6, 0.4, 0.6, 1.0);
  outColor = vec4(sbInkOver(vec3(1.0), vec3(0.2, 0.3, 0.6), density, 0.0), 1.0);
}`,
      32,
      32,
    );
    expect(pixels[(16 * 32 + 16) * 4]).toBeLessThan(200);
  });

  it('puts pigment inside, none far outside, and more at the rim with a wet edge', () => {
    const wash = inkWash(disc(), bounds, {
      ratio: 1,
      seed: [4, 9],
      wetEdge: 0.9,
      flow: 0,
      granulation: 0,
    });
    const at = (x: number, y: number) =>
      wash.density.data[Math.round(y - wash.y) * wash.density.width + Math.round(x - wash.x)] ?? 0;
    expect(at(50, 50)).toBeGreaterThan(0.2);
    expect(at(wash.x + 1, wash.y + 1)).toBe(0);
    expect(at(50, 22)).toBeGreaterThan(at(50, 50));
  });

  it('creeps further past the shape with more bleed', () => {
    const covered = (bleed: number) =>
      inkWash(disc(), bounds, { ratio: 1, seed: [1, 2], bleed }).density.data.filter(
        (value) => value > 0.02,
      ).length;
    expect(covered(14)).toBeGreaterThan(covered(3));
  });

  it('leaves more paper showing as the brush dries', () => {
    const inked = (dryness: number) => {
      const context = testContext(200, 40);
      context.strokeStyle = '#000';
      const points: Point[] = [
        [10, 20],
        [190, 20],
      ];
      drawBristles(context, points, { random: createRandom(5), width: 16, dryness });
      const data = context.getImageData(0, 0, 200, 40).data;
      let count = 0;
      for (let index = 3; index < data.length; index += 4) if ((data[index] ?? 0) > 128) count++;
      return count;
    };
    expect(inked(0.1)).toBeGreaterThan(inked(0.9));
    expect(inked(0.9)).toBeGreaterThan(0);
  });
});
