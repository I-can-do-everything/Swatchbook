import { readFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { build, type Rollup } from 'vite';
import type { Piece } from './piece.ts';

/** The contract's limit for a piece's core, gzipped, not counting three. */
export const CORE_BUDGET = 12 * 1024;

export interface CoreSize {
  /** Minified core plus the shared runtime and WebGL code it imports, gzipped. */
  js: number;
  /** The piece's stylesheet, gzipped. */
  css: number;
  total: number;
}

/** Bundles a piece's core the way an app would ship it, and measures it. */
export async function measureCore(piece: Piece): Promise<CoreSize> {
  const entry = path.join(piece.dir, piece.files.core);
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    root: piece.dir,
    build: {
      write: false,
      minify: true,
      lib: { entry, formats: ['es'], fileName: 'core' },
      rollupOptions: { external: [/^three($|\/)/] },
    },
  });
  const outputs = (Array.isArray(result) ? result : [result]) as Rollup.RollupOutput[];
  const code = outputs
    .flatMap((output) => output.output)
    .filter((chunk): chunk is Rollup.OutputChunk => chunk.type === 'chunk')
    .map((chunk) => chunk.code)
    .join('\n');
  const css = readFileSync(path.join(piece.dir, piece.files.css), 'utf8');
  const js = gzipSync(code, { level: 9 }).length;
  const cssSize = gzipSync(css, { level: 9 }).length;
  return { js, css: cssSize, total: js + cssSize };
}
