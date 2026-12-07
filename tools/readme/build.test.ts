import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { generatePiece } from '../new-piece/generate.ts';
import { buildReadmes, CATALOG_END, CATALOG_START, SUMMARY_END, SUMMARY_START } from './build.ts';

let root: string;

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function setup(): { pieces: string; rootReadme: string } {
  root = mkdtempSync(path.join(tmpdir(), 'sb-readme-'));
  const pieces = path.join(root, 'pieces');
  const rootReadme = path.join(root, 'README.md');
  writeFileSync(
    rootReadme,
    `# Library\n\n${SUMMARY_START}\n\nstale summary\n\n${SUMMARY_END}\n\n${CATALOG_START}\n\nstale catalog\n\n${CATALOG_END}\n\nAfter.\n`,
  );
  return { pieces, rootReadme };
}

describe('buildReadmes', () => {
  it('writes a README per piece from piece.json and fills the root catalog', () => {
    const { pieces, rootReadme } = setup();
    generatePiece({ name: 'Test toggle', category: 'components', material: 'print', root: pieces });
    generatePiece({ name: 'Test sheet', category: 'backgrounds', material: 'paper', root: pieces });
    const { changed } = buildReadmes({ piecesDir: pieces, rootReadme });
    expect(changed).toHaveLength(3);

    const readme = readFileSync(path.join(pieces, 'components/test-toggle/README.md'), 'utf8');
    for (const heading of [
      '# Test toggle',
      '## Install',
      '## Usage',
      '## Props',
      '## Accessibility',
    ]) {
      expect(readme).toContain(`\n${heading}\n`);
    }
    for (const title of ['React', 'Vue', 'Svelte', 'Angular', 'Plain HTML']) {
      expect(readme).toContain(`### ${title}`);
    }
    expect(readme).toMatch(/\| `pressed` +\| boolean +\| `false` +\|/);
    expect(readme).toContain('`v-model:pressed`');
    expect(readme).toContain('npx jsrepo add test-toggle-react');

    const sheet = readFileSync(path.join(pieces, 'backgrounds/test-sheet/README.md'), 'utf8');
    expect(sheet).toMatch(/\| `seed` +\| number from 0 to 9999 +\| `1` +\|/);
    expect(sheet).toContain('`shared/runtime/loop.ts`');

    const catalog = readFileSync(rootReadme, 'utf8');
    expect(catalog).toContain('### Backgrounds');
    expect(catalog).toContain('[Test toggle](pieces/components/test-toggle/)');
    expect(catalog).not.toContain('stale');
    expect(catalog).toContain('After.');
    expect(catalog).toContain(
      'The library holds two pieces so far: one interface component and one 3D background, covering paper and print, two of the six materials.',
    );
  });

  it('reports nothing to do on a second run, and check mode reports stale files', () => {
    const { pieces, rootReadme } = setup();
    generatePiece({ name: 'Test sheet', category: 'backgrounds', material: 'paper', root: pieces });
    buildReadmes({ piecesDir: pieces, rootReadme });
    expect(buildReadmes({ piecesDir: pieces, rootReadme, check: true }).changed).toEqual([]);

    const json = path.join(pieces, 'backgrounds/test-sheet/piece.json');
    writeFileSync(
      json,
      readFileSync(json, 'utf8').replace('describe what it does', 'it draws rings'),
    );
    const stale = buildReadmes({ piecesDir: pieces, rootReadme, check: true }).changed;
    expect(stale.map((file) => path.basename(file))).toContain('README.md');
  });

  it('writes the empty catalog when there are no pieces', () => {
    const { pieces, rootReadme } = setup();
    buildReadmes({ piecesDir: pieces, rootReadme });
    const text = readFileSync(rootReadme, 'utf8');
    expect(text).toContain('No pieces yet.');
    expect(text).toContain('No pieces are built yet.');
  });
});
