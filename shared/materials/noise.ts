import type { Random } from '../runtime/random';

/**
 * Where a texture's lattice starts. Two integers drawn from the piece's seeded random, so the
 * same seed always gives the same texture, and the GLSL functions in `glsl` take the same pair as
 * a uniform and draw the same pattern on the GPU.
 */
export type NoiseSeed = readonly [number, number];

export function noiseSeed(random: Random): NoiseSeed {
  return [random.int(-65536, 65536), random.int(-65536, 65536)];
}

const K = 1664525;
const C = 1013904223;

/**
 * The pcg2d integer hash (Jarzynski and Olano, "Hash Functions for GPU Rendering", 2020), written
 * with 32-bit integer steps so it gives exactly what the GLSL version gives. Returns [0, 1).
 */
export function hash2(x: number, y: number): number {
  let a = (Math.imul(x, K) + C) >>> 0;
  let b = (Math.imul(y, K) + C) >>> 0;
  a = (a + Math.imul(b, K)) >>> 0;
  b = (b + Math.imul(a, K)) >>> 0;
  a ^= a >>> 16;
  b ^= b >>> 16;
  a = (a + Math.imul(b, K)) >>> 0;
  // XOR gives a signed 32-bit result in JavaScript; read it back as unsigned, as GLSL's uint is.
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
}

const wrap = (value: number, period: number) =>
  period > 0 ? ((value % period) + period) % period : value;

/**
 * Value noise with quintic interpolation, from 0 to 1. With a `period` (in lattice cells) the
 * noise repeats, so a texture tile made from it has no seam.
 */
export function valueNoise(x: number, y: number, seed: NoiseSeed, period = 0): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const x0 = wrap(ix, period) + seed[0];
  const y0 = wrap(iy, period) + seed[1];
  const x1 = wrap(ix + 1, period) + seed[0];
  const y1 = wrap(iy + 1, period) + seed[1];
  const a = hash2(x0, y0);
  const b = hash2(x1, y0);
  const c = hash2(x0, y1);
  const d = hash2(x1, y1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/**
 * Fractal sum of value noise, from 0 to 1. Each octave doubles the frequency, halves the weight
 * and moves to another part of the lattice so the octaves do not line up.
 */
export function fbm(x: number, y: number, seed: NoiseSeed, octaves = 4, period = 0): number {
  let sum = 0;
  let weight = 0.5;
  let total = 0;
  let scale = 1;
  for (let octave = 0; octave < octaves; octave++) {
    const shifted: NoiseSeed = [seed[0] + octave * 131, seed[1] + octave * 71];
    sum += weight * valueNoise(x * scale, y * scale, shifted, period * scale);
    total += weight;
    weight *= 0.5;
    scale *= 2;
  }
  return sum / total;
}
