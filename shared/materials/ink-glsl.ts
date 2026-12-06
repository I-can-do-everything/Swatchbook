import { chunk, noiseGlsl } from './glsl';

/**
 * Ink and watercolor for shaders, the twin of `ink.ts`, working from a signed distance instead
 * of a mask.
 *
 * - `float sbInkWash(float sd, vec2 p, vec2 seed, float fiber, float bleed, float wetEdge,
 *   float granulation, float load, float aa)`: pigment density at `p` (CSS pixels) for a wash
 *   brushed into a shape whose signed distance at `p` is `sd` (pixels, negative inside). The
 *   front creeps up to `bleed` pixels out, raggedly and further along `fiber` (radians); the
 *   rim darkens by `wetEdge`; heavy pigment granulates by `granulation`.
 * - `vec3 sbInkOver(vec3 under, vec3 ink, float density, float dark)`: the wash over what is
 *   under it: filtered (Beer–Lambert) on light stock, laid on as opaque pale ink on dark.
 */
export const inkGlsl = chunk(
  `
float sbInkWash(float sd, vec2 p, vec2 seed, float fiber, float bleed, float wetEdge, float granulation, float load, float aa) {
vec2 dir = vec2(cos(fiber), sin(fiber));
vec2 q = vec2(dot(p, dir) / 10.0, dot(p, vec2(-dir.y, dir.x)) / 2.2);
float front = sd - bleed * (0.55 + (sbFbm(q, seed, 3) - 0.5) * 2.6);
float covered = 1.0 - smoothstep(-aa, aa, front);
if (covered <= 0.0) return 0.0;
float pooled = 1.0 + 0.4 * (sbFbm(p / 45.0 + vec2(9.0, 4.0), seed, 3) - 0.5) * 2.6;
float carried = 0.45 + 0.55 * clamp(-sd / max(bleed, 0.001) + 0.5, 0.0, 1.0);
float body = load * max(0.1, pooled) * carried;
float grain = 0.65 * (sbFbm(p / 3.5 + vec2(51.0, 23.0), seed, 3) - 0.5) + 0.35 * (sbFbm(p / 1.2 + vec2(13.0, 71.0), seed, 2) - 0.5);
float settled = 1.0 + granulation * grain * 4.0 * (1.2 - min(1.0, body));
float edge = wetEdge * exp(-max(0.0, -front) / 2.4);
return covered * (body * max(0.0, settled) + edge * load * 1.4);
}
vec3 sbInkOver(vec3 under, vec3 ink, float density, float dark) {
vec3 filtered = under * pow(ink, vec3(density));
vec3 covered = mix(under, ink, 1.0 - exp(-1.9 * density));
return mix(filtered, covered, dark);
}
`,
  noiseGlsl,
);
