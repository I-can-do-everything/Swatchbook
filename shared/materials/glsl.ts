/**
 * A piece of GLSL that other pieces of GLSL can depend on. Recipes export chunks, and a shader
 * pulls in what it uses with `linkGlsl`, which writes each chunk once, after what it needs.
 */
export interface GlslChunk {
  readonly source: string;
  readonly needs: readonly GlslChunk[];
}

export function chunk(source: string, ...needs: GlslChunk[]): GlslChunk {
  return { source, needs };
}

/** The source of `chunks` and everything they need, each once, in dependency order. */
export function linkGlsl(...chunks: GlslChunk[]): string {
  const done = new Set<GlslChunk>();
  const out: string[] = [];
  const visit = (item: GlslChunk) => {
    if (done.has(item)) return;
    done.add(item);
    for (const need of item.needs) visit(need);
    out.push(item.source.trim());
  };
  for (const item of chunks) visit(item);
  return `${out.join('\n')}\n`;
}

/**
 * The GLSL twin of `noise.ts`: the same pcg2d hash and quintic value noise, so a shader and a
 * canvas fallback given the same seed draw the same pattern. `seed` is a `NoiseSeed` uniform.
 */
export const noiseGlsl = chunk(`
float sbHash(ivec2 p) {
uvec2 v = uvec2(p) * 1664525u + 1013904223u;
v.x += v.y * 1664525u;
v.y += v.x * 1664525u;
v ^= v >> 16u;
v.x += v.y * 1664525u;
return float(v.x ^ (v.x >> 16u)) / 4294967296.0;
}
float sbNoise(vec2 p, vec2 seed) {
vec2 i = floor(p);
vec2 f = p - i;
vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
ivec2 c = ivec2(i) + ivec2(seed);
float a = sbHash(c);
float b = sbHash(c + ivec2(1, 0));
float d = sbHash(c + ivec2(0, 1));
float e = sbHash(c + ivec2(1, 1));
return a + (b - a) * u.x + (d - a) * u.y + (a - b - d + e) * u.x * u.y;
}
float sbFbm(vec2 p, vec2 seed, int octaves) {
float sum = 0.0, weight = 0.5, total = 0.0;
for (int o = 0; o < 6; o++) {
if (o >= octaves) break;
sum += weight * sbNoise(p, seed + vec2(float(o) * 131.0, float(o) * 71.0));
total += weight;
weight *= 0.5;
p *= 2.0;
}
return sum / total;
}
`);

/**
 * `float sbDither(vec2 fragCoord)`: a different offset of up to half a level of 8-bit color for
 * every pixel, added to a smooth gradient so it does not band. It uses the pcg2d hash, which,
 * unlike the common `fract(sin(dot(...)))` one-liner, gives the same answer on every GPU.
 */
export const ditherGlsl = chunk(
  `
float sbDither(vec2 fragCoord) {
return (sbHash(ivec2(fragCoord)) - 0.5) / 255.0;
}
`,
  noiseGlsl,
);
