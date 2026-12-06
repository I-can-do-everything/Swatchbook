import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { generatePiece } from '../new-piece/generate.ts';
import { loadPieces, validatePiece } from './piece.ts';

let root: string;

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function withPiece(): string {
  root = mkdtempSync(path.join(tmpdir(), 'sb-load-'));
  generatePiece({
    name: 'Kept',
    category: 'backgrounds',
    material: 'paper',
    description: 'A sheet that stays.',
    root,
  });
  return root;
}

describe('loadPieces', () => {
  it('reads the pieces and passes over hidden files the OS leaves behind', () => {
    withPiece();
    writeFileSync(path.join(root, 'backgrounds', '.DS_Store'), '');
    expect(loadPieces(root).map((piece) => piece.id)).toEqual(['backgrounds/kept']);
  });

  it('refuses a folder in a category that has no piece.json', () => {
    withPiece();
    mkdirSync(path.join(root, 'heroes', 'half-made', 'core'), { recursive: true });
    expect(() => loadPieces(root)).toThrow(/half-made has no piece\.json/);
  });

  it('refuses a stray file in a category folder', () => {
    withPiece();
    writeFileSync(path.join(root, 'backgrounds', 'notes.txt'), 'todo');
    expect(() => loadPieces(root)).toThrow(/notes\.txt has no piece\.json/);
  });

  it('refuses a folder that is not a category', () => {
    withPiece();
    mkdirSync(path.join(root, 'widgets', 'thing'), { recursive: true });
    expect(() => loadPieces(root)).toThrow(/widgets is not a category/);
  });
});

describe('validatePiece', () => {
  it('requires at least one keyboard step from an interactive piece', () => {
    root = mkdtempSync(path.join(tmpdir(), 'sb-keys-'));
    generatePiece({
      name: 'Press',
      category: 'components',
      material: 'clay',
      template: 'component',
      description: 'A button that stays pressed.',
      root,
    });
    const piece = JSON.parse(
      readFileSync(path.join(root, 'components', 'press', 'piece.json'), 'utf8'),
    );
    expect(validatePiece(piece)).toEqual([]);
    const silent = { ...piece, accessibility: { ...piece.accessibility, keyboard: [] } };
    expect(validatePiece(silent).join('\n')).toMatch(/keyboard/);
  });
});
