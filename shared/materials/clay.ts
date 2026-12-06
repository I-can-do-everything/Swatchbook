import type { Rgba } from '../runtime/color';
import { blurField, insideDistance, maskFromPath, sampleField, scratchContext } from './field';
import { fbm, type NoiseSeed } from './noise';

/** A direction toward the light: x right, y down (as on a canvas), z toward the viewer. */
export type LightVector = readonly [number, number, number];

/** A soft key light above and to the left, a little in front. */
export const CLAY_LIGHT: LightVector = [-0.48, -0.62, 0.62];

export interface ClayShading {
  base: Rgba;
  /** Light bounced up from the surface the clay sits on. Use the ground color. */
  bounce: Rgba;
  light?: LightVector;
  /** 0 to 1: how much the warm, saturated color of light passing through shows at thin edges. */
  warmth?: number;
}

const dot3 = (a: LightVector, b: LightVector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function normalize([x, y, z]: LightVector): LightVector {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

/**
 * The color of matte clay with surface normal `n`, at `thin` (1 at the very edge, 0 where the
 * form is thick). This is a matcap written as a function of the normal, so canvas and GLSL agree:
 *
 * - wrapped diffuse light, whose terminator is soft because clay scatters light under its skin;
 * - a sky fill that keeps the shadow side from going dead;
 * - warm bounce from the ground on surfaces that face down;
 * - a broad, faint sheen, not a highlight: plasticine is matte but not chalk;
 * - and at thin edges on the shadow side, the warmer, more saturated color of light that has
 *   passed through the skin, which is what makes clay look like a material and not a plastic.
 */
export function clayColor(n: LightVector, thin: number, shading: ClayShading): Rgba {
  const light = normalize(shading.light ?? CLAY_LIGHT);
  const warmth = shading.warmth ?? 0.6;
  const wrap = 0.5;
  const diffuse = Math.max(0, (dot3(n, light) + wrap) / (1 + wrap));
  // The fill comes from the room, so a dark room fills less: dark-theme clay keeps deep shadow
  // sides instead of turning pastel.
  const [br, bg, bb] = shading.bounce;
  const sky = (0.1 + 0.26 * (0.2126 * br + 0.7152 * bg + 0.0722 * bb)) * (1 + 0.4 * n[2]);
  const bounce = Math.max(0, n[1]) * 0.22;
  const half = normalize([light[0], light[1], light[2] + 1]);
  const sheen = Math.max(0, dot3(n, half)) ** 8 * 0.05;
  const through = warmth * thin ** 1.5 * (1 - diffuse * 0.6);
  const [r, g, b] = shading.base;
  const out: Rgba = [0, 0, 0, 1];
  // Light that has passed through pigment comes out more saturated and a little warmer.
  const grey = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const warm = [r, g, b].map(
    (own, channel) => (grey + (own - grey) * 1.6) * ([1.08, 0.97, 0.88][channel] ?? 1),
  );
  for (let channel = 0; channel < 3; channel++) {
    const own = [r, g, b][channel] ?? 0;
    const lit =
      own * (diffuse * 0.82 + sky) + (shading.bounce[channel] ?? 0) * own * bounce + sheen;
    out[channel] = Math.min(1, Math.max(0, lit + ((warm[channel] ?? 0) - own) * through * 0.9));
  }
  return out;
}

export interface ClayFormOptions extends ClayShading {
  /** Device pixels per CSS pixel. */
  ratio: number;
  /** How far in from the edge the form is rounded, in CSS pixels. About half the shape's width domes it. */
  radius: number;
  /** Soft dents of hand-worked clay, 0 for none. Above about 0.2 it reads as stucco. */
  tooth?: number;
  seed?: NoiseSeed;
}

export interface ClayForm {
  image: HTMLCanvasElement;
  /** Where to draw `image`, in the path's CSS pixel coordinates, and its CSS size. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Renders a flat shape as a soft clay form. The shape's distance from its own edge becomes a
 * rounded height (a quarter circle of `radius`), its slope becomes the normal, and `clayColor`
 * lights it. The work is per pixel, so render once and draw the image each frame, scaled for
 * squash and stretch.
 */
export function clayForm(
  path: Path2D,
  bounds: { x: number; y: number; width: number; height: number },
  options: ClayFormOptions,
): ClayForm {
  const { ratio } = options;
  const pad = 2;
  const width = bounds.width + pad * 2;
  const height = bounds.height + pad * 2;
  const moved = new Path2D();
  moved.addPath(path, new DOMMatrix().translateSelf(pad - bounds.x, pad - bounds.y));
  const mask = maskFromPath(moved, width, height, ratio);
  const distance = blurField(insideDistance(mask), Math.max(2, ratio * 2), 3);
  const context = scratchContext(mask.width, mask.height);
  const image = context.createImageData(mask.width, mask.height);
  const radius = Math.max(1, options.radius * ratio);
  const tooth = options.tooth ?? 0.12;
  const seed = options.seed ?? [0, 0];
  for (let y = 0; y < mask.height; y++) {
    for (let x = 0; x < mask.width; x++) {
      const index = y * mask.width + x;
      const coverage = mask.data[index] ?? 0;
      if (coverage <= 0) continue;
      const d = sampleField(distance, x, y);
      const gx = (sampleField(distance, x + 1, y) - sampleField(distance, x - 1, y)) / 2;
      const gy = (sampleField(distance, x, y + 1) - sampleField(distance, x, y - 1)) / 2;
      const k = 1 - Math.min(1, d / radius);
      // The slope of a quarter circle, capped so the very edge does not turn fully sideways.
      const slope = k / Math.sqrt(Math.max(1 - k * k, 0.04));
      let nx = -gx * slope;
      let ny = -gy * slope;
      if (tooth > 0) {
        const cx = x / ratio / 5;
        const cy = y / ratio / 5;
        const e = 0.25;
        nx += (fbm(cx + e, cy, seed, 2) - fbm(cx - e, cy, seed, 2)) * tooth;
        ny += (fbm(cx, cy + e, seed, 2) - fbm(cx, cy - e, seed, 2)) * tooth;
      }
      const length = Math.hypot(nx, ny, 1);
      const color = clayColor([nx / length, ny / length, 1 / length], k, options);
      const offset = index * 4;
      image.data[offset] = color[0] * 255;
      image.data[offset + 1] = color[1] * 255;
      image.data[offset + 2] = color[2] * 255;
      image.data[offset + 3] = coverage * 255;
    }
  }
  context.putImageData(image, 0, 0);
  return { image: context.canvas, x: bounds.x - pad, y: bounds.y - pad, width, height };
}

/**
 * The shadow under a soft form resting on, or lifted `lift` CSS pixels above, a surface: a dark,
 * tight core where the form nearly touches it, the way occlusion darkens a crease, and a wide,
 * faint shadow around it. As the form lifts, the core fades fast and the wide part spreads.
 * `x` is the center and `y` the surface line under the form; `half` is half the form's width.
 */
export function drawContactShadow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  half: number,
  lift: number,
  color: Rgba,
): void {
  const [r, g, b, a] = color;
  const layers: Array<[number, number, number]> = [
    [half * (1.3 + lift * 0.012), half * 0.3 + lift * 0.45, 0.4 * Math.exp(-lift / 80)],
    [
      half * (0.86 + lift * 0.006),
      Math.max(1.5, half * 0.09 + lift * 0.25),
      0.9 * Math.exp(-lift / 12),
    ],
  ];
  for (const [width, height, alpha] of layers) {
    if (alpha < 0.01) continue;
    context.save();
    context.translate(x, y);
    context.scale(1, height / width);
    const gradient = context.createRadialGradient(0, 0, 0, 0, 0, width);
    const fill = (stop: number, share: number) =>
      gradient.addColorStop(stop, `rgb(${r * 255} ${g * 255} ${b * 255} / ${a * alpha * share})`);
    // Stops on a Gaussian, so the shadow has no visible rim.
    fill(0, 1);
    fill(0.25, 0.78);
    fill(0.5, 0.37);
    fill(0.75, 0.1);
    fill(1, 0);
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(0, 0, width, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
}
