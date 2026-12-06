import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Piece } from '../lib/piece.ts';
import { CORE_BUDGET, measureCore } from '../lib/size.ts';

const fixture = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixture');

describe('material recipes', () => {
  it('leave a piece built on paper, print and ink recipes under the core budget', async () => {
    const piece = {
      dir: fixture,
      files: { core: 'core/heavy.ts', css: 'core/heavy.css' },
    } as Piece;
    const size = await measureCore(piece);
    console.log(
      `A core on paper, print and ink recipes: ${size.total} bytes gzipped (${size.js} JavaScript, ${size.css} CSS)`,
    );
    expect(size.total).toBeLessThanOrEqual(CORE_BUDGET);
  }, 60_000);
});
