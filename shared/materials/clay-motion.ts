import { createSpring, type Spring, type SpringOptions } from '../runtime/spring';

/**
 * Spring settings for clay of different weights. Clay moves like something with mass and no
 * elasticity to speak of: it takes a moment to get going, overshoots a little at most, and
 * settles instead of bouncing.
 */
export const WEIGHTS = {
  /** A pea of clay or a small key: quick, with one small overshoot. */
  light: { stiffness: 300, damping: 22, mass: 0.8 },
  /** A fist-sized lump or a button: slower, one soft overshoot. */
  medium: { stiffness: 190, damping: 19, mass: 1.2 },
  /** A heavy slab: slow to start and to stop, and no overshoot to see. */
  heavy: { stiffness: 140, damping: 29, mass: 2.2 },
} as const satisfies Record<string, SpringOptions>;

export type WeightName = keyof typeof WEIGHTS;

/** How a soft shape is deformed along the axis it moves on. Area is kept, as clay keeps volume. */
export interface Deform {
  /** Scale along the axis of motion. Below 1 is squashed, above 1 stretched. */
  along: number;
  /** Scale across it, always 1 / along. */
  across: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function deform(stretch: number, softness: number): Deform {
  const along = clamp(1 + stretch * softness, 0.6, 1.4);
  return { along, across: 1 / along };
}

export interface WeightedValue {
  readonly spring: Spring;
  /** Advances by `dt` seconds and returns the deformation that goes with the motion. */
  step(dt: number): Deform;
  /** Jumps to a value with no deformation, for still frames and reduced motion. */
  snap(value?: number): void;
}

/**
 * A spring that also says how a soft shape should squash and stretch as it moves: it stretches
 * along its motion while it is fast, and squashes when it is braking hard, as when it lands.
 * `scale` is the distance, in the spring's units, over which the motion is felt in full.
 */
export function createWeighted(
  initial: number,
  weight: WeightName = 'medium',
  options: { softness?: number; scale?: number } = {},
): WeightedValue {
  const spring = createSpring(initial, WEIGHTS[weight]);
  const softness = options.softness ?? 0.5;
  const scale = options.scale ?? 100;
  const { stiffness, damping, mass } = WEIGHTS[weight];
  return {
    spring,
    step(dt) {
      spring.step(dt);
      const speed = spring.velocity / scale;
      const acceleration =
        (-stiffness * (spring.value - spring.target) - damping * spring.velocity) / mass / scale;
      // Braking means acceleration against the velocity; that is when clay piles up and squashes.
      const braking = Math.sign(speed) !== Math.sign(acceleration) ? Math.abs(acceleration) : 0;
      return deform(Math.abs(speed) * 0.08 - braking * 0.004, softness);
    },
    snap(value) {
      spring.snap(value);
    },
  };
}

export interface DropPose {
  /** Height above the resting place, in the units of `height`. 0 once it has landed. */
  lift: number;
  /** Vertical and horizontal scale, to apply from the base of the shape. */
  scaleY: number;
  scaleX: number;
}

/**
 * A lump of clay dropped from `height`, at `time` seconds, as a closed form so that a fixed time
 * always gives the same frame. It falls under gravity, stretching slightly, lands without
 * bouncing, squashes in proportion to how fast it hit, and settles with one soft rebound.
 */
export function dropAt(
  time: number,
  options: { height?: number; weight?: WeightName; softness?: number } = {},
): DropPose {
  const height = options.height ?? 160;
  const softness = options.softness ?? 0.5;
  const { stiffness, mass, damping } = WEIGHTS[options.weight ?? 'medium'];
  const gravity = 2400;
  const fall = Math.sqrt((2 * height) / gravity);
  if (time < fall) {
    const speed = gravity * Math.max(0, time);
    const stretch = 1 + softness * 0.12 * (speed / Math.sqrt(2 * gravity * 160));
    return { lift: height - 0.5 * gravity * time * time, scaleY: stretch, scaleX: 1 / stretch };
  }
  const after = time - fall;
  const omega = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  const impact = Math.sqrt(2 * gravity * height) / Math.sqrt(2 * gravity * 160);
  const squash =
    softness * 0.46 * impact * Math.exp(-zeta * omega * after) * Math.sin(omega * after * 1.1);
  const scaleY = clamp(1 - squash, 0.6, 1.4);
  return { lift: 0, scaleY, scaleX: 1 / scaleY };
}

/**
 * A CSS `linear()` easing that follows the spring of `weight` from 0 to 1, and how long it runs,
 * so elements moved by CSS transitions settle with the same weight as canvas pieces.
 */
export function springEasing(weight: WeightName, points = 24): { easing: string; ms: number } {
  const spring = createSpring(0, { ...WEIGHTS[weight], precision: 0.002 });
  spring.target = 1;
  const step = 1 / 240;
  const samples = [0];
  while (!spring.settled && samples.length < 240 * 4) samples.push(spring.step(step));
  const duration = (samples.length - 1) * step;
  const stops: string[] = [];
  for (let index = 0; index <= points; index++) {
    const position = (index / points) * (samples.length - 1);
    const value = samples[Math.round(position)] ?? 1;
    stops.push(String(Math.round(value * 1000) / 1000));
  }
  stops[stops.length - 1] = '1';
  return { easing: `linear(${stops.join(', ')})`, ms: Math.round(duration * 1000) };
}
