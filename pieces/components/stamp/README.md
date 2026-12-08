<!-- Generated from piece.json by `npm run readme`. Edit piece.json, not this file. -->

# Stamp

A confirm button that stamps an inked word into its stub when pressed, with uneven ink that differs a little on every press.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./screenshot-dark.webp" />
  <img src="./screenshot-light.webp" alt="Stamp, a still frame" width="800" height="500" />
</picture>

Category: components. Material: print. Added in 1.0.0.

## Install

With [jsrepo](https://jsrepo.dev), which copies the files together with the shared code they use and fixes the import paths. Use `jsrepo/js` instead of `jsrepo/ts` in the address for JavaScript files; the Angular version is TypeScript only.

```sh
npx jsrepo init https://raw.githubusercontent.com/I-can-do-everything/Swatchbook/main/registry/jsrepo/ts
npx jsrepo add stamp-react
```

Replace `react` with `vue`, `svelte`, `angular` or `vanilla` for the other versions. The React version is also a shadcn item:

```sh
npx shadcn add https://raw.githubusercontent.com/I-can-do-everything/Swatchbook/main/registry/shadcn/stamp.json
```

By hand: copy this folder and the repository's `shared` folder, keeping their paths from the repository root so the relative imports still work. Each version needs these files:

- React: `react/Stamp.tsx`, `core/stamp.ts`, `core/stamp.css`, `shared/materials/noise.ts`, `shared/runtime/random.ts`, `shared/materials/print.ts`, `shared/runtime/color.ts`, `shared/materials/field.ts`, `shared/runtime/media.ts`, `shared/runtime/options.ts`, `shared/runtime/resize.ts`, `shared/runtime/theme.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`.
- Vue: `vue/Stamp.vue`, `core/stamp.ts`, `core/stamp.css`, `shared/materials/noise.ts`, `shared/runtime/random.ts`, `shared/materials/print.ts`, `shared/runtime/color.ts`, `shared/materials/field.ts`, `shared/runtime/media.ts`, `shared/runtime/options.ts`, `shared/runtime/resize.ts`, `shared/runtime/theme.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`.
- Svelte: `svelte/Stamp.svelte`, `core/stamp.ts`, `core/stamp.css`, `shared/materials/noise.ts`, `shared/runtime/random.ts`, `shared/materials/print.ts`, `shared/runtime/color.ts`, `shared/materials/field.ts`, `shared/runtime/media.ts`, `shared/runtime/options.ts`, `shared/runtime/resize.ts`, `shared/runtime/theme.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`.
- Angular: `angular/stamp.component.ts`, `core/stamp.ts`, `core/stamp.css`, `shared/runtime/element.ts`, `shared/materials/noise.ts`, `shared/runtime/random.ts`, `shared/materials/print.ts`, `shared/runtime/color.ts`, `shared/materials/field.ts`, `shared/runtime/media.ts`, `shared/runtime/options.ts`, `shared/runtime/resize.ts`, `shared/runtime/theme.ts`, `shared/runtime/ticker.ts`, `shared/runtime/env.ts`.
- Plain HTML: `vanilla/stamp.element.ts`, `core/stamp.ts`, `core/stamp.css`, `shared/runtime/element.ts`, `shared/runtime/env.ts`, `shared/materials/noise.ts`, `shared/runtime/random.ts`, `shared/materials/print.ts`, `shared/runtime/color.ts`, `shared/materials/field.ts`, `shared/runtime/media.ts`, `shared/runtime/options.ts`, `shared/runtime/resize.ts`, `shared/runtime/theme.ts`, `shared/runtime/ticker.ts`.

## Usage

The imports assume the files are in `src/swatchbook`, as jsrepo installs them, and the example is in `src`.

### React

```tsx
import { Stamp } from './swatchbook/Stamp';

<Stamp>Confirm order</Stamp>;
```

### Vue

```vue
<script setup>
import Stamp from './swatchbook/Stamp.vue';
</script>

<template>
  <Stamp>Confirm order</Stamp>
</template>
```

### Svelte

```svelte
<script>
  import Stamp from './swatchbook/Stamp.svelte';
</script>

<Stamp>Confirm order</Stamp>
```

### Angular

```ts
import { Component } from '@angular/core';
import { StampComponent } from './swatchbook/stamp.component';

@Component({
  selector: 'app-example',
  imports: [StampComponent],
  template: `<sb-stamp>Confirm order</sb-stamp>`,
})
export class Example {}
```

### Plain HTML

```html
<!-- A page without a build step needs the JavaScript files, from jsrepo/js. -->
<link rel="stylesheet" href="./swatchbook/core/stamp.css" />
<script type="module" src="./swatchbook/stamp.element.js"></script>

<sb-stamp>Confirm order</sb-stamp>
```

## Props

| Prop        | Type                  | Default      | Description                                                                                                                                                                                                                                                                                                       |
| ----------- | --------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `confirmed` | boolean               | `false`      | Whether the mark has been stamped. Pressing the button sets it; pressing again stamps a fresh impression and leaves it set. Two-way bindable in every framework.                                                                                                                                                  |
| `disabled`  | boolean               | `false`      | Stops the button from being pressed or focused.                                                                                                                                                                                                                                                                   |
| `mark`      | string                | `'Approved'` | The word the stamp prints, in capitals inside a ruled frame, on one line or broken onto two at a space, whichever sets it larger. Marks over 20 characters are cut at a word, or at 19 characters, and end in an ellipsis. An empty string prints a check. Screen readers hear the whole word when it is stamped. |
| `seed`      | number from 0 to 9999 | `1`          | Seed for how each impression turns, lands and takes the ink. The same seed and press always look the same.                                                                                                                                                                                                        |
| `type`      | `submit` or `button`  | `'submit'`   | The button's type. A submit button sends its form, with name and value if they are set.                                                                                                                                                                                                                           |
| `name`      | string                | not set      | The name the button submits its value under.                                                                                                                                                                                                                                                                      |
| `value`     | string                | not set      | The value the button submits with its form.                                                                                                                                                                                                                                                                       |

Every framework takes the same props. The plain HTML element takes them as attributes in kebab case, or as properties.

`confirmed` can be bound both ways: in React pass `confirmed` with `onConfirmedChange`, or `defaultConfirmed` alone; in Vue use `v-model:confirmed`; in Svelte use `bind:confirmed`; in Angular use `[(confirmed)]`; in plain HTML listen for `confirmedchange`.

## Content

- Children: the button label, such as Confirm order or Approve.

## Custom properties

Set these on the piece or any parent to change its colors. Each has a light and a dark value, chosen by the page's `color-scheme`.

| Property             | Light       | Dark        | Description                                                                                                                                                                                             |
| -------------------- | ----------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--sb-stamp-surface` | `#f7f3e9`   | `#272522`   | The ticket the button is printed on.                                                                                                                                                                    |
| `--sb-stamp-text`    | `#252321`   | `#ede6d6`   | The label.                                                                                                                                                                                              |
| `--sb-stamp-edge`    | `#827a6b`   | `#80786b`   | The ticket's border and the perforation before the stub.                                                                                                                                                |
| `--sb-stamp-ink`     | `#813a3f`   | `#e8a998`   | The stamp pad's ink, mixed from the print palette: on light stock its red with 45 percent of the black ink, printed transparent; on dark board its red with 40 percent of the bone ink, printed opaque. |
| `--sb-stamp-shadow`  | `#25232140` | `#00000080` | The shadow under the ticket, which flattens as it is pressed.                                                                                                                                           |
| `--sb-stamp-focus`   | `#252321`   | `#ede6d6`   | The focus ring, in the print's black ink on light stock and its bone ink on dark.                                                                                                                       |

## Accessibility

A native button, so Enter and Space press it and it submits its form with its name and value. The stamp is drawn on a canvas hidden from assistive technology; a status region next to the button announces the mark, or Confirmed, when it is stamped. The label on the ticket has a contrast of 14.1:1 in the light theme and 12.3:1 in the dark, the border 3.8:1 and 3.5:1, and the focus ring, in the label's ink, 14.1:1 and 12.3:1. The mark is the visible result of the press and is not large text, so it is held to 4.5:1. Solid stamp ink measures 7.6:1 against the ticket in the light theme and 7.7:1 in the dark. As printed at the default size and a pixel ratio of 2, reading the canvas and laying each pixel's ink over the ticket as the page does, the median inked pixel (a quarter coverage or more, so antialiased edges count) measures 4.7:1 to 5.6:1 in the light theme and 5.4:1 to 6.1:1 in the dark across Approved, Paid, Received in full and the check, the two-line Received in full being the lowest in each. The type is inked more solidly than the frame, and the stub's dot screen fades under the mark once it is stamped. The ticket lays out from the inline start, so in right-to-left pages the stub is on the left. The press animation and the ticket's dip are left out under reduced motion, and the stamp appears at once.

Keyboard behavior checked by the tests:

- Space stamps the mark (`Space`).
- Enter stamps it again and it stays confirmed (`Enter`).

## Performance

Markup and CSS, with one small canvas in the stub, which is screened with a CSS gradient. The impression is inked once per press, theme or size change; the frame and the type are inked as two plates, and with the CPU slowed four times one press takes 26 to 34 ms of script (the median of seven presses at a pixel ratio of 2, for Approved and Received in full in each theme). The press is a 340 ms Web Animation that reduced motion leaves out.

The core is 5.8 kB compressed, including the shared code it uses. Measured with `npm run perf` on 2026-12-08 (chrome-headless-shell 158.0.8127.88 headless, compositing and WebGL on SwiftShader, Linux x64, Intel(R) Xeon(R) Processor @ 2.10GHz with 4 threads): while it is pressed every 400 ms with the CPU slowed four times, the main thread spends a median of 5.3 ms of its own work on it per frame, and 35.4 ms at the 95th percentile, over 200 frames. Its longest single task holds 4.7 ms of its own work at mount and 0.8 ms at a resize, or 29.5 ms and 5.3 ms with the CPU slowed four times. These figures leave out time the main thread spends waiting for the compositor and the GPU process, which software WebGL makes far longer than a real GPU does.
