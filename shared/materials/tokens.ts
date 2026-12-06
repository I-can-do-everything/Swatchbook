import { type Rgba, readColors } from '../runtime/color';

/** A color token's light and dark values. */
export type Token = readonly [light: string, dark: string];

export type MaterialName = 'paper' | 'clay' | 'line' | 'print' | 'ink' | 'glass';

/*
 * The six palettes. Each value is the same one the material stylesheets in `css/` hold (they are
 * written from this file by `npm run materials`), and docs/materials.md explains every choice.
 * Shadow tokens carry their own alpha: it is the darkest a shadow gets in that theme.
 */

export const paper = {
  ground: ['#e7e0d2', '#1c1a18'],
  surface: ['#f6f2ea', '#2b2926'],
  ink: ['#2a2621', '#ece5d6'],
  line: ['#827868', '#7d756a'],
  shadow: ['#3a2e2273', '#000000b3'],
  'accent-1': ['#e0a27f', '#7a3e2c'],
  'accent-2': ['#a9beb0', '#3c5a50'],
  'accent-3': ['#d4b98a', '#6a5232'],
} as const satisfies Record<string, Token>;

export const clay = {
  ground: ['#e6e0d7', '#211f1d'],
  surface: ['#f2eee8', '#2d2a27'],
  ink: ['#2d2925', '#efe8dd'],
  line: ['#847b70', '#857c71'],
  shadow: ['#4a382a66', '#000000a6'],
  'accent-1': ['#b5603f', '#c87556'],
  'accent-2': ['#6f7c48', '#8f9670'],
  'accent-3': ['#5d7186', '#8498ad'],
} as const satisfies Record<string, Token>;

export const line = {
  ground: ['#f3f1ea', '#161a1f'],
  surface: ['#fbfaf6', '#1d2228'],
  ink: ['#1e2226', '#e2e5e7'],
  line: ['#5e646b', '#97a0a8'],
  shadow: ['#1e222633', '#00000080'],
  'accent-1': ['#b23f2e', '#e28d79'],
  'accent-2': ['#2d5a8c', '#90b3d8'],
} as const satisfies Record<string, Token>;

export const print = {
  ground: ['#ede8da', '#1c1b19'],
  surface: ['#f7f3e9', '#272522'],
  ink: ['#252321', '#ede6d6'],
  line: ['#827a6b', '#80786b'],
  shadow: ['#25232140', '#00000080'],
  'accent-1': ['#3d5588', '#8aa1d4'],
  'accent-2': ['#cc4c58', '#e4806f'],
  'accent-3': ['#e9a92a', '#d8ad55'],
} as const satisfies Record<string, Token>;

export const ink = {
  ground: ['#f1ede4', '#181a21'],
  surface: ['#f9f7f2', '#20232c'],
  ink: ['#1d1d22', '#e8e2d3'],
  line: ['#79756d', '#7d818f'],
  shadow: ['#1d1d2233', '#00000080'],
  'accent-1': ['#3c4e8f', '#93a6cb'],
  'accent-2': ['#9b5a3b', '#cf9470'],
  'accent-3': ['#5e7741', '#9fb57e'],
} as const satisfies Record<string, Token>;

export const glass = {
  ground: ['#eae7e1', '#191b1e'],
  surface: ['#f6f4f0', '#23262a'],
  ink: ['#23252a', '#e9e6e0'],
  line: ['#7a7e85', '#7d848d'],
  shadow: ['#27303d4d', '#000000a6'],
  light: ['#fff3d9', '#f0c98c'],
  'accent-1': ['#557f80', '#79a3a1'],
  'accent-2': ['#a8742f', '#c6955a'],
} as const satisfies Record<string, Token>;

/** Tokens every material shares: the focus ring, which must stand out on every ground. */
export const ui = {
  focus: ['#2b5ea7', '#93bdf0'],
} as const satisfies Record<string, Token>;

/**
 * The CSS for a material token, with its own values as the fallback, so it resolves whether or
 * not the material stylesheet is on the page, and a page can still restyle every piece of a
 * material by setting the token.
 */
export function tokenValue(material: MaterialName | 'ui', role: string, token: Token): string {
  return `var(--sb-${material}-${role}, light-dark(${token[0]}, ${token[1]}))`;
}

/**
 * Reads tokens as they apply inside `element` (in its color scheme), for canvas and shader
 * pieces. Read again in `onThemeChange`.
 */
export function readTokens<Role extends string>(
  element: Element,
  material: MaterialName | 'ui',
  palette: Readonly<Record<Role, Token>>,
  roles: readonly Role[],
): Record<Role, Rgba> {
  const colors = readColors(
    element,
    roles.map((role) => tokenValue(material, role, palette[role])),
  );
  return Object.fromEntries(
    roles.map((role, index) => [role, colors[index] ?? [0, 0, 0, 1]]),
  ) as Record<Role, Rgba>;
}
