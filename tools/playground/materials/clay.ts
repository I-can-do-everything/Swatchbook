import { CLAY_LIGHT, clayForm, drawContactShadow } from '../../../shared/materials/clay';
import { clayGlsl } from '../../../shared/materials/clay-glsl';
import { dropAt } from '../../../shared/materials/clay-motion';
import { linkGlsl } from '../../../shared/materials/glsl';
import { noiseSeed } from '../../../shared/materials/noise';
import { clay } from '../../../shared/materials/tokens';
import { createRandom } from '../../../shared/runtime/random';
import { canvas2d, colors, css, type MaterialDemo, rgb3, type Stage, shader } from './kit';

const ROLES = ['ground', 'surface', 'ink', 'shadow', 'accent-1', 'accent-2', 'accent-3'] as const;

function setup(stage: Stage) {
  const palette = colors(stage, 'clay', clay, ROLES);
  const context = canvas2d(stage);
  // A seamless backdrop: the floor fades into the wall with a soft horizon.
  const gradient = context.createLinearGradient(0, 0, 0, stage.height);
  gradient.addColorStop(0, css(palette.ground));
  gradient.addColorStop(1, css(palette.surface));
  context.fillStyle = gradient;
  context.fillRect(0, 0, stage.width, stage.height);
  const random = createRandom(stage.seed);
  return { palette, context, seed: noiseSeed(random), random };
}

function ellipse(cx: number, cy: number, rx: number, ry: number): Path2D {
  const path = new Path2D();
  path.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  return path;
}

function pebble(
  stage: Stage,
  cx: number,
  base: number,
  rx: number,
  ry: number,
  color: number[],
  ground: number[],
  seed: readonly [number, number],
) {
  const path = ellipse(cx, base - ry, rx, ry);
  return clayForm(
    path,
    { x: cx - rx, y: base - ry * 2, width: rx * 2, height: ry * 2 },
    {
      ratio: stage.ratio,
      radius: Math.min(rx, ry) * 0.95,
      base: color as [number, number, number, number],
      bounce: ground as [number, number, number, number],
      seed,
    },
  );
}

export const clayDemo: MaterialDemo = {
  name: 'clay',
  title: 'Clay',
  lede: 'Matte forms with soft terminators, contact shadows that darken where the form meets the floor, warm light at thin edges, and motion with weight.',
  swatches: [
    {
      name: 'Forms on a backdrop',
      recipe: 'clayForm, drawContactShadow',
      render(stage) {
        const { palette, context, seed } = setup(stage);
        const floor = stage.height * 0.74;
        const items: Array<[number, number, number, keyof typeof palette]> = [
          [0.22, 70, 46, 'accent-1'],
          [0.48, 56, 64, 'accent-2'],
          [0.72, 44, 30, 'accent-3'],
          [0.86, 26, 22, 'surface'],
        ];
        for (const [u, rx] of items)
          drawContactShadow(context, stage.width * u, floor, rx, 0, palette.shadow);
        for (const [u, rx, ry, role] of items) {
          const form = pebble(
            stage,
            stage.width * u,
            floor + ry * 0.12,
            rx,
            ry,
            palette[role],
            palette.ground,
            seed,
          );
          context.drawImage(form.image, form.x, form.y, form.width, form.height);
        }
      },
    },
    {
      name: 'Matcap in a shader',
      recipe: 'clayGlsl: sbClayNormal, sbClayMatcap, sbClayContact',
      render(stage) {
        const palette = colors(stage, 'clay', clay, ROLES);
        return shader(
          stage,
          `${linkGlsl(clayGlsl)}
uniform float uRatio;
uniform vec3 uGround, uFloor, uShadow, uA, uB, uC;
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float scene(vec2 p, out int id) {
  float a = length((p - vec2(0.22, 0.42) * uResolution / uRatio) / vec2(1.0, 0.82)) - 64.0;
  float b = box(p - vec2(0.5, 0.36) * uResolution / uRatio, vec2(70.0, 44.0), 30.0);
  vec2 c0 = p - vec2(0.78, 0.34) * uResolution / uRatio;
  float c = length(vec2(c0.x, max(abs(c0.y) - 26.0, 0.0))) - 34.0;
  float d = min(a, min(b, c));
  id = d == a ? 0 : d == b ? 1 : 2;
  return d;
}
void main() {
  vec2 p = gl_FragCoord.xy / uRatio;
  vec2 size = uResolution / uRatio;
  vec3 color = mix(uFloor, uGround, smoothstep(0.0, 1.0, p.y / size.y));
  float shade = sbClayContact(p, vec2(0.22, 0.42) * size - vec2(0.0, 52.0), 64.0, 0.0);
  shade = max(shade, sbClayContact(p, vec2(0.5, 0.36) * size - vec2(0.0, 44.0), 70.0, 0.0));
  shade = max(shade, sbClayContact(p, vec2(0.78, 0.34) * size - vec2(0.0, 60.0), 34.0, 0.0));
  color = mix(color, uShadow, shade * 0.6);
  int id;
  float d = scene(p, id);
  vec2 e = vec2(9.0, 0.0);
  int skip;
  vec2 grad = vec2(scene(p + e.xy, skip) - scene(p - e.xy, skip), scene(p + e.yx, skip) - scene(p - e.yx, skip));
  grad = normalize(grad + 1e-6);
  vec3 base = id == 0 ? uA : id == 1 ? uB : uC;
  float radius = id == 1 ? 40.0 : id == 2 ? 33.0 : 56.0;
  vec3 n = sbClayNormal(d, grad, radius);
  vec3 lit = sbClayMatcap(n, sbClayThin(d, radius), base, uGround, vec3(-0.48, 0.62, 0.62), 0.6);
  float inside = 1.0 - smoothstep(-0.5, 0.5, d * uRatio) ;
  outColor = vec4(mix(color, lit, inside), 1.0);
}`,
          (program) => {
            program
              .set('uGround', rgb3(palette.ground))
              .set('uFloor', rgb3(palette.surface))
              .set('uShadow', rgb3(palette.shadow))
              .set('uA', rgb3(palette['accent-1']))
              .set('uB', rgb3(palette['accent-3']))
              .set('uC', rgb3(palette['accent-2']));
          },
        );
      },
    },
    {
      name: 'Drop and settle',
      recipe: 'dropAt, frames 0.05 s apart',
      render(stage) {
        const { palette, context, seed } = setup(stage);
        const floor = stage.height * 0.78;
        const rx = 34;
        const ry = 30;
        const form = pebble(stage, 0, ry * 2, rx, ry, palette['accent-1'], palette.ground, seed);
        const frames = 7;
        for (let index = 0; index < frames; index++) {
          const time = 0.24 + index * 0.06;
          const pose = dropAt(time, { height: 170 });
          const x = stage.width * (0.1 + (index / (frames - 1)) * 0.8);
          drawContactShadow(context, x, floor, rx * pose.scaleX, pose.lift, palette.shadow);
          const w = form.width * pose.scaleX;
          const h = form.height * pose.scaleY;
          context.drawImage(form.image, x - w / 2, floor - pose.lift - h + 2 * pose.scaleY, w, h);
        }
      },
    },
    {
      name: 'Contact shadow by lift',
      recipe: 'drawContactShadow at 0, 8, 24 and 60 px',
      render(stage) {
        const { palette, context, seed } = setup(stage);
        const floor = stage.height * 0.8;
        [0, 8, 24, 60].forEach((lift, index) => {
          const x = stage.width * (0.14 + index * 0.24);
          drawContactShadow(context, x, floor, 44, lift, palette.shadow);
          const form = pebble(
            stage,
            x,
            floor - lift + 4,
            44,
            36,
            palette['accent-2'],
            palette.ground,
            seed,
          );
          context.drawImage(form.image, form.x, form.y, form.width, form.height);
          context.fillStyle = css(palette.ink);
          context.font = '600 13px "Hanken Grotesk", sans-serif';
          context.fillText(`${lift} px`, x - 14, floor + 34);
        });
      },
    },
    {
      name: 'Warm thin edges',
      recipe: 'clayForm warmth 0 and 0.8',
      render(stage) {
        const { palette, context, seed } = setup(stage);
        [0, 0.8].forEach((warmth, index) => {
          const cx = stage.width * (0.28 + index * 0.44);
          const cy = stage.height * 0.5;
          const path = new Path2D();
          path.moveTo(cx - 120, cy + 30);
          path.bezierCurveTo(cx - 60, cy - 90, cx + 70, cy - 80, cx + 120, cy - 10);
          path.bezierCurveTo(cx + 60, cy + 20, cx - 40, cy + 70, cx - 120, cy + 30);
          drawContactShadow(context, cx, cy + 46, 110, 2, palette.shadow);
          const form = clayForm(
            path,
            { x: cx - 122, y: cy - 92, width: 244, height: 170 },
            {
              ratio: stage.ratio,
              radius: 26,
              base: palette['accent-1'],
              bounce: palette.ground,
              warmth,
              seed,
              light: CLAY_LIGHT,
            },
          );
          context.drawImage(form.image, form.x, form.y, form.width, form.height);
        });
      },
    },
    {
      name: 'Keys in CSS',
      recipe: '--sb-clay-lift-1 to 3, --sb-clay-settle-medium',
      render(stage) {
        setup(stage);
        for (let index = 1; index <= 3; index++) {
          const key = document.createElement('div');
          Object.assign(key.style, {
            position: 'absolute',
            insetBlockStart: '36%',
            insetInlineStart: `${10 + (index - 1) * 29}%`,
            inlineSize: '22%',
            blockSize: '26%',
            borderRadius: '22px',
            background: `var(--sb-clay-accent-${index})`,
            boxShadow: `var(--sb-clay-lift-${4 - index}), inset 0 2px 3px color-mix(in srgb, white 22%, transparent), inset 0 -6px 10px color-mix(in srgb, var(--sb-clay-shadow) 45%, transparent)`,
            transform: `translateY(${(index - 1) * 3}px)`,
            transition: 'transform var(--sb-clay-settle-medium-time) var(--sb-clay-settle-medium)',
          });
          stage.element.append(key);
        }
      },
    },
  ],
};
