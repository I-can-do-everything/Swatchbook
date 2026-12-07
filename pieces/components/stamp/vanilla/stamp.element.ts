import { forwardAttributes, unlessPrevented } from '../../../../shared/runtime/element';
import { defineElement, ElementBase } from '../../../../shared/runtime/env';
import { classes, mountMark, nextConfirmed, type StampMark, statusText } from '../core/stamp';

/**
 * `<sb-stamp>`: the plain HTML version. Its children become the button label. The button sits
 * in the element's own light DOM, so it submits a surrounding form like any button. Fires
 * `confirmedchange` with the new state in `event.detail`. Attributes other than its own, such as
 * `id` or `aria-describedby`, move to the button; a click listener on the element that calls
 * `preventDefault()` stops the stamp and the form.
 */
export class StampElement extends ElementBase {
  static readonly props = ['confirmed', 'disabled', 'mark', 'seed', 'type', 'name', 'value'];
  static readonly observedAttributes = StampElement.props;

  #button: HTMLButtonElement | undefined;
  #status: HTMLSpanElement | undefined;
  #root: HTMLSpanElement | undefined;
  #seal: StampMark | undefined;
  #stopForwarding: (() => void) | undefined;

  connectedCallback(): void {
    // A property set before the element was defined hides the setter; move it through the setter.
    for (const key of ['confirmed', 'disabled', 'mark', 'seed', 'type', 'name', 'value'] as const) {
      if (!Object.hasOwn(this, key)) continue;
      const value = this[key];
      Reflect.deleteProperty(this, key);
      (this as Record<typeof key, unknown>)[key] = value;
    }
    if (this.#root) {
      this.append(this.#root);
    } else {
      const root = document.createElement('span');
      root.className = classes.root;
      const button = document.createElement('button');
      button.className = classes.button;
      const label = document.createElement('span');
      label.className = classes.label;
      label.append(...this.childNodes);
      const stub = document.createElement('span');
      stub.className = classes.stub;
      stub.setAttribute('aria-hidden', 'true');
      button.append(label, stub);
      // The page's own click listeners on <sb-stamp> hear the click after the button does.
      button.addEventListener('click', (event) => unlessPrevented(event, () => this.#press()));
      const status = document.createElement('span');
      status.className = classes.status;
      status.setAttribute('role', 'status');
      root.append(button, status);
      this.append(root);
      this.#root = root;
      this.#button = button;
      this.#status = status;
    }
    const stub = this.#button?.querySelector<HTMLElement>(`.${classes.stub}`);
    if (stub) this.#seal ??= mountMark(stub, this.#options());
    if (this.#button) {
      this.#stopForwarding ??= forwardAttributes(this, this.#button, StampElement.props);
    }
    this.#render();
  }

  disconnectedCallback(): void {
    this.#stopForwarding?.();
    this.#stopForwarding = undefined;
    this.#seal?.destroy();
    this.#seal = undefined;
  }

  attributeChangedCallback(): void {
    this.#render();
  }

  get confirmed(): boolean {
    return this.#flag('confirmed');
  }
  set confirmed(value: boolean) {
    this.toggleAttribute('confirmed', Boolean(value));
  }

  get disabled(): boolean {
    return this.#flag('disabled');
  }
  set disabled(value: boolean) {
    this.toggleAttribute('disabled', Boolean(value));
  }

  get mark(): string | undefined {
    return this.getAttribute('mark') ?? undefined;
  }
  set mark(value: string | undefined) {
    this.#text('mark', value);
  }

  get seed(): number | undefined {
    const value = this.getAttribute('seed');
    return value === null || value === '' ? undefined : Number(value);
  }
  set seed(value: number | undefined) {
    this.#text('seed', value === undefined ? undefined : String(value));
  }

  get type(): 'submit' | 'button' {
    return this.getAttribute('type') === 'button' ? 'button' : 'submit';
  }
  set type(value: 'submit' | 'button' | undefined) {
    this.#text('type', value);
  }

  get name(): string | undefined {
    return this.getAttribute('name') ?? undefined;
  }
  set name(value: string | undefined) {
    this.#text('name', value);
  }

  get value(): string | undefined {
    return this.getAttribute('value') ?? undefined;
  }
  set value(value: string | undefined) {
    this.#text('value', value);
  }

  #flag(name: string): boolean {
    return this.hasAttribute(name) && this.getAttribute(name) !== 'false';
  }

  #text(name: string, value: string | undefined | null): void {
    if (value === undefined || value === null) this.removeAttribute(name);
    else this.setAttribute(name, value);
  }

  #options() {
    return { confirmed: this.confirmed, mark: this.mark, seed: this.seed };
  }

  #press(): void {
    if (this.disabled || !this.isConnected) return;
    this.#seal?.press();
    const next = nextConfirmed(this.confirmed, this.disabled);
    if (next === this.confirmed) return;
    this.confirmed = next;
    this.dispatchEvent(new CustomEvent('confirmedchange', { detail: next, bubbles: true }));
  }

  #render(): void {
    const button = this.#button;
    if (!button) return;
    button.type = this.type;
    button.disabled = this.disabled;
    for (const name of ['name', 'value'] as const) {
      const value = this[name];
      if (value === undefined) button.removeAttribute(name);
      else button.setAttribute(name, value);
    }
    if (this.#status) this.#status.textContent = statusText(this.confirmed, this.mark);
    this.#seal?.update(this.#options());
  }
}

defineElement('sb-stamp', StampElement);

declare global {
  interface HTMLElementTagNameMap {
    'sb-stamp': StampElement;
  }
}
