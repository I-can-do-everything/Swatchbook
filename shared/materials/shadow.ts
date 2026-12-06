import type { Rgba } from '../runtime/color';

/** Where the light comes from, as a shadow sees it. */
export interface Light {
  /** The direction shadows fall, in radians as canvas measures angles: 0 right, π/2 down. */
  direction: number;
  /** The light's height above the surface in degrees. Low light throws long shadows. */
  elevation: number;
  /**
   * The light's angular size in degrees. A bare bulb or the sun is under 1, a lamp shade around
   * 10, a window or an overcast sky 30 or more. The penumbra grows with it.
   */
  size: number;
}

/** A shadow drawn as one blurred, offset copy of the shape. `blur` is twice the Gaussian sigma. */
export interface ShadowLayer {
  x: number;
  y: number;
  blur: number;
  alpha: number;
}

/** A shaded lamp above and to the left of the work, as on a paper artist's desk. */
export const DESK_LIGHT: Light = { direction: 1.22, elevation: 58, size: 14 };

/**
 * A light low in front of a shadow box, so each layer throws its shadow up onto the layer behind
 * it, where it shows above the front layer's edge. This is how cut-paper scenes are usually lit
 * and photographed.
 */
export const SHADOW_BOX_LIGHT: Light = { direction: -1.4, elevation: 52, size: 32 };

/** Daylight through a window: a sharper key light that still has a soft edge. */
export const WINDOW_LIGHT: Light = { direction: 1.05, elevation: 40, size: 5 };

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** How wide the soft edge of a shadow is, `gap` pixels from what casts it. */
export function penumbraWidth(gap: number, light: Light): number {
  return Math.max(0, gap) * 2 * Math.tan(radians(light.size) / 2);
}

/** How far a shadow moves from its caster, `gap` pixels above the surface it falls on. */
export function shadowReach(gap: number, light: Light): { x: number; y: number } {
  const reach = Math.max(0, gap) / Math.tan(radians(Math.max(light.elevation, 1)));
  return { x: Math.cos(light.direction) * reach, y: Math.sin(light.direction) * reach };
}

/**
 * The shadow a flat layer casts on a surface `gap` CSS pixels below it, as three layers. The key
 * shadow moves away from the light and softens as the gap grows, because the penumbra widens with
 * distance from the caster, and it pales, because more of the light gets round it. An ambient
 * layer stands for the sky light the layer blocks, which is wide and barely offset. A contact
 * layer, which only shows while the gap is a few pixels, is the dark line where the layers almost
 * touch. A constant blur would read as a sticker; this reads as a sheet held above another.
 */
export function castShadow(gap: number, light: Light = DESK_LIGHT): ShadowLayer[] {
  const g = Math.max(0, gap);
  const { x, y } = shadowReach(g, light);
  // A Gaussian edge spans about 2.56 sigma from 10% to 90%, and canvas and CSS blur is 2 sigma.
  const blur = Math.max(0.5, penumbraWidth(g, light) / 1.28);
  const layers: ShadowLayer[] = [
    {
      x: x * 0.35,
      y: y * 0.35 + g * 0.06,
      blur: 1 + g * 1.5,
      alpha: 0.65 * Math.min(1, g / 6) * Math.exp(-g / 140),
    },
    { x, y, blur, alpha: 0.8 / (1 + g / 40) },
    { x: x * 0.3, y: y * 0.3, blur: 0.6 + g * 0.3, alpha: 0.55 * Math.exp(-g / 3) },
  ];
  return layers.filter((layer) => layer.alpha >= 0.03);
}

/**
 * Draws only the shadow of `path` (in the context's current coordinates, which must not be
 * rotated), so the shape itself can be drawn on top with its own fill and texture.
 */
export function drawShadow(
  context: CanvasRenderingContext2D,
  path: Path2D,
  layers: readonly ShadowLayer[],
  color: Rgba,
): void {
  const matrix = context.getTransform();
  const scale = Math.hypot(matrix.a, matrix.b);
  // The shape is drawn far outside the canvas and only its shadow is moved back into view;
  // shadow offsets and blur ignore the transform, so they are given in canvas pixels.
  const far = 20000;
  context.save();
  context.translate(-far, 0);
  context.fillStyle = '#000';
  for (const layer of layers) {
    context.shadowColor = `rgb(${color[0] * 255} ${color[1] * 255} ${color[2] * 255} / ${color[3] * layer.alpha})`;
    context.shadowBlur = layer.blur * scale;
    context.shadowOffsetX = (far + layer.x) * scale;
    context.shadowOffsetY = layer.y * scale;
    context.fill(path);
  }
  context.restore();
}

const round = (value: number) => Math.round(value * 10) / 10;

/**
 * The same shadow as a CSS `box-shadow` or `filter: drop-shadow()` list, with its color taken
 * from a custom property so it follows the theme, for interface components built from elements.
 */
export function cssShadow(layers: readonly ShadowLayer[], color: string): string {
  return layers
    .map(
      (layer) =>
        `${round(layer.x)}px ${round(layer.y)}px ${round(layer.blur)}px color-mix(in srgb, ${color} ${Math.round(layer.alpha * 100)}%, transparent)`,
    )
    .join(', ');
}
