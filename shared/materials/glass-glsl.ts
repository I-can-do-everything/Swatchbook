import { chunk, linkGlsl } from './glsl';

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
 * - `vec3 sbSunlit(vec3 base, vec3 light, float amount, float dark)`: a surface in a share of
 *   direct light, as `sunlit` in `glass.ts`. It rolls bright values off with `sbRollOff`.
 * - `vec2 sbWaveSlope(vec2 p)` in `wavesGlsl`: the slope of a surface that is the sum of the waves
 *   (kx, ky, amplitude, phase) from `wavesUniform`. Declare `#define SB_WAVES n` and
 *   `uniform vec4 uWaves[SB_WAVES];` before it.
 * - `causticVertex` and `causticFragment`: caustics cast forward on the GPU, below.
 */
/**
 * `vec3 sbRollOff(vec3 v, float knee, float ceiling)`, the twin of `rollOff` in `glass.ts`:
 * values up to `knee` pass unchanged, and brighter ones bend smoothly toward `ceiling` without
 * reaching it, so gathered light keeps its shape instead of flattening to a clipped patch. A
 * ceiling below 1 keeps the brightest highlight short of white, as docs/materials.md asks.
 */
export const rollOffGlsl = chunk(`
vec3 sbRollOff(vec3 v, float knee, float ceiling) {
float room = ceiling - knee;
return mix(v, ceiling - room * exp((knee - v) / room), step(knee, v));
}
`);

export const glassGlsl = chunk(
  `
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
vec3 sbSunlit(vec3 base, vec3 light, float amount, float dark) {
vec3 v = dark > 0.5 ? base + light * 0.42 * amount : base * 0.72 + (light - base * 0.72) * 0.9 * amount;
return sbRollOff(v, 0.8, 1.0);
}
`,
  rollOffGlsl,
);

export const wavesGlsl = chunk(`
vec2 sbWaveSlope(vec2 p) {
vec2 s = vec2(0.0);
for (int i = 0; i < SB_WAVES; i++) {
vec4 w = uWaves[i];
s += w.xy * (w.z * cos(dot(w.xy, p) + w.w));
}
return s;
}
`);

/**
 * The vertex shader of the caustic pass, the GPU twin of `causticField`. It lays a grid of
 * triangles over the water surface, `uGrid` (cells across, cells down, cell width and height in
 * CSS pixels) starting at `uArea.xy` (CSS pixels, usually a little outside the view, since rays
 * bend in from beyond the edge), and moves each corner to where its ray lands on the floor:
 * `uDepth` times the surface slope further on, in a view `uArea.zw` CSS pixels in size. Draw it
 * with `surface.draw(program, target, cells * 6, true)` so the triangles add up, with no vertex
 * buffer: the grid comes from `gl_VertexID`. `slope` is GLSL that defines
 * `vec2 sbSurfaceSlope(vec2 p)`, usually `sbWaveSlope(p)` from `wavesGlsl` plus anything else
 * that disturbs the surface, and `waves` the length of the `uWaves` array.
 *
 * The method is the one Evan Wallace's WebGL Water (2011) uses: a triangle of the surface keeps
 * the light it caught, so the light on the floor is its area before over its area after. Where
 * the rays fold over each other the triangles shrink to slivers and the light piles into lines,
 * and where folds cross they add into knots. Evaluating that ratio at the start of each ray
 * instead, without casting it, draws closed blobs around the folds, not the net of lines.
 */
export function causticVertex(slope: string, waves: number): string {
  return `#version 300 es
precision highp float;
#define SB_WAVES ${waves}
uniform vec4 uWaves[SB_WAVES];
uniform vec4 uGrid, uArea;
uniform float uDepth, uDensity;
out vec2 vSource;
${linkGlsl(wavesGlsl)}${slope}
void main() {
int cell = gl_VertexID / 6;
int corner = gl_VertexID - cell * 6;
int across = int(uGrid.x);
vec2 c = vec2(float(cell - cell / across * across), float(cell / across));
c += vec2(corner == 1 || corner > 3 ? 1.0 : 0.0, corner == 2 || corner == 3 || corner == 5 ? 1.0 : 0.0);
vec2 p = uArea.xy + c * uGrid.zw;
vec2 q = p + uDepth * sbSurfaceSlope(p);
vSource = p * uDensity;
gl_Position = vec4(q.x / uArea.z * 2.0 - 1.0, 1.0 - q.y / uArea.w * 2.0, 0.0, 1.0);
}
`;
}

/**
 * The fragment shader of the caustic pass. `uDensity` is the target's pixels per CSS pixel, so
 * `vSource` is in target pixels and its change across one target pixel is the area of surface
 * whose light lands there: 1 where the water is calm, more where rays crowd, less where they
 * spread. It is written divided by 8, so a line many times brighter than calm water still fits
 * an 8-bit target on a device without half floats; multiply by 8 when reading it. A fold would
 * focus to infinity under a point of light; the sun is a disc half a degree wide, which caps how
 * bright a fold gets, and the cap also keeps triangles thinner than a pixel, which land on a
 * pixel center or miss it, from breaking a line into teeth.
 */
export const causticFragment = `#version 300 es
precision highp float;
in vec2 vSource;
out vec4 outColor;
void main() {
vec2 x = dFdx(vSource);
vec2 y = dFdy(vSource);
outColor = vec4(min(abs(x.x * y.y - x.y * y.x), 4.0) * 0.125);
}
`;
