import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import {
  CATEGORIES,
  type Category,
  type Framework,
  type PieceJson,
  type PropValue,
  pascalCase,
} from './piece-types.ts';

export * from './piece-types.ts';

export const ROOT = path.resolve(import.meta.dirname, '../..');
export const PIECES_DIR = path.join(ROOT, 'pieces');
export const SCHEMA_PATH = path.join(ROOT, 'schema/piece.schema.json');

export interface Piece extends PieceJson {
  /** `category/slug`, unique across the library. */
  id: string;
  dir: string;
  pascal: string;
  files: Record<Framework, string> & { core: string; css: string; usage: string };
}

/** The files every piece has, relative to its folder. */
export function pieceFiles(slug: string): Piece['files'] {
  const pascal = pascalCase(slug);
  return {
    core: `core/${slug}.ts`,
    css: `core/${slug}.css`,
    react: `react/${pascal}.tsx`,
    vue: `vue/${pascal}.vue`,
    svelte: `svelte/${pascal}.svelte`,
    angular: `angular/${slug}.component.ts`,
    vanilla: `vanilla/${slug}.element.ts`,
    usage: 'vanilla/usage.html',
  };
}

let validator: ReturnType<Ajv2020['compile']> | undefined;

/** Checks a parsed piece.json against the schema and the rules a schema cannot express. */
export function validatePiece(json: unknown, dir?: string): string[] {
  validator ??= new Ajv2020({ allErrors: true, strict: false }).compile(
    JSON.parse(readFileSync(SCHEMA_PATH, 'utf8')),
  );
  if (!validator(json)) {
    return (validator.errors ?? []).map(
      (error) => `${error.instancePath || '(root)'} ${error.message ?? 'is invalid'}`,
    );
  }
  const piece = json as PieceJson;
  const errors: string[] = [];
  const names = new Set<string>();
  for (const prop of piece.props) {
    if (names.has(prop.name)) errors.push(`prop "${prop.name}" is declared twice`);
    names.add(prop.name);
    if (
      prop.type === 'enum' &&
      prop.default !== undefined &&
      !prop.options?.includes(String(prop.default))
    ) {
      errors.push(`prop "${prop.name}" has a default that is not one of its options`);
    }
    if (prop.type === 'number' && typeof prop.default === 'number') {
      if (prop.min !== undefined && prop.default < prop.min) {
        errors.push(`prop "${prop.name}" has a default below its minimum`);
      }
      if (prop.max !== undefined && prop.default > prop.max) {
        errors.push(`prop "${prop.name}" has a default above its maximum`);
      }
    }
  }
  // Interface components may animate with CSS alone, where a seed and a pause make no sense; the
  // browser tests still require all three from any piece that runs a frame loop.
  if (piece.animated && piece.accessibility.role === 'decorative') {
    for (const required of ['seed', 'time', 'paused']) {
      if (!names.has(required)) {
        errors.push(`animated decorative pieces must declare the "${required}" prop`);
      }
    }
  }
  if (piece.template === 'three' && !piece.peerDependencies?.three) {
    errors.push('pieces from the three template declare three in peerDependencies');
  }
  if (piece.props.filter((prop) => prop.bindable).length > 1) {
    errors.push('a piece can have at most one bindable prop');
  }
  for (const event of piece.events ?? []) {
    if (names.has(event.name)) errors.push(`event "${event.name}" has the same name as a prop`);
  }
  for (const variable of piece.cssVars) {
    if (!variable.name.startsWith(`--sb-${piece.slug}-`)) {
      errors.push(`custom property ${variable.name} must start with --sb-${piece.slug}-`);
    }
  }
  const eventNames = new Set((piece.events ?? []).map((event) => event.name));
  for (const prop of piece.props) if (prop.bindable) eventNames.add(`${prop.name}Change`);
  for (const step of piece.accessibility.keyboard ?? []) {
    for (const expectation of step.expect) {
      if (expectation.event && !eventNames.has(expectation.event)) {
        errors.push(
          `keyboard step "${step.name}" expects an undeclared event "${expectation.event}"`,
        );
      }
    }
  }
  if (dir) {
    const folder = path.basename(dir);
    const category = path.basename(path.dirname(dir));
    if (folder !== piece.slug)
      errors.push(`slug "${piece.slug}" does not match folder "${folder}"`);
    if (category !== piece.category) {
      errors.push(`category "${piece.category}" does not match folder "${category}"`);
    }
  }
  return errors;
}

/** The description the generator writes when it is given none. The contract tests reject it. */
export const PLACEHOLDER_DESCRIPTION = 'describe what it does in one sentence';

// Names the OS or an editor leaves in folders, such as .DS_Store, are not pieces.
const hidden = (name: string) => name.startsWith('.');

/**
 * Reads every piece under `root` (pieces/ by default), sorted by id. Throws on invalid ones, and
 * on anything under pieces/ that is not a category folder holding piece folders, so a piece
 * without its piece.json cannot sit there unseen by every tool.
 */
export function loadPieces(root = PIECES_DIR): Piece[] {
  const pieces: Piece[] = [];
  if (!existsSync(root)) return pieces;
  const where = (target: string) => path.relative(ROOT, target) || target;
  for (const category of readdirSync(root).sort()) {
    if (hidden(category)) continue;
    const categoryDir = path.join(root, category);
    if (!CATEGORIES.includes(category as Category) || !statSync(categoryDir).isDirectory()) {
      throw new Error(
        `${where(categoryDir)} is not a category. Pieces live in ${CATEGORIES.map((name) => `pieces/${name}`).join(', ')}.`,
      );
    }
    for (const slug of readdirSync(categoryDir).sort()) {
      if (hidden(slug)) continue;
      const dir = path.join(categoryDir, slug);
      const file = path.join(dir, 'piece.json');
      if (!existsSync(file)) {
        throw new Error(
          `${where(dir)} has no piece.json. Every entry in a category folder is a piece: add its piece.json or remove it.`,
        );
      }
      const json: unknown = JSON.parse(readFileSync(file, 'utf8'));
      const errors = validatePiece(json, dir);
      if (errors.length > 0) {
        throw new Error(`${path.relative(ROOT, file)} is invalid:\n  ${errors.join('\n  ')}`);
      }
      const piece = json as PieceJson;
      pieces.push({
        ...piece,
        id: `${piece.category}/${piece.slug}`,
        dir,
        pascal: pascalCase(piece.slug),
        files: pieceFiles(piece.slug),
      });
    }
  }
  return pieces;
}

/** Default values of every prop that has one. */
export function defaultProps(piece: PieceJson): Record<string, PropValue> {
  const values: Record<string, PropValue> = {};
  for (const prop of piece.props) if (prop.default !== undefined) values[prop.name] = prop.default;
  return values;
}
