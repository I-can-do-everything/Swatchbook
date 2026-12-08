# The piece contract

Every piece in Swatchbook follows this contract. It says what files a piece has, what each one must do, and how the tests check it. If you read only this file and one working example, you should be able to build a piece that passes.

The working examples are the generator templates. Run `npm run new` (below) and read what it writes: a decorative piece from the `effect`, `shader`, `three` or `scroll` template, or an interface component from the `component` template. The templates in `tools/new-piece/templates` are the reference implementation of everything here.

## Contents

1. [The ten rules](#the-ten-rules)
2. [Making a piece](#making-a-piece)
3. [The folder](#the-folder)
4. [piece.json](#piecejson)
5. [The core](#the-core)
6. [The stylesheet](#the-stylesheet)
7. [Imports](#imports)
8. [The five framework versions](#the-five-framework-versions)
9. [The shared runtime and WebGL helper](#the-shared-runtime-and-webgl-helper)
10. [Materials](#materials)
11. [Main-thread cost](#main-thread-cost)
12. [What the tests check](#what-the-tests-check)
13. [Done means](#done-means)

## The ten rules

1. **One effect, written once.** The effect lives in `core/` as framework-free TypeScript and CSS, behind `mount(element, options)`, which returns `update(options)` and `destroy()`. The React, Vue, Svelte, Angular and plain HTML versions are thin and idiomatic. Interface components that are mostly markup and CSS share the CSS and a few helpers from `core/`, and write their markup natively in each framework.
2. **The same props everywhere.** Names, types, defaults and ranges are declared once in `piece.json`. All five versions accept exactly those props.
3. **Self-contained.** No images, fonts or textures to download. Textures are procedural or inline SVG under 2 kB. No runtime dependencies, except `three` as a peer dependency for pieces that need real 3D geometry and lighting, declared in `piece.json`.
4. **Sized by its container, themed by custom properties.** The piece fills or fits whatever box it is given. All its styles are in the `swatchbook` cascade layer under its own class prefix. Colors are CSS custom properties with a light and a dark value.
5. **Safe on the server.** Importing any file of a piece touches no browser API. The piece mounts only in a browser and renders without errors in Next.js, Nuxt, SvelteKit and Angular server rendering.
6. **Cleans up completely.** Unmounting removes every element, listener, observer, timer, animation frame and WebGL context the piece created.
7. **Considerate.** Under `prefers-reduced-motion: reduce` it shows a designed still frame. It pauses when off screen and when the tab is hidden. It caps the device pixel ratio at 2 and lowers its own resolution when frames take longer than 20 ms. It survives a lost WebGL context. It works with touch as well as a mouse or pen.
8. **Accessible.** Decorative pieces are hidden from assistive technology and never take focus. Interface components follow their ARIA Authoring Practices pattern, work with a keyboard, work in forms, work right to left, and meet WCAG 2.2 AA in both themes.
9. **Small.** The core, bundled with the shared code it uses and minified, plus its minified stylesheet, is at most 12 kB gzipped, not counting `three`.
10. **Deterministic for screenshots.** Every animated piece takes a `seed` and a fixed `time`, and every scroll piece a fixed `progress`; the same values always draw the same frame.

## Making a piece

```sh
npm run new -- --name "Paper sea" --category backgrounds --material paper \
  --description "Folded paper waves that drift and catch the light."
```

Options: `--template effect` (a 2D canvas, the default for decorative pieces), `--template shader` (a WebGL2 fragment shader on the shared helper), `--template three` (a three.js scene, for real 3D geometry and lighting), `--template scroll` (a CSS scroll-driven animation with a scripted fallback, for the `motion` category) or `--template component` (the default in the `components` category). The command writes a complete, passing piece. Then:

| Command                   | What it does                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------ |
| `npm run harness:build`   | Builds the five framework test apps with every piece in them.                                          |
| `npm run playground`      | Opens every piece in every framework with controls from piece.json, at localhost:5170.                 |
| `npm run test:contract`   | Runs the contract tests below. Needs the harness apps built.                                           |
| `npm run screenshots`     | Writes `screenshot-light.webp` and `screenshot-dark.webp`, 1600 by 1000.                               |
| `npm run size -- --write` | Measures the core and writes `performance.coreBytes`.                                                  |
| `npm run perf -- <slug>`  | Measures the piece's main-thread cost (below); `--write` records it in `performance.mainThread`.       |
| `npm run glow -- <slug>`  | Reports halos and clipping around the brightest lines in the screenshots; see docs/materials.md.       |
| `npm run readme`          | Writes the piece's README.md from piece.json, and the summary and catalog in the root README.          |
| `npm run registry`        | Builds `registry/`, which installers read. It is committed; `-- --check` fails when it is out of date. |
| `npm run ssr:build`       | Builds the Next.js, Nuxt, SvelteKit and Angular server-rendering apps and checks the HTML.             |

`npm run playground -- --built` uses the built harness apps instead of five dev servers.

## The folder

```
pieces/<category>/<slug>/
  piece.json                 the description of the piece; schema/piece.schema.json checks it
  README.md                  generated by npm run readme; do not edit
  screenshot-light.webp      generated by npm run screenshots
  screenshot-dark.webp
  core/<slug>.ts             mount, update, destroy, and the exported defaults
  core/<slug>.css            all styles, in @layer swatchbook
  core/*.ts                  optional helpers, such as shader source
  react/<Pascal>.tsx
  vue/<Pascal>.vue
  svelte/<Pascal>.svelte
  angular/<slug>.component.ts
  vanilla/<slug>.element.ts
  vanilla/usage.html         a complete page that uses the custom element
```

- `category` is one of `heroes`, `motion`, `components`, `backgrounds`. Interface components go in `components`; everything else is decorative.
- `slug` is lowercase words joined by hyphens, unique across the whole library (installers name items by slug alone). `Pascal` is the slug in PascalCase: `paper-sea` becomes `PaperSea`.
- Nothing else goes in the folder. No images, no fonts, no `node_modules`.

## piece.json

`schema/piece.schema.json` is the full schema. The tools also check rules a schema cannot express (listed after the fields).

| Field              | Required    | Meaning                                                                                                                                                                                                                                                                                |
| ------------------ | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`             | yes         | Display name in sentence case: "Paper sea".                                                                                                                                                                                                                                            |
| `slug`             | yes         | Must equal the folder name.                                                                                                                                                                                                                                                            |
| `category`         | yes         | Must equal the parent folder name.                                                                                                                                                                                                                                                     |
| `material`         | yes         | `paper`, `clay`, `line`, `print`, `ink` or `glass-and-light`.                                                                                                                                                                                                                          |
| `description`      | yes         | One plain sentence saying what the piece does. No hype words.                                                                                                                                                                                                                          |
| `added`            | yes         | The library version that first ships the piece, such as `1.0.0`.                                                                                                                                                                                                                       |
| `animated`         | yes         | True if it moves by itself: a frame loop, a timer, or a CSS animation that runs without input. A press transition does not count. The tests measure this in every framework and fail if it is wrong either way.                                                                        |
| `template`         | yes         | `effect`, `shader`, `three`, `scroll` or `component`: what it was generated from. A `three` piece declares `three` in `peerDependencies`.                                                                                                                                              |
| `stage`            | yes         | How tools lay it out: `fill` (fills a full-window box), `center` (its own size, centered) or `page` (on a scrolling page, for scroll effects).                                                                                                                                         |
| `props`            | yes         | The props, below. May be empty.                                                                                                                                                                                                                                                        |
| `events`           | no          | Events other than the change event of a bindable prop, below.                                                                                                                                                                                                                          |
| `slots`            | no          | `{ "name": "default", "description": ... }` for children; other names for named slots.                                                                                                                                                                                                 |
| `cssVars`          | yes         | Every custom property, with `name`, `light`, `dark` and `description`.                                                                                                                                                                                                                 |
| `peerDependencies` | no          | Only `{ "three": "<range>" }` is allowed.                                                                                                                                                                                                                                              |
| `example`          | no          | `{ "props": {...}, "children": "..." }`: what the harness, playground, screenshots and README examples pass. `children` may be HTML.                                                                                                                                                   |
| `screenshot`       | if animated | `{ "seed": 1, "time": 2, "props": {...} }`: the frame the screenshots show. Animated pieces give `seed` and `time`; a scroll piece gives a fixed `progress` in `props`.                                                                                                                |
| `accessibility`    | yes         | `role` (`decorative` or `interactive`), `notes`, and for components `pattern` (the ARIA Authoring Practices pattern) and `keyboard` (steps the tests replay, below).                                                                                                                   |
| `performance`      | yes         | `notes`, `coreBytes` (written by `npm run size -- --write`) and `mainThread` (written by `npm run perf -- --write`: the method, the environment and the figures defined in [Main-thread cost](#main-thread-cost); `null` until measured). Notes state only what was measured, and how. |

### Props

Each prop has `name`, `type`, `description`, and either `default` or `"optional": true`.

- `type` is `number` (with optional `min`, `max`, `step`, `unit`), `boolean`, `string`, or `enum` (with `options`, lowercase words).
- Names are camelCase and may not be `class`, `className`, `style`, `children`, `key`, `ref`, `slot` or `id`, which the frameworks reserve.
- Boolean props default to `false`, the way HTML boolean attributes work. Name them so that false is the normal state: `paused`, not `playing`; `disabled`, not `enabled`.
- `"optional": true` means the prop has no default and "unset" means something. The standard case is `time`: unset means "animate", a number means "draw this frame".
- `"bindable": true` marks the component's value (at most one per piece). It implies an event named `<prop>Change` whose detail is the new value, and two-way binding in every framework (see the table below). Do not list that event in `events`.
- Every animated decorative piece, and every piece that runs a frame loop, has `seed`, `time` and `paused`. An interface component that animates with CSS alone, such as a loader, needs none of them: `controlAnimations` pauses it off screen, and the tools hold its animations at the screenshot time. The templates also give decorative pieces `speed` and `intensity`. These five are the standard decorative props:

  | Prop        | Type                      | Default | Meaning                                                |
  | ----------- | ------------------------- | ------- | ------------------------------------------------------ |
  | `seed`      | number, 0 to 9999, step 1 | 1       | Every random choice comes from it.                     |
  | `time`      | number, optional, seconds | not set | When set, draw that frame and do not animate.          |
  | `paused`    | boolean                   | false   | Stop on the current frame.                             |
  | `speed`     | number, 0 to 3            | 1       | Multiplies how fast animation time passes.             |
  | `intensity` | number, 0 to 1            | 0.6     | How strongly the effect shows and follows the pointer. |

- A scroll piece moves only when the page scrolls, so it is not animated and has none of the loop props. Its standard props are `progress` (number, optional, 0 to 1: when set, hold the effect at that point of the piece's way through the viewport, 0 as it enters at the bottom and 1 as it leaves at the top) and `intensity`.

### Events

`events` lists `{ "name", "detail", "description" }`. `name` is camelCase (`select`, `valueCommit`); `detail` is `none`, `number`, `boolean`, `string` or `object`. An event may not share a name with a prop.

### Keyboard steps

Components list the keyboard behavior the tests replay in all five frameworks, at least one step (an interactive piece with an empty list is invalid). The tests also press the usual keys of each role on their own, so the steps are for what is particular to the pattern:

```json
{
  "name": "Space presses the button",
  "focus": "button",
  "keys": ["Space"],
  "expect": [
    { "selector": "button", "attribute": "aria-pressed", "equals": "true" },
    { "event": "pressedChange", "detail": true },
    { "focused": "button" }
  ]
}
```

`focus` and the selectors are CSS selectors inside the piece. Without `focus`, a step continues from where the previous one left focus. `keys` use Playwright key names (`Space`, `Enter`, `ArrowRight`, `Shift+Tab`). Each expectation checks one thing: an element's attribute (`equals: null` means the attribute is absent), which element has focus, or that an event fired with a detail.

### Rules the tools add

- `slug` and `category` match the folders. Everything under `pieces/` is a category folder, and everything in a category folder is a piece folder with a piece.json; anything else stops every tool with an error.
- `description` is not the generator's placeholder, and no piece text uses the hype words the writing rules ban.
- Prop names are unique; an enum default is one of its options; a number default is within `min` and `max`.
- Animated decorative pieces declare `seed`, `time` and `paused`, and every animated piece has `screenshot`.
- At most one bindable prop; events do not clash with prop names; keyboard steps only expect declared events (or `<prop>Change` of the bindable prop).
- Every custom property starts with `--sb-<slug>-`.

## The core

`core/<slug>.ts` exports:

```ts
export interface PaperSeaOptions {
  seed: number;
  time: number | undefined;
  paused: boolean;
  speed: number;
  intensity: number;
}

export const defaults: PaperSeaOptions = {
  seed: 1,
  time: undefined,
  paused: false,
  speed: 1,
  intensity: 0.6,
};

export function mount(
  element: HTMLElement,
  input?: OptionsInput<PaperSeaOptions>,
): PieceInstance<PaperSeaOptions>;
```

- The options interface has exactly the props from piece.json, and `defaults` has exactly their defaults (optional props default to `undefined`). For decorative pieces a test compares them.
- `mount` takes the element the piece lives in. The element is already in the document and already sized by CSS. `mount` adds the piece's class to it with `claimRoot(element, 'sb-<slug>')` (a no-op when a framework already rendered the class) and draws into children it creates, such as a canvas. It must not remove or reorder existing children: they are the user's content.
- `update(options)` replaces the options. Options left out or `undefined` go back to their defaults: use `withDefaults(defaults, next)`, in `mount` and in `update`. The contract tests read the options it resolves to check that every framework passes every prop. Frameworks call `update` with every prop on every change, so `update` must be cheap when nothing changed.
- `destroy()` removes everything `mount` added and undoes `claimRoot`. After `destroy`, the element is as it was before `mount`.
- Nothing runs at import time except defining constants and functions. No `window`, `document`, `navigator`, `matchMedia`, `requestAnimationFrame` or `customElements` outside `mount`. The shared runtime guards its own browser access.
- Decorative pieces set `aria-hidden="true"` on everything they draw (canvas, SVG, decorative elements), never on the root, so children stay accessible.
- Animation goes through `createLoop` (below), which handles visibility, hidden tabs, reduced motion, pause, fixed time, speed and the frame-cost monitor. Do not call `requestAnimationFrame` yourself. A piece that draws with WebGL on `createGlSurface` also paces itself with `paceGpu` (below): WebGL queues draws without waiting, so on a slow or software GPU a piece that draws every frame builds a queue seconds long, and the page's next frames, even after the piece stops, wait behind it. That is how Pool light once failed to move again within 700 ms of a hidden tab being shown. A WebGL piece whose shaders are slow to build waits three frames after mount before it builds them and draws, under its CSS background, with `nextFrame` from `ticker`, and cancels that wait in `destroy`. A piece mounted and removed at once, as React's strict mode and quick route changes do, then never builds them, and removing a canvas whose first frame the GPU is still drawing makes the main thread wait for the GPU to finish it. Clay field once took 0.6 to 0.8 seconds per mount and removal on SwiftShader this way, and its fifty mounts did not finish in 45 seconds; Pool light and Clay field wait.
- CSS animations that run by themselves (keyframes, or `element.animate`) go through `controlAnimations(element, { time, paused, speed })`, the CSS counterpart of `createLoop`. It plays them only while the piece is on screen in a visible tab and not paused, multiplies their rate by `speed`, and when `time` is set holds each one at the frame it shows `time` seconds after it began, its delay included (the same frame as a negative `animation-delay` of that time on a paused animation). Call `set()` from `update` and `destroy()` from `destroy`. It leaves transitions and scroll-driven animations alone. The stylesheet removes every animation under reduced motion. Once an animation is controlled, do not set `animation-play-state` in the stylesheet.
- Scroll effects animate in the stylesheet along a CSS view timeline (`view-timeline` on the root, `animation-timeline` on the parts) inside `@supports (animation-timeline: view())`, with keyframes a nominal `1s` long so that a progress of 0 to 1 is 0 to 1 second. The core takes over only when `progress` is set or `supportsScrollTimeline()` is false: it sets `data-sb-scroll` on the root, which takes the animations off the view timeline, and holds them at `viewProgress(element)` with `holdAnimations`, following the scroll through `observeViewProgress` while the piece is on screen. A stroke drawn on along the scroll may instead be animated with `animateDrawOn` from `shared/materials/draw-on.ts`, on a `ViewTimeline` of the root with `duration: 'auto'` where `supportsScrollTimeline()` is true and on the page's clock, held the same way, where it is not; reduced motion then shows it whole with `drawOn(element, 1)`. Both paths draw the same picture, and a test compares them. The content inside stays readable and in the reading order at every point of the scroll.
- A `three` piece creates its `WebGLRenderer` on a canvas it adds (and keeps the CSS background if that throws), renders from `createLoop` with the pixel ratio capped at 2 times the loop's quality, releases its context with `forceContextLoss()` after a second off screen and restores it when the piece returns, and in `destroy` disposes its geometries, materials and renderer and loses the context. Import from `three` only; three.js does not count toward the size limit.
- Randomness comes from `createRandom(options.seed)`, never `Math.random`.
- Colors are read from the piece's custom properties with `readColors(element, ['var(--sb-<slug>-ink)', ...])` and read again in `onThemeChange`. Size comes from `observeSize`. Canvases are sized with `fitCanvas` (device pixel ratio capped at 2, times the loop's quality).
- Pointer input comes from `trackPointer(element)`. Read it once per frame; ease toward it with `createSpring`; snap springs on still frames. Before a pointer has been seen (`seen` is false, the normal case on touch screens) the piece shows its idle motion.
- Interface components usually need no `mount`: their core exports class names (`classes`) and pure helpers that every framework version uses, so behavior is written once.

## The stylesheet

`core/<slug>.css` starts with `@layer swatchbook {` and everything is inside that block.

```css
@layer swatchbook {
  /* Defaults sit on :root so that setting them on the piece, a parent or :root all work. */
  :root {
    --sb-paper-sea-ground: light-dark(#f2ede3, #1d1c1a);
    --sb-paper-sea-ink: light-dark(#34465a, #cfc6b4);
  }

  .sb-paper-sea {
    position: relative;
    display: block;
    inline-size: 100%;
    block-size: 100%;
    background: var(--sb-paper-sea-ground);
  }

  .sb-paper-sea__canvas {
    position: absolute;
    inset: 0;
    z-index: -1;
  }
}
```

- One `:root` rule holds the custom property defaults, each written as `--sb-<slug>-<role>: light-dark(<light>, <dark>);` with the exact values from piece.json, and nothing else.
- Every other selector starts with `.sb-<slug>` (the root) or `.sb-<slug>__<part>` (a part). No element, id or global selectors.
- Themes come from the page's `color-scheme`, which `light-dark()` follows. Never read a theme class.
- No `@import` and no `url()` to another origin.
- No fonts: no `@font-face`, and `font` or `font-family` only as `inherit`. Text takes the host page's font. Buttons and form fields, which browsers give a font of their own, set `font: inherit`.
- Use logical properties (`inline-size`, `margin-inline-start`, `inset-inline-end`) so right to left works.
- Components show a visible `:focus-visible` outline using one of their custom properties, keep text contrast at 4.5:1 and other contrast at 3:1 in both themes, and are at least 24 by 24 CSS pixels (44 is better).
- Any CSS transition or animation has a `prefers-reduced-motion: reduce` rule that removes it.
- The piece's root fills its container (`fill`) or sizes itself (`center`). It never sets its own position on the page.

## Imports

- Relative imports of code have no file extension: `import { mount } from '../core/paper-sea';`. Stylesheets keep theirs: `import '../core/paper-sea.css';`. Bundlers resolve extensionless imports everywhere; Turbopack, which Next.js uses, does not map a `.js` import to a `.ts` file.
- Relative imports may reach only the piece's own folder and `shared/`.
- Bare imports allowed: `react` in React files; `vue` in Vue files; `svelte` and `svelte/elements` (types) in Svelte files; `@angular/core` in Angular files; nothing in the core or the custom element; and `three` (and `three/...`) anywhere if piece.json declares it.
- Type-only imports use `import type` or inline `type` (TypeScript's `verbatimModuleSyntax`), so removing types never changes what a file imports.
- No `fetch`, no network URLs, nothing loaded at run time.

The registry builder turns every file except the Angular component into JavaScript with the types removed and adds `.js` to relative imports, so the plain HTML version runs without a build step.

## The five framework versions

Every version renders the root element with class `sb-<slug>`, accepts a user class and other attributes, passes children through, and maps props and events as follows.

| Concept          | React                                           | Vue                             | Svelte                                   | Angular                                                    | Plain HTML                                      |
| ---------------- | ----------------------------------------------- | ------------------------------- | ---------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------- |
| File             | `react/<Pascal>.tsx`, `'use client'` at the top | `vue/<Pascal>.vue`              | `svelte/<Pascal>.svelte`                 | `angular/<slug>.component.ts`                              | `vanilla/<slug>.element.ts`                     |
| Export           | named `<Pascal>`                                | default                         | default                                  | `<Pascal>Component`, selector `sb-<slug>`                  | `<Pascal>Element`, tag `sb-<slug>`              |
| Language         | hooks                                           | `<script setup lang="ts">`      | runes (`$props`, `$effect`, `$bindable`) | standalone, signals (`input`, `model`)                     | custom element on `ElementBase`                 |
| Prop `seed`      | `seed={3}`                                      | `:seed="3"`                     | `seed={3}`                               | `[seed]="3"`                                               | attribute `seed="3"` or property `.seed`        |
| Two-word prop    | `fadeOut`                                       | `fadeOut` (or `fade-out`)       | `fadeOut`                                | `fadeOut`                                                  | attribute `fade-out`, property `fadeOut`        |
| Event `select`   | `onSelect`                                      | `@select` (`defineEmits`)       | `onselect` prop                          | `(select)` (`output()`)                                    | `select` CustomEvent with `detail`              |
| Bindable `value` | `value` + `onValueChange`, or `defaultValue`    | `v-model:value` (`defineModel`) | `bind:value` (`$bindable`)               | `[(value)]` (`model()`)                                    | `valuechange` event; `value` attribute/property |
| Children         | `children`                                      | default `<slot />`              | `children` snippet                       | `<ng-content />`                                           | child nodes                                     |
| Class            | `className`                                     | `class` (falls through)         | `class`                                  | `class` on the host                                        | `class`                                         |
| Styles           | imports `../core/<slug>.css`                    | imports `../core/<slug>.css`    | imports `../core/<slug>.css`             | `styleUrl: '../core/<slug>.css'`, `ViewEncapsulation.None` | the page links the stylesheet (see usage.html)  |

How each one drives the core:

- **React:** one `useEffect` with an empty dependency list calls `mount` and returns `destroy`; a second `useEffect`, declared after it, calls `update` with every prop and lists every prop as a dependency. Props are destructured so they never reach the DOM. Mount nothing during render.
- **Vue:** `defineProps<{...}>()` with every prop optional and no `withDefaults` (the core owns defaults); `onMounted` calls `mount(root, { ...props })`; `watch(() => ({ ...props }), ...)` calls `update`; `onBeforeUnmount` calls `destroy`.
- **Svelte:** `let { ...props, class: className, children, ...rest } = $props()`; one `$effect` mounts and returns the cleanup; a second `$effect`, declared after it, calls `update` with every prop. Declare each prop explicitly in the `Props` interface even if an HTML attribute type already has it.
- **Angular:** an `input()` per prop (`booleanAttribute` transform for booleans), `model()` for the bindable prop, `output()` for events; a `computed` of all options; `afterNextRender` mounts (it never runs on the server); an `effect` calls `update`; `DestroyRef.onDestroy` destroys. `ChangeDetectionStrategy.OnPush`, host class `sb-<slug>`.
- **Plain HTML:** `observedAttributes` from the props (kebab-case), a getter and setter per prop, `connectedCallback` mounts (after moving any property set before the element was defined through its setter), `disconnectedCallback` destroys, `attributeChangedCallback` updates. Register it with `defineElement('sb-<slug>', Element)`, which does nothing on the server, and extend `ElementBase`, which is a harmless stand-in there. Add the element to `HTMLElementTagNameMap`. Events are `CustomEvent`s named in lowercase (`valueCommit` becomes `valuecommit`) with `bubbles: true`. Svelte callback props are lowercase too (`onvaluecommit`).

Interface components are written natively in each framework: the markup, ARIA attributes and keyboard handling live in each version, built on the class names and helpers from `core/`. They work in a form like the native element they replace (a toggle is a `type="button"` button; a field submits its value with a `name`).

Interactive components treat what a page puts on them the same way in every framework:

- **The page's click handler decides first.** A click handler the page gives the component (`onClick` in React, `@click` in Vue, `onclick` in Svelte, `(click)` in Angular, a `click` listener on the element in plain HTML) runs before the component acts on the click. If it calls `preventDefault()`, the component does nothing (no state change, no event) and a submit button does not submit its form. React, Vue and Svelte call the page's handler from their own and then check `event.defaultPrevented`; a Vue component takes `onClick` out of `useAttrs()` to do so. In Angular and plain HTML the page's handler is on the host, which hears the click after the control inside it, so the component's handler wraps its work in `unlessPrevented(event, action)`, which waits one task and acts only if nobody prevented the default.
- **Attributes reach the control.** `id`, `aria-*`, `data-*`, `title` and any other attribute that is not one of the component's props go on its interactive element: the button, input or other control a person uses. The page's `class` and `style` go on the root, the outermost element, so they can size and place the component; the control is the root itself or inside it. Angular and plain HTML, where the host is the page's own element, call `forwardAttributes(host, control, props)` once the control exists, which moves the attributes and keeps moving any the page adds or changes later, and stop it on destroy. A moved attribute is gone from the host, so a page that wants it off the control sets it to another value rather than removing it.

The component template follows both rules, and the browser tests check them in all five frameworks.

## The shared runtime and WebGL helper

Import these from `shared/runtime/<file>` and `shared/gl/<file>`, and the last three rows from `shared/materials/<file>`. They are small, tested, and safe to import on the server.

| Function                                                                                                    | File              | Use                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createLoop(element, { render, time, paused, speed, stillTime, quality, busy })`                            | `loop`            | The frame loop. `render(frame)` gets `time`, `delta`, `quality`, `still` and `reducedMotion`. `set()` changes time, pause and speed; `invalidate()` asks for one more frame. With `busy`, it skips frames while the GPU is still on the last one.                                                                                                                                                                                                                                                                                                               |
| `controlAnimations(element, { time, paused, speed })`, `holdAnimations`                                     | `animation`       | Pauses CSS animations off screen and in hidden tabs, holds them at a fixed time and applies speed. See [The core](#the-core).                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `withDefaults`, `claimRoot`, `OptionsInput`, `PieceInstance`                                                | `options`         | The core's API types and helpers.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `createRandom(seed)`                                                                                        | `random`          | Seeded random numbers: `next`, `range`, `int`, `pick`, `gaussian`, `fork`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `createSpring(initial, { stiffness, damping, mass })`                                                       | `spring`          | Frame-rate independent easing toward a target: set `target`, call `step(delta)`, read `value`; `snap()` for still frames.                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `trackPointer(element, { target, onChange })`                                                               | `pointer`         | Mouse, pen and touch over the element; `read()` once per frame.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `observeSize(element, callback)`, `fitCanvas`, `pixelRatio`                                                 | `resize`          | One shared ResizeObserver; canvas sizing with the ratio capped at 2.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `readColors(element, values)`, `rgbaString`, `relativeLuminance`, `isDarkGround(color)`                     | `color`           | Resolves custom properties, including `light-dark()` and any color space, to RGBA. `isDarkGround` is the one rule for whether a piece sits on a dark ground: the resolved ground color's relative luminance is below 0.179, where white text would contrast more than black. Use it instead of the page's theme, so custom colors get the right treatment.                                                                                                                                                                                                      |
| `onThemeChange(callback)`                                                                                   | `theme`           | Fires when the color scheme or the page's theme attributes change.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `prefersReducedMotion`, `onReducedMotionChange`                                                             | `media`           | Usually not needed: `createLoop` already handles reduced motion.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `supportsScrollTimeline`, `viewProgress`, `observeViewProgress`                                             | `scroll`          | Scroll effects: whether CSS scroll-driven animations run, the element's progress through the viewport as a `view()` timeline measures it, and that progress reported at most once a frame while the element is on screen.                                                                                                                                                                                                                                                                                                                                       |
| `runViewTransition(update)`                                                                                 | `scroll`          | Runs a page change as a same-document view transition where the browser has them and motion is not reduced; otherwise just runs it.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `observeVisibility`, `onPageVisibility`                                                                     | `visibility`      | Usually not needed: `createLoop` already pauses off screen and in hidden tabs, and checks where the element is before each frame, so it never draws for a piece that has just left the screen.                                                                                                                                                                                                                                                                                                                                                                  |
| `onFrame`, `nextFrame`                                                                                      | `ticker`          | The single shared animation frame. Use `createLoop` instead unless you need a raw frame.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `runInSlices(steps, done, budget)`                                                                          | `slices`          | Runs a generator of work a slice at a time, each slice its own task of about `budget` ms (10 by default), and returns a function that cancels it. Use it for work too heavy for one task, such as drawing every sheet of a paper scene, so no task holds the main thread for long. `paperTextureSteps` is the paper texture as such a generator.                                                                                                                                                                                                                |
| `createQualityMonitor`                                                                                      | `quality`         | Usually not needed: `createLoop` feeds it. A frame's cost is the time the piece's `render` took, or the time the display waited beyond its usual interval if that is longer (work the GPU finished later). Quality drops a level when the median cost of 30 frames passes 20 ms and rises after 240 frames that would fit the budget one level up. A slow display refresh, such as 30 Hz, is not counted against the piece.                                                                                                                                     |
| `defineElement`, `ElementBase`, `isBrowser`                                                                 | `env`             | Server-safe custom element registration.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `observedAttributes`, `parseAttribute`, `propName`, `attributeName`, `forwardAttributes`, `unlessPrevented` | `element`         | Attribute handling for the plain HTML version, and the two helpers that make Angular and plain HTML components follow the rules for interactive components above.                                                                                                                                                                                                                                                                                                                                                                                               |
| `createGlSurface(element, options)`                                                                         | `gl/surface`      | A WebGL2 canvas that sizes itself, caps the pixel ratio, compiles fragment shaders (`program()`), sets uniforms by name, renders to targets made with `createGlTarget`, draws triangles a vertex shader builds from `gl_VertexID` and adds them up (`draw(program, target, vertices, true)`, for light gathered from many rays), survives context loss (`onRestore`) and releases its context after a second off screen. Returns null without WebGL2, so keep a CSS background as the fallback. Fragment shaders get `vUv`, `uResolution` and write `outColor`. |
| `createGlTarget(surface, { scale, float, double })`                                                         | `gl/target`       | An offscreen buffer that follows the surface's size and comes back after a lost context. Draw into it with `surface.draw(program, target)` and sample it with `program.texture(name, target)`. It is a separate module, so a piece that never draws offscreen does not ship it.                                                                                                                                                                                                                                                                                 |
| `paceGpu(gl)`                                                                                               | `gl/pace`         | Paces a WebGL piece to its GPU: call `drawn()` after a frame's last draw and pass `busy` to `createLoop`, which then waits for the GPU instead of queuing frames behind a slow one, and counts the wait toward lowering the resolution. A separate module.                                                                                                                                                                                                                                                                                                      |
| `noiseGlsl` (`sbHash`, `sbNoise`, `sbFbm`), `ditherGlsl` (`sbDither`), `linkGlsl`                           | `materials/glsl`  | GLSL noise with the same pcg2d hash as `noise.ts`, and `sbDither(gl_FragCoord.xy)`, half a level of 8-bit noise against banding. Never use the `fract(sin(dot(...)))` hash from shader demos; a static test rejects its constants.                                                                                                                                                                                                                                                                                                                              |
| `rollOff(value, knee, ceiling)`, `rollOffGlsl` (`sbRollOff`)                                                | `materials/glass` | Bends values above `knee` smoothly toward `ceiling` without reaching it, for gathered light. A ceiling below 1 keeps highlights short of clipping; `sunlit` and `sbSunlit` use it.                                                                                                                                                                                                                                                                                                                                                                              |

## Materials

Every piece is made of one of six materials: paper, clay, line, print, ink, or glass and light. [docs/materials.md](materials.md) says what each one needs in order to read as that material, the shortcuts that do not work, and the palette each starts from.

- A piece's color defaults in piece.json start from its material's palette in `shared/materials/tokens.ts`. The piece still declares them as its own `--sb-<slug>-*` properties, as the stylesheet rules above require. Values that depart from the palette pass the same contrast checks.
- Drawing code may import recipes from `shared/materials/<file>`: paper texture and cut layers, clay forms and motion, pen lines and hatching, halftone plates, washes and brush strokes, refraction, caustics and the shared shadow model, each with a GLSL twin. Like the runtime, they are safe to import on the server, use no files, and take their randomness from the piece's seed (`noiseSeed(createRandom(seed))` for noise).
- An interface component checks every pair of colors it relies on in both themes: 4.5:1 for text, 3:1 for boundaries, focus rings and state colors. A pair built from material tokens is listed in `tools/materials/palettes.ts`, and `npm run materials -- --check` fails if it falls below its ratio.
- A piece built on several recipes still fits the 12 kB budget. The recipes of two or three materials with their shaders fit; all six do not.

## Main-thread cost

One measure of performance applies to every piece: how much of the browser's main thread it takes. `npm run perf -- <slug>` measures it (all pieces without a slug), and `--write` records the figures, with the method and the environment, in `performance.mainThread`. It needs the harness apps built.

The tool loads the plain HTML version, so no framework's own work counts against the piece, at 1440 by 900 CSS pixels and a pixel ratio of 2, the laptop the budgets are set for. It records a Chromium performance trace and reads the renderer's main thread from it. A task's own work is the processor time the main thread spent running it, which the trace records for every task as its thread duration. Time the thread spends blocked is not processor time, whatever it waits for: the compositor commit, a synchronous call to the GPU process (checking that shaders compiled and linked, reading pixels back, `getError`, `finish`), or the compositor thread while Chromium tears down a widget and waits for the GPU process to empty its queue. Nor is time in which the thread was ready to run but another process had the processor. What remains is the piece's JavaScript, the garbage collection it causes, and the style, layout and paint it asks for. The CPU throttle behind the slowed figures works by spinning on the main thread, so it shows in processor time, as it should. It also interrupts the thread to spin while the thread is blocked, which is not the piece's work: slowed four times, Clay field's mount once showed 2 seconds of processor time in a task that ran no JavaScript and spent 5.5 seconds waiting for the GPU process. Chromium marks every call that blocks the thread with a `ScopedBlockingCall` event, and the synchronous GPU calls have their own names, so the tool takes the processor time inside those out of the task. Without the throttle there is next to none to take out. The tool also prints each task's whole length and how much of it was waiting.

The waiting is left out because it measures the machine more than the piece. The tests and CI run Chromium with SwiftShader, a software GL, in a separate GPU process: compiling a shader there takes hundreds of milliseconds, drawing one frame of a large WebGL canvas can take longer, and whatever the main thread waits on queues behind that work. An earlier version took from a task's length only the waits it knew by name, the commit and the GPU calls above. In the browser CI uses, Chromium tears down a widget about a second after the page loads, and the main thread waited there for the GPU process to finish the frames already queued, in an event that list did not name; pieces failed with figures from 54 ms to 10 seconds while their JavaScript took a few milliseconds. Processor time leaves out every wait, named or not. What the figures do not show: the GPU's own time, the cost of rasterizing and compositing, waits the piece causes on the GPU process, and anything that happens on other threads. A piece can still be slow on a real GPU with low main-thread figures; look at it in the playground with the CPU slowed four times as well.

| Figure                                      | What it is                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `frameMedianMs`, `frameP95Ms`, `frames`     | Own work per frame, median and 95th percentile, with the CPU slowed four times, over ten seconds of driving: a page piece is scrolled through and back, an interactive piece is pressed every 400 ms, and any other piece is dragged over by a pointer, which also measures its idle animation. A frame is charged with the task that begins it and every task until the next one, so input handling and timers count with the frame they feed. `driver` says which was used. |
| `mountTaskMs`, `resizeTaskMs`               | Own work in the longest single task from the mount call until the page has been free of long tasks for a second, and after a resize of the window to 1180 by 820, at the machine's own speed. These are what the contract test checks.                                                                                                                                                                                                                                        |
| `mountTaskSlowCpuMs`, `resizeTaskSlowCpuMs` | The same with the CPU slowed four times, a stand-in for a mid-range phone.                                                                                                                                                                                                                                                                                                                                                                                                    |

The contract test fails a piece whose own work in any one task at mount or at a resize passes 50 ms at the machine's own speed, the longest the main thread may be blocked. Noise on a shared machine only adds time, so it measures up to three times and keeps the smallest figure. A check next to it shows that the measure still catches what it is for: it mounts a piece through a harness whose `mount` first spins for 80 ms of JavaScript, and expects that task to come out over the budget. A machine that takes the processor away from the spinning thread only lowers that figure, so there the largest of three tries counts. A piece known to break the budget is listed, with the reason, in `KNOWN_OVER_BUDGET` in `tools/contract/performance.spec.ts`; its test is then expected to fail, and once the piece is fixed the test fails until the entry is removed.

## What the tests check

`npm run test:contract` runs two suites against every piece. With no pieces they pass with nothing to check. CI runs the browser suite in ten parallel shards against harness apps built once (`npx playwright test --shard=1/10` runs the first shard), so a hundred pieces fit in its time limit.

The browser suite, the browser unit tests, `npm run perf` and `npm run screenshots` all launch the same browser in the same way, from `tools/lib/browser.ts`: the chrome-headless-shell that `npx playwright install chromium` puts in place, which is what CI runs, with `--use-angle=swiftshader` so that WebGL, rasterizing and compositing all run on SwiftShader in Chromium's GPU process. A machine that cannot download that browser points `PW_CHROMIUM_PATH` at one of its own, ideally a chrome-headless-shell of the same version. Before the browser suite, the perf tool and the screenshots start, they ask the browser how it draws, and stop if compositing or WebGL is not on SwiftShader. That check exists because a launch script on a development machine once dropped the switch: there everything was composited in software, the suite passed, and CI, drawing on SwiftShader, failed on the same code. Full Chromium in its headless mode also passes that check, but it is not a stand-in for the headless shell: on a machine with 4 threads it drew a blank page at 35 frames a second and a page with Pool light at 4, where the headless shell drew both at 60. There the main-thread checks pass, the 80 ms check included, but the checks that a piece moves by itself see too few frames in half a second for Clay field, Pool light and Diorama, and one picture of Ink bleed's scripted scroll fallback differs from its scroll-driven version: 12 of 255 tests failed. The figures recorded in piece.json name the browser they came from, and they come from the headless shell.

Static checks (`tools/contract/static.test.ts`, Vitest):

- piece.json is valid and the folder has every file.
- Imports follow the rules above.
- Every prop is declared in all five versions (and in the core's options); every event, including `<prop>Change`, is wired in all five.
- The stylesheet is in the layer, every selector is prefixed, the `:root` defaults match piece.json, and nothing is downloaded.
- Every file imports in Node without a DOM, and React, Vue and Svelte render it to an HTML string containing `sb-<slug>`.
- The core's `defaults` equal piece.json's defaults.
- The core, bundled with its shared code and minified the way an app would ship it, plus its minified stylesheet, is at most 12 kB gzipped, and `coreBytes`, if written, is current.
- Angular and Vue point at the shared stylesheet.

Browser checks (`tools/contract/browser.spec.ts`, Playwright and Chromium, in all five framework harness apps):

The harness pages, the playground and the screenshots set their text in Hanken Grotesk (SIL Open Font License), self-hosted from `@fontsource/hanken-grotesk` in its Latin subset and the two weights they use. A harness page waits for the font before it mounts a piece, so screenshots and pixel comparisons never depend on the fonts a machine has installed.

- Fifty mounts and unmounts leave no extra listeners, observers, intervals, pending timeouts, animation frames, live WebGL contexts or elements, and nothing runs afterward (no frames, timer callbacks or drawing), measured by wrapping the browser APIs before the page loads.
- Every piece, whatever piece.json says, is watched for half a second with nothing happening to it. The work counted is animation frames requested, timer callbacks run, 2D canvas and WebGL drawing calls, changes to elements, attributes and text, and CSS or Web Animations playing on the page's clock. A piece that does such work moves by itself, and must say `"animated": true`; a piece that says it but does not move fails too. A piece that requests frames must declare `seed`, `time` and `paused`.
- Under reduced motion, every piece shows a still frame: none of that work happens and the picture does not change.
- A piece that moves stops all of that work when scrolled off screen and when the tab is hidden, and starts again when it returns. A piece that holds a WebGL context releases it off screen and gets it back when visible.
- Every prop reaches the piece in every framework. The harness sets every prop to a value other than its default and reads the options the core resolved through `withDefaults` (the tests define a hook it calls), which must hold exactly those values; then it removes every prop and the core must be back on its defaults. A prop that never reaches a core, as in a component written natively, must on its own change the markup (an attribute, text, or a field's `value` or `checked`) or the picture.
- A piece on a scrolling page (`"stage": "page"`) draws the same picture at two scroll positions with scroll-driven animations and with its scripted fallback (the harness's `scrollFallback=1` makes `CSS.supports` deny them), and a `scroll` piece's animations are at a different point at each position on both paths.
- A touch tap causes no errors.
- axe finds no violations in light, dark and right to left.
- Decorative pieces expose nothing to assistive technology and take no focus; components show a focus outline, do not trap focus, and pass every keyboard step.
- In a component, a click handler that calls `preventDefault()` stops the component and its form (the same click without the handler must do something, if the control is a button or similar), and the attributes `id`, `title`, `data-*` and `aria-describedby` set by the page end up on the control, once, with the page's class on the control or an element around it.
- Whatever the keyboard steps say, every element a person can Tab to inside a component answers the keys of its role, from its `role` attribute or its tag: a button Enter and Space, a link Enter, a checkbox or switch Space, a slider the arrows, Home (its minimum) and End (its maximum), a spin button an arrow, a text box typing, a combobox the down arrow, and a radio or tab with others in its group an arrow. An answer is a click, an event, a change to the element's state or to the markup, or focus moving. Elements with `aria-disabled="true"` are skipped.
- Every framework draws the same picture (under 0.2% of pixels differ), a prop change reaches the picture, and the dark theme differs from the light one.

And once per piece, in the plain HTML version (`tools/contract/performance.spec.ts`): no task at mount or at a resize holds more than 50 ms of the piece's own main-thread work, as [Main-thread cost](#main-thread-cost) defines it.

The server-rendering apps (`npm run ssr:build`) render every piece in Next.js, Nuxt, SvelteKit and Angular at build time; the build fails if a piece touches a browser API while rendering on the server, and a check confirms each piece's class is in the HTML.

## Done means

- `npm run lint`, `npm run typecheck`, `npm test` and `npm run test:contract` pass.
- `npm run ssr:build` passes.
- The piece looks right in the playground in both themes, at phone and desktop sizes, with reduced motion on, and with the CPU slowed four times.
- `npm run size -- --write`, `npm run perf -- --write <slug>`, `npm run screenshots`, `npm run readme` and `npm run registry` have been run and their output committed.
