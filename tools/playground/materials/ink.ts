import { linkGlsl } from '../../../shared/materials/glsl';
import { drawBristles, drawWash, inkWash, type WashOptions } from '../../../shared/materials/ink';
import { inkGlsl } from '../../../shared/materials/ink-glsl';
import type { Point } from '../../../shared/materials/line';
import { noiseSeed } from '../../../shared/materials/noise';
import { fillPaper, paperTexture } from '../../../shared/materials/paper';
import { paperGlsl, softLightGlsl } from '../../../shared/materials/paper-glsl';
import { ink } from '../../../shared/materials/tokens';
import type { Rgba } from '../../../shared/runtime/color';
import { createRandom, type Random } from '../../../shared/runtime/random';
import { canvas2d, colors, css, type MaterialDemo, rgb3, type Stage, shader } from './kit';

const ROLES = ['ground', 'surface', 'ink', 'line', 'accent-1', 'accent-2', 'accent-3'] as const;

function setup(stage: Stage) {
  const palette = colors(stage, 'ink', ink, ROLES);
  const random = createRandom(stage.seed);
  const dark = palette.ground[0] < 0.3;
  const texture = paperTexture({
    seed: noiseSeed(random),
    random: random.fork(),
    ratio: stage.ratio,
    lightFibers: dark ? 0.7 : 0.35,
    strength: dark ? 0.6 : 0.9,
  });
  const context = canvas2d(stage);
  const sheet = new Path2D();
  sheet.rect(0, 0, stage.width, stage.height);
  fillPaper(context, sheet, palette.surface, texture, stage.ratio);
  return { palette, random, context, dark };
}

/** A loose, brushed blob: a circle whose radius wanders smoothly. */
function blob(random: Random, x: number, y: number, rx: number, ry: number): Path2D {
  const phases = [random.range(0, 6.3), random.range(0, 6.3), random.range(0, 6.3)];
  const path = new Path2D();
  for (let step = 0; step <= 96; step++) {
    const angle = (step / 96) * Math.PI * 2;
    const wobble =
      1 +
      0.08 * Math.sin(angle * 2 + (phases[0] ?? 0)) +
      0.05 * Math.sin(angle * 3 + (phases[1] ?? 0)) +
      0.03 * Math.sin(angle * 5 + (phases[2] ?? 0));
    const px = x + Math.cos(angle) * rx * wobble;
    const py = y + Math.sin(angle) * ry * wobble;
    if (step === 0) path.moveTo(px, py);
    else path.lineTo(px, py);
  }
  path.closePath();
  return path;
}

function wash(
  stage: Stage,
  context: CanvasRenderingContext2D,
  random: Random,
  dark: boolean,
  color: Rgba,
  path: Path2D,
  bounds: { x: number; y: number; width: number; height: number },
  options: Partial<WashOptions> = {},
) {
  const made = inkWash(path, bounds, { ratio: stage.ratio, seed: noiseSeed(random), ...options });
  drawWash(context, made, color, dark);
}

export const inkDemo: MaterialDemo = {
  name: 'ink',
  title: 'Ink',
  lede: 'Sumi ink and watercolor as pigment in water: a front that creeps along the paper fibers, a darker rim where the wash dried last, grains settled in the hollows, and a brush whose hairs run dry one by one. On the dark indigo stock the inks are pale and opaque, as white ink and gouache are.',
  swatches: [
    {
      name: 'Glazes',
      recipe: 'inkWash, drawWash, inkStyle',
      render(stage) {
        const { palette, random, context, dark } = setup(stage);
        const w = stage.width;
        const h = stage.height;
        const layers: Array<[Rgba, number, number, number, number]> = [
          [palette['accent-3'], w * 0.36, h * 0.56, w * 0.2, h * 0.3],
          [palette['accent-2'], w * 0.6, h * 0.4, w * 0.18, h * 0.27],
          [palette['accent-1'], w * 0.52, h * 0.66, w * 0.17, h * 0.22],
        ];
        for (const [color, x, y, rx, ry] of layers) {
          wash(stage, context, random, dark, color, blob(random, x, y, rx, ry), {
            x: x - rx * 1.2,
            y: y - ry * 1.2,
            width: rx * 2.4,
            height: ry * 2.4,
          });
        }
      },
    },
    {
      name: 'Wet edge',
      recipe: 'inkWash: wetEdge',
      render(stage) {
        const { palette, random, context, dark } = setup(stage);
        const w = stage.width;
        const h = stage.height;
        [0, 0.9].forEach((wetEdge, index) => {
          const x = w * (0.27 + index * 0.46);
          const y = h * 0.46;
          wash(
            stage,
            context,
            random,
            dark,
            palette['accent-2'],
            blob(random, x, y, w * 0.17, h * 0.3),
            {
              x: x - w * 0.21,
              y: y - h * 0.37,
              width: w * 0.42,
              height: h * 0.74,
            },
            { wetEdge, flow: 0.25 },
          );
          context.fillStyle = css(palette.line);
          context.font = '13px "Hanken Grotesk", sans-serif';
          context.textAlign = 'center';
          context.fillText(wetEdge === 0 ? 'no wet edge' : 'wet edge', x, h - 18);
        });
      },
    },
    {
      name: 'Bleed along the fiber',
      recipe: 'inkWash: bleed, fiber',
      render(stage) {
        const { palette, random, context, dark } = setup(stage);
        const w = stage.width;
        const h = stage.height;
        // Wet into wet: the same drops on damp paper bleed far, along the horizontal grain.
        [4, 12, 22].forEach((bleed, index) => {
          const x = w * (0.2 + index * 0.3);
          const y = h * 0.46;
          const r = h * 0.15;
          wash(
            stage,
            context,
            random,
            dark,
            palette.ink,
            blob(random, x, y, r, r),
            {
              x: x - r,
              y: y - r,
              width: r * 2,
              height: r * 2,
            },
            { bleed, fiber: 0.08, load: 0.8, wetEdge: 0.4 },
          );
          context.fillStyle = css(palette.line);
          context.font = '13px "Hanken Grotesk", sans-serif';
          context.textAlign = 'center';
          context.fillText(`bleed ${bleed}`, x, h - 18);
        });
      },
    },
    {
      name: 'Granulation',
      recipe: 'inkWash: granulation, load',
      render(stage) {
        const { palette, random, context, dark } = setup(stage);
        const w = stage.width;
        const h = stage.height;
        // A graded wash, heavy at the top and diluted toward the bottom, as a sky is laid.
        const top = h * 0.12;
        const bottom = h * 0.88;
        const path = new Path2D();
        path.rect(w * 0.12, top, w * 0.76, bottom - top);
        wash(
          stage,
          context,
          random,
          dark,
          palette['accent-1'],
          path,
          {
            x: w * 0.12,
            y: top,
            width: w * 0.76,
            height: bottom - top,
          },
          {
            load: (_, y) => 0.95 - 0.8 * Math.min(1, Math.max(0, (y - top) / (bottom - top))),
            granulation: 0.9,
            wetEdge: 0.2,
            bleed: 3,
            flow: 0.2,
          },
        );
      },
    },
    {
      name: 'Sumi brush',
      recipe: 'drawBristles, pressAndLift',
      render(stage) {
        const { palette, random, context } = setup(stage);
        const w = stage.width;
        const h = stage.height;
        context.strokeStyle = css(palette.ink);
        // An enso: one breath, a circle left open where the brush lifted.
        const circle: Point[] = Array.from({ length: 140 }, (_, index) => {
          const angle = -2.2 + (index / 139) * Math.PI * 1.86;
          const r = h * 0.33 * (1 + 0.03 * Math.sin(index / 13));
          return [w * 0.36 + Math.cos(angle) * r, h * 0.5 + Math.sin(angle) * r];
        });
        drawBristles(context, circle, { random, width: 22, dryness: 0.55 });
        // Two quick strokes, a loaded one and a dry one.
        const reed = (x: number, lean: number): Point[] =>
          Array.from({ length: 40 }, (_, index) => {
            const t = index / 39;
            return [x + lean * t + Math.sin(t * 3) * 6, h * 0.86 - t * h * 0.72];
          });
        drawBristles(context, reed(w * 0.74, 22), { random, width: 12, dryness: 0.15 });
        drawBristles(context, reed(w * 0.84, -10), { random, width: 14, dryness: 0.8 });
      },
    },
    {
      name: 'Wash in a shader',
      recipe: 'inkGlsl: sbInkWash, sbInkOver',
      render(stage) {
        const palette = colors(stage, 'ink', ink, ROLES);
        const dark = palette.ground[0] < 0.3;
        return shader(
          stage,
          `${linkGlsl(softLightGlsl, paperGlsl, inkGlsl)}
uniform float uRatio;
uniform vec3 uPaper, uBlue, uBrown;
uniform float uDark;
vec2 size;
// A wobbly disc and a band, each a distance function.
float disc(vec2 p) {
  vec2 c = vec2(size.x * 0.38, size.y * 0.46);
  float angle = atan(p.y - c.y, p.x - c.x);
  return length(p - c) - size.y * 0.28 * (1.0 + 0.07 * sin(angle * 3.0 + 1.0) + 0.04 * sin(angle * 5.0));
}
float band(vec2 p) {
  return max(abs(p.y - size.y * 0.62) - size.y * 0.12, abs(p.x - size.x * 0.64) - size.x * 0.26);
}
// The outward normal, by central differences.
#define NORMAL(f, p) normalize(vec2(f(p + vec2(1, 0)) - f(p - vec2(1, 0)), f(p + vec2(0, 1)) - f(p - vec2(0, 1))) + 1e-6)
void main() {
  vec2 p = gl_FragCoord.xy / uRatio;
  size = uResolution / uRatio;
  p.y = size.y - p.y;
  float aa = 0.5 / uRatio;
  vec2 seed = vec2(23.0, 7.0);
  vec3 color = sbSoftLight(uPaper, sbPaper(p, seed, vec2(-0.6, -0.8), uDark > 0.5 ? 0.7 : 0.35));
  // The disc was laid on damp paper and feathers; the band went down on dry paper.
  float blue = sbInkWash(disc(p), NORMAL(disc, p), p, seed, 0.1, 14.0, 0.6, 0.6, 0.6, aa);
  float brown = sbInkWash(band(p), NORMAL(band, p), p, seed + 17.0, 0.1, 3.0, 0.7, 0.3, 0.5, aa);
  color = sbInkOver(color, uBrown, brown, uDark);
  color = sbInkOver(color, uBlue, blue, uDark);
  outColor = vec4(color, 1.0);
}`,
          (program) => {
            program
              .set('uPaper', rgb3(palette.surface))
              .set('uBlue', rgb3(palette['accent-1']))
              .set('uBrown', rgb3(palette['accent-2']))
              .set('uDark', dark ? 1 : 0);
          },
        );
      },
    },
  ],
};
