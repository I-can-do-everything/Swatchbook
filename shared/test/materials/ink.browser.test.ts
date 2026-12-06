import { describe, expect, it } from 'vitest';
import { linkGlsl } from '../../materials/glsl';
import { drawBristles, inkWash, type WashOptions } from '../../materials/ink';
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
  float density = sbInkWash(length(p - vec2(16.0)) - 10.0, normalize(p - vec2(16.0)), p, vec2(3.0), 0.1, 4.0, 0.6, 0.4, 0.6, 1.0);
  outColor = vec4(sbInkOver(vec3(1.0), vec3(0.2, 0.3, 0.6), density, 0.0), 1.0);
}`,
      32,
      32,
    );
    expect(pixels[(16 * 32 + 16) * 4]).toBeLessThan(200);
  });

  const washOf = (options: Partial<WashOptions>) => {
    const wash = inkWash(disc(), bounds, {
      ratio: 1,
      seed: [4, 9],
      flow: 0,
      granulation: 0,
      ...options,
    });
    const at = (radius: number, angle: number) => {
      const x = Math.round(50 + Math.cos(angle) * radius - wash.x);
      const y = Math.round(50 + Math.sin(angle) * radius - wash.y);
      return wash.density.data[y * wash.density.width + x] ?? 0;
    };
    const angles = Array.from({ length: 64 }, (_, step) => (step / 64) * Math.PI * 2);
    const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / 64;
    // Pigment at a distance from the disc's center, averaged around it.
    const ring = (radius: number) => mean(angles.map((angle) => at(radius, angle)));
    // The densest point near the edge along each ray, averaged: the edge wanders a little.
    const rim = () =>
      mean(
        angles.map((angle) =>
          Math.max(...[24, 25, 26, 27, 28, 29, 30, 31, 32].map((r) => at(r, angle))),
        ),
      );
    return { wash, ring, rim };
  };

  it('dries with a dark rim and a lighter, even body', () => {
    const { wash, ring, rim } = washOf({ wetEdge: 0.9, bleed: 2 });
    expect(ring(0)).toBeGreaterThan(0.2);
    expect(rim()).toBeGreaterThan(ring(10) * 1.8);
    expect(Math.abs(ring(5) - ring(18)) / ring(5)).toBeLessThan(0.1);
    expect(wash.density.data[0]).toBe(0);
    const plain = washOf({ wetEdge: 0, bleed: 2 });
    expect(plain.rim()).toBeLessThan(plain.ring(10) * 1.2);
    expect(plain.ring(10)).toBeGreaterThan(ring(10));
  });

  it('stops at a crisp edge on dry paper and feathers out on damp paper', () => {
    const dry = washOf({ bleed: 2 });
    expect(dry.ring(36)).toBe(0);
    const damp = washOf({ bleed: 20 });
    expect(damp.ring(38)).toBeGreaterThan(0.01);
    // Water carries less pigment than the brush laid, so the feathers are paler than the body.
    expect(damp.ring(38)).toBeLessThan(damp.ring(10) * 0.5);
  });

  it('creeps further past the shape with more bleed', () => {
    const covered = (bleed: number) =>
      inkWash(disc(), bounds, { ratio: 1, seed: [1, 2], bleed }).density.data.filter(
        (value) => value > 0.02,
      ).length;
    expect(covered(14)).toBeGreaterThan(covered(3));
  });

  it('draws the same rim in the shader', async () => {
    const pixels = await renderFragment(
      `${linkGlsl(inkGlsl)}
void main() {
  vec2 p = gl_FragCoord.xy;
  vec2 d = p - vec2(32.0);
  float density = sbInkWash(length(d) - 24.0, normalize(d + 1e-6), p, vec2(3.0), 0.0, 2.0, 0.9, 0.0, 0.5, 0.5);
  outColor = vec4(vec3(density / 4.0), 1.0);
}`,
      64,
      64,
    );
    const at = (x: number, y: number) => pixels[(y * 64 + x) * 4] ?? 0;
    expect(at(32, 32)).toBeGreaterThan(0);
    expect(at(32, 32 + 23)).toBeGreaterThan(at(32, 32) * 1.8);
    expect(at(32, 32 + 29)).toBe(0);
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
