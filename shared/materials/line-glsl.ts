import { chunk } from './glsl';

/**
 * Antialiased strokes of constant width from signed distances. Work in CSS pixels and pass `aa`,
 * the size of one device pixel in those units (`1.0 / ratio`, or `fwidth` of the coordinate), so
 * a 1 px line covers exactly what it should at any ratio.
 *
 * - `float sbCover(float d, float aa)`: coverage of a pixel whose center is `d` outside a shape.
 * - `float sbStroke(float d, float width, float aa)`: a line `width` wide centered on the
 *   distance-0 curve. Lines thinner than a device pixel keep the width of one and fade instead,
 *   so a hairline stays continuous instead of breaking into dots.
 * - `float sbSegment(vec2 p, vec2 a, vec2 b)`: distance to a segment; stroked, it has round caps.
 * - `float sbSegmentButt(vec2 p, vec2 a, vec2 b, float width, float aa)`: a stroked segment with
 *   butt caps, ending exactly at `a` and `b`.
 * - `float sbHatch(vec2 p, float angle, float spacing, float width, float aa)`: parallel lines.
 * - `float sbHatchTone(vec2 p, float tone, float spacing, float width, float aa)`: crossed hatch
 *   building a tone from 0 to 1 in layers, as `hatchLayers` does.
 */
export const lineGlsl = chunk(`
float sbCover(float d, float aa) {
return clamp(0.5 - d / aa, 0.0, 1.0);
}
float sbStroke(float d, float width, float aa) {
float w = max(width, aa);
return sbCover(abs(d) - w * 0.5, aa) * min(1.0, width / aa);
}
float sbSegment(vec2 p, vec2 a, vec2 b) {
vec2 pa = p - a, ba = b - a;
float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
return length(pa - ba * h);
}
float sbSegmentButt(vec2 p, vec2 a, vec2 b, float width, float aa) {
vec2 ba = b - a;
float len = length(ba);
vec2 dir = ba / max(len, 1e-6);
vec2 q = p - a;
float along = dot(q, dir);
float across = dot(q, vec2(-dir.y, dir.x));
return sbStroke(across, width, aa) * sbCover(abs(along - len * 0.5) - len * 0.5, aa);
}
float sbHatch(vec2 p, float angle, float spacing, float width, float aa) {
float t = dot(p, vec2(-sin(angle), cos(angle))) / spacing;
return sbStroke((fract(t + 0.5) - 0.5) * spacing, width, aa);
}
float sbHatchTone(vec2 p, float tone, float spacing, float width, float aa) {
float c = sbHatch(p, 0.7854, spacing, width, aa) * step(0.12, tone);
c = max(c, sbHatch(p, 2.3562, spacing, width, aa) * step(0.38, tone));
c = max(c, sbHatch(p, 0.0, spacing, width, aa) * step(0.62, tone));
return max(c, sbHatch(p, 1.5708, spacing, width, aa) * step(0.84, tone));
}
`);
