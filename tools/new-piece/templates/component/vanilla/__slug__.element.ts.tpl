import { forwardAttributes, unlessPrevented } from '../../../../shared/runtime/element';
import { defineElement, ElementBase } from '../../../../shared/runtime/env';
import { classes, nextPressed } from '../core/__slug__';

/**
 * `<sb-__slug__>`: the plain HTML version. Its children become the button label.
 * Fires `pressedchange` with the new state in `event.detail`. Attributes other than its own,
 * such as `id` or `aria-describedby`, move to the button; a click listener on the element that
 * calls `preventDefault()` stops the toggle.
 */
export class __Pascal__Element extends ElementBase {
  static readonly observedAttributes = ['pressed', 'disabled'];

  #button: HTMLButtonElement | undefined;
  #stopForwarding: (() => void) | undefined;

  connectedCallback(): void {
    if (!this.#button) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = classes.root;
      const label = document.createElement('span');
      label.className = classes.label;
      label.append(...this.childNodes);
      button.append(label);
      // The page's own click listeners on the element hear the click after the button does.
      button.addEventListener('click', (event) => unlessPrevented(event, () => this.#toggle()));
      this.#button = button;
      this.append(button);
    }
    this.#stopForwarding ??= forwardAttributes(
      this,
      this.#button,
      __Pascal__Element.observedAttributes,
    );
    this.#render();
  }

  disconnectedCallback(): void {
    this.#stopForwarding?.();
    this.#stopForwarding = undefined;
  }

  attributeChangedCallback(): void {
    this.#render();
  }

  get pressed(): boolean {
    return this.hasAttribute('pressed') && this.getAttribute('pressed') !== 'false';
  }
  set pressed(value: boolean) {
    this.toggleAttribute('pressed', value);
  }

  get disabled(): boolean {
    return this.hasAttribute('disabled') && this.getAttribute('disabled') !== 'false';
  }
  set disabled(value: boolean) {
    this.toggleAttribute('disabled', value);
  }

  #toggle(): void {
    if (!this.isConnected) return;
    const next = nextPressed(this.pressed, this.disabled);
    if (next === this.pressed) return;
    this.pressed = next;
    this.dispatchEvent(new CustomEvent('pressedchange', { detail: next, bubbles: true }));
  }

  #render(): void {
    if (!this.#button) return;
    this.#button.setAttribute('aria-pressed', String(this.pressed));
    this.#button.disabled = this.disabled;
  }
}

defineElement('sb-__slug__', __Pascal__Element);

declare global {
  interface HTMLElementTagNameMap {
    'sb-__slug__': __Pascal__Element;
  }
}
