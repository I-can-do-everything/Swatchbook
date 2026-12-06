import { chunk } from './glsl';

/**
 * Glass and light for shaders, the twin of `glass.ts`.
 *
 * - `float sbRibSource(float x, float pitch, float magnification)` and
 *   `float sbRibShade(float x, float pitch, float side)`: reeded glass, as `ribSource` and
 *   `ribShade` describe. Sample your scene at `vec2(sbRibSource(p.x, ...), p.y)`.
 * - `vec2 sbLensSource(vec2 p, vec2 center, float radius, float power)`: where a magnifier
 *   shows the scene, with its stronger zoom toward the rim.
 * - `float sbStripes(float x, float period, float duty, float width)`: light through slats,
 *   box filtered over a penumbra of `width` pixels; widen it with distance from the slats.
 * - `float sbCaustic(vec2 p, vec4 waves[N], float depth)`: light intensity under rippled glass
 *   or water whose surface is the sum of the waves (kx, ky, amplitude, phase), from
 *   `wavesUniform`. It measures how the bent rays crowd together: the inverse of the area
 *   change of the refraction map, the determinant of its Jacobian I + depth * Hessian, as Evan
 *   Wallace's WebGL Water (2011) does with derivatives. Declare `#define SB_WAVES n` and
 *   `uniform vec4 uWaves[SB_WAVES];` before linking.
 */
export const glassGlsl = chunk(`
float sbRibSource(float x, float pitch, float magnification) {
float center = (floor(x / pitch) + 0.5) * pitch;
return center + (x - center) * magnification;
}
float sbRibShade(float x, float pitch, float side) {
float t = fract(x / pitch) * 2.0 - 1.0;
float facing = 0.3 * t * side;
float highlight = exp(-pow((t - side * 0.5) / 0.16, 2.0)) * 0.7;
float crease = exp(-pow((abs(t) - 1.0) / 0.2, 2.0)) * 0.8;
return facing + highlight - crease;
}
vec2 sbLensSource(vec2 p, vec2 center, float radius, float power) {
vec2 d = p - center;
float r = length(d) / radius;
if (r >= 1.0) return p;
return center + d * (1.0 / power) * (1.0 - 0.22 * r * r);
}
float sbStripeOpen(float u, float period, float duty) {
float cycles = floor(u / period);
return cycles * duty * period + min(u - cycles * period, duty * period);
}
float sbStripes(float x, float period, float duty, float width) {
if (width < 1e-4) return step(mod(x, period), duty * period);
return (sbStripeOpen(x + width * 0.5, period, duty) - sbStripeOpen(x - width * 0.5, period, duty)) / width;
}
`);

/**
 * The caustic is evaluated where a ray starts, not where it lands: the pattern is the same,
 * shifted by the ray's bend, which no one can see on a moving surface. The result is clamped,
 * since at a fold the area goes to zero and the light to infinity.
 */
export const causticGlsl = chunk(`
float sbCaustic(vec2 p, float depth) {
mat2 hessian = mat2(0.0);
for (int i = 0; i < SB_WAVES; i++) {
vec4 w = uWaves[i];
float curve = -w.z * sin(dot(w.xy, p) + w.w);
hessian += curve * mat2(w.x * w.x, w.x * w.y, w.x * w.y, w.y * w.y);
}
mat2 jacobian = mat2(1.0) + depth * hessian;
return min(1.0 / max(abs(determinant(jacobian)), 0.04), 12.0);
}
`);
