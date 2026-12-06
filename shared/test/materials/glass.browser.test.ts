import { describe, expect, it } from 'vitest';
import {
  causticField,
  drawFluted,
  stripeCoverage,
  surfaceWaves,
  wavesUniform,
} from '../../materials/glass';
import { causticGlsl, glassGlsl } from '../../materials/glass-glsl';
import { linkGlsl } from '../../materials/glsl';
import { createRandom } from '../../runtime/random';
import { pixelAt, renderFragment, testContext } from './render';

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

  it('compiles the caustic chunk with a wave array', async () => {
    const waves = surfaceWaves(createRandom(3), 4);
    const pixels = await renderFragment(
      `#define SB_WAVES 4
uniform vec4 uWaves[SB_WAVES];
${linkGlsl(causticGlsl)}
void main() {
  outColor = vec4(vec3(sbCaustic(gl_FragCoord.xy, 20.0) / 6.0), 1.0);
}`,
      32,
      32,
      (program) => program.set('uWaves', wavesUniform(waves)),
    );
    expect(pixels[3]).toBe(255);
  });

  it('keeps the light it gathers: the caustic field averages to the light it was given', () => {
    const waves = surfaceWaves(createRandom(7), 6, 30);
    const field = causticField(90, 90, 1, waves, { depth: 12 });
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
