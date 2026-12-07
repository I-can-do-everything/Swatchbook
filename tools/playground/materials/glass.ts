import { createGlSurface } from '../../../shared/gl/surface';
import { createGlTarget } from '../../../shared/gl/target';
import { scratchContext } from '../../../shared/materials/field';
import {
  causticField,
  drawFluted,
  drawLens,
  rollOff,
  stripeCoverage,
  sunlit,
  surfaceWaves,
  waveSlope,
  wavesUniform,
} from '../../../shared/materials/glass';
import {
  causticFragment,
  causticVertex,
  glassGlsl,
  wavesGlsl,
} from '../../../shared/materials/glass-glsl';
import { linkGlsl, noiseGlsl } from '../../../shared/materials/glsl';
import { fbm, noiseSeed } from '../../../shared/materials/noise';
import {
  castShadow,
  drawShadow,
  penumbraWidth,
  WINDOW_LIGHT,
} from '../../../shared/materials/shadow';
import { glass } from '../../../shared/materials/tokens';
import { isDarkGround, type Rgba } from '../../../shared/runtime/color';
import { createRandom } from '../../../shared/runtime/random';
import { animate, canvas2d, colors, css, type MaterialDemo, rgb3, type Stage, shader } from './kit';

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

const LENS_TEXT =
  'A reading glass is thicker at its center than at its rim. Light passing through it bends toward the thick part, so the eye traces each ray back to a larger letter than the one on the page. The bend is strongest near the rim, where the two faces of the glass meet at the steepest angle, which is why lines of type curve outward at the edge of a lens while the words in the middle only grow. Hold the glass close to the page and the letters shrink back toward their real size; lift it and they swell, until past the focal length they turn upside down. A lens also gathers light. Its shadow on the table is not dark at the middle but bright, because the sunlight that fell on the whole glass has been drawn together into one small spot.';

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
        const dark = isDarkGround(palette.ground);
        const context = canvas2d(stage);
        const scene = sceneContext(stage);
        const w = stage.width;
        const h = stage.height;
        scene.fillStyle = css(palette.surface);
        scene.fillRect(0, 0, w, h);
        scene.fillStyle = css(palette.ink);
        scene.font = '600 15px "Hanken Grotesk", sans-serif';
        scene.fillText('How a reading glass works', 24, 34);
        scene.font = '12.5px "Hanken Grotesk", sans-serif';
        let line = 0;
        let text = '';
        const set = (row: string) => {
          scene.fillText(row, 24, 60 + line * 18.5);
          line++;
        };
        for (const word of LENS_TEXT.split(' ')) {
          const next = text ? `${text} ${word}` : word;
          if (scene.measureText(next).width > w - 48 && text) {
            set(text);
            text = word;
          } else {
            text = next;
          }
        }
        set(text);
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
        const dark = isDarkGround(palette.ground);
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
            const along = x - stage.width * 0.06;
            const gap = 16 + Math.max(0, along) * 0.9;
            const blur = penumbraWidth(gap, WINDOW_LIGHT);
            const skewed = y - along * 0.32;
            const top = stage.height * 0.08;
            const bottom = stage.height * 0.74;
            const frame =
              stripeCoverage(skewed - top, 1e6, (bottom - top) / 1e6, blur) *
              Math.min(1, Math.max(0, (along + blur / 2) / Math.max(blur, 0.5))) *
              Math.min(1, Math.max(0, (stage.width * 0.94 - x) / Math.max(blur * 2, 1)));
            const sun = stripeCoverage(skewed - top, 24, 0.6, blur) * frame;
            // By day the sky lights the whole wall as well, so the shade stays pale plaster and
            // the sun is the warm bars on it. At night the lamp is the only light.
            const light = dark ? sun : 0.4 + 0.6 * sun;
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
      recipe: 'causticField, surfaceWaves, waveSlope, sunlit, rollOff',
      render(stage) {
        const palette = colors(stage, 'glass', glass, ROLES) as Palette;
        const dark = isDarkGround(palette.ground);
        const context = canvas2d(stage);
        const random = createRandom(stage.seed);
        const waves = surfaceWaves(random, 12, 96);
        const time = stage.time ?? 0;
        // Sun on a few inches of clear water over pale sand: the rays the ripples fold together
        // draw the net, and the sand is seen through the same ripples, so its grain wobbles too.
        const field = causticField(stage.width, stage.height, stage.ratio, waves, {
          depth: 88,
          time,
        });
        const grain = noiseSeed(random.fork());
        const sand = [0, 1, 2].map((channel) => {
          const pale = dark ? (palette.ground[channel] ?? 0) : (palette.surface[channel] ?? 0);
          const tint = palette['accent-2'][channel] ?? 0;
          return pale + (tint - pale) * (dark ? 0.1 : 0.2);
        });
        const image = context.createImageData(field.width, field.height);
        for (let py = 0; py < field.height; py++) {
          for (let px = 0; px < field.width; px++) {
            const x = (px + 0.5) / stage.ratio;
            const y = (py + 0.5) / stage.ratio;
            const [sx, sy] = waveSlope(waves, x, y, time);
            const seenX = x + sx * 12;
            const seenY = y + sy * 12;
            // Sand ripples a hand apart, and grain at the scale of a few pixels.
            const ripple = Math.sin(
              (seenX * 0.35 + seenY) * 0.09 + fbm(seenX / 60, seenY / 60, grain, 2) * 7,
            );
            const tone = 0.93 + 0.1 * fbm(seenX / 1.3, seenY / 1.3, grain, 2) + 0.035 * ripple;
            const base = sand.map((value) => value * tone).concat(1) as Rgba;
            const index = py * field.width + px;
            const gathered = field.data[index] ?? 0;
            // At night the lamp's light lands on the sand: only light gathered well past calm water
            // draws a line, and its strength rolls off below 2.1 times the light between lines
            // before it multiplies the sand's own color, so the brightest knot is lit sand, still
            // warm and well short of white, not gold drawn over it.
            const strength = rollOff(1 + 2 * Math.max(0, gathered - 1.8) ** 1.4, 1.5, 2.1);
            const color = dark
              ? base.map(
                  (value, channel) =>
                    value * (1 + (strength - 1) * (0.4 + 0.6 * (palette.light[channel] ?? 0))),
                )
              : sunlit(base, palette.light, 0.2 + 0.42 * gathered);
            const offset = index * 4;
            image.data[offset] = (color[0] ?? 0) * 255;
            image.data[offset + 1] = (color[1] ?? 0) * 255;
            image.data[offset + 2] = (color[2] ?? 0) * 255;
            image.data[offset + 3] = 255;
          }
        }
        context.putImageData(image, 0, 0);
        return undefined;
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
  float slats = sbStripes(p.y, 42.0, 0.55, 4.0 + max(p.x - size.x * 0.5, 0.0) * 0.06);
  float pane = step(size.x * 0.5, p.x) * step(p.y, size.y * 0.66) * step(size.y * 0.1, p.y);
  color = mix(color, mix(color, uLight, 0.5), slats * pane);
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
      recipe: 'causticVertex, causticFragment, wavesGlsl, sbSunlit',
      render(stage) {
        const palette = colors(stage, 'glass', glass, ROLES) as Palette;
        const dark = isDarkGround(palette.ground);
        const waves = surfaceWaves(createRandom(stage.seed), 12, 120);
        const surface = createGlSurface(stage.element, { releaseWhenHidden: false });
        if (!surface) return undefined;
        // The light gathers at half resolution, in half floats, since a line holds many times
        // the light of calm water.
        const light = createGlTarget(surface, { scale: 0.5, float: true });
        const cast = surface.program(
          causticFragment,
          causticVertex('vec2 sbSurfaceSlope(vec2 p) { return sbWaveSlope(p); }', waves.length),
        );
        const floor = surface.program(`#define SB_WAVES ${waves.length}
uniform vec4 uWaves[SB_WAVES];
${linkGlsl(noiseGlsl, wavesGlsl, glassGlsl)}
uniform sampler2D uLight;
uniform float uRatio, uDark;
uniform vec3 uTile, uWater, uSun;
void main() {
  vec2 p = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uRatio;
  // The tiles are seen through the same ripples that bend the light, so the grout wobbles.
  vec2 seen = p + sbWaveSlope(p) * 16.0;
  vec2 cell = seen / 56.0;
  vec2 f = abs(fract(cell) - 0.5);
  float edge = max(f.x, f.y);
  float grout = smoothstep(0.462, 0.478, edge);
  // Glazed tiles are never quite one color: each is a shade lighter or darker than the next.
  float shade = sbHash(ivec2(floor(cell)));
  vec3 base = mix(uTile * (0.97 + 0.05 * shade), uWater, 0.5 + 0.3 * grout);
  // The sun is a disc, not a point, so the lines are softened a little, as the depth asks.
  vec2 texel = 1.0 / vec2(textureSize(uLight, 0));
  float gathered = texture(uLight, vUv).r * 3.2;
  gathered += (texture(uLight, vUv + texel * vec2(1.1, 0.4)).r + texture(uLight, vUv - texel * vec2(1.1, 0.4)).r + texture(uLight, vUv + texel * vec2(-0.4, 1.1)).r + texture(uLight, vUv - texel * vec2(-0.4, 1.1)).r) * 1.2;
  outColor = vec4(sbSunlit(base, uSun, uDark > 0.5 ? 0.3 * gathered : 0.15 + 0.4 * gathered, uDark), 1.0);
}`);
        const mix3 = (a: Rgba, b: Rgba, t: number) =>
          [0, 1, 2].map(
            (channel) => (a[channel] ?? 0) + ((b[channel] ?? 0) - (a[channel] ?? 0)) * t,
          );
        const tile = dark ? mix3(palette.ground, palette['accent-1'], 0.22) : rgb3(palette.surface);
        const water = dark
          ? mix3(palette.ground, palette['accent-1'], 0.32)
          : mix3(palette.surface, palette['accent-1'], 0.7);
        const stop = animate(stage, (time) => {
          const margin = 70;
          const density = stage.ratio * 0.5;
          const cell = 2.5 / density;
          const across = Math.ceil((stage.width + margin * 2) / cell);
          const down = Math.ceil((stage.height + margin * 2) / cell);
          const uniforms = wavesUniform(waves, time);
          cast
            .set('uWaves', uniforms)
            .set('uGrid', [across, down, cell, cell])
            .set('uArea', [-margin, -margin, stage.width, stage.height])
            .set('uDepth', 110)
            .set('uDensity', density);
          surface.draw(cast, light, across * down * 6, true);
          floor
            .set('uWaves', uniforms)
            .set('uRatio', stage.ratio)
            .set('uDark', dark ? 1 : 0)
            .set('uTile', tile)
            .set('uWater', water)
            .set('uSun', rgb3(palette.light))
            .texture('uLight', light);
          surface.draw(floor);
        });
        return () => {
          stop();
          surface.destroy();
        };
      },
    },
  ],
};
