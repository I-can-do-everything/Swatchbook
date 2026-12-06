import { linkGlsl } from '../../../shared/materials/glsl';
import { noiseSeed } from '../../../shared/materials/noise';
import { fillPaper, paperTexture } from '../../../shared/materials/paper';
import { paperGlsl, softLightGlsl } from '../../../shared/materials/paper-glsl';
import {
  drawPlate,
  misregister,
  overprintStyle,
  printPlate,
  SCREEN_ANGLES,
  type Screen,
  toneFromDrawing,
} from '../../../shared/materials/print';
import { printGlsl } from '../../../shared/materials/print-glsl';
import { print } from '../../../shared/materials/tokens';
import type { Rgba } from '../../../shared/runtime/color';
import { createRandom, type Random } from '../../../shared/runtime/random';
import { canvas2d, colors, css, type MaterialDemo, rgb3, type Stage, shader } from './kit';

const ROLES = ['ground', 'surface', 'ink', 'line', 'accent-1', 'accent-2', 'accent-3'] as const;

function setup(stage: Stage) {
  const palette = colors(stage, 'print', print, ROLES);
  const random = createRandom(stage.seed);
  const dark = palette.ground[0] < 0.3;
  const seed = noiseSeed(random);
  const texture = paperTexture({
    seed,
    random: random.fork(),
    ratio: stage.ratio,
    lightFibers: dark ? 0.7 : 0.35,
    strength: dark ? 0.5 : 0.7,
  });
  const context = canvas2d(stage);
  const sheet = new Path2D();
  sheet.rect(0, 0, stage.width, stage.height);
  fillPaper(context, sheet, palette.surface, texture, stage.ratio);
  return { palette, random, seed, context, dark, mode: overprintStyle(dark) };
}

/** Prints one plate over the whole stage from a drawing, with its own misregistration. */
function plate(
  stage: Stage,
  context: CanvasRenderingContext2D,
  random: Random,
  color: Rgba,
  screen: Screen,
  mode: { mode: GlobalCompositeOperation; opacity: number },
  draw: (context: CanvasRenderingContext2D) => void,
  options: { gain?: number; starve?: number; rough?: number; amount?: number } = {},
) {
  const tone = toneFromDrawing(stage.width, stage.height, stage.ratio, draw);
  const image = printPlate(stage.width, stage.height, {
    ratio: stage.ratio,
    tone,
    color,
    screen,
    seed: noiseSeed(random),
    ...options,
  });
  drawPlate(context, image, 0, 0, stage.ratio, misregister(random, options.amount ?? 1.2), mode);
}

const grey = (value: number) => `rgb(0 0 0 / ${value})`;

export const printDemo: MaterialDemo = {
  name: 'print',
  title: 'Print',
  lede: 'Two and three color printing as a risograph or a letterpress lays it down: halftone dots at real screen angles that spread into the paper, inks that overprint into a third color, and plates that never land quite on top of each other. The dark theme prints pale inks on black stock.',
  swatches: [
    {
      name: 'Two-color poster',
      recipe: 'printPlate, toneFromDrawing, misregister, overprintStyle',
      render(stage) {
        const { palette, random, context, mode } = setup(stage);
        const w = stage.width;
        const h = stage.height;
        const blue = { angle: SCREEN_ANGLES.k, cell: 4.2 };
        const red = { angle: SCREEN_ANGLES.m, cell: 4.2 };
        plate(stage, context, random, palette['accent-1'], blue, mode, (c) => {
          const sky = c.createLinearGradient(0, 0, 0, h * 0.7);
          sky.addColorStop(0, grey(0.55));
          sky.addColorStop(1, grey(0.04));
          c.fillStyle = sky;
          c.fillRect(0, 0, w, h * 0.7);
          c.fillStyle = grey(1);
          c.beginPath();
          c.moveTo(0, h * 0.78);
          c.bezierCurveTo(w * 0.25, h * 0.58, w * 0.45, h * 0.6, w * 0.62, h * 0.74);
          c.bezierCurveTo(w * 0.78, h * 0.86, w * 0.9, h * 0.7, w, h * 0.66);
          c.lineTo(w, h);
          c.lineTo(0, h);
          c.fill();
        });
        plate(stage, context, random, palette['accent-2'], red, mode, (c) => {
          const sun = c.createRadialGradient(w * 0.64, h * 0.42, 0, w * 0.64, h * 0.42, h * 0.24);
          sun.addColorStop(0, grey(1));
          sun.addColorStop(0.62, grey(1));
          sun.addColorStop(1, grey(0.45));
          c.fillStyle = sun;
          c.beginPath();
          c.arc(w * 0.64, h * 0.42, h * 0.24, 0, Math.PI * 2);
          c.fill();
          const field = c.createLinearGradient(0, h * 0.7, 0, h);
          field.addColorStop(0, grey(0.15));
          field.addColorStop(1, grey(0.6));
          c.fillStyle = field;
          c.beginPath();
          c.moveTo(0, h * 0.9);
          c.bezierCurveTo(w * 0.3, h * 0.78, w * 0.6, h * 0.8, w, h * 0.86);
          c.lineTo(w, h);
          c.lineTo(0, h);
          c.fill();
        });
      },
    },
    {
      name: 'Tints and dot gain',
      recipe: 'dotGain, halftoneCoverage, printPlate',
      render(stage) {
        const { palette, random, context, mode } = setup(stage);
        const gains = [0, 0.14, 0.28];
        const left = 96;
        const patch = (stage.width - left - 32) / 10;
        const rowY = (row: number) => 44 + row * ((stage.height - 80) / 3);
        const rowH = (stage.height - 80) / 3 - 26;
        gains.forEach((gain, row) => {
          plate(
            stage,
            context,
            random,
            palette.ink,
            { angle: SCREEN_ANGLES.k, cell: 4 },
            mode,
            (c) => {
              for (let index = 0; index < 10; index++) {
                c.fillStyle = grey((index + 1) / 10);
                c.fillRect(left + index * patch, rowY(row), patch - 2, rowH);
              }
            },
            { gain, amount: 0.4 },
          );
        });
        context.font = '12px "Hanken Grotesk", sans-serif';
        context.fillStyle = css(palette.ink);
        gains.forEach((gain, row) => {
          context.fillText(`gain ${Math.round(gain * 100)}`, 24, rowY(row) + rowH / 2 + 4);
        });
        context.fillStyle = css(palette.line);
        for (let index = 0; index < 10; index++) {
          context.fillText(`${(index + 1) * 10}`, left + index * patch + 2, stage.height - 16);
        }
      },
    },
    {
      name: 'Dots up close',
      recipe: 'spot, spotThreshold, SCREEN_ANGLES',
      render(stage) {
        const { palette, random, context, mode } = setup(stage);
        const w = stage.width;
        const h = stage.height;
        // Two screens 30 degrees apart, each a ramp across the swatch, enlarged so the dots
        // are seen growing into a checkerboard and then into holes.
        plate(
          stage,
          context,
          random,
          palette['accent-1'],
          { angle: SCREEN_ANGLES.k, cell: 18 },
          mode,
          (c) => {
            const ramp = c.createLinearGradient(0, 0, w, 0);
            ramp.addColorStop(0, grey(0.02));
            ramp.addColorStop(1, grey(0.98));
            c.fillStyle = ramp;
            c.fillRect(0, 0, w, h * 0.62);
          },
          { rough: 0.6, amount: 0.8 },
        );
        plate(
          stage,
          context,
          random,
          palette['accent-2'],
          { angle: SCREEN_ANGLES.m, cell: 18 },
          mode,
          (c) => {
            const ramp = c.createLinearGradient(0, 0, w, 0);
            ramp.addColorStop(0, grey(0.7));
            ramp.addColorStop(1, grey(0.05));
            c.fillStyle = ramp;
            c.fillRect(0, h * 0.38, w, h * 0.62);
          },
          { rough: 0.6, amount: 0.8 },
        );
      },
    },
    {
      name: 'Overprint',
      recipe: 'printPlate, drawPlate, overprintStyle',
      render(stage) {
        const { palette, random, context, mode } = setup(stage);
        const w = stage.width;
        const h = stage.height;
        const r = h * 0.27;
        const inks = [palette['accent-3'], palette['accent-2'], palette['accent-1']];
        const centers: Array<[number, number]> = [
          [w * 0.42, h * 0.38],
          [w * 0.58, h * 0.38],
          [w * 0.5, h * 0.62],
        ];
        inks.forEach((ink, index) => {
          const [x, y] = centers[index] as [number, number];
          plate(
            stage,
            context,
            random,
            ink,
            { angle: 0, cell: 4 },
            mode,
            (c) => {
              c.fillStyle = grey(1);
              c.beginPath();
              c.arc(x, y, r, 0, Math.PI * 2);
              c.fill();
            },
            { starve: 0.5, rough: 0.5 },
          );
        });
      },
    },
    {
      name: 'Type on press',
      recipe: 'toneFromDrawing, printPlate, misregister',
      render(stage) {
        const { palette, random, context, mode } = setup(stage);
        const w = stage.width;
        const h = stage.height;
        const word = (c: CanvasRenderingContext2D, dx: number, dy: number) => {
          c.fillStyle = grey(1);
          c.font = `800 ${Math.round(h * 0.34)}px "Hanken Grotesk", sans-serif`;
          c.textAlign = 'center';
          c.fillText('Press', w / 2 + dx, h * 0.56 + dy);
        };
        // A solid second color under the word, set well off on purpose, the way two-color jobs
        // fake depth; misregistration then moves each plate a little more.
        plate(
          stage,
          context,
          random,
          palette['accent-2'],
          { angle: SCREEN_ANGLES.m, cell: 3.6 },
          mode,
          (c) => word(c, 9, 7),
        );
        plate(
          stage,
          context,
          random,
          palette.ink,
          { angle: SCREEN_ANGLES.k, cell: 3.6 },
          mode,
          (c) => {
            word(c, 0, 0);
            c.font = `600 ${Math.round(h * 0.065)}px "Hanken Grotesk", sans-serif`;
            c.fillText('two inks, one pass each', w / 2, h * 0.78);
          },
          { starve: 0.45, rough: 0.45 },
        );
      },
    },
    {
      name: 'Halftone in a shader',
      recipe: 'printGlsl: sbHalftone, sbDotGain, sbInkStarve, sbOverprint',
      render(stage) {
        const palette = colors(stage, 'print', print, ROLES);
        const dark = palette.ground[0] < 0.3;
        return shader(
          stage,
          `${linkGlsl(softLightGlsl, paperGlsl, printGlsl)}
uniform float uRatio;
uniform vec3 uPaper, uBlue, uRed;
uniform float uDark;
void main() {
  vec2 p = gl_FragCoord.xy / uRatio;
  vec2 size = uResolution / uRatio;
  p.y = size.y - p.y;
  float aa = 1.0 / uRatio;
  vec2 seed = vec2(11.0, 5.0);
  vec3 color = sbSoftLight(uPaper, sbPaper(p, seed, vec2(-0.6, -0.8), uDark > 0.5 ? 0.7 : 0.35));
  // A ball lit from the upper left: the blue plate carries its shading, the red its cast shadow.
  vec2 c = vec2(size.x * 0.42, size.y * 0.44);
  float r = size.y * 0.3;
  vec2 q = (p - c) / r;
  float inside = 1.0 - smoothstep(1.0 - aa / r, 1.0 + aa / r, length(q));
  vec3 n = vec3(q, sqrt(max(0.0, 1.0 - dot(q, q))));
  float lit = max(0.0, dot(n, normalize(vec3(-0.5, -0.6, 0.65))));
  float blueTone = inside * (0.86 - 0.8 * lit);
  vec2 s = (p - vec2(c.x + r * 0.6, c.y + r * 0.95)) / vec2(r * 1.15, r * 0.22);
  float shadow = (1.0 - smoothstep(0.4, 1.0, length(s))) * (1.0 - inside) * 0.75;
  float redTone = shadow;
  float blue = sbHalftone(p, sbDotGain(blueTone, 0.14), 0.7854, 4.2, aa, sbPrintEdge(p, seed, 0.35));
  float red = sbHalftone(p + vec2(0.8, -0.6), sbDotGain(redTone, 0.14), 1.309, 4.2, aa, sbPrintEdge(p, seed + 3.0, 0.35));
  blue *= sbInkStarve(p, seed, blueTone, 0.35);
  red *= sbInkStarve(p, seed + 7.0, redTone, 0.35);
  color = sbOverprint(color, uRed, red, uDark);
  color = sbOverprint(color, uBlue, blue, uDark);
  outColor = vec4(color, 1.0);
}`,
          (program) => {
            program
              .set('uPaper', rgb3(palette.surface))
              .set('uBlue', rgb3(palette['accent-1']))
              .set('uRed', rgb3(palette['accent-2']))
              .set('uDark', dark ? 1 : 0);
          },
        );
      },
    },
  ],
};
