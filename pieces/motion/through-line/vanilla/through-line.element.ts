import {
  type AttributeType,
  observedAttributes,
  parseAttribute,
  propName,
} from '../../../../shared/runtime/element';
import { defineElement, ElementBase } from '../../../../shared/runtime/env';
import type { OptionsInput, PieceInstance } from '../../../../shared/runtime/options';
import { mount, type ThroughLineOptions, type ThroughLineSide } from '../core/through-line';

const types = {
  progress: 'number',
  side: 'string',
} satisfies Record<keyof ThroughLineOptions, AttributeType>;

type Key = keyof ThroughLineOptions;

/** `<sb-through-line>`: the plain HTML version. Set options as attributes or as properties. */
export class ThroughLineElement extends ElementBase {
  static readonly observedAttributes = observedAttributes(types);

  #options: OptionsInput<ThroughLineOptions> = {};
  #piece: PieceInstance<ThroughLineOptions> | undefined;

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

  get progress(): number | undefined {
    return this.#options.progress;
  }
  set progress(value: number | undefined) {
    this.#set('progress', value);
  }

  get side(): ThroughLineSide | undefined {
    return this.#options.side;
  }
  set side(value: ThroughLineSide | undefined) {
    this.#set('side', value);
  }
}

defineElement('sb-through-line', ThroughLineElement);

declare global {
  interface HTMLElementTagNameMap {
    'sb-through-line': ThroughLineElement;
  }
}
