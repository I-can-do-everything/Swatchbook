import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadPieces, validatePiece } from '../lib/piece.ts';
import { generatePiece, slugify } from './generate.ts';

let root: string;

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function fresh(): string {
  root = mkdtempSync(path.join(tmpdir(), 'sb-generate-'));
  return root;
}

describe('generatePiece', () => {
  it.each([
    ['backgrounds', 'effect'],
    ['heroes', 'shader'],
    ['backgrounds', 'three'],
    ['motion', 'scroll'],
    ['components', 'component'],
  ] as const)('creates a valid %s piece from the %s template', (category, template) => {
    const files = generatePiece({
      name: 'Test sheet',
      category,
      material: 'paper',
      template,
      description: 'A "quoted" sheet & more.',
      root: fresh(),
    });
    const relative = files.map((file) => path.relative(path.join(root, category), file));
    expect(relative).toEqual(
      expect.arrayContaining([
        'test-sheet/piece.json',
        'test-sheet/core/test-sheet.ts',
        'test-sheet/core/test-sheet.css',
        'test-sheet/react/TestSheet.tsx',
        'test-sheet/vue/TestSheet.vue',
        'test-sheet/svelte/TestSheet.svelte',
        'test-sheet/angular/test-sheet.component.ts',
        'test-sheet/vanilla/test-sheet.element.ts',
        'test-sheet/vanilla/usage.html',
      ]),
    );
    for (const file of files) expect(readFileSync(file, 'utf8')).not.toMatch(/__[A-Za-z]+__/);
    const json = JSON.parse(
      readFileSync(path.join(root, category, 'test-sheet/piece.json'), 'utf8'),
    );
    expect(json.description).toBe('A "quoted" sheet & more.');
    expect(json.template).toBe(template);
    expect(validatePiece(json, path.join(root, category, 'test-sheet'))).toEqual([]);
    expect(loadPieces(root).map((piece) => piece.id)).toEqual([`${category}/test-sheet`]);
  });

  it('writes the custom property defaults into both piece.json and the stylesheet', () => {
    generatePiece({ name: 'Ink pool', category: 'backgrounds', material: 'ink', root: fresh() });
    const dir = path.join(root, 'backgrounds/ink-pool');
    const json = JSON.parse(readFileSync(path.join(dir, 'piece.json'), 'utf8'));
    const css = readFileSync(path.join(dir, 'core/ink-pool.css'), 'utf8');
    for (const variable of json.cssVars) {
      expect(css).toContain(`${variable.name}: light-dark(${variable.light}, ${variable.dark})`);
    }
  });

  it('refuses a name that is already used in any category', () => {
    generatePiece({ name: 'Dup', category: 'heroes', material: 'clay', root: fresh() });
    expect(() =>
      generatePiece({ name: 'Dup', category: 'motion', material: 'clay', root }),
    ).toThrow(/already exists/);
  });

  it('refuses unknown categories, materials and names without letters', () => {
    fresh();
    expect(() =>
      generatePiece({ name: 'X', category: 'misc' as 'heroes', material: 'paper', root }),
    ).toThrow(/Unknown category/);
    expect(() =>
      generatePiece({ name: 'X', category: 'heroes', material: 'wood' as 'paper', root }),
    ).toThrow(/Unknown material/);
    expect(() =>
      generatePiece({ name: '123', category: 'heroes', material: 'paper', root }),
    ).toThrow(/usable slug/);
  });

  it('slugifies names', () => {
    expect(slugify('Two-color Clouds')).toBe('two-color-clouds');
    expect(slugify('  Moiré ')).toBe('moire');
  });
});
