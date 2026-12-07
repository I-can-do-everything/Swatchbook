// A stand-in for a heavy piece: paper, print and ink recipes on a canvas, their shaders, the
// shared shadow model and the runtime, so the size test can check that a piece built on several
// recipes stays in budget. Pieces combine two or three materials, not all six. When the WebGL
// surface last changed it measured 12,191 bytes gzipped, 97 under the budget; the test prints
// the current size.
import { createGlSurface } from '../../../../shared/gl/surface';
import { linkGlsl } from '../../../../shared/materials/glsl';
import { drawBristles, drawWash, inkWash } from '../../../../shared/materials/ink';
import { inkGlsl } from '../../../../shared/materials/ink-glsl';
import { noiseSeed } from '../../../../shared/materials/noise';
import {
  drawCutLayer,
  drawTearFringe,
  fillPaper,
  paperTexture,
  roughEdge,
} from '../../../../shared/materials/paper';
import { paperGlsl, softLightGlsl } from '../../../../shared/materials/paper-glsl';
import {
  drawPlate,
  misregister,
  overprintStyle,
  printPlate,
  toneFromDrawing,
} from '../../../../shared/materials/print';
import { printGlsl } from '../../../../shared/materials/print-glsl';
import { castShadow, drawShadow } from '../../../../shared/materials/shadow';
import { paper, readTokens } from '../../../../shared/materials/tokens';
import { createLoop } from '../../../../shared/runtime/loop';
import { createRandom } from '../../../../shared/runtime/random';

export function mountHeavy(element: HTMLElement): () => void {
  const random = createRandom(1);
  const colors = readTokens(element, 'paper', paper, ['ground', 'surface', 'shadow', 'ink']);
  const canvas = document.createElement('canvas');
  element.append(canvas);
  const context = canvas.getContext('2d');
  if (!context) return () => {};
  const path = new Path2D();
  path.rect(10, 10, 80, 80);
  const texture = paperTexture({ seed: noiseSeed(random), random, ratio: 1 });
  fillPaper(context, path, colors.surface, texture, 1);
  drawCutLayer(context, path, {
    ratio: 1,
    gap: 6,
    face: colors.surface,
    shadow: colors.shadow,
    texture,
  });
  drawTearFringe(context, random, roughEdge(random, [0, 0], [100, 0]), colors.ground);
  drawShadow(context, path, castShadow(8), colors.shadow);
  const plate = printPlate(90, 90, {
    ratio: 1,
    tone: toneFromDrawing(90, 90, 1, (c) => c.fill(path)),
    color: colors.ink,
    screen: { angle: 0.8, cell: 4 },
  });
  drawPlate(context, plate, 0, 0, 1, misregister(random), overprintStyle(false));
  drawWash(
    context,
    inkWash(path, { x: 10, y: 10, width: 80, height: 80 }, { ratio: 1 }),
    colors.ink,
    false,
  );
  drawBristles(
    context,
    [
      [0, 0],
      [90, 90],
    ],
    { random, width: 12 },
  );
  const surface = createGlSurface(element);
  const program = surface?.program(
    `${linkGlsl(softLightGlsl, paperGlsl, printGlsl, inkGlsl)}\nuniform float uTime;\nvoid main() { outColor = vec4(vec3(sbPaper(gl_FragCoord.xy, vec2(uTime), vec2(1.0), 0.4)), 1.0); }`,
  );
  const loop = createLoop(element, {
    render: ({ time }) => {
      program?.set('uTime', time);
      if (program) surface?.draw(program);
    },
  });
  return () => {
    loop.destroy();
    surface?.destroy();
  };
}
