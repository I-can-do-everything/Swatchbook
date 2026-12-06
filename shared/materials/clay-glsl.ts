import { chunk } from './glsl';

/**
 * Clay for shaders, the twin of `clay.ts`. GLSL's y runs up, so `light` here has y up too: the
 * canvas `CLAY_LIGHT` becomes vec3(-0.48, 0.62, 0.62).
 *
 * - `vec3 sbClayNormal(float d, vec2 grad, float radius)`: the normal of a soft form from the
 *   signed distance `d` to its outline (negative inside, in pixels) and the gradient of `d`
 *   (take it by central differences of your distance function). The height is a quarter circle
 *   of `radius` pixels in from the edge. Keep `radius` under the shape's inner radius, and take
 *   the differences a few pixels apart: an exact distance function has a crease along the middle
 *   of a shape, and a wide difference smooths it the way the canvas version's blur does.
 * - `float sbClayThin(float d, float radius)`: 1 at the edge, falling to 0 a radius in.
 * - `vec3 sbClayMatcap(vec3 n, float thin, vec3 base, vec3 bounce, vec3 light, float warmth)`:
 *   wrapped diffuse, sky fill, ground bounce, a faint broad sheen and warm light through thin
 *   edges, as `clayColor` describes.
 * - `float sbClayContact(vec2 p, vec2 foot, float halfWidth, float lift)`: how dark the shadow is at
 *   `p` under a form whose base is centered at `foot`, `halfWidth` wide on each side and `lift`
 *   pixels above the surface; a tight core and a wide soft part, as `drawContactShadow` draws.
 */
export const clayGlsl = chunk(`
vec3 sbClayNormal(float d, vec2 grad, float radius) {
float k = 1.0 - clamp(-d / radius, 0.0, 1.0);
float slope = k / sqrt(max(1.0 - k * k, 0.04));
return normalize(vec3(grad * slope, 1.0));
}
float sbClayThin(float d, float radius) {
return 1.0 - clamp(-d / radius, 0.0, 1.0);
}
vec3 sbClayMatcap(vec3 n, float thin, vec3 base, vec3 bounce, vec3 light, float warmth) {
vec3 l = normalize(light);
float diffuse = max(0.0, (dot(n, l) + 0.5) / 1.5);
float sky = (0.1 + 0.26 * dot(bounce, vec3(0.2126, 0.7152, 0.0722))) * (1.0 + 0.4 * n.z);
float up = max(0.0, -n.y) * 0.22;
float sheen = pow(max(0.0, dot(n, normalize(l + vec3(0.0, 0.0, 1.0)))), 8.0) * 0.05;
float through = warmth * pow(thin, 1.5) * (1.0 - diffuse * 0.6);
float grey = dot(base, vec3(0.2126, 0.7152, 0.0722));
vec3 warm = (grey + (base - grey) * 1.6) * vec3(1.08, 0.97, 0.88);
vec3 lit = base * (diffuse * 0.82 + sky) + bounce * base * up + sheen;
return clamp(lit + (warm - base) * through * 0.9, 0.0, 1.0);
}
float sbClayContact(vec2 p, vec2 foot, float halfWidth, float lift) {
vec2 q = p - foot;
float wideX = halfWidth * (1.3 + lift * 0.012);
float wideY = halfWidth * 0.3 + lift * 0.45;
float coreX = halfWidth * (0.86 + lift * 0.006);
float coreY = max(1.5, halfWidth * 0.09 + lift * 0.25);
float wide = exp(-4.0 * dot(q / vec2(wideX, wideY), q / vec2(wideX, wideY))) * 0.4 * exp(-lift / 80.0);
float core = exp(-4.0 * dot(q / vec2(coreX, coreY), q / vec2(coreX, coreY))) * 0.9 * exp(-lift / 12.0);
return 1.0 - (1.0 - wide) * (1.0 - core);
}
`);
