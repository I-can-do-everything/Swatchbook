import { defineElement, ElementBase } from '../../../../shared/runtime/env';
import { classes, nextPressed } from '../core/__slug__';

/**
 * `<sb-__slug__>`: the plain HTML version. Its children become the button label.
 * Fires `pressedchange` with the new state in `event.detail`.
 */
export class __Pascal__Element extends ElementBase {
  static readonly observedAttributes = ['pressed', 'disabled'];

  #button: HTMLButtonElement | undefined;

  connectedCallback(): void {
    if (this.#button) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = classes.root;
    const label = document.createElement('span');
    label.className = classes.label;
    label.append(...this.childNodes);
    button.append(label);
    button.addEventListener('click', () => this.#toggle());
    this.#button = button;
    this.append(button);
    this.#render();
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
