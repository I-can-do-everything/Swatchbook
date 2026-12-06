import { createGlSurface } from '../../../../shared/gl/surface';
import { type Rgba, readColors } from '../../../../shared/runtime/color';
import { createLoop, type Frame } from '../../../../shared/runtime/loop';
import {
  claimRoot,
  type OptionsInput,
  type PieceInstance,
  withDefaults,
} from '../../../../shared/runtime/options';
import { trackPointer } from '../../../../shared/runtime/pointer';
import { observeSize } from '../../../../shared/runtime/resize';
import { onThemeChange } from '../../../../shared/runtime/theme';
import {
  createField,
  type Field,
  fieldScale,
  moving,
  type Pusher,
  resizeField,
  STEP,
  stepField,
} from './physics';
import { FRAGMENT, MAX_FORMS } from './shader';

export interface ClayFieldOptions {
  /** Seed for every random choice: the same seed always draws the same picture. */
  seed: number;
  /** A fixed time in seconds. When set, the piece draws that frame and does not animate. */
  time: number | undefined;
  paused: boolean;
  speed: number;
  intensity: number;
}

export const defaults: ClayFieldOptions = {
  seed: 1,
  time: undefined,
  paused: false,
  speed: 1,
  intensity: 0.6,
};

const COLORS = [
  'var(--sb-clay-field-ground)',
  'var(--sb-clay-field-shadow)',
  'var(--sb-clay-field-clay)',
  'var(--sb-clay-field-accent-1)',
  'var(--sb-clay-field-accent-2)',
  'var(--sb-clay-field-accent-3)',
];

/** The longest stretch of simulated time a fixed `time` replays, so a large value stays quick. */
const MAX_REPLAY = 60;

export function mount(
  element: HTMLElement,
  input: OptionsInput<ClayFieldOptions> = {},
): PieceInstance<ClayFieldOptions> {
  let options = withDefaults(defaults, input);
  const releaseRoot = claimRoot(element, 'sb-clay-field');
  const pointer = trackPointer(element);
  let colors: Rgba[] = readColors(element, COLORS);
  let width = Math.max(1, element.clientWidth);
  let height = Math.max(1, element.clientHeight);
  let field: Field = createField(options.seed, width, height);
  // Whether the field holds the state of a fixed time, or has been touched since it was laid out.
  let replayed: number | undefined = 0;
  let carry = 0;
  let previous: Pusher | null = null;
  let drawn = false;

  const surface = createGlSurface(element, {
    onRestore: () => {
      drawn = false;
      loop.invalidate();
    },
    onResize: () => loop.invalidate(),
  });
  const program = surface?.program(FRAGMENT);
  const a = new Float32Array(MAX_FORMS * 4);
  const b = new Float32Array(MAX_FORMS * 4);
  const c = new Float32Array(MAX_FORMS * 4);
  const d = new Float32Array(MAX_FORMS);

  /** Lays the forms out again and runs them forward to `time`, for still and fixed frames. */
  function replay(time: number): void {
    if (replayed === undefined || time < replayed) {
      field = createField(options.seed, width, height);
      replayed = 0;
    }
    const steps = Math.round(Math.min(time, MAX_REPLAY) / STEP) - Math.round(replayed / STEP);
    for (let step = 0; step < steps; step++) stepField(field, null, null, options.intensity);
    replayed = time;
  }

  /** The finger or pointer as a pusher, while it touches or hovers over the field. */
  function pusher(): Pusher | null {
    const state = pointer.read();
    if (!state.inside) return null;
    const { size } = fieldScale(width, height);
    return { x: state.x, y: state.y, radius: size * (0.05 + 0.08 * options.intensity) };
  }

  function draw(frame: Frame): void {
    if (frame.still) {
      // A fixed time and the reduced-motion frame are replayed; a pause keeps the table as it is.
      if (options.time !== undefined || frame.reducedMotion) replay(frame.time);
      previous = null;
    } else {
      replayed = undefined;
      const next = pusher();
      carry += frame.delta;
      const steps = Math.floor(carry / STEP);
      carry -= steps * STEP;
      for (let step = 0; step < steps; step++) {
        // The pusher moves in a straight line across the steps of this frame.
        const at = (from: Pusher | null, share: number): Pusher | null =>
          from && next
            ? {
                x: from.x + (next.x - from.x) * share,
                y: from.y + (next.y - from.y) * share,
                radius: next.radius,
              }
            : null;
        stepField(
          field,
          at(previous, step / steps),
          at(previous, (step + 1) / steps),
          options.intensity,
        );
      }
      previous = next;
      // A table at rest looks the same as the last frame, so there is nothing to draw.
      if (drawn && steps === 0) return;
      if (drawn && !moving(field) && !next) return;
    }
    if (!surface || !program) return;
    const forms = field.bodies.slice(0, MAX_FORMS);
    forms.forEach((body, index) => {
      // Physics runs with y down, as the page does; the shader has y up.
      a.set([body.x, height - body.y, -body.angle, body.half], index * 4);
      b.set([body.radius, body.kind + body.color * 3, body.grain, 0], index * 4);
      c.set([body.squash, -body.squashAngle, body.rollX, -body.rollY], index * 4);
      d[index] = body.lift;
    });
    const [ground, shadow, ...clays] = colors;
    program
      .set('uSize', [width, height])
      .set('uCount', forms.length)
      .set('uA', a)
      .set('uB', b)
      .set('uC', c)
      .set('uD', d)
      .set('uGround', (ground ?? [0.9, 0.88, 0.85, 1]).slice(0, 3))
      .set('uShadow', shadow ?? [0, 0, 0, 0.4])
      .set(
        'uClay',
        clays.flatMap((color) => color.slice(0, 3)),
      )
      .set('uSeed', [options.seed % 97, (options.seed * 7) % 89]);
    surface.draw(program);
    drawn = true;
  }

  const loop = createLoop(element, {
    time: options.time,
    paused: options.paused,
    speed: options.speed,
    // Under reduced motion the forms rest where they were laid out.
    stillTime: 0,
    quality: { onChange: (quality) => surface?.setScale(quality) },
    render: draw,
  });

  const stops = [
    observeSize(element, (next) => {
      if (next.width < 1 || next.height < 1) return;
      resizeField(field, next.width, next.height);
      width = next.width;
      height = next.height;
      // A still frame is replayed from a layout made for the new size.
      if (replayed !== undefined) replayed = Number.POSITIVE_INFINITY;
      drawn = false;
      loop.invalidate();
    }),
    onThemeChange(() => {
      colors = readColors(element, COLORS);
      drawn = false;
      loop.invalidate();
    }),
  ];

  return {
    update(next) {
      const before = options;
      options = withDefaults(defaults, next);
      if (options.seed !== before.seed) {
        field = createField(options.seed, width, height);
        replayed = 0;
      } else if (options.intensity !== before.intensity && replayed !== undefined) {
        // The idle knocks depend on intensity, so a fixed frame is replayed with the new value.
        replayed = Number.POSITIVE_INFINITY;
      }
      drawn = false;
      loop.set({ time: options.time, paused: options.paused, speed: options.speed });
    },
    destroy() {
      loop.destroy();
      for (const stop of stops) stop();
      pointer.destroy();
      surface?.destroy();
      releaseRoot();
    },
  };
}
