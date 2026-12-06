import {
  clay,
  glass,
  ink,
  line,
  type MaterialName,
  paper,
  print,
  type Token,
  ui,
} from '../../shared/materials/tokens.ts';

/** A pair of tokens that pieces put one on the other, and the WCAG ratio it must reach. */
export interface Pair {
  /** The text, line or mark. A role of this material, or `ui:<role>` for a shared token. */
  fore: string;
  /** What it sits on. */
  back: string;
  /** 4.5 for text, 3 for interface boundaries, focus rings and marks a person must see. */
  minimum: 4.5 | 3;
  use: string;
}

export interface MaterialPalette {
  name: MaterialName;
  title: string;
  tokens: Readonly<Record<string, Token>>;
  /** What each role is for. Every token has one. */
  roles: Readonly<Record<string, string>>;
  pairs: Pair[];
}

const textAndRules = (): Pair[] => [
  { fore: 'ink', back: 'surface', minimum: 4.5, use: 'Text on a surface' },
  { fore: 'ink', back: 'ground', minimum: 4.5, use: 'Text on the ground' },
  { fore: 'line', back: 'surface', minimum: 3, use: 'Component boundaries and rules on a surface' },
  { fore: 'line', back: 'ground', minimum: 3, use: 'Component boundaries and rules on the ground' },
  { fore: 'ui:focus', back: 'surface', minimum: 3, use: 'Focus ring on a surface' },
  { fore: 'ui:focus', back: 'ground', minimum: 3, use: 'Focus ring on the ground' },
];

export const PALETTES: MaterialPalette[] = [
  {
    name: 'paper',
    title: 'Paper',
    tokens: paper,
    roles: {
      ground: 'The sheet everything sits on: a natural uncoated stock, or a black-dyed board.',
      surface: 'The top sheet of a cut layer, a card or a tab.',
      ink: 'Printed or written text.',
      line: 'Rules, fold lines and component boundaries.',
      shadow: 'Cast shadows, with the darkest alpha a shadow reaches.',
      'accent-1': 'A colored stock: pale terracotta, or oxblood board.',
      'accent-2': 'A colored stock: sage, or deep green board.',
      'accent-3': 'A colored stock: manila, or tobacco board.',
    },
    pairs: [
      ...textAndRules(),
      { fore: 'ink', back: 'accent-1', minimum: 4.5, use: 'Text on a terracotta stock' },
      { fore: 'ink', back: 'accent-2', minimum: 4.5, use: 'Text on a sage stock' },
      { fore: 'ink', back: 'accent-3', minimum: 4.5, use: 'Text on a manila stock, as on a note' },
    ],
  },
  {
    name: 'clay',
    title: 'Clay',
    tokens: clay,
    roles: {
      ground: 'The seamless backdrop the clay sits on.',
      surface: 'Raised clay surfaces that carry text, such as keys and panels.',
      ink: 'Text pressed into or printed on clay.',
      line: 'Boundaries of controls, such as a slider track.',
      shadow: 'Contact and cast shadows.',
      'accent-1': 'Terracotta clay, for the active state of a control.',
      'accent-2': 'Olive clay.',
      'accent-3': 'Slate clay.',
    },
    pairs: [
      ...textAndRules(),
      { fore: 'accent-1', back: 'surface', minimum: 3, use: 'An on state or filled track' },
      { fore: 'accent-2', back: 'surface', minimum: 3, use: 'A second state color' },
      { fore: 'accent-3', back: 'surface', minimum: 3, use: 'A third state color' },
    ],
  },
  {
    name: 'line',
    title: 'Line',
    tokens: line,
    roles: {
      ground: 'Drafting paper, or a blue-black board.',
      surface: 'A panel or a card on the ground.',
      ink: 'The main pen: outlines, text, the line that draws itself.',
      line: 'The second pen: construction, hatching, dimension lines.',
      shadow: 'The rare shadow, such as under a lifted card.',
      'accent-1': 'Red pencil: corrections, markers, the current step.',
      'accent-2': 'Blueprint blue: dimensions and annotations.',
    },
    pairs: [
      ...textAndRules(),
      { fore: 'accent-1', back: 'ground', minimum: 4.5, use: 'Red annotations and labels' },
      { fore: 'accent-2', back: 'ground', minimum: 4.5, use: 'Blue dimension labels' },
    ],
  },
  {
    name: 'print',
    title: 'Print',
    tokens: print,
    roles: {
      ground: 'Uncoated cream stock, or black board.',
      surface: 'A brighter sheet, card or label on the ground.',
      ink: 'Black ink, or bone white ink on black board.',
      line: 'Rules, crop marks and boundaries.',
      shadow: 'Shadows of paper lifted off the ground.',
      'accent-1': 'The first plate: a dark blue ink, close to riso Federal Blue.',
      'accent-2': 'The second plate: a warm red ink.',
      'accent-3': 'A yellow plate, for overprints only. It never carries text or a mark alone.',
    },
    pairs: [
      ...textAndRules(),
      { fore: 'accent-1', back: 'surface', minimum: 4.5, use: 'Text printed in the blue plate' },
      { fore: 'accent-2', back: 'surface', minimum: 3, use: 'A stamp or mark in the red plate' },
    ],
  },
  {
    name: 'ink',
    title: 'Ink',
    tokens: ink,
    roles: {
      ground: 'Cold-press watercolor paper, or indigo-dyed paper.',
      surface: 'A brighter sheet or panel.',
      ink: 'Sumi ink, or shell white on indigo.',
      line: 'Faint pencil rules and boundaries.',
      shadow: 'Shadows of a sheet lifted off the ground.',
      'accent-1': 'Ultramarine, a granulating blue; pale blue gouache on indigo.',
      'accent-2': 'Burnt sienna; the same earth as a pale gouache on indigo.',
      'accent-3': 'Sap green; a pale green gouache on indigo.',
    },
    pairs: [
      ...textAndRules(),
      { fore: 'accent-1', back: 'surface', minimum: 3, use: 'A filled bar or a focus line' },
    ],
  },
  {
    name: 'glass',
    title: 'Glass and light',
    tokens: glass,
    roles: {
      ground: 'A plaster wall in daylight, or a room at dusk.',
      surface: 'A panel, card or tabletop.',
      ink: 'Text.',
      line: 'Boundaries and the edge of a pane.',
      shadow: 'Cast shadows: cool in daylight, near black at dusk.',
      light: 'Light that falls on a surface: sunlight, or a warm lamp.',
      'accent-1': 'Sea glass green.',
      'accent-2': 'Amber glass.',
    },
    pairs: [
      ...textAndRules(),
      { fore: 'accent-1', back: 'surface', minimum: 3, use: 'An on state, such as a dimmer' },
    ],
  },
];

export const SHARED = {
  tokens: ui,
  roles: { focus: 'The focus ring of every interface component.' } as Record<string, string>,
};
