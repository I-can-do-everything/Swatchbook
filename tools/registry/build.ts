import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  CATEGORIES,
  FRAMEWORKS,
  type Framework,
  loadPieces,
  MATERIALS,
  type Piece,
  type PieceJson,
  ROOT,
} from '../lib/piece.ts';
import { styleReferences } from '../lib/source.ts';
import { entryOf, usageSnippet } from '../lib/usage.ts';
import { toJavaScript } from './javascript.ts';
import { installPath, relativeReferences, resolveReference, rewriteForInstall } from './layout.ts';

/** Bumped when the shape of the files below changes in a way an installer must know about. */
export const FORMAT_VERSION = 1;

// The files and folders the builder owns inside the registry folder.
const OWNED = ['index.json', 'shared.json', 'pieces', 'jsrepo', 'shadcn'];

export const LANGUAGES = ['ts', 'js'] as const;
export type Language = (typeof LANGUAGES)[number];

/** npm packages each framework version needs, with the ranges the harness apps test. */
export const FRAMEWORK_PACKAGES: Record<Framework, Record<string, string>> = {
  react: { react: '^19.0.0' },
  vue: { vue: '^3.5.0' },
  svelte: { svelte: '^5.0.0' },
  angular: { '@angular/core': '^22.0.0' },
  vanilla: {},
};

const HOMEPAGE = 'https://github.com/I-can-do-everything/Swatchbook';

export interface RegistryFile {
  /** Where the file goes, relative to the install folder. */
  path: string;
  /** Where the file lives in this repository. */
  source: string;
  sha256: string;
  /** The file as installed: relative imports already point at the installed layout. */
  content: string;
}

export interface FrameworkEntry {
  /** The installed file to import, and the name it exports. */
  entry: string;
  export: string;
  /** Installed paths of the piece's own files, entry first. */
  files: string[];
  /** Installed paths of the shared files this version imports; their content is in shared.json. */
  shared: string[];
  /** Files that show usage and are not needed at run time. */
  examples: string[];
}

export interface PieceRecord extends PieceJson {
  formatVersion: number;
  id: string;
  screenshots: { light: string; dark: string } | null;
  usage: Record<Framework, string>;
  dependencies: Record<Framework, Record<string, string>>;
  frameworks: Record<Framework, Partial<Record<Language, FrameworkEntry>>>;
  files: Record<Language, RegistryFile[]>;
}

export interface BuildOptions {
  /** The folder that holds pieces/<category>/<slug>; the repository's by default. */
  piecesDir?: string;
  /** Where to write the registry; `registry/` by default. */
  out?: string;
  /** The version written into the manifests. */
  version?: string;
  /** Also write the jsrepo manifests, which runs the jsrepo command-line tool. */
  jsrepo?: boolean;
}

export interface BuildResult {
  out: string;
  pieces: number;
  files: string[];
}

function sha256(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

function writeJson(file: string, value: unknown): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

/** Every shared file a piece may import, by repository path. Tests and test helpers stay out. */
function sharedSources(): Map<string, string> {
  const files = new Map<string, string>();
  for (const folder of ['shared/runtime', 'shared/gl', 'shared/materials']) {
    const dir = path.join(ROOT, folder);
    for (const name of readdirSync(dir).sort()) {
      if (!name.endsWith('.ts') || name.endsWith('.test.ts')) continue;
      files.set(`${folder}/${name}`, readFileSync(path.join(dir, name), 'utf8'));
    }
  }
  return files;
}

function pieceSources(piece: Piece): Map<string, string> {
  const files = new Map<string, string>();
  const base = `pieces/${piece.category}/${piece.slug}`;
  for (const relative of Object.values(piece.files)) {
    files.set(`${base}/${relative}`, readFileSync(path.join(piece.dir, relative), 'utf8'));
  }
  // A core may be split over more files in core/, as the contract allows; they ship when imported.
  for (const name of readdirSync(path.join(piece.dir, 'core')).sort()) {
    const relative = `core/${name}`;
    if (!/\.tsx?$/.test(name) || name.endsWith('.test.ts') || files.has(`${base}/${relative}`)) {
      continue;
    }
    files.set(`${base}/${relative}`, readFileSync(path.join(piece.dir, relative), 'utf8'));
  }
  return files;
}

/** Finds the file an extensionless specifier names, the way a bundler would. */
function lookup(files: Map<string, string>, repoPath: string): string | undefined {
  if (files.has(repoPath)) return repoPath;
  for (const extension of ['.ts', '.tsx', '.js', '.jsx']) {
    if (files.has(`${repoPath}${extension}`)) return `${repoPath}${extension}`;
  }
  return undefined;
}

/** The entry file plus everything it imports, directly or not, in import order. */
function closure(files: Map<string, string>, entry: string): string[] {
  const seen: string[] = [];
  const visit = (file: string): void => {
    if (seen.includes(file)) return;
    seen.push(file);
    for (const specifier of relativeReferences(files.get(file) ?? '')) {
      const target = lookup(files, resolveReference(file, specifier));
      if (!target) throw new Error(`${file} imports ${specifier}, which does not exist`);
      visit(target);
    }
  };
  visit(entry);
  return seen;
}

function formatWithBiome(dir: string): void {
  const biome = path.join(ROOT, 'node_modules/.bin/biome');
  execFileSync(
    biome,
    ['format', '--write', `--config-path=${ROOT}`, '--vcs-use-ignore-file=false', '.'],
    { cwd: dir, stdio: 'pipe' },
  );
}

function writeTree(dir: string, files: Map<string, string>): void {
  for (const [file, content] of files) {
    const target = path.join(dir, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

function readTree(dir: string, names: Iterable<string>): Map<string, string> {
  const files = new Map<string, string>();
  for (const name of names) files.set(name, readFileSync(path.join(dir, name), 'utf8'));
  return files;
}

interface Variant {
  language: Language;
  /** Repository path in this language for each TypeScript source path, or null if it has none. */
  rename: Map<string, string | null>;
  files: Map<string, string>;
}

function makeVariants(stage: string, sources: Map<string, string>, owners: Map<string, Piece>) {
  const ts: Variant = {
    language: 'ts',
    rename: new Map([...sources.keys()].map((file) => [file, file])),
    files: sources,
  };
  writeTree(path.join(stage, 'ts'), sources);

  const rename = new Map<string, string | null>();
  const converted = new Map<string, string>();
  for (const [file, source] of sources) {
    const result = toJavaScript(file, source, owners.get(file));
    rename.set(file, result?.file ?? null);
    if (result) converted.set(result.file, result.source);
  }
  const jsDir = path.join(stage, 'js');
  writeTree(jsDir, converted);
  formatWithBiome(jsDir);
  const js: Variant = { language: 'js', rename, files: readTree(jsDir, converted.keys()) };
  return { ts, js };
}

function registryFile(file: string, files: Map<string, string>): RegistryFile {
  const content = rewriteForInstall(file, files.get(file) ?? '');
  return { path: installPath(file), source: file, sha256: sha256(content), content };
}

function frameworkPackages(piece: PieceJson, framework: Framework): Record<string, string> {
  return { ...FRAMEWORK_PACKAGES[framework], ...(piece.peerDependencies ?? {}) };
}

function screenshots(piece: Piece): PieceRecord['screenshots'] {
  const base = `pieces/${piece.category}/${piece.slug}`;
  const light = path.join(piece.dir, 'screenshot-light.webp');
  const dark = path.join(piece.dir, 'screenshot-dark.webp');
  if (!existsSync(light) || !existsSync(dark)) return null;
  return { light: `${base}/screenshot-light.webp`, dark: `${base}/screenshot-dark.webp` };
}

/** The repository files one framework version needs, entry first, or null if it has none. */
function frameworkFiles(variant: Variant, piece: Piece, framework: Framework): string[] | null {
  const base = `pieces/${piece.category}/${piece.slug}`;
  const entry = variant.rename.get(`${base}/${piece.files[framework]}`);
  if (!entry) return null;
  const needed = closure(variant.files, entry);
  // The custom element does not import its stylesheet (plain HTML links it), so add it here.
  const css = `${base}/${piece.files.css}`;
  if (!needed.includes(css)) needed.push(css);
  return needed;
}

function frameworkEntry(
  piece: Piece,
  framework: Framework,
  needed: string[],
  examples: string[],
): FrameworkEntry {
  const base = `pieces/${piece.category}/${piece.slug}/`;
  return {
    entry: installPath(needed[0] ?? ''),
    export: entryOf(piece, framework).name,
    files: needed.filter((file) => file.startsWith(base)).map(installPath),
    shared: needed.filter((file) => file.startsWith('shared/')).map(installPath),
    examples: examples.map(installPath),
  };
}

/**
 * The repository files each framework version of each piece needs, entry first, in TypeScript.
 * The README generator lists these without building the whole registry.
 */
export function frameworkSources(
  pieces: Piece[],
): Map<string, Partial<Record<Framework, string[]>>> {
  const sources = sharedSources();
  for (const piece of pieces) {
    for (const [file, source] of pieceSources(piece)) sources.set(file, source);
  }
  const variant: Variant = {
    language: 'ts',
    rename: new Map([...sources.keys()].map((file) => [file, file])),
    files: sources,
  };
  const result = new Map<string, Partial<Record<Framework, string[]>>>();
  for (const piece of pieces) {
    const entries: Partial<Record<Framework, string[]>> = {};
    for (const framework of FRAMEWORKS) {
      const needed = frameworkFiles(variant, piece, framework);
      if (needed) entries[framework] = needed;
    }
    result.set(piece.id, entries);
  }
  return result;
}

function pieceRecord(piece: Piece, variants: Variant[]): PieceRecord {
  const { $schema: _, ...json } = JSON.parse(
    readFileSync(path.join(piece.dir, 'piece.json'), 'utf8'),
  ) as PieceJson & { $schema?: string };
  const base = `pieces/${piece.category}/${piece.slug}`;
  const frameworks = {} as PieceRecord['frameworks'];
  const files = {} as PieceRecord['files'];
  for (const variant of variants) {
    const own = new Map<string, RegistryFile>();
    for (const framework of FRAMEWORKS) {
      frameworks[framework] ??= {};
      const needed = frameworkFiles(variant, piece, framework);
      if (!needed) continue;
      const usage = variant.rename.get(`${base}/${piece.files.usage}`);
      const examples = framework === 'vanilla' && usage ? [usage] : [];
      for (const file of [...needed, ...examples]) {
        if (file.startsWith(`${base}/`)) own.set(file, registryFile(file, variant.files));
      }
      frameworks[framework][variant.language] = frameworkEntry(piece, framework, needed, examples);
    }
    files[variant.language] = [...own.values()].sort((a, b) => a.path.localeCompare(b.path));
  }
  return {
    formatVersion: FORMAT_VERSION,
    id: piece.id,
    ...json,
    screenshots: screenshots(piece),
    usage: Object.fromEntries(
      FRAMEWORKS.map((framework) => [framework, usageSnippet(piece, framework)]),
    ) as Record<Framework, string>,
    dependencies: Object.fromEntries(
      FRAMEWORKS.map((framework) => [framework, frameworkPackages(piece, framework)]),
    ) as Record<Framework, Record<string, string>>,
    frameworks,
    files,
  };
}

function sharedRecord(variants: Variant[]) {
  const files = {} as Record<Language, RegistryFile[]>;
  for (const variant of variants) {
    files[variant.language] = [...variant.files.keys()]
      .filter((file) => file.startsWith('shared/'))
      .sort()
      .map((file) => registryFile(file, variant.files));
  }
  return { formatVersion: FORMAT_VERSION, files };
}

function indexRecord(pieces: Piece[], records: PieceRecord[], version: string) {
  return {
    formatVersion: FORMAT_VERSION,
    name: 'swatchbook',
    version,
    homepage: HOMEPAGE,
    license: 'MIT',
    frameworks: FRAMEWORKS,
    languages: LANGUAGES,
    categories: CATEGORIES,
    materials: MATERIALS,
    installDir: 'src/swatchbook',
    shared: 'shared.json',
    pieces: records.map((record, index) => ({
      id: record.id,
      slug: record.slug,
      name: record.name,
      category: record.category,
      material: record.material,
      description: record.description,
      added: record.added,
      animated: record.animated,
      template: record.template,
      role: record.accessibility.role,
      peerDependencies: record.peerDependencies ?? {},
      screenshots: record.screenshots,
      frameworks: Object.fromEntries(
        FRAMEWORKS.map((framework) => [framework, Object.keys(record.frameworks[framework])]),
      ),
      coreBytes: pieces[index]?.performance.coreBytes ?? null,
      mainThread: pieces[index]?.performance.mainThread?.values ?? null,
      file: `pieces/${record.slug}.json`,
    })),
  };
}

/** jsrepo builds its own manifest, so it gets a staged copy of the sources and a config. */
function buildJsrepo(
  stage: string,
  variant: Variant,
  pieces: Piece[],
  out: string,
  version: string,
) {
  const dir = path.join(stage, variant.language);
  const jsrepoApi = pathToFileURL(createRequire(import.meta.url).resolve('jsrepo')).href;
  const jsrepoOutputs = pathToFileURL(
    createRequire(import.meta.url).resolve('jsrepo/outputs'),
  ).href;
  const three = pieces.find((piece) => piece.peerDependencies?.three)?.peerDependencies?.three;
  const dependencies: Record<string, string> = {
    ...FRAMEWORK_PACKAGES.react,
    ...FRAMEWORK_PACKAGES.vue,
    ...FRAMEWORK_PACKAGES.svelte,
    ...FRAMEWORK_PACKAGES.angular,
    ...(three ? { three } : {}),
  };
  writeJson(path.join(dir, 'package.json'), {
    name: 'swatchbook-registry-stage',
    private: true,
    type: 'module',
    dependencies,
  });
  const items: unknown[] = [
    {
      name: 'runtime',
      type: 'swatchbook',
      add: 'when-needed',
      files: [{ path: 'shared/runtime' }],
    },
    { name: 'gl', type: 'swatchbook', add: 'when-needed', files: [{ path: 'shared/gl' }] },
    {
      name: 'materials',
      type: 'swatchbook',
      add: 'when-needed',
      files: [{ path: 'shared/materials' }],
    },
  ];
  for (const piece of pieces) {
    const base = `pieces/${piece.category}/${piece.slug}`;
    items.push({
      name: `${piece.slug}-core`,
      title: `${piece.name} core`,
      description: `The framework-free core of ${piece.name}, used by every framework version.`,
      type: 'swatchbook',
      add: 'when-needed',
      files: [{ path: `${base}/core` }],
    });
    for (const framework of FRAMEWORKS) {
      const entry = variant.rename.get(`${base}/${piece.files[framework]}`);
      if (!entry) continue;
      const files: unknown[] = [{ path: entry }];
      const usage = variant.rename.get(`${base}/${piece.files.usage}`);
      if (framework === 'vanilla' && usage) files.push({ path: usage, role: 'example' });
      items.push({
        name: `${piece.slug}-${framework}`,
        title: `${piece.name} (${framework})`,
        description: piece.description,
        type: 'swatchbook',
        categories: [piece.category, piece.material, framework],
        files,
        // Listed by hand because jsrepo finds packages through imports, and a Vue or Svelte file
        // can use its framework without importing it once the types are removed.
        dependencies: Object.entries(frameworkPackages(piece, framework)).map(
          ([name, version]) => ({ ecosystem: 'js', name, version }),
        ),
      });
    }
  }
  const config = {
    registry: {
      name: 'swatchbook',
      description: 'Front-end pieces for React, Vue, Svelte, Angular and plain HTML.',
      version,
      homepage: HOMEPAGE,
      repository: HOMEPAGE,
      bugs: `${HOMEPAGE}/issues`,
      authors: ['Murtaza Qureshi'],
      tags: ['react', 'vue', 'svelte', 'angular', 'web-components', 'webgl'],
      defaultPaths: { swatchbook: 'src/swatchbook' },
      items,
    },
  };
  // jsrepo rewrites imports but not Angular's styleUrl, so that one is written as installed.
  for (const piece of pieces) {
    const file = variant.rename.get(
      `pieces/${piece.category}/${piece.slug}/${piece.files.angular}`,
    );
    if (!file) continue;
    const source = variant.files.get(file) ?? '';
    writeFileSync(path.join(dir, file), rewriteForInstall(file, source, styleReferences(source)));
  }
  const target = path.join(out, 'jsrepo', variant.language);
  rmSync(target, { recursive: true, force: true });
  writeFileSync(
    path.join(dir, 'jsrepo.config.mjs'),
    [
      `import { defineConfig } from ${JSON.stringify(jsrepoApi)};`,
      `import { distributed } from ${JSON.stringify(jsrepoOutputs)};`,
      `const config = ${JSON.stringify(config, null, 2)};`,
      // jsrepo joins the output folder to its working folder, so it has to be relative.
      `config.registry.outputs = [distributed({ dir: ${JSON.stringify(path.relative(dir, target))}, format: true })];`,
      'export default defineConfig(config);',
      '',
    ].join('\n'),
  );
  const bin = path.join(ROOT, 'node_modules/.bin/jsrepo');
  execFileSync(bin, ['build'], { cwd: dir, stdio: 'pipe', env: { ...process.env, CI: '1' } });
}

/** shadcn items carry every file they need, so one URL installs a React piece. */
function shadcnItems(records: PieceRecord[], shared: Map<string, RegistryFile>, version: string) {
  const items = records.map((record) => {
    const react = record.frameworks.react.ts;
    if (!react) throw new Error(`${record.id} has no React version`);
    const own = new Map(record.files.ts.map((file) => [file.path, file]));
    const files = [
      ...react.files.map((name) => own.get(name)),
      ...react.shared.map((name) => shared.get(name)),
    ].map((file) => {
      if (!file) throw new Error(`${record.id}: a React file is missing from the registry`);
      return {
        path: `swatchbook/${file.path}`,
        type: file.path === react.entry ? 'registry:component' : 'registry:lib',
        target: `components/swatchbook/${file.path}`,
        content: file.content,
      };
    });
    return {
      $schema: 'https://ui.shadcn.com/schema/registry-item.json',
      name: record.slug,
      type: 'registry:component',
      title: record.name,
      description: record.description,
      dependencies: Object.entries(record.peerDependencies ?? {}).map(
        ([name, range]) => `${name}@${range}`,
      ),
      files,
      categories: [record.category, record.material],
      meta: { swatchbook: record.id, version },
    };
  });
  const index = {
    $schema: 'https://ui.shadcn.com/schema/registry.json',
    name: 'swatchbook',
    homepage: HOMEPAGE,
    items: items.map(({ $schema: _, files, ...item }) => ({
      ...item,
      files: files.map(({ content: __, ...file }) => file),
    })),
  };
  return { index, items };
}

/** Builds registry/: Swatchbook's own format, the jsrepo manifests and the shadcn items. */
export function buildRegistry(options: BuildOptions = {}): BuildResult {
  const out = options.out ?? path.join(ROOT, 'registry');
  const version =
    options.version ??
    (JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { version: string })
      .version;
  const pieces = loadPieces(options.piecesDir);
  const slugs = new Set<string>();
  for (const piece of pieces) {
    if (slugs.has(piece.slug)) throw new Error(`two pieces use the slug "${piece.slug}"`);
    slugs.add(piece.slug);
  }

  const sources = sharedSources();
  const owners = new Map<string, Piece>();
  for (const piece of pieces) {
    for (const [file, source] of pieceSources(piece)) {
      sources.set(file, source);
      owners.set(file, piece);
    }
  }

  const stage = mkdtempSync(path.join(tmpdir(), 'sb-registry-'));
  try {
    const { ts, js } = makeVariants(stage, sources, owners);
    const variants = [ts, js];
    const records = pieces.map((piece) => pieceRecord(piece, variants));
    const sharedJson = sharedRecord(variants);

    for (const name of OWNED) {
      rmSync(path.join(out, name), { recursive: true, force: true });
    }
    const written: string[] = [];
    const write = (name: string, value: unknown): void => {
      writeJson(path.join(out, name), value);
      written.push(name);
    };
    write('index.json', indexRecord(pieces, records, version));
    write('shared.json', sharedJson);
    for (const record of records) write(`pieces/${record.slug}.json`, record);

    // jsrepo refuses a registry where every item is only a dependency, so it waits for a piece.
    if (pieces.length > 0) {
      const shared = new Map(sharedJson.files.ts.map((file) => [file.path, file]));
      const shadcn = shadcnItems(records, shared, version);
      write('shadcn/registry.json', shadcn.index);
      for (const item of shadcn.items) write(`shadcn/${item.name}.json`, item);
      if (options.jsrepo !== false) {
        for (const variant of variants) {
          buildJsrepo(stage, variant, pieces, out, version);
          written.push(`jsrepo/${variant.language}/registry.json`);
        }
      }
    }
    return { out, pieces: pieces.length, files: written };
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

function listOwned(out: string): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  const walk = (relative: string): void => {
    const full = path.join(out, relative);
    if (!existsSync(full)) return;
    if (statSync(full).isDirectory()) {
      for (const name of readdirSync(full).sort()) walk(path.posix.join(relative, name));
    } else {
      files.set(relative, readFileSync(full));
    }
  };
  for (const name of OWNED) walk(name);
  return files;
}

/**
 * Builds the registry into a temporary folder and compares it with the one in the repository.
 * Returns what differs, empty when the committed registry is current.
 */
export function checkRegistry(
  options: Omit<BuildOptions, 'out'> & { out?: string } = {},
): string[] {
  const committed = options.out ?? path.join(ROOT, 'registry');
  const fresh = mkdtempSync(path.join(tmpdir(), 'sb-registry-check-'));
  try {
    buildRegistry({ ...options, out: fresh });
    const want = listOwned(fresh);
    const have = listOwned(committed);
    const problems: string[] = [];
    for (const [name, content] of want) {
      const current = have.get(name);
      if (!current) problems.push(`${name} is missing`);
      else if (!current.equals(content)) problems.push(`${name} is out of date`);
    }
    for (const name of have.keys()) {
      if (!want.has(name)) problems.push(`${name} should not be there`);
    }
    return problems;
  } finally {
    rmSync(fresh, { recursive: true, force: true });
  }
}
