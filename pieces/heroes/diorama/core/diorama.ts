import { noiseSeed } from '../../../../shared/materials/noise';
import {
  cutEdgeColor,
  drawCutFace,
  drawTearFringe,
  fillPaper,
  paperTextureSteps,
  roughEdge,
  tearCoreColor,
} from '../../../../shared/materials/paper';
import { castShadow, drawShadow, type Light } from '../../../../shared/materials/shadow';
import { isDarkGround, type Rgba, readColors } from '../../../../shared/runtime/color';
import { createLoop, type Frame } from '../../../../shared/runtime/loop';
import { prefersReducedMotion } from '../../../../shared/runtime/media';
import {
  claimRoot,
  type OptionsInput,
  type PieceInstance,
  withDefaults,
} from '../../../../shared/runtime/options';
import { trackPointer } from '../../../../shared/runtime/pointer';
import { createRandom, type Random } from '../../../../shared/runtime/random';
import {
  observeSize,
  onPixelRatioChange,
  pixelRatio,
  type Size,
} from '../../../../shared/runtime/resize';
import { observeViewProgress, supportsScrollTimeline } from '../../../../shared/runtime/scroll';
import { runInSlices } from '../../../../shared/runtime/slices';
import { createSpring } from '../../../../shared/runtime/spring';
import { onThemeChange } from '../../../../shared/runtime/theme';

export interface DioramaOptions {
  /** Seed for every random choice: the same seed always cuts the same scene. */
  seed: number;
  /** A fixed time in seconds. When set, the piece draws that frame and does not animate. */
  time: number | undefined;
  paused: boolean;
  speed: number;
  intensity: number;
}

export const defaults: DioramaOptions = {
  seed: 1,
  time: undefined,
  paused: false,
  speed: 1,
  intensity: 0.6,
};

const ROLES = [
  'sky',
  'far',
  'sea',
  'cliff',
  'grass',
  'surf',
  'front',
  'house',
  'lamp',
  'shadow',
] as const;
type Role = (typeof ROLES)[number];
const COLORS = ROLES.map((role) => `var(--sb-diorama-${role})`);

/*
 * A low lamp in front of the box and to the inline end: each sheet throws its shadow up and away
 * onto the sheet behind, where it shows as a dark band above the front sheet's edge, which is how
 * layered paper scenes are lit and photographed.
 */
const LIGHT: Light = { direction: -2.1, elevation: 50, size: 30 };

/** Distance of each sheet from the back board, in CSS pixels at a 900 px tall box. */
const DEPTH = [5, 18, 32, 50, 72];
/**
 * How far each sheet slides as the viewpoint moves, the back board being still. The far sheet
 * barely moves, so it is drawn on the board's canvas and does not move at all.
 */
const SLIDE = [0, 0.25, 0.48, 0.72, 1];
/** The most a sheet slides with the pointer, as a share of the width, at full intensity. */
const REACH = 0.035;
/** How far the front sheet rises as the hero scrolls through the view, as a share of its height. */
const LIFT = 0.16;
/** CSS pixels per shadow pixel: shadows are soft, so they are drawn at half resolution or less. */
const SHADOW_SCALE = 0.5;
/**
 * The most device pixels per CSS pixel for each canvas. The board and far sheet barely move and
 * sit behind everything, and the sea is a broad flat sheet, so they need less detail than the
 * cliff and the sheets in front.
 */
const RATIO_CAP = [1.25, 1.5, 2, 2, 2];

interface Part {
  path: Path2D;
  color: Rgba;
  /** The points of a torn edge, which shows a pale fringe of fiber. */
  torn?: Array<[number, number]>;
  /**
   * For a piece laid over the sheet on spacers rather than glued flat, its height above the
   * sheet in CSS pixels at a 900 px tall box, which sets the shadow it casts.
   */
  gap?: number;
}

interface Sheet extends Part {
  /** The top of the sheet's shape, in CSS pixels from the top of the box. */
  top: number;
  /** Pieces of other stock laid onto the sheet. */
  inlays: Part[];
}

interface Hump {
  center: number;
  width: number;
  height: number;
  /** Above 1 narrows the top into a peak; below 1 flattens it. */
  peak: number;
}

function crest(x: number, base: number, humps: readonly Hump[]): number {
  let y = base;
  for (const hump of humps) {
    const t = (x - hump.center) / hump.width;
    if (t <= -1 || t >= 1) continue;
    y -= hump.height * ((1 + Math.cos(Math.PI * t)) / 2) ** hump.peak;
  }
  return y;
}

/** Points along a line through the box, `width / 200` of them, plus the margins. */
function trace(
  width: number,
  margin: number,
  line: (x: number) => number,
): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  const step = Math.max(2, width / 200);
  for (let x = -margin; x < width + margin + step; x += step) points.push([x, line(x)]);
  return points;
}

/** A closed path through points, then down to `bottom` at each end when it is given. */
function shape(points: ReadonlyArray<readonly [number, number]>, bottom?: number): Path2D {
  const path = new Path2D();
  const first = points[0] ?? [0, 0];
  const last = points[points.length - 1] ?? first;
  if (bottom !== undefined) path.moveTo(first[0], bottom);
  for (const [x, y] of points) path.lineTo(x, y);
  if (bottom !== undefined) path.lineTo(last[0], bottom);
  path.closePath();
  return path;
}

const topOf = (points: ReadonlyArray<readonly [number, number]>) =>
  Math.min(...points.map(([, y]) => y));

/** A band between two lines, from `from` to `to`. */
function band(
  from: number,
  to: number,
  upper: (x: number) => number,
  lower: (x: number) => number,
): Path2D {
  const step = Math.max(2, (to - from) / 120);
  const points: Array<[number, number]> = [];
  for (let x = from; x <= to; x += step) points.push([x, upper(x)]);
  for (let x = to; x >= from; x -= step) points.push([x, lower(x)]);
  return shape(points);
}

type Palette = Record<Role, Rgba>;

const mix = (a: Rgba, b: Rgba, t: number): Rgba => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
  1,
];

/**
 * A cliffed coast: a far headland on the horizon, the sea, a cliff built up from torn beds and
 * buttresses with an arched stack off its face and one cottage on its top, a band of surf torn
 * along its top so its pale core shows as foam, and a grass bank in front. A tall box gets its
 * own layout rather than a crop.
 */
function coast(size: Size, random: Random, colors: Palette, bottom: number): Sheet[] {
  const { width: w, height: h } = size;
  const tall = h > w * 1.1;
  const unit = Math.min(w * 1.3, h);
  const margin = w * REACH + 8;
  const horizon = h * (tall ? 0.52 : 0.6);

  // The coast goes on beyond the cliff as a paler headland that ends in a face of its own.
  const cape = w * (tall ? 0.3 : random.range(0.36, 0.42));
  const far = trace(w, margin, (x) => {
    const t = Math.min(1, Math.max(0, ((tall ? cape - x : x - cape) / unit) * 40));
    return horizon + 3 - unit * (0.035 + 0.012 * Math.sin(x / 61)) * t * t * (3 - 2 * t);
  });

  const sea = new Path2D();
  sea.rect(-margin, horizon, w + margin * 2, bottom - horizon);
  const swell: Part[] = [];
  for (let index = 0; index < 4; index++) {
    const y = horizon + h * (0.025 + 0.05 * index ** 1.3);
    const x = w * random.range(0.04, tall ? 0.3 : 0.4);
    const length = w * random.range(0.08, 0.2) * (1 + index * 0.25);
    const thick = 1.2 + index * 0.7;
    swell.push({
      path: band(
        x,
        x + length,
        (px) => y - thick * Math.sin((Math.PI * (px - x)) / length),
        () => y,
      ),
      color: mix(colors.sea, colors.sky, 0.5),
    });
  }

  // The cliff top rises gently inland, then drops as a face with a ledge or two into the sea.
  const edge = w * (tall ? 0.46 : 0.6);
  const rise = unit * (tall ? 0.21 : 0.16);
  const swells: Hump[] = [
    { center: edge + (w - edge) * 0.62, width: (w - edge) * 0.4, height: -unit * 0.028, peak: 1 },
    { center: w * 1.02, width: (w - edge) * 0.5, height: tall ? 0 : unit * 0.02, peak: 1 },
  ];
  const top = (x: number) =>
    crest(x, horizon - rise + ((w - x) / (w - edge)) * unit * 0.04, swells) -
    unit * 0.004 * Math.sin(x / 37);
  const foot = horizon + h * 0.03;
  /** A cut face from its top corner down into the sea, stepping out at a ledge on the way. */
  const faceFrom = (x: number, y: number): Array<[number, number]> => [
    [x, y],
    [x - unit * 0.005, y + (foot - y) * 0.35],
    [x - unit * 0.001, y + (foot - y) * 0.5],
    [x - unit * 0.014, y + (foot - y) * 0.58],
    [x - unit * 0.02, foot],
    [x - unit * 0.03, bottom],
  ];
  const face = faceFrom(edge, top(edge));
  const cliffLine: Array<[number, number]> = [];
  for (let x = w + margin; x > edge; x -= Math.max(2, w / 200)) cliffLine.push([x, top(x)]);
  const cliff = shape([[w + margin, bottom], ...cliffLine, ...face]);
  // The face turns away from the lamp, so it is a shade darker than the top.
  const shaded = (color: Rgba) => mix(color, colors.shadow, 0.16);
  const strip = (points: Array<[number, number]>, width: number): Path2D =>
    shape([...points, ...points.map(([x, y]): [number, number] => [x + width, y]).reverse()]);
  const cliffInlays: Part[] = [
    { path: strip(face, unit * 0.026), color: shaded(colors.cliff) },
    {
      path: band(
        edge + unit * 0.004,
        w + margin,
        (x) => top(x) - 0.5,
        (x) => top(x) + unit * (0.012 + 0.004 * Math.sin(x / 23)),
      ),
      color: colors.grass,
    },
  ];
  // The lower cliff is two more sheets of rock laid over the first, each torn along its top and
  // standing a little further out, so the face steps down in beds that shadow the bed behind.
  const beds = [
    { depth: 0.36, jut: 0.014, gap: 5, tone: 0.1 },
    { depth: 0.68, jut: 0.032, gap: 9, tone: 0.05 },
  ];
  let lowest = (x: number) => x;
  let lowestFrom = edge;
  for (const [index, bed] of beds.entries()) {
    const color = mix(colors.cliff, colors.shadow, bed.tone);
    const y0 = top(edge) + rise * (bed.depth + random.range(-0.03, 0.03));
    const x0 = edge - unit * bed.jut - (y0 - top(edge)) * 0.04;
    // A gully where the bed has broken away, so the sheet behind shows through.
    const gully = x0 + (w - x0) * random.range(0.3, 0.6);
    const gullyWidth = unit * random.range(0.03, 0.05);
    const line = (x: number) =>
      y0 -
      (x - x0) * (index === 0 ? 0.045 : 0.02) +
      unit * 0.006 * Math.sin(x / 71 + index * 2) +
      rise * 0.09 * Math.max(0, 1 - Math.abs(x - gully) / gullyWidth) ** 1.5;
    const torn = roughEdge(random, [x0, 0], [w + margin, 0], {
      amplitude: 2.6,
      roughness: 0.6,
      step: 3,
    }).map(([x, y]): [number, number] => [x, line(x) + y]);
    const side = faceFrom(x0, line(x0));
    const path = shape([[w + margin, bottom], ...torn.slice().reverse(), ...side]);
    cliff.addPath(path);
    cliffInlays.push(
      { path, color, gap: bed.gap, torn },
      { path: strip(side, unit * 0.022), color: shaded(color) },
    );
    lowest = line;
    lowestFrom = x0;
  }
  // Buttresses stand out of the lowest bed from the water to above its top, nearest of all, so
  // the long face reads as rock in columns as well as in beds. Each is a spur: broad at the foot,
  // leaning back as it rises, with its broken top running down into the bed behind it.
  for (const [index, at] of (tall ? [0.5] : [0.28, 0.66]).entries()) {
    const span = w + margin - lowestFrom;
    const left = lowestFrom + span * (at + random.range(-0.05, 0.05));
    const across = unit * random.range(0.07, 0.1) * (tall ? 1.4 : 1);
    const high = lowest(left) - rise * random.range(0.06, 0.2);
    const crown = roughEdge(
      random,
      [left + across * 0.12, high],
      [left + across * 1.25, lowest(left + across * 1.25) + rise * 0.04],
      { amplitude: 2.6, roughness: 0.62, step: 3 },
    );
    const side: Array<[number, number]> = [
      crown[0] ?? [left, high],
      [left + across * 0.02, high + (foot - high) * 0.3],
      [left - unit * 0.008, high + (foot - high) * 0.62],
      [left - unit * 0.03, foot],
      [left - unit * 0.04, bottom],
    ];
    const path = shape([
      [left + across * 1.25 + unit * 0.05, bottom],
      [left + across * 1.25 + unit * 0.03, foot],
      ...crown.slice().reverse(),
      ...side,
    ]);
    cliff.addPath(path);
    cliffInlays.push(
      { path, color: colors.cliff, gap: 13 + index * 2, torn: crown },
      { path: strip(side, unit * 0.02), color: shaded(colors.cliff) },
    );
  }
  // A stack stands off the face, left behind as the cliff wore back: broad at the waterline,
  // narrowing and leaning as it rises, with a notch where a softer bed wore out, an arch the sea
  // has cut through its foot, and a broken top.
  const stackX = edge - unit * (tall ? 0.13 : 0.11);
  const stackTop = horizon - rise * 0.3;
  const water = h * (tall ? 0.73 : 0.79);
  const standing = water - stackTop;
  const girth = unit * (tall ? 1.5 : 1);
  const at = (x: number, y: number): [number, number] => [
    stackX + girth * x,
    stackTop + standing * y,
  ];
  const crown = roughEdge(random, at(-0.016, 0.04), at(0.014, -0.02), {
    amplitude: 2.2,
    roughness: 0.62,
    step: 2,
  });
  const stackPoints: Array<[number, number]> = [
    [stackX - girth * 0.05, bottom],
    at(-0.046, 0.9),
    at(-0.036, 0.66),
    at(-0.03, 0.5),
    at(-0.018, 0.46),
    at(-0.024, 0.4),
    at(-0.02, 0.2),
    ...crown,
    at(0.02, 0.18),
    at(0.026, 0.42),
    at(0.034, 0.62),
    at(0.046, 0.94),
    [stackX + girth * 0.048, bottom],
    // The arch: up from the water on the landward side of the foot and back down.
    at(0.026, 1.2),
    at(0.024, 0.92),
    at(0.019, 0.84),
    at(0.01, 0.79),
    at(0, 0.8),
    at(-0.008, 0.85),
    at(-0.013, 0.93),
    at(-0.016, 1.2),
  ];
  const stack = shape(stackPoints);
  cliff.addPath(stack);
  const stackSide = stackPoints.slice(1, 7);
  cliffInlays.push({ path: strip(stackSide, girth * 0.012), color: shaded(colors.cliff) });
  // The cottage: whitewashed walls under a dark roof, with one window. At night it is lit.
  const houseX = edge + (w - edge) * (tall ? 0.42 : 0.3);
  const ground = top(houseX);
  const span = unit * (tall ? 0.045 : 0.034);
  const wall = span * 0.52;
  const walls = new Path2D();
  walls.rect(houseX, ground - wall, span, wall + 3);
  const roof = shape([
    [houseX - span * 0.08, ground - wall + 0.5],
    [houseX + span * 0.18, ground - wall - span * 0.34],
    [houseX + span * 0.82, ground - wall - span * 0.34],
    [houseX + span * 1.08, ground - wall + 0.5],
  ]);
  roof.rect(houseX + span * 0.66, ground - wall - span * 0.5, span * 0.1, span * 0.2);
  const pane = new Path2D();
  pane.rect(houseX + span * 0.58, ground - wall * 0.66, span * 0.16, wall * 0.36);
  cliff.addPath(walls);
  cliff.addPath(roof);
  cliffInlays.push(
    { path: walls, color: colors.house },
    { path: roof, color: mix(colors.front, colors.shadow, 0.1) },
    { path: pane, color: colors.lamp },
  );

  // The surf is torn, not cut, along its top: the fringe of pale core reads as broken water.
  const surfY = h * (tall ? 0.73 : 0.79);
  const torn = roughEdge(random, [-margin, surfY], [w + margin, surfY + h * 0.05], {
    amplitude: 7,
    roughness: 0.62,
    step: 3,
  }).map(([x, y]): [number, number] => [
    x,
    y - Math.sin((x / w) * Math.PI * 1.6 + 0.6) * h * 0.018,
  ]);

  const bank = trace(w, margin, (x) =>
    crest(x, h * 1.02, [
      {
        center: w * 0.02,
        width: w * (tall ? 0.9 : 0.5),
        height: unit * (tall ? 0.2 : 0.17),
        peak: 1.1,
      },
      { center: w * 0.62, width: w * 0.2, height: unit * 0.02, peak: 1 },
    ]),
  );

  return [
    { path: shape(far, bottom), top: topOf(far), color: colors.far, inlays: [] },
    { path: sea, top: horizon, color: colors.sea, inlays: swell },
    { path: cliff, top: top(w) - span, color: colors.cliff, inlays: cliffInlays, torn: crown },
    { path: shape(torn, bottom), top: topOf(torn) - 8, color: colors.surf, inlays: [], torn },
    { path: shape(bank, bottom), top: topOf(bank), color: colors.front, inlays: [] },
  ];
}

const CREAM: Rgba = [1, 0.98, 0.94, 1];

export function mount(
  element: HTMLElement,
  input: OptionsInput<DioramaOptions> = {},
): PieceInstance<DioramaOptions> {
  let options = withDefaults(defaults, input);
  const releaseRoot = claimRoot(element, 'sb-diorama');
  const scene = document.createElement('div');
  scene.className = 'sb-diorama__scene';
  scene.setAttribute('aria-hidden', 'true');
  element.prepend(scene);
  let size: Size = { width: element.clientWidth, height: element.clientHeight };
  let colors = readColors(element, COLORS);
  let canvases: HTMLCanvasElement[] = [];
  let slides: number[] = [];
  let built = '';
  let wanted = '';
  let mirror = 1;
  let cancel: (() => void) | undefined;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let texture: { key: string; canvas: HTMLCanvasElement } | undefined;
  const pointer = trackPointer(element);
  // One viewpoint for the whole box: the sheets are fixed in it, so they move as one.
  const view = {
    x: createSpring(0, { stiffness: 38, damping: 13 }),
    y: createSpring(0, { stiffness: 38, damping: 13 }),
  };

  const keyNow = () =>
    `${size.width}x${size.height}@${pixelRatio(2)}/${options.seed}/${colors.join()}`;

  /**
   * Cuts and draws every sheet, with the shadows of the sheets in front of it already on it, a
   * step at a time. A shadow is fixed to the sheet it falls on, so when the viewpoint moves the
   * sheets slide over each other and each shadow stays where the light put it. The new canvases
   * replace the old ones only when all of them are drawn.
   */
  function* build(): Generator<void, HTMLCanvasElement[]> {
    const { width: w, height: h } = size;
    const ratio = pixelRatio(2);
    const named = Object.fromEntries(
      ROLES.map((role, index) => [role, colors[index] ?? [0, 0, 0, 1]]),
    ) as Palette;
    const random = createRandom(options.seed);
    const dark = isDarkGround(named.sky);
    const seed = noiseSeed(random);
    const fibers = random.fork();
    const textureKey = `${options.seed}/${ratio}/${dark}`;
    if (texture?.key !== textureKey) {
      // In steps of three rows: the first rows run before the noise code is optimized, and at a
      // quarter of the CPU's speed a step of the default eight rows is too long for one task.
      const canvas = yield* paperTextureSteps(
        {
          seed,
          random: fibers,
          ratio,
          lightFibers: dark ? 0.7 : 0.35,
          strength: dark ? 0.75 : 1,
        },
        3,
      );
      texture = { key: textureKey, canvas };
    }
    const tile = texture.canvas;
    const bottom = h * (1 + LIFT) + 8;
    const sheets = coast(size, random, named, bottom);
    yield;
    const scale = Math.min(w, h) / 900;
    const depth = [0, ...DEPTH.map((value) => value * Math.max(0.55, scale))];
    const board: Sheet = { path: new Path2D(), top: 0, color: named.sky, inlays: [] };
    board.path.rect(0, 0, w, h);
    const all = [board, ...sheets];
    const fringe = createRandom(`${options.seed}:fringe`);
    /** Shadows cast on `onto` from `gap` pixels above it, drawn small and scaled up. */
    const softShadows = (
      context: CanvasRenderingContext2D,
      onto: Path2D,
      casters: ReadonlyArray<readonly [Path2D, number]>,
      box: { left: number; top: number; width: number; height: number },
    ) => {
      const shadow = document.createElement('canvas');
      shadow.width = Math.ceil(box.width * SHADOW_SCALE);
      shadow.height = Math.ceil(box.height * SHADOW_SCALE);
      const small = shadow.getContext('2d');
      if (!small) return;
      small.setTransform(
        SHADOW_SCALE,
        0,
        0,
        SHADOW_SCALE,
        -box.left * SHADOW_SCALE,
        -box.top * SHADOW_SCALE,
      );
      for (const [path, gap] of casters) {
        drawShadow(small, path, castShadow(gap, LIGHT), named.shadow);
      }
      context.save();
      context.clip(onto);
      context.drawImage(shadow, box.left, box.top, box.width, box.height);
      context.restore();
    };
    const softShadow = (
      context: CanvasRenderingContext2D,
      onto: Path2D,
      path: Path2D,
      gap: number,
      box: { left: number; top: number; width: number; height: number },
    ) => softShadows(context, onto, [[path, gap]], box);
    // The board and the far sheet share one still canvas; each nearer sheet has its own.
    const layers = [[0, 1], [2], [3], [4], [5]];
    const made: HTMLCanvasElement[] = [];
    for (const members of layers) {
      const first = members[0] ?? 0;
      const back = first === 0;
      const slide = SLIDE[first - 1] ?? 0;
      const layerRatio = Math.min(ratio, RATIO_CAP[made.length] ?? 2);
      const margin = back ? 0 : w * REACH * slide + 8;
      const left = -margin;
      const top = back ? 0 : Math.max(-margin, (all[first]?.top ?? 0) - 6);
      const width = w + margin * 2;
      const height = (back ? h : h * (1 + LIFT * slide) + 8) - top;
      const canvas = document.createElement('canvas');
      canvas.className = 'sb-diorama__sheet';
      canvas.width = Math.ceil(width * layerRatio);
      canvas.height = Math.ceil(height * layerRatio);
      canvas.style.left = `${left}px`;
      canvas.style.top = `${top}px`;
      canvas.style.width = `${canvas.width / layerRatio}px`;
      canvas.style.height = `${canvas.height / layerRatio}px`;
      const context = canvas.getContext('2d');
      made.push(canvas);
      if (!context) continue;
      context.setTransform(layerRatio, 0, 0, layerRatio, -left * layerRatio, -top * layerRatio);
      for (const index of members) {
        const sheet = all[index] as Sheet;
        const offset = [index * 97, index * 61] as const;
        const edgeOf = (face: Rgba, amount: number) =>
          dark ? cutEdgeColor(face, named.shadow) : mix(face, CREAM, amount);
        if (index === 0) {
          fillPaper(context, sheet.path, sheet.color, tile, ratio, offset);
        } else {
          if (sheet.torn) {
            drawTearFringe(context, fringe, sheet.torn, tearCoreColor(sheet.color), 3.5);
          }
          drawCutFace(context, sheet.path, {
            face: sheet.color,
            // A cut edge shows the sheet's core: pale on dyed dark board, a lighter tint of the
            // stock on light card.
            edge: edgeOf(sheet.color, 0.16),
            thickness: 1.4,
            texture: tile,
            // The tile is made at the full ratio, whatever the canvas it lands on.
            ratio,
            light: LIGHT,
            offset,
          });
        }
        yield;
        for (const [part, inlay] of sheet.inlays.entries()) {
          if (inlay.gap) {
            // A piece on spacers throws a real shadow, soft enough to draw small and scale up,
            // and only onto the sheet under it.
            softShadow(context, sheet.path, inlay.path, inlay.gap * Math.max(0.55, scale), {
              left,
              top,
              width,
              height,
            });
            yield;
          } else {
            drawShadow(context, inlay.path, castShadow(1.5, LIGHT), named.shadow);
          }
          if (inlay.torn) {
            drawTearFringe(context, fringe, inlay.torn, tearCoreColor(inlay.color), 3);
          }
          drawCutFace(context, inlay.path, {
            face: inlay.color,
            edge: edgeOf(inlay.color, 0.2),
            thickness: 0.8,
            texture: tile,
            ratio,
            light: LIGHT,
            offset: [31 + part * 13, 17 + index * 7],
          });
          if (inlay.gap) yield;
        }
        yield;
        // Each sheet in front throws its shadow here, softer and wider the further away it is.
        // Only the next two count: anything further is hidden behind them. Shadows are soft, so
        // they are drawn small on a scratch canvas and scaled up.
        const casters: Array<[Path2D, number]> = [];
        for (let caster = index + 1; caster <= Math.min(all.length - 1, index + 2); caster++) {
          casters.push([(all[caster] as Sheet).path, (depth[caster] ?? 0) - (depth[index] ?? 0)]);
        }
        softShadows(context, sheet.path, casters, { left, top, width, height });
        yield;
      }
    }
    return made;
  }

  /** How far each sheet rises with the scroll, which the stylesheet's scroll animation reads. */
  function setLift(): void {
    for (const [index, canvas] of canvases.entries()) {
      const lift = size.height * LIFT * (slides[index] ?? 0) * options.intensity;
      canvas.style.setProperty('--sb-diorama-lift', `${lift.toFixed(1)}px`);
    }
  }

  function start(): void {
    clearTimeout(debounce);
    debounce = undefined;
    const key = keyNow();
    if (key === wanted || size.width < 1 || size.height < 1) return;
    wanted = key;
    cancel?.();
    const finish = (made: HTMLCanvasElement[]) => {
      cancel = undefined;
      built = key;
      // The scene turns round with the text, so the cliff stays across from it. This is set here
      // rather than with :dir() in the stylesheet, which some CSS minifiers rewrite.
      mirror = getComputedStyle(element).direction === 'rtl' ? -1 : 1;
      scene.style.scale = mirror < 0 ? '-1 1' : '';
      scene.replaceChildren(...made);
      canvases = made;
      slides = made.map((_, index) => (index === 0 ? 0 : (SLIDE[index] ?? 0)));
      setLift();
      loop.invalidate();
    };
    // Slices of 6 ms rather than 10 leave room for the longest single step, a large sheet's cut
    // face, on a CPU a quarter as fast.
    cancel = runInSlices(build(), finish, 6);
  }

  /** A change of size waits until the resizing stops, then draws once. */
  function resized(): void {
    size = { width: element.clientWidth, height: element.clientHeight };
    if (built === '' && !cancel) {
      start();
      return;
    }
    clearTimeout(debounce);
    debounce = setTimeout(start, 180);
  }

  function draw(frame: Frame): void {
    let tx = 0;
    let ty = 0;
    if (!frame.reducedMotion) {
      // Before a pointer is seen, the viewpoint sways slowly, so a phone still shows depth.
      tx = Math.sin((frame.time * Math.PI * 2) / 13) * 0.6;
      ty = Math.sin((frame.time * Math.PI * 2) / 17 + 0.8) * 0.35;
      const seen = pointer.read();
      if (!frame.still && seen.inside) {
        tx = seen.u * 2 - 1;
        ty = seen.v * 2 - 1;
      }
    }
    view.x.target = tx;
    view.y.target = ty;
    if (frame.still) {
      view.x.snap();
      view.y.snap();
    } else {
      view.x.step(frame.delta);
      view.y.step(frame.delta);
    }
    const reach = size.width * REACH * options.intensity;
    for (const [index, canvas] of canvases.entries()) {
      const slide = slides[index] ?? 0;
      if (slide === 0) continue;
      const x = -view.x.value * reach * slide * mirror;
      const y = -view.y.value * reach * slide * 0.5;
      canvas.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    }
  }

  const loop = createLoop(element, {
    time: options.time,
    paused: options.paused,
    speed: options.speed,
    stillTime: 0,
    render: draw,
    // A frame only moves four canvases, so there is no resolution to lower; a lower quality
    // would only mean drawing all the paper again.
    quality: false,
  });

  const still = () => options.paused || options.time !== undefined;
  scene.toggleAttribute('data-still', still());

  const stops = [
    // The scene fills the padding box, around the text's padding, not the content box.
    observeSize(element, resized),
    onPixelRatioChange(start),
    onThemeChange(() => {
      colors = readColors(element, COLORS);
      start();
    }),
  ];
  // Where the browser cannot tie an animation to the scroll, the lift follows it from here.
  if (!supportsScrollTimeline()) {
    stops.push(
      observeViewProgress(element, (progress) => {
        if (prefersReducedMotion() || still()) return;
        for (const canvas of canvases) {
          const lift = Number.parseFloat(canvas.style.getPropertyValue('--sb-diorama-lift')) || 0;
          canvas.style.translate = `0 ${(lift * (1 - progress * 2)).toFixed(1)}px`;
        }
      }),
    );
  }
  start();

  return {
    update(next) {
      const previous = options;
      options = withDefaults(defaults, next);
      if (options.seed !== previous.seed) start();
      if (options.intensity !== previous.intensity) {
        setLift();
        loop.invalidate();
      }
      scene.toggleAttribute('data-still', still());
      loop.set({ time: options.time, paused: options.paused, speed: options.speed });
    },
    destroy() {
      cancel?.();
      clearTimeout(debounce);
      loop.destroy();
      pointer.destroy();
      for (const stop of stops) stop();
      scene.remove();
      releaseRoot();
    },
  };
}
