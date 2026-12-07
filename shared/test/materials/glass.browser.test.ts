import { describe, expect, it } from 'vitest';
import { createGlSurface } from '../../gl/surface';
import { createGlTarget } from '../../gl/target';
import {
  causticField,
  drawFluted,
  rollOff,
  stripeCoverage,
  sunlit,
  surfaceWaves,
  wavesUniform,
} from '../../materials/glass';
import { causticFragment, causticVertex, glassGlsl, rollOffGlsl } from '../../materials/glass-glsl';
import { linkGlsl } from '../../materials/glsl';
import { createRandom } from '../../runtime/random';
import { pixelAt, renderFragment, testContext } from './render';

/** The caustic of `waves` cast on the GPU over a `size` square at a ratio of 1, bottom row first. */
async function castOnGpu(size: number, waves: ReturnType<typeof surfaceWaves>, depth: number) {
  const element = document.createElement('div');
  element.setAttribute('style', `position: relative; width: ${size}px; height: ${size}px;`);
  document.body.append(element);
  const surface = createGlSurface(element, { maxPixelRatio: 1 });
  if (!surface) throw new Error('WebGL2 is not available in the test browser.');
  try {
    const target = createGlTarget(surface, { float: true });
    const cast = surface.program(
      causticFragment,
      causticVertex('vec2 sbSurfaceSlope(vec2 p) { return sbWaveSlope(p); }', waves.length),
    );
    const margin = depth;
    const cell = 0.5;
    const across = Math.ceil((size + margin * 2) / cell);
    cast
      .set('uWaves', wavesUniform(waves))
      .set('uGrid', [across, across, cell, cell])
      .set('uArea', [-margin, -margin, size, size])
      .set('uDepth', depth)
      .set('uDensity', 1);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    surface.draw(cast, target, across * across * 6, true);
    const { gl } = surface;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    const out = new Float32Array(size * size * 4);
    gl.readPixels(0, 0, size, size, gl.RGBA, gl.FLOAT, out);
    return out;
  } finally {
    surface.destroy();
    element.remove();
  }
}

describe('glass recipes', () => {
  it('filters slat shadows in GLSL as on the canvas', async () => {
    const pixels = await renderFragment(
      `${linkGlsl(glassGlsl)}
void main() {
  float x = gl_FragCoord.x;
  float light = sbStripes(x, 10.0, 0.6, 7.0);
  vec2 lens = sbLensSource(gl_FragCoord.xy, vec2(8.0), 6.0, 1.8);
  float rib = sbRibSource(x, 14.0, -0.45) + sbRibShade(x, 14.0, -1.0);
  outColor = vec4(vec3(light), 1.0) + vec4(0.0 * (lens.x + rib));
}`,
      40,
      2,
    );
    for (let x = 0; x < 40; x++) {
      expect(
        Math.abs((pixels[x * 4] ?? 0) - stripeCoverage(x + 0.5, 10, 0.6, 7) * 255),
      ).toBeLessThanOrEqual(2);
    }
  });

  it('casts the same caustics on the GPU as on the canvas, keeping the light it gathers', async () => {
    const size = 96;
    const waves = surfaceWaves(createRandom(3), 8, 60);
    const gpu = await castOnGpu(size, waves, 50);
    const canvas = causticField(size, size, 1, waves, { depth: 50, samples: 4, soften: 0 });
    let sum = 0;
    let peak = 0;
    const a: number[] = [];
    const b: number[] = [];
    for (let y = 8; y < size - 8; y++) {
      for (let x = 8; x < size - 8; x++) {
        // The GPU reads rows from the bottom up.
        const value = (gpu[((size - 1 - y) * size + x) * 4] ?? 0) * 8;
        sum += value;
        peak = Math.max(peak, value);
        a.push(Math.min(value, 4));
        b.push(Math.min(canvas.data[y * size + x] ?? 0, 4));
      }
    }
    expect(Math.abs(sum / a.length - 1)).toBeLessThan(0.1);
    expect(peak).toBeGreaterThan(2);
    const mean = (list: number[]) => list.reduce((total, v) => total + v, 0) / list.length;
    const ma = mean(a);
    const mb = mean(b);
    let covariance = 0;
    let va = 0;
    let vb = 0;
    for (let index = 0; index < a.length; index++) {
      const da = (a[index] ?? 0) - ma;
      const db = (b[index] ?? 0) - mb;
      covariance += da * db;
      va += da * da;
      vb += db * db;
    }
    expect(covariance / Math.sqrt(va * vb)).toBeGreaterThan(0.75);
  });

  it('rolls light off in GLSL as on the canvas', async () => {
    const pixels = await renderFragment(
      `${linkGlsl(rollOffGlsl)}
void main() {
  float v = floor(gl_FragCoord.x) * 0.25;
  outColor = vec4(sbRollOff(vec3(v), 0.7, 0.9), 1.0);
}`,
      12,
      1,
    );
    for (let x = 0; x < 12; x++) {
      expect(
        Math.abs((pixels[x * 4] ?? 0) - rollOff(x * 0.25, 0.7, 0.9) * 255),
      ).toBeLessThanOrEqual(1);
    }
  });

  it('lights a surface in GLSL as on the canvas', async () => {
    const pixels = await renderFragment(
      `${linkGlsl(glassGlsl)}
void main() {
  float amount = floor(gl_FragCoord.x) * 0.5;
  float dark = floor(gl_FragCoord.y);
  outColor = vec4(sbSunlit(vec3(0.9, 0.5, 0.1), vec3(1.0, 0.9, 0.8), amount, dark), 1.0);
}`,
      8,
      2,
    );
    for (const dark of [0, 1]) {
      for (let x = 0; x < 8; x++) {
        const expected = sunlit([0.9, 0.5, 0.1, 1], [1, 0.9, 0.8, 1], x * 0.5, dark === 1);
        for (let channel = 0; channel < 3; channel++) {
          expect(
            Math.abs((pixels[(dark * 8 + x) * 4 + channel] ?? 0) - (expected[channel] ?? 0) * 255),
          ).toBeLessThanOrEqual(2);
        }
      }
    }
  });

  it('keeps the light it gathers: the caustic field averages to the light it was given', () => {
    const waves = surfaceWaves(createRandom(7), 6, 30);
    const field = causticField(90, 90, 1, waves, { depth: 12, soften: 0 });
    let sum = 0;
    let peak = 0;
    for (let y = 20; y < 70; y++) {
      for (let x = 20; x < 70; x++) {
        const value = field.data[y * field.width + x] ?? 0;
        sum += value;
        peak = Math.max(peak, value);
      }
    }
    expect(Math.abs(sum / 2500 - 1)).toBeLessThan(0.1);
    expect(peak).toBeGreaterThan(1.5);
  });

  it('shows each rib of reeded glass a mirrored piece of the scene', () => {
    const scene = testContext(28, 4);
    scene.fillStyle = '#ff0000';
    scene.fillRect(0, 0, 7, 4);
    scene.fillStyle = '#0000ff';
    scene.fillRect(7, 0, 21, 4);
    const out = testContext(28, 4);
    drawFluted(out, scene.canvas, 0, 0, { ratio: 1, pitch: 14, magnification: -1, shading: 0 });
    expect(pixelAt(out, 1, 1)[2]).toBeGreaterThan(200);
    expect(pixelAt(out, 12, 1)[0]).toBeGreaterThan(200);
  });
});
