/** The prop types a custom element can read from an attribute. */
export type AttributeType = 'number' | 'boolean' | 'string';

/** `minSize` becomes `min-size`: attributes are lowercase, so camelCase props are hyphenated. */
export function attributeName(prop: string): string {
  return prop.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

/** `min-size` becomes `minSize`. */
export function propName(attribute: string): string {
  return attribute.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

/** The attributes a custom element should observe for a set of props. */
export function observedAttributes(types: Readonly<Record<string, AttributeType>>): string[] {
  return Object.keys(types).map(attributeName);
}

/**
 * Converts an attribute value to a prop value. A removed attribute gives undefined, so the
 * piece falls back to its default. Booleans follow HTML: present means true, except "false".
 */
export function parseAttribute(
  type: AttributeType,
  value: string | null,
): number | boolean | string | undefined {
  if (type === 'boolean') return value !== null && value !== 'false';
  if (value === null) return undefined;
  if (type === 'number') {
    const number = Number(value);
    return value.trim() === '' || Number.isNaN(number) ? undefined : number;
  }
  return value;
}
