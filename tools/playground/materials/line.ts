import { drawOnInOrder } from '../../../shared/materials/draw-on';
import { linkGlsl } from '../../../shared/materials/glsl';
import {
  crispCoord,
  crispWidth,
  drawEnd,
  endAngle,
  endInset,
  hatchLayers,
  hatchLines,
  type LineEnd,
  type Point,
  strokeDashed,
} from '../../../shared/materials/line';
import { lineGlsl } from '../../../shared/materials/line-glsl';
import { line } from '../../../shared/materials/tokens';
import { createRandom } from '../../../shared/runtime/random';
import { animate, canvas2d, colors, css, type MaterialDemo, rgb3, type Stage, shader } from './kit';

const ROLES = ['ground', 'surface', 'ink', 'line', 'accent-1', 'accent-2'] as const;

function setup(stage: Stage) {
  const palette = colors(stage, 'line', line, ROLES);
  const context = canvas2d(stage);
  context.fillStyle = css(palette.ground);
  context.fillRect(0, 0, stage.width, stage.height);
  return { palette, context };
}

function stroke(context: CanvasRenderingContext2D, points: readonly Point[]) {
  context.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.stroke();
}

function dimension(
  context: CanvasRenderingContext2D,
  a: Point,
  b: Point,
  label: string,
  width: number,
  end: LineEnd,
) {
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const inset = endInset(end, width);
  const ux = Math.cos(angle) * inset;
  const uy = Math.sin(angle) * inset;
  context.lineWidth = width;
  stroke(context, [
    [a[0] + ux, a[1] + uy],
    [b[0] - ux, b[1] - uy],
  ]);
  drawEnd(context, b, angle, end, width);
  drawEnd(context, a, angle + Math.PI, end, width);
  context.save();
  context.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  // Labels read from the bottom or the right of the sheet, as drafting standards ask.
  const reads = angle > Math.PI / 2 - 1e-6 || angle < -Math.PI / 2 - 1e-6;
  context.rotate(reads ? angle + Math.PI : angle);
  context.font = '600 12px "Hanken Grotesk", sans-serif';
  context.textAlign = 'center';
  context.fillText(label, 0, -6);
  context.restore();
}

export const lineDemo: MaterialDemo = {
  name: 'line',
  title: 'Line',
  lede: 'Pen lines of one width that stay sharp at every pixel ratio, ends chosen on purpose, dashes that start and stop on a dash, and tone built from hatching. The dark theme is a blue-black board drawn in pale ink.',
  swatches: [
    {
      name: 'Ends',
      recipe: 'drawEnd, crispWidth, crispCoord',
      render(stage) {
        const { palette, context } = setup(stage);
        const ends: LineEnd[] = ['butt', 'round', 'square', 'tick', 'arrow', 'dot', 'bar'];
        context.font = '13px "Hanken Grotesk", sans-serif';
        // Each end at the finest and the heaviest weight, so it shows how the marks scale.
        const columns = [
          { width: crispWidth(1, stage.ratio), from: 110, to: stage.width * 0.52 },
          { width: crispWidth(2.8, stage.ratio), from: stage.width * 0.6, to: stage.width - 48 },
        ];
        ends.forEach((end, index) => {
          const row = 48 + index * ((stage.height - 80) / ends.length);
          context.fillStyle = css(palette.line);
          context.fillText(end, 32, row + 4);
          context.fillStyle = css(palette.ink);
          context.strokeStyle = css(palette.ink);
          context.lineCap = 'butt';
          for (const { width, from, to } of columns) {
            const y = crispCoord(row, width, stage.ratio);
            context.lineWidth = width;
            stroke(context, [
              [from, y],
              [to - endInset(end, width), y],
            ]);
            drawEnd(context, [to, y], 0, end, width);
          }
        });
      },
    },
    {
      name: 'A drawing',
      recipe: 'strokeDashed, drawEnd, crispWidth, weights 1 to 4',
      render(stage) {
        const { palette, context } = setup(stage);
        const r = stage.ratio;
        const heavy = crispWidth(2, r);
        const light = crispWidth(1, r);
        const left = crispCoord(stage.width * 0.22, heavy, r);
        const right = crispCoord(stage.width * 0.74, heavy, r);
        const top = crispCoord(stage.height * 0.22, heavy, r);
        const bottom = crispCoord(stage.height * 0.7, heavy, r);
        const cx = (left + right) / 2;
        const cy = (top + bottom) / 2;
        context.strokeStyle = css(palette.ink);
        context.lineWidth = heavy;
        context.lineJoin = 'miter';
        context.beginPath();
        context.moveTo(left, top);
        context.lineTo(right - 40, top);
        context.lineTo(right, top + 40);
        context.lineTo(right, bottom);
        context.lineTo(left, bottom);
        context.closePath();
        context.stroke();
        context.beginPath();
        context.arc(cx, cy, 46, 0, Math.PI * 2);
        context.stroke();
        // Hidden edges: a slot behind the face, dashed.
        context.strokeStyle = css(palette.line);
        context.lineWidth = light;
        strokeDashed(
          context,
          [
            [left + 30, top + 26],
            [left + 30, bottom - 26],
          ],
          6,
          3,
        );
        strokeDashed(
          context,
          [
            [left + 54, top + 26],
            [left + 54, bottom - 26],
          ],
          6,
          3,
        );
        // Center lines: long dash, short dash, running past the outline.
        context.setLineDash([16, 3, 3, 3]);
        stroke(context, [
          [cx - 70, crispCoord(cy, light, r)],
          [cx + 70, crispCoord(cy, light, r)],
        ]);
        stroke(context, [
          [crispCoord(cx, light, r), cy - 70],
          [crispCoord(cx, light, r), cy + 70],
        ]);
        context.setLineDash([]);
        context.strokeStyle = css(palette['accent-2']);
        context.fillStyle = css(palette['accent-2']);
        stroke(context, [
          [left, bottom + 6],
          [left, bottom + 40],
        ]);
        stroke(context, [
          [right, bottom + 6],
          [right, bottom + 40],
        ]);
        dimension(context, [left, bottom + 30], [right, bottom + 30], '120', light, 'arrow');
        stroke(context, [
          [right + 6, top + 40],
          [right + 40, top + 40],
        ]);
        stroke(context, [
          [right + 6, bottom],
          [right + 40, bottom],
        ]);
        dimension(context, [right + 30, top + 40], [right + 30, bottom], '64', light, 'tick');
        context.strokeStyle = css(palette['accent-1']);
        context.fillStyle = css(palette['accent-1']);
        const leader: Point[] = [
          [cx + 33, cy - 33],
          [cx + 80, top - 24],
          [cx + 140, top - 24],
        ];
        stroke(context, leader);
        drawEnd(context, leader[0] as Point, endAngle(leader, true), 'dot', light);
        context.font = '600 12px "Hanken Grotesk", sans-serif';
        context.fillText('⌀ 46 thru', cx + 146, top - 20);
      },
    },
    {
      name: 'Tone by hatching',
      recipe: 'hatchLines, hatchLayers',
      render(stage) {
        const { palette, context } = setup(stage);
        const random = createRandom(stage.seed);
        const cx = stage.width * 0.42;
        const cy = stage.height * 0.44;
        const radius = Math.min(stage.width, stage.height) * 0.3;
        const box = { x: 0, y: 0, width: stage.width, height: stage.height };
        const all = new Path2D();
        all.rect(0, 0, stage.width, stage.height);
        // An engraver's pen is fine: half a CSS pixel where the screen can show it.
        context.strokeStyle = css(palette.ink);
        context.lineWidth = crispWidth(0.6, stage.ratio);
        const hatch = (angle: number, spacing: number) => {
          for (const [a, b] of hatchLines(box, angle, spacing, { random, jitter: 0.1 }))
            stroke(context, [a, b]);
        };
        // The cast shadow on the floor, one direction, denser toward the ball.
        context.save();
        const floor = new Path2D();
        floor.ellipse(
          cx + radius * 0.5,
          cy + radius * 0.94,
          radius * 1.1,
          radius * 0.2,
          0,
          0,
          Math.PI * 2,
        );
        const outside = new Path2D(all);
        outside.arc(cx, cy, radius + 2, 0, Math.PI * 2);
        context.clip(floor);
        context.clip(outside, 'evenodd');
        hatch(0, 3.2);
        context.restore();
        // Tone on the ball: each extra direction of the darkest tone's layers covers a smaller
        // crescent, away from the light, so the lines build up only where the shadow deepens.
        const layers = hatchLayers(1, Math.PI / 3);
        layers.forEach((angle, index) => {
          const ball = new Path2D();
          ball.arc(cx, cy, radius, 0, Math.PI * 2);
          const lit = new Path2D(all);
          const shift = 0.12 + index * 0.17;
          lit.arc(
            cx - radius * shift,
            cy - radius * shift * 1.1,
            radius * (0.62 + index * 0.16),
            0,
            Math.PI * 2,
          );
          context.save();
          context.clip(ball);
          context.clip(lit, 'evenodd');
          // The deepest layers stop short of the rim on the shadow side: light bounced up from
          // the floor lifts the edge, which is what makes the ball turn instead of ending flat.
          if (index >= 2) {
            const core = new Path2D();
            core.arc(cx - radius * 0.07, cy - radius * 0.07, radius * 0.86, 0, Math.PI * 2);
            context.clip(core);
          }
          hatch(angle, 4);
          context.restore();
        });
        context.lineWidth = crispWidth(1.4, stage.ratio);
        context.beginPath();
        context.arc(cx, cy, radius, 0, Math.PI * 2);
        context.stroke();
      },
    },
    {
      name: 'Dashes fitted to the length',
      recipe: 'fitDashes, strokeDashed',
      render(stage) {
        const { palette, context } = setup(stage);
        const width = crispWidth(1.4, stage.ratio);
        context.strokeStyle = css(palette.ink);
        context.lineWidth = width;
        context.lineCap = 'butt';
        const w = stage.width;
        const h = stage.height;
        // Each side is dashed on its own, so dashes meet at the corners, as a drafter draws them.
        const corners: Point[] = [
          [w * 0.1, h * 0.16],
          [w * 0.52, h * 0.16],
          [w * 0.52, h * 0.62],
          [w * 0.1, h * 0.62],
        ];
        corners.forEach((corner, index) => {
          const next = corners[(index + 1) % corners.length] as Point;
          strokeDashed(context, [corner, next], 9, 4);
        });
        const circle: Point[] = Array.from({ length: 121 }, (_, index) => {
          const angle = (index / 120) * Math.PI * 2;
          return [w * 0.76 + Math.cos(angle) * h * 0.24, h * 0.39 + Math.sin(angle) * h * 0.24];
        });
        strokeDashed(context, circle, 9, 4);
        context.strokeStyle = css(palette['accent-1']);
        context.fillStyle = css(palette['accent-1']);
        const curve: Point[] = Array.from({ length: 80 }, (_, index) => [
          w * 0.08 + (index / 79) * w * 0.84,
          h * 0.82 + Math.sin(index / 9) * h * 0.06,
        ]);
        strokeDashed(context, curve, 2, 5);
        drawEnd(context, curve[curve.length - 1] as Point, endAngle(curve), 'arrow', width);
      },
    },
    {
      name: 'Draw on',
      recipe: 'drawOnInOrder, strokeProgress',
      render(stage) {
        const palette = colors(stage, 'line', line, ROLES);
        stage.element.style.background = css(palette.ground);
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 480 280');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', css(palette.ink));
        svg.setAttribute('stroke-width', '1.6');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        const shapes = [
          'M20 220 C 70 200 90 120 130 110 S 180 170 210 150 S 260 60 300 70 S 360 160 400 150 S 450 190 465 200',
          'M20 240 L465 240',
          'M360 70 m -22 0 a 22 22 0 1 0 44 0 a 22 22 0 1 0 -44 0',
          'M60 236 c 10 -10 22 -10 30 0 M110 236 c 10 -12 26 -12 36 0',
        ].map((d) => {
          const path = document.createElementNS(ns, 'path');
          path.setAttribute('d', d);
          svg.append(path);
          return path;
        });
        stage.element.append(svg);
        return animate(stage, (time) => {
          const progress = stage.time === undefined ? (time / 4) % 1.2 : 0.84;
          drawOnInOrder(shapes, progress, 0.04);
        });
      },
    },
    {
      name: 'Strokes in a shader',
      recipe: 'lineGlsl: sbStroke, sbSegmentButt, sbHatchTone',
      render(stage) {
        const palette = colors(stage, 'line', line, ROLES);
        return shader(
          stage,
          `${linkGlsl(lineGlsl)}
uniform float uRatio;
uniform vec3 uGround, uInk, uRed;
void main() {
  vec2 p = gl_FragCoord.xy / uRatio;
  vec2 size = uResolution / uRatio;
  p.y = size.y - p.y;
  float aa = 1.0 / uRatio;
  float ink = 0.0;
  vec2 c = vec2(size.x * 0.3, size.y * 0.5);
  for (int i = 0; i < 9; i++) {
    float a = -1.2 + float(i) * 0.3;
    vec2 dir = vec2(cos(a), sin(a));
    float w = 0.5 + float(i) * 0.3;
    ink = max(ink, sbSegmentButt(p, c + dir * 30.0, c + dir * 140.0, w, aa));
  }
  ink = max(ink, sbStroke(length(p - c) - 20.0, 1.0, aa));
  vec2 q = p - vec2(size.x * 0.62, size.y * 0.14);
  float tone = clamp(q.y / (size.y * 0.72), 0.0, 1.0);
  float inBox = step(0.0, q.x) * step(q.x, size.x * 0.3) * step(0.0, q.y) * step(q.y, size.y * 0.72);
  float hatch = sbHatchTone(p, tone, 5.0, 1.0, aa) * inBox;
  vec3 color = mix(uGround, uInk, ink);
  color = mix(color, uInk, hatch);
  float frame = sbStroke(max(abs(q.x - size.x * 0.15) - size.x * 0.15, abs(q.y - size.y * 0.36) - size.y * 0.36), 1.0, aa);
  color = mix(color, uRed, frame);
  outColor = vec4(color, 1.0);
}`,
          (program) => {
            program
              .set('uGround', rgb3(palette.ground))
              .set('uInk', rgb3(palette.ink))
              .set('uRed', rgb3(palette['accent-1']));
          },
        );
      },
    },
  ],
};
