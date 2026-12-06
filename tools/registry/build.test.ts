import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseSync } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FRAMEWORKS } from '../lib/piece.ts';
import { generatePiece } from '../new-piece/generate.ts';
import { buildRegistry, checkRegistry, type PieceRecord, type RegistryFile } from './build.ts';
import { relativeReferences } from './layout.ts';

const require = createRequire(import.meta.url);
const vue = require('@vue/compiler-sfc') as typeof import('@vue/compiler-sfc');
const svelte = require('svelte/compiler') as typeof import('svelte/compiler');

let root: string;
let out: string;

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(path.join(out, file), 'utf8')) as T;
}

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), 'sb-registry-test-'));
  const pieces = path.join(root, 'pieces');
  generatePiece({ name: 'Test sheet', category: 'backgrounds', material: 'paper', root: pieces });
  generatePiece({
    name: 'Test wash',
    category: 'heroes',
    material: 'ink',
    template: 'shader',
    root: pieces,
  });
  generatePiece({ name: 'Test toggle', category: 'components', material: 'print', root: pieces });
  out = path.join(root, 'registry');
  buildRegistry({ piecesDir: pieces, out, version: '1.2.3' });
}, 60_000);

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('buildRegistry', () => {
  it('lists every piece in the index with the frameworks and languages it ships', () => {
    const index = readJson<{
      version: string;
      pieces: Array<{ id: string; file: string; frameworks: Record<string, string[]> }>;
    }>('index.json');
    expect(index.version).toBe('1.2.3');
    expect(index.pieces.map((piece) => piece.id)).toEqual([
      'backgrounds/test-sheet',
      'components/test-toggle',
      'heroes/test-wash',
    ]);
    for (const piece of index.pieces) {
      expect(existsSync(path.join(out, piece.file))).toBe(true);
      expect(piece.frameworks).toEqual({
        react: ['ts', 'js'],
        vue: ['ts', 'js'],
        svelte: ['ts', 'js'],
        angular: ['ts'],
        vanilla: ['ts', 'js'],
      });
    }
  });

  it('gives each framework version a complete, self-consistent file set', () => {
    const shared = readJson<{ files: Record<string, RegistryFile[]> }>('shared.json');
    for (const slug of ['test-sheet', 'test-toggle', 'test-wash']) {
      const record = readJson<PieceRecord>(`pieces/${slug}.json`);
      for (const framework of FRAMEWORKS) {
        for (const [language, entry] of Object.entries(record.frameworks[framework])) {
          const own = record.files[language as 'ts' | 'js'];
          const sharedFiles = shared.files[language] ?? [];
          const installed = new Map(
            [...own, ...sharedFiles].map((file) => [file.path, file] as const),
          );
          const set = new Set([...entry.files, ...entry.shared, ...entry.examples]);
          for (const name of set) {
            const file = installed.get(name);
            expect(file, `${slug} ${framework} ${language} ${name}`).toBeDefined();
            if (!file) continue;
            expect(createHash('sha256').update(file.content).digest('hex')).toBe(file.sha256);
            for (const specifier of relativeReferences(file.content)) {
              const target = path.posix.join(path.posix.dirname(name), specifier);
              // usage.html names the built .js file, which is the .ts source here.
              const built = target.replace(/\.js$/, '.ts');
              const candidates = [target, built, `${target}.ts`, `${target}.tsx`];
              expect(
                candidates.some((candidate) => set.has(candidate)),
                `${slug} ${framework} ${language}: ${name} imports ${specifier}`,
              ).toBe(true);
            }
          }
        }
      }
    }
  });

  it('writes JavaScript that parses and compiles without TypeScript', () => {
    const shared = readJson<{ files: Record<string, RegistryFile[]> }>('shared.json');
    const files = [...(shared.files.js ?? [])];
    for (const slug of ['test-sheet', 'test-toggle', 'test-wash']) {
      files.push(...readJson<PieceRecord>(`pieces/${slug}.json`).files.js);
    }
    expect(files.some((file) => file.path.endsWith('.ts'))).toBe(false);
    for (const file of files) {
      // Without a build step a browser needs the extension, so the JavaScript files keep it.
      for (const specifier of relativeReferences(file.content)) {
        expect(specifier, `${file.path} imports ${specifier}`).toMatch(/\.(js|css)$/);
      }
      if (file.path.endsWith('.js') || file.path.endsWith('.jsx')) {
        const lang = file.path.endsWith('.jsx') ? 'jsx' : 'js';
        const result = parseSync(file.path, file.content, { lang, sourceType: 'module' });
        expect(result.errors, file.path).toEqual([]);
      } else if (file.path.endsWith('.vue')) {
        const { descriptor, errors } = vue.parse(file.content, { filename: file.path });
        expect(errors).toEqual([]);
        expect(descriptor.scriptSetup?.lang).toBeUndefined();
        expect(() => vue.compileScript(descriptor, { id: file.path })).not.toThrow();
      } else if (file.path.endsWith('.svelte')) {
        expect(() => svelte.compile(file.content, { filename: file.path })).not.toThrow();
      }
    }
  });

  it('keeps Vue runtime props in step with piece.json once the types are gone', () => {
    const record = readJson<PieceRecord>('pieces/test-sheet.json');
    const file = record.files.js.find((candidate) => candidate.path.endsWith('.vue'));
    const { descriptor } = vue.parse(file?.content ?? '');
    const compiled = vue.compileScript(descriptor, { id: 'test' });
    for (const prop of record.props) expect(compiled.content).toContain(`${prop.name}: `);

    const toggle = readJson<PieceRecord>('pieces/test-toggle.json');
    const toggleVue = toggle.files.js.find((candidate) => candidate.path.endsWith('.vue'));
    expect(toggleVue?.content).toContain("defineModel('pressed', { type: Boolean");
    expect(toggleVue?.content).toMatch(/defineProps\(\{\s+disabled: Boolean,/);
  });

  it('writes jsrepo manifests, with Angular only in the TypeScript one', () => {
    const ts = readJson<{ type: string; items: Array<{ name: string }> }>(
      'jsrepo/ts/registry.json',
    );
    const js = readJson<{ items: Array<{ name: string }> }>('jsrepo/js/registry.json');
    expect(ts.type).toBe('distributed');
    const tsNames = ts.items.map((item) => item.name);
    const jsNames = js.items.map((item) => item.name);
    for (const framework of FRAMEWORKS) {
      expect(tsNames).toContain(`test-wash-${framework}`);
      if (framework !== 'angular') expect(jsNames).toContain(`test-wash-${framework}`);
    }
    expect(jsNames).not.toContain('test-wash-angular');
    expect(tsNames).toEqual(
      expect.arrayContaining(['runtime', 'gl', 'materials', 'test-wash-core']),
    );
    const react = readJson<{
      registryDependencies: string[];
      dependencies: Array<{ name: string }>;
    }>('jsrepo/ts/test-wash-react.json');
    expect(react.registryDependencies).toEqual(expect.arrayContaining(['test-wash-core']));
    expect(react.dependencies.map((dependency) => dependency.name)).toContain('react');
    // Without types, a Svelte file has no import of svelte left for jsrepo to find.
    for (const framework of ['vue', 'svelte'] as const) {
      const item = readJson<{ dependencies?: Array<{ name: string }> }>(
        `jsrepo/js/test-wash-${framework}.json`,
      );
      expect(item.dependencies?.map((dependency) => dependency.name)).toContain(framework);
    }
  });

  it('writes self-contained shadcn items for the React versions', () => {
    const item = readJson<{
      files: Array<{ path: string; type: string; target: string; content: string }>;
    }>('shadcn/test-wash.json');
    const targets = new Set(item.files.map((file) => file.target));
    expect(item.files[0]?.type).toBe('registry:component');
    for (const file of item.files) {
      for (const specifier of relativeReferences(file.content)) {
        const target = path.posix.join(path.posix.dirname(file.target), specifier);
        expect(
          [target, `${target}.ts`, `${target}.tsx`].some((candidate) => targets.has(candidate)),
          `${file.target} imports ${specifier}`,
        ).toBe(true);
      }
    }
  });

  it('builds an index with no pieces', () => {
    const empty = mkdtempSync(path.join(tmpdir(), 'sb-registry-empty-'));
    try {
      const result = buildRegistry({ piecesDir: path.join(empty, 'pieces'), out: empty });
      expect(result.pieces).toBe(0);
      const index = JSON.parse(readFileSync(path.join(empty, 'index.json'), 'utf8'));
      expect(index.pieces).toEqual([]);
      expect(existsSync(path.join(empty, 'shared.json'))).toBe(true);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });

  it('ships the other core files a core imports', () => {
    const split = mkdtempSync(path.join(tmpdir(), 'sb-registry-split-'));
    try {
      const pieces = path.join(split, 'pieces');
      generatePiece({
        name: 'Test split',
        category: 'backgrounds',
        material: 'paper',
        root: pieces,
      });
      const core = path.join(pieces, 'backgrounds', 'test-split', 'core');
      writeFileSync(path.join(core, 'shape.ts'), 'export const SIDES = 6;\n');
      writeFileSync(path.join(core, 'unused.ts'), 'export const NOTHING = 0;\n');
      const entry = path.join(core, 'test-split.ts');
      writeFileSync(
        entry,
        `import { SIDES } from './shape';\n${readFileSync(entry, 'utf8')}\nSIDES;\n`,
      );
      const target = path.join(split, 'registry');
      buildRegistry({ piecesDir: pieces, out: target, jsrepo: false });
      const record = JSON.parse(
        readFileSync(path.join(target, 'pieces', 'test-split.json'), 'utf8'),
      ) as PieceRecord;
      for (const framework of FRAMEWORKS) {
        expect(record.frameworks[framework].ts?.files).toContain('core/shape.ts');
        expect(record.frameworks[framework].ts?.files).not.toContain('core/unused.ts');
      }
    } finally {
      rmSync(split, { recursive: true, force: true });
    }
  });

  it('checks that a built registry is current, and names what changed', () => {
    const pieces = path.join(root, 'pieces');
    const options = { piecesDir: pieces, out, version: '1.2.3', jsrepo: false };
    // The registry above was built with jsrepo; the check compares like with like.
    buildRegistry(options);
    expect(checkRegistry(options)).toEqual([]);
    const shared = path.join(out, 'shared.json');
    const before = readFileSync(shared, 'utf8');
    writeFileSync(shared, `${before} `);
    writeFileSync(path.join(out, 'pieces', 'gone.json'), '{}');
    expect(checkRegistry(options)).toEqual([
      'shared.json is out of date',
      'pieces/gone.json should not be there',
    ]);
    rmSync(path.join(out, 'pieces', 'gone.json'));
    writeFileSync(shared, before);
    rmSync(path.join(out, 'index.json'));
    expect(checkRegistry(options)).toEqual(['index.json is missing']);
    buildRegistry({ piecesDir: pieces, out, version: '1.2.3' });
  });
});
