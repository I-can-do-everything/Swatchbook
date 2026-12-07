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

// Attributes that describe the host element itself, its place on the page, or Angular's
// bookkeeping, and so stay where the page put them.
const HOST_ATTRIBUTES =
  /^(class|style|slot|part|hidden|inert|dir|lang|is|ng-.*|_ng.*|ngh|ngskiphydration)$/i;

/**
 * For an interactive component whose host element is not its control (a custom element, or an
 * Angular component's host), moves the attributes the page puts on the host, such as `id`,
 * `aria-*`, `data-*` and `title`, to the control inside it, and keeps moving any the page adds
 * or changes later. `class`, `style` and the attributes in `HOST_ATTRIBUTES` stay on the host,
 * and so do the component's own props, named in `props` in camelCase. Returns a function that
 * stops watching.
 *
 * A moved attribute is gone from the host, so a later removal by the page cannot reach the
 * control; set it to a new value instead.
 */
export function forwardAttributes(
  host: Element,
  control: Element,
  props: readonly string[],
): () => void {
  const own = new Set(props.flatMap((prop) => [prop.toLowerCase(), attributeName(prop)]));
  const move = () => {
    for (const { name, value } of [...host.attributes]) {
      if (HOST_ATTRIBUTES.test(name) || own.has(name.toLowerCase())) continue;
      control.setAttribute(name, value);
      host.removeAttribute(name);
    }
  };
  move();
  const observer = new MutationObserver(move);
  observer.observe(host, { attributes: true });
  return () => observer.disconnect();
}

/**
 * Runs a component's own response to `event` once the event has reached every listener on the
 * page, unless one of them called `preventDefault()`. A custom element or an Angular component
 * listens on its control, which the event reaches before the page's listeners on the host, so
 * it cannot decide at once. The wait is one task.
 */
export function unlessPrevented(event: Event, action: () => void): () => void {
  if (event.defaultPrevented) return () => {};
  const timer = setTimeout(() => {
    if (!event.defaultPrevented) action();
  }, 0);
  return () => clearTimeout(timer);
}
