import { describe, expect, it } from 'vitest';
import { linkGlsl, noiseGlsl } from '../../materials/glsl';
import { noiseSeed, valueNoise } from '../../materials/noise';
import { drawCutFace, drawCutLayer, paperTexture, paperTextureSteps } from '../../materials/paper';
import { paperGlsl, softLightGlsl } from '../../materials/paper-glsl';
import { createRandom } from '../../runtime/random';
import { pixelAt, renderFragment, testContext } from './render';

describe('paper recipes', () => {
  it('draws the same noise in GLSL as on the canvas, for the same seed', async () => {
    const seed = noiseSeed(createRandom(8));
    const pixels = await renderFragment(
      `${linkGlsl(noiseGlsl)}
uniform vec2 uSeed;
void main() {
  outColor = vec4(vec3(sbNoise(gl_FragCoord.xy / 4.0, uSeed)), 1.0);
}`,
      32,
      16,
      (program) => program.set('uSeed', [...seed]),
    );
    let worst = 0;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 32; x++) {
        const expected = valueNoise((x + 0.5) / 4, (y + 0.5) / 4, seed) * 255;
        worst = Math.max(worst, Math.abs((pixels[(y * 32 + x) * 4] ?? 0) - expected));
      }
    }
    expect(worst).toBeLessThanOrEqual(1.5);
  });

  it('compiles the paper shader chunks', async () => {
    const pixels = await renderFragment(
      `${linkGlsl(softLightGlsl, paperGlsl)}
void main() {
  float grain = sbPaper(gl_FragCoord.xy, vec2(3.0, 5.0), vec2(-0.6, -0.8), 0.35);
  outColor = vec4(sbSoftLight(vec3(0.9, 0.88, 0.84), grain), 1.0);
}`,
      16,
      16,
    );
    expect(pixels[3]).toBe(255);
  });

  it('makes the same fiber texture from the same seed, centered on mid grey', () => {
    const make = () => {
      const random = createRandom(12);
      return paperTexture({ seed: noiseSeed(random), random: random.fork(), ratio: 1, size: 64 });
    };
    const read = (canvas: HTMLCanvasElement) =>
      canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data ??
      new Uint8ClampedArray();
    const a = read(make());
    const b = read(make());
    expect(a).toEqual(b);
    let sum = 0;
    for (let index = 0; index < a.length; index += 4) sum += a[index] ?? 0;
    expect(sum / (a.length / 4)).toBeGreaterThan(110);
    expect(sum / (a.length / 4)).toBeLessThan(146);
  });

  it('makes the same tile in steps as in one go, pausing as it works', () => {
    const options = () => {
      const random = createRandom(5);
      return { seed: noiseSeed(random), random: random.fork(), ratio: 1, size: 64 };
    };
    const read = (canvas: HTMLCanvasElement) =>
      canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data ??
      new Uint8ClampedArray();
    const steps = paperTextureSteps(options(), 8);
    let pauses = 0;
    let step = steps.next();
    while (!step.done) {
      pauses++;
      step = steps.next();
    }
    expect(pauses).toBeGreaterThanOrEqual(8);
    expect(read(step.value)).toEqual(read(paperTexture(options())));
  });

  it('casts a cut layer shadow away from the light and draws the face over it', () => {
    const context = testContext(120, 120);
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, 120, 120);
    const path = new Path2D();
    path.rect(30, 30, 50, 50);
    drawCutLayer(context, path, {
      gap: 12,
      ratio: 1,
      face: [0.9, 0.5, 0.4, 1],
      shadow: [0, 0, 0, 0.6],
      light: { direction: Math.PI / 2, elevation: 45, size: 10 },
    });
    const face = pixelAt(context, 55, 55)[0] ?? 0;
    const below = pixelAt(context, 55, 88)[0] ?? 0;
    const above = pixelAt(context, 55, 22)[0] ?? 0;
    expect(face).toBeGreaterThan(200);
    expect(below).toBeLessThan(240);
    expect(above).toBeGreaterThan(below + 10);
  });

  it('draws a sheet without its shadow, with the cut face on the side away from the light', () => {
    const context = testContext(120, 120);
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, 120, 120);
    const path = new Path2D();
    path.rect(30, 30, 50, 50);
    drawCutFace(context, path, {
      ratio: 1,
      face: [0.9, 0.5, 0.4, 1],
      thickness: 2,
      edge: [0.2, 0.2, 0.2, 1],
      light: { direction: Math.PI / 2, elevation: 45, size: 10 },
    });
    // Nothing outside the sheet and its edge is touched: the shadow is left to the receiver.
    expect(pixelAt(context, 55, 90)[0]).toBe(255);
    expect(pixelAt(context, 55, 20)[0]).toBe(255);
    expect(pixelAt(context, 55, 55)[0] ?? 0).toBeGreaterThan(200);
    // The cut face shows just past the bottom edge, where the shadows would fall.
    expect(pixelAt(context, 55, 81)[0] ?? 255).toBeLessThan(120);
  });
});
