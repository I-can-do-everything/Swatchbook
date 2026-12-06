import { describe, expect, it } from 'vitest';
import { linkGlsl } from '../../materials/glsl';
import { halftoneCoverage, printPlate, toneFromDrawing } from '../../materials/print';
import { printGlsl } from '../../materials/print-glsl';

describe('print recipes', () => {
  it('screens the same dots in GLSL as on the canvas', async () => {
    const screen = { angle: 0.7854, cell: 6 };
    const pixels = await renderFragmentFor(screen);
    let worst = 0;
    for (let y = 0; y < 24; y++) {
      for (let x = 0; x < 48; x++) {
        const expected = halftoneCoverage(x + 0.5, y + 0.5, 0.4, screen, 1) * 255;
        worst = Math.max(worst, Math.abs((pixels[(y * 48 + x) * 4] ?? 0) - expected));
      }
    }
    expect(worst).toBeLessThanOrEqual(3);
  });

  it('inks a plate in the share its tone asks for, after dot gain', () => {
    const plate = printPlate(60, 60, {
      ratio: 1,
      tone: () => 0.3,
      color: [0.2, 0.3, 0.5, 1],
      screen: { angle: 0.7854, cell: 4 },
      gain: 0,
      rough: 0,
      starve: 0,
    });
    const data = plate.getContext('2d')?.getImageData(0, 0, 60, 60).data ?? new Uint8ClampedArray();
    let sum = 0;
    for (let index = 3; index < data.length; index += 4) sum += data[index] ?? 0;
    expect(sum / (data.length / 4) / 255).toBeCloseTo(0.3, 1);
  });

  it('squeezes ink to the edges of a solid and thins it where the press is light', () => {
    const alphaAt = (plate: HTMLCanvasElement, x: number, y: number, size = 3) => {
      const data = plate.getContext('2d')?.getImageData(x, y, size, size).data ?? [];
      let sum = 0;
      for (let index = 3; index < data.length; index += 4) sum += data[index] ?? 0;
      return sum / (size * size) / 255;
    };
    const solid = (x: number, y: number) => (x > 10 && x < 70 && y > 10 && y < 70 ? 1 : 0);
    const base = {
      ratio: 1,
      tone: solid,
      color: [0.8, 0.3, 0.35, 1] as [number, number, number, number],
      screen: { angle: 0.7854, cell: 4 },
      rough: 0,
      starve: 0,
    };
    const squeezed = printPlate(80, 80, { ...base, squeeze: 0.4 });
    const edge = alphaAt(squeezed, 11, 39, 1);
    const middle = alphaAt(squeezed, 39, 39);
    expect(edge).toBeGreaterThan(0.9);
    expect(middle).toBeCloseTo(0.6, 1);

    const rocked = printPlate(80, 80, { ...base, starve: 0.6, pressure: (x) => x / 80 });
    let light = 0;
    let heavy = 0;
    for (let y = 15; y < 65; y += 5) {
      light += alphaAt(rocked, 14, y);
      heavy += alphaAt(rocked, 62, y);
    }
    expect(heavy).toBeGreaterThan(light * 1.4);
  });

  it('reads a tone from what is drawn, half transparent as a tint', () => {
    const tone = toneFromDrawing(20, 20, 1, (context) => {
      context.fillStyle = 'rgb(0 0 0 / 0.5)';
      context.fillRect(0, 0, 10, 20);
    });
    expect(tone(5, 5)).toBeCloseTo(0.5, 1);
    expect(tone(15, 5)).toBe(0);
  });
});

async function renderFragmentFor(screen: { angle: number; cell: number }) {
  const { renderFragment } = await import('./render');
  return renderFragment(
    `${linkGlsl(printGlsl)}
void main() {
  vec2 p = gl_FragCoord.xy;
  float cover = sbHalftone(p, 0.4, ${screen.angle.toFixed(4)}, ${screen.cell.toFixed(1)}, 1.0, 0.0);
  float other = sbInkStarve(p, vec2(1.0), 0.5, 0.3) * sbDotGain(0.5, 0.1) + sbPrintEdge(p, vec2(2.0), 0.3);
  vec3 mixed = sbOverprint(vec3(1.0), vec3(0.5), 0.5, 0.0);
  outColor = vec4(vec3(cover), 1.0) + vec4(0.0 * other * mixed, 0.0);
}`,
    48,
    24,
  );
}
