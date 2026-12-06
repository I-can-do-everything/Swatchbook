import { chunk, noiseGlsl } from './glsl';

/**
 * Print for shaders, the twin of `print.ts`, with the same spot function and tone fit.
 *
 * - `float sbDotGain(float tone, float gain)`: gain at 50 percent, none at white or solid.
 * - `float sbHalftone(vec2 p, float tone, float angle, float cell, float aa, float edge)`:
 *   the inked share of the pixel at `p` (CSS pixels) under a cosine dot screen at `angle`, cells
 *   `cell` pixels across, with an edge `aa` pixels soft, moved out by `edge` pixels.
 * - `float sbInkStarve(vec2 p, vec2 seed, float tone, float amount)`: the share of ink that
 *   reached the paper, below 1 in small specks and across a slow, uneven roll.
 * - `float sbPrintEdge(vec2 p, vec2 seed, float rough)`: ragged-edge noise for `edge`.
 * - `vec3 sbOverprint(vec3 under, vec3 ink, float cover, float dark)`: a plate over what is
 *   under it, multiplied on light stock and laid on as a mostly opaque ink on dark stock, as
 *   `overprintStyle` describes.
 */
export const printGlsl = chunk(
  `
float sbDotGain(float tone, float gain) {
float t = clamp(tone, 0.0, 1.0);
return min(1.0, t + gain * 4.0 * t * (1.0 - t));
}
float sbHalftone(vec2 p, float tone, float angle, float cell, float aa, float edge) {
if (tone <= 0.002) return 0.0;
if (tone >= 0.998) return 1.0;
float c = cos(angle);
float s = sin(angle);
vec2 q = vec2(p.x * c + p.y * s, -p.x * s + p.y * c) / cell;
vec2 uv = fract(q) * 2.0 - 1.0;
float x = clamp(tone, 0.0, 1.0) - 0.5;
float x2 = x * x;
float threshold = 0.5 - x * (0.5453 + x2 * (2.8848 - 4.4432 * x2));
float level = 0.5 + 0.25 * (cos(3.14159265 * uv.x) + cos(3.14159265 * uv.y)) - threshold;
float slope = 3.14159265 * 0.25 * length(sin(3.14159265 * uv)) * 2.0 / cell;
float distance = level / max(slope, 0.25 / cell) + edge;
return clamp(0.5 + distance / aa, 0.0, 1.0);
}
vec3 sbOverprint(vec3 under, vec3 ink, float cover, float dark) {
return mix(under * mix(vec3(1.0), ink, cover), mix(under, ink, cover * 0.8), dark);
}
float sbPrintEdge(vec2 p, vec2 seed, float rough) {
return (sbFbm(p / 2.2, seed, 3) - 0.5) * rough * 2.0;
}
float sbInkStarve(vec2 p, vec2 seed, float tone, float amount) {
float tooth = sbFbm(p / 1.8 + vec2(31.0, 17.0), seed, 2);
float speck = clamp((tooth - (0.7 - 0.1 * tone)) / 0.08, 0.0, 1.0);
float density = 0.86 + 0.08 * sbFbm(p / 60.0, seed, 2) + 0.06 * sbFbm(p / 7.0 + vec2(5.0, 9.0), seed, 2);
return (1.0 - amount * speck) * density;
}
`,
  noiseGlsl,
);
