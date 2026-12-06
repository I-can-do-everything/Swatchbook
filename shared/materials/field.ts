/**
 * A grid of numbers over a canvas region, one per pixel: a coverage mask, a distance field or a
 * density. The canvas recipes for clay and ink build their look from these.
 */
export interface Field {
  readonly width: number;
  readonly height: number;
  readonly data: Float32Array;
}

export function createField(width: number, height: number): Field {
  const w = Math.max(1, Math.ceil(width));
  const h = Math.max(1, Math.ceil(height));
  return { width: w, height: h, data: new Float32Array(w * h) };
}

/** A scratch 2D context of at least the given size. */
export function scratchContext(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('A 2D canvas is not available.');
  return context;
}

/**
 * Rasterizes `path` into a coverage mask, `scale` mask pixels per path unit. The canvas
 * antialiases the edge, so edge pixels hold partial coverage.
 */
export function maskFromPath(path: Path2D, width: number, height: number, scale = 1): Field {
  const field = createField(width * scale, height * scale);
  const context = scratchContext(field.width, field.height);
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.fill(path);
  const pixels = context.getImageData(0, 0, field.width, field.height).data;
  for (let index = 0; index < field.data.length; index++) {
    field.data[index] = (pixels[index * 4 + 3] ?? 0) / 255;
  }
  return field;
}

function boxPass(
  source: Float32Array,
  target: Float32Array,
  length: number,
  stride: number,
  count: number,
  step: number,
  radius: number,
): void {
  const span = radius * 2 + 1;
  for (let line = 0; line < count; line++) {
    const base = line * step;
    let sum = 0;
    // Outside the field counts as empty, so a mask fades out at the border instead of smearing.
    for (let index = 0; index <= radius && index < length; index++)
      sum += source[base + index * stride] ?? 0;
    for (let index = 0; index < length; index++) {
      target[base + index * stride] = sum / span;
      const add = index + radius + 1;
      const remove = index - radius;
      if (add < length) sum += source[base + add * stride] ?? 0;
      if (remove >= 0) sum -= source[base + remove * stride] ?? 0;
    }
  }
}

/**
 * Blurs a field in place with repeated box blurs, which approach a Gaussian. Three passes of
 * radius r come close to a Gaussian with sigma r.
 */
export function blurField(field: Field, radius: number, passes = 3): Field {
  const r = Math.max(0, Math.round(radius));
  if (r === 0) return field;
  const { width, height, data } = field;
  const spare = new Float32Array(data.length);
  for (let pass = 0; pass < passes; pass++) {
    boxPass(data, spare, width, 1, height, width, r);
    boxPass(spare, data, height, width, width, 1, r);
  }
  return field;
}

/**
 * For each pixel inside a mask, the distance in pixels to the nearest pixel outside it; zero
 * outside. A two-pass chamfer transform with 1 and √2 steps (Borgefors), then nudged by the
 * edge coverage so antialiased edges give fractional distances. Beyond the field counts as outside
 * the mask, or, with `openBorder`, as part of it, so a mask can be inverted to measure distance
 * outside a shape without its border reading as an edge.
 */
export function insideDistance(mask: Field, threshold = 0.5, openBorder = false): Field {
  const { width, height } = mask;
  const out = createField(width, height);
  const d = out.data;
  const big = width + height;
  for (let index = 0; index < d.length; index++)
    d[index] = (mask.data[index] ?? 0) >= threshold ? big : 0;
  const diagonal = Math.SQRT2;
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height ? (openBorder ? big : 0) : (d[y * width + x] ?? 0);
  // The forward pass carries distances down and right from the neighbors already visited, and
  // the backward pass, the same steps mirrored, carries them up and left.
  for (const step of [1, -1]) {
    for (let row = 0; row < height; row++) {
      const y = step > 0 ? row : height - 1 - row;
      for (let column = 0; column < width; column++) {
        const x = step > 0 ? column : width - 1 - column;
        const index = y * width + x;
        const value = d[index] ?? 0;
        if (value === 0) continue;
        d[index] = Math.min(
          value,
          at(x - step, y) + 1,
          at(x, y - step) + 1,
          at(x - step, y - step) + diagonal,
          at(x + step, y - step) + diagonal,
        );
      }
    }
  }
  for (let index = 0; index < d.length; index++) {
    const coverage = mask.data[index] ?? 0;
    d[index] = (d[index] ?? 0) > 0 ? (d[index] ?? 0) - 0.5 + coverage * 0.5 : coverage * 0.5;
  }
  return out;
}

/** Bilinear sample of a field, clamped at the border. */
export function sampleField(field: Field, x: number, y: number): number {
  const { width, height, data } = field;
  const fx = Math.min(Math.max(x, 0), width - 1);
  const fy = Math.min(Math.max(y, 0), height - 1);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(x0 + 1, width - 1);
  const y1 = Math.min(y0 + 1, height - 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const a = data[y0 * width + x0] ?? 0;
  const b = data[y0 * width + x1] ?? 0;
  const c = data[y1 * width + x0] ?? 0;
  const e = data[y1 * width + x1] ?? 0;
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + e) * tx * ty;
}
