import { describe, expect, it } from 'vitest';
import { clayForm, drawContactShadow } from '../../materials/clay';
import { clayGlsl } from '../../materials/clay-glsl';
import { linkGlsl } from '../../materials/glsl';
import { pixelAt, renderFragment, testContext } from './render';

describe('clay recipes', () => {
  it('compiles the clay shader chunk', async () => {
    const pixels = await renderFragment(
      `${linkGlsl(clayGlsl)}
void main() {
  vec2 p = gl_FragCoord.xy - vec2(16.0);
  float d = length(p) - 12.0;
  vec3 n = sbClayNormal(d, normalize(p + 1e-4), 8.0);
  vec3 color = sbClayMatcap(n, sbClayThin(d, 8.0), vec3(0.7, 0.4, 0.3), vec3(0.9), vec3(-0.48, 0.62, 0.62), 0.6);
  outColor = vec4(color * (1.0 - sbClayContact(p, vec2(0.0, -12.0), 10.0, 0.0)), 1.0);
}`,
      32,
      32,
    );
    expect(pixels[16 * 32 * 4 + 16 * 4 + 3]).toBe(255);
  });

  it('shades a flat shape as a soft form lit from the upper left', () => {
    const path = new Path2D();
    path.arc(40, 40, 30, 0, Math.PI * 2);
    const form = clayForm(
      path,
      { x: 10, y: 10, width: 60, height: 60 },
      {
        ratio: 1,
        radius: 24,
        base: [0.7, 0.4, 0.3, 1],
        bounce: [0.9, 0.9, 0.88, 1],
        tooth: 0,
      },
    );
    const context = testContext(80, 80);
    context.drawImage(form.image, form.x, form.y);
    const lit = pixelAt(context, 26, 26);
    const shade = pixelAt(context, 56, 56);
    expect(lit[3]).toBe(255);
    expect(lit[0]).toBeGreaterThan(shade[0] ?? 0);
    expect(pixelAt(context, 2, 2)[3]).toBe(0);
  });

  it('darkens under a resting form and spreads the shadow as it lifts', () => {
    const resting = testContext(100, 60);
    drawContactShadow(resting, 50, 40, 20, 0, [0, 0, 0, 0.5]);
    const lifted = testContext(100, 60);
    drawContactShadow(lifted, 50, 40, 20, 40, [0, 0, 0, 0.5]);
    expect(pixelAt(resting, 50, 40)[3]).toBeGreaterThan(pixelAt(lifted, 50, 40)[3] ?? 0);
    expect(pixelAt(lifted, 50, 52)[3]).toBeGreaterThan(pixelAt(resting, 50, 52)[3] ?? 0);
  });
});
