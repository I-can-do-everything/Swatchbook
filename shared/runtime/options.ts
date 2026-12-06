/**
 * Options as frameworks pass them. Any option may be left out or undefined, and both mean
 * "use the default".
 */
export type OptionsInput<Options> = { [Key in keyof Options]?: Options[Key] | undefined };

/** What every piece's `mount` returns. */
export interface PieceInstance<Options> {
  /**
   * Replaces the options. Options that are left out or undefined go back to their defaults,
   * the way a framework prop does when it is removed, so call it with every option each time.
   */
  update(options: OptionsInput<Options>): void;
  /** Removes everything the piece added: elements, listeners, observers, frames and contexts. */
  destroy(): void;
}

// The contract tests define a function under this key to see the options each core resolves,
// which proves that every framework version passes every prop through. Pages never define it.
const OPTIONS_PROBE = Symbol.for('swatchbook.options');

/**
 * Merges options over defaults, skipping undefined values. Frameworks pass undefined for props
 * that were not set, and those must not erase a default.
 */
export function withDefaults<Options extends object>(
  defaults: Options,
  ...sources: ReadonlyArray<OptionsInput<Options> | undefined>
): Options {
  const result = { ...defaults };
  for (const source of sources) {
    if (!source) continue;
    for (const key of Object.keys(source) as Array<keyof Options>) {
      const value = source[key];
      if (value !== undefined) result[key] = value as Options[keyof Options];
    }
  }
  (globalThis as { [OPTIONS_PROBE]?: (options: object) => void })[OPTIONS_PROBE]?.(result);
  return result;
}

/** The keys whose values differ between two option objects. */
export function changedKeys<Options extends object>(
  before: Options,
  after: Options,
): Array<keyof Options> {
  return (Object.keys(after) as Array<keyof Options>).filter(
    (key) => !Object.is(before[key], after[key]),
  );
}

/**
 * Adds the piece's class to its root element and returns a function that removes it again,
 * unless the class was already there (React, Vue, Svelte and Angular render it themselves).
 */
export function claimRoot(element: Element, className: string): () => void {
  if (element.classList.contains(className)) return () => {};
  element.classList.add(className);
  return () => element.classList.remove(className);
}
