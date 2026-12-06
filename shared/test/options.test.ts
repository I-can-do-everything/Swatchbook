import { describe, expect, it } from 'vitest';
import { attributeName, observedAttributes, parseAttribute, propName } from '../runtime/element.ts';
import { changedKeys, claimRoot, withDefaults } from '../runtime/options.ts';

describe('withDefaults', () => {
  it('reports what it resolved to the contract tests, and only when they listen', () => {
    const key = Symbol.for('swatchbook.options');
    const seen: object[] = [];
    const scope = globalThis as Record<symbol, unknown>;
    expect(withDefaults({ speed: 1 }, { speed: 2 })).toEqual({ speed: 2 });
    scope[key] = (options: object) => seen.push(options);
    try {
      withDefaults({ speed: 1, seed: 0 }, { speed: undefined, seed: 4 });
    } finally {
      delete scope[key];
    }
    expect(seen).toEqual([{ speed: 1, seed: 4 }]);
  });

  it('keeps defaults for options that are undefined', () => {
    const defaults = { speed: 1, seed: 1, label: 'a' };
    expect(withDefaults(defaults, { speed: undefined, seed: 4 }, { label: 'b' })).toEqual({
      speed: 1,
      seed: 4,
      label: 'b',
    });
    expect(defaults.seed).toBe(1);
  });

  it('gives an update that leaves an option out its default, not the previous value', () => {
    const defaults = { speed: 1, seed: 1 };
    const first = withDefaults(defaults, { speed: 2, seed: 4 });
    expect(first).toEqual({ speed: 2, seed: 4 });
    // update(next) resolves its options from the defaults alone, never from the previous ones.
    expect(withDefaults(defaults, { seed: 4 })).toEqual({ speed: 1, seed: 4 });
    expect(withDefaults(defaults, {})).toEqual(defaults);
  });
});

describe('changedKeys', () => {
  it('lists keys whose values differ', () => {
    expect(changedKeys({ a: 1, b: 2, c: Number.NaN }, { a: 1, b: 3, c: Number.NaN })).toEqual([
      'b',
    ]);
  });
});

describe('claimRoot', () => {
  it('adds the class and removes it only if it added it', () => {
    const element = document.createElement('div');
    const release = claimRoot(element, 'sb-x');
    expect(element.className).toBe('sb-x');
    release();
    expect(element.className).toBe('');
    element.className = 'sb-x';
    claimRoot(element, 'sb-x')();
    expect(element.className).toBe('sb-x');
  });
});

describe('attributes', () => {
  it('maps camelCase props to hyphenated attributes and back', () => {
    expect(attributeName('stillTime')).toBe('still-time');
    expect(propName('still-time')).toBe('stillTime');
    expect(observedAttributes({ seed: 'number', paused: 'boolean' })).toEqual(['seed', 'paused']);
  });

  it('parses attribute values the way HTML does', () => {
    expect(parseAttribute('number', '2.5')).toBe(2.5);
    expect(parseAttribute('number', 'fast')).toBeUndefined();
    expect(parseAttribute('number', '')).toBeUndefined();
    expect(parseAttribute('number', null)).toBeUndefined();
    expect(parseAttribute('boolean', '')).toBe(true);
    expect(parseAttribute('boolean', 'false')).toBe(false);
    expect(parseAttribute('boolean', null)).toBe(false);
    expect(parseAttribute('string', 'ink')).toBe('ink');
  });
});
