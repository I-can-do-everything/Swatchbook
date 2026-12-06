/** A color as red, green, blue and alpha, each from 0 to 1. */
export type Color = [number, number, number, number];

/** Reads `#rgb`, `#rrggbb` or `#rrggbbaa`. */
export function parseHex(hex: string): Color {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(hex);
  if (!match?.[1]) throw new Error(`${hex} is not a hex color`);
  let digits = match[1];
  if (digits.length === 3) digits = [...digits].map((digit) => digit + digit).join('');
  const channel = (index: number) => Number.parseInt(digits.slice(index, index + 2), 16) / 255;
  return [channel(0), channel(2), channel(4), digits.length === 8 ? channel(6) : 1];
}

/** Lays a translucent color over an opaque one, the way the browser shows it. */
export function composite(top: Color, bottom: Color): Color {
  const [r, g, b, a] = top;
  return [r * a + bottom[0] * (1 - a), g * a + bottom[1] * (1 - a), b * a + bottom[2] * (1 - a), 1];
}

const linear = (channel: number) =>
  channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;

/** WCAG 2 relative luminance. */
export function luminance([r, g, b]: Color): number {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG 2 contrast ratio, from 1 to 21. Order does not matter. */
export function contrastRatio(a: Color, b: Color): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/*
 * APCA lightness contrast (Lc), following the published APCA-W3 0.0.98G-4g constants. Positive
 * for dark text on a light background, negative for light text on a dark one. It is shown next
 * to the WCAG ratio as a second opinion; the gates use the WCAG ratio, which AA requires.
 */
const APCA = {
  exponent: 2.4,
  normalBackground: 0.56,
  normalText: 0.57,
  reverseText: 0.62,
  reverseBackground: 0.65,
  blackThreshold: 0.022,
  // biome-ignore lint/suspicious/noApproximativeNumericConstant: APCA defines it as 1.414 exactly.
  blackClamp: 1.414,
  scale: 1.14,
  offset: 0.027,
  minimumDelta: 0.0005,
  clip: 0.1,
};

function apcaY([r, g, b]: Color): number {
  const y = 0.2126729 * r ** APCA.exponent + 0.7151522 * g ** APCA.exponent + 0.072175 * b ** 2.4;
  return y < APCA.blackThreshold ? y + (APCA.blackThreshold - y) ** APCA.blackClamp : y;
}

export function apcaContrast(text: Color, background: Color): number {
  const yText = apcaY(text);
  const yBackground = apcaY(background);
  if (Math.abs(yBackground - yText) < APCA.minimumDelta) return 0;
  if (yBackground > yText) {
    const sapc = (yBackground ** APCA.normalBackground - yText ** APCA.normalText) * APCA.scale;
    return sapc < APCA.clip ? 0 : (sapc - APCA.offset) * 100;
  }
  const sapc = (yBackground ** APCA.reverseBackground - yText ** APCA.reverseText) * APCA.scale;
  return sapc > -APCA.clip ? 0 : (sapc + APCA.offset) * 100;
}

/** OKLCH chroma, used to keep palettes out of neon territory. */
export function chroma([r, g, b]: Color): number {
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return Math.hypot(a, bb);
}
