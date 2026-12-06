import { type Framework, type PieceJson, type PropValue, pascalCase } from './piece-types.ts';

/** Where the snippets assume the files were installed, relative to the file that imports them. */
export const INSTALL_DIR = './swatchbook';

/** The file name of each framework's entry once installed, and the name it exports. */
export function entryOf(
  piece: Pick<PieceJson, 'slug'>,
  framework: Framework,
): { file: string; name: string } {
  const pascal = pascalCase(piece.slug);
  switch (framework) {
    case 'react':
      return { file: `${pascal}.tsx`, name: pascal };
    case 'vue':
      return { file: `${pascal}.vue`, name: pascal };
    case 'svelte':
      return { file: `${pascal}.svelte`, name: pascal };
    case 'angular':
      return { file: `${piece.slug}.component.ts`, name: `${pascal}Component` };
    case 'vanilla':
      return { file: `${piece.slug}.element.ts`, name: `${pascal}Element` };
  }
}

function exampleProps(piece: PieceJson): Array<[string, PropValue]> {
  return Object.entries(piece.example?.props ?? {});
}

function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

function jsxAttributes(props: Array<[string, PropValue]>): string {
  return props
    .map(([name, value]) => {
      if (value === true) return ` ${name}`;
      if (typeof value === 'string') return ` ${name}="${value}"`;
      return ` ${name}={${value}}`;
    })
    .join('');
}

function element(tag: string, attributes: string, children: string | undefined): string {
  return children ? `<${tag}${attributes}>${children}</${tag}>` : `<${tag}${attributes} />`;
}

/**
 * A short usage example for one framework, built from piece.json's `example`. The import paths
 * assume the files were installed in `src/swatchbook` and the example lives in `src`.
 */
export function usageSnippet(piece: PieceJson, framework: Framework): string {
  const props = exampleProps(piece);
  const children = piece.example?.children;
  const { name } = entryOf(piece, framework);
  const tag = `sb-${piece.slug}`;
  switch (framework) {
    case 'react':
      return [
        `import { ${name} } from '${INSTALL_DIR}/${name}';`,
        '',
        element(name, jsxAttributes(props), children),
      ].join('\n');
    case 'vue': {
      const attributes = props
        .map(([prop, value]) => {
          if (value === true) return ` ${prop}`;
          if (typeof value === 'string') return ` ${prop}="${value}"`;
          return ` :${prop}="${value}"`;
        })
        .join('');
      return [
        '<script setup>',
        `import ${name} from '${INSTALL_DIR}/${name}.vue';`,
        '</script>',
        '',
        '<template>',
        `  ${element(name, attributes, children)}`,
        '</template>',
      ].join('\n');
    }
    case 'svelte': {
      const attributes = props
        .map(([prop, value]) =>
          typeof value === 'string' ? ` ${prop}="${value}"` : ` ${prop}={${value}}`,
        )
        .join('');
      return [
        '<script>',
        `  import ${name} from '${INSTALL_DIR}/${name}.svelte';`,
        '</script>',
        '',
        element(name, attributes, children),
      ].join('\n');
    }
    case 'angular': {
      const attributes = props
        .map(([prop, value]) =>
          typeof value === 'string' ? ` ${prop}="${value}"` : ` [${prop}]="${value}"`,
        )
        .join('');
      const markup = children
        ? `<${tag}${attributes}>${children}</${tag}>`
        : `<${tag}${attributes} />`;
      return [
        "import { Component } from '@angular/core';",
        `import { ${name} } from '${INSTALL_DIR}/${piece.slug}.component';`,
        '',
        '@Component({',
        "  selector: 'app-example',",
        `  imports: [${name}],`,
        `  template: \`${markup}\`,`,
        '})',
        'export class Example {}',
      ].join('\n');
    }
    case 'vanilla': {
      const attributes = props
        .filter(([, value]) => value !== false)
        .map(([prop, value]) => (value === true ? ` ${kebab(prop)}` : ` ${kebab(prop)}="${value}"`))
        .join('');
      return [
        '<!-- A page without a build step needs the JavaScript files, from jsrepo/js. -->',
        `<link rel="stylesheet" href="${INSTALL_DIR}/core/${piece.slug}.css" />`,
        `<script type="module" src="${INSTALL_DIR}/${piece.slug}.element.js"></script>`,
        '',
        `<${tag}${attributes}>${children ?? ''}</${tag}>`,
      ].join('\n');
    }
  }
}
