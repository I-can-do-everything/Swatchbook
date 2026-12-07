import {
  type AttributeType,
  observedAttributes,
  parseAttribute,
  propName,
} from '../../../../shared/runtime/element';
import { defineElement, ElementBase } from '../../../../shared/runtime/env';
import type { OptionsInput, PieceInstance } from '../../../../shared/runtime/options';
import { type ClayFieldOptions, mount } from '../core/clay-field';

const types = {
  seed: 'number',
  time: 'number',
  paused: 'boolean',
  speed: 'number',
  intensity: 'number',
  nudgeEvery: 'number',
} satisfies Record<keyof ClayFieldOptions, AttributeType>;

type Key = keyof ClayFieldOptions;

/** `<sb-clay-field>`: the plain HTML version. Set options as attributes or as properties. */
export class ClayFieldElement extends ElementBase {
  static readonly observedAttributes = observedAttributes(types);

  #options: OptionsInput<ClayFieldOptions> = {};
  #piece: PieceInstance<ClayFieldOptions> | undefined;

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

  get nudgeEvery(): number | undefined {
    return this.#options.nudgeEvery;
  }
  set nudgeEvery(value: number | undefined) {
    this.#set('nudgeEvery', value);
  }
}

defineElement('sb-clay-field', ClayFieldElement);

declare global {
  interface HTMLElementTagNameMap {
    'sb-clay-field': ClayFieldElement;
  }
}
