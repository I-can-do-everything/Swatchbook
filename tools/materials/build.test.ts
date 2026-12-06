import { describe, expect, it } from 'vitest';
import { buildMaterials, contrastFigures, paletteProblems, stylesheets } from './build.ts';
import { type MaterialPalette, PALETTES } from './palettes.ts';

describe('the material palettes', () => {
  it.each(PALETTES.map((palette) => [palette.name, palette] as const))(
    '%s reaches every contrast it promises, in both themes, with no neon',
    (_, palette) => {
      expect(paletteProblems(palette)).toEqual([]);
      expect(contrastFigures(palette)).toHaveLength(palette.pairs.length * 2);
    },
  );

  it('fails a pair that falls below its minimum', () => {
    const paper = PALETTES.find((palette) => palette.name === 'paper') as MaterialPalette;
    const faded: MaterialPalette = {
      ...paper,
      tokens: { ...paper.tokens, ink: ['#b8b0a2', '#ece5d6'] },
    };
    const problems = paletteProblems(faded);
    expect(problems.some((problem) => /ink on surface .* light theme/.test(problem))).toBe(true);
  });

  it('fails a color that reads as neon', () => {
    const print = PALETTES.find((palette) => palette.name === 'print') as MaterialPalette;
    const pink: MaterialPalette = {
      ...print,
      tokens: { ...print.tokens, 'accent-2': ['#ff48b0', '#e4806f'] },
    };
    expect(paletteProblems(pink).some((problem) => problem.includes('too saturated'))).toBe(true);
  });

  it('writes one stylesheet per material and a shared one, in the swatchbook layer', () => {
    const files = stylesheets();
    expect([...files.keys()].sort()).toEqual(
      ['clay', 'glass', 'ink', 'line', 'paper', 'print', 'shared'].map((name) => `${name}.css`),
    );
    for (const css of files.values()) {
      expect(css).toContain('@layer swatchbook {');
      expect(css).toMatch(/--sb-[a-z]+-[a-z0-9-]+: light-dark\(#[0-9a-f]{6,8}, #[0-9a-f]{6,8}\);/);
    }
  });

  it('has committed stylesheets and docs figures that match the tokens', () => {
    const { changed } = buildMaterials({ check: true });
    expect(changed, 'run npm run materials').toEqual([]);
  });
});
