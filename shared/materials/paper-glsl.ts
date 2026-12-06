import { chunk, noiseGlsl } from './glsl';

/**
 * `vec3 sbSoftLight(vec3 base, float blend)`: the soft-light composite of the W3C compositing
 * spec, with `blend` as a grey level. 0.5 leaves `base` alone. Used to lay a texture on a color.
 */
export const softLightGlsl = chunk(`
vec3 sbSoftLight(vec3 b, float s) {
vec3 d = mix(((16.0 * b - 12.0) * b + 4.0) * b, sqrt(b), step(0.25, b));
return s <= 0.5 ? b - (1.0 - 2.0 * s) * b * (1.0 - b) : b + (2.0 * s - 1.0) * (d - b);
}
`);

/**
 * `float sbPaper(vec2 p, vec2 seed, vec2 light, float lightFibers)`: the paper surface as a grey
 * level around 0.5, for `sbSoftLight`. The same three parts as the canvas `paperTexture`:
 * formation, tooth shaded by a raking light, and fibers lit on one side. `p` is in CSS pixels, so
 * the paper keeps its scale at any pixel ratio; `light` points toward the light; `lightFibers` is
 * the share of fibers paler than the sheet (about 0.35 on a light stock, 0.7 on a dark one).
 *
 * The fibers are scattered one per 9 px cell, and each pixel checks the nine cells around it.
 * About half the cells hold a fiber (`present`), so they lie scattered rather than as a mesh. A
 * fiber's side toward the light is lit and the other shaded (`rim`), so it reads as raised.
 */
export const paperGlsl = chunk(
  `
float sbPaperFibers(vec2 p, vec2 seed, vec2 light, float lightFibers) {
vec2 cell = floor(p / 9.0);
float aa = max(fwidth(p.x), 0.001);
float sum = 0.0;
for (int j = -1; j <= 1; j++) {
for (int i = -1; i <= 1; i++) {
ivec2 c = ivec2(cell) + ivec2(i, j) + ivec2(seed);
float h0 = sbHash(c);
float h1 = sbHash(c + ivec2(57, 13));
float h2 = sbHash(c + ivec2(19, 91));
float h3 = sbHash(c + ivec2(83, 41));
vec2 center = (cell + vec2(float(i), float(j)) + vec2(h0, h1)) * 9.0;
float angle = h2 * 6.2832;
vec2 dir = vec2(cos(angle), sin(angle));
vec2 side = vec2(-dir.y, dir.x);
float reach = 1.5 + 4.0 * h3;
vec2 q = p - center;
float along = clamp(dot(q, dir), -reach, reach);
float bend = (1.0 - (along / reach) * (along / reach)) * (h0 - 0.5) * reach * 0.8;
float across = dot(q, side) - bend;
float dist = length(vec2(dot(q, dir) - along, across));
float width = 0.3 + 0.2 * h1;
float body = 1.0 - smoothstep(width - aa, width + aa, dist);
float facing = sign(across) * sign(dot(side, light));
float rim = (1.0 - smoothstep(width, width + 0.7 + aa, dist)) * facing * 0.6;
float tone = fract(h2 * 7.31) < lightFibers ? 1.0 : -1.0;
float present = step(0.5, fract(h1 * 5.17));
sum += present * (body * tone + rim) * (0.04 + 0.06 * h2);
}
}
return sum;
}
float sbPaper(vec2 p, vec2 seed, vec2 light, float lightFibers) {
float formation = sbFbm(p / 32.0, seed + vec2(7.0, 3.0), 3) - 0.5;
vec2 l = normalize(light) * 0.4;
float slope = sbFbm((p + l) / 2.5, seed, 3) - sbFbm((p - l) / 2.5, seed, 3);
return 0.5 + (formation * 26.0 - slope * 80.0) / 255.0 + sbPaperFibers(p, seed, light, lightFibers);
}
`,
  noiseGlsl,
);
