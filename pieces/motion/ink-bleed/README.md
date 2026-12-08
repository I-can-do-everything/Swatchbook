<!-- Generated from piece.json by `npm run readme`. Edit piece.json, not this file. -->

# Ink bleed

A passage of text appears as ink blooms through damp paper while it scrolls into view, and dries to a wash behind the words.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./screenshot-dark.webp" />
  <img src="./screenshot-light.webp" alt="Ink bleed, a still frame" width="800" height="500" />
</picture>

Category: motion. Material: ink. Added in 1.0.0.

## Install

With [jsrepo](https://jsrepo.dev), which copies the files together with the shared code they use and fixes the import paths. Use `jsrepo/js` instead of `jsrepo/ts` in the address for JavaScript files; the Angular version is TypeScript only.

```sh
npx jsrepo init https://raw.githubusercontent.com/I-can-do-everything/Swatchbook/main/registry/jsrepo/ts
npx jsrepo add ink-bleed-react
```

Replace `react` with `vue`, `svelte`, `angular` or `vanilla` for the other versions. The React version is also a shadcn item:

```sh
npx shadcn add https://raw.githubusercontent.com/I-can-do-everything/Swatchbook/main/registry/shadcn/ink-bleed.json
```

By hand: copy this folder and the repository's `shared` folder, keeping their paths from the repository root so the relative imports still work. Each version needs these files:

- React: `react/InkBleed.tsx`, `core/ink-bleed.ts`, `core/layout.ts`, `core/shader.ts`, `core/ink-bleed.css`, `shared/runtime/options.ts`, `shared/gl/surface.ts`, `shared/runtime/resize.ts`, `shared/runtime/media.ts`, `shared/runtime/visibility.ts`, `shared/runtime/animation.ts`, `shared/runtime/color.ts`, `shared/runtime/scroll.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`, `shared/runtime/theme.ts`, `shared/materials/noise.ts`, `shared/runtime/random.ts`, `shared/materials/glsl.ts`, `shared/materials/ink-glsl.ts`.
- Vue: `vue/InkBleed.vue`, `core/ink-bleed.ts`, `core/layout.ts`, `core/shader.ts`, `core/ink-bleed.css`, `shared/runtime/options.ts`, `shared/gl/surface.ts`, `shared/runtime/resize.ts`, `shared/runtime/media.ts`, `shared/runtime/visibility.ts`, `shared/runtime/animation.ts`, `shared/runtime/color.ts`, `shared/runtime/scroll.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`, `shared/runtime/theme.ts`, `shared/materials/noise.ts`, `shared/runtime/random.ts`, `shared/materials/glsl.ts`, `shared/materials/ink-glsl.ts`.
- Svelte: `svelte/InkBleed.svelte`, `core/ink-bleed.ts`, `core/layout.ts`, `core/shader.ts`, `core/ink-bleed.css`, `shared/runtime/options.ts`, `shared/gl/surface.ts`, `shared/runtime/resize.ts`, `shared/runtime/media.ts`, `shared/runtime/visibility.ts`, `shared/runtime/animation.ts`, `shared/runtime/color.ts`, `shared/runtime/scroll.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`, `shared/runtime/theme.ts`, `shared/materials/noise.ts`, `shared/runtime/random.ts`, `shared/materials/glsl.ts`, `shared/materials/ink-glsl.ts`.
- Angular: `angular/ink-bleed.component.ts`, `core/ink-bleed.ts`, `core/layout.ts`, `core/shader.ts`, `core/ink-bleed.css`, `shared/runtime/options.ts`, `shared/gl/surface.ts`, `shared/runtime/resize.ts`, `shared/runtime/media.ts`, `shared/runtime/visibility.ts`, `shared/runtime/animation.ts`, `shared/runtime/color.ts`, `shared/runtime/scroll.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`, `shared/runtime/theme.ts`, `shared/materials/noise.ts`, `shared/runtime/random.ts`, `shared/materials/glsl.ts`, `shared/materials/ink-glsl.ts`.
- Plain HTML: `vanilla/ink-bleed.element.ts`, `core/ink-bleed.ts`, `core/layout.ts`, `core/shader.ts`, `core/ink-bleed.css`, `shared/runtime/element.ts`, `shared/runtime/env.ts`, `shared/runtime/options.ts`, `shared/gl/surface.ts`, `shared/runtime/resize.ts`, `shared/runtime/media.ts`, `shared/runtime/visibility.ts`, `shared/runtime/animation.ts`, `shared/runtime/color.ts`, `shared/runtime/scroll.ts`, `shared/runtime/ticker.ts`, `shared/runtime/theme.ts`, `shared/materials/noise.ts`, `shared/runtime/random.ts`, `shared/materials/glsl.ts`, `shared/materials/ink-glsl.ts`.

## Usage

The imports assume the files are in `src/swatchbook`, as jsrepo installs them, and the example is in `src`.

### React

```tsx
import { InkBleed } from './swatchbook/InkBleed';

<InkBleed>
  <h2>Wet into wet</h2>
  <p>
    Drop clean water on the sheet, then touch it with a loaded brush. The pigment runs out along the
    fibers, slows as the water thins, and stops where the paper is dry.
  </p>
  <p>
    Where two blooms meet they push against each other and leave a line of pigment between them. As
    the wash dries, the water at its edge goes last and carries color with it, so the edge dries
    darker than the middle.
  </p>
</InkBleed>;
```

### Vue

```vue
<script setup>
import InkBleed from './swatchbook/InkBleed.vue';
</script>

<template>
  <InkBleed><h2>Wet into wet</h2><p>Drop clean water on the sheet, then touch it with a loaded brush. The pigment runs out along the fibers, slows as the water thins, and stops where the paper is dry.</p><p>Where two blooms meet they push against each other and leave a line of pigment between them. As the wash dries, the water at its edge goes last and carries color with it, so the edge dries darker than the middle.</p></InkBleed>
</template>
```

### Svelte

```svelte
<script>
  import InkBleed from './swatchbook/InkBleed.svelte';
</script>

<InkBleed><h2>Wet into wet</h2><p>Drop clean water on the sheet, then touch it with a loaded brush. The pigment runs out along the fibers, slows as the water thins, and stops where the paper is dry.</p><p>Where two blooms meet they push against each other and leave a line of pigment between them. As the wash dries, the water at its edge goes last and carries color with it, so the edge dries darker than the middle.</p></InkBleed>
```

### Angular

```ts
import { Component } from '@angular/core';
import { InkBleedComponent } from './swatchbook/ink-bleed.component';

@Component({
  selector: 'app-example',
  imports: [InkBleedComponent],
  template: `<sb-ink-bleed><h2>Wet into wet</h2><p>Drop clean water on the sheet, then touch it with a loaded brush. The pigment runs out along the fibers, slows as the water thins, and stops where the paper is dry.</p><p>Where two blooms meet they push against each other and leave a line of pigment between them. As the wash dries, the water at its edge goes last and carries color with it, so the edge dries darker than the middle.</p></sb-ink-bleed>`,
})
export class Example {}
```

### Plain HTML

```html
<!-- A page without a build step needs the JavaScript files, from jsrepo/js. -->
<link rel="stylesheet" href="./swatchbook/core/ink-bleed.css" />
<script type="module" src="./swatchbook/ink-bleed.element.js"></script>

<sb-ink-bleed><h2>Wet into wet</h2><p>Drop clean water on the sheet, then touch it with a loaded brush. The pigment runs out along the fibers, slows as the water thins, and stops where the paper is dry.</p><p>Where two blooms meet they push against each other and leave a line of pigment between them. As the wash dries, the water at its edge goes last and carries color with it, so the edge dries darker than the middle.</p></sb-ink-bleed>
```

## Props

| Prop        | Type                  | Default | Description                                                                                                                                                                  |
| ----------- | --------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `seed`      | number from 0 to 9999 | `1`     | Seed for where the drops land and how the paper takes them. The same seed always draws the same blooms.                                                                      |
| `progress`  | number from 0 to 1    | not set | Holds the effect at this point of the scroll, from 0 as the piece enters at the bottom of the viewport to 1 as it leaves at the top. Left unset, the piece follows the page. |
| `intensity` | number from 0 to 1    | `0.6`   | How much pigment the water carries, from a faint tint to a full wash. Text stays at 4.5 to 1 or better against it.                                                           |

Every framework takes the same props. The plain HTML element takes them as attributes in kebab case, or as properties.

## Content

- Children: the text the ink reveals. It stays real, selectable text throughout.

## Custom properties

Set these on the piece or any parent to change its colors. Each has a light and a dark value, chosen by the page's `color-scheme`.

| Property                | Light     | Dark      | Description                                                                            |
| ----------------------- | --------- | --------- | -------------------------------------------------------------------------------------- |
| `--sb-ink-bleed-paper`  | `#f1ede4` | `#17181d` | The sheet: cold-press watercolor paper, or a blue-black sheet.                         |
| `--sb-ink-bleed-text`   | `#1d1d22` | `#e8e2d3` | The text, which the wash keeps at 4.5 to 1 or better.                                  |
| `--sb-ink-bleed-wash`   | `#3c4e8f` | `#4a5c9c` | The main pigment: ultramarine, or a deep ultramarine on the dark sheet.                |
| `--sb-ink-bleed-accent` | `#9b5a3b` | `#8a4f35` | The second pigment some drops carry: burnt sienna, or a deep sienna on the dark sheet. |

## Accessibility

Only the ink is decorative: the text inside is ordinary DOM text, in place, selectable and readable by assistive technology at every point of the scroll, and every pixel of the wash under it keeps it at 4.5 to 1 or better. A test renders the piece with the text hidden at 21 scroll positions, in both themes, at 1440 and 390 pixels wide, at the default and the highest intensity and with reduced motion, and reads the pixels inside the box of each line of text. The drawn layers are hidden from assistive technology and take no pointer events. With reduced motion the text sits fully shown on the dried wash.

## Performance

The wash is drawn once, in one WebGL2 pass, when the piece is mounted, resized or restyled. The arrival map is worked out on the CPU at about 40,000 points, in tasks of at most 12 ms each, then drawn up to the page in a 2D canvas before the wash is drawn; nothing is read back from the GPU, and nothing is drawn while scrolling. The reveal is a CSS filter on a scroll-driven animation where the browser has them, which runs off the main thread; elsewhere a passive scroll listener, attached only while the piece is on screen, moves the same animation at most once a frame. The context is released off screen.

The core is 10.5 kB compressed, including the shared code it uses. Measured with `npm run perf` on 2026-12-08 (chrome-headless-shell 158.0.8127.88 headless, compositing and WebGL on SwiftShader, Linux x64, Intel(R) Xeon(R) Processor @ 2.10GHz with 4 threads): while it is scrolled through with the CPU slowed four times, the main thread spends a median of 2.1 ms of its own work on it per frame, and 4.3 ms at the 95th percentile, over 619 frames. Its longest single task holds 11.1 ms of its own work at mount and 12.1 ms at a resize, or 26 ms and 14.1 ms with the CPU slowed four times. These figures leave out time the main thread spends waiting for the compositor and the GPU process, which software WebGL makes far longer than a real GPU does.
