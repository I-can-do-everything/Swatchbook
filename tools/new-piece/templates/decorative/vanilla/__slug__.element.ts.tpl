import {
  type AttributeType,
  observedAttributes,
  parseAttribute,
  propName,
} from '../../../../shared/runtime/element';
import { defineElement, ElementBase } from '../../../../shared/runtime/env';
import type { OptionsInput, PieceInstance } from '../../../../shared/runtime/options';
import { type __Pascal__Options, mount } from '../core/__slug__';

const types = {
__attributeTypes__
} satisfies Record<keyof __Pascal__Options, AttributeType>;

type Key = keyof __Pascal__Options;

/** `<sb-__slug__>`: the plain HTML version. Set options as attributes or as properties. */
export class __Pascal__Element extends ElementBase {
  static readonly observedAttributes = observedAttributes(types);

  #options: OptionsInput<__Pascal__Options> = {};
  #piece: PieceInstance<__Pascal__Options> | undefined;

  connectedCallback(): void {
    // A property set before the element was defined hides the setter; move it through the setter.
    for (const key of Object.keys(types) as Key[]) {
      if (!Object.hasOwn(this, key)) continue;
      const value = this[key];
      Reflect.deleteProperty(this, key);
      this.#set(key, value);
    }
    this.#piece ??= mount(this, this.#options);
  }

  disconnectedCallback(): void {
    this.#piece?.destroy();
    this.#piece = undefined;
  }

  attributeChangedCallback(name: string, _previous: string | null, value: string | null): void {
    const key = propName(name) as Key;
    this.#set(key, parseAttribute(types[key], value));
  }

  #set(key: Key, value: unknown): void {
    this.#options = { ...this.#options, [key]: value };
    this.#piece?.update(this.#options);
  }

__accessors__
}

defineElement('sb-__slug__', __Pascal__Element);

declare global {
  interface HTMLElementTagNameMap {
    'sb-__slug__': __Pascal__Element;
  }
}
