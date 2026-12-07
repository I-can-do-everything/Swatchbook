import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { attributeName } from '../../shared/runtime/element.ts';
import {
  CATEGORIES,
  FRAMEWORKS,
  loadPieces,
  PIECES_DIR,
  type Piece,
  PLACEHOLDER_DESCRIPTION,
  pascalCase,
  ROOT,
} from '../lib/piece.ts';
import { CORE_BUDGET, measureCore } from '../lib/size.ts';
import { importSpecifiers, styleReferences } from '../lib/source.ts';

const pieces = loadPieces();
const read = (piece: Piece, file: string) => readFileSync(path.join(piece.dir, file), 'utf8');

const BARE_IMPORTS: Record<string, RegExp> = {
  core: /^$/,
  react: /^react$/,
  vue: /^vue$/,
  svelte: /^svelte(\/[a-z-]+)?$/,
  angular: /^@angular\/core$/,
  vanilla: /^$/,
};

function sourceFiles(piece: Piece): Array<[string, string]> {
  const files: Array<[string, string]> = [['core', piece.files.core]];
  for (const framework of FRAMEWORKS) files.push([framework, piece.files[framework]]);
  const coreDir = path.join(piece.dir, 'core');
  for (const extra of readdirSync(coreDir)) {
    const file = `core/${extra}`;
    if (/\.ts$/.test(extra) && file !== piece.files.core) files.push(['core', file]);
  }
  return files;
}

function resolveRelative(from: string, specifier: string): string | undefined {
  const target = path.resolve(path.dirname(from), specifier);
  const candidates = specifier.endsWith('.css') ? [target] : [`${target}.ts`, `${target}.tsx`];
  return candidates.find((candidate) => existsSync(candidate));
}

describe('the pieces folder', () => {
  // loadPieces, above, already throws on a stray folder or a folder without piece.json.
  it('holds only category folders of piece folders, with unique slugs', () => {
    if (!existsSync(PIECES_DIR)) return;
    for (const entry of readdirSync(PIECES_DIR).filter((name) => !name.startsWith('.'))) {
      expect(CATEGORIES, `pieces/${entry} is not a category`).toContain(entry);
      for (const folder of readdirSync(path.join(PIECES_DIR, entry))) {
        if (folder.startsWith('.')) continue;
        expect(
          existsSync(path.join(PIECES_DIR, entry, folder, 'piece.json')),
          `pieces/${entry}/${folder} has no piece.json`,
        ).toBe(true);
      }
    }
    const slugs = pieces.map((piece) => piece.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});

// The constants of the fract(sin(dot(...))) hash that circulates in shader demos. It is not
// ours, and it gives different answers on different GPUs; sbHash in shared/materials/glsl.ts
// (with sbDither for dithering) is the library's hash.
const BORROWED_HASH = /12\.9898|78\.233|43758\.5453/;

function textFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        /\.(ts|tsx|vue|svelte|css|glsl|html|tpl)$/.test(entry.name) &&
        !path.join(entry.parentPath, entry.name).includes(`${path.sep}node_modules${path.sep}`),
    )
    .map((entry) => path.join(entry.parentPath, entry.name));
}

describe('the shader code', () => {
  it('never uses the borrowed sin hash, under pieces/, shared/, the templates or the playground', () => {
    const roots = ['pieces', 'shared', 'tools/new-piece/templates', 'tools/playground'];
    const offenders = roots
      .flatMap((root) => textFiles(path.join(ROOT, root)))
      .filter((file) => BORROWED_HASH.test(readFileSync(file, 'utf8')))
      .map((file) => path.relative(ROOT, file));
    expect(offenders, 'use sbHash or sbDither from shared/materials/glsl.ts').toEqual([]);
  });
});

// Words the owner's writing rules ban, in any piece text a person reads.
const HYPE =
  /\b(revolutionary|game-changing|seamless(ly)?|effortless(ly)?|blazing|supercharge|unleash|unlock|elevate|next-level|cutting-edge|state-of-the-art|powerful|robust|delightful|magic(al)?|AI-powered)\b/i;

describe.each(pieces.map((piece) => [piece.id, piece] as const))('%s', (_, piece) => {
  const decorative = piece.template !== 'component';

  it('describes itself in its own words, not the placeholder or hype', () => {
    expect(piece.description, 'replace the placeholder description').not.toContain(
      PLACEHOLDER_DESCRIPTION,
    );
    for (const text of [piece.description, piece.accessibility.notes, piece.performance.notes]) {
      expect(text ?? '', 'plain words only').not.toMatch(HYPE);
    }
  });

  it('has every file the contract lists', () => {
    for (const file of Object.values(piece.files)) {
      expect(existsSync(path.join(piece.dir, file)), `${file} is missing`).toBe(true);
    }
  });

  it('imports only its own files, the shared code, its framework and three', () => {
    const three = piece.peerDependencies?.three !== undefined;
    for (const [kind, file] of sourceFiles(piece)) {
      const full = path.join(piece.dir, file);
      for (const specifier of importSpecifiers(readFileSync(full, 'utf8'))) {
        if (specifier.startsWith('.')) {
          // No extension on code imports: Turbopack, for one, does not map .js to a .ts file.
          expect(specifier, `${file}: relative code imports have no extension`).toMatch(
            /(\.css|\/[^./]+)$/,
          );
          const resolved = resolveRelative(full, specifier);
          expect(resolved, `${file}: ${specifier} does not exist`).toBeDefined();
          const inside = [piece.dir, path.join(ROOT, 'shared')].some((dir) =>
            (resolved ?? '').startsWith(dir + path.sep),
          );
          expect(inside, `${file}: ${specifier} is outside the piece and shared/`).toBe(true);
        } else if (/^three($|\/)/.test(specifier)) {
          expect(three, `${file} imports three but piece.json has no peer dependency`).toBe(true);
        } else {
          expect(specifier, `${file}: ${specifier} is a runtime dependency`).toMatch(
            BARE_IMPORTS[kind] ?? /^$/,
          );
        }
      }
    }
  });

  it('declares every prop in all five frameworks', () => {
    const source = Object.fromEntries(
      FRAMEWORKS.map((name) => [name, read(piece, piece.files[name])]),
    );
    const core = read(piece, piece.files.core);
    for (const prop of piece.props) {
      const { name } = prop;
      const pascal = pascalCase(name);
      if (decorative)
        expect(core, `core options lack ${name}`).toMatch(new RegExp(`\\b${name}\\??\\s*:`));
      expect(source.react, `React lacks ${name}`).toMatch(new RegExp(`\\b${name}\\b`));
      if (prop.bindable) {
        expect(source.react, `React lacks on${pascal}Change`).toContain(`on${pascal}Change`);
        expect(source.vue, `Vue lacks defineModel('${name}')`).toMatch(
          new RegExp(`defineModel(<[^>]*>)?\\(\\s*'${name}'`),
        );
        expect(source.svelte, `Svelte lacks a bindable ${name}`).toMatch(
          new RegExp(`\\b${name}\\s*=\\s*\\$bindable`),
        );
        expect(source.angular, `Angular lacks model ${name}`).toMatch(
          new RegExp(`readonly\\s+${name}\\s*=\\s*model\\b`),
        );
      } else {
        expect(source.vue, `Vue lacks ${name}`).toMatch(new RegExp(`\\b${name}\\??\\s*:`));
        expect(source.svelte, `Svelte lacks ${name}`).toMatch(new RegExp(`\\b${name}\\??\\s*:`));
        expect(source.angular, `Angular lacks input ${name}`).toMatch(
          new RegExp(`readonly\\s+${name}\\s*=\\s*input\\b`),
        );
      }
      expect(source.vanilla, `the custom element lacks a ${name} property`).toMatch(
        new RegExp(`get ${name}\\(`),
      );
      expect(source.vanilla, `the custom element does not observe ${attributeName(name)}`).toMatch(
        new RegExp(`'${attributeName(name)}'|\\b${name}:\\s*'(number|boolean|string)'`),
      );
    }
  });

  it('declares every event in all five frameworks', () => {
    for (const event of piece.events ?? []) {
      const { name } = event;
      expect(read(piece, piece.files.react)).toContain(`on${pascalCase(name)}`);
      expect(read(piece, piece.files.vue)).toMatch(new RegExp(`defineEmits[\\s\\S]*\\b${name}\\b`));
      expect(read(piece, piece.files.svelte)).toContain(`on${name.toLowerCase()}`);
      expect(read(piece, piece.files.angular)).toMatch(
        new RegExp(`readonly\\s+${name}\\s*=\\s*output\\b`),
      );
      expect(read(piece, piece.files.vanilla)).toContain(`'${name.toLowerCase()}'`);
    }
  });

  it('keeps its styles in the swatchbook layer, under its own class', () => {
    const css = read(piece, piece.files.css).replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css.trimStart().startsWith('@layer swatchbook')).toBe(true);
    expect(css).not.toMatch(/@import|url\(\s*['"]?(https?:|\/\/)/);
    const body = css.slice(css.indexOf('{') + 1, css.lastIndexOf('}'));
    const selectors = [...body.matchAll(/(^|[{};])\s*([^{};@]+?)\s*\{/g)].map((match) =>
      (match[2] ?? '').trim(),
    );
    for (const group of selectors) {
      if (/^(from|to|\d+%)/.test(group) || group === ':root') continue;
      for (const selector of group.split(',')) {
        expect(selector.trim(), 'every selector starts with the piece class').toMatch(
          new RegExp(`^\\.sb-${piece.slug}(?![\\w-])|^\\.sb-${piece.slug}__`),
        );
      }
    }
  });

  it("ships no font and inherits the page's", () => {
    const css = read(piece, piece.files.css).replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css, 'a piece declares no @font-face').not.toMatch(/@font-face/);
    for (const match of css.matchAll(/(?<![\w-])font(-family)?\s*:\s*([^;}]+)/g)) {
      expect((match[2] ?? '').trim(), 'fonts are inherited from the page').toBe('inherit');
    }
  });

  it('defines its custom properties on :root with the light and dark values from piece.json', () => {
    const css = read(piece, piece.files.css).replace(/\/\*[\s\S]*?\*\//g, '');
    // On :root, the defaults lose to a value set on the piece or on any parent.
    const blocks = [...css.matchAll(/:root\s*\{([^}]*)\}/g)].map((match) => match[1] ?? '');
    expect(blocks.length, 'one :root block for the custom property defaults').toBe(1);
    const block = blocks[0] ?? '';
    for (const variable of piece.cssVars) {
      expect(block).toContain(`${variable.name}: light-dark(${variable.light}, ${variable.dark})`);
    }
    for (const declaration of block
      .split(';')
      .map((line) => line.trim())
      .filter(Boolean)) {
      expect(declaration, ":root holds only this piece's custom properties").toMatch(
        new RegExp(`^--sb-${piece.slug}-`),
      );
    }
  });

  it('downloads nothing', () => {
    for (const [, file] of sourceFiles(piece)) {
      const source = read(piece, file).replaceAll('http://www.w3.org/', '');
      expect(source, `${file} fetches`).not.toMatch(/\bfetch\(|XMLHttpRequest|new\s+WebSocket/);
      expect(source, `${file} points at a URL`).not.toMatch(/https?:\/\//);
    }
  });

  it('imports on the server without touching browser APIs', async () => {
    expect(typeof window).toBe('undefined');
    const core = await import(path.join(piece.dir, piece.files.core));
    expect(core).toBeTypeOf('object');
    await import(path.join(piece.dir, piece.files.vanilla));
    await import(path.join(piece.dir, piece.files.react));
    await import(path.join(piece.dir, piece.files.vue));
    await import(path.join(piece.dir, piece.files.svelte));
    expect(typeof window).toBe('undefined');
  });

  it.runIf(decorative)('keeps the core defaults equal to piece.json', async () => {
    const core = (await import(path.join(piece.dir, piece.files.core))) as {
      defaults?: Record<string, unknown>;
    };
    expect(core.defaults, 'the core exports its defaults').toBeTypeOf('object');
    for (const prop of piece.props)
      expect(core.defaults?.[prop.name], prop.name).toBe(prop.default);
  });

  it('renders on the server in React, Vue and Svelte', async () => {
    const marker = `sb-${piece.slug}`;
    const { createElement } = await import('react');
    const { renderToString } = await import('react-dom/server');
    const react = (await import(path.join(piece.dir, piece.files.react))) as Record<string, never>;
    expect(renderToString(createElement(react[piece.pascal] ?? 'div'))).toContain(marker);

    const vue = await import('vue');
    const { renderToString: renderVue } = await import('vue/server-renderer');
    const sfc = (await import(path.join(piece.dir, piece.files.vue))) as { default: never };
    expect(await renderVue(vue.createSSRApp({ render: () => vue.h(sfc.default) }))).toContain(
      marker,
    );

    const { render } = await import('svelte/server');
    const svelte = (await import(path.join(piece.dir, piece.files.svelte))) as { default: never };
    expect(render(svelte.default, { props: {} }).body).toContain(marker);
  });

  it(`keeps its core within ${CORE_BUDGET / 1024} kB gzipped`, async () => {
    const size = await measureCore(piece);
    expect(size.total).toBeLessThanOrEqual(CORE_BUDGET);
    const recorded = piece.performance.coreBytes;
    if (recorded !== null && recorded !== undefined) {
      expect(Math.abs(recorded - size.total), 'piece.json coreBytes is out of date').toBeLessThan(
        64,
      );
    }
  });

  it('points Angular and Vue at the shared stylesheet', () => {
    const angular = styleReferences(read(piece, piece.files.angular));
    expect(angular).toContain(`../${piece.files.css}`);
    const vue = read(piece, piece.files.vue);
    expect(
      styleReferences(vue).includes(`../${piece.files.css}`) ||
        vue.includes(`'../${piece.files.css}'`),
    ).toBe(true);
  });
});
