import { clayGlsl } from '../../../../shared/materials/clay-glsl';
import { linkGlsl, noiseGlsl } from '../../../../shared/materials/glsl';

/** The most forms the shader draws; the field holds at most 26. */
export const MAX_FORMS = 26;

/*
 * The table seen from above, in CSS pixels with y up (GLSL's way). Per form: uA is the center,
 * angle and half-length; uB the radius, kind, color and dent offset; uC the squash, its angle and
 * how far the surface has rolled; uD the lift.
 *
 * A form's outline is a distance in its own frame: pebbles and beans use Quilez's estimate of the
 * distance to an ellipse (its implicit function divided by its gradient), slabs a rounded box, and
 * the outline that is drawn wobbles a little, as hand-rolled clay does.
 *
 * Each pixel finds the nearest form by a cheap ellipse distance and shades only that one exactly:
 * its outline distance becomes a rounded height and a normal (sbClayNormal), soft dents that
 * travel with it bend the normal, and sbClayMatcap lights it. Every form darkens what is near it
 * with a tight occlusion crease where it meets the table and a soft cast shadow away from the
 * light; both loosen as the form lifts while it moves. A form is shaded by its neighbors' shadows
 * but not by its own. Forms too far away for their shadow to reach a pixel are skipped there, and the
 * result is dithered so the backdrop's slow falloff does not band on dark screens.
 */
export const FRAGMENT = `${linkGlsl(noiseGlsl, clayGlsl)}
uniform vec2 uSize;
uniform int uCount;
uniform vec4 uA[${MAX_FORMS}];
uniform vec4 uB[${MAX_FORMS}];
uniform vec4 uC[${MAX_FORMS}];
uniform float uD[${MAX_FORMS}];
uniform vec3 uGround;
uniform vec4 uShadow;
uniform vec3 uClay[4];
uniform vec2 uSeed;
const vec3 LIGHT = vec3(-0.48, 0.62, 0.62);
vec2 rot(vec2 p, float a) {
float c = cos(a), s = sin(a);
return vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
}
vec2 local(vec2 p, int i) {
vec2 q = rot(p - uA[i].xy, uC[i].y);
q *= vec2(1.0 / (1.0 - uC[i].x), 1.0 - uC[i].x);
return rot(rot(q, -uC[i].y), uA[i].z);
}
float shape(vec2 q, int i, bool wobble) {
float r = uB[i].x;
float h = uA[i].w;
float k = mod(uB[i].y, 3.0);
float g = uB[i].w;
float w = wobble ? 1.0 + 0.06 * sin(2.0 * atan(q.y, q.x) + g) + 0.035 * sin(3.0 * atan(q.y, q.x) + g * 1.7) : 1.0;
if (k < 1.5) {
vec2 ab = vec2(h + r, r);
q.y *= 1.0 + 0.12 * sin(g * 2.3) * q.x / ab.x;
q.y += k * 0.14 * sin(g) * q.x * q.x / ab.x;
float k0 = length(q / ab);
return k0 * (k0 - 1.0) / length(q / (ab * ab)) * w;
}
float c = r * 0.6;
vec2 e = abs(q) - vec2(h + r * 0.7, r) + c;
return (length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - c) * w;
}
float shape(vec2 p, int i) {
return shape(local(p, i), i, true);
}
void main() {
float ratio = uResolution.x / uSize.x;
vec2 p = gl_FragCoord.xy / ratio;
float aa = 0.75 / ratio;
vec2 uv = gl_FragCoord.xy / uResolution;
vec3 ground = uGround * (1.03 - 0.07 * length(uv - vec2(0.25, 0.95)));
int near = -1;
float best = 1e9;
float shade = 0.0;
float own = 0.0;
for (int i = 0; i < ${MAX_FORMS}; i++) {
if (i >= uCount) break;
float r = uB[i].x;
float lift = uD[i];
vec2 off = p - uA[i].xy;
float reach = (uA[i].w + r) * 1.3 + r * 1.3 + lift * 9.5 + 9.0;
if (dot(off, off) > reach * reach) continue;
float tall = r * (mod(uB[i].y, 3.0) > 1.5 ? 0.45 : 0.75);
float d = shape(local(p, i), i, false);
vec2 away = vec2(0.48, -0.62) * (tall * 0.8 + lift * 1.4);
float fall = 1.0 - smoothstep(-r * 0.25 - lift, r * 0.7 + lift * 2.0, shape(local(p - away, i), i, false));
float crease = exp(-max(d, 0.0) / (1.2 + r * 0.06 + lift * 0.9)) * exp(-lift / 5.0);
float dark = max(fall * 0.5 * exp(-lift / 30.0), crease * (d > 0.0 ? 0.9 : 0.0));
shade = 1.0 - (1.0 - shade) * (1.0 - dark);
if (d < best) { best = d; near = i; own = dark; }
}
vec3 color = mix(ground, uShadow.rgb, clamp(shade * uShadow.a * 1.5, 0.0, 1.0));
if (near >= 0) {
int i = near;
float d = shape(p, i);
if (d < aa) {
float r = uB[i].x;
float slab = mod(uB[i].y, 3.0) > 1.5 ? 1.0 : 0.0;
float radius = r * mix(0.95, 0.45, slab);
vec2 grad = vec2(shape(p + vec2(1.5, 0.0), i) - shape(p - vec2(1.5, 0.0), i), shape(p + vec2(0.0, 1.5), i) - shape(p - vec2(0.0, 1.5), i)) / 3.0;
vec3 n = sbClayNormal(d, grad, radius);
vec2 q = rot(p - uA[i].xy, uA[i].z) - rot(uC[i].zw, uA[i].z);
vec2 dq = q / 24.0 + uB[i].w + uSeed;
float e = 0.35;
vec2 dent = vec2(sbFbm(dq + vec2(e, 0.0), uSeed, 2) - sbFbm(dq - vec2(e, 0.0), uSeed, 2), sbFbm(dq + vec2(0.0, e), uSeed, 2) - sbFbm(dq - vec2(0.0, e), uSeed, 2));
n = normalize(n + vec3(rot(dent, -uA[i].z) * mix(0.3, 0.5, slab) * n.z, 0.0));
int c = int(floor(uB[i].y / 3.0 + 0.01));
vec3 base = c == 0 ? uClay[0] : c == 1 ? uClay[1] : c == 2 ? uClay[2] : uClay[3];
vec3 lit = sbClayMatcap(n, sbClayThin(d, radius), base, uGround, LIGHT, 0.7);
float others = 1.0 - (1.0 - shade) / max(1.0 - own, 0.01);
float occl = 1.0 - others * 0.6 * smoothstep(-r, 0.0, -d) * uShadow.a;
color = mix(color, lit * occl, 1.0 - smoothstep(-aa, aa, d));
}
}
color += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
outColor = vec4(color, 1.0);
}
`;
