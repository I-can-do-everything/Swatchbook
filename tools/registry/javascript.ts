import { createRequire } from 'node:module';
import type { PieceJson, PropSpec } from '../lib/piece-types.ts';
import { relativeReferences } from './layout.ts';

// Sucrase's ES module build leaves out file extensions, which Node rejects, so load the CommonJS one.
const { transform } = createRequire(import.meta.url)('sucrase') as typeof import('sucrase');

/** The JavaScript file name for a TypeScript source, or null when there is no JavaScript version. */
export function javascriptPath(file: string): string | null {
  // The Angular compiler only reads TypeScript, so Angular components stay TypeScript.
  if (file.endsWith('.component.ts')) return null;
  if (file.endsWith('.tsx')) return file.replace(/\.tsx$/, '.jsx');
  if (file.endsWith('.ts')) return file.replace(/\.ts$/, '.js');
  return file;
}

/**
 * Removes types the way a person would: sucrase deletes them and keeps every line where it was,
 * then lines that held only types are dropped, along with doc comments that described a removed
 * type. Formatting is left to Biome afterwards.
 */
export function stripTypes(source: string, jsx: boolean): string {
  const output = transform(source, {
    transforms: jsx ? ['typescript', 'jsx'] : ['typescript'],
    jsxRuntime: 'preserve',
    disableESTransforms: true,
    // With verbatimModuleSyntax every type-only import is already marked, so nothing else may go.
    keepUnusedImports: true,
  }).code;
  const before = source.split('\n');
  const after = output.split('\n');
  if (before.length !== after.length) return output;
  const kept: string[] = [];
  let comment: string[] = [];
  for (let index = 0; index < after.length; index++) {
    const line = after[index] ?? '';
    const removed = line.trim() === '' && (before[index] ?? '').trim() !== '';
    if (removed) {
      comment = [];
      continue;
    }
    const trimmed = line.trim();
    if (comment.length > 0 || trimmed.startsWith('/**')) {
      comment.push(line);
      if (trimmed.endsWith('*/')) {
        // Hold the finished comment until the next line shows whether its subject survived.
        const next = index + 1 < after.length ? (after[index + 1] ?? '') : '';
        const nextRemoved = next.trim() === '' && (before[index + 1] ?? '').trim() !== '';
        if (!nextRemoved) kept.push(...comment);
        comment = [];
      }
      continue;
    }
    kept.push(line);
  }
  kept.push(...comment);
  return kept.join('\n');
}

function vueType(prop: PropSpec): string {
  if (prop.type === 'number') return 'Number';
  if (prop.type === 'boolean') return 'Boolean';
  return 'String';
}

/**
 * Vue reads `defineProps<{...}>()` at compile time and turns the type into runtime props. Once the
 * types are gone that information would be lost, so the runtime declarations are written from
 * piece.json into the calls that type removal left empty.
 */
function vueRuntimeDeclarations(script: string, piece: PieceJson): string {
  if (/withDefaults\s*\(/.test(script)) {
    throw new Error(`${piece.slug}: withDefaults cannot be converted; leave defaults to the core`);
  }
  const plain = piece.props.filter((prop) => !prop.bindable);
  return script
    .replace(/defineProps\s*\(\s*\)/, () => {
      const lines = plain.map((prop) => `  ${prop.name}: ${vueType(prop)},`);
      return `defineProps({\n${lines.join('\n')}\n})`;
    })
    .replace(/defineEmits\s*\(\s*\)/, () => {
      const names = (piece.events ?? []).map((event) => `'${event.name}'`);
      return `defineEmits([${names.join(', ')}])`;
    })
    .replace(/defineModel\s*\(\s*'(\w+)'\s*(,\s*\{)?/g, (_, name: string, options?: string) => {
      const prop = piece.props.find((candidate) => candidate.name === name);
      const type = prop ? vueType(prop) : 'null';
      return options
        ? `defineModel('${name}', { type: ${type},`
        : `defineModel('${name}', { type: ${type} }`;
    });
}

/** The JavaScript version of a Vue or Svelte single-file component. */
export function stripComponentTypes(
  source: string,
  kind: 'vue' | 'svelte',
  piece: PieceJson,
): string {
  return source.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/g,
    (_, attributes: string, body: string) => {
      const plainAttributes = attributes.replace(/\s+lang=["']ts["']/, '');
      const plain = stripTypes(body, false);
      return `<script${plainAttributes}>${kind === 'vue' ? vueRuntimeDeclarations(plain, piece) : plain}</script>`;
    },
  );
}

/**
 * Gives extensionless relative imports a `.js` extension. The TypeScript sources leave it out for
 * bundlers; the JavaScript files keep it so a page without a build step can load them as they are.
 */
export function addJsExtensions(source: string): string {
  let result = source;
  for (const specifier of new Set(relativeReferences(source))) {
    if (/\.[a-z]+$/i.test(specifier.split('/').pop() ?? '')) continue;
    for (const quote of ["'", '"']) {
      result = result.replaceAll(`${quote}${specifier}${quote}`, `${quote}${specifier}.js${quote}`);
    }
  }
  return result;
}

/** The JavaScript version of any piece or shared file, or null when it has none. */
export function toJavaScript(
  file: string,
  source: string,
  piece: PieceJson | undefined,
): { file: string; source: string } | null {
  const target = javascriptPath(file);
  if (target === null) return null;
  if (file.endsWith('.ts') || file.endsWith('.tsx')) {
    return { file: target, source: addJsExtensions(stripTypes(source, file.endsWith('.tsx'))) };
  }
  if (file.endsWith('.vue') || file.endsWith('.svelte')) {
    if (!piece) throw new Error(`${file} needs its piece.json to be converted`);
    const kind = file.endsWith('.vue') ? 'vue' : 'svelte';
    return { file, source: addJsExtensions(stripComponentTypes(source, kind, piece)) };
  }
  return { file, source };
}
