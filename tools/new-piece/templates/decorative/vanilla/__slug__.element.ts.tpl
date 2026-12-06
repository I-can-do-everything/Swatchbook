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
  seed: 'number',
  time: 'number',
  paused: 'boolean',
  speed: 'number',
  intensity: 'number',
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

  get seed(): number | undefined {
    return this.#options.seed;
  }
  set seed(value: number | undefined) {
    this.#set('seed', value);
  }

  get time(): number | undefined {
    return this.#options.time;
  }
  set time(value: number | undefined) {
    this.#set('time', value);
  }

  get paused(): boolean | undefined {
    return this.#options.paused;
  }
  set paused(value: boolean | undefined) {
    this.#set('paused', value);
  }

  get speed(): number | undefined {
    return this.#options.speed;
  }
  set speed(value: number | undefined) {
    this.#set('speed', value);
  }

  get intensity(): number | undefined {
    return this.#options.intensity;
  }
  set intensity(value: number | undefined) {
    this.#set('intensity', value);
  }
}

defineElement('sb-__slug__', __Pascal__Element);

declare global {
  interface HTMLElementTagNameMap {
    'sb-__slug__': __Pascal__Element;
  }
}
