// No Node imports here, so browser code (the harness apps and the playground) can share it.

export const CATEGORIES = ['heroes', 'motion', 'components', 'backgrounds'] as const;
export const MATERIALS = ['paper', 'clay', 'line', 'print', 'ink', 'glass-and-light'] as const;
export const FRAMEWORKS = ['react', 'vue', 'svelte', 'angular', 'vanilla'] as const;

export type Category = (typeof CATEGORIES)[number];
export type Material = (typeof MATERIALS)[number];
export type Framework = (typeof FRAMEWORKS)[number];
export type PropType = 'number' | 'boolean' | 'string' | 'enum';
export type PropValue = number | boolean | string;

export interface PropSpec {
  name: string;
  type: PropType;
  description: string;
  default?: PropValue;
  optional?: boolean;
  bindable?: boolean;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: string[];
}

export interface EventSpec {
  name: string;
  detail: 'none' | 'number' | 'boolean' | 'string' | 'object';
  description: string;
}

export interface CssVarSpec {
  name: string;
  light: string;
  dark: string;
  description: string;
}

export interface KeyboardExpectation {
  focused?: string;
  selector?: string;
  attribute?: string;
  equals?: string | null;
  event?: string;
  detail?: unknown;
}

export interface KeyboardStep {
  name: string;
  focus?: string;
  keys: string[];
  expect: KeyboardExpectation[];
}

export interface PieceJson {
  name: string;
  slug: string;
  category: Category;
  material: Material;
  description: string;
  added: string;
  animated: boolean;
  template: 'effect' | 'shader' | 'three' | 'scroll' | 'component';
  stage: 'fill' | 'center' | 'page';
  props: PropSpec[];
  events?: EventSpec[];
  slots?: Array<{ name: string; description: string }>;
  cssVars: CssVarSpec[];
  peerDependencies?: { three?: string };
  example?: { props?: Record<string, PropValue>; children?: string };
  screenshot?: { seed?: number; time?: number; props?: Record<string, PropValue> };
  accessibility: {
    role: 'decorative' | 'interactive';
    pattern?: string;
    notes: string;
    keyboard?: KeyboardStep[];
  };
  performance: {
    notes?: string;
    coreBytes?: number | null;
    mainThread?: MainThreadRecord | null;
  };
}

/** What `npm run perf -- --write` records; docs/contract.md defines each figure. */
export interface MainThreadRecord {
  method: string;
  environment: string;
  /** The day it was measured, as YYYY-MM-DD. */
  measured: string;
  values: {
    driver: 'pointer' | 'scroll' | 'press';
    frames: number;
    frameMedianMs: number;
    frameP95Ms: number;
    mountTaskMs: number;
    resizeTaskMs: number;
    mountTaskSlowCpuMs: number;
    resizeTaskSlowCpuMs: number;
  };
}

/** `paper-sea` becomes `PaperSea`. */
export function pascalCase(slug: string): string {
  return slug.replace(/(^|-)([a-z0-9])/g, (_, __, letter: string) => letter.toUpperCase());
}

/** `paper-sea` becomes `paperSea`. */
export function camelCase(slug: string): string {
  const pascal = pascalCase(slug);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}
