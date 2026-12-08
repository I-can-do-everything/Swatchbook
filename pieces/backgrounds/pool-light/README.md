<!-- Generated from piece.json by `npm run readme`. Edit piece.json, not this file. -->

# Pool light

Sunlight through rippled water draws a drifting net of light on a pool floor, and the pointer drops ripples that bend it.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./screenshot-dark.webp" />
  <img src="./screenshot-light.webp" alt="Pool light, a still frame" width="800" height="500" />
</picture>

Category: backgrounds. Material: glass and light. Added in 1.0.0.

## Install

With [jsrepo](https://jsrepo.dev), which copies the files together with the shared code they use and fixes the import paths. Use `jsrepo/js` instead of `jsrepo/ts` in the address for JavaScript files; the Angular version is TypeScript only.

```sh
npx jsrepo init https://raw.githubusercontent.com/I-can-do-everything/Swatchbook/main/registry/jsrepo/ts
npx jsrepo add pool-light-react
```

Replace `react` with `vue`, `svelte`, `angular` or `vanilla` for the other versions. The React version is also a shadcn item:

```sh
npx shadcn add https://raw.githubusercontent.com/I-can-do-everything/Swatchbook/main/registry/shadcn/pool-light.json
```

By hand: copy this folder and the repository's `shared` folder, keeping their paths from the repository root so the relative imports still work. Each version needs these files:

- React: `react/PoolLight.tsx`, `core/pool-light.ts`, `core/pool-light.css`, `shared/runtime/options.ts`, `shared/gl/pace.ts`, `shared/gl/surface.ts`, `shared/runtime/resize.ts`, `shared/runtime/media.ts`, `shared/runtime/visibility.ts`, `shared/gl/target.ts`, `shared/materials/glass.ts`, `shared/runtime/color.ts`, `shared/runtime/random.ts`, `shared/materials/field.ts`, `shared/materials/glass-glsl.ts`, `shared/materials/glsl.ts`, `shared/materials/noise.ts`, `shared/runtime/loop.ts`, `shared/runtime/quality.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`, `shared/runtime/pointer.ts`, `shared/runtime/theme.ts`.
- Vue: `vue/PoolLight.vue`, `core/pool-light.ts`, `core/pool-light.css`, `shared/runtime/options.ts`, `shared/gl/pace.ts`, `shared/gl/surface.ts`, `shared/runtime/resize.ts`, `shared/runtime/media.ts`, `shared/runtime/visibility.ts`, `shared/gl/target.ts`, `shared/materials/glass.ts`, `shared/runtime/color.ts`, `shared/runtime/random.ts`, `shared/materials/field.ts`, `shared/materials/glass-glsl.ts`, `shared/materials/glsl.ts`, `shared/materials/noise.ts`, `shared/runtime/loop.ts`, `shared/runtime/quality.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`, `shared/runtime/pointer.ts`, `shared/runtime/theme.ts`.
- Svelte: `svelte/PoolLight.svelte`, `core/pool-light.ts`, `core/pool-light.css`, `shared/runtime/options.ts`, `shared/gl/pace.ts`, `shared/gl/surface.ts`, `shared/runtime/resize.ts`, `shared/runtime/media.ts`, `shared/runtime/visibility.ts`, `shared/gl/target.ts`, `shared/materials/glass.ts`, `shared/runtime/color.ts`, `shared/runtime/random.ts`, `shared/materials/field.ts`, `shared/materials/glass-glsl.ts`, `shared/materials/glsl.ts`, `shared/materials/noise.ts`, `shared/runtime/loop.ts`, `shared/runtime/quality.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`, `shared/runtime/pointer.ts`, `shared/runtime/theme.ts`.
- Angular: `angular/pool-light.component.ts`, `core/pool-light.ts`, `core/pool-light.css`, `shared/runtime/options.ts`, `shared/gl/pace.ts`, `shared/gl/surface.ts`, `shared/runtime/resize.ts`, `shared/runtime/media.ts`, `shared/runtime/visibility.ts`, `shared/gl/target.ts`, `shared/materials/glass.ts`, `shared/runtime/color.ts`, `shared/runtime/random.ts`, `shared/materials/field.ts`, `shared/materials/glass-glsl.ts`, `shared/materials/glsl.ts`, `shared/materials/noise.ts`, `shared/runtime/loop.ts`, `shared/runtime/quality.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`, `shared/runtime/pointer.ts`, `shared/runtime/theme.ts`.
- Plain HTML: `vanilla/pool-light.element.ts`, `core/pool-light.ts`, `core/pool-light.css`, `shared/runtime/element.ts`, `shared/runtime/env.ts`, `shared/runtime/options.ts`, `shared/gl/pace.ts`, `shared/gl/surface.ts`, `shared/runtime/resize.ts`, `shared/runtime/media.ts`, `shared/runtime/visibility.ts`, `shared/gl/target.ts`, `shared/materials/glass.ts`, `shared/runtime/color.ts`, `shared/runtime/random.ts`, `shared/materials/field.ts`, `shared/materials/glass-glsl.ts`, `shared/materials/glsl.ts`, `shared/materials/noise.ts`, `shared/runtime/loop.ts`, `shared/runtime/quality.ts`, `shared/runtime/ticker.ts`, `shared/runtime/pointer.ts`, `shared/runtime/theme.ts`.

## Usage

The imports assume the files are in `src/swatchbook`, as jsrepo installs them, and the example is in `src`.

### React

```tsx
import { PoolLight } from './swatchbook/PoolLight';

<PoolLight />;
```

### Vue

```vue
<script setup>
import PoolLight from './swatchbook/PoolLight.vue';
</script>

<template>
  <PoolLight />
</template>
```

### Svelte

```svelte
<script>
  import PoolLight from './swatchbook/PoolLight.svelte';
</script>

<PoolLight />
```

### Angular

```ts
import { Component } from '@angular/core';
import { PoolLightComponent } from './swatchbook/pool-light.component';

@Component({
  selector: 'app-example',
  imports: [PoolLightComponent],
  template: `<sb-pool-light />`,
})
export class Example {}
```

### Plain HTML

```html
<!-- A page without a build step needs the JavaScript files, from jsrepo/js. -->
<link rel="stylesheet" href="./swatchbook/core/pool-light.css" />
<script type="module" src="./swatchbook/pool-light.element.js"></script>

<sb-pool-light></sb-pool-light>
```

## Props

| Prop        | Type                        | Default   | Description                                                                                                              |
| ----------- | --------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------ |
| `seed`      | number from 0 to 9999       | `1`       | Seed for every random choice. The same seed always draws the same picture.                                               |
| `time`      | number from 0 to 60 (s)     | not set   | A fixed time in seconds. When set, the piece draws that frame and does not animate.                                      |
| `paused`    | boolean                     | `false`   | Stops the animation on the current frame.                                                                                |
| `speed`     | number from 0 to 3          | `1`       | How fast the water moves. 1 is a light breeze over a pool.                                                               |
| `intensity` | number from 0 to 1          | `0.6`     | How bright the lines of light are against the floor, and how strongly the pointer's ripples bend them.                   |
| `floor`     | `tile` or `stone` or `sand` | `'stone'` | What the floor under the water is made of: pale limestone slabs, glazed pool tile with grout, or sand with ripple marks. |

Every framework takes the same props. The plain HTML element takes them as attributes in kebab case, or as properties.

## Content

- Children: content shown over the water, such as a headline.

## Custom properties

Set these on the piece or any parent to change its colors. Each has a light and a dark value, chosen by the page's `color-scheme`.

| Property                | Light     | Dark      | Description                                                                                                                                                     |
| ----------------------- | --------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--sb-pool-light-floor` | `#f4dfc6` | `#a39c8d` | The floor itself, limestone, tile or sand, before the water tints it: warm stone in daylight, the same stone in the dark of night.                              |
| `--sb-pool-light-water` | `#e4eef0` | `#1c2c32` | The tint the water gives the floor, faint in clear shallow water by day and deep at night. It is also the color shown before the first frame or without WebGL2. |
| `--sb-pool-light-sun`   | `#fff4de` | `#ebc690` | The light the ripples gather into lines: midday sun, or a warm lamp at night.                                                                                   |

## Accessibility

The water is hidden from assistive technology and takes no focus. Content placed inside the piece stays readable and focusable. Under reduced motion it shows one still frame of the light on the floor, and the pointer drops no ripples.

## Performance

WebGL2, three passes a frame: the slope of the water at a quarter of the resolution, a cast of up to 60,000 cells of the surface onto the floor into a light buffer at about one pixel per CSS pixel, and one full-surface pass for the floor. The pointer's ripples cost nothing once they have faded. Drawing a frame allocates nothing and reads no layout. The frame-cost monitor lowers the resolution, and with it the grid, when frames run long, and the context is released while the piece is off screen. Measured with the trace below, in headless Chromium drawing WebGL in software (SwiftShader) at 1440 by 900 and a pixel ratio of 2: the compositor commit, where SwiftShader draws each frame on the CPU, blocked the main thread for 470 to 520 ms a frame, against about 800 ms on the same machine before the slope had its own pass, and the frame after a window resize blocked about as long as any other frame (488 ms), with 1.6 ms of the piece's own work. Those figures measure the software renderer; the cost on a graphics chip was not measured.

The core is 9.0 kB compressed, including the shared code it uses. Measured with `npm run perf` on 2026-12-08 (chrome-headless-shell 158.0.8127.88 headless, compositing and WebGL on SwiftShader, Linux x64, Intel(R) Xeon(R) Processor @ 2.10GHz with 4 threads): while it is dragged over by a pointer with the CPU slowed four times, the main thread spends a median of 4.1 ms of its own work on it per frame, and 13.8 ms at the 95th percentile, over 558 frames. Its longest single task holds 7.8 ms of its own work at mount and 1.1 ms at a resize, or 49.4 ms and 23.7 ms with the CPU slowed four times. These figures leave out time the main thread spends waiting for the compositor and the GPU process, which software WebGL makes far longer than a real GPU does. It pauses when off screen or in a hidden tab, and shows a still frame when the visitor asks for reduced motion.
