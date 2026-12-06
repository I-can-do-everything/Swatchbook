import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { formatFiles } from '../lib/format.ts';
import {
  CATEGORIES,
  type Category,
  camelCase,
  MATERIALS,
  type Material,
  PIECES_DIR,
  PLACEHOLDER_DESCRIPTION,
  pascalCase,
  validatePiece,
} from '../lib/piece.ts';

export const TEMPLATES = ['effect', 'shader', 'three', 'scroll', 'component'] as const;
export type Template = (typeof TEMPLATES)[number];

export interface NewPiece {
  name: string;
  category: Category;
  material: Material;
  template?: Template;
  description?: string;
  added?: string;
  /** The pieces folder to write into. Tests point this at a temporary folder. */
  root?: string;
}

const TEMPLATE_DIR = path.join(import.meta.dirname, 'templates');

interface TemplateProp {
  name: string;
  type: 'number' | 'boolean' | 'string' | 'enum';
  options?: string[];
}

/**
 * The framework files of decorative pieces are shared by every decorative template. Their prop
 * code is written from the props in the template's piece.json, so each template can have its own.
 */
function propTokens(template: Template): Record<string, string> {
  if (template === 'component') return {};
  const { props } = JSON.parse(
    readFileSync(path.join(TEMPLATE_DIR, template, 'piece.json.tpl'), 'utf8'),
  ) as { props: TemplateProp[] };
  const tsType = (prop: TemplateProp) =>
    prop.type === 'enum'
      ? (prop.options ?? []).map((option) => `'${option}'`).join(' | ')
      : prop.type;
  const typeLines = (indent: string) =>
    props.map((prop) => `${indent}${prop.name}?: ${tsType(prop)};`).join('\n');
  const angular = ['afterNextRender', 'ChangeDetectionStrategy', 'Component', 'computed'];
  angular.push('DestroyRef', 'ElementRef', 'effect', 'inject', 'input', 'ViewEncapsulation');
  if (props.some((prop) => prop.type === 'boolean')) angular.push('booleanAttribute');
  return {
    __propNames__: props.map((prop) => prop.name).join(', '),
    __vueProps__: typeLines('  '),
    __svelteProps__: typeLines('    '),
    __angularImports__: angular.join(', '),
    __angularInputs__: props
      .map((prop) =>
        prop.type === 'boolean'
          ? `  readonly ${prop.name} = input(false, { transform: booleanAttribute });`
          : `  readonly ${prop.name} = input<${tsType(prop)}>();`,
      )
      .join('\n'),
    __angularOptions__: props.map((prop) => `    ${prop.name}: this.${prop.name}(),`).join('\n'),
    __attributeTypes__: props
      .map((prop) => `  ${prop.name}: '${prop.type === 'enum' ? 'string' : prop.type}',`)
      .join('\n'),
    __accessors__: props
      .map((prop) =>
        [
          `  get ${prop.name}(): ${tsType(prop)} | undefined {`,
          `    return this.#options.${prop.name};`,
          '  }',
          `  set ${prop.name}(value: ${tsType(prop)} | undefined) {`,
          `    this.#set('${prop.name}', value);`,
          '  }',
        ].join('\n'),
      )
      .join('\n\n'),
    __usageAttributes__: props.some((prop) => prop.name === 'seed') ? ' seed="1"' : '',
  };
}

/** `Paper sea` becomes `paper-sea`. */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function listFiles(dir: string, base = dir): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full, base) : [path.relative(base, full)];
  });
}

/** Creates a piece folder with all five framework versions. Returns the files it wrote. */
export function generatePiece(input: NewPiece): string[] {
  const root = input.root ?? PIECES_DIR;
  const slug = slugify(input.name);
  if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(slug)) {
    throw new Error(`"${input.name}" does not make a usable slug. Start the name with a letter.`);
  }
  if (!CATEGORIES.includes(input.category)) {
    throw new Error(`Unknown category "${input.category}". Use one of: ${CATEGORIES.join(', ')}.`);
  }
  if (!MATERIALS.includes(input.material)) {
    throw new Error(`Unknown material "${input.material}". Use one of: ${MATERIALS.join(', ')}.`);
  }
  for (const category of CATEGORIES) {
    if (existsSync(path.join(root, category, slug))) {
      throw new Error(
        `A piece called "${slug}" already exists in ${category}. Choose another name.`,
      );
    }
  }
  const template = input.template ?? (input.category === 'components' ? 'component' : 'effect');
  if (!TEMPLATES.includes(template)) {
    throw new Error(`Unknown template "${template}". Use one of: ${TEMPLATES.join(', ')}.`);
  }
  const stage =
    input.category === 'components' ? 'center' : input.category === 'motion' ? 'page' : 'fill';
  const tokens: Record<string, string> = {
    __Pascal__: pascalCase(slug),
    __camel__: camelCase(slug),
    __slug__: slug,
    __name__: input.name,
    __category__: input.category,
    __material__: input.material,
    __template__: template,
    __stage__: stage,
    __added__: input.added ?? '1.0.0',
    __description__: input.description ?? `${input.name}: ${PLACEHOLDER_DESCRIPTION}.`,
    ...propTokens(template),
  };
  // Names and descriptions are free text, so they are escaped for the file they land in.
  const escapes: Record<string, (value: string) => string> = {
    json: (value) => JSON.stringify(value).slice(1, -1),
    html: (value) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
  };
  const fill = (text: string, encode: (value: string) => string = (value) => value) =>
    Object.entries(tokens).reduce(
      (result, [token, value]) => result.replaceAll(token, encode(value)),
      text,
    );

  const sources = template === 'component' ? ['component'] : ['decorative', template];
  const dir = path.join(root, input.category, slug);
  const written: string[] = [];
  for (const source of sources) {
    const sourceDir = path.join(TEMPLATE_DIR, source);
    for (const file of listFiles(sourceDir)) {
      const target = path.join(dir, fill(file).replace(/\.tpl$/, ''));
      const extension = path.extname(target).slice(1);
      const text = fill(readFileSync(path.join(sourceDir, file), 'utf8'), escapes[extension]);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, text);
      written.push(target);
    }
  }
  formatFiles([dir]);
  const errors = validatePiece(JSON.parse(readFileSync(path.join(dir, 'piece.json'), 'utf8')), dir);
  if (errors.length > 0)
    throw new Error(`The generated piece.json is invalid:\n  ${errors.join('\n  ')}`);
  return written.sort();
}
