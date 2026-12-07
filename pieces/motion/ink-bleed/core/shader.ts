import { linkGlsl, noiseGlsl } from '../../../../shared/materials/glsl';
import { inkGlsl } from '../../../../shared/materials/ink-glsl';
import { MAX_DROPS, SPREAD } from './layout';

/*
 * One shader, drawn twice. Coordinates are CSS pixels with y up (GLSL's way).
 *
 * `spread` is when the ink from drop `i` reaches a point: its start plus the distance to the drop
 * to a power, so the front slows as it goes. The distance is stretched along the paper's fibers
 * and bent by a slow unevenness of the sheet. The front the veil shows is also frayed by streaks
 * that run with the fibers, so it fingers out; the blooms are not, so the first and second
 * arrivals give each point a bloom and, where the two are close, one seam where two blooms met and
 * pushed pigment into a line, wandering a little off the meeting line as a real one does.
 *
 * With uMode 0 it writes the first arrival as a grey level for the veil above the text: 0.5 over
 * (2 - 1.5 t), so a brightness filter that falls in a straight line from 2 to 0.5 moves the
 * threshold through t in a straight line too. With uMode 1 it draws the dried wash: the wet area
 * is the text's box grown by a margin and worn by a slow unevenness, washed with the ink recipe
 * (crisp edge, dark dried rim, feathers on damp paper, granulation), thinner far from each drop,
 * with the seams and the two pigments mixing across them. Points too far past the wet area for
 * its feathers to reach are plain paper, and never wet in the map. Last, where the wash would leave the
 * text under 4.8 to 1, it is mixed back toward the paper until the text reaches it.
 */
export const FRAGMENT = `${linkGlsl(noiseGlsl, inkGlsl)}
uniform vec2 uSize;
uniform vec4 uBox;
uniform float uMargin;
uniform int uCount;
uniform vec4 uDrop[${MAX_DROPS}];
uniform float uPace;
uniform float uSpan;
uniform float uFiber;
uniform vec2 uSeed;
uniform vec3 uPaper;
uniform vec3 uWash;
uniform vec3 uAccent;
uniform vec3 uLetters;
uniform float uDark;
uniform float uLoad;
uniform int uMode;
vec2 spread(vec2 p, int i) {
vec2 dir = vec2(cos(uFiber), sin(uFiber));
vec2 side = vec2(-dir.y, dir.x);
vec2 v = p - uDrop[i].xy;
float d = length(vec2(dot(v, dir) / 1.25, dot(v, side)));
float s = float(i) * 17.0;
d *= 1.0 + 0.5 * (sbFbm(p / 140.0 + s, uSeed, 3) - 0.5);
float frayed = d * (1.0 + 0.16 * (sbFbm(vec2(dot(p, dir) / 30.0, dot(p, side) / 9.0) + s, uSeed + 3.0, 3) - 0.5));
return uDrop[i].z + uPace * pow(vec2(d, frayed) / uSpan, vec2(${SPREAD.toFixed(2)}));
}
float box(vec2 p) {
vec2 c = (uBox.xy + uBox.zw) * 0.5;
vec2 h = (uBox.zw - uBox.xy) * 0.5 + uMargin;
float r = min(uMargin * 1.6, min(h.x, h.y));
vec2 q = abs(p - c) - h + r;
return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float wet(vec2 p, float b) {
return b + (sbFbm(p / 130.0, uSeed + 11.0, 3) - 0.5) * uMargin * 1.5 + (sbFbm(p / 23.0, uSeed + 19.0, 2) - 0.5) * 5.0;
}
vec3 linear(vec3 c) {
return pow(max(c, 0.0), vec3(2.2));
}
float luminance(vec3 c) {
return dot(linear(c), vec3(0.2126, 0.7152, 0.0722));
}
void main() {
float ratio = uResolution.x / uSize.x;
vec2 p = gl_FragCoord.xy / ratio;
float aa = 0.75 / ratio;
float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
float b = box(p);
if (b > uMargin * 0.75 + 40.0) {
outColor = vec4(uMode == 0 ? vec3(1.0) : uPaper + dither, 1.0);
return;
}
float front = 9.0;
float t1 = 9.0;
float t2 = 9.0;
int i1 = 0;
int i2 = 0;
for (int i = 0; i < ${MAX_DROPS}; i++) {
if (i >= uCount) break;
vec2 t = spread(p, i);
front = min(front, t.y);
if (t.x < t1) { t2 = t1; i2 = i1; t1 = t.x; i1 = i; } else if (t.x < t2) { t2 = t.x; i2 = i; }
}
if (uMode == 0) {
float t = 0.08 + 0.84 * clamp(front, 0.0, 1.0);
outColor = vec4(vec3(0.5 / (2.0 - 1.5 * t) + dither), 1.0);
return;
}
float sd = wet(p, b);
vec2 n = vec2(box(p + vec2(1.0, 0.0)) - box(p - vec2(1.0, 0.0)), box(p + vec2(0.0, 1.0)) - box(p - vec2(0.0, 1.0)));
n /= max(length(n), 0.0001);
float density = sbInkWash(sd, n, p, uSeed, uFiber, 9.0, 0.85, mix(0.45, 0.25, uDark), uLoad, aa);
density *= 1.0 - 0.45 * smoothstep(0.0, 0.5, t1 - uDrop[i1].z);
float g = t2 - t1;
float w = max(fwidth(g), 0.00001) * ratio;
float inside = 1.0 - smoothstep(-2.0, 2.0, sd);
float wander = max(0.0, sbFbm(p / 7.0, uSeed + 41.0, 2) - 0.4) * 6.0 * w;
float seam = uCount > 1 ? (1.0 - smoothstep(0.0, 1.6 * w, abs(g - wander))) * inside : 0.0;
density += uLoad * 1.1 * seam;
vec3 c1 = uDrop[i1].w > 0.5 ? uAccent : uWash;
vec3 c2 = uDrop[i2].w > 0.5 ? uAccent : uWash;
vec3 pigment = mix(c1, c2, 0.5 * (1.0 - smoothstep(0.0, 8.0 * w, g)));
vec3 color = sbInkOver(uPaper, pigment, density, uDark);
float lt = luminance(uLetters);
float lc = luminance(color);
float lp = luminance(uPaper);
bool light = lt > lp;
float need = light ? (lt + 0.05) / 4.8 - 0.05 : 4.8 * (lt + 0.05) - 0.05;
float lack = light ? lc - need : need - lc;
if (lack > 0.0) color = pow(mix(linear(color), linear(uPaper), clamp(lack / max(abs(lp - lc), 0.0001), 0.0, 1.0)), vec3(1.0 / 2.2));
outColor = vec4(color + dither, 1.0);
}
`;
