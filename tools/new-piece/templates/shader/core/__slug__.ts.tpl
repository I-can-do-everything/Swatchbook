import { paceGpu } from '../../../../shared/gl/pace';
import { createGlSurface } from '../../../../shared/gl/surface';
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
import { createSpring } from '../../../../shared/runtime/spring';
import { onThemeChange } from '../../../../shared/runtime/theme';

export interface __Pascal__Options {
  /** Seed for every random choice: the same seed always draws the same picture. */
  seed: number;
  /** A fixed time in seconds. When set, the piece draws that frame and does not animate. */
  time: number | undefined;
  paused: boolean;
  speed: number;
  intensity: number;
}

export const defaults: __Pascal__Options = {
  seed: 1,
  time: undefined,
  paused: false,
  speed: 1,
  intensity: 0.6,
};

const COLORS = ['var(--sb-__slug__-ground)', 'var(--sb-__slug__-ink)'];

// Soft bands whose spacing bends toward the pointer.
const FRAGMENT = `
uniform float uTime;
uniform float uIntensity;
uniform vec2 uPointer;
uniform vec2 uOffset;
uniform vec3 uGround;
uniform vec3 uInk;

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uResolution) / min(uResolution.x, uResolution.y);
  vec2 toPointer = p - (uPointer - 0.5) * vec2(uResolution.x / uResolution.y, 1.0);
  float bend = exp(-dot(toPointer, toPointer) * 6.0) * uIntensity;
  float wave = sin((p.y + uOffset.y) * 18.0 + sin((p.x + uOffset.x) * 3.0 + uTime) * 0.8 + bend * 3.0);
  float line = smoothstep(0.82, 0.98, wave);
  outColor = vec4(mix(uGround, uInk, line * (0.35 + 0.5 * uIntensity)), 1.0);
}
`;

export function mount(
  element: HTMLElement,
  input: OptionsInput<__Pascal__Options> = {},
): PieceInstance<__Pascal__Options> {
  let options = withDefaults(defaults, input);
  const releaseRoot = claimRoot(element, 'sb-__slug__');
  const pointer = trackPointer(element);
  const lean = { x: createSpring(0.5), y: createSpring(0.5) };
  let colors: Rgba[] = readColors(element, COLORS);
  let offset = [0, 0];

  // Without WebGL2 the piece keeps its CSS background as the fallback.
  const surface = createGlSurface(element, {
    onRestore: () => loop.invalidate(),
    onResize: () => loop.invalidate(),
  });
  const program = surface?.program(FRAGMENT);
  // Software and slow GPUs draw a frame in longer than a display refresh; this waits for them.
  const gpu = surface && paceGpu(surface.gl);

  function seed(): void {
    const random = createRandom(options.seed);
    offset = [random.range(-10, 10), random.range(-10, 10)];
  }
  seed();

  const loop = createLoop(element, {
    time: options.time,
    paused: options.paused,
    speed: options.speed,
    stillTime: 2,
    quality: { onChange: (quality) => surface?.setScale(quality) },
    busy: () => gpu?.busy() ?? false,
    render(frame) {
      if (!surface || !program) return;
      const seen = pointer.read();
      lean.x.target = seen.inside ? seen.u : 0.5;
      lean.y.target = seen.inside ? 1 - seen.v : 0.5;
      if (frame.still) {
        lean.x.snap();
        lean.y.snap();
      } else {
        lean.x.step(frame.delta);
        lean.y.step(frame.delta);
      }
      const [ground = [0, 0, 0, 1], ink = [1, 1, 1, 1]] = colors;
      program
        .set('uTime', frame.time)
        .set('uIntensity', options.intensity)
        .set('uPointer', [lean.x.value, lean.y.value])
        .set('uOffset', offset)
        .set('uGround', ground.slice(0, 3))
        .set('uInk', ink.slice(0, 3));
      surface.draw(program);
      gpu?.drawn();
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
      if (options.seed !== previous.seed) seed();
      loop.set({ time: options.time, paused: options.paused, speed: options.speed });
    },
    destroy() {
      loop.destroy();
      stopTheme();
      pointer.destroy();
      surface?.destroy();
      releaseRoot();
    },
  };
}
