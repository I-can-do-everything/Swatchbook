# Materials

Every piece in Swatchbook is made of one of six materials: paper, clay, line, print, ink, or glass and light. This document says what makes each one read as that material and not as a filter laid over a flat drawing, what we look at when we judge it, which shortcuts to avoid, and the palette each one starts from. The code that draws them lives in `shared/materials/`, and the sampler shows all of it: run `npm run playground` and follow the Materials link.

## How the tokens work

Each material has a palette of named colors: a ground, a surface, ink, line, shadow and two or three accents. Glass adds a light color. The values live in `shared/materials/tokens.ts`, and `npm run materials` writes them out as one stylesheet per material in `shared/materials/css/`, plus `shared.css` for the focus ring and the other tokens every material shares. Each stylesheet holds one `:root` rule inside `@layer swatchbook`, and every color is written as `light-dark(<light>, <dark>)`, so it follows the page's `color-scheme` the same way a piece's own custom properties do.

```css
@layer swatchbook {
  :root {
    --sb-paper-ground: light-dark(#e7e0d2, #1c1a18);
    --sb-paper-surface: light-dark(#f6f2ea, #2b2926);
  }
}
```

Canvas and shader code reads the same values with `readTokens(element, 'paper', paper, ['ground', 'surface'])`, which resolves `var(--sb-paper-ground, light-dark(#e7e0d2, #1c1a18))` inside the element. The fallback means it works whether or not the material stylesheet is on the page, and a page that sets `--sb-paper-ground` restyles every paper piece at once. Read the tokens again in `onThemeChange`.

Shadow tokens carry their own alpha: it is the darkest a shadow gets in that theme. The stylesheets also hold a few tokens that are not colors, written from the same models the canvas recipes use: lifted-sheet shadows for paper, settle easings for clay, pen weights for line and near and far shadows for glass. They are listed under each palette.

### Contrast

`npm run materials` computes the contrast of every pair of tokens that a component relies on, in both themes, with the WCAG 2 ratio and the APCA Lc beside it. The figures below are its output, not typed by hand. Text pairs need 4.5:1 and boundaries, focus rings and state colors need 3:1. `npm run materials -- --check`, and a test in `tools/materials/`, fail when a pair falls below its ratio, when a figure here is out of date, or when a color is more saturated than OKLCH chroma 0.17, which is where colors start to read as neon. APCA is shown for reference only: WCAG 2.2 is the rule. Its Lc is negative for light text on a dark ground.

A component that puts a new pair of tokens together adds that pair to `tools/materials/palettes.ts`, so the check covers it.

### Dark themes

No dark palette is the light one inverted. Each is a different stock, clay, board or room, chosen for how that material looks in low light: black-dyed board whose cut core is paler than its face, clay in a dim room where shadows go deep instead of turning pastel, pale opaque inks on black paper, a room at night under a warm lamp. Shadows in the dark themes are darker and more opaque, since there is less fill light to lift them.

### Light lands; it does not glow

A bright line or spot on a dark ground is light falling on a surface: a caustic on the floor of a pool, a lamp's pool on a table, a pale ink line on black paper. It lights the surface where it lands and stops there. No halo or bloom spreads past it into the dark, no blur stands in for its edge, and the ground between lines keeps the color of the surface, lit or in shade, not a tint of the light. Where light really is soft, its edge widens only as far as its source and the gap say, as a penumbra does.

Highlights stop short of clipping. Light gathered past full strength rolls off toward a ceiling below the white point, so the brightest knot of a caustic or the hot spot of a lamp still carries the color of what it lands on. `rollOff` in `glass.ts` and `sbRollOff` in `glass-glsl.ts` do this; on a dark ground give them a ceiling under 1. A highlight that goes flat white reads as a screen, not as light.

`npm run glow` reports, for each piece's screenshots, how much of the step from the ground up to the brightest lines and spots is left 2, 4, 8 and 16 px away from them, and the share of pixels with a channel at 250 or more. Light that lands falls to a few percent within 4 px; a glow keeps a wide share at 8 and 16 px. The figures are for reading beside the picture, not a test: broad lit areas, such as the face of a form or a moon, are left out, and a share that stays flat at every distance is a lit surface under the line, such as a button face under its label, not a halo.

### Rules every recipe follows

- No image, texture or font files. Textures are drawn from noise at run time.
- Randomness comes from the piece's seed: `noiseSeed(createRandom(seed))` for noise and `createRandom(seed)` for everything else. The same seed draws the same frame in every browser, which keeps screenshots stable.
- Every canvas recipe that has a shader version has a GLSL twin with the same math, so a piece can draw in WebGL and fall back to a canvas without changing its look. Shader chunks are joined with `linkGlsl`, which writes each chunk once, after what it needs.
- Recipes that work per pixel (paper texture, clay forms, print plates, ink washes, caustics) render once into a canvas, which the piece then draws each frame.
- Sizes are in CSS pixels, and recipes that render pixels take the device pixel ratio.
- Each technique is written here and names its source in a comment. None of the code is copied.
- The modules are small and import nothing they do not use. A core built on the paper, print and ink recipes with their shaders, the runtime and a canvas and WebGL surface measures 12,237 bytes gzipped, 51 bytes under the 12 kB (12,288-byte) budget, which leaves that much for the piece's own code. A piece should draw on two or three materials, not all six; `tools/materials/size.test.ts` keeps that combination in budget.
- Shader source ships exactly as written, because no JavaScript minifier touches the GLSL inside a template string. GLSL chunks hold one statement per line with no indentation and no comments; what a chunk does and why is written in the JavaScript comment above it.

## Paper

Paper reads as paper when it has fiber, thickness and distance. Fibers are short curved strands, a little paler or darker than the sheet, each lit on the side toward the light. The sheet is not evenly thick: its formation, the cloudy unevenness you see when you hold paper to a window, shows as a slow variation in tone. Its tooth, the fine relief of the surface, is shaded by a raking light, so it has a direction. A cut edge shows the thickness of the sheet as a thin sliver on the side facing the light, and on dyed board that sliver is the paler core. A torn edge pulls fibers out into a soft, lighter fringe. Layers sit at a distance from each other, and the shadow between them says how far: close layers cast a dark, tight shadow with a contact line, and distant ones a wide, pale shadow that has moved further from the light.

What we look at: pop-up books by Robert Sabuda and Matthew Reinhart; the paper shadow boxes of Hari and Deepti, lit from inside so that each layer's shadow falls on the one behind; Rob Ryan's and Bovey Lee's cut paper; Matisse's cut-outs, painted paper cut with scissors; samples of uncoated stocks and colored board.

Shortcuts that do not read as paper:

- A uniform noise overlay. Paper texture has structure at three scales (formation, tooth, fiber) and a light direction. Noise has neither.
- A drop shadow with one blur for every layer. It reads as a sticker. The blur, offset and darkness have to change with the gap.
- Cut shapes with no edge. Without the sliver of thickness a cut layer looks printed.
- A dark theme made by inverting the stock. White fibers on black and glowing edges look like a negative, not black board.

### Paper palette

The light stocks are uncoated: a warm natural sheet, pale terracotta, sage and manila, the kind of colors sold as colored drawing and cover papers. The dark theme is black-dyed board with oxblood, deep green and tobacco boards. Its cut edges show a paler core, its fibers are mostly lighter than the face, and its shadows are deeper.

<!-- palette:paper:start -->

| Token                 | Light       | Dark        | Use                                                                            |
| --------------------- | ----------- | ----------- | ------------------------------------------------------------------------------ |
| `--sb-paper-ground`   | `#e7e0d2`   | `#1c1a18`   | The sheet everything sits on: a natural uncoated stock, or a black-dyed board. |
| `--sb-paper-surface`  | `#f6f2ea`   | `#2b2926`   | The top sheet of a cut layer, a card or a tab.                                 |
| `--sb-paper-ink`      | `#2a2621`   | `#ece5d6`   | Printed or written text.                                                       |
| `--sb-paper-line`     | `#827868`   | `#7d756a`   | Rules, fold lines and component boundaries.                                    |
| `--sb-paper-shadow`   | `#3a2e2273` | `#000000b3` | Cast shadows, with the darkest alpha a shadow reaches.                         |
| `--sb-paper-accent-1` | `#e0a27f`   | `#7a3e2c`   | A colored stock: pale terracotta, or oxblood board.                            |
| `--sb-paper-accent-2` | `#a9beb0`   | `#3c5a50`   | A colored stock: sage, or deep green board.                                    |
| `--sb-paper-accent-3` | `#d4b98a`   | `#6a5232`   | A colored stock: manila, or tobacco board.                                     |

Contrast, computed by `npm run materials` (WCAG 2 ratio, with the APCA Lc in brackets):

| Pair                      | Use                                          | Needs | Light         | Dark           |
| ------------------------- | -------------------------------------------- | ----- | ------------- | -------------- |
| ink on surface            | Text on a surface                            | 4.5   | 13.46 (Lc 94) | 11.57 (Lc -88) |
| ink on ground             | Text on the ground                           | 4.5   | 11.44 (Lc 84) | 13.84 (Lc -90) |
| line on surface           | Component boundaries and rules on a surface  | 3     | 3.89 (Lc 63)  | 3.19 (Lc -26)  |
| line on ground            | Component boundaries and rules on the ground | 3     | 3.31 (Lc 52)  | 3.82 (Lc -29)  |
| focus (shared) on surface | Focus ring on a surface                      | 3     | 5.77 (Lc 74)  | 7.44 (Lc -61)  |
| focus (shared) on ground  | Focus ring on the ground                     | 3     | 4.90 (Lc 64)  | 8.90 (Lc -64)  |
| ink on accent-1           | Text on a terracotta stock                   | 4.5   | 6.90 (Lc 57)  | 6.56 (Lc -76)  |
| ink on accent-2           | Text on a sage stock                         | 4.5   | 7.64 (Lc 62)  | 6.04 (Lc -75)  |
| ink on accent-3           | Text on a manila stock, as on a note         | 4.5   | 7.95 (Lc 64)  | 5.84 (Lc -74)  |

Other tokens in the stylesheet:

| Token               | Use                                                   |
| ------------------- | ----------------------------------------------------- |
| `--sb-paper-lift-1` | A sheet 2 px above the one under it, as a box-shadow  |
| `--sb-paper-lift-2` | A sheet 6 px above the one under it, as a box-shadow  |
| `--sb-paper-lift-3` | A sheet 14 px above the one under it, as a box-shadow |
| `--sb-paper-lift-4` | A sheet 28 px above the one under it, as a box-shadow |

<!-- palette:paper:end -->

### Paper recipes

- `paper.ts`: `paperTexture` (a seamless tile of formation, tooth and fibers lit from one side, and `paperTextureSteps`, the same tile made a band of rows at a time for `runInSlices`), `fillPaper`, `drawCutLayer` (shadow, edge sliver, light rim and face), `cutEdgeColor`, `roughEdge` (a deckle or a tear by midpoint displacement), `drawTearFringe`, `tearCoreColor` and `pathFromPoints`.
- `shadow.ts`: the shadow model paper and glass share. `castShadow(gap, light)` gives an ambient, a key and a contact layer whose penumbra widens in step with the gap (`penumbraWidth`); `drawShadow` draws it on a canvas and `cssShadow` writes it as a `box-shadow`. `DESK_LIGHT`, `SHADOW_BOX_LIGHT` and `WINDOW_LIGHT` are the lights the sampler uses.
- `paper-glsl.ts`: `paperGlsl` (`sbPaper`, the same three parts in a shader) and `softLightGlsl`.
- `noise.ts` and `glsl.ts`: the seeded hash, value noise and fBm every material uses, with GLSL twins that draw the same pattern for the same seed.

## Clay

Clay reads as clay when it is soft, matte, heavy and a little warm inside. Every edge is rounded, and the light turns across a form slowly, with a broad terminator, because light scatters under the surface before it comes out. There is no sharp highlight, only a faint, wide sheen. Where the form is thin, at its edges on the shadow side, the light that has passed through comes out warmer and more saturated than the surface. Hand-worked clay has soft dents, never a pattern. Where it rests on a surface there is a dark, tight contact shadow, as in a crease, with a wide, pale shadow around it. It moves with weight: it takes a moment to start, stretches a little as it falls, squashes when it lands and settles without bouncing.

What we look at: Aardman's stop-motion films, where the plasticine keeps its fingerprints; Laika's puppets for the way light wraps soft forms; plasticine and polymer clay under a softbox; matte clay renders whose light is one large, soft source.

Shortcuts that do not read as clay:

- A radial gradient on a circle. It reads as a plastic ball or a button.
- A glossy highlight. Clay has a sheen at most; a highlight makes it plastic.
- Neumorphism, a light shadow and a dark shadow offset in opposite directions. It reads as molded plastic, and its contrast fails.
- Elastic easing. Rubber bounces; clay squashes and settles.

### Clay palette

The light theme is pale clay on a seamless warm grey backdrop, with terracotta, olive and slate clays as accents, colors close to plasticine as it comes. The dark theme is the same clays in a dim room: a near-black warm backdrop, less fill light so the shadow sides stay deep, and accent clays a step lighter so they still read as colored clay and not as mud.

<!-- palette:clay:start -->

| Token                | Light       | Dark        | Use                                                            |
| -------------------- | ----------- | ----------- | -------------------------------------------------------------- |
| `--sb-clay-ground`   | `#e6e0d7`   | `#211f1d`   | The seamless backdrop the clay sits on.                        |
| `--sb-clay-surface`  | `#f2eee8`   | `#2d2a27`   | Raised clay surfaces that carry text, such as keys and panels. |
| `--sb-clay-ink`      | `#2d2925`   | `#efe8dd`   | Text pressed into or printed on clay.                          |
| `--sb-clay-line`     | `#847b70`   | `#857c71`   | Boundaries of controls, such as a slider track.                |
| `--sb-clay-shadow`   | `#4a382a66` | `#000000a6` | Contact and cast shadows.                                      |
| `--sb-clay-accent-1` | `#b5603f`   | `#c87556`   | Terracotta clay, for the active state of a control.            |
| `--sb-clay-accent-2` | `#6f7c48`   | `#8f9670`   | Olive clay.                                                    |
| `--sb-clay-accent-3` | `#5d7186`   | `#8498ad`   | Slate clay.                                                    |

Contrast, computed by `npm run materials` (WCAG 2 ratio, with the APCA Lc in brackets):

| Pair                      | Use                                          | Needs | Light         | Dark           |
| ------------------------- | -------------------------------------------- | ----- | ------------- | -------------- |
| ink on surface            | Text on a surface                            | 4.5   | 12.48 (Lc 91) | 11.72 (Lc -89) |
| ink on ground             | Text on the ground                           | 4.5   | 11.00 (Lc 83) | 13.50 (Lc -91) |
| line on surface           | Component boundaries and rules on a surface  | 3     | 3.60 (Lc 59)  | 3.48 (Lc -30)  |
| line on ground            | Component boundaries and rules on the ground | 3     | 3.17 (Lc 51)  | 4.00 (Lc -31)  |
| focus (shared) on surface | Focus ring on a surface                      | 3     | 5.57 (Lc 72)  | 7.32 (Lc -61)  |
| focus (shared) on ground  | Focus ring on the ground                     | 3     | 4.91 (Lc 64)  | 8.43 (Lc -63)  |
| accent-1 on surface       | An on state or filled track                  | 3     | 3.86 (Lc 61)  | 4.17 (Lc -36)  |
| accent-2 on surface       | A second state color                         | 3     | 3.91 (Lc 61)  | 4.60 (Lc -40)  |
| accent-3 on surface       | A third state color                          | 3     | 4.36 (Lc 65)  | 4.81 (Lc -42)  |

Other tokens in the stylesheet:

| Token                          | Use                                                                              |
| ------------------------------ | -------------------------------------------------------------------------------- |
| `--sb-clay-lift-1`             | A soft form 1 px off the surface, under a broad overhead light                   |
| `--sb-clay-lift-2`             | A soft form 4 px off the surface, under a broad overhead light                   |
| `--sb-clay-lift-3`             | A soft form 10 px off the surface, under a broad overhead light                  |
| `--sb-clay-settle-light`       | Easing that settles like light clay, from the same spring as the canvas recipes  |
| `--sb-clay-settle-light-time`  | How long that easing runs                                                        |
| `--sb-clay-settle-medium`      | Easing that settles like medium clay, from the same spring as the canvas recipes |
| `--sb-clay-settle-medium-time` | How long that easing runs                                                        |
| `--sb-clay-settle-heavy`       | Easing that settles like heavy clay, from the same spring as the canvas recipes  |
| `--sb-clay-settle-heavy-time`  | How long that easing runs                                                        |

<!-- palette:clay:end -->

### Clay recipes

- `clay.ts`: `clayForm` turns a flat path into a lit soft form (its distance from its own edge becomes a rounded height, and the slope becomes the normal); `clayColor` is the matcap as a function of the normal, with wrapped diffuse light, sky fill, ground bounce, sheen and warm light through thin edges; `drawContactShadow`; `CLAY_LIGHT`.
- `clay-motion.ts`: `WEIGHTS` (light, medium and heavy springs), `createWeighted` (a spring that also says how to squash and stretch, keeping area), `dropAt` (a fall, landing and settle as a closed form of time) and `springEasing` (the same spring as a CSS `linear()` easing).
- `clay-glsl.ts`: `clayGlsl` (`sbClayNormal`, `sbClayThin`, `sbClayMatcap`, `sbClayContact`).
- `field.ts`: distance fields and blurs for the canvas recipes of clay and ink.

## Line

Line reads as drawn with a pen when the pen is constant. A technical pen has one width, so every line of a weight is the same width, and the weights step by about the square root of two, as 0.25, 0.35, 0.5 and 0.7 mm pens do. On a screen that means widths that land on whole device pixels: a 1.5 px line at a ratio of 1 turns into two grey half pixels and loses its edge. Ends are chosen: a butt end stops at the point, a round end reaches past it, dimension lines end in narrow arrows or architects' ticks, leaders end in a dot. Dashed lines begin and end on a dash and meet at corners. Tone is built from hatching, one direction for the half tones and crossed directions for the shadows, with the lines kept apart so the paper shows between them.

What we look at: engineering drawings to ISO 128 and ISO 129; architects' drawings with ticks on the dimensions; engravings by Dürer and Doré and the line work on banknotes, where tone is all hatching; Hergé's clear line, where one weight carries the whole drawing.

Shortcuts that do not read as drawn:

- Lines at fractional widths that blur into grey.
- `setLineDash` on a closed shape, which stops in the middle of a gap at the corner where the path starts.
- Tone as a grey fill under the lines, or hatching as a repeating texture that ignores the form and turns into moire.
- A wobble filter on every line. A good pen line is steady; the drawing has character, not the stroke.

### Line palette

The light theme is a bright drafting sheet on a warm off-white ground, drawn in near-black, with a red for notes and a blue for dimensions. The dark theme is a blue-black board drawn in pale grey ink, with the red and blue lightened so they keep their contrast.

<!-- palette:line:start -->

| Token                | Light       | Dark        | Use                                                       |
| -------------------- | ----------- | ----------- | --------------------------------------------------------- |
| `--sb-line-ground`   | `#f3f1ea`   | `#161a1f`   | Drafting paper, or a blue-black board.                    |
| `--sb-line-surface`  | `#fbfaf6`   | `#1d2228`   | A panel or a card on the ground.                          |
| `--sb-line-ink`      | `#1e2226`   | `#e2e5e7`   | The main pen: outlines, text, the line that draws itself. |
| `--sb-line-line`     | `#5e646b`   | `#97a0a8`   | The second pen: construction, hatching, dimension lines.  |
| `--sb-line-shadow`   | `#1e222633` | `#00000080` | The rare shadow, such as under a lifted card.             |
| `--sb-line-accent-1` | `#b23f2e`   | `#e28d79`   | Red pencil: corrections, markers, the current step.       |
| `--sb-line-accent-2` | `#2d5a8c`   | `#90b3d8`   | Blueprint blue: dimensions and annotations.               |

Contrast, computed by `npm run materials` (WCAG 2 ratio, with the APCA Lc in brackets):

| Pair                      | Use                                          | Needs | Light          | Dark           |
| ------------------------- | -------------------------------------------- | ----- | -------------- | -------------- |
| ink on surface            | Text on a surface                            | 4.5   | 15.33 (Lc 100) | 12.65 (Lc -88) |
| ink on ground             | Text on the ground                           | 4.5   | 14.16 (Lc 95)  | 13.81 (Lc -89) |
| line on surface           | Component boundaries and rules on a surface  | 3     | 5.73 (Lc 77)   | 6.03 (Lc -48)  |
| line on ground            | Component boundaries and rules on the ground | 3     | 5.29 (Lc 72)   | 6.58 (Lc -49)  |
| focus (shared) on surface | Focus ring on a surface                      | 3     | 6.16 (Lc 79)   | 8.22 (Lc -63)  |
| focus (shared) on ground  | Focus ring on the ground                     | 3     | 5.70 (Lc 73)   | 8.97 (Lc -64)  |
| accent-1 on ground        | Red annotations and labels                   | 4.5   | 5.10 (Lc 70)   | 6.92 (Lc -51)  |
| accent-2 on ground        | Blue dimension labels                        | 4.5   | 6.29 (Lc 76)   | 8.01 (Lc -58)  |

Other tokens in the stylesheet:

| Token                | Use                               |
| -------------------- | --------------------------------- |
| `--sb-line-weight-1` | Hatching, hidden and center lines |
| `--sb-line-weight-2` | Dimensions and leaders            |
| `--sb-line-weight-3` | Outlines                          |
| `--sb-line-weight-4` | Section and emphasis              |

<!-- palette:line:end -->

### Line recipes

- `line.ts`: `crispWidth` and `crispCoord` (whole device pixels), `drawEnd` and `endInset` (butt, round, square, tick, arrow, dot and bar), `polylineLength`, `slicePolyline`, `endAngle`, `fitDashes` and `strokeDashed` (dashes fitted to the length), `hatchLines` and `hatchLayers` (tone by hatching).
- `draw-on.ts`: `strokeProgress` (several strokes drawn in order at one pen speed), `drawOn` and `drawOnInOrder` for SVG, using `pathLength` so nothing has to be measured. `prepareDrawOn`, `drawOnKeyframes` and `animateDrawOn` give the same drawing as an animation, for the page's clock, a scroll timeline (`ViewTimeline` with `duration: 'auto'`) or a script that holds `currentTime`; the pace of the pen goes in `easing`.
- `line-glsl.ts`: `lineGlsl` (`sbCover`, `sbStroke`, `sbSegment`, `sbSegmentButt`, `sbHatch`, `sbHatchTone`), antialiased distance-field strokes.

## Print

Print reads as print when it shows how ink got onto paper. Tints are halftone dots set on a screen at an angle, and two plates are set 30 degrees apart so their dots form a fine rosette instead of a coarse moire. A round dot grows into a checkerboard at 50 percent and into round holes in the shadows. Ink spreads into the paper, so dots print larger than they were set, most in the middle tones, and their edges are ragged on uncoated stock. Two inks overprint into a third color. The plates never land exactly on top of each other. In solids, a risograph or a letterpress leaves the ink a little uneven and starves it in small specks where the paper's tooth is low.

What we look at: risograph posters and zines in the standard riso inks; Hatch Show Print's letterpress posters; two-color screen-printed posters from the 1950s and 1960s; Ben-Day dots in printed comics; a loupe on any newspaper photograph.

Shortcuts that do not read as print:

- A grid of perfect circles at 0 degrees, all one size. That is a pattern, not a screen.
- Two colors multiplied in perfect register. It reads as a digital file.
- Opacity for a tint. A printed tint is dots; a transparent ink is not a tint.
- A noise overlay for the grain of the paper.

### Print palette

The light theme prints on cream uncoated stock with black, a dark blue close to riso Federal Blue, a warm red and a yellow that only appears in overprints. The dark theme prints on black board with bone white and pale inks. Inks that show on black stock are opaque, so in the dark theme a plate mostly covers what is under it, and an overlap is a muted mix of the two inks.

<!-- palette:print:start -->

| Token                 | Light       | Dark        | Use                                                                         |
| --------------------- | ----------- | ----------- | --------------------------------------------------------------------------- |
| `--sb-print-ground`   | `#ede8da`   | `#1c1b19`   | Uncoated cream stock, or black board.                                       |
| `--sb-print-surface`  | `#f7f3e9`   | `#272522`   | A brighter sheet, card or label on the ground.                              |
| `--sb-print-ink`      | `#252321`   | `#ede6d6`   | Black ink, or bone white ink on black board.                                |
| `--sb-print-line`     | `#827a6b`   | `#80786b`   | Rules, crop marks and boundaries.                                           |
| `--sb-print-shadow`   | `#25232140` | `#00000080` | Shadows of paper lifted off the ground.                                     |
| `--sb-print-accent-1` | `#3d5588`   | `#8aa1d4`   | The first plate: a dark blue ink, close to riso Federal Blue.               |
| `--sb-print-accent-2` | `#cc4c58`   | `#e4806f`   | The second plate: a warm red ink.                                           |
| `--sb-print-accent-3` | `#e9a92a`   | `#d8ad55`   | A yellow plate, for overprints only. It never carries text or a mark alone. |

Contrast, computed by `npm run materials` (WCAG 2 ratio, with the APCA Lc in brackets):

| Pair                      | Use                                          | Needs | Light         | Dark           |
| ------------------------- | -------------------------------------------- | ----- | ------------- | -------------- |
| ink on surface            | Text on a surface                            | 4.5   | 14.13 (Lc 96) | 12.29 (Lc -89) |
| ink on ground             | Text on the ground                           | 4.5   | 12.79 (Lc 89) | 13.84 (Lc -90) |
| line on surface           | Component boundaries and rules on a surface  | 3     | 3.83 (Lc 62)  | 3.51 (Lc -28)  |
| line on ground            | Component boundaries and rules on the ground | 3     | 3.47 (Lc 56)  | 3.95 (Lc -30)  |
| focus (shared) on surface | Focus ring on a surface                      | 3     | 5.81 (Lc 75)  | 7.84 (Lc -62)  |
| focus (shared) on ground  | Focus ring on the ground                     | 3     | 5.26 (Lc 68)  | 8.83 (Lc -64)  |
| accent-1 on surface       | Text printed in the blue plate               | 4.5   | 6.64 (Lc 78)  | 5.92 (Lc -48)  |
| accent-2 on surface       | A stamp or mark in the red plate             | 3     | 4.00 (Lc 63)  | 5.54 (Lc -46)  |

<!-- palette:print:end -->

### Print recipes

- `print.ts`: `printPlate` (one plate of a print, screened, with dot gain, ragged edges and starved specks), `toneFromDrawing` (a plate from any canvas drawing, as from a film positive), `drawPlate`, `misregister`, `overprintStyle`, and the pieces they are built from: `halftoneCoverage`, `spot` and `spotThreshold` (the cosine dot with a fitted inverse so a tint covers the share it asks for), `screenCell`, `dotGain` and `SCREEN_ANGLES`.
- `print-glsl.ts`: `printGlsl` (`sbHalftone`, `sbDotGain`, `sbInkStarve`, `sbPrintEdge`, `sbOverprint`).

## Ink

Ink reads as ink when it shows pigment moving in water. A wash creeps a little past where the brush put it and stops. On dry paper it stops at a crisp edge that is smooth, rough only at the scale of the paper's tooth, never a saw-tooth. As it dries, the edge dries first and water flows out to it, carrying pigment, so the wash dries with a narrow, distinctly darker rim and a lighter, even body. On damp paper the edge stays open: it goes soft, the rim is weaker, and water runs on past it carrying a little pigment, in a pale bloom whose lobes follow the fibers and whose scalloped edge dries to a soft, darker tide line. Where fresh water runs back into a drying wash it leaves the same pale bloom with a dark edge inside it, the backrun or cauliflower. The body of a wash is a little uneven, pooled where the brush paused. Heavy pigments such as ultramarine and burnt sienna granulate: they settle into the hollows of the sheet in clumps, which shows most in a pale wash. Transparent washes laid over each other glaze, each darkening what is under it. A sumi brush lands, holds and lifts to a point, and on a fast stroke its hairs run dry one by one and leave white streaks, the flying white of Chinese and Japanese brushwork.

What we look at: sumi-e and ink painting, from Sesshu to the enso of Zen calligraphers; the watercolors of John Singer Sargent and Winslow Homer; pigment granulation charts; "Computer-Generated Watercolor" by Curtis and others (SIGGRAPH 1997), whose description of edge darkening and granulation the recipes follow.

Shortcuts that do not read as ink:

- A Gaussian blur on the edge of a shape. A wash has a sharp, darker edge, not a soft one.
- A noisy threshold for a bleeding edge. It tears the edge into a saw-tooth. Radial hairs combed out from the edge are no better: they read as a fuzzy ball. Water on damp paper spreads in lobes that follow the fibers and leaves a tide line where it stops.
- A thin, translucent pale ink on dark paper. It reads as a grey film. White ink and gouache are opaque and cover.
- A noise overlay on a flat fill. Granulation clumps and follows the paper.
- Alpha blending for layered washes. Watercolor filters light, channel by channel.
- A brush texture stamped along a path. A real stroke changes as it goes.

### Ink palette

The light theme is cold-press watercolor paper with sumi ink, ultramarine, burnt sienna and sap green, all transparent, so they glaze. The dark theme is indigo-dyed paper with shell white and pale gouache in the same three hues. On dark paper only opaque paint shows, so dark-theme washes cover instead of glazing: an ordinary load hides most of the paper, the wet edge reads as a paler rim, and the paper shows through only where pigment is thin or has granulated.

<!-- palette:ink:start -->

| Token               | Light       | Dark        | Use                                                           |
| ------------------- | ----------- | ----------- | ------------------------------------------------------------- |
| `--sb-ink-ground`   | `#f1ede4`   | `#181a21`   | Cold-press watercolor paper, or indigo-dyed paper.            |
| `--sb-ink-surface`  | `#f9f7f2`   | `#20232c`   | A brighter sheet or panel.                                    |
| `--sb-ink-ink`      | `#1d1d22`   | `#e8e2d3`   | Sumi ink, or shell white on indigo.                           |
| `--sb-ink-line`     | `#79756d`   | `#7d818f`   | Faint pencil rules and boundaries.                            |
| `--sb-ink-shadow`   | `#1d1d2233` | `#00000080` | Shadows of a sheet lifted off the ground.                     |
| `--sb-ink-accent-1` | `#3c4e8f`   | `#93a6cb`   | Ultramarine, a granulating blue; pale blue gouache on indigo. |
| `--sb-ink-accent-2` | `#9b5a3b`   | `#cf9470`   | Burnt sienna; the same earth as a pale gouache on indigo.     |
| `--sb-ink-accent-3` | `#5e7741`   | `#9fb57e`   | Sap green; a pale green gouache on indigo.                    |

Contrast, computed by `npm run materials` (WCAG 2 ratio, with the APCA Lc in brackets):

| Pair                      | Use                                          | Needs | Light         | Dark           |
| ------------------------- | -------------------------------------------- | ----- | ------------- | -------------- |
| ink on surface            | Text on a surface                            | 4.5   | 15.68 (Lc 99) | 12.14 (Lc -87) |
| ink on ground             | Text on the ground                           | 4.5   | 14.37 (Lc 93) | 13.45 (Lc -88) |
| line on surface           | Component boundaries and rules on a surface  | 3     | 4.28 (Lc 67)  | 4.04 (Lc -33)  |
| line on ground            | Component boundaries and rules on the ground | 3     | 3.93 (Lc 61)  | 4.48 (Lc -34)  |
| focus (shared) on surface | Focus ring on a surface                      | 3     | 6.01 (Lc 77)  | 8.05 (Lc -62)  |
| focus (shared) on ground  | Focus ring on the ground                     | 3     | 5.51 (Lc 71)  | 8.92 (Lc -64)  |
| accent-1 on surface       | A filled bar or a focus line                 | 3     | 7.32 (Lc 82)  | 6.39 (Lc -51)  |

<!-- palette:ink:end -->

### Ink recipes

- `ink.ts`: `inkWash` (a density field from the shape's signed distance: a crisp, smooth dry edge; a dark band a few pixels wide along the edge with a lighter body, by `wetEdge`; on damp paper, by `bleed`, a pale bloom past the edge in lobes that run with the fibers and dry to a soft tide line, the backrun or cauliflower of wet-into-wet; pooling; and granulation, fine grains that gather in clumps and along the hollows between fibers, most in pale and pooled passages), `drawWash`, `washImage`, `inkTransmit` and `inkStyle` (Beer-Lambert filtering on light stock, opaque coverage on dark), and `drawBristles` with `pressAndLift` (a dry-brush stroke drawn hair by hair, after Strassmann's "Hairy Brushes", SIGGRAPH 1986).
- `ink-glsl.ts`: `inkGlsl` (`sbInkWash`, `sbInkOver`), the same wash from a signed distance.

The tests in `shared/test/materials/ink.browser.test.ts` hold the recipe to this: the band stays dark 1 to 5 pixels in from the edge, a bloom is darker just inside where it stopped than halfway out, pigment around a bloom changes slowly from one degree to the next (hairs would flicker), grains correlate over 4 pixels and more along the fibers than across, and pooled passages granulate more than thin ones.

## Glass and light

Glass is invisible, so it reads through what it does to light. Reeded or fluted glass breaks the scene behind it into vertical bands: each rib is a small lens that shows a mirrored, stretched sliver of the scene, sharp inside the rib and jumping at the joints, with a bright shoulder toward the light and a dark crease where ribs meet. A reading glass magnifies, more toward its rim. Glass casts a lighter shadow than a solid object, and the shadow holds the light it has gathered: a bright spot under a lens, a net of caustic lines under rippled glass or water. Every shadow softens with distance from what casts it, because the penumbra widens in step with the gap, so the bars of a blind are sharp near the window and a soft wash far from it. Under water the same ripples that gather the light also bend the view of the floor, so tile grout and sand grain wobble with the lines.

What we look at: reeded glass in cabinet doors and partitions; glass block in Pierre Chareau's Maison de Verre; sunlight through a glass of water on a table; the floor of a swimming pool; blinds on a wall late in the afternoon.

Shortcuts that do not read as glass:

- A Gaussian blur behind a translucent panel. That is a frosted window in an interface, not glass; reeded glass keeps detail and frosted glass scatters it in fine grain.
- A white gradient across a shape for a sheen.
- Shadows with one blur, near or far.
- Caustics as a noise texture, or as blobs. Caustic lines are folds, where bent rays cross and crowd together: thin, bright and sharp on one side, joined into an irregular net with brighter knots where they cross, over a floor that is still lit between them. Water carries waves of many lengths, so some lines are bright and many are faint, and the net re-forms as the surface moves instead of sliding. Drawing the focusing at the start of each ray instead of where it lands gives closed blobs, not lines.
- A patch of sun painted in the light color over a pale wall without darkening the wall around it. Sun is several times brighter than the shade, so the shade has to read as shade.

### Glass and light palette

The light theme is a plaster wall and tabletop in daylight, with a cool shadow, a warm sunlight color, and sea glass green and amber glass as accents. The dark theme is a room at night under a warm lamp: dark walls, near-black shadows, and the light color turned to the lamp's amber.

<!-- palette:glass:start -->

| Token                 | Light       | Dark        | Use                                                      |
| --------------------- | ----------- | ----------- | -------------------------------------------------------- |
| `--sb-glass-ground`   | `#eae7e1`   | `#191b1e`   | A plaster wall in daylight, or a room at dusk.           |
| `--sb-glass-surface`  | `#f6f4f0`   | `#23262a`   | A panel, card or tabletop.                               |
| `--sb-glass-ink`      | `#23252a`   | `#e9e6e0`   | Text.                                                    |
| `--sb-glass-line`     | `#7a7e85`   | `#7d848d`   | Boundaries and the edge of a pane.                       |
| `--sb-glass-shadow`   | `#27303d4d` | `#000000a6` | Cast shadows: cool in daylight, near black at dusk.      |
| `--sb-glass-light`    | `#fff3d9`   | `#f0c98c`   | Light that falls on a surface: sunlight, or a warm lamp. |
| `--sb-glass-accent-1` | `#557f80`   | `#79a3a1`   | Sea glass green.                                         |
| `--sb-glass-accent-2` | `#a8742f`   | `#c6955a`   | Amber glass.                                             |

Contrast, computed by `npm run materials` (WCAG 2 ratio, with the APCA Lc in brackets):

| Pair                      | Use                                          | Needs | Light         | Dark           |
| ------------------------- | -------------------------------------------- | ----- | ------------- | -------------- |
| ink on surface            | Text on a surface                            | 4.5   | 13.96 (Lc 96) | 12.20 (Lc -89) |
| ink on ground             | Text on the ground                           | 4.5   | 12.42 (Lc 88) | 13.86 (Lc -90) |
| line on surface           | Component boundaries and rules on a surface  | 3     | 3.71 (Lc 62)  | 4.02 (Lc -33)  |
| line on ground            | Component boundaries and rules on the ground | 3     | 3.30 (Lc 54)  | 4.57 (Lc -35)  |
| focus (shared) on surface | Focus ring on a surface                      | 3     | 5.86 (Lc 75)  | 7.80 (Lc -62)  |
| focus (shared) on ground  | Focus ring on the ground                     | 3     | 5.22 (Lc 68)  | 8.86 (Lc -64)  |
| accent-1 on surface       | An on state, such as a dimmer                | 3     | 4.04 (Lc 64)  | 5.47 (Lc -45)  |

Other tokens in the stylesheet:

| Token                    | Use                                                       |
| ------------------------ | --------------------------------------------------------- |
| `--sb-glass-shadow-near` | A pane 12 px from the wall in window light: crisp         |
| `--sb-glass-shadow-far`  | A pane 48 px from the wall in window light: soft and pale |

<!-- palette:glass:end -->

### Glass and light recipes

- `glass.ts`: `ribSource`, `ribShade` and `drawFluted` (reeded glass, one device column at a time, with rib shading); `lensSource` and `drawLens` (a magnifier with pincushion toward the rim); `stripeCoverage` (light through slats, exactly box filtered over the penumbra); `sunlit` (a surface in a share of direct light: in daylight the shade is the surface darkened, so a patch of sun stands out even on a pale wall, and light gathered past full strength rolls off toward white); `surfaceWaves`, `waveSlope`, `wavesUniform` and `causticField` (a spectrum of waves of equal steepness, and caustics by casting rays through the rippled surface and counting where they land, softened by the width of the sun's disc).
- `glass-glsl.ts`: `glassGlsl` (`sbRibSource`, `sbRibShade`, `sbLensSource`, `sbStripes`, `sbSunlit`), `wavesGlsl` (`sbWaveSlope`), and `causticVertex` with `causticFragment`, which cast the same rays on the GPU: a grid of triangles over the surface, built from `gl_VertexID`, lands on the floor and each triangle spreads the light it caught over the area it lands on, added into a half-float target, as Evan Wallace's WebGL Water does. Folds become lines and crossing folds add into knots.
- `shadow.ts`: the shadow model shared with paper, with `WINDOW_LIGHT` for glass.
