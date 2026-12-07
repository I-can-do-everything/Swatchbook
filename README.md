# Swatchbook

Swatchbook is a free library of front-end pieces (hero effects, scroll effects, interface components and 3D backgrounds), each written for React, Vue, Svelte, Angular and plain HTML.

The pieces are grouped by material as well as by category: paper, clay, line, print, ink, and glass and light. Every piece works in a light and a dark theme, and every framework version takes the same props, so you copy the version for your stack and the result looks the same.

<!-- summary:start -->

The library holds six pieces so far: one hero effect, two scroll effects, one interface component and two 3D backgrounds, covering all six materials.

<!-- summary:end -->

## Pieces

<!-- catalog:start -->

### Heroes

|                                                                                                                                                                                                                                       | Piece                             | Material | Description                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| <picture><source media="(prefers-color-scheme: dark)" srcset="pieces/heroes/diorama/screenshot-dark.webp" /><img src="pieces/heroes/diorama/screenshot-light.webp" alt="Diorama, a still frame" width="320" height="200" /></picture> | [Diorama](pieces/heroes/diorama/) | paper    | Five cut-paper layers of a cliffed coast shift with the pointer and the scroll, each casting a soft shadow on the sheet behind it. |

### Motion

|                                                                                                                                                                                                                                                      | Piece                                       | Material | Description                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| <picture><source media="(prefers-color-scheme: dark)" srcset="pieces/motion/ink-bleed/screenshot-dark.webp" /><img src="pieces/motion/ink-bleed/screenshot-light.webp" alt="Ink bleed, a still frame" width="320" height="200" /></picture>          | [Ink bleed](pieces/motion/ink-bleed/)       | ink      | A passage of text appears as ink blooms through damp paper while it scrolls into view, and dries to a pale wash behind the words.    |
| <picture><source media="(prefers-color-scheme: dark)" srcset="pieces/motion/through-line/screenshot-dark.webp" /><img src="pieces/motion/through-line/screenshot-light.webp" alt="Through line, a still frame" width="320" height="200" /></picture> | [Through line](pieces/motion/through-line/) | line     | One pen line runs down the margins beside your sections, crossing between them where there is room, and draws itself in as you read. |

### Components

|                                                                                                                                                                                                                                         | Piece                             | Material | Description                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| <picture><source media="(prefers-color-scheme: dark)" srcset="pieces/components/stamp/screenshot-dark.webp" /><img src="pieces/components/stamp/screenshot-light.webp" alt="Stamp, a still frame" width="320" height="200" /></picture> | [Stamp](pieces/components/stamp/) | print    | A confirm button that stamps an inked word into its stub when pressed, with uneven ink that differs a little on every press. |

### Backgrounds

|                                                                                                                                                                                                                                                          | Piece                                        | Material        | Description                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------- |
| <picture><source media="(prefers-color-scheme: dark)" srcset="pieces/backgrounds/clay-field/screenshot-dark.webp" /><img src="pieces/backgrounds/clay-field/screenshot-light.webp" alt="Clay field, a still frame" width="320" height="200" /></picture> | [Clay field](pieces/backgrounds/clay-field/) | clay            | Hand-pressed clay pebbles and slabs rest on a table, roll aside when the pointer pushes them, and settle with weight.     |
| <picture><source media="(prefers-color-scheme: dark)" srcset="pieces/backgrounds/pool-light/screenshot-dark.webp" /><img src="pieces/backgrounds/pool-light/screenshot-light.webp" alt="Pool light, a still frame" width="320" height="200" /></picture> | [Pool light](pieces/backgrounds/pool-light/) | glass and light | Sunlight through rippled water draws a drifting net of light on a pool floor, and the pointer drops ripples that bend it. |

<!-- catalog:end -->

## Working on Swatchbook

You need Node.js 26 (see `.nvmrc`). Run `npm install` once.

[docs/contract.md](docs/contract.md) is the contract every piece follows. Start a piece with the generator, which writes a complete piece that passes every check:

```sh
npm run new -- --name "Paper sea" --category backgrounds --material paper
```

| Command                   | What it does                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `npm run playground`      | Shows every piece in all five frameworks, with controls, at http://localhost:5170/.                        |
| `npm run harness:build`   | Builds the five framework test apps. The contract tests and screenshots need them.                         |
| `npm test`                | Unit tests for the shared runtime, the WebGL helper and the tools.                                         |
| `npm run test:contract`   | Checks every piece against the contract.                                                                   |
| `npm run ssr:build`       | Renders every piece on the server in Next.js, Nuxt, SvelteKit and Angular.                                 |
| `npm run screenshots`     | Writes each piece's light and dark screenshots.                                                            |
| `npm run size -- --write` | Measures each piece's minified, gzipped core and records it in piece.json.                                 |
| `npm run perf -- <slug>`  | Measures a piece's main-thread work per frame and its longest tasks; `--write` records them in piece.json. |
| `npm run glow -- <slug>`  | Reports how light falls off around the brightest lines in a piece's screenshots, to spot glow.             |
| `npm run readme`          | Writes each piece's README and the catalog above.                                                          |
| `npm run registry`        | Builds `registry/`, the files that installers read. Commit it; `-- --check` fails if it is out of date.    |
| `npm run materials`       | Writes the material stylesheets and contrast figures. `-- --check` fails if a pair falls short.            |
| `npm run lint`            | Biome checks. `npm run format` fixes formatting.                                                           |
| `npm run typecheck`       | TypeScript checks.                                                                                         |

`npm run playground -- --built` serves the built harness apps instead of starting five dev servers, which is faster on a slow machine.

The browser contract tests serve the built harness apps on port 4600, and outside CI they reuse a server that is already running there. When you test two checkouts at once, give each its own port, for example `SB_TEST_PORT=4610 npm run test:contract`, or one run will test the other checkout's build.

## License

MIT. See [LICENSE](LICENSE).

Made by Murtaza Qureshi: [GitHub](https://github.com/I-can-do-everything), [LinkedIn](https://www.linkedin.com/in/murtaza-qureshi/), [site](https://murtaza-qureshi.vercel.app/).
