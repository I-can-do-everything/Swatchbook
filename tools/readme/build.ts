import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { formatText } from '../lib/format.ts';
import {
  CATEGORIES,
  type Category,
  type Framework,
  loadPieces,
  MATERIALS,
  type Piece,
  type PropSpec,
  ROOT,
} from '../lib/piece.ts';
import { usageSnippet } from '../lib/usage.ts';
import { frameworkSources } from '../registry/build.ts';

const FRAMEWORK_TITLES: Record<Framework, string> = {
  react: 'React',
  vue: 'Vue',
  svelte: 'Svelte',
  angular: 'Angular',
  vanilla: 'Plain HTML',
};

const FENCES: Record<Framework, string> = {
  react: 'tsx',
  vue: 'vue',
  svelte: 'svelte',
  angular: 'ts',
  vanilla: 'html',
};

const GENERATED_NOTE =
  '<!-- Generated from piece.json by `npm run readme`. Edit piece.json, not this file. -->';

export const CATALOG_START = '<!-- catalog:start -->';
export const CATALOG_END = '<!-- catalog:end -->';
export const SUMMARY_START = '<!-- summary:start -->';
export const SUMMARY_END = '<!-- summary:end -->';

function cell(text: string): string {
  return text.replaceAll('|', '\\|').replaceAll('\n', ' ');
}

function code(text: string): string {
  return `\`${text}\``;
}

function propType(prop: PropSpec): string {
  if (prop.type === 'enum') return (prop.options ?? []).map((option) => code(option)).join(' or ');
  if (prop.type !== 'number') return prop.type;
  const range =
    prop.min !== undefined && prop.max !== undefined ? ` from ${prop.min} to ${prop.max}` : '';
  return `number${range}${prop.unit ? ` (${prop.unit})` : ''}`;
}

function propDefault(prop: PropSpec): string {
  if (prop.default === undefined) return 'not set';
  return code(typeof prop.default === 'string' ? `'${prop.default}'` : String(prop.default));
}

function eventNames(name: string): string {
  const pascal = name.charAt(0).toUpperCase() + name.slice(1);
  return [
    `React ${code(`on${pascal}`)}`,
    `Vue ${code(`@${name}`)}`,
    `Svelte ${code(`on${name.toLowerCase()}`)}`,
    `Angular ${code(`(${name})`)}`,
    `HTML ${code(name.toLowerCase())}`,
  ].join(', ');
}

function bindingNote(prop: PropSpec): string {
  const pascal = prop.name.charAt(0).toUpperCase() + prop.name.slice(1);
  return [
    `${code(prop.name)} can be bound both ways:`,
    `in React pass ${code(prop.name)} with ${code(`on${pascal}Change`)}, or ${code(`default${pascal}`)} alone;`,
    `in Vue use ${code(`v-model:${prop.name}`)};`,
    `in Svelte use ${code(`bind:${prop.name}`)};`,
    `in Angular use ${code(`[(${prop.name})]`)};`,
    `in plain HTML listen for ${code(`${prop.name.toLowerCase()}change`)}.`,
  ].join(' ');
}

function picture(piece: Piece, prefix: string, width: number): string {
  const light = `${prefix}screenshot-light.webp`;
  const dark = `${prefix}screenshot-dark.webp`;
  const height = Math.round((width * 1000) / 1600);
  return [
    '<picture>',
    `  <source media="(prefers-color-scheme: dark)" srcset="${dark}" />`,
    `  <img src="${light}" alt="${piece.name}, a still frame" width="${width}" height="${height}" />`,
    '</picture>',
  ].join('\n');
}

const RAW = 'https://raw.githubusercontent.com/I-can-do-everything/Swatchbook/main/registry';

function installSection(piece: Piece, sources: Partial<Record<Framework, string[]>>): string[] {
  const lines = [
    '## Install',
    '',
    'With [jsrepo](https://jsrepo.dev), which copies the files together with the shared code they use and fixes the import paths. Use `jsrepo/js` instead of `jsrepo/ts` in the address for JavaScript files; the Angular version is TypeScript only.',
    '',
    '```sh',
    `npx jsrepo init ${RAW}/jsrepo/ts`,
    `npx jsrepo add ${piece.slug}-react`,
    '```',
    '',
    `Replace ${code('react')} with ${code('vue')}, ${code('svelte')}, ${code('angular')} or ${code('vanilla')} for the other versions. The React version is also a shadcn item:`,
    '',
    '```sh',
    `npx shadcn add ${RAW}/shadcn/${piece.slug}.json`,
    '```',
    '',
    `By hand: copy this folder and the repository's ${code('shared')} folder, keeping their paths from the repository root so the relative imports still work. Each version needs these files:`,
    '',
  ];
  const base = `pieces/${piece.category}/${piece.slug}/`;
  for (const [framework, title] of Object.entries(FRAMEWORK_TITLES) as Array<[Framework, string]>) {
    const files = sources[framework];
    if (!files) continue;
    const own = files
      .filter((file) => file.startsWith(base))
      .map((file) => code(file.slice(base.length)));
    const shared = files.filter((file) => file.startsWith('shared/')).map(code);
    lines.push(`- ${title}: ${[...own, ...shared].join(', ')}.`);
  }
  const peers = Object.entries(piece.peerDependencies ?? {});
  if (peers.length) {
    lines.push(
      '',
      `It needs ${peers.map(([name, range]) => `${code(name)} ${range}`).join(' and ')} installed alongside your framework.`,
    );
  }
  lines.push('');
  return lines;
}

/** The README for one piece, written entirely from piece.json and the files it imports. */
export function pieceReadme(piece: Piece, sources: Partial<Record<Framework, string[]>>): string {
  const lines: string[] = [GENERATED_NOTE, '', `# ${piece.name}`, '', piece.description, ''];
  if (existsSync(path.join(piece.dir, 'screenshot-light.webp'))) {
    lines.push(picture(piece, './', 800), '');
  }
  lines.push(
    `Category: ${piece.category}. Material: ${piece.material.replaceAll('-', ' ')}. Added in ${piece.added}.`,
    '',
    ...installSection(piece, sources),
  );

  lines.push(
    '## Usage',
    '',
    `The imports assume the files are in ${code('src/swatchbook')}, as jsrepo installs them, and the example is in ${code('src')}.`,
    '',
  );
  for (const [framework, title] of Object.entries(FRAMEWORK_TITLES) as Array<[Framework, string]>) {
    lines.push(
      `### ${title}`,
      '',
      `\`\`\`${FENCES[framework]}`,
      usageSnippet(piece, framework),
      '```',
      '',
    );
  }

  lines.push('## Props', '');
  if (piece.props.length === 0) {
    lines.push('None.', '');
  } else {
    lines.push('| Prop | Type | Default | Description |', '| --- | --- | --- | --- |');
    for (const prop of piece.props) {
      lines.push(
        `| ${code(prop.name)} | ${cell(propType(prop))} | ${propDefault(prop)} | ${cell(prop.description)} |`,
      );
    }
    lines.push(
      '',
      'Every framework takes the same props. The plain HTML element takes them as attributes in kebab case, or as properties.',
      '',
    );
    for (const prop of piece.props.filter((candidate) => candidate.bindable)) {
      lines.push(bindingNote(prop), '');
    }
  }

  if (piece.events?.length) {
    lines.push(
      '## Events',
      '',
      '| Event | Detail | Names | Description |',
      '| --- | --- | --- | --- |',
    );
    for (const event of piece.events) {
      lines.push(
        `| ${code(event.name)} | ${event.detail} | ${eventNames(event.name)} | ${cell(event.description)} |`,
      );
    }
    lines.push('');
  }

  if (piece.slots?.length) {
    lines.push('## Content', '');
    for (const slot of piece.slots) {
      const label = slot.name === 'default' ? 'Children' : `The ${code(slot.name)} slot`;
      const text = slot.description.charAt(0).toLowerCase() + slot.description.slice(1);
      lines.push(`- ${label}: ${text}`);
    }
    lines.push('');
  }

  lines.push(
    '## Custom properties',
    '',
    `Set these on the piece or any parent to change its colors. Each has a light and a dark value, chosen by the page's ${code('color-scheme')}.`,
    '',
    '| Property | Light | Dark | Description |',
    '| --- | --- | --- | --- |',
  );
  for (const variable of piece.cssVars) {
    lines.push(
      `| ${code(variable.name)} | ${code(variable.light)} | ${code(variable.dark)} | ${cell(variable.description)} |`,
    );
  }
  lines.push('');

  lines.push('## Accessibility', '', piece.accessibility.notes, '');
  if (piece.accessibility.keyboard?.length) {
    lines.push('Keyboard behavior checked by the tests:', '');
    for (const step of piece.accessibility.keyboard) {
      lines.push(`- ${step.name} (${step.keys.map(code).join(', ')}).`);
    }
    lines.push('');
  }

  const peers = Object.entries(piece.peerDependencies ?? {});
  lines.push('## Performance', '');
  if (piece.performance.notes) lines.push(piece.performance.notes, '');
  const facts: string[] = [];
  if (typeof piece.performance.coreBytes === 'number') {
    facts.push(
      `The core is ${(piece.performance.coreBytes / 1024).toFixed(1)} kB compressed, including the shared code it uses${peers.length ? ' and not counting its peer dependency' : ''}.`,
    );
  }
  const measured = piece.performance.mainThread;
  if (measured) {
    const value = measured.values;
    const driven = {
      pointer: 'dragged over by a pointer',
      scroll: 'scrolled through',
      press: 'pressed every 400 ms',
    }[value.driver];
    facts.push(
      `Measured with ${code('npm run perf')} on ${measured.measured} (${measured.environment}): while it is ${driven} with the CPU slowed four times, the main thread spends a median of ${value.frameMedianMs} ms of its own work on it per frame, and ${value.frameP95Ms} ms at the 95th percentile, over ${value.frames} frames.`,
      `Its longest single task holds ${value.mountTaskMs} ms of its own work at mount and ${value.resizeTaskMs} ms at a resize, or ${value.mountTaskSlowCpuMs} ms and ${value.resizeTaskSlowCpuMs} ms with the CPU slowed four times.`,
      'These figures leave out time the main thread spends waiting for the compositor and the GPU process, which software WebGL makes far longer than a real GPU does.',
    );
  }
  if (piece.animated) {
    facts.push(
      'It pauses when off screen or in a hidden tab, and shows a still frame when the visitor asks for reduced motion.',
    );
  }
  if (facts.length) lines.push(facts.join(' '), '');

  return `${lines.join('\n').trimEnd()}\n`;
}

/** The catalog table for the root README: one row per piece, grouped by category. */
export function catalog(pieces: Piece[]): string {
  if (pieces.length === 0) return 'No pieces yet.';
  const sections: string[] = [];
  for (const category of CATEGORIES) {
    const inCategory = pieces.filter((piece) => piece.category === category);
    if (inCategory.length === 0) continue;
    const title = category.charAt(0).toUpperCase() + category.slice(1);
    const rows = inCategory.map((piece) => {
      const folder = `pieces/${piece.category}/${piece.slug}/`;
      const image = existsSync(path.join(piece.dir, 'screenshot-light.webp'))
        ? picture(piece, folder, 320)
            .split('\n')
            .map((line) => line.trim())
            .join('')
        : '';
      const name = `[${piece.name}](${folder})`;
      return `| ${image} | ${name} | ${piece.material.replaceAll('-', ' ')} | ${cell(piece.description)} |`;
    });
    sections.push(
      `### ${title}`,
      '',
      '| | Piece | Material | Description |',
      '| --- | --- | --- | --- |',
      ...rows,
      '',
    );
  }
  return sections.join('\n').trimEnd();
}

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const count = (n: number) => NUMBERS[n] ?? String(n);

const KINDS: Record<Category, [string, string]> = {
  heroes: ['hero effect', 'hero effects'],
  motion: ['scroll effect', 'scroll effects'],
  components: ['interface component', 'interface components'],
  backgrounds: ['3D background', '3D backgrounds'],
};

function list(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/** One paragraph for the root README that says what the library holds today. */
export function summary(pieces: Piece[]): string {
  if (pieces.length === 0) {
    return 'No pieces are built yet. The repository holds the contract every piece follows, the shared runtime, and the tools that create, test and screenshot pieces.';
  }
  const kinds = CATEGORIES.map((category) => {
    const n = pieces.filter((piece) => piece.category === category).length;
    const [one, many] = KINDS[category];
    return n === 0 ? '' : `${count(n)} ${n === 1 ? one : many}`;
  }).filter(Boolean);
  const used = MATERIALS.filter((material) => pieces.some((piece) => piece.material === material));
  const names = used.map((material) => material.replaceAll('-', ' '));
  const materials =
    used.length === MATERIALS.length
      ? `all ${count(MATERIALS.length)} materials`
      : `${list(names)}, ${count(used.length)} of the ${count(MATERIALS.length)} materials`;
  const total = pieces.length === 1 ? 'one piece' : `${count(pieces.length)} pieces`;
  return `The library holds ${total} so far: ${list(kinds)}, covering ${materials}.`;
}

/** Replaces the text between two markers, or returns the text unchanged without them. */
function between(readme: string, startMarker: string, endMarker: string, text: string): string {
  const start = readme.indexOf(startMarker);
  const end = readme.indexOf(endMarker);
  if (start === -1 || end === -1 || end < start) return readme;
  return `${readme.slice(0, start + startMarker.length)}\n\n${text}\n\n${readme.slice(end)}`;
}

/** Replaces the text between the catalog markers, or returns the text unchanged without them. */
export function withCatalog(readme: string, table: string): string {
  return between(readme, CATALOG_START, CATALOG_END, table);
}

/** Replaces the text between the summary markers, or returns the text unchanged without them. */
export function withSummary(readme: string, text: string): string {
  return between(readme, SUMMARY_START, SUMMARY_END, text);
}

export interface ReadmeResult {
  /** Files whose content changed (or would change, with `check`). */
  changed: string[];
}

/** Writes every piece README and the root catalog. With `check`, only reports what is stale. */
export function buildReadmes(
  options: { piecesDir?: string; rootReadme?: string; check?: boolean } = {},
): ReadmeResult {
  const pieces = loadPieces(options.piecesDir);
  const sources = frameworkSources(pieces);
  const outputs = new Map<string, string>();
  for (const piece of pieces) {
    outputs.set(path.join(piece.dir, 'README.md'), pieceReadme(piece, sources.get(piece.id) ?? {}));
  }
  const rootReadme = options.rootReadme ?? path.join(ROOT, 'README.md');
  if (existsSync(rootReadme)) {
    const text = readFileSync(rootReadme, 'utf8');
    outputs.set(rootReadme, withSummary(withCatalog(text, catalog(pieces)), summary(pieces)));
  }
  const changed: string[] = [];
  for (const [file, raw] of outputs) {
    // Biome also formats Markdown, so the output matches what the lint step expects.
    const content = formatText(file, raw);
    const current = existsSync(file) ? readFileSync(file, 'utf8') : null;
    if (current === content) continue;
    changed.push(file);
    if (!options.check) writeFileSync(file, content);
  }
  return { changed };
}
