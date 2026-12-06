import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { build, type Plugin, type Rollup } from 'vite';
import type { Piece } from './piece.ts';

/** The contract's limit for a piece's core, gzipped, not counting three. */
export const CORE_BUDGET = 12 * 1024;

export interface CoreSize {
  /** Minified core plus the shared runtime and WebGL code it imports, gzipped. */
  js: number;
  /** The piece's minified stylesheet, gzipped. */
  css: number;
  total: number;
}

const ENTRY = '\0swatchbook-size-entry';

/** One entry that ships the core and its stylesheet together, as an app would. */
function entryPlugin(core: string, css: string): Plugin {
  return {
    name: 'swatchbook-size-entry',
    resolveId: (id) => (id === ENTRY ? ENTRY : null),
    load: (id) =>
      id === ENTRY
        ? `import ${JSON.stringify(css)};\nexport * from ${JSON.stringify(core)};\n`
        : null,
  };
}

const gzip = (text: string | Uint8Array) => gzipSync(text, { level: 9 }).length;

/**
 * Bundles and fully minifies a piece's core and stylesheet the way an app would ship them, and
 * measures both. Vite's library mode keeps the whitespace of ES modules, so this is an ordinary
 * build with one entry whose exports are kept.
 */
export async function measureCore(piece: Piece): Promise<CoreSize> {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    root: piece.dir,
    plugins: [
      entryPlugin(path.join(piece.dir, piece.files.core), path.join(piece.dir, piece.files.css)),
    ],
    build: {
      write: false,
      minify: true,
      cssMinify: true,
      modulePreload: false,
      rollupOptions: {
        input: ENTRY,
        preserveEntrySignatures: 'strict',
        external: [/^three($|\/)/],
        output: { format: 'es' },
      },
    },
  });
  const outputs = (Array.isArray(result) ? result : [result]) as Rollup.RollupOutput[];
  const files = outputs.flatMap((output) => output.output);
  const code = files
    .filter((file): file is Rollup.OutputChunk => file.type === 'chunk')
    .map((chunk) => chunk.code)
    .join('\n');
  const styles = files
    .filter(
      (file): file is Rollup.OutputAsset => file.type === 'asset' && file.fileName.endsWith('.css'),
    )
    .map((asset) =>
      typeof asset.source === 'string' ? asset.source : new TextDecoder().decode(asset.source),
    )
    .join('\n');
  const js = gzip(code);
  const css = gzip(styles);
  return { js, css, total: js + css };
}
