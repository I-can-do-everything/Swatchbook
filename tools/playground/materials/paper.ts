import { linkGlsl } from '../../../shared/materials/glsl';
import { noiseSeed } from '../../../shared/materials/noise';
import {
  drawCutLayer,
  drawTearFringe,
  fillPaper,
  paperTexture,
  pathFromPoints,
  roughEdge,
  tearCoreColor,
} from '../../../shared/materials/paper';
import { paperGlsl, softLightGlsl } from '../../../shared/materials/paper-glsl';
import {
  castShadow,
  DESK_LIGHT,
  drawShadow,
  SHADOW_BOX_LIGHT,
} from '../../../shared/materials/shadow';
import { paper } from '../../../shared/materials/tokens';
import { createRandom } from '../../../shared/runtime/random';
import { canvas2d, colors, css, type MaterialDemo, rgb3, type Stage, shader } from './kit';

const ROLES = ['ground', 'surface', 'ink', 'shadow', 'accent-1', 'accent-2', 'accent-3'] as const;

function setup(stage: Stage) {
  const palette = colors(stage, 'paper', paper, ROLES);
  const random = createRandom(stage.seed);
  const dark = palette.ground[0] < 0.3;
  const texture = paperTexture({
    seed: noiseSeed(random),
    random: random.fork(),
    ratio: stage.ratio,
    lightFibers: dark ? 0.7 : 0.35,
    strength: dark ? 0.7 : 1,
  });
  const context = canvas2d(stage);
  context.fillStyle = css(palette.ground);
  context.fillRect(0, 0, stage.width, stage.height);
  fillPaper(context, rect(0, 0, stage.width, stage.height), palette.ground, texture, stage.ratio);
  return { palette, random, texture, context, dark };
}

function rect(x: number, y: number, w: number, h: number): Path2D {
  const path = new Path2D();
  path.rect(x, y, w, h);
  return path;
}

export const paperDemo: MaterialDemo = {
  name: 'paper',
  title: 'Paper',
  lede: 'Fiber, cut thickness and shadows that soften with the gap between sheets. The light stock is a warm uncoated sheet; the dark one is black board with a paler core.',
  swatches: [
    {
      name: 'Stocks',
      recipe: 'paperTexture, fillPaper, drawCutLayer',
      render(stage) {
        const { palette, context, texture } = setup(stage);
        const faces = [
          palette.surface,
          palette['accent-1'],
          palette['accent-2'],
          palette['accent-3'],
        ];
        faces.forEach((face, index) => {
          const x = 36 + index * (stage.width - 72) * 0.2;
          const y = 40 + index * 34;
          const path = rect(x, y, stage.width * 0.36, stage.height * 0.62);
          drawCutLayer(context, path, {
            gap: 3,
            face,
            shadow: palette.shadow,
            texture,
            ratio: stage.ratio,
            offset: [index * 71, index * 37],
          });
        });
      },
    },
    {
      name: 'Cut layers',
      recipe: 'drawCutLayer with castShadow by gap',
      render(stage) {
        const { palette, context, texture, random } = setup(stage);
        const { width, height } = stage;
        const faces = [
          palette['accent-2'],
          palette['accent-3'],
          palette['accent-1'],
          palette.surface,
          palette['accent-2'],
        ];
        faces.forEach((face, index) => {
          const base = height * (0.3 + index * 0.14);
          const path = new Path2D();
          path.moveTo(-10, height + 10);
          const phase = random.range(0, Math.PI * 2);
          const wave = random.range(1.2, 2.4);
          for (let x = -10; x <= width + 10; x += 4) {
            const y =
              base -
              Math.sin((x / width) * Math.PI * wave + phase) * height * 0.06 -
              Math.sin((x / width) * Math.PI * wave * 2.7 + phase) * height * 0.025;
            path.lineTo(x, y);
          }
          path.lineTo(width + 10, height + 10);
          path.closePath();
          drawCutLayer(context, path, {
            gap: 9,
            light: SHADOW_BOX_LIGHT,
            face,
            shadow: palette.shadow,
            texture,
            ratio: stage.ratio,
            offset: [index * 53, index * 91],
          });
        });
      },
    },
    {
      name: 'Torn edge',
      recipe: 'roughEdge, drawTearFringe',
      render(stage) {
        const { palette, context, texture, random } = setup(stage);
        const { width, height } = stage;
        const edge = roughEdge(random, [-10, height * 0.42], [width + 10, height * 0.58], {
          amplitude: 10,
          roughness: 0.75,
        });
        const points: Array<readonly [number, number]> = [
          ...edge,
          [width + 10, height + 10],
          [-10, height + 10],
        ];
        const path = pathFromPoints(points);
        drawShadow(context, path, castShadow(3, DESK_LIGHT), palette.shadow);
        drawTearFringe(context, random, edge, tearCoreColor(palette['accent-1']));
        fillPaper(context, path, palette['accent-1'], texture, stage.ratio, [40, 10]);
      },
    },
    {
      name: 'Shadow by distance',
      recipe: 'castShadow at 2, 6, 14 and 28 px',
      render(stage) {
        const { palette, context, texture } = setup(stage);
        const size = Math.min(stage.width / 5.2, stage.height * 0.42);
        [2, 6, 14, 28].forEach((gap, index) => {
          const x = stage.width * (0.06 + index * 0.235);
          const path = new Path2D();
          path.roundRect(x, stage.height * 0.28, size, size * 1.3, 1.5);
          drawCutLayer(context, path, {
            gap,
            face: palette.surface,
            shadow: palette.shadow,
            texture,
            ratio: stage.ratio,
            offset: [index * 31, 0],
          });
          context.fillStyle = css(palette.ink);
          context.font = '600 13px "Hanken Grotesk", sans-serif';
          context.fillText(`${gap} px`, x, stage.height * 0.28 + size * 1.3 + 40);
        });
      },
    },
    {
      name: 'Fiber in a shader',
      recipe: 'paperGlsl, softLightGlsl',
      render(stage) {
        const palette = colors(stage, 'paper', paper, ROLES);
        const random = createRandom(stage.seed);
        const seed = noiseSeed(random);
        const dark = palette.ground[0] < 0.3;
        return shader(
          stage,
          `${linkGlsl(paperGlsl, softLightGlsl)}
uniform float uRatio;
uniform vec2 uSeed;
uniform vec3 uFace;
uniform vec3 uGround;
uniform float uLightFibers;
void main() {
  vec2 p = gl_FragCoord.xy / uRatio;
  p.y = uResolution.y / uRatio - p.y;
  float m = sbPaper(p, uSeed, vec2(-0.55, -0.83), uLightFibers);
  vec3 base = p.x < uResolution.x / uRatio * 0.5 ? uGround : uFace;
  outColor = vec4(sbSoftLight(base, m), 1.0);
}`,
          (program) => {
            program
              .set('uSeed', [...seed])
              .set('uFace', rgb3(palette['accent-3']))
              .set('uGround', rgb3(palette.surface))
              .set('uLightFibers', dark ? 0.7 : 0.35);
          },
        );
      },
    },
    {
      name: 'Lifted cards in CSS',
      recipe: '--sb-paper-lift-1 to 4',
      render(stage) {
        const { palette, texture } = setup(stage);
        void palette;
        void texture;
        for (let index = 1; index <= 4; index++) {
          const card = document.createElement('div');
          Object.assign(card.style, {
            position: 'absolute',
            insetBlockStart: '30%',
            insetInlineStart: `${6 + (index - 1) * 23.5}%`,
            inlineSize: '18%',
            blockSize: '42%',
            background: 'var(--sb-paper-surface)',
            boxShadow: `var(--sb-paper-lift-${index})`,
            borderRadius: '1.5px',
          });
          stage.element.append(card);
        }
      },
    },
  ],
};
