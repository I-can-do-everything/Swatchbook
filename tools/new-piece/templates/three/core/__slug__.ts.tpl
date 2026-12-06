import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import { type Rgba, readColors } from '../../../../shared/runtime/color';
import { createLoop, type Frame } from '../../../../shared/runtime/loop';
import {
  claimRoot,
  type OptionsInput,
  type PieceInstance,
  withDefaults,
} from '../../../../shared/runtime/options';
import { trackPointer } from '../../../../shared/runtime/pointer';
import { createRandom } from '../../../../shared/runtime/random';
import { observeSize, pixelRatio, type Size } from '../../../../shared/runtime/resize';
import { createSpring } from '../../../../shared/runtime/spring';
import { onThemeChange } from '../../../../shared/runtime/theme';
import { observeVisibility } from '../../../../shared/runtime/visibility';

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

const COLORS = ['var(--sb-__slug__-ground)', 'var(--sb-__slug__-clay)'];

// How long the piece stays off screen before it gives its WebGL context back to the browser.
const RELEASE_MS = 1000;

interface Pebble {
  x: number;
  y: number;
  z: number;
  size: number;
  rate: number;
  phase: number;
  spin: number;
}

function layout(seed: number): Pebble[] {
  const random = createRandom(seed);
  return Array.from({ length: 7 }, (_, index) => ({
    x: (index - 3) * 1.15 + random.range(-0.3, 0.3),
    y: random.range(-1.1, 1.1),
    z: random.range(-1.5, 0.8),
    size: random.range(0.45, 0.85),
    rate: random.range(0.35, 0.7),
    phase: random.range(0, Math.PI * 2),
    spin: random.range(-0.3, 0.3),
  }));
}

/** A CSS color read by the runtime is sRGB; three.js works in linear light. */
function toColor(rgba: Rgba | undefined, target: Color): Color {
  const [r = 0, g = 0, b = 0] = rgba ?? [];
  return target.setRGB(r, g, b, SRGBColorSpace);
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

  let renderer: WebGLRenderer | undefined;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  } catch {
    // Without WebGL the piece keeps its CSS background.
    renderer = undefined;
  }

  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, 0.1, 50);
  camera.position.set(0, 0, 9);
  const sky = new HemisphereLight(0xffffff, 0x000000, 1.6);
  const sun = new DirectionalLight(0xffffff, 2.2);
  sun.position.set(3, 4, 5);
  scene.add(sky, sun);

  const geometry = new IcosahedronGeometry(1, 3);
  const material = new MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  const group = new Group();
  scene.add(group);
  let pebbles: Array<{ mesh: Mesh; pebble: Pebble }> = [];

  function build(): void {
    for (const { mesh } of pebbles) group.remove(mesh);
    pebbles = layout(options.seed).map((pebble) => {
      const mesh = new Mesh(geometry, material);
      // A little squash reads as a pebble rather than a ball.
      mesh.scale.set(pebble.size, pebble.size * 0.78, pebble.size);
      group.add(mesh);
      return { mesh, pebble };
    });
  }
  build();

  let colors: Rgba[] = readColors(element, COLORS);
  function paint(): void {
    const [ground, clay] = colors;
    renderer?.setClearColor(toColor(ground, new Color()), 1);
    toColor(clay, material.color);
    sky.groundColor = toColor(ground, new Color()).multiplyScalar(0.6);
  }
  paint();

  let size: Size = { width: element.clientWidth, height: element.clientHeight };
  let shownRatio = 0;
  let shownSize = { width: 0, height: 0 };
  const pointer = trackPointer(element);
  const lean = { x: createSpring(0.5), y: createSpring(0.5) };

  function draw(frame: Frame): void {
    if (!renderer || renderer.getContext().isContextLost()) return;
    const ratio = pixelRatio(2) * frame.quality;
    if (ratio !== shownRatio) {
      shownRatio = ratio;
      renderer.setPixelRatio(ratio);
    }
    if (size.width !== shownSize.width || size.height !== shownSize.height) {
      shownSize = size;
      renderer.setSize(Math.max(size.width, 1), Math.max(size.height, 1), false);
      camera.aspect = Math.max(size.width, 1) / Math.max(size.height, 1);
      camera.updateProjectionMatrix();
    }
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
    const reach = options.intensity;
    group.rotation.y = (lean.x.value - 0.5) * 0.6 * reach;
    group.rotation.x = (lean.y.value - 0.5) * 0.4 * reach;
    for (const { mesh, pebble } of pebbles) {
      const drift = Math.sin(frame.time * pebble.rate + pebble.phase);
      mesh.position.set(pebble.x, pebble.y + drift * 0.25 * reach, pebble.z);
      mesh.rotation.set(drift * 0.2, pebble.phase + frame.time * pebble.spin, 0);
    }
    renderer.render(scene, camera);
  }

  const loop = createLoop(element, {
    time: options.time,
    paused: options.paused,
    speed: options.speed,
    stillTime: 2,
    render: draw,
  });

  // three.js rebuilds its programs and buffers when the context comes back; draw again then.
  const onRestored = () => {
    shownRatio = 0;
    shownSize = { width: 0, height: 0 };
    loop.invalidate();
  };
  canvas.addEventListener('webglcontextrestored', onRestored);
  let releaseTimer: ReturnType<typeof setTimeout> | undefined;
  let released = false;

  const stops = [
    observeSize(element, (next) => {
      size = next;
      loop.invalidate();
    }),
    onThemeChange(() => {
      colors = readColors(element, COLORS);
      paint();
      loop.invalidate();
    }),
    observeVisibility(element, (visible) => {
      clearTimeout(releaseTimer);
      releaseTimer = undefined;
      if (!renderer) return;
      if (visible && released) {
        released = false;
        renderer.forceContextRestore();
      } else if (!visible && !released) {
        releaseTimer = setTimeout(() => {
          releaseTimer = undefined;
          released = true;
          renderer?.forceContextLoss();
        }, RELEASE_MS);
      }
    }),
  ];

  return {
    update(next) {
      const previous = options;
      options = withDefaults(defaults, next);
      if (options.seed !== previous.seed) build();
      loop.set({ time: options.time, paused: options.paused, speed: options.speed });
      loop.invalidate();
    },
    destroy() {
      loop.destroy();
      pointer.destroy();
      for (const stop of stops) stop();
      clearTimeout(releaseTimer);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      geometry.dispose();
      material.dispose();
      if (renderer) {
        renderer.dispose();
        // Losing the context frees it now; waiting for garbage collection can exhaust the
        // browser's limit when pieces mount and unmount quickly.
        if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
      }
      canvas.remove();
      releaseRoot();
    },
  };
}
