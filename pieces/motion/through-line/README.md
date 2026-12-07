<!-- Generated from piece.json by `npm run readme`. Edit piece.json, not this file. -->

# Through line

One pen line runs down the page beside your sections, crossing between them and drawing itself in as you read.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./screenshot-dark.webp" />
  <img src="./screenshot-light.webp" alt="Through line, a still frame" width="800" height="500" />
</picture>

Category: motion. Material: line. Added in 1.0.0.

## Install

With [jsrepo](https://jsrepo.dev), which copies the files together with the shared code they use and fixes the import paths. Use `jsrepo/js` instead of `jsrepo/ts` in the address for JavaScript files; the Angular version is TypeScript only.

```sh
npx jsrepo init https://raw.githubusercontent.com/I-can-do-everything/Swatchbook/main/registry/jsrepo/ts
npx jsrepo add through-line-react
```

Replace `react` with `vue`, `svelte`, `angular` or `vanilla` for the other versions. The React version is also a shadcn item:

```sh
npx shadcn add https://raw.githubusercontent.com/I-can-do-everything/Swatchbook/main/registry/shadcn/through-line.json
```

By hand: copy this folder and the repository's `shared` folder, keeping their paths from the repository root so the relative imports still work. Each version needs these files:

- React: `react/ThroughLine.tsx`, `core/through-line.ts`, `core/through-line.css`, `shared/runtime/options.ts`, `shared/materials/line.ts`, `shared/runtime/random.ts`, `shared/runtime/animation.ts`, `shared/runtime/visibility.ts`, `shared/runtime/media.ts`, `shared/runtime/resize.ts`, `shared/runtime/scroll.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`.
- Vue: `vue/ThroughLine.vue`, `core/through-line.ts`, `core/through-line.css`, `shared/runtime/options.ts`, `shared/materials/line.ts`, `shared/runtime/random.ts`, `shared/runtime/animation.ts`, `shared/runtime/visibility.ts`, `shared/runtime/media.ts`, `shared/runtime/resize.ts`, `shared/runtime/scroll.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`.
- Svelte: `svelte/ThroughLine.svelte`, `core/through-line.ts`, `core/through-line.css`, `shared/runtime/options.ts`, `shared/materials/line.ts`, `shared/runtime/random.ts`, `shared/runtime/animation.ts`, `shared/runtime/visibility.ts`, `shared/runtime/media.ts`, `shared/runtime/resize.ts`, `shared/runtime/scroll.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`.
- Angular: `angular/through-line.component.ts`, `core/through-line.ts`, `core/through-line.css`, `shared/runtime/options.ts`, `shared/materials/line.ts`, `shared/runtime/random.ts`, `shared/runtime/animation.ts`, `shared/runtime/visibility.ts`, `shared/runtime/media.ts`, `shared/runtime/resize.ts`, `shared/runtime/scroll.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`.
- Plain HTML: `vanilla/through-line.element.ts`, `core/through-line.ts`, `core/through-line.css`, `shared/runtime/element.ts`, `shared/runtime/env.ts`, `shared/runtime/options.ts`, `shared/materials/line.ts`, `shared/runtime/random.ts`, `shared/runtime/animation.ts`, `shared/runtime/visibility.ts`, `shared/runtime/media.ts`, `shared/runtime/resize.ts`, `shared/runtime/scroll.ts`, `shared/runtime/ticker.ts`.

## Usage

The imports assume the files are in `src/swatchbook`, as jsrepo installs them, and the example is in `src`.

### React

```tsx
import { ThroughLine } from './swatchbook/ThroughLine';

<ThroughLine>
  <div style="max-inline-size: 38rem; margin-inline: auto">
    <section>
      <h2>Walking the old canal</h2>
      <p>
        The canal was dug in the 1790s to carry coal to the mills, and the path beside it was made
        for the horses that pulled the boats. Nothing is carried on it now, but the path is still
        there, level and quiet, and it is the easiest long walk in the county.
      </p>
    </section>
    <section>
      <h3>The towpath</h3>
      <p>
        The path keeps to one bank for most of its length. Where it changes sides it crosses on a
        small hump-backed bridge, built so a horse could walk over without being untied from its
        boat.
      </p>
      <p>
        Look for the grooves worn into the stone on the bridge corners. Each one was cut by a towing
        rope rubbing in the same place for a hundred years.
      </p>
    </section>
    <section>
      <blockquote>
        <p>A canal is a road that climbs hills by standing still.</p>
      </blockquote>
      <p>
        The water never runs downhill on a canal. Instead the canal is made of level pounds, and the
        boats climb from one pound to the next through locks.
      </p>
    </section>
    <section>
      <h3>Working a lock</h3>
      <ol>
        <li>Close the gates behind the boat.</li>
        <li>Open the paddles on the upper gates and let the chamber fill.</li>
        <li>When the levels match, push the upper gates open and go on.</li>
      </ol>
    </section>
    <section>
      <h3>Where it ends</h3>
      <p>
        The path ends at the basin, where the boats were unloaded. The warehouses are flats now, and
        the crane that lifted the coal stands at the water’s edge with nothing to lift.
      </p>
    </section>
  </div>
</ThroughLine>;
```

### Vue

```vue
<script setup>
import ThroughLine from './swatchbook/ThroughLine.vue';
</script>

<template>
  <ThroughLine><div style="max-inline-size: 38rem; margin-inline: auto"><section><h2>Walking the old canal</h2><p>The canal was dug in the 1790s to carry coal to the mills, and the path beside it was made for the horses that pulled the boats. Nothing is carried on it now, but the path is still there, level and quiet, and it is the easiest long walk in the county.</p></section><section><h3>The towpath</h3><p>The path keeps to one bank for most of its length. Where it changes sides it crosses on a small hump-backed bridge, built so a horse could walk over without being untied from its boat.</p><p>Look for the grooves worn into the stone on the bridge corners. Each one was cut by a towing rope rubbing in the same place for a hundred years.</p></section><section><blockquote><p>A canal is a road that climbs hills by standing still.</p></blockquote><p>The water never runs downhill on a canal. Instead the canal is made of level pounds, and the boats climb from one pound to the next through locks.</p></section><section><h3>Working a lock</h3><ol><li>Close the gates behind the boat.</li><li>Open the paddles on the upper gates and let the chamber fill.</li><li>When the levels match, push the upper gates open and go on.</li></ol></section><section><h3>Where it ends</h3><p>The path ends at the basin, where the boats were unloaded. The warehouses are flats now, and the crane that lifted the coal stands at the water’s edge with nothing to lift.</p></section></div></ThroughLine>
</template>
```

### Svelte

```svelte
<script>
  import ThroughLine from './swatchbook/ThroughLine.svelte';
</script>

<ThroughLine><div style="max-inline-size: 38rem; margin-inline: auto"><section><h2>Walking the old canal</h2><p>The canal was dug in the 1790s to carry coal to the mills, and the path beside it was made for the horses that pulled the boats. Nothing is carried on it now, but the path is still there, level and quiet, and it is the easiest long walk in the county.</p></section><section><h3>The towpath</h3><p>The path keeps to one bank for most of its length. Where it changes sides it crosses on a small hump-backed bridge, built so a horse could walk over without being untied from its boat.</p><p>Look for the grooves worn into the stone on the bridge corners. Each one was cut by a towing rope rubbing in the same place for a hundred years.</p></section><section><blockquote><p>A canal is a road that climbs hills by standing still.</p></blockquote><p>The water never runs downhill on a canal. Instead the canal is made of level pounds, and the boats climb from one pound to the next through locks.</p></section><section><h3>Working a lock</h3><ol><li>Close the gates behind the boat.</li><li>Open the paddles on the upper gates and let the chamber fill.</li><li>When the levels match, push the upper gates open and go on.</li></ol></section><section><h3>Where it ends</h3><p>The path ends at the basin, where the boats were unloaded. The warehouses are flats now, and the crane that lifted the coal stands at the water’s edge with nothing to lift.</p></section></div></ThroughLine>
```

### Angular

```ts
import { Component } from '@angular/core';
import { ThroughLineComponent } from './swatchbook/through-line.component';

@Component({
  selector: 'app-example',
  imports: [ThroughLineComponent],
  template: `<sb-through-line><div style="max-inline-size: 38rem; margin-inline: auto"><section><h2>Walking the old canal</h2><p>The canal was dug in the 1790s to carry coal to the mills, and the path beside it was made for the horses that pulled the boats. Nothing is carried on it now, but the path is still there, level and quiet, and it is the easiest long walk in the county.</p></section><section><h3>The towpath</h3><p>The path keeps to one bank for most of its length. Where it changes sides it crosses on a small hump-backed bridge, built so a horse could walk over without being untied from its boat.</p><p>Look for the grooves worn into the stone on the bridge corners. Each one was cut by a towing rope rubbing in the same place for a hundred years.</p></section><section><blockquote><p>A canal is a road that climbs hills by standing still.</p></blockquote><p>The water never runs downhill on a canal. Instead the canal is made of level pounds, and the boats climb from one pound to the next through locks.</p></section><section><h3>Working a lock</h3><ol><li>Close the gates behind the boat.</li><li>Open the paddles on the upper gates and let the chamber fill.</li><li>When the levels match, push the upper gates open and go on.</li></ol></section><section><h3>Where it ends</h3><p>The path ends at the basin, where the boats were unloaded. The warehouses are flats now, and the crane that lifted the coal stands at the water’s edge with nothing to lift.</p></section></div></sb-through-line>`,
})
export class Example {}
```

### Plain HTML

```html
<!-- A page without a build step needs the JavaScript files, from jsrepo/js. -->
<link rel="stylesheet" href="./swatchbook/core/through-line.css" />
<script type="module" src="./swatchbook/through-line.element.js"></script>

<sb-through-line><div style="max-inline-size: 38rem; margin-inline: auto"><section><h2>Walking the old canal</h2><p>The canal was dug in the 1790s to carry coal to the mills, and the path beside it was made for the horses that pulled the boats. Nothing is carried on it now, but the path is still there, level and quiet, and it is the easiest long walk in the county.</p></section><section><h3>The towpath</h3><p>The path keeps to one bank for most of its length. Where it changes sides it crosses on a small hump-backed bridge, built so a horse could walk over without being untied from its boat.</p><p>Look for the grooves worn into the stone on the bridge corners. Each one was cut by a towing rope rubbing in the same place for a hundred years.</p></section><section><blockquote><p>A canal is a road that climbs hills by standing still.</p></blockquote><p>The water never runs downhill on a canal. Instead the canal is made of level pounds, and the boats climb from one pound to the next through locks.</p></section><section><h3>Working a lock</h3><ol><li>Close the gates behind the boat.</li><li>Open the paddles on the upper gates and let the chamber fill.</li><li>When the levels match, push the upper gates open and go on.</li></ol></section><section><h3>Where it ends</h3><p>The path ends at the basin, where the boats were unloaded. The warehouses are flats now, and the crane that lifted the coal stands at the water’s edge with nothing to lift.</p></section></div></sb-through-line>
```

## Props

| Prop       | Type               | Default | Description                                                                                                                                                                  |
| ---------- | ------------------ | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `progress` | number from 0 to 1 | not set | Holds the drawing at this point of the scroll, from 0 as the piece enters at the bottom of the viewport to 1 as it leaves at the top. Left unset, the line follows the page. |
| `side`     | `start` or `end`   | `'end'` | The side the pen goes down on, beside the first section: start is the side lines of text begin on, end the side they finish on. Later sections alternate.                    |

Every framework takes the same props. The plain HTML element takes them as attributes in kebab case, or as properties.

## Content

- Children: your sections, one child element each, in a single column. The line runs in a lane on each side and crosses in the gap between sections; set the lane with --sb-through-line-lane, the gap with --sb-through-line-gap and the pen width with --sb-through-line-weight.

## Custom properties

Set these on the piece or any parent to change its colors. Each has a light and a dark value, chosen by the page's `color-scheme`.

| Property                | Light     | Dark      | Description                                                                            |
| ----------------------- | --------- | --------- | -------------------------------------------------------------------------------------- |
| `--sb-through-line-ink` | `#b23f2e` | `#e28d79` | The color of the line, its starting dot and its closing bar: a red pencil on the page. |

## Accessibility

The line is drawn behind the content and hidden from assistive technology, takes no pointer events and is laid out around the type, never across it, so the sections read, select and focus as they would without it. Under reduced motion the whole line is shown, from the dot to the bar, and nothing moves.

## Performance

A CSS scroll-driven animation where the browser has them, which runs off the main thread; elsewhere a passive scroll listener, attached only while the piece is on screen, moves the same animation at most once a frame. The line is laid out from the boxes of the type when the piece changes size, its content changes, the window changes height or a font arrives: all boxes are read in one pass on an animation frame and the line written after, so it costs one layout. With the CPU slowed four times and the page scrolled a little every frame, frames kept to the 60 Hz interval on both paths at 1440 and 390 wide, and the line was laid out again within two frames of a resize.

The core is 5.3 kB compressed, including the shared code it uses. Measured with `npm run perf` on 2026-12-07 (Chromium 158.0.8127.88 headless with SwiftShader software WebGL, Linux x64, Intel(R) Xeon(R) Processor @ 2.10GHz with 4 threads): while it is scrolled through with the CPU slowed four times, the main thread spends a median of 1.9 ms of its own work on it per frame, and 4.3 ms at the 95th percentile, over 600 frames. Its longest single task holds 9.4 ms of its own work at mount and 3.5 ms at a resize, or 63.3 ms and 7.4 ms with the CPU slowed four times. These figures leave out time the main thread spends waiting for the compositor and the GPU process, which software WebGL makes far longer than a real GPU does.
