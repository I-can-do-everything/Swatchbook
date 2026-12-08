import { ditherGlsl, linkGlsl, noiseGlsl } from '../../../../shared/materials/glsl';
import { inkGlsl } from '../../../../shared/materials/ink-glsl';
import { ALONG, MAX_DROPS, MAX_STAINS, SPREAD, WARP } from './layout';

/*
 * The dried wash, drawn once. Coordinates are CSS pixels from the piece's top left, y down, the
 * same as the layout's, so the shader and the veil's arrival map agree on every point.
 *
 * Every drop is a bloom: a disc of its own radius on paper the unevenness has pushed about (the
 * warp `arrivals` uses), and the wash is their union, joined smoothly, so its outline is a loose
 * run of lobes rather than a box. The ink recipe washes it: a band where it dried at the edge, a
 * soft feathered bloom past it and grains settled in clumps along the fibers.
 *
 * Each point belongs to the bloom that reached it first. Where two met, the time between the
 * first and the second arrival, over how fast that gap grows, is the distance to the line where
 * they met. On the side of the drier bloom, the one that landed first, the later water ran in
 * and left a frilled dark edge a few pixels off the line, a backrun; on the other side its
 * pigment was pushed away, and it dries paler. One side only, so there is one line, never two.
 *
 * The second pigment was dropped into the first while it was wet: a main bloom and a few lobes,
 * joined smoothly, pushed about more by the paper than the first and frayed at the edge, so it
 * feathers into the first pigment as one lumpy patch, with a little more of it gathered where it
 * stopped.
 *
 * Text sits on this, so the darkest a wash may get is set by contrast. `uLimit` is the density at
 * which each pigment reaches `uNeed`, the luminance that keeps the text at its ratio; density
 * eases into it, and anything left past it is mixed back toward the paper in linear light until
 * it reaches `uNeed` exactly (WCAG relative luminance, the exact sRGB curve).
 */
export const FRAGMENT = `${linkGlsl(noiseGlsl, ditherGlsl, inkGlsl)}
uniform vec2 uSize;
uniform int uCount;
uniform vec4 uDrop[${MAX_DROPS}];
uniform vec2 uKind[${MAX_DROPS}];
uniform int uStains;
uniform vec3 uStain[${MAX_STAINS}];
uniform float uPace;
uniform float uReach;
uniform float uFiber;
uniform vec2 uSeed;
uniform vec3 uPaper;
uniform vec3 uWash;
uniform vec3 uAccent;
uniform float uDark;
uniform float uLoad;
uniform float uGrain;
uniform vec2 uLimit;
uniform float uNeed;
vec3 toLinear(vec3 c) {
return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}
vec3 toSrgb(vec3 c) {
return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
float lum(vec3 c) {
return dot(toLinear(c), vec3(0.2126, 0.7152, 0.0722));
}
void main() {
float ratio = uResolution.x / uSize.x;
vec2 p = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / ratio;
float aa = 0.75 / ratio;
vec2 w = p + ${WARP.toFixed(1)} * (vec2(sbFbm(p / 150.0, uSeed + 3.0, 3), sbFbm(p / 150.0 + vec2(7.3, 0.0), uSeed + 5.0, 3)) - 0.5);
float c = cos(uFiber), s = sin(uFiber);
float soft = uReach * 0.35;
float sd = 1e5;
vec2 v = w + 70.0 * (vec2(sbFbm(p / 110.0, uSeed + 61.0, 3), sbFbm(p / 110.0 + vec2(3.1, 0.0), uSeed + 67.0, 3)) - 0.5);
float sienna = 1e5;
float t1 = 1e5, t2 = 1e5;
int i1 = 0, i2 = 0;
vec2 g1 = vec2(0.0), g2 = vec2(0.0);
for (int i = 0; i < ${MAX_DROPS}; i++) {
if (i >= uCount) break;
vec2 d = w - uDrop[i].xy;
float e = length(d) - uDrop[i].w;
float h = max(soft - abs(sd - e), 0.0) / soft;
sd = min(sd, e) - h * h * soft * 0.25;
vec2 a = vec2((d.x * c + d.y * s) / ${ALONG.toFixed(2)}, d.y * c - d.x * s);
float len = max(length(a), 1e-3);
float t = uDrop[i].z + uPace * pow(len / uReach, ${SPREAD.toFixed(2)});
vec2 grad = uPace * ${SPREAD.toFixed(2)} * pow(len / uReach, ${(SPREAD - 1).toFixed(2)}) / (uReach * len) * vec2(c * a.x / ${ALONG.toFixed(2)} - s * a.y, s * a.x / ${ALONG.toFixed(2)} + c * a.y);
if (t < t1) { t2 = t1; i2 = i1; g2 = g1; t1 = t; i1 = i; g1 = grad; }
else if (t < t2) { t2 = t; i2 = i; g2 = grad; }
}
for (int i = 0; i < ${MAX_STAINS}; i++) {
if (i >= uStains) break;
float f = length(v - uStain[i].xy) - uStain[i].z;
float j = max(soft - abs(sienna - f), 0.0) / soft;
sienna = min(sienna, f) - j * j * soft * 0.25;
}
float dither = sbDither(gl_FragCoord.xy);
if (sd > 40.0) {
outColor = vec4(uPaper + dither, 1.0);
return;
}
float dist = (t2 - t1) / max(length(g2 - g1), 1e-7);
float near = uCount > 1 ? 1.0 - smoothstep(-2.0, 2.0, sd) : 0.0;
float across = 0.5 * exp(-dist / 8.0) * near;
float load = uLoad * mix(uKind[i1].x, uKind[i2].x, across);
float density = sbInkWash(sd, p, uSeed, uFiber, 6.0, 0.55, uGrain, load, aa);
float grown = mix((t1 - uDrop[i1].z) / uPace, (t2 - uDrop[i2].z) / uPace, across);
density *= 0.88 + 0.24 * smoothstep(0.2, 1.0, grown);
bool later = uDrop[i1].z >= uDrop[i2].z;
float x = later ? dist : -dist;
float wet = (later ? uKind[i1].y : uKind[i2].y) * near;
float frill = 3.0 + 10.0 * sbFbm(p / 18.0, uSeed + 41.0, 3);
float tide = smoothstep(0.3, 0.7, sbFbm(p / 70.0, uSeed + 43.0, 2));
float edge = x + frill;
density *= 1.0 - 0.3 * wet * smoothstep(-1.0, 1.0, edge) * exp(-max(edge, 0.0) / 22.0);
density += load * (0.35 + 0.45 * tide) * exp(-pow(edge / (1.2 + 1.2 * tide), 2.0)) * wet;
float ragged = sienna + 44.0 * (sbFbm(p / 55.0, uSeed + 47.0, 3) - 0.5) + 14.0 * (sbFbm(p / 16.0, uSeed + 53.0, 2) - 0.5);
float k = 1.0 - smoothstep(-18.0, 12.0, ragged);
density *= 1.0 + 0.45 * exp(-pow((ragged + 5.0) / 6.0, 2.0)) * k;
vec3 pigment = mix(uWash, uAccent, k);
float limit = mix(uLimit.x, uLimit.y, k);
float knee = 0.7 * limit;
if (density > knee) density = knee + (limit - knee) * (1.0 - exp(-(density - knee) / (limit - knee)));
vec3 color = sbInkOver(uPaper, pigment, density, uDark);
float lc = lum(color);
float off = uDark > 0.5 ? lc - uNeed : uNeed - lc;
if (off > 0.0) color = toSrgb(mix(toLinear(color), toLinear(uPaper), clamp(off / max(abs(lum(uPaper) - lc), 1e-4), 0.0, 1.0)));
outColor = vec4(color + dither, 1.0);
}
`;
