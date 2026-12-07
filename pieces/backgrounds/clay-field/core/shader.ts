import { clayGlsl } from '../../../../shared/materials/clay-glsl';
import { ditherGlsl, linkGlsl, noiseGlsl } from '../../../../shared/materials/glsl';

/** The most forms the shader draws; the field holds at most 26. */
export const MAX_FORMS = 26;
/** The most tiles the surface is cut into for culling, four to a uniform slot. */
export const MAX_TILES = 192;

/*
 * The table seen from above, in CSS pixels with y up (GLSL's way). Per form: uA is the center,
 * angle and half-length; uB the radius, kind and color, grain and lift; uC the squash, its angle
 * and how far the surface has rolled. uTiles holds, for each tile of a uGrid of them, a bit for
 * every form whose outline or shadow reaches it, so a pixel only looks at the forms near it.
 *
 * A form is a height field over its own frame. The frame is bent into a bean, tapered into an
 * egg and lumped a little differently for each form, and the outline is a superellipse in it:
 * an ellipse for pebbles and beans, and for slabs a squarer one (the role Inigo Quilez's
 * sdRoundBox played before, a rounded box, without the crease its distance has along the
 * middle). `spread` is the square of the superellipse radius, 0 in the middle and 1 on the
 * outline, smooth throughout. The height rises from the outline as a dome, flat-topped on slabs
 * and tipped to one side, and thumb marks press into it: ovals with the clay they pushed aside
 * raised at one end. A pebble's first mark is broad and shallow, a slab's small and deep, and
 * the others press the edge flat. The marks travel round with the surface as a form rolls and
 * pass out of sight behind it. The normal comes from the height by differences a pixel apart,
 * so it is smooth everywhere, and sbClayMatcap lights it.
 *
 * Every form darkens what is near it with a tight contact crease, deepest on the side away from
 * the light so it does not outline the form, and a soft cast shadow; both loosen as the form
 * lifts while it moves. A form is shaded by its neighbors' shadows but not by its own. Distances
 * to the outline are measured along the ray from the form's middle; away from a form a rough one
 * without the lumps, with a slab squared by a power of 4, does, and a form whose shadow cannot
 * reach a pixel, allowing for that measure's overestimate, is skipped. The result is dithered so
 * the backdrop's slow falloff does not band on dark screens.
 */
export const FRAGMENT = `${linkGlsl(noiseGlsl, ditherGlsl, clayGlsl)}
precision highp int;
uniform vec2 uSize;
uniform int uCount;
uniform vec4 uA[${MAX_FORMS}];
uniform vec4 uB[${MAX_FORMS}];
uniform vec4 uC[${MAX_FORMS}];
uniform ivec4 uTiles[${MAX_TILES / 4}];
uniform vec2 uGrid;
uniform vec3 uGround;
uniform vec4 uShadow;
uniform vec3 uClay[4];
const vec3 LIGHT = vec3(-0.48, 0.62, 0.62);
vec2 rot(vec2 p, float a) {
float c = cos(a), s = sin(a);
return vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
}
vec2 local(vec2 p, int i) {
vec2 q = p - uA[i].xy;
if (uC[i].x != 0.0) q = rot(rot(q, uC[i].y) * vec2(1.0 / (1.0 - uC[i].x), 1.0 - uC[i].x), -uC[i].y);
return rot(q, uA[i].z);
}
bool isSlab(int i) {
return mod(uB[i].y, 3.0) > 1.5;
}
vec2 axes(int i) {
float r = uB[i].x;
return vec2(uA[i].w + r * (isSlab(i) ? 0.85 : 1.0), r);
}
vec2 frame(vec2 q, int i) {
float g = uB[i].z;
vec2 u = q / axes(i);
if (mod(uB[i].y, 3.0) > 0.5 && !isSlab(i)) u.y += 0.22 * sin(g) * u.x * u.x;
u.y *= 1.0 + 0.14 * sin(g * 2.3) * u.x;
return u + 0.05 * vec2(sin(u.y * 2.3 + g * 1.3), sin(u.x * 1.9 + g * 2.9));
}
float spread(vec2 u, int i) {
float n = isSlab(i) ? 3.4 + 1.4 * fract(uB[i].z * 0.53) : 2.0 + 0.4 * fract(uB[i].z * 0.37);
vec2 a = max(abs(u), 1e-4);
return pow(pow(a.x, n) + pow(a.y, n), 2.0 / n);
}
float outline(vec2 p, int i, bool rough) {
vec2 q = local(p, i);
vec2 u = rough ? q / axes(i) : frame(q, i);
float rho = rough ? (isSlab(i) ? sqrt(sqrt(dot(u * u, u * u))) : length(u)) : sqrt(spread(u, i));
return (rho - 1.0) * length(q) / max(rho, 1e-3);
}
vec4 marks[3];
float cavity;
vec3 sizes[3];
void pressMarks(int i) {
float g = uB[i].z;
bool slab = isSlab(i);
int count = slab ? 3 : 1 + int(fract(g * 0.71) * 2.0);
vec2 rolled = rot(uC[i].zw, uA[i].z) / axes(i);
for (int j = 0; j < 3; j++) {
float fj = float(j);
vec2 at = vec2(sin(g * 1.7 + fj * 2.4), cos(g * 2.3 + fj * 1.9));
at *= j > 0 ? 0.82 : 0.25 * fract(g * 0.29) + 0.42;
vec2 phase = asin(clamp(at, -0.99, 0.99)) + rolled;
float seen = smoothstep(0.0, 0.4, cos(phase.x)) * smoothstep(0.0, 0.4, cos(phase.y));
float turn = atan(at.y, at.x) + 0.5 * sin(g * 3.1 + fj);
marks[j] = vec4(sin(phase), cos(turn), sin(turn));
bool broad = j == 0 && !slab;
float size = broad ? 0.5 + 0.12 * fract(g * 0.43) : 0.3 + 0.1 * fract(g * 0.43 + fj);
float depth = broad ? 0.1 + 0.04 * fract(g * 0.17) : 0.13 + 0.06 * fract(g * 0.17 + fj * 0.5);
sizes[j] = vec3(size, j < count ? depth * seen : 0.0, 0.0);
}
}
float height(vec2 q, int i, out float s) {
vec2 u = frame(q, i);
s = spread(u, i);
float g = uB[i].z;
bool slab = isSlab(i);
float body = sqrt(max(1.0 - (slab ? pow(s, 2.5) : s), 0.0));
cavity = 0.0;
body *= 1.0 + 0.22 * dot(u, vec2(cos(g * 1.1), sin(g * 1.1)));
body += (0.05 * sin(u.x * 2.6 + g) * sin(u.y * 2.2 + g * 1.4) + 0.025 * sbNoise(u * 3.5 + g, vec2(g * 3.0))) * (1.0 - s);
for (int j = 0; j < 3; j++) {
vec2 e = u - marks[j].xy;
e = vec2(e.x * marks[j].z + e.y * marks[j].w, e.y * marks[j].z - e.x * marks[j].w) / (sizes[j].x * vec2(1.3, 1.0));
float f = dot(e, e);
float lip = exp(-3.0 * (sqrt(f + 1e-3) - 1.2) * (sqrt(f + 1e-3) - 1.2)) * (0.5 + 0.5 * e.x / sqrt(f + 1e-3));
float press = sizes[j].y * exp(-1.1 * f * f);
cavity += press;
body += sizes[j].y * 0.12 * lip - press;
}
return body * uB[i].x * (slab ? 0.42 : 0.78);
}
void main() {
float ratio = uResolution.x / uSize.x;
vec2 p = gl_FragCoord.xy / ratio;
float aa = 0.75 / ratio;
vec2 uv = gl_FragCoord.xy / uResolution;
vec3 ground = uGround * (1.03 - 0.07 * length(uv - vec2(0.25, 0.95)));
ivec2 cell = clamp(ivec2(p / uSize * uGrid), ivec2(0), ivec2(uGrid) - 1);
int tile = cell.y * int(uGrid.x) + cell.x;
ivec4 four = uTiles[tile / 4];
int slot = tile - (tile / 4) * 4;
int mask = slot == 0 ? four.x : slot == 1 ? four.y : slot == 2 ? four.z : four.w;
int near = -1;
float best = 1e9;
float shade = 0.0;
float own = 0.0;
for (int i = 0; i < ${MAX_FORMS}; i++) {
if (i >= uCount || (mask >> i) == 0) break;
if (((mask >> i) & 1) == 0) continue;
float r = uB[i].x;
float lift = uB[i].w;
float d = outline(p, i, true);
float tall = r * (isSlab(i) ? 0.42 : 0.78);
vec2 away = vec2(0.48, -0.62) * (tall * 0.8 + lift * 1.4);
if (d > 1.5 * (length(away) + r + lift * 2.0) + 12.0) continue;
if (d < r * 0.4 + 8.0) d = outline(p, i, false);
float fall = 1.0 - smoothstep(-r * 0.25 - lift, r * 0.7 + lift * 2.0, outline(p - away, i, true));
vec2 side = normalize(p - uA[i].xy + 1e-3);
float crease = exp(-max(d, 0.0) / (1.0 + r * 0.04 + lift * 0.9)) * exp(-lift / 5.0) * (0.25 + 0.5 * smoothstep(-0.6, 0.9, dot(side, vec2(0.61, -0.79))));
float dark = max(fall * 0.5 * exp(-lift / 30.0), d > 0.0 ? crease : 0.0);
shade = 1.0 - (1.0 - shade) * (1.0 - dark);
if (d < best) { best = d; near = i; own = dark; }
}
vec3 color = mix(ground, uShadow.rgb, clamp(shade * uShadow.a * 1.5, 0.0, 1.0));
if (near >= 0 && best < 2.0) {
int i = near;
pressMarks(i);
vec2 q = local(p, i);
vec2 dx = local(p + vec2(1.0, 0.0), i) - q;
vec2 dy = local(p + vec2(0.0, 1.0), i) - q;
vec3 h, s;
float pressed = 0.0;
for (int k = 0; k < 3; k++) {
h[k] = height(q + (k == 1 ? dx : k == 2 ? dy : vec2(0.0)), i, s[k]);
if (k == 0) pressed = cavity;
}
vec2 grad = h.yz - h.x;
float rho = sqrt(s.x);
vec2 rgrad = sqrt(s.yz) - rho;
float d = (rho - 1.0) / max(length(rgrad), 1e-4);
if (d < aa) {
float r = uB[i].x;
float radius = r * (isSlab(i) ? 0.45 : 0.95);
vec3 n = normalize(vec3(-grad, 1.0));
int c = int(floor(uB[i].y / 3.0 + 0.01));
vec3 base = c == 0 ? uClay[0] : c == 1 ? uClay[1] : c == 2 ? uClay[2] : uClay[3];
vec3 lit = sbClayMatcap(n, sbClayThin(d, radius), base, uGround, LIGHT, 0.7);
float others = 1.0 - (1.0 - shade) / max(1.0 - own, 0.01);
float occl = (1.0 - others * 0.6 * smoothstep(-r, 0.0, -d) * uShadow.a) * (1.0 - 0.35 * pressed);
color = mix(color, lit * occl, 1.0 - smoothstep(-aa, aa, d));
}
}
color += sbDither(gl_FragCoord.xy);
outColor = vec4(color, 1.0);
}
`;
