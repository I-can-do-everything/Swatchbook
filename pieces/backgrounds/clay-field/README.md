<!-- Generated from piece.json by `npm run readme`. Edit piece.json, not this file. -->

# Clay field

Hand-pressed clay pebbles and slabs rest on a table, roll aside when the pointer pushes them, and settle with weight.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./screenshot-dark.webp" />
  <img src="./screenshot-light.webp" alt="Clay field, a still frame" width="800" height="500" />
</picture>

Category: backgrounds. Material: clay. Added in 1.0.0.

## Install

With [jsrepo](https://jsrepo.dev), which copies the files together with the shared code they use and fixes the import paths. Use `jsrepo/js` instead of `jsrepo/ts` in the address for JavaScript files; the Angular version is TypeScript only.

```sh
npx jsrepo init https://raw.githubusercontent.com/I-can-do-everything/Swatchbook/main/registry/jsrepo/ts
npx jsrepo add clay-field-react
```

Replace `react` with `vue`, `svelte`, `angular` or `vanilla` for the other versions. The React version is also a shadcn item:

```sh
npx shadcn add https://raw.githubusercontent.com/I-can-do-everything/Swatchbook/main/registry/shadcn/clay-field.json
```

By hand: copy this folder and the repository's `shared` folder, keeping their paths from the repository root so the relative imports still work. Each version needs these files:

- React: `react/ClayField.tsx`, `core/clay-field.ts`, `core/physics.ts`, `core/shader.ts`, `core/clay-field.css`, `shared/runtime/options.ts`, `shared/gl/pace.ts`, `shared/gl/surface.ts`, `shared/runtime/resize.ts`, `shared/runtime/media.ts`, `shared/runtime/visibility.ts`, `shared/runtime/color.ts`, `shared/runtime/loop.ts`, `shared/runtime/quality.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`, `shared/runtime/pointer.ts`, `shared/runtime/theme.ts`, `shared/materials/clay-motion.ts`, `shared/runtime/spring.ts`, `shared/runtime/random.ts`, `shared/materials/clay-glsl.ts`, `shared/materials/glsl.ts`.
- Vue: `vue/ClayField.vue`, `core/clay-field.ts`, `core/physics.ts`, `core/shader.ts`, `core/clay-field.css`, `shared/runtime/options.ts`, `shared/gl/pace.ts`, `shared/gl/surface.ts`, `shared/runtime/resize.ts`, `shared/runtime/media.ts`, `shared/runtime/visibility.ts`, `shared/runtime/color.ts`, `shared/runtime/loop.ts`, `shared/runtime/quality.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`, `shared/runtime/pointer.ts`, `shared/runtime/theme.ts`, `shared/materials/clay-motion.ts`, `shared/runtime/spring.ts`, `shared/runtime/random.ts`, `shared/materials/clay-glsl.ts`, `shared/materials/glsl.ts`.
- Svelte: `svelte/ClayField.svelte`, `core/clay-field.ts`, `core/physics.ts`, `core/shader.ts`, `core/clay-field.css`, `shared/runtime/options.ts`, `shared/gl/pace.ts`, `shared/gl/surface.ts`, `shared/runtime/resize.ts`, `shared/runtime/media.ts`, `shared/runtime/visibility.ts`, `shared/runtime/color.ts`, `shared/runtime/loop.ts`, `shared/runtime/quality.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`, `shared/runtime/pointer.ts`, `shared/runtime/theme.ts`, `shared/materials/clay-motion.ts`, `shared/runtime/spring.ts`, `shared/runtime/random.ts`, `shared/materials/clay-glsl.ts`, `shared/materials/glsl.ts`.
- Angular: `angular/clay-field.component.ts`, `core/clay-field.ts`, `core/physics.ts`, `core/shader.ts`, `core/clay-field.css`, `shared/runtime/options.ts`, `shared/gl/pace.ts`, `shared/gl/surface.ts`, `shared/runtime/resize.ts`, `shared/runtime/media.ts`, `shared/runtime/visibility.ts`, `shared/runtime/color.ts`, `shared/runtime/loop.ts`, `shared/runtime/quality.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`, `shared/runtime/pointer.ts`, `shared/runtime/theme.ts`, `shared/materials/clay-motion.ts`, `shared/runtime/spring.ts`, `shared/runtime/random.ts`, `shared/materials/clay-glsl.ts`, `shared/materials/glsl.ts`.
- Plain HTML: `vanilla/clay-field.element.ts`, `core/clay-field.ts`, `core/physics.ts`, `core/shader.ts`, `core/clay-field.css`, `shared/runtime/element.ts`, `shared/runtime/env.ts`, `shared/runtime/options.ts`, `shared/gl/pace.ts`, `shared/gl/surface.ts`, `shared/runtime/resize.ts`, `shared/runtime/media.ts`, `shared/runtime/visibility.ts`, `shared/runtime/color.ts`, `shared/runtime/loop.ts`, `shared/runtime/quality.ts`, `shared/runtime/ticker.ts`, `shared/runtime/pointer.ts`, `shared/runtime/theme.ts`, `shared/materials/clay-motion.ts`, `shared/runtime/spring.ts`, `shared/runtime/random.ts`, `shared/materials/clay-glsl.ts`, `shared/materials/glsl.ts`.

## Usage

The imports assume the files are in `src/swatchbook`, as jsrepo installs them, and the example is in `src`.

### React

```tsx
import { ClayField } from './swatchbook/ClayField';

<ClayField />;
```

### Vue

```vue
<script setup>
import ClayField from './swatchbook/ClayField.vue';
</script>

<template>
  <ClayField />
</template>
```

### Svelte

```svelte
<script>
  import ClayField from './swatchbook/ClayField.svelte';
</script>

<ClayField />
```

### Angular

```ts
import { Component } from '@angular/core';
import { ClayFieldComponent } from './swatchbook/clay-field.component';

@Component({
  selector: 'app-example',
  imports: [ClayFieldComponent],
  template: `<sb-clay-field />`,
})
export class Example {}
```

### Plain HTML

```html
<!-- A page without a build step needs the JavaScript files, from jsrepo/js. -->
<link rel="stylesheet" href="./swatchbook/core/clay-field.css" />
<script type="module" src="./swatchbook/clay-field.element.js"></script>

<sb-clay-field></sb-clay-field>
```

## Props

| Prop         | Type                    | Default | Description                                                                                                                                                                                                     |
| ------------ | ----------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `seed`       | number from 0 to 9999   | `1`     | Seed for every random choice. The same seed always draws the same picture.                                                                                                                                      |
| `time`       | number from 0 to 60 (s) | not set | A fixed time in seconds. When set, the piece draws that frame and does not animate.                                                                                                                             |
| `paused`     | boolean                 | `false` | Stops the animation on the current frame.                                                                                                                                                                       |
| `speed`      | number from 0 to 3      | `1`     | How fast the animation runs. 1 is the designed speed.                                                                                                                                                           |
| `intensity`  | number from 0 to 1      | `0.6`   | How hard the pointer pushes the forms: the size of the hand that moves them.                                                                                                                                    |
| `nudgeEvery` | number from 0 to 10 (s) | `0`     | Seconds between idle nudges, counted from the last touch: one form is pushed gently toward the middle, so a field nobody touches still shows how it moves. 0 leaves the forms still until someone touches them. |

Every framework takes the same props. The plain HTML element takes them as attributes in kebab case, or as properties.

## Content

- Children: content shown on top of the effect, such as a headline.

## Custom properties

Set these on the piece or any parent to change its colors. Each has a light and a dark value, chosen by the page's `color-scheme`.

| Property                   | Light       | Dark        | Description                                                  |
| -------------------------- | ----------- | ----------- | ------------------------------------------------------------ |
| `--sb-clay-field-ground`   | `#e7dfd3`   | `#211e1b`   | The seamless backdrop the clay rests on.                     |
| `--sb-clay-field-shadow`   | `#4a382a66` | `#000000a6` | Contact and cast shadows, with the darkest alpha they reach. |
| `--sb-clay-field-clay`     | `#cdbea4`   | `#ab9c84`   | Pale clay, the most common form.                             |
| `--sb-clay-field-accent-1` | `#a55f47`   | `#ad6246`   | Terracotta clay.                                             |
| `--sb-clay-field-accent-2` | `#7b7f4e`   | `#7c8152`   | Olive clay.                                                  |
| `--sb-clay-field-accent-3` | `#86634b`   | `#8e6a51`   | Umber clay.                                                  |

## Accessibility

The drawing is hidden from assistive technology and takes no focus. Content placed inside the piece stays readable and focusable. Nothing moves until the pointer or a finger pushes the forms, unless nudgeEvery is set. Under reduced motion the forms rest where they were laid out and nothing moves, even under the pointer.

## Performance

One full-surface WebGL2 shader. The surface is cut into at most 192 tiles, and each pixel only looks at the forms whose outline or shadow reaches its tile. The physics of up to 26 forms runs on the main thread in fixed steps of 1/120 s and writes the shader's inputs into arrays made once at mount. Nothing is drawn while the table is at rest, the context is released off screen, and the resolution drops when frames run long.

The core is 11.7 kB compressed, including the shared code it uses. Measured with `npm run perf` on 2026-12-08 (chrome-headless-shell 158.0.8127.88 headless, compositing and WebGL on SwiftShader, Linux x64, Intel(R) Xeon(R) Processor @ 2.10GHz with 4 threads): while it is dragged over by a pointer with the CPU slowed four times, the main thread spends a median of 3.2 ms of its own work on it per frame, and 11.1 ms at the 95th percentile, over 436 frames. Its longest single task holds 21.7 ms of its own work at mount and 2 ms at a resize, or 78.9 ms and 9.3 ms with the CPU slowed four times. These figures leave out time the main thread spends waiting for the compositor and the GPU process, which software WebGL makes far longer than a real GPU does. It pauses when off screen or in a hidden tab, and shows a still frame when the visitor asks for reduced motion.
