/** A color as red, green, blue and alpha, each from 0 to 1. */
export type Rgba = [number, number, number, number];

let context: CanvasRenderingContext2D | null | undefined;

function toRgba(color: string): Rgba {
  const match =
    /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(color);
  if (match) {
    const alpha = match[4] ?? '1';
    return [
      Number(match[1]) / 255,
      Number(match[2]) / 255,
      Number(match[3]) / 255,
      alpha.endsWith('%') ? Number.parseFloat(alpha) / 100 : Number(alpha),
    ];
  }
  // Modern color spaces (oklch, lab, color()) are converted to sRGB by drawing one pixel.
  context ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!context) return [0, 0, 0, 1];
  context.clearRect(0, 0, 1, 1);
  context.fillStyle = '#000';
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  // getImageData returns color channels that are already divided by alpha, so they are
  // scaled by 255 like alpha itself.
  const [r = 0, g = 0, b = 0, a = 255] = context.getImageData(0, 0, 1, 1).data;
  return a === 0 ? [0, 0, 0, 0] : [r / 255, g / 255, b / 255, a / 255];
}

/**
 * Resolves CSS colors (usually custom properties such as `var(--sb-paper-sea-ink)`) as they
 * apply inside `element`, including `light-dark()` and the element's color scheme.
 * The element must be in the document.
 */
export function readColors(element: Element, values: readonly string[]): Rgba[] {
  const probes = values.map((value) => {
    const probe = document.createElement('span');
    probe.style.color = value;
    probe.style.display = 'none';
    element.appendChild(probe);
    return probe;
  });
  // Reading every probe before removing any keeps this to one style calculation.
  const colors = probes.map((probe) => getComputedStyle(probe).color);
  for (const probe of probes) probe.remove();
  return colors.map(toRgba);
}

/** Reads one CSS color. See `readColors`. */
export function readColor(element: Element, value: string): Rgba {
  return readColors(element, [value])[0] ?? [0, 0, 0, 1];
}

/** WCAG relative luminance of a color's red, green and blue (alpha is ignored), from 0 to 1. */
export function relativeLuminance([r, g, b]: Rgba): number {
  const linear = (value: number) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/**
 * The relative luminance below which white text has more contrast than black text: the point
 * where (1 + 0.05) / (L + 0.05) equals (L + 0.05) / 0.05.
 */
export const DARK_GROUND_LUMINANCE = Math.sqrt(1.05 * 0.05) - 0.05;

/**
 * Whether a piece sits on a dark ground, read from the resolved ground color rather than from
 * the page's theme, so a light piece on a dark page, or custom colors, still get the right
 * treatment. Every piece uses this one rule: light text would read better on the ground than
 * dark text.
 */
export function isDarkGround(ground: Rgba): boolean {
  return relativeLuminance(ground) < DARK_GROUND_LUMINANCE;
}

/** Formats a color for a 2D canvas fill or stroke. */
export function rgbaString([r, g, b, a]: Rgba): string {
  return `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)} / ${a})`;
}
