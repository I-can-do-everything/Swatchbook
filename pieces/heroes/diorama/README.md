<!-- Generated from piece.json by `npm run readme`. Edit piece.json, not this file. -->

# Diorama

Five cut-paper layers of a cliffed coast shift with the pointer and the scroll, each casting a soft shadow on the sheet behind it.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./screenshot-dark.webp" />
  <img src="./screenshot-light.webp" alt="Diorama, a still frame" width="800" height="500" />
</picture>

Category: heroes. Material: paper. Added in 1.0.0.

## Install

With [jsrepo](https://jsrepo.dev), which copies the files together with the shared code they use and fixes the import paths. Use `jsrepo/js` instead of `jsrepo/ts` in the address for JavaScript files; the Angular version is TypeScript only.

```sh
npx jsrepo init https://raw.githubusercontent.com/I-can-do-everything/Swatchbook/main/registry/jsrepo/ts
npx jsrepo add diorama-react
```

Replace `react` with `vue`, `svelte`, `angular` or `vanilla` for the other versions. The React version is also a shadcn item:

```sh
npx shadcn add https://raw.githubusercontent.com/I-can-do-everything/Swatchbook/main/registry/shadcn/diorama.json
```

By hand: copy this folder and the repository's `shared` folder, keeping their paths from the repository root so the relative imports still work. Each version needs these files:

- React: `react/Diorama.tsx`, `core/diorama.ts`, `core/diorama.css`, `shared/runtime/options.ts`, `shared/materials/noise.ts`, `shared/runtime/random.ts`, `shared/materials/paper.ts`, `shared/runtime/color.ts`, `shared/materials/field.ts`, `shared/materials/shadow.ts`, `shared/runtime/loop.ts`, `shared/runtime/media.ts`, `shared/runtime/quality.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`, `shared/runtime/visibility.ts`, `shared/runtime/pointer.ts`, `shared/runtime/resize.ts`, `shared/runtime/scroll.ts`, `shared/runtime/slices.ts`, `shared/runtime/spring.ts`, `shared/runtime/theme.ts`.
- Vue: `vue/Diorama.vue`, `core/diorama.ts`, `core/diorama.css`, `shared/runtime/options.ts`, `shared/materials/noise.ts`, `shared/runtime/random.ts`, `shared/materials/paper.ts`, `shared/runtime/color.ts`, `shared/materials/field.ts`, `shared/materials/shadow.ts`, `shared/runtime/loop.ts`, `shared/runtime/media.ts`, `shared/runtime/quality.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`, `shared/runtime/visibility.ts`, `shared/runtime/pointer.ts`, `shared/runtime/resize.ts`, `shared/runtime/scroll.ts`, `shared/runtime/slices.ts`, `shared/runtime/spring.ts`, `shared/runtime/theme.ts`.
- Svelte: `svelte/Diorama.svelte`, `core/diorama.ts`, `core/diorama.css`, `shared/runtime/options.ts`, `shared/materials/noise.ts`, `shared/runtime/random.ts`, `shared/materials/paper.ts`, `shared/runtime/color.ts`, `shared/materials/field.ts`, `shared/materials/shadow.ts`, `shared/runtime/loop.ts`, `shared/runtime/media.ts`, `shared/runtime/quality.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`, `shared/runtime/visibility.ts`, `shared/runtime/pointer.ts`, `shared/runtime/resize.ts`, `shared/runtime/scroll.ts`, `shared/runtime/slices.ts`, `shared/runtime/spring.ts`, `shared/runtime/theme.ts`.
- Angular: `angular/diorama.component.ts`, `core/diorama.ts`, `core/diorama.css`, `shared/runtime/options.ts`, `shared/materials/noise.ts`, `shared/runtime/random.ts`, `shared/materials/paper.ts`, `shared/runtime/color.ts`, `shared/materials/field.ts`, `shared/materials/shadow.ts`, `shared/runtime/loop.ts`, `shared/runtime/media.ts`, `shared/runtime/quality.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`, `shared/runtime/visibility.ts`, `shared/runtime/pointer.ts`, `shared/runtime/resize.ts`, `shared/runtime/scroll.ts`, `shared/runtime/slices.ts`, `shared/runtime/spring.ts`, `shared/runtime/theme.ts`.
- Plain HTML: `vanilla/diorama.element.ts`, `core/diorama.ts`, `core/diorama.css`, `shared/runtime/element.ts`, `shared/runtime/env.ts`, `shared/runtime/options.ts`, `shared/materials/noise.ts`, `shared/runtime/random.ts`, `shared/materials/paper.ts`, `shared/runtime/color.ts`, `shared/materials/field.ts`, `shared/materials/shadow.ts`, `shared/runtime/loop.ts`, `shared/runtime/media.ts`, `shared/runtime/quality.ts`, `shared/runtime/ticker.ts`, `shared/runtime/visibility.ts`, `shared/runtime/pointer.ts`, `shared/runtime/resize.ts`, `shared/runtime/scroll.ts`, `shared/runtime/slices.ts`, `shared/runtime/spring.ts`, `shared/runtime/theme.ts`.

## Usage

The imports assume the files are in `src/swatchbook`, as jsrepo installs them, and the example is in `src`.

### React

```tsx
import { Diorama } from './swatchbook/Diorama';

<Diorama>
  <h1 class="sb-diorama__title">Walk the whole coast path</h1>
  <p class="sb-diorama__text">
    Two hundred and ten miles of cliff and cove in nineteen stages, with the tide times for every
    crossing and a bed at the end of each day.
  </p>
</Diorama>;
```

### Vue

```vue
<script setup>
import Diorama from './swatchbook/Diorama.vue';
</script>

<template>
  <Diorama><h1 class="sb-diorama__title">Walk the whole coast path</h1><p class="sb-diorama__text">Two hundred and ten miles of cliff and cove in nineteen stages, with the tide times for every crossing and a bed at the end of each day.</p></Diorama>
</template>
```

### Svelte

```svelte
<script>
  import Diorama from './swatchbook/Diorama.svelte';
</script>

<Diorama><h1 class="sb-diorama__title">Walk the whole coast path</h1><p class="sb-diorama__text">Two hundred and ten miles of cliff and cove in nineteen stages, with the tide times for every crossing and a bed at the end of each day.</p></Diorama>
```

### Angular

```ts
import { Component } from '@angular/core';
import { DioramaComponent } from './swatchbook/diorama.component';

@Component({
  selector: 'app-example',
  imports: [DioramaComponent],
  template: `<sb-diorama><h1 class="sb-diorama__title">Walk the whole coast path</h1><p class="sb-diorama__text">Two hundred and ten miles of cliff and cove in nineteen stages, with the tide times for every crossing and a bed at the end of each day.</p></sb-diorama>`,
})
export class Example {}
```

### Plain HTML

```html
<!-- A page without a build step needs the JavaScript files, from jsrepo/js. -->
<link rel="stylesheet" href="./swatchbook/core/diorama.css" />
<script type="module" src="./swatchbook/diorama.element.js"></script>

<sb-diorama><h1 class="sb-diorama__title">Walk the whole coast path</h1><p class="sb-diorama__text">Two hundred and ten miles of cliff and cove in nineteen stages, with the tide times for every crossing and a bed at the end of each day.</p></sb-diorama>
```

## Props

| Prop        | Type                    | Default | Description                                                                         |
| ----------- | ----------------------- | ------- | ----------------------------------------------------------------------------------- |
| `seed`      | number from 0 to 9999   | `1`     | Seed for every random choice. The same seed always cuts the same coast.             |
| `time`      | number from 0 to 60 (s) | not set | A fixed time in seconds. When set, the piece draws that frame and does not animate. |
| `paused`    | boolean                 | `false` | Stops the animation on the current frame.                                           |
| `speed`     | number from 0 to 3      | `1`     | How fast the slow sway runs before a pointer is seen. 1 is the designed speed.      |
| `intensity` | number from 0 to 1      | `0.6`   | How far the sheets slide apart with the pointer and the scroll. 0 holds them still. |

Every framework takes the same props. The plain HTML element takes them as attributes in kebab case, or as properties.

## Content

- Children: the headline and text of the hero. Give the headline the class sb-diorama__title and the paragraph sb-diorama__text for the designed type sizes, or style your own.

## Custom properties

Set these on the piece or any parent to change its colors. Each has a light and a dark value, chosen by the page's `color-scheme`.

| Property              | Light       | Dark        | Description                                                                                                                                                                                                                    |
| --------------------- | ----------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--sb-diorama-sky`    | `#efe6d4`   | `#161c24`   | The back board: a warm pale sky, or ink-blue board at night. It is also the background of the text.                                                                                                                            |
| `--sb-diorama-far`    | `#cdd1c2`   | `#27333d`   | The far headland, the palest sheet in daylight.                                                                                                                                                                                |
| `--sb-diorama-sea`    | `#b5c4bf`   | `#24323d`   | The sea out to the horizon, and the slivers of light cut into it.                                                                                                                                                              |
| `--sb-diorama-cliff`  | `#dccbaa`   | `#65645e`   | The cliff, its beds and buttresses, and the stack: sandstone by day, chalk grey catching the moon at night, the lightest mass in the dark scene. Faces and the beds set further back are shades of it toward the shadow color. |
| `--sb-diorama-grass`  | `#9cb39b`   | `#2a453d`   | The turf glued along the cliff top.                                                                                                                                                                                            |
| `--sb-diorama-surf`   | `#8ea7a4`   | `#17232b`   | The near water, torn along its top so its pale core shows as foam.                                                                                                                                                             |
| `--sb-diorama-front`  | `#7f9984`   | `#1c2f29`   | The bank in front, and the cottage roof mixed toward the shadow color.                                                                                                                                                         |
| `--sb-diorama-house`  | `#f6f1e6`   | `#77716a`   | The cottage walls: whitewash by day, grey in the dark.                                                                                                                                                                         |
| `--sb-diorama-lamp`   | `#3d3a36`   | `#e2b45c`   | The cottage window: dark by day, lit at night.                                                                                                                                                                                 |
| `--sb-diorama-ink`    | `#2a2621`   | `#ece5d6`   | The color of the text placed in the piece.                                                                                                                                                                                     |
| `--sb-diorama-shadow` | `#2e241a8c` | `#000000b3` | The cast shadows, with the darkest alpha they reach.                                                                                                                                                                           |

## Accessibility

The paper scene is hidden from assistive technology and never takes focus. The headline and text passed in are ordinary content, read in order and kept above the scene. The text sits on the sky sheet, and the default ink has a contrast of 12.1:1 on it in the light theme and 13.7:1 in the dark, and at least 4.7:1 on every sheet and every shade of the cliff should a long headline reach the scene. In right-to-left pages the scene is mirrored so the cliff stays across from the text. Under reduced motion the sheets rest in their composed positions and do not follow the pointer or the scroll.

## Performance

The sheets are cut and drawn in slices of about 6 ms of work, each in its own task: about 200 ms of work in all at 1440 by 900 and a pixel ratio of 2, finished about 0.4 s after the page is ready. The new sheets replace the old ones only when all are drawn, and a resize waits until the size has been still for 180 ms. The board and the far sheet share one canvas that does not move, at up to 1.25 device pixels per CSS pixel; the sea's canvas is capped at 1.5 and the three nearer sheets at 2. At 1440 by 900 and a pixel ratio of 2 the five canvases hold 11.0 million pixels, about 42 MB, and the four that move are composited layers. A frame sets the transforms of those four canvases from the pointer and reads no layout. The rise with the scroll is a CSS scroll-driven animation where the browser has them; elsewhere a scroll listener reads the box's position at most once a frame while it is on screen. There is no frame-cost monitor, because a frame has no resolution to lower; the paper is drawn again only when the size, theme, seed or pixel ratio changes.

The core is 10.6 kB compressed, including the shared code it uses. Measured with `npm run perf` on 2026-12-08 (chrome-headless-shell 158.0.8127.88 headless, compositing and WebGL on SwiftShader, Linux x64, Intel(R) Xeon(R) Processor @ 2.10GHz with 4 threads): while it is dragged over by a pointer with the CPU slowed four times, the main thread spends a median of 7.6 ms of its own work on it per frame, and 14.2 ms at the 95th percentile, over 614 frames. Its longest single task holds 6.9 ms of its own work at mount and 8.2 ms at a resize, or 28.4 ms and 29.4 ms with the CPU slowed four times. These figures leave out time the main thread spends waiting for the compositor and the GPU process, which software WebGL makes far longer than a real GPU does. It pauses when off screen or in a hidden tab, and shows a still frame when the visitor asks for reduced motion.
