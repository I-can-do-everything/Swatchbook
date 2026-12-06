import { noiseSeed } from '../../../../shared/materials/noise';
import {
  cutEdgeColor,
  drawCutFace,
  fillPaper,
  paperTexture,
} from '../../../../shared/materials/paper';
import { castShadow, drawShadow, type Light } from '../../../../shared/materials/shadow';
import { type Rgba, readColors } from '../../../../shared/runtime/color';
import { createLoop, type Frame } from '../../../../shared/runtime/loop';
import {
  claimRoot,
  type OptionsInput,
  type PieceInstance,
  withDefaults,
} from '../../../../shared/runtime/options';
import { trackPointer } from '../../../../shared/runtime/pointer';
import { createRandom, type Random } from '../../../../shared/runtime/random';
import { observeSize, pixelRatio, type Size } from '../../../../shared/runtime/resize';
import { createSpring } from '../../../../shared/runtime/spring';
import { onThemeChange } from '../../../../shared/runtime/theme';

export interface DioramaOptions {
  /** Seed for every random choice: the same seed always cuts the same landscape. */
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

const ROLES = ['sky', 'sun', 'far', 'middle', 'near', 'front', 'shadow'] as const;
const COLORS = ROLES.map((role) => `var(--sb-diorama-${role})`);

/*
 * A low lamp in front of the box and to the inline end, beside the sun: each sheet throws its
 * shadow up and away onto the sheet behind, where it shows as a dark band above the front
 * sheet's crest, which is how layered paper landscapes are lit and photographed.
 */
const LIGHT: Light = { direction: -2.1, elevation: 50, size: 30 };

/** Distance of each sheet from the back board, in CSS pixels at a 900 px tall box. */
const DEPTH = [5, 18, 32, 50, 72];
/** How far each sheet slides as the viewpoint moves, the back board being still. */
const SLIDE = [0.08, 0.22, 0.45, 0.7, 1];
/** The most a sheet slides with the pointer, as a share of the width, at full intensity. */
const REACH = 0.035;
/** How far the front sheet rises as the hero scrolls away, as a share of the scroll. */
const LIFT = 0.3;

interface Sheet {
  path: Path2D;
  /** The top of the sheet's shape, in CSS pixels from the top of the box. */
  top: number;
  color: Rgba;
  /** A strip glued onto the sheet, such as a path, cut from another stock. */
  inlay?: Path2D;
}

interface Hump {
  center: number;
  width: number;
  height: number;
  /** Above 1 narrows the top into a peak; 1 is a rounded hill. */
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

/** A sheet cut along a crest line, from below the box's edges up to the crest. */
function hillPath(
  width: number,
  bottom: number,
  margin: number,
  line: (x: number) => number,
): { path: Path2D; top: number } {
  const path = new Path2D();
  path.moveTo(-margin, bottom);
  let top = bottom;
  const step = Math.max(2, width / 360);
  for (let x = -margin; x <= width + margin + step; x += step) {
    const y = line(x);
    top = Math.min(top, y);
    path.lineTo(x, y);
  }
  path.lineTo(width + margin, bottom);
  path.closePath();
  return { path, top };
}

/**
 * Cuts the landscape for a box: the sun on the back board, a far ridge of soft peaks, broad
 * middle hills, a near hill with a stand of trees, and a low bank in front. Every curve is a
 * sum of a few smooth humps placed by the seed, the way a paper artist cuts with long strokes.
 */
function cut(size: Size, random: Random, colors: Record<(typeof ROLES)[number], Rgba>): Sheet[] {
  const { width: w, height: h } = size;
  // A tall box gets taller hills, so a phone's landscape fills its lower half.
  const unit = Math.min(w * 1.3, h);
  const margin = w * REACH + 8;
  const bottom = h * (1 + LIFT) + 8;
  // A tall box keeps the hills in its lower part, so a headline has the sky to itself.
  const horizon = h * (h > w ? 0.52 : 0.6);
  const sheets: Sheet[] = [];

  const sunX = w * random.range(0.7, 0.8);
  const sunR = unit * random.range(0.075, 0.09);
  const sun = new Path2D();
  sun.arc(sunX, horizon - unit * 0.075, sunR, 0, Math.PI * 2);
  sheets.push({ path: sun, top: horizon - unit * 0.075 - sunR, color: colors.sun });

  const far: Hump[] = [];
  const peaks = Math.max(4, Math.round(w / 260));
  for (let index = 0; index < peaks; index++) {
    far.push({
      center: (w * (index + random.range(0.2, 0.8))) / peaks,
      width: (w / peaks) * random.range(0.8, 1.25),
      height: unit * random.range(0.04, 0.095),
      peak: random.range(1.4, 2.2),
    });
  }
  // A dip under the sun lets it sit low without hiding behind a peak.
  far.push({ center: sunX, width: w * 0.12, height: -unit * 0.035, peak: 1 });
  sheets.push({
    ...hillPath(w, bottom, margin, (x) => crest(x, horizon, far)),
    color: colors.far,
  });

  const middleBase = horizon + unit * 0.08;
  const middle: Hump[] = [0, 1, 2].map((index) => ({
    center: w * (index * 0.45 + random.range(-0.08, 0.12)),
    width: w * random.range(0.3, 0.42),
    height: unit * random.range(0.05, 0.085),
    peak: 1,
  }));
  sheets.push({
    ...hillPath(w, bottom, margin, (x) => crest(x, middleBase, middle)),
    color: colors.middle,
  });

  const nearBase = horizon + unit * 0.19;
  const hillX = w * random.range(0.16, 0.3);
  const near: Hump[] = [
    { center: hillX, width: w * 0.42, height: unit * random.range(0.11, 0.14), peak: 1.15 },
    { center: w * random.range(0.75, 0.95), width: w * 0.3, height: unit * 0.04, peak: 1 },
  ];
  const nearLine = (x: number) => crest(x, nearBase, near);
  const nearSheet = hillPath(w, bottom, margin, nearLine);
  // A stand of cypresses on the shoulder of the near hill, tallest nearest the top. Each is a
  // flame-shaped crown on a short trunk, cut from the same sheet as the hill.
  const trees = random.int(3, 5);
  let x = hillX + w * random.range(0.02, 0.05);
  for (let index = 0; index < trees; index++) {
    const tall = unit * random.range(0.085, 0.12) * (1 - index * 0.08);
    const wide = tall * random.range(0.26, 0.32);
    const foot = nearLine(x) + 3;
    const base = foot - tall * 0.14;
    const tip = foot - tall;
    const half = wide / 2;
    const path = nearSheet.path;
    path.moveTo(x - half * 0.16, foot + 2);
    path.lineTo(x - half * 0.16, base);
    path.bezierCurveTo(
      x - half * 1.25,
      base - tall * 0.08,
      x - half * 1.05,
      tip + tall * 0.45,
      x,
      tip,
    );
    path.bezierCurveTo(
      x + half * 1.05,
      tip + tall * 0.45,
      x + half * 1.25,
      base - tall * 0.08,
      x + half * 0.16,
      base,
    );
    path.lineTo(x + half * 0.16, foot + 2);
    path.closePath();
    nearSheet.top = Math.min(nearSheet.top, tip);
    x += wide * random.range(1.15, 1.7);
  }
  // A footpath winds up the near hill to the trees, wide where it is close and fine at the
  // top, cut from a paler stock and glued onto the hill.
  const endX = hillX - w * 0.01;
  const endY = nearLine(endX) + 2;
  const startX = hillX + w * random.range(0.2, 0.28);
  const controls = [
    [startX, h + 10],
    [startX + w * 0.1, h * 0.84],
    [endX - w * 0.12, endY + unit * 0.1],
    [endX, endY],
  ] as const;
  const left: Array<[number, number]> = [];
  const right: Array<[number, number]> = [];
  for (let step = 0; step <= 48; step++) {
    const t = step / 48;
    const u = 1 - t;
    const weights = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    const slopes = [-3 * u * u, 3 * u * u - 6 * u * t, 6 * u * t - 3 * t * t, 3 * t * t];
    let px = 0;
    let py = 0;
    let dx = 0;
    let dy = 0;
    controls.forEach(([cx, cy], index) => {
      px += cx * (weights[index] ?? 0);
      py += cy * (weights[index] ?? 0);
      dx += cx * (slopes[index] ?? 0);
      dy += cy * (slopes[index] ?? 0);
    });
    const length = Math.hypot(dx, dy) || 1;
    const half = (unit * (0.045 * (1 - t) ** 1.6 + 0.003)) / 2;
    left.push([px - (dy / length) * half, py + (dx / length) * half]);
    right.push([px + (dy / length) * half, py - (dx / length) * half]);
  }
  const inlay = new Path2D();
  for (const [index, [px, py]] of [...left, ...right.reverse()].entries()) {
    if (index === 0) inlay.moveTo(px, py);
    else inlay.lineTo(px, py);
  }
  inlay.closePath();
  sheets.push({ ...nearSheet, color: colors.near, inlay });

  const frontBase = h * 0.97;
  const front: Hump[] = [
    { center: w * random.range(0.82, 0.98), width: w * 0.55, height: unit * 0.17, peak: 1 },
    { center: w * random.range(0.05, 0.25), width: w * 0.3, height: unit * 0.035, peak: 1 },
  ];
  sheets.push({
    ...hillPath(w, bottom, margin, (x) => crest(x, frontBase, front)),
    color: colors.front,
  });
  return sheets;
}

const lightness = ([r, g, b]: Rgba) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

const mix = (a: Rgba, b: Rgba, t: number): Rgba => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
  1,
];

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
  let built = '';
  let mirror = 1;
  const pointer = trackPointer(element);
  // One viewpoint for the whole box: the sheets are fixed in it, so they move as one.
  const view = {
    x: createSpring(0, { stiffness: 38, damping: 13 }),
    y: createSpring(0, { stiffness: 38, damping: 13 }),
  };

  /**
   * Draws every sheet once, on its own canvas, with the shadows of the sheets in front of it
   * already on it. A shadow is fixed to the sheet it falls on, so when the viewpoint moves the
   * sheets slide over each other and each shadow stays where the light put it.
   */
  function build(quality: number): void {
    const ratio = pixelRatio(2) * quality;
    const key = `${size.width}x${size.height}@${ratio}/${options.seed}/${colors.join()}`;
    if (key === built || size.width < 1 || size.height < 1) return;
    built = key;
    // The landscape turns round with the text, so the sun stays across from it. This is set
    // here rather than with :dir() in the stylesheet, which some CSS minifiers rewrite.
    mirror = getComputedStyle(element).direction === 'rtl' ? -1 : 1;
    scene.style.scale = mirror < 0 ? '-1 1' : '';
    const named = Object.fromEntries(
      ROLES.map((role, index) => [role, colors[index] ?? [0, 0, 0, 1]]),
    ) as Record<(typeof ROLES)[number], Rgba>;
    const random = createRandom(options.seed);
    const dark = lightness(named.sky) < 0.3;
    const texture = paperTexture({
      seed: noiseSeed(random),
      random: random.fork(),
      ratio,
      lightFibers: dark ? 0.7 : 0.35,
      strength: dark ? 0.75 : 1,
    });
    const sheets = cut(size, random, named);
    const scale = Math.min(size.width, size.height) / 900;
    const depth = DEPTH.map((value) => value * Math.max(0.55, scale));
    const board: Sheet = {
      path: new Path2D(),
      top: 0,
      color: named.sky,
    };
    board.path.rect(0, 0, size.width, size.height);
    const all = [board, ...sheets];
    for (const canvas of canvases) canvas.remove();
    canvases = all.map((sheet, index) => {
      const z = index === 0 ? 0 : (depth[index - 1] ?? 0);
      const margin = index === 0 ? 0 : size.width * REACH + 8;
      const pad = index === 0 ? 0 : 3;
      const left = -margin;
      const top = Math.max(-margin, sheet.top - pad);
      const width = size.width + margin * 2;
      const height = index === 0 ? size.height : size.height * (1 + LIFT) + 8 - top;
      const canvas = document.createElement('canvas');
      canvas.className = 'sb-diorama__sheet';
      canvas.width = Math.ceil(width * ratio);
      canvas.height = Math.ceil(height * ratio);
      canvas.style.left = `${left}px`;
      canvas.style.top = `${top}px`;
      canvas.style.width = `${canvas.width / ratio}px`;
      canvas.style.height = `${canvas.height / ratio}px`;
      const context = canvas.getContext('2d');
      if (!context) return canvas;
      context.setTransform(ratio, 0, 0, ratio, -left * ratio, -top * ratio);
      const offset = [index * 97, index * 61] as const;
      if (index === 0) {
        fillPaper(context, sheet.path, sheet.color, texture, ratio, offset);
      } else {
        drawCutFace(context, sheet.path, {
          face: sheet.color,
          // A cut edge shows the sheet's core: pale on dyed black board, a lighter tint of the
          // stock on light card.
          edge: dark
            ? cutEdgeColor(sheet.color, named.shadow)
            : mix(sheet.color, [1, 0.98, 0.94, 1], 0.16),
          thickness: 1.4,
          texture,
          ratio,
          light: LIGHT,
          offset,
        });
      }
      if (sheet.inlay) {
        const strip = dark ? mix(named.near, named.sun, 0.2) : mix(named.sky, named.front, 0.35);
        drawShadow(context, sheet.inlay, castShadow(1.5, LIGHT), named.shadow);
        drawCutFace(context, sheet.inlay, {
          face: strip,
          edge: dark ? cutEdgeColor(strip, named.shadow) : mix(strip, [1, 0.98, 0.94, 1], 0.2),
          thickness: 0.8,
          texture,
          ratio,
          light: LIGHT,
          offset: [31, 17],
        });
      }
      // Each sheet in front throws its shadow here, softer and wider the further away it is.
      // Only the next two count: anything further is hidden behind them.
      context.save();
      context.clip(sheet.path);
      for (let caster = index + 1; caster <= Math.min(all.length - 1, index + 2); caster++) {
        const other = all[caster] as Sheet;
        const gap = (depth[caster - 1] ?? 0) - z;
        drawShadow(context, other.path, castShadow(gap, LIGHT), named.shadow);
      }
      context.restore();
      scene.append(canvas);
      return canvas;
    });
  }

  function draw(frame: Frame): void {
    build(frame.quality);
    let tx = 0;
    let ty = 0;
    let lift = 0;
    if (!frame.reducedMotion) {
      // Before a pointer is seen, the viewpoint sways slowly, so a phone still shows depth.
      tx = Math.sin((frame.time * Math.PI * 2) / 13) * 0.6;
      ty = Math.sin((frame.time * Math.PI * 2) / 17 + 0.8) * 0.35;
      const seen = pointer.read();
      if (!frame.still && seen.inside) {
        tx = seen.u * 2 - 1;
        ty = seen.v * 2 - 1;
      }
      if (!frame.still) {
        const box = element.getBoundingClientRect();
        lift = Math.min(size.height * 0.5, Math.max(-size.height, box.top));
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
      if (index === 0) continue;
      const slide = SLIDE[index - 1] ?? 0;
      const x = -view.x.value * reach * slide * mirror;
      const y = -view.y.value * reach * slide * 0.5 + lift * LIFT * options.intensity * slide;
      canvas.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    }
  }

  const loop = createLoop(element, {
    time: options.time,
    paused: options.paused,
    speed: options.speed,
    stillTime: 0,
    render: draw,
  });

  const stops = [
    // The scene fills the padding box, around the text's padding, not the content box.
    observeSize(element, () => {
      size = { width: element.clientWidth, height: element.clientHeight };
      loop.invalidate();
    }),
    onThemeChange(() => {
      colors = readColors(element, COLORS);
      built = '';
      loop.invalidate();
    }),
  ];

  return {
    update(next) {
      const previous = options;
      options = withDefaults(defaults, next);
      if (options.seed !== previous.seed || options.intensity !== previous.intensity) {
        loop.invalidate();
      }
      loop.set({ time: options.time, paused: options.paused, speed: options.speed });
    },
    destroy() {
      loop.destroy();
      pointer.destroy();
      for (const stop of stops) stop();
      scene.remove();
      releaseRoot();
    },
  };
}
