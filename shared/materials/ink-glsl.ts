import { chunk, noiseGlsl } from './glsl';

/**
 * Ink and watercolor for shaders, the twin of `ink.ts`, working from a signed distance instead
 * of a mask.
 *
 * - `float sbInkWash(float sd, vec2 n, vec2 p, vec2 seed, float fiber, float bleed, float wetEdge,
 *   float granulation, float load, float aa)`: pigment density at `p` (CSS pixels) for a wash
 *   brushed into a shape whose signed distance at `p` is `sd` (pixels, negative inside). It is
 *   `washAt` in `ink.ts` with `flow` at 0.4: a crisp, smooth front a little past the shape, a
 *   narrow dark rim by `wetEdge` with a lighter, even body, and on damp paper (`bleed` pixels) a
 *   pale halo and feathers along `fiber` (radians); heavy pigment granulates by `granulation`.
 * - `vec3 sbInkOver(vec3 under, vec3 ink, float density, float dark)`: the wash over what is
 *   under it: filtered (Beer–Lambert) on light stock, laid on as opaque pale ink on dark.
 */
export const inkGlsl = chunk(
  `
float sbInkWash(float sd, vec2 n, vec2 p, vec2 seed, float fiber, float bleed, float wetEdge, float granulation, float load, float aa) {
vec2 dir = vec2(cos(fiber), sin(fiber));
float e = sd - bleed * 0.3 + (sbFbm(p / 28.0, seed, 2) - 0.5) * (2.0 + bleed * 0.5) + (sbFbm(p / 2.5, seed + 5.0, 2) - 0.5) * 0.8;
float soft = aa + bleed * 0.05;
float body = 1.0 - smoothstep(-soft, soft, e);
float o = max(e, 0.0);
vec2 q = p - n * o + vec2(-n.y, n.x) * (sbFbm(p / 9.0, seed + vec2(3.0, 9.0), 2) - 0.5) * o * 1.2;
float reach = bleed * pow(sbFbm(vec2(dot(q, dir) / 3.5, dot(q, vec2(-dir.y, dir.x)) / 2.0), seed + 31.0, 3), 3.0) * (1.4 + abs(dot(n, dir))) + 0.001;
float along = o / reach;
float fringe = smoothstep(3.0, 16.0, bleed) * (0.3 * exp(-o / (bleed * 0.22 + 0.001)) + 0.45 * pow(max(0.0, 1.0 - along), 2.0) * smoothstep(along * 0.5, along * 0.5 + 0.3, sbFbm(p / 2.2, seed + vec2(7.0, 3.0), 2)));
float rim = wetEdge / (1.0 + bleed * 0.08) * exp(-max(-e, 0.0) / (1.6 + bleed * 0.05));
float pooled = 1.0 + 0.4 * (sbFbm(p / 60.0 + vec2(9.0, 4.0), seed, 3) - 0.5) * 2.0;
float base = load * max(0.1, pooled) * (1.0 - 0.3 * wetEdge);
float grain = 0.65 * (sbFbm(p / 3.5 + vec2(51.0, 23.0), seed, 3) - 0.5) + 0.35 * (sbFbm(p / 1.2 + vec2(13.0, 71.0), seed, 2) - 0.5);
float settled = 1.0 + granulation * grain * 4.0 * (1.2 - min(1.0, base));
return (body * (base + load * rim * 2.0) + (1.0 - body) * load * fringe) * max(0.0, settled);
}
vec3 sbInkOver(vec3 under, vec3 ink, float density, float dark) {
vec3 filtered = under * pow(ink, vec3(density));
vec3 covered = mix(under, ink, 1.0 - exp(-2.6 * density));
return mix(filtered, covered, dark);
}
`,
  noiseGlsl,
);
