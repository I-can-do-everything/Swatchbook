import { scratchContext } from '../../../shared/materials/field';
import {
  causticField,
  drawFluted,
  drawLens,
  stripeCoverage,
  surfaceWaves,
  wavesUniform,
} from '../../../shared/materials/glass';
import { causticGlsl, glassGlsl } from '../../../shared/materials/glass-glsl';
import { linkGlsl } from '../../../shared/materials/glsl';
import {
  castShadow,
  drawShadow,
  penumbraWidth,
  WINDOW_LIGHT,
} from '../../../shared/materials/shadow';
import { glass } from '../../../shared/materials/tokens';
import type { Rgba } from '../../../shared/runtime/color';
import { createRandom } from '../../../shared/runtime/random';
import { canvas2d, colors, css, type MaterialDemo, rgb3, type Stage, shader } from './kit';

const ROLES = [
  'ground',
  'surface',
  'ink',
  'line',
  'shadow',
  'light',
  'accent-1',
  'accent-2',
] as const;
type Palette = Record<(typeof ROLES)[number], Rgba>;

/** A context the size of the stage at device pixels, scaled to CSS pixels, for a scene. */
function sceneContext(stage: Stage) {
  const context = scratchContext(stage.width * stage.ratio, stage.height * stage.ratio);
  context.setTransform(stage.ratio, 0, 0, stage.ratio, 0, 0);
  return context;
}

/**
 * Sunlight on a surface of color `base`: the light multiplies what the surface reflects. On a
 * dark surface little comes back, so the lamp color is added a little as well, or a lit patch
 * on dark stock would barely show.
 */
function sunlit(base: Rgba, light: Rgba, amount: number, dark: boolean): Rgba {
  return [0, 1, 2]
    .map((channel) => {
      const b = base[channel] ?? 0;
      const l = light[channel] ?? 0;
      const lit = dark ? b + l * 0.24 : b + (l * 1.02 - b) * 0.85;
      const shade = dark ? b : b * 0.88;
      return shade + (lit - shade) * amount;
    })
    .concat(1) as Rgba;
}

/** A still life to look at through glass: a vase, a stem and a lit patch on the wall. */
function stillLife(context: CanvasRenderingContext2D, stage: Stage, palette: Palette) {
  const w = stage.width;
  const h = stage.height;
  context.fillStyle = css(palette.ground);
  context.fillRect(0, 0, w, h);
  context.fillStyle = css(palette.surface);
  context.fillRect(0, h * 0.72, w, h * 0.28);
  context.fillStyle = css(palette.light, 0.7);
  context.fillRect(w * 0.6, h * 0.1, w * 0.26, h * 0.5);
  context.strokeStyle = css(palette['accent-1']);
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(w * 0.4, h * 0.5);
  context.bezierCurveTo(w * 0.38, h * 0.3, w * 0.46, h * 0.2, w * 0.5, h * 0.1);
  context.stroke();
  context.fillStyle = css(palette['accent-1']);
  context.beginPath();
  context.ellipse(w * 0.47, h * 0.24, 26, 10, -0.6, 0, Math.PI * 2);
  context.ellipse(w * 0.36, h * 0.34, 22, 8, 0.5, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = css(palette['accent-2']);
  context.beginPath();
  context.moveTo(w * 0.34, h * 0.74);
  context.bezierCurveTo(w * 0.28, h * 0.56, w * 0.36, h * 0.5, w * 0.37, h * 0.46);
  context.lineTo(w * 0.43, h * 0.46);
  context.bezierCurveTo(w * 0.44, h * 0.5, w * 0.52, h * 0.56, w * 0.46, h * 0.74);
  context.closePath();
  context.fill();
  context.fillStyle = css(palette.ink);
  context.fillRect(w * 0.7, h * 0.62, w * 0.12, h * 0.12);
}

export const glassDemo: MaterialDemo = {
  name: 'glass',
  title: 'Glass and light',
  lede: 'Glass shown by what it does to light: reeded panes that break a scene into mirrored bands, a lens that bends harder at its rim, shadows that soften with distance from what casts them, and caustics where rippled glass gathers sunlight into lines. The dark theme is a room at night under a warm lamp.',
  swatches: [
    {
      name: 'Reeded glass',
      recipe: 'drawFluted, ribSource, ribShade',
      render(stage) {
        const palette = colors(stage, 'glass', glass, ROLES) as Palette;
        const context = canvas2d(stage);
        const scene = sceneContext(stage);
        stillLife(scene, stage, palette);
        context.drawImage(scene.canvas, 0, 0, stage.width, stage.height);
        // The pane covers the right of the scene, so the same objects show bare and through it.
        const left = Math.round(stage.width * 0.42);
        const panel = scratchContext(
          (stage.width - left) * stage.ratio,
          stage.height * stage.ratio,
        );
        panel.drawImage(scene.canvas, -left * stage.ratio, 0);
        drawFluted(context, panel.canvas, left, 0, {
          ratio: stage.ratio,
          pitch: 18,
          magnification: -0.6,
          shading: 0.4,
        });
        // Pressed glass is never quite clear: a faint veil of the room's light over the pane.
        context.fillStyle = css(palette.surface, 0.08);
        context.fillRect(left, 0, stage.width - left, stage.height);
        // The pane's cut edge: a bright line where it catches the light and a dark one beside it.
        context.fillStyle = css(palette.light, 0.9);
        context.fillRect(left, 0, 1.5, stage.height);
        context.fillStyle = css(palette.shadow);
        context.fillRect(left + 1.5, 0, 1.5, stage.height);
      },
    },
    {
      name: 'Lens',
      recipe: 'drawLens, lensSource, castShadow',
      render(stage) {
        const palette = colors(stage, 'glass', glass, ROLES) as Palette;
        const dark = palette.ground[0] < 0.3;
        const context = canvas2d(stage);
        const scene = sceneContext(stage);
        const w = stage.width;
        const h = stage.height;
        scene.fillStyle = css(palette.surface);
        scene.fillRect(0, 0, w, h);
        scene.fillStyle = css(palette.ink);
        scene.font = '11px "Hanken Grotesk", sans-serif';
        const words =
          'glass bends light toward the thick part so what lies under a lens is drawn larger and the lines curve away near its rim '.split(
            ' ',
          );
        const random = createRandom(stage.seed);
        for (let line = 0; line < 22; line++) {
          let x = 24;
          while (x < w - 60) {
            const word = random.pick(words);
            scene.fillText(word, x, 22 + line * 15);
            x += scene.measureText(word).width + 4;
          }
        }
        context.drawImage(scene.canvas, 0, 0, w, h);
        const cx = w * 0.5;
        const cy = h * 0.46;
        const radius = h * 0.3;
        const lift = 30;
        // The lens's shadow: a ring where the rim blocks light, and the sun gathered to a spot
        // inside it, because a lens is a shadow that focuses.
        const shadowAt = { x: cx + lift * 0.55, y: cy + lift * 0.85 };
        const ring = new Path2D();
        ring.arc(shadowAt.x, shadowAt.y, radius * 1.02, 0, Math.PI * 2);
        drawShadow(context, ring, castShadow(lift, WINDOW_LIGHT).slice(0, 2), palette.shadow);
        context.save();
        context.globalCompositeOperation = dark ? 'lighter' : 'screen';
        const spot = context.createRadialGradient(
          shadowAt.x,
          shadowAt.y,
          0,
          shadowAt.x,
          shadowAt.y,
          radius * 0.9,
        );
        spot.addColorStop(0, css(palette.light, 1));
        spot.addColorStop(0.15, css(palette.light, 0.6));
        spot.addColorStop(1, css(palette.light, 0));
        context.fillStyle = spot;
        context.beginPath();
        context.arc(shadowAt.x, shadowAt.y, radius, 0, Math.PI * 2);
        context.fill();
        context.restore();
        const under = sceneContext(stage);
        under.drawImage(context.canvas, 0, 0, w, h);
        drawLens(context, under.canvas, cx, cy, radius, stage.ratio, 1.9);
        context.lineWidth = 2;
        context.strokeStyle = css(palette.line);
        context.beginPath();
        context.arc(cx, cy, radius, 0, Math.PI * 2);
        context.stroke();
        context.lineWidth = 2;
        context.strokeStyle = css(palette.light, 0.9);
        context.beginPath();
        context.arc(cx, cy, radius - 3, Math.PI * 1.05, Math.PI * 1.45);
        context.stroke();
      },
    },
    {
      name: 'Light through blinds',
      recipe: 'stripeCoverage, penumbraWidth',
      render(stage) {
        const palette = colors(stage, 'glass', glass, ROLES) as Palette;
        const dark = palette.ground[0] < 0.3;
        const context = canvas2d(stage);
        const w = Math.ceil(stage.width * stage.ratio);
        const h = Math.ceil(stage.height * stage.ratio);
        const image = context.createImageData(w, h);
        // The sun comes through a window at the upper left and falls slanted across the wall.
        // The wall runs away from the window, so further right the slats are further from
        // where their shadow lands and the penumbra widens until the bars blur into a wash.
        for (let py = 0; py < h; py++) {
          for (let px = 0; px < w; px++) {
            const x = (px + 0.5) / stage.ratio;
            const y = (py + 0.5) / stage.ratio;
            const along = x - stage.width * 0.08;
            const gap = 20 + Math.max(0, along) * 1.6;
            const blur = penumbraWidth(gap, WINDOW_LIGHT);
            const skewed = y - along * 0.42;
            const top = stage.height * 0.12;
            const bottom = stage.height * 0.62;
            const frame =
              stripeCoverage(skewed - top, 1e6, (bottom - top) / 1e6, blur) *
              Math.min(1, Math.max(0, (along + blur / 2) / Math.max(blur, 0.5))) *
              Math.min(1, Math.max(0, (stage.width * 0.86 - x) / Math.max(blur * 2, 1)));
            const light = stripeCoverage(skewed - top, 18, 0.62, blur) * frame;
            const [r, g, b] = sunlit(palette.ground, palette.light, light, dark);
            const offset = (py * w + px) * 4;
            image.data[offset] = r * 255;
            image.data[offset + 1] = g * 255;
            image.data[offset + 2] = b * 255;
            image.data[offset + 3] = 255;
          }
        }
        context.putImageData(image, 0, 0);
      },
    },
    {
      name: 'Caustics',
      recipe: 'causticField, surfaceWaves, castShadow',
      render(stage) {
        const palette = colors(stage, 'glass', glass, ROLES) as Palette;
        const dark = palette.ground[0] < 0.3;
        const context = canvas2d(stage);
        const random = createRandom(stage.seed);
        const waves = surfaceWaves(random, 8, 44);
        const field = causticField(stage.width, stage.height, stage.ratio, waves, {
          depth: 30,
          time: stage.time ?? 0,
        });
        // A rippled glass dish lies in the sun: its shadow on the table is not dark but full
        // of light it has gathered into lines.
        const cx = stage.width * 0.5;
        const cy = stage.height * 0.52;
        const rx = stage.width * 0.36;
        const ry = stage.height * 0.36;
        const image = context.createImageData(field.width, field.height);
        for (let py = 0; py < field.height; py++) {
          for (let px = 0; px < field.width; px++) {
            const x = (px + 0.5) / stage.ratio;
            const y = (py + 0.5) / stage.ratio;
            const inside = Math.hypot((x - cx) / rx, (y - cy) / ry);
            const glassShare = Math.min(1, Math.max(0, (1 - inside) * 14));
            const index = py * field.width + px;
            const caustic = field.data[index] ?? 0;
            // Under the glass the light is what the ripples sent there, a little of it lost.
            const through = Math.min(3, caustic) * 0.55;
            const outside = sunlit(palette.ground, palette.light, 1, dark);
            // In the shade of the dish the table takes a little of the glass's own tint.
            const shade = sunlit(palette.ground, palette.light, 0, dark).map((value, channel) =>
              channel === 3
                ? 1
                : value * 0.86 * (1 - 0.18 + 0.18 * (palette['accent-1'][channel] ?? 0) * 1.6),
            ) as Rgba;
            const base = [0, 1, 2].map(
              (channel) =>
                (outside[channel] ?? 0) * (1 - glassShare) + (shade[channel] ?? 0) * glassShare,
            );
            const extra = glassShare * through * (dark ? 0.5 : 0.45);
            const offset = index * 4;
            image.data[offset] =
              Math.min(1, (base[0] ?? 0) + extra * (palette.light[0] ?? 0)) * 255;
            image.data[offset + 1] =
              Math.min(1, (base[1] ?? 0) + extra * (palette.light[1] ?? 0)) * 255;
            image.data[offset + 2] =
              Math.min(1, (base[2] ?? 0) + extra * (palette.light[2] ?? 0)) * 255;
            image.data[offset + 3] = 255;
          }
        }
        context.putImageData(image, 0, 0);
        // The dish's rim casts a real, soft shadow at its edge.
        context.strokeStyle = css(palette.shadow, (palette.shadow[3] ?? 1) * 0.6);
        context.lineWidth = 3;
        context.beginPath();
        context.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        context.stroke();
      },
    },
    {
      name: 'Reeds and a lens in a shader',
      recipe: 'glassGlsl: sbRibSource, sbRibShade, sbLensSource, sbStripes',
      render(stage) {
        const palette = colors(stage, 'glass', glass, ROLES) as Palette;
        return shader(
          stage,
          `${linkGlsl(glassGlsl)}
uniform float uRatio, uTime;
uniform vec3 uGround, uSurface, uInk, uLight, uTeal, uAmber;
vec3 scene(vec2 p, vec2 size) {
  vec3 color = mix(uGround, uSurface, step(size.y * 0.7, p.y));
  float slats = sbStripes(p.y - p.x * 0.3, 16.0, 0.6, 1.0 + p.x * 0.05);
  float pane = step(size.x * 0.5, p.x) * step(p.y, size.y * 0.66) * step(size.y * 0.1, p.y);
  color = mix(color, mix(color, uLight, 0.65), slats * pane);
  float ball = length(p - vec2(size.x * (0.27 + 0.03 * sin(uTime * 0.5)), size.y * 0.5)) - size.y * 0.07;
  float dots = length(mod(p, 12.0) - 6.0) - 1.6;
  color = mix(color, uInk, (1.0 - smoothstep(-0.7, 0.7, dots)) * 0.35 * step(p.x, size.x * 0.5));
  color = mix(color, uTeal, 1.0 - smoothstep(-0.7, 0.7, ball));
  float bar = max(abs(p.x - size.x * 0.68) - 8.0, abs(p.y - size.y * 0.5) - size.y * 0.3);
  color = mix(color, uAmber, 1.0 - smoothstep(-0.7, 0.7, bar));
  return color;
}
void main() {
  vec2 p = gl_FragCoord.xy / uRatio;
  vec2 size = uResolution / uRatio;
  p.y = size.y - p.y;
  vec3 color;
  if (p.x < size.x * 0.5) {
    vec2 c = vec2(size.x * 0.27, size.y * 0.5);
    float r = size.y * 0.3;
    color = scene(sbLensSource(p, c, r, 1.8), size);
    float rim = abs(length(p - c) - r);
    color = mix(color, uInk, (1.0 - smoothstep(0.5, 1.5, rim)) * 0.6);
  } else {
    color = scene(vec2(sbRibSource(p.x, 14.0, -0.45), p.y), size);
    float shade = sbRibShade(p.x, 14.0, -1.0) * 0.32;
    color = shade > 0.0 ? mix(color, vec3(1.0), shade) : mix(color, vec3(0.0), -shade);
  }
  outColor = vec4(color, 1.0);
}`,
          (program, time) => {
            program
              .set('uTime', time)
              .set('uGround', rgb3(palette.ground))
              .set('uSurface', rgb3(palette.surface))
              .set('uInk', rgb3(palette.ink))
              .set('uLight', rgb3(palette.light))
              .set('uTeal', rgb3(palette['accent-1']))
              .set('uAmber', rgb3(palette['accent-2']));
          },
        );
      },
    },
    {
      name: 'Caustics in a shader',
      recipe: 'causticGlsl: sbCaustic, wavesUniform',
      render(stage) {
        const palette = colors(stage, 'glass', glass, ROLES) as Palette;
        const dark = palette.ground[0] < 0.3;
        const waves = surfaceWaves(createRandom(stage.seed), 7, 70);
        return shader(
          stage,
          `#define SB_WAVES 7
uniform vec4 uWaves[SB_WAVES];
${linkGlsl(causticGlsl)}
uniform float uRatio, uDark;
uniform vec3 uSurface, uLight, uTeal;
void main() {
  vec2 p = gl_FragCoord.xy / uRatio;
  vec2 size = uResolution / uRatio;
  p.y = size.y - p.y;
  // The floor of a pool: teal tile, lit through moving water.
  vec3 tile = mix(uSurface, uTeal, 0.45);
  float light = sbCaustic(p, 30.0);
  // The floor is lit by the average; the caustic lines are what is gathered above it.
  float gathered = max(light - 1.0, 0.0);
  vec3 lit = uDark > 0.5 ? tile * 0.5 + uLight * 0.05 * gathered : tile * 0.72 + uLight * 0.06 * gathered;
  float grout = max(step(fract(p.x / 48.0), 0.03), step(fract(p.y / 48.0), 0.03));
  lit *= 1.0 - grout * 0.12;
  outColor = vec4(min(lit, vec3(1.0)), 1.0);
}`,
          (program, time) => {
            program
              .set('uWaves', wavesUniform(waves, time))
              .set('uDark', dark ? 1 : 0)
              .set('uSurface', rgb3(palette.surface))
              .set('uLight', rgb3(palette.light))
              .set('uTeal', rgb3(palette['accent-1']));
          },
        );
      },
    },
  ],
};
