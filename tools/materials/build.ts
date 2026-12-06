import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { springEasing, type WeightName } from '../../shared/materials/clay-motion.ts';
import { castShadow, cssShadow, DESK_LIGHT, WINDOW_LIGHT } from '../../shared/materials/shadow.ts';
import { formatText } from '../lib/format.ts';
import { ROOT } from '../lib/piece.ts';
import {
  apcaContrast,
  type Color,
  chroma,
  composite,
  contrastRatio,
  parseHex,
} from './contrast.ts';
import { type MaterialPalette, PALETTES, type Pair, SHARED } from './palettes.ts';

export const CSS_DIR = path.join(ROOT, 'shared/materials/css');
export const DOC = path.join(ROOT, 'docs/materials.md');

/** The most OKLCH chroma any color may have. Beyond it, colors start to read as neon. */
export const MAX_CHROMA = 0.17;

export interface Figure {
  pair: Pair;
  theme: 'light' | 'dark';
  ratio: number;
  apca: number;
  passes: boolean;
}

function resolve(palette: MaterialPalette, role: string, theme: 0 | 1): Color {
  const [source, name] = role.startsWith('ui:')
    ? [SHARED.tokens as Record<string, readonly [string, string]>, role.slice(3)]
    : [palette.tokens, role];
  const token = source[name];
  if (!token) throw new Error(`${palette.name} has no token "${role}"`);
  return parseHex(token[theme]);
}

/** The WCAG ratio and APCA Lc of every pair the palette declares, in both themes. */
export function contrastFigures(palette: MaterialPalette): Figure[] {
  return palette.pairs.flatMap((pair) =>
    ([0, 1] as const).map((theme) => {
      const back = resolve(palette, pair.back, theme);
      const fore = composite(resolve(palette, pair.fore, theme), back);
      const ratio = contrastRatio(fore, back);
      return {
        pair,
        theme: theme === 0 ? ('light' as const) : ('dark' as const),
        ratio,
        apca: apcaContrast(fore, back),
        // Ratios are shown to two decimals, and a pair passes on the figure a reader sees.
        passes: Math.floor(ratio * 100) / 100 >= pair.minimum,
      };
    }),
  );
}

/** Problems with a palette: a pair below its minimum, a role without a use, a neon color. */
export function paletteProblems(palette: MaterialPalette): string[] {
  const problems: string[] = [];
  for (const figure of contrastFigures(palette)) {
    if (!figure.passes) {
      problems.push(
        `${palette.name}: ${figure.pair.fore} on ${figure.pair.back} is ${figure.ratio.toFixed(2)}:1 in the ${figure.theme} theme; it needs ${figure.pair.minimum}:1`,
      );
    }
  }
  for (const [role, token] of Object.entries(palette.tokens)) {
    if (!palette.roles[role]) problems.push(`${palette.name}: the ${role} token has no use`);
    for (const value of token) {
      const amount = chroma(parseHex(value));
      if (amount > MAX_CHROMA) {
        problems.push(
          `${palette.name}: ${role} ${value} is too saturated (chroma ${amount.toFixed(3)})`,
        );
      }
    }
  }
  for (const role of Object.keys(palette.roles)) {
    if (!(role in palette.tokens)) problems.push(`${palette.name}: ${role} has a use but no token`);
  }
  return problems;
}

/** A custom property besides the colors: its name after the material, its value and its use. */
export interface Extra {
  name: string;
  value: string;
  use: string;
}

const shadowColor = (material: string) => `var(--sb-${material}-shadow)`;

/** Custom properties besides colors, written from the same models the recipes use. */
export function extras(name: string): Extra[] {
  if (name === 'paper') {
    return [2, 6, 14, 28].map((gap, index) => ({
      name: `lift-${index + 1}`,
      value: cssShadow(castShadow(gap, DESK_LIGHT), shadowColor('paper')),
      use: `A sheet ${gap} px above the one under it, as a box-shadow`,
    }));
  }
  if (name === 'clay') {
    const sky = { direction: Math.PI / 2, elevation: 70, size: 40 };
    const lifts = [1, 4, 10].map((gap, index) => ({
      name: `lift-${index + 1}`,
      value: cssShadow(castShadow(gap, sky), shadowColor('clay')),
      use: `A soft form ${gap} px off the surface, under a broad overhead light`,
    }));
    const settles = (['light', 'medium', 'heavy'] as WeightName[]).flatMap((weight) => {
      const { easing, ms } = springEasing(weight);
      return [
        {
          name: `settle-${weight}`,
          value: easing,
          use: `Easing that settles like ${weight} clay, from the same spring as the canvas recipes`,
        },
        { name: `settle-${weight}-time`, value: `${ms}ms`, use: 'How long that easing runs' },
      ];
    });
    return [...lifts, ...settles];
  }
  if (name === 'line') {
    // Technical pens step by the square root of two, as 0.25, 0.35, 0.5 and 0.7 mm do.
    return [1, 1.4, 2, 2.8].map((width, index) => ({
      name: `weight-${index + 1}`,
      value: `${width}px`,
      use:
        [
          'Hatching, hidden and center lines',
          'Dimensions and leaders',
          'Outlines',
          'Section and emphasis',
        ][index] ?? '',
    }));
  }
  if (name === 'glass') {
    return [12, 48].map((gap, index) => ({
      name: `shadow-${index === 0 ? 'near' : 'far'}`,
      value: cssShadow(castShadow(gap, WINDOW_LIGHT), shadowColor('glass')),
      use: `A pane ${gap} px from the wall in window light: ${index === 0 ? 'crisp' : 'soft and pale'}`,
    }));
  }
  return [];
}

function stylesheet(
  prefix: string,
  tokens: Readonly<Record<string, readonly [string, string]>>,
  more: readonly Extra[],
  title: string,
): string {
  const lines = [
    `/* ${title} tokens. Written by npm run materials from shared/materials/tokens.ts; do not edit. */`,
    '@layer swatchbook {',
    '  :root {',
  ];
  for (const [role, [light, dark]] of Object.entries(tokens)) {
    lines.push(`    --sb-${prefix}-${role}: light-dark(${light}, ${dark});`);
  }
  for (const { name, value } of more) lines.push(`    --sb-${prefix}-${name}: ${value};`);
  lines.push('  }', '}', '');
  return lines.join('\n');
}

/** Every stylesheet the materials have, by file name. */
export function stylesheets(): Map<string, string> {
  const files = new Map<string, string>();
  files.set(
    'shared.css',
    stylesheet(
      'ui',
      SHARED.tokens,
      [
        { name: 'focus-width', value: '2px', use: 'Width of the focus ring' },
        {
          name: 'ease-out',
          value: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
          use: 'Easing for interface state changes',
        },
      ],
      'Shared',
    ),
  );
  for (const palette of PALETTES) {
    files.set(
      `${palette.name}.css`,
      stylesheet(palette.name, palette.tokens, extras(palette.name), palette.title),
    );
  }
  return files;
}

const code = (text: string) => `\`${text}\``;
const describe = (role: string) => (role.startsWith('ui:') ? `${role.slice(3)} (shared)` : role);

/** The generated part of a material's section in docs/materials.md. */
export function paletteSection(palette: MaterialPalette): string {
  const lines = ['| Token | Light | Dark | Use |', '| --- | --- | --- | --- |'];
  for (const [role, [light, dark]] of Object.entries(palette.tokens)) {
    lines.push(
      `| ${code(`--sb-${palette.name}-${role}`)} | ${code(light)} | ${code(dark)} | ${palette.roles[role] ?? ''} |`,
    );
  }
  lines.push(
    '',
    'Contrast, computed by `npm run materials` (WCAG 2 ratio, with the APCA Lc in brackets):',
    '',
    '| Pair | Use | Needs | Light | Dark |',
    '| --- | --- | --- | --- | --- |',
  );
  const figures = contrastFigures(palette);
  for (const pair of palette.pairs) {
    const cell = (theme: 'light' | 'dark') => {
      const figure = figures.find((item) => item.pair === pair && item.theme === theme);
      if (!figure) return '';
      return `${figure.ratio.toFixed(2)} (Lc ${Math.round(figure.apca)})`;
    };
    lines.push(
      `| ${describe(pair.fore)} on ${pair.back} | ${pair.use} | ${pair.minimum} | ${cell('light')} | ${cell('dark')} |`,
    );
  }
  const more = extras(palette.name);
  if (more.length) {
    lines.push('', 'Other tokens in the stylesheet:', '', '| Token | Use |', '| --- | --- |');
    for (const { name, use } of more)
      lines.push(`| ${code(`--sb-${palette.name}-${name}`)} | ${use} |`);
  }
  return lines.join('\n');
}

export const marker = (name: string, end = false) =>
  `<!-- palette:${name}:${end ? 'end' : 'start'} -->`;

/** docs/materials.md with every palette section brought up to date. */
export function updateDoc(text: string): string {
  let result = text;
  for (const palette of PALETTES) {
    const start = marker(palette.name);
    const end = marker(palette.name, true);
    const from = result.indexOf(start);
    const to = result.indexOf(end);
    if (from < 0 || to < from) throw new Error(`docs/materials.md lacks the ${start} block`);
    result = `${result.slice(0, from + start.length)}\n\n${paletteSection(palette)}\n\n${result.slice(to)}`;
  }
  return result;
}

/** Writes the stylesheets and the docs figures. With `check`, only reports what is stale. */
export function buildMaterials(options: { check?: boolean } = {}): {
  changed: string[];
  problems: string[];
} {
  const problems = PALETTES.flatMap(paletteProblems);
  const changed: string[] = [];
  const outputs = new Map<string, string>();
  for (const [name, css] of stylesheets()) {
    const file = path.join(CSS_DIR, name);
    outputs.set(file, formatText(file, css));
  }
  outputs.set(DOC, formatText(DOC, updateDoc(readFileSync(DOC, 'utf8'))));
  for (const [file, content] of outputs) {
    if (existsSync(file) && readFileSync(file, 'utf8') === content) continue;
    changed.push(file);
    if (!options.check) writeFileSync(file, content);
  }
  return { changed, problems };
}
