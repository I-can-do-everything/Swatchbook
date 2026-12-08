import { paceGpu } from '../../../../shared/gl/pace';
import { createGlSurface, type GlProgram } from '../../../../shared/gl/surface';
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
import { nextFrame } from '../../../../shared/runtime/ticker';
import {
  type Body,
  createField,
  type Field,
  fieldScale,
  moving,
  type Pusher,
  resizeField,
  STEP,
  stepField,
} from './physics';
import { FRAGMENT, MAX_FORMS, MAX_TILES } from './shader';

export interface ClayFieldOptions {
  /** Seed for every random choice: the same seed always draws the same picture. */
  seed: number;
  /** A fixed time in seconds. When set, the piece draws that frame and does not animate. */
  time: number | undefined;
  paused: boolean;
  speed: number;
  /** How hard the pointer pushes the forms: the size of the hand that moves them. */
  intensity: number;
  /**
   * Seconds between idle nudges, counted from the last touch: one form is pushed gently toward
   * the middle, so a field nobody touches still shows how it moves. 0 leaves it still.
   */
  nudgeEvery: number;
}

export const defaults: ClayFieldOptions = {
  seed: 1,
  time: undefined,
  paused: false,
  speed: 1,
  intensity: 0.6,
  nudgeEvery: 0,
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
  let width = Math.max(1, element.clientWidth);
  let height = Math.max(1, element.clientHeight);
  let field: Field = createField(options.seed, width, height);
  let formSize = fieldScale(width, height).size;
  // Whether the field holds the state of a fixed time, or has been touched since it was laid out.
  let replayed: number | undefined = 0;
  let carry = 0;
  let previous: Pusher | null = null;
  let drawn = false;
  // Where the pusher is at each step of a frame, reused rather than made anew every step.
  const stepFrom: Pusher = { x: 0, y: 0, radius: 0 };
  const stepTo: Pusher = { x: 0, y: 0, radius: 0 };
  const hands: [Pusher, Pusher] = [
    { x: 0, y: 0, radius: 0 },
    { x: 0, y: 0, radius: 0 },
  ];

  const surface = createGlSurface(element, {
    onRestore: () => {
      drawn = false;
      loop.invalidate();
    },
    onResize: () => loop.invalidate(),
  });
  const gpu = surface && paceGpu(surface.gl);
  /*
   * Built three frames after the first, so a field mounted off screen does not build its shader
   * yet, and one mounted and removed at once, as React's strict mode and quick route changes do,
   * never builds it. Building it and drawing the first frame is the slowest part of starting, and
   * removing a field the GPU is still drawing waits for the GPU to finish.
   */
  let program: GlProgram | undefined;
  let warmup = 3;
  let stopWarmup: (() => void) | undefined;
  // Every uniform has its own array, filled in place each frame.
  const a = new Float32Array(MAX_FORMS * 4);
  const b = new Float32Array(MAX_FORMS * 4);
  const c = new Float32Array(MAX_FORMS * 4);
  const tiles: number[] = new Array(MAX_TILES).fill(0);
  const grid = new Float32Array(2);
  const size = new Float32Array(2);
  const ground = new Float32Array(3);
  const shadow = new Float32Array(4);
  const clay = new Float32Array(12);

  function readTheme(): void {
    const [rest = [0.9, 0.88, 0.85, 1], dark = [0, 0, 0, 0.4], ...clays]: Rgba[] = readColors(
      element,
      COLORS,
    );
    ground.set(rest.slice(0, 3));
    shadow.set(dark);
    for (const [index, color] of clays.slice(0, 4).entries())
      clay.set(color.slice(0, 3), index * 3);
  }
  readTheme();

  /** Cuts the surface into at most MAX_TILES tiles, about square. */
  function cutTiles(): void {
    const columns = Math.min(
      MAX_TILES,
      Math.max(1, Math.round(Math.sqrt((MAX_TILES * width) / height))),
    );
    grid[0] = columns;
    grid[1] = Math.max(1, Math.floor(MAX_TILES / columns));
    size[0] = width;
    size[1] = height;
  }
  cutTiles();

  /** Sets the bit of form `index` in every tile its outline or shadow can reach. */
  function bin(body: Body, index: number, y: number): void {
    const columns = grid[0] as number;
    const rows = grid[1] as number;
    const reach = (body.half + body.radius) * 1.3 + body.radius * 1.3 + body.lift * 9.5 + 9;
    const left = Math.max(0, Math.floor(((body.x - reach) / width) * columns));
    const right = Math.min(columns - 1, Math.floor(((body.x + reach) / width) * columns));
    const bottom = Math.max(0, Math.floor(((y - reach) / height) * rows));
    const top = Math.min(rows - 1, Math.floor(((y + reach) / height) * rows));
    for (let row = bottom; row <= top; row++) {
      for (let column = left; column <= right; column++) {
        const tile = row * columns + column;
        tiles[tile] = (tiles[tile] as number) | (1 << index);
      }
    }
  }

  /** Lays the forms out again and runs them forward to `time`, for still and fixed frames. */
  function replay(time: number): void {
    if (replayed === undefined || time < replayed) {
      field = createField(options.seed, width, height);
      replayed = 0;
    }
    const steps = Math.round(Math.min(time, MAX_REPLAY) / STEP) - Math.round(replayed / STEP);
    for (let step = 0; step < steps; step++) stepField(field, null, null, options.nudgeEvery);
    replayed = time;
  }

  /** The finger or pointer as a pusher, while it touches or hovers over the field. */
  function pusher(): Pusher | null {
    const state = pointer.read();
    if (!state.inside) return null;
    // Two pushers take turns, so this frame's does not overwrite the last frame's.
    const hand = previous === hands[0] ? hands[1] : hands[0];
    hand.x = state.x;
    hand.y = state.y;
    hand.radius = formSize * (0.05 + 0.08 * options.intensity);
    return hand;
  }

  function draw(frame: Frame): void {
    if (surface && warmup > 0) {
      stopWarmup ??= nextFrame(() => {
        stopWarmup = undefined;
        warmup -= 1;
        loop.invalidate();
      });
      return;
    }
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
        if (!previous || !next) {
          stepField(field, null, null, options.nudgeEvery);
          continue;
        }
        // The pusher moves in a straight line across the steps of this frame.
        const from = step / steps;
        const to = (step + 1) / steps;
        stepFrom.x = previous.x + (next.x - previous.x) * from;
        stepFrom.y = previous.y + (next.y - previous.y) * from;
        stepTo.x = previous.x + (next.x - previous.x) * to;
        stepTo.y = previous.y + (next.y - previous.y) * to;
        stepFrom.radius = stepTo.radius = next.radius;
        stepField(field, stepFrom, stepTo, options.nudgeEvery);
      }
      previous = next;
      // A table at rest looks the same as the last frame, so there is nothing to draw.
      if (drawn && steps === 0) return;
      if (drawn && !moving(field) && !next) return;
    }
    if (!surface) return;
    program ??= surface.program(FRAGMENT);
    const count = Math.min(field.bodies.length, MAX_FORMS);
    tiles.fill(0);
    for (let index = 0; index < count; index++) {
      const body = field.bodies[index] as Body;
      // Physics runs with y down, as the page does; the shader has y up.
      const y = height - body.y;
      const at = index * 4;
      a[at] = body.x;
      a[at + 1] = y;
      a[at + 2] = -body.angle;
      a[at + 3] = body.half;
      b[at] = body.radius;
      b[at + 1] = body.kind + body.color * 3;
      b[at + 2] = body.grain;
      b[at + 3] = body.lift;
      c[at] = body.squash;
      c[at + 1] = -body.squashAngle;
      c[at + 2] = body.rollX;
      c[at + 3] = -body.rollY;
      bin(body, index, y);
    }
    program
      .set('uSize', size)
      .set('uCount', count)
      .set('uA', a)
      .set('uB', b)
      .set('uC', c)
      .set('uTiles', tiles)
      .set('uGrid', grid)
      .set('uGround', ground)
      .set('uShadow', shadow)
      .set('uClay', clay);
    surface.draw(program);
    gpu?.drawn();
    drawn = true;
  }

  const loop = createLoop(element, {
    time: options.time,
    paused: options.paused,
    speed: options.speed,
    // Under reduced motion the forms rest where they were laid out.
    stillTime: 0,
    quality: { onChange: (quality) => surface?.setScale(quality) },
    busy: () => gpu?.busy() ?? false,
    render: draw,
  });

  const stops = [
    observeSize(element, (next) => {
      if (next.width < 1 || next.height < 1) return;
      resizeField(field, next.width, next.height);
      width = next.width;
      height = next.height;
      formSize = fieldScale(width, height).size;
      cutTiles();
      // A still frame is replayed from a layout made for the new size.
      if (replayed !== undefined) replayed = Number.POSITIVE_INFINITY;
      drawn = false;
      loop.invalidate();
    }),
    onThemeChange(() => {
      readTheme();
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
      } else if (options.nudgeEvery !== before.nudgeEvery && replayed !== undefined) {
        // A fixed frame is replayed with the new nudges.
        replayed = Number.POSITIVE_INFINITY;
      }
      drawn = false;
      loop.set({ time: options.time, paused: options.paused, speed: options.speed });
    },
    destroy() {
      stopWarmup?.();
      loop.destroy();
      for (const stop of stops) stop();
      pointer.destroy();
      surface?.destroy();
      releaseRoot();
    },
  };
}
