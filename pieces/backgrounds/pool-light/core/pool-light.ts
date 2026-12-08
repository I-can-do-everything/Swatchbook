import { paceGpu } from '../../../../shared/gl/pace';
import { createGlSurface, type GlProgram } from '../../../../shared/gl/surface';
import { createGlTarget } from '../../../../shared/gl/target';
import { surfaceWaves, type Wave } from '../../../../shared/materials/glass';
import {
  causticFragment,
  causticVertex,
  rollOffGlsl,
  wavesGlsl,
} from '../../../../shared/materials/glass-glsl';
import { ditherGlsl, linkGlsl, noiseGlsl } from '../../../../shared/materials/glsl';
import { noiseSeed } from '../../../../shared/materials/noise';
import { isDarkGround, type Rgba, readColors } from '../../../../shared/runtime/color';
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
  floor: 'stone',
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
// How long, in seconds of animation time, a drop's rings take to fade.
const DROP_LIFE = 4;

/*
 * The surface: the seeded waves plus the rings the pointer drops, which travel outward as a
 * short train of waves, spread and fade. uDrops holds x, y, the time a drop fell and its
 * strength, newest first, and uDropCount how many are still moving, so a still pool pays for none.
 */
const SLOPE = `uniform vec4 uDrops[${DROPS}];
uniform float uTime, uDropCount;
vec2 sbSurfaceSlope(vec2 p) {
vec2 s = sbWaveSlope(p);
for (int i = 0; i < ${DROPS}; i++) {
if (float(i) >= uDropCount) break;
vec4 d = uDrops[i];
float age = uTime - d.z;
if (age < 0.0) continue;
vec2 to = p - d.xy;
float r = length(to) + 1e-3;
float x = r - 150.0 * age;
s += to / (r + 24.0) * d.w * cos(x * 0.085) * exp(-x * x / 3600.0 - age * 0.7) / sqrt(1.0 + r / 60.0);
}
return s;
}`;

/*
 * The slope of the surface, at a quarter of the resolution. The shortest wave is about 80 CSS
 * pixels long and a drop's ring about 74, so a sample every two CSS pixels or so, filtered, holds
 * it; computing it at every pixel of the floor cost more than the rest of the frame together. It
 * is stored as slope / 2 + 0.5, so it fits a target without half floats.
 */
const SLOPE_PASS = `#define SB_WAVES ${WAVES}
uniform vec4 uWaves[SB_WAVES];
${linkGlsl(wavesGlsl)}${SLOPE}
uniform vec2 uSize;
void main() {
vec2 s = sbSurfaceSlope(vec2(vUv.x, 1.0 - vUv.y) * uSize);
outColor = vec4(clamp(s * 0.5 + 0.5, 0.0, 1.0), 0.0, 1.0);
}`;

/*
 * The floor seen through the water, lit by the light the cast pass gathered. The floor is read
 * where the ripples bend the view of it, so joints and grain wobble with the light, and the water
 * tints it a little more toward the edges, where the view runs deeper.
 *
 * Light lands. It multiplies the floor's own color, so a line on stone is lit stone. Four taps
 * 0.7 of a light pixel apart soften it by the width of the sun's disc, and only light gathered
 * past 1.3 times calm water draws a line, rising steeply from there: the wide, faint flank on the
 * open side of every fold stays the floor's own tone instead of spreading a pale band beside the
 * line. What is gathered past the knee rolls off below the white point (sbRollOff, with a
 * ceiling under 1), so the brightest knot still carries the color of the floor.
 */
const COMPOSITE = `${linkGlsl(noiseGlsl, ditherGlsl, rollOffGlsl)}uniform sampler2D uLight, uSlope;
uniform vec3 uFloor, uWater, uSun;
uniform vec2 uSize, uSeed;
uniform vec4 uExposure;
uniform float uIntensity, uKind;
float joint(vec2 cell, float width) {
vec2 f = abs(fract(cell) - 0.5);
vec2 w = fwidth(cell);
return max(smoothstep(0.5 - width - w.x, 0.5 - width, f.x), smoothstep(0.5 - width - w.y, 0.5 - width, f.y));
}
vec3 ground(vec2 p) {
if (uKind < 0.5) {
vec2 cell = p / 62.0;
float tone = sbHash(ivec2(floor(cell)) + ivec2(uSeed));
vec3 tile = uFloor * (0.95 + 0.06 * tone + 0.05 * sbNoise(p / 40.0, uSeed));
return mix(tile, uFloor * 0.8, joint(cell, 0.02));
}
if (uKind < 1.5) {
float row = floor(p.y / 152.0);
vec2 cell = vec2(p.x / 288.0 + sbHash(ivec2(int(row), 3) + ivec2(uSeed)), p.y / 152.0);
float slab = sbHash(ivec2(floor(cell)) + ivec2(uSeed));
float bed = sbFbm(vec2(p.x / 160.0, p.y / 12.0) + slab * 37.0, uSeed + 5.0, 3);
float cloud = sbNoise(p / 110.0 + slab * 11.0, uSeed + 9.0);
vec3 stone = uFloor * (0.955 + 0.04 * slab + 0.03 * cloud - 0.04 * bed * bed);
return mix(stone, uFloor * 0.92, joint(cell, 0.003));
}
float ripple = sin(dot(p, vec2(0.035, 0.1)) + sbNoise(p / 90.0, uSeed) * 9.0);
return uFloor * (0.92 + 0.05 * sbNoise(p / 2.0, uSeed + 3.0) + 0.05 * ripple);
}
void main() {
vec2 p = vec2(vUv.x, 1.0 - vUv.y) * uSize;
vec2 slope = texture(uSlope, vUv).rg * 2.0 - 1.0;
vec2 centered = (vUv - 0.5) * uSize / max(uSize.x, uSize.y);
float edge = smoothstep(0.2, 0.75, length(centered) * 1.3);
vec3 seen = ground(p + slope * 16.0) * pow(uWater, vec3(1.0 + 0.45 * edge));
vec2 texel = 0.7 / vec2(textureSize(uLight, 0));
float gathered = (texture(uLight, vUv + texel).r + texture(uLight, vUv - texel).r + texture(uLight, vUv + vec2(texel.x, -texel.y)).r + texture(uLight, vUv - vec2(texel.x, -texel.y)).r) * 2.0;
float e = mix(1.0, gathered, uIntensity * 0.8 + 0.2);
float line = pow(max(e - 1.3, 0.0), 1.6);
vec3 lit = seen * (uExposure.x * (0.94 + 0.06 * min(e, 1.0)) + uExposure.y * line * uSun) * (1.0 - 0.12 * edge);
outColor = vec4(sbRollOff(lit, uExposure.z, uExposure.w) + sbDither(gl_FragCoord.xy), 1.0);
}`;

/*
 * Exposure: how much light reaches the floor unfocused, how strongly the gathered light draws
 * the lines, and the knee and ceiling of the roll-off. By day the floor is pale and the lines
 * stop at 96.5 percent of white. At night a lamp's low light leaves the floor near black and the
 * lines faint, stopping at half of white, so they read as light on stone and not as a lit net.
 */
const DAY = [1.05, 0.22, 0.87, 0.965];
const NIGHT = [1.3, 0.5, 0.3, 0.5];

export function mount(
  element: HTMLElement,
  input: OptionsInput<PoolLightOptions> = {},
): PieceInstance<PoolLightOptions> {
  let options = withDefaults(defaults, input);
  const releaseRoot = claimRoot(element, 'sb-pool-light');
  const pointer = trackPointer(element);
  // Each wave's direction, height and phase stay put; only the phase moves, in place.
  const waveData = new Float32Array(WAVES * 4);
  let waves: Wave[] = [];
  let seed = noiseSeed(createRandom(options.seed));
  const floorColor = new Float32Array(3);
  const waterColor = new Float32Array(3);
  const sunColor = new Float32Array(3);
  let exposure = DAY;
  // Drops, newest first: x, y, the animation time it fell, strength.
  const drops = new Float32Array(DROPS * 4);
  let dropCount = 0;
  let lastX = 0;
  let lastY = 0;
  let traced = false;
  let quality = 1;
  let width = element.clientWidth;
  let height = element.clientHeight;
  // Uniform values written in place each frame, so drawing a frame allocates nothing.
  const size = new Float32Array(2);
  const grid = new Float32Array(4);
  const area = new Float32Array(4);

  function readTheme(): void {
    const [floor, water, sun] = readColors(element, COLORS) as [Rgba, Rgba, Rgba];
    floorColor.set(floor.slice(0, 3));
    waterColor.set(water.slice(0, 3));
    sunColor.set(sun.slice(0, 3));
    exposure = isDarkGround(water) ? NIGHT : DAY;
  }

  function reseed(): void {
    waves = surfaceWaves(createRandom(options.seed), WAVES, 165, 0.42);
    waves.forEach((wave, index) => {
      waveData.set([wave.kx, wave.ky, wave.amplitude, wave.phase], index * 4);
    });
    seed = noiseSeed(createRandom(options.seed));
  }

  function drop(x: number, y: number, time: number, strength: number): void {
    drops.copyWithin(4, 0, (DROPS - 1) * 4);
    drops[0] = x;
    drops[1] = y;
    drops[2] = time;
    drops[3] = strength;
    dropCount = Math.min(DROPS, dropCount + 1);
  }

  readTheme();
  reseed();

  // Without WebGL2 the piece keeps its CSS background, the water, as the fallback.
  const surface = createGlSurface(element, {
    onRestore: () => loop.invalidate(),
    onResize: (size) => {
      width = size.width;
      height = size.height;
      loop.invalidate();
    },
  });
  /*
   * The light gathers in half floats where the device has them, at one pixel per CSS pixel: half
   * resolution on a screen at a pixel ratio of 2 or more, full resolution at 1, where half would
   * leave every line two CSS pixels wide.
   */
  const lightScale = pixelRatio(2) < 1.5 ? 1 : 0.5;
  const target = surface && createGlTarget(surface, { scale: lightScale, float: true });
  const slopes = surface && createGlTarget(surface, { scale: 0.25, float: true });
  // Each frame is three passes over the whole surface, slower than a display refresh on a
  // software or small GPU; the loop waits for the last frame instead of queuing more.
  const gpu = surface && paceGpu(surface.gl);
  /*
   * The first frame waits three frames, under the water's CSS color, and the programs are built
   * then. A piece that is mounted and removed at once, as React's strict mode and quick route
   * changes do, so never compiles its shaders, which is the slowest part of starting.
   */
  let warmup = 3;
  let stopWarmup: (() => void) | undefined;
  let slopeProgram: GlProgram | undefined;
  let cast: GlProgram | undefined;
  let composite: GlProgram | undefined;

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
    busy: () => gpu?.busy() ?? false,
    render(frame) {
      if (!surface || !target || !slopes) return;
      if (warmup > 0) {
        stopWarmup ??= nextFrame(() => {
          stopWarmup = undefined;
          warmup -= 1;
          loop.invalidate();
        });
        return;
      }
      slopeProgram ??= surface.program(SLOPE_PASS);
      cast ??= surface.program(causticFragment, causticVertex(SLOPE, WAVES));
      composite ??= surface.program(COMPOSITE);
      const seen = pointer.read();
      if (!frame.still && seen.inside) {
        // A ring falls where a finger or the pointer first lands, and then every so often along
        // its path, stronger the faster it moves, as a hand trailed through water.
        const moved = traced ? Math.hypot(seen.x - lastX, seen.y - lastY) : Infinity;
        if (moved > 70 || (seen.pressed && moved > 24)) {
          const pace = Math.min(1, Math.hypot(seen.vx, seen.vy) / 1600);
          drop(
            seen.x,
            seen.y,
            frame.time,
            (0.35 + 0.35 * pace + (seen.pressed ? 0.15 : 0)) * options.intensity,
          );
          lastX = seen.x;
          lastY = seen.y;
          traced = true;
        }
      } else if (!seen.inside) {
        traced = false;
      }
      // Drops are newest first, so the ones still moving are the first few.
      while (dropCount > 0 && frame.time - (drops[(dropCount - 1) * 4 + 2] ?? 0) > DROP_LIFE)
        dropCount -= 1;
      if (width === 0 || height === 0) return;
      for (let index = 0; index < waves.length; index += 1) {
        const wave = waves[index] as Wave;
        waveData[index * 4 + 3] = wave.phase + wave.speed * frame.time;
      }
      // A grid of at least three light pixels per cell, kept under 60,000 cells. A finer grid
      // drew the same picture at 1440 by 900 (0.15 percent of pixels moved by more than 8 levels
      // of 255) and cost more.
      const density = pixelRatio(2) * quality * lightScale;
      const margin = 90;
      const cell = Math.max(
        3 / density,
        Math.sqrt(((width + margin * 2) * (height + margin * 2)) / 60000),
      );
      const across = Math.ceil((width + margin * 2) / cell);
      const down = Math.ceil((height + margin * 2) / cell);
      size[0] = width;
      size[1] = height;
      grid[0] = across;
      grid[1] = down;
      grid[2] = cell;
      grid[3] = cell;
      area[0] = -margin;
      area[1] = -margin;
      area[2] = width;
      area[3] = height;
      slopeProgram
        .set('uWaves', waveData)
        .set('uDrops', drops)
        .set('uDropCount', dropCount)
        .set('uTime', frame.time)
        .set('uSize', size);
      surface.draw(slopeProgram, slopes);
      cast
        .set('uWaves', waveData)
        .set('uDrops', drops)
        .set('uDropCount', dropCount)
        .set('uTime', frame.time)
        .set('uGrid', grid)
        .set('uArea', area)
        .set('uDepth', DEPTH)
        .set('uDensity', density);
      surface.draw(cast, target, across * down * 6, true);
      composite
        .set('uSize', size)
        .set('uFloor', floorColor)
        .set('uWater', waterColor)
        .set('uSun', sunColor)
        .set('uSeed', seed)
        .set('uExposure', exposure)
        .set('uIntensity', options.intensity)
        .set('uKind', FLOORS.indexOf(options.floor))
        .texture('uLight', target)
        .texture('uSlope', slopes);
      surface.draw(composite);
      gpu?.drawn();
    },
  });

  const stopTheme = onThemeChange(() => {
    readTheme();
    loop.invalidate();
  });

  return {
    update(next) {
      const previous = options;
      options = withDefaults(defaults, next);
      if (options.seed !== previous.seed) reseed();
      if (options.floor !== previous.floor || options.intensity !== previous.intensity)
        loop.invalidate();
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
