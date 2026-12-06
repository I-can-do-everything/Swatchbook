/** True when the code runs in a browser document rather than on a server. */
export function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

// Custom elements must extend HTMLElement, which does not exist during server rendering.
// Extending this stand-in keeps every element module importable on the server.
export const ElementBase: typeof HTMLElement =
  typeof HTMLElement === 'undefined' ? (class {} as unknown as typeof HTMLElement) : HTMLElement;

/** Registers a custom element once, and does nothing on the server or if the name is taken. */
export function defineElement(name: string, element: CustomElementConstructor): void {
  if (typeof customElements === 'undefined' || customElements.get(name)) return;
  customElements.define(name, element);
}

export function reportLater(error: unknown): void {
  // Rethrowing in a microtask surfaces the error in the console without breaking the caller,
  // so one failing piece cannot stop the others that share a frame.
  queueMicrotask(() => {
    throw error;
  });
}
