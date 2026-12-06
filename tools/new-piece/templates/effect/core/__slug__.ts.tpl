import { type Rgba, readColors, rgbaString } from '../../../../shared/runtime/color';
import { createLoop, type Frame } from '../../../../shared/runtime/loop';
import {
  claimRoot,
  type OptionsInput,
  type PieceInstance,
  withDefaults,
} from '../../../../shared/runtime/options';
import { trackPointer } from '../../../../shared/runtime/pointer';
import { createRandom } from '../../../../shared/runtime/random';
import { fitCanvas, observeSize, type Size } from '../../../../shared/runtime/resize';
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

interface Ring {
  radius: number;
  width: number;
  rate: number;
  phase: number;
}

function layout(seed: number): Ring[] {
  const random = createRandom(seed);
  return Array.from({ length: 9 }, (_, index) => ({
    radius: 0.08 + index * 0.06 + random.range(-0.01, 0.01),
    width: random.range(0.6, 1.6),
    rate: random.range(0.4, 0.9),
    phase: random.range(0, Math.PI * 2),
  }));
}

export function mount(
  element: HTMLElement,
  input: OptionsInput<__Pascal__Options> = {},
): PieceInstance<__Pascal__Options> {
  let options = withDefaults(defaults, input);
  const releaseRoot = claimRoot(element, 'sb-__slug__');
  const canvas = document.createElement('canvas');
  canvas.className = 'sb-__slug____canvas';
  canvas.setAttribute('aria-hidden', 'true');
  element.prepend(canvas);
  const context = canvas.getContext('2d');
  let size: Size = { width: element.clientWidth, height: element.clientHeight };
  let colors: Rgba[] = readColors(element, COLORS);
  let rings = layout(options.seed);
  const pointer = trackPointer(element);
  const lean = { x: createSpring(0.5), y: createSpring(0.5) };

  function draw(frame: Frame): void {
    const [ground, ink] = colors;
    if (!context || !ground || !ink) return;
    fitCanvas(canvas, size, frame.quality);
    const scale = canvas.width / Math.max(size.width, 1);
    const seen = pointer.read();
    lean.x.target = seen.inside ? seen.u : 0.5;
    lean.y.target = seen.inside ? seen.v : 0.5;
    if (frame.still) {
      lean.x.snap();
      lean.y.snap();
    } else {
      lean.x.step(frame.delta);
      lean.y.step(frame.delta);
    }
    const { width, height } = size;
    const unit = Math.min(width, height);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.fillStyle = rgbaString(ground);
    context.fillRect(0, 0, width, height);
    context.strokeStyle = rgbaString(ink);
    for (const [index, ring] of rings.entries()) {
      // Inner rings follow the pointer more than outer ones, which reads as depth.
      const pull = (1 - index / rings.length) * 0.12 * options.intensity;
      const x = width * (0.5 + (lean.x.value - 0.5) * pull * 2);
      const y = height * (0.5 + (lean.y.value - 0.5) * pull * 2);
      const breathe = 1 + Math.sin(frame.time * ring.rate + ring.phase) * 0.04 * options.intensity;
      context.lineWidth = ring.width;
      context.beginPath();
      context.arc(x, y, ring.radius * unit * breathe, 0, Math.PI * 2);
      context.stroke();
    }
  }

  const loop = createLoop(element, {
    time: options.time,
    paused: options.paused,
    speed: options.speed,
    stillTime: 1.5,
    render: draw,
  });

  const stops = [
    observeSize(element, (next) => {
      size = next;
      loop.invalidate();
    }),
    onThemeChange(() => {
      colors = readColors(element, COLORS);
      loop.invalidate();
    }),
  ];

  return {
    update(next) {
      const previous = options;
      options = withDefaults(defaults, next);
      if (options.seed !== previous.seed) rings = layout(options.seed);
      loop.set({ time: options.time, paused: options.paused, speed: options.speed });
    },
    destroy() {
      loop.destroy();
      pointer.destroy();
      for (const stop of stops) stop();
      canvas.remove();
      releaseRoot();
    },
  };
}
