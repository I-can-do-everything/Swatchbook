export interface SpringOptions {
  /** Pull toward the target. Higher is snappier. */
  stiffness?: number;
  /** Resistance to motion. Higher settles with less overshoot. */
  damping?: number;
  mass?: number;
  /** Distance and speed below which the spring counts as settled. */
  precision?: number;
}

export interface Spring {
  value: number;
  velocity: number;
  target: number;
  readonly settled: boolean;
  /** Advances the spring by `dt` seconds and returns the new value. */
  step(dt: number): number;
  /** Jumps to `value` and stops, for example when motion is reduced. */
  snap(value?: number): void;
}

// A fixed internal step keeps the spring stable however long or uneven the frames are.
const STEP = 1 / 240;

/** A damped spring that eases `value` toward `target`, for motion with weight. */
export function createSpring(initial = 0, options: SpringOptions = {}): Spring {
  const { stiffness = 170, damping = 26, mass = 1, precision = 0.001 } = options;
  const spring: Spring = {
    value: initial,
    velocity: 0,
    target: initial,
    get settled() {
      return (
        Math.abs(spring.target - spring.value) < precision && Math.abs(spring.velocity) < precision
      );
    },
    step(dt) {
      let remaining = Math.min(Math.max(dt, 0), 0.1);
      while (remaining > 0) {
        const h = Math.min(STEP, remaining);
        const force = -stiffness * (spring.value - spring.target) - damping * spring.velocity;
        spring.velocity += (force / mass) * h;
        spring.value += spring.velocity * h;
        remaining -= h;
      }
      if (spring.settled) {
        spring.value = spring.target;
        spring.velocity = 0;
      }
      return spring.value;
    },
    snap(value = spring.target) {
      spring.value = value;
      spring.target = value;
      spring.velocity = 0;
    },
  };
  return spring;
}
