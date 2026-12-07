import { describe, expect, it } from 'vitest';
import { linkGlsl } from '../../materials/glsl';
import { drawBristles, inkWash, type WashOptions } from '../../materials/ink';
import { inkGlsl } from '../../materials/ink-glsl';
import type { Point } from '../../materials/line';
import { fbm } from '../../materials/noise';
import { createRandom } from '../../runtime/random';
import { renderFragment, testContext } from './render';

function disc() {
  const path = new Path2D();
  path.arc(50, 50, 30, 0, Math.PI * 2);
  return path;
}
const bounds = { x: 20, y: 20, width: 60, height: 60 };
const ANGLES = 360;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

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
    const angles = Array.from({ length: ANGLES }, (_, step) => (step / ANGLES) * Math.PI * 2);
    // Pigment at a distance from the disc's center, around it.
    const around = (radius: number) => angles.map((angle) => at(radius, angle));
    const ring = (radius: number) => mean(around(radius));
    // Pigment over a span of distances, averaged around the disc.
    const span = (from: number, to: number) => {
      const radii = Array.from({ length: to - from + 1 }, (_, step) => from + step);
      return mean(radii.map(ring));
    };
    // The densest point near the edge along each ray, averaged: the edge wanders a little.
    const rim = () =>
      mean(
        angles.map((angle) =>
          Math.max(...[24, 25, 26, 27, 28, 29, 30, 31, 32].map((r) => at(r, angle))),
        ),
      );
    return { wash, at, angles, around, ring, span, rim };
  };

  it('dries with a dark band along the edge and a lighter, even body', () => {
    const wet = washOf({ wetEdge: 0.9, bleed: 2 });
    expect(wet.ring(0)).toBeGreaterThan(0.2);
    expect(wet.rim()).toBeGreaterThan(wet.ring(10) * 1.8);
    expect(Math.abs(wet.ring(5) - wet.ring(18)) / wet.ring(5)).toBeLessThan(0.1);
    expect(wet.wash.density.data[0]).toBe(0);
    // A band a few pixels wide, not a hairline: 1 to 5 pixels in from the edge is still dark.
    expect(wet.span(26, 29)).toBeGreaterThan(wet.ring(10) * 1.5);
    const plain = washOf({ wetEdge: 0, bleed: 2 });
    expect(plain.rim()).toBeLessThan(plain.ring(10) * 1.2);
    expect(plain.span(26, 29)).toBeLessThan(plain.ring(10) * 1.1);
    expect(plain.ring(10)).toBeGreaterThan(wet.ring(10));
  });

  it('stops at a crisp edge on dry paper and blooms past it on damp paper', () => {
    const dry = washOf({ bleed: 2 });
    expect(dry.ring(36)).toBe(0);
    const damp = washOf({ bleed: 20 });
    expect(damp.ring(42)).toBeGreaterThan(0.01);
    // Water carries less pigment than the brush laid, so the bloom is paler than the body.
    expect(damp.ring(42)).toBeLessThan(damp.ring(10) * 0.85);
  });

  it('dries a bloom to a tide line, without hairs running out from the edge', () => {
    const damp = washOf({ bleed: 20, wetEdge: 0.4 });
    // Along each ray, the bloom is darker just inside where it stopped than halfway out to it.
    const outer: number[] = [];
    const middle: number[] = [];
    for (const angle of damp.angles) {
      let end = 32;
      for (let r = 32; r < 72; r++) if (damp.at(r, angle) > 0.02) end = r;
      if (end < 38) continue;
      outer.push(Math.max(...[1, 2, 3, 4].map((step) => damp.at(end - step, angle))));
      middle.push(damp.at(Math.round((32 + end) / 2), angle));
    }
    expect(outer.length).toBeGreaterThan(ANGLES / 2);
    expect(mean(outer)).toBeGreaterThan(mean(middle) * 1.1);
    // Hairs make pigment flicker from one degree to the next around the bloom; lobes change
    // slowly. The mean step between neighbors, relative to the pigment there, stays small.
    for (const radius of [38, 42]) {
      const values = damp.around(radius);
      const steps = values.map((value, index) =>
        Math.abs(value - (values[(index + 1) % values.length] ?? 0)),
      );
      expect(mean(steps) / mean(values)).toBeLessThan(0.12);
    }
  });

  it('creeps further past the shape with more bleed', () => {
    const covered = (bleed: number) =>
      inkWash(disc(), bounds, { ratio: 1, seed: [1, 2], bleed }).density.data.filter(
        (value) => value > 0.02,
      ).length;
    expect(covered(14)).toBeGreaterThan(covered(3));
  });

  // A flat pale wash, granulated, with the fibers running across the sheet.
  function granulated(flow: number) {
    const path = new Path2D();
    path.rect(0, 0, 200, 200);
    const seed = [11, 5] as const;
    const wash = inkWash(
      path,
      { x: 0, y: 0, width: 200, height: 200 },
      {
        ratio: 1,
        seed,
        flow,
        fiber: 0,
        granulation: 0.9,
        wetEdge: 0,
        bleed: 2,
        load: 0.35,
      },
    );
    const { width, data } = wash.density;
    const offset = -wash.x;
    const at = (x: number, y: number) => data[(y + offset) * width + x + offset] ?? 0;
    return { at, seed };
  }

  it('settles grains in clumps that run with the fibers', () => {
    const { at } = granulated(0);
    const values: number[] = [];
    for (let y = 20; y < 180; y++) for (let x = 20; x < 180; x++) values.push(at(x, y));
    const average = mean(values);
    const variance = mean(values.map((value) => (value - average) ** 2));
    const correlation = (dx: number, dy: number) => {
      const products: number[] = [];
      for (let y = 20; y < 170; y++)
        for (let x = 20; x < 170; x++)
          products.push((at(x, y) - average) * (at(x + dx, y + dy) - average));
      return mean(products) / variance;
    };
    // Grains clump: pigment four pixels away still follows this pixel's, and the average over
    // 16 by 16 tiles varies about twice as much as it would if each grain fell on its own. The
    // recipe before this one, a noise speckle, measured 0.03, 0.05 and 0.04 here.
    expect(correlation(4, 0)).toBeGreaterThan(0.15);
    expect(correlation(0, 4)).toBeGreaterThan(0.1);
    const tiles: number[] = [];
    for (let y = 20; y < 180; y += 16) {
      for (let x = 20; x < 180; x += 16) {
        const tile: number[] = [];
        for (let j = y; j < y + 16; j++) for (let i = x; i < x + 16; i++) tile.push(at(i, j));
        tiles.push(mean(tile));
      }
    }
    const tileAverage = mean(tiles);
    expect(mean(tiles.map((value) => (value - tileAverage) ** 2)) / variance).toBeGreaterThan(0.08);
    // And the clumps are longer along the fibers than across them.
    expect(correlation(10, 0)).toBeGreaterThan(correlation(0, 10) * 1.2);
    // There is real granulation to see.
    expect(Math.sqrt(variance) / average).toBeGreaterThan(0.2);
  });

  it('granulates more where the wash pooled', () => {
    const { at, seed } = granulated(0.8);
    const pooled = (x: number, y: number) => fbm(x / 60 + 9, y / 60 + 4, seed, 3);
    // How uneven the pigment is in each 10 by 10 tile, against how much water stood there.
    const deep: number[] = [];
    const shallow: number[] = [];
    for (let ty = 10; ty < 190; ty += 10) {
      for (let tx = 10; tx < 190; tx += 10) {
        const values: number[] = [];
        for (let y = ty; y < ty + 10; y++) for (let x = tx; x < tx + 10; x++) values.push(at(x, y));
        const average = mean(values);
        const spread = Math.sqrt(mean(values.map((value) => (value - average) ** 2))) / average;
        const water = pooled(tx + 5, ty + 5);
        if (water > 0.56) deep.push(spread);
        else if (water < 0.44) shallow.push(spread);
      }
    }
    expect(deep.length).toBeGreaterThan(10);
    expect(shallow.length).toBeGreaterThan(10);
    expect(mean(deep)).toBeGreaterThan(mean(shallow) * 1.15);
  });

  it('draws the same band in the shader', async () => {
    const pixels = await renderFragment(
      `${linkGlsl(inkGlsl)}
void main() {
  vec2 p = gl_FragCoord.xy;
  vec2 d = p - vec2(32.0);
  float density = sbInkWash(length(d) - 24.0, p, vec2(3.0), 0.0, 2.0, 0.9, 0.0, 0.5, 0.5);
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
