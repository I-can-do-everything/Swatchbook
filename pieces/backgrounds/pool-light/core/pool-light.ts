import { createGlSurface, type GlProgram } from '../../../../shared/gl/surface';
import { createGlTarget } from '../../../../shared/gl/target';
import { surfaceWaves, wavesUniform } from '../../../../shared/materials/glass';
import { causticFragment, causticVertex, wavesGlsl } from '../../../../shared/materials/glass-glsl';
import { linkGlsl, noiseGlsl } from '../../../../shared/materials/glsl';
import { noiseSeed } from '../../../../shared/materials/noise';
import { type Rgba, readColors } from '../../../../shared/runtime/color';
import { createLoop } from '../../../../shared/runtime/loop';
import {
  claimRoot,
  type OptionsInput,
  type PieceInstance,
  withDefaults,
} from '../../../../shared/runtime/options';
import { trackPointer } from '../../../../shared/runtime/pointer';
import { createRandom } from '../../../../shared/runtime/random';
import { pixelRatio } from '../../../../shared/runtime/resize';
import { onThemeChange } from '../../../../shared/runtime/theme';
import { nextFrame } from '../../../../shared/runtime/ticker';

export type PoolLightFloor = 'tile' | 'stone' | 'sand';

export interface PoolLightOptions {
  /** Seed for every random choice: the same seed always draws the same picture. */
  seed: number;
  /** A fixed time in seconds. When set, the piece draws that frame and does not animate. */
  time: number | undefined;
  paused: boolean;
  speed: number;
  intensity: number;
  /** What the floor under the water is made of. */
  floor: PoolLightFloor;
}

export const defaults: PoolLightOptions = {
  seed: 1,
  time: undefined,
  paused: false,
  speed: 1,
  intensity: 0.6,
  floor: 'tile',
};

const COLORS = [
  'var(--sb-pool-light-floor)',
  'var(--sb-pool-light-water)',
  'var(--sb-pool-light-sun)',
];
const FLOORS: PoolLightFloor[] = ['tile', 'stone', 'sand'];
const WAVES = 12;
const DROPS = 8;
// How far, in CSS pixels, the light travels from the surface to the floor per unit of slope.
const DEPTH = 134;

/*
 * The surface: the seeded waves plus the rings the pointer drops, which travel outward as a
 * short train of waves, spread and fade. uDrops holds x, y, the time a drop fell and its strength.
 */
const SLOPE = `uniform vec4 uDrops[${DROPS}];
uniform float uTime;
vec2 sbSurfaceSlope(vec2 p) {
vec2 s = sbWaveSlope(p);
for (int i = 0; i < ${DROPS}; i++) {
vec4 d = uDrops[i];
float age = uTime - d.z;
if (d.w <= 0.0 || age < 0.0 || age > 4.0) continue;
vec2 to = p - d.xy;
float r = length(to) + 1e-3;
float x = r - 150.0 * age;
s += to / (r + 24.0) * d.w * cos(x * 0.085) * exp(-x * x / 3600.0 - age * 0.7) / sqrt(1.0 + r / 60.0);
}
return s;
}`;

/*
 * The floor seen through the water, lit by the light the cast pass gathered. The floor is read
 * where the ripples bend the view of it, so grout and grain wobble with the light. The sun's disc
 * softens the lines a little, and at their sharpest the red falls short of the blue by a fraction
 * of a pixel along the slope, which is all the dispersion water shows.
 */
const COMPOSITE = `#define SB_WAVES ${WAVES}
uniform vec4 uWaves[SB_WAVES];
${linkGlsl(noiseGlsl, wavesGlsl)}${SLOPE}
uniform sampler2D uLight;
uniform vec3 uFloor, uWater, uSun;
uniform vec2 uSeed;
uniform float uRatio, uDark, uIntensity, uKind;
float joint(vec2 cell, float width) {
vec2 f = abs(fract(cell) - 0.5);
vec2 w = fwidth(cell);
return max(smoothstep(0.5 - width - w.x, 0.5 - width, f.x), smoothstep(0.5 - width - w.y, 0.5 - width, f.y));
}
vec3 ground(vec2 p) {
float mottle = sbFbm(p / 90.0, uSeed, 3);
if (uKind < 0.5) {
vec2 cell = p / 62.0;
float tone = sbHash(ivec2(floor(cell)) + ivec2(uSeed));
vec3 tile = uFloor * (0.95 + 0.06 * tone + 0.05 * mottle);
// Grout reads by its darkness, so at night, when the whole floor is dim, it is cut deeper.
return mix(tile, uFloor * (uDark > 0.5 ? 0.7 : 0.9), joint(cell, 0.02));
}
if (uKind < 1.5) {
vec2 cell = p / vec2(236.0, 148.0);
cell.x += 0.5 * step(1.0, mod(floor(cell.y), 2.0));
float vein = sbFbm(p / 48.0 + sbHash(ivec2(floor(cell)) + ivec2(uSeed)) * 40.0, uSeed + 5.0, 4);
vec3 stone = uFloor * vec3(1.0, 0.97, 0.92) * (0.84 + 0.26 * vein - 0.05 * step(0.94, sbNoise(p / 1.6, uSeed + 17.0)));
return mix(stone, uFloor * (uDark > 0.5 ? 0.6 : 0.86), joint(cell, 0.005));
}
float ripple = sin(dot(p, vec2(0.035, 0.1)) + mottle * 9.0);
return uFloor * vec3(1.0, 0.93, 0.8) * (0.86 + 0.16 * sbNoise(p / 1.3, uSeed) + 0.08 * ripple);
}
float gathered(vec2 uv, vec2 texel) {
float sum = texture(uLight, uv).r * 0.4;
sum += texture(uLight, uv + texel * vec2(1.4, 0.5)).r * 0.15;
sum += texture(uLight, uv - texel * vec2(1.4, 0.5)).r * 0.15;
sum += texture(uLight, uv + texel * vec2(-0.5, 1.4)).r * 0.15;
sum += texture(uLight, uv - texel * vec2(-0.5, 1.4)).r * 0.15;
return sum * 8.0;
}
void main() {
vec2 size = uResolution / uRatio;
vec2 p = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uRatio;
vec2 slope = sbSurfaceSlope(p);
vec2 centered = (vUv - 0.5) * size / max(size.x, size.y);
float edge = smoothstep(0.2, 0.75, length(centered) * 1.3);
// The water tints the floor, and a little more toward the edges, where the view runs deeper.
vec3 base = ground(p + slope * 16.0) * pow(uWater, vec3(1.0 + 0.45 * edge));
vec2 texel = 1.0 / vec2(textureSize(uLight, 0));
float soft = gathered(vUv, texel);
vec2 shift = vec2(slope.x, -slope.y) * ${DEPTH}.0 * 0.018 / size;
float sharp = texture(uLight, vUv).r * 8.0;
vec3 light = vec3(texture(uLight, vUv - shift).r * 8.0 - sharp, 0.0, texture(uLight, vUv + shift).r * 8.0 - sharp) * 0.5 + soft;
light = mix(vec3(1.0), light, uIntensity * 0.8 + 0.2);
float fall = 1.0 - 0.15 * edge;
float ambient = uDark > 0.5 ? 0.45 : 0.56;
vec3 lit = (base * (ambient + (1.0 - ambient) * light) + uSun * max(light - 1.0, 0.0) * (uDark > 0.5 ? 0.17 : 0.06)) * fall;
vec3 color = mix(lit, 1.0 - 0.22 * exp((0.78 - lit) / 0.22), step(0.78, lit));
outColor = vec4(color, 1.0);
}`;

export function mount(
  element: HTMLElement,
  input: OptionsInput<PoolLightOptions> = {},
): PieceInstance<PoolLightOptions> {
  let options = withDefaults(defaults, input);
  const releaseRoot = claimRoot(element, 'sb-pool-light');
  const pointer = trackPointer(element);
  let colors: Rgba[] = readColors(element, COLORS);
  let waves = surfaceWaves(createRandom(options.seed), WAVES, 165, 0.42);
  let seed = noiseSeed(createRandom(options.seed));
  // Ring buffer of drops: x, y, the animation time it fell, strength.
  const drops = new Float32Array(DROPS * 4);
  let nextDrop = 0;
  let last: { x: number; y: number } | undefined;
  let quality = 1;

  // Without WebGL2 the piece keeps its CSS background, the floor and the water, as the fallback.
  const surface = createGlSurface(element, {
    onRestore: () => loop.invalidate(),
    onResize: () => loop.invalidate(),
  });
  // The light gathers at half resolution, in half floats where the device has them.
  const target = surface && createGlTarget(surface, { scale: 0.5, float: true });
  /*
   * The first frame waits three frames, under the water's CSS color, and the programs are built
   * then. A piece that is mounted and removed at once, as React's strict mode and quick route
   * changes do, so never compiles its shaders, which is the slowest part of starting.
   */
  let warmup = 3;
  let stopWarmup: (() => void) | undefined;
  let cast: GlProgram | undefined;
  let composite: GlProgram | undefined;

  function reseed(): void {
    waves = surfaceWaves(createRandom(options.seed), WAVES, 165, 0.42);
    seed = noiseSeed(createRandom(options.seed));
  }

  function drop(x: number, y: number, time: number, strength: number): void {
    drops.set([x, y, time, strength], nextDrop * 4);
    nextDrop = (nextDrop + 1) % DROPS;
  }

  const loop = createLoop(element, {
    time: options.time,
    paused: options.paused,
    speed: options.speed,
    stillTime: 3.5,
    quality: {
      onChange: (next) => {
        quality = next;
        surface?.setScale(next);
      },
    },
    render(frame) {
      if (!surface || !target) return;
      if (warmup > 0) {
        stopWarmup ??= nextFrame(() => {
          stopWarmup = undefined;
          warmup -= 1;
          loop.invalidate();
        });
        return;
      }
      cast ??= surface.program(causticFragment, causticVertex(SLOPE, WAVES));
      composite ??= surface.program(COMPOSITE);
      const seen = pointer.read();
      if (!frame.still && seen.inside) {
        // A ring falls where a finger or the pointer first lands, and then every so often along
        // its path, stronger the faster it moves, as a hand trailed through water.
        const moved = last ? Math.hypot(seen.x - last.x, seen.y - last.y) : Infinity;
        if (moved > 70 || (seen.pressed && moved > 24)) {
          const pace = Math.min(1, Math.hypot(seen.vx, seen.vy) / 1600);
          drop(
            seen.x,
            seen.y,
            frame.time,
            (0.35 + 0.35 * pace + (seen.pressed ? 0.15 : 0)) * options.intensity,
          );
          last = { x: seen.x, y: seen.y };
        }
      } else if (!seen.inside) {
        last = undefined;
      }
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (width === 0 || height === 0) return;
      // A grid of about two and a half light pixels per cell, kept under 90,000 cells so a large
      // screen at a high pixel ratio does not ask a laptop for millions of triangles a frame.
      const density = pixelRatio(2) * quality * 0.5;
      const margin = 90;
      const area = (width + margin * 2) * (height + margin * 2);
      const cell = Math.max(2.5 / density, Math.sqrt(area / 90000));
      const across = Math.ceil((width + margin * 2) / cell);
      const down = Math.ceil((height + margin * 2) / cell);
      const uniforms = wavesUniform(waves, frame.time);
      const [floor = [0.9, 0.9, 0.9, 1], water = [0.4, 0.6, 0.6, 1], sun = [1, 1, 1, 1]] = colors;
      const dark = water[0] + water[1] + water[2] < 0.9;
      for (const program of [cast, composite]) {
        program.set('uWaves', uniforms).set('uDrops', drops).set('uTime', frame.time);
      }
      cast
        .set('uGrid', [across, down, cell, cell])
        .set('uArea', [-margin, -margin, width, height])
        .set('uDepth', DEPTH)
        .set('uDensity', density);
      surface.draw(cast, target, across * down * 6, true);
      composite
        .set('uRatio', pixelRatio(2) * quality)
        .set('uFloor', floor.slice(0, 3))
        .set('uWater', water.slice(0, 3))
        .set('uSun', sun.slice(0, 3))
        .set('uSeed', seed)
        .set('uDark', dark ? 1 : 0)
        .set('uIntensity', options.intensity)
        .set('uKind', FLOORS.indexOf(options.floor))
        .texture('uLight', target);
      surface.draw(composite);
    },
  });

  const stopTheme = onThemeChange(() => {
    colors = readColors(element, COLORS);
    loop.invalidate();
  });

  return {
    update(next) {
      const previous = options;
      options = withDefaults(defaults, next);
      if (options.seed !== previous.seed) reseed();
      loop.set({ time: options.time, paused: options.paused, speed: options.speed });
    },
    destroy() {
      stopWarmup?.();
      loop.destroy();
      stopTheme();
      pointer.destroy();
      surface?.destroy();
      releaseRoot();
    },
  };
}
