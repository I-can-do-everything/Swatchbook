import { chunk, noiseGlsl } from './glsl';

/**
 * Ink and watercolor for shaders, the twin of `ink.ts`, working from a signed distance instead
 * of a mask.
 *
 * - `float sbInkWash(float sd, vec2 p, vec2 seed, float fiber, float bleed, float wetEdge,
 *   float grain, float load, float aa)`: pigment density at `p` (CSS pixels) for a wash
 *   brushed into a shape whose signed distance at `p` is `sd` (pixels, negative inside). It is
 *   `washAt` in `ink.ts` with `flow` at 0.4: a crisp, smooth front a little past the shape, a
 *   dark band along the edge by `wetEdge` with a lighter, even body, and on damp paper
 *   (`bleed` pixels) a pale bloom past the edge that dries to a soft tide line, its lobes and
 *   grains running along `fiber` (radians); heavy pigment granulates by `grain`.
 * - `vec3 sbInkOver(vec3 under, vec3 ink, float density, float dark)`: the wash over what is
 *   under it: filtered (Beer–Lambert) on light stock, laid on as opaque pale ink on dark.
 */
export const inkGlsl = chunk(
  `
float sbInkWash(float sd, vec2 p, vec2 seed, float fiber, float bleed, float wetEdge, float grain, float load, float aa) {
vec2 a = mat2(cos(fiber), -sin(fiber), sin(fiber), cos(fiber)) * p;
float e = sd - bleed * 0.3 + (sbFbm(p / 28.0, seed, 2) - 0.5) * (2.0 + bleed * 0.5) + (sbFbm(p / 2.5, seed + 5.0, 2) - 0.5) * 0.8;
float soft = aa + bleed * 0.3;
float body = 1.0 - smoothstep(-soft, soft, e);
float o = max(e, 0.0);
float reach = bleed * (0.35 + sbFbm(a / vec2(bleed * 1.2 + 1.0, bleed * 0.8 + 1.0), seed + 31.0, 2) + 0.3 * (sbFbm(p / (bleed * 0.4 + 1.0), seed + 37.0, 2) - 0.5));
float w = 0.8 + bleed * 0.05;
float tide = exp(-pow((reach - w - o) / (1.2 + bleed * 0.06), 2.0));
float fringe = smoothstep(5.0, 14.0, bleed) * (1.0 - smoothstep(reach - w, reach + w, o)) * (0.6 - 0.45 * min(1.0, o / (reach + 0.001)) + 0.5 * tide);
float i = max(-e, 0.0);
float band = (1.5 + 3.0 * wetEdge) * (0.6 + 0.8 * sbFbm(p / 14.0, seed + 3.0, 1)) + bleed * 0.1;
float rim = wetEdge / (1.0 + bleed * 0.06) * (1.0 - smoothstep(band * 0.3, band * 1.3, i)) * (0.6 + 0.6 * exp(-i / (band * 0.25)));
float pooled = 0.6 + 0.8 * sbFbm(p / 60.0 + vec2(9.0, 4.0), seed, 3);
float base = load * pooled * (1.0 - 0.35 * wetEdge);
float settle = 1.1 - 0.65 * sbFbm(p / 16.0, seed + 23.0, 2) - 0.3 * sbFbm(a / vec2(12.0, 2.4), seed + 51.0, 2);
float grains = smoothstep(settle - 0.22, settle + 0.22, sbFbm(mat2(0.8, 0.6, -0.6, 0.8) * p / 2.2, seed + 71.0, 2));
float settled = 1.0 + grain * pooled * (1.4 - min(1.0, base)) * (grains * 1.6 - 0.475);
return (body * (base + load * rim * 1.6) + (1.0 - body) * load * fringe) * max(0.0, settled);
}
vec3 sbInkOver(vec3 under, vec3 ink, float density, float dark) {
return mix(under * pow(ink, vec3(density)), mix(under, ink, 1.0 - exp(-3.2 * density)), dark);
}
`,
  noiseGlsl,
);
