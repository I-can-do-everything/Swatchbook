import { crispCoord, crispWidth, type Point } from '../../../../shared/materials/line';
import { holdAnimations, pageAnimations } from '../../../../shared/runtime/animation';
import { onReducedMotionChange, prefersReducedMotion } from '../../../../shared/runtime/media';
import {
  claimRoot,
  type OptionsInput,
  type PieceInstance,
  withDefaults,
} from '../../../../shared/runtime/options';
import { observeSize, onPixelRatioChange } from '../../../../shared/runtime/resize';
import {
  observeViewProgress,
  supportsScrollTimeline,
  viewProgress,
} from '../../../../shared/runtime/scroll';
import { nextFrame } from '../../../../shared/runtime/ticker';

export type ThroughLineSide = 'start' | 'end';

export interface ThroughLineOptions {
  /**
   * Holds the drawing at this point of the scroll, from 0 as the piece enters at the bottom of
   * the viewport to 1 as it leaves at the top. Left unset, the piece follows the page.
   */
  progress: number | undefined;
  /** The side the pen goes down on, beside the first section. Later sections alternate. */
  side: ThroughLineSide;
}

export const defaults: ThroughLineOptions = {
  progress: undefined,
  side: 'end',
};

interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** A stretch of one section where the line keeps one distance `inset` in from its lane. */
interface Run {
  top: number;
  bottom: number;
  inset: number;
  /** The clear space between this run's last block and the next run's first. */
  below: number;
}

interface Piece {
  length: number;
  from: Point;
  to: Point;
  /** SVG path commands that draw this piece from `from`. */
  command: string;
}

const NS = 'http://www.w3.org/2000/svg';
// Elements whose box is content even without text: pictures, rules and controls.
const SOLID = 'img,svg,video,canvas,iframe,picture,hr,input,button,select,textarea,[role="img"]';

/**
 * The blocks of a section, such as its heading, paragraphs and list items, as the boxes their
 * lines of type and their pictures cover, relative to `origin`, in order down the page. Blocks
 * side by side are taken as one. Also returns the section's first line of type.
 */
function readBlocks(section: Element, origin: DOMRect): { blocks: Box[]; first?: Box } {
  const byBlock = new Map<Element, Box>();
  const blockOf = new Map<Element, Element>();
  let first: Box | undefined;
  const add = (owner: Element, rect: DOMRect) => {
    if (rect.width < 1 || rect.height < 1) return;
    const box = {
      top: rect.top - origin.top,
      bottom: rect.bottom - origin.top,
      left: rect.left - origin.left,
      right: rect.right - origin.left,
    };
    if (!first || box.top < first.top) first = box;
    const known = byBlock.get(owner);
    if (!known) byBlock.set(owner, box);
    else {
      known.top = Math.min(known.top, box.top);
      known.bottom = Math.max(known.bottom, box.bottom);
      known.left = Math.min(known.left, box.left);
      known.right = Math.max(known.right, box.right);
    }
  };
  // The nearest ancestor that is laid out as a block, which is where a line of type belongs.
  const block = (start: Element): Element => {
    const known = blockOf.get(start);
    if (known) return known;
    let at = start;
    while (at !== section && getComputedStyle(at).display.startsWith('inline') && at.parentElement)
      at = at.parentElement;
    blockOf.set(start, at);
    return at;
  };
  const range = document.createRange();
  const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim() || !node.parentElement) continue;
    range.selectNodeContents(node);
    const owner = block(node.parentElement);
    for (const rect of range.getClientRects()) add(owner, rect);
  }
  for (const solid of section.querySelectorAll(SOLID)) add(solid, solid.getBoundingClientRect());
  if (section.matches(SOLID)) add(section, section.getBoundingClientRect());
  const blocks: Box[] = [];
  for (const box of [...byBlock.values()].sort((a, b) => a.top - b.top)) {
    const last = blocks.at(-1);
    if (last && box.top < last.bottom - 1) {
      last.bottom = Math.max(last.bottom, box.bottom);
      last.left = Math.min(last.left, box.left);
      last.right = Math.max(last.right, box.right);
    } else blocks.push({ ...box });
  }
  return first ? { blocks, first } : { blocks };
}

/**
 * The runs of one section on one side. Each block allows the line in as far as its near edge,
 * less a clearance. The line changes runs on the boundary between two blocks, so it steps in only
 * where the space between them is wide enough to read as space; otherwise a horizontal stroke
 * beside a line of type would read as an underline. Neighbouring blocks that allow about the same
 * are merged, as is any run too short for its bends and a straight, and blocks too close together
 * to pass between, always toward the lane, so the line never comes closer to the type than a
 * block allows.
 */
function planRuns(
  rows: Box[],
  room: (row: Box) => number,
  step: number,
  bend: number,
  straight: number,
  passage: number,
  top: number,
  bottom: number,
): Run[] {
  const runs: Run[] = rows.map((row, index) => {
    const next = rows[index + 1];
    const previous = rows[index - 1];
    return {
      top: previous ? (previous.bottom + row.top) / 2 : top,
      bottom: next ? (row.bottom + next.top) / 2 : bottom,
      inset: Math.max(0, room(row)),
      below: next ? next.top - row.bottom : Infinity,
    };
  });
  // Each bend reaches its radius into the runs on both sides of the boundary it sits on.
  const needs = (index: number) => {
    let bends = 0;
    for (const other of [runs[index - 1], runs[index + 1]])
      if (other && other.inset !== (runs[index] as Run).inset) bends += 1;
    return bends ? bends * bend + straight : 0;
  };
  for (let merged = true; merged; ) {
    merged = false;
    for (let index = 0; index < runs.length - 1; index += 1) {
      const a = runs[index] as Run;
      const b = runs[index + 1] as Run;
      const short = a.bottom - a.top < needs(index) || b.bottom - b.top < needs(index + 1) ? 1 : 0;
      if (Math.abs(a.inset - b.inset) < step || a.below < passage || short) {
        runs.splice(index, 2, {
          top: a.top,
          bottom: b.bottom,
          inset: Math.min(a.inset, b.inset),
          below: b.below,
        });
        merged = true;
        break;
      }
    }
  }
  return runs;
}

/**
 * Rounds every corner of a path of straight, square-cornered strokes with one radius, as a
 * drafter does with a radius template, and returns the pieces in order with their lengths.
 */
function roundCorners(corners: Point[], radius: number): Piece[] {
  // Repeated points and points in the middle of a straight stretch are not corners.
  const points: Point[] = [];
  for (const point of corners) {
    const a = points.at(-2);
    const b = points.at(-1);
    if (b && Math.hypot(point[0] - b[0], point[1] - b[1]) < 0.01) continue;
    if (
      a &&
      b &&
      Math.abs((b[0] - a[0]) * (point[1] - b[1]) - (b[1] - a[1]) * (point[0] - b[0])) < 0.01
    )
      points.pop();
    points.push(point);
  }
  const pieces: Piece[] = [];
  let at = points[0] as Point;
  const line = (to: Point) => {
    const length = Math.hypot(to[0] - at[0], to[1] - at[1]);
    if (length > 0.01) pieces.push({ length, from: at, to, command: `L${to[0]} ${to[1]}` });
    at = to;
  };
  for (let index = 1; index < points.length; index += 1) {
    const corner = points[index] as Point;
    const next = points[index + 1];
    if (!next) {
      line(corner);
      break;
    }
    const before = Math.hypot(corner[0] - at[0], corner[1] - at[1]);
    const after = Math.hypot(next[0] - corner[0], next[1] - corner[1]);
    const r = Math.min(radius, before, index + 2 < points.length ? after / 2 : after);
    const ux = (corner[0] - at[0]) / (before || 1);
    const uy = (corner[1] - at[1]) / (before || 1);
    const vx = (next[0] - corner[0]) / (after || 1);
    const vy = (next[1] - corner[1]) / (after || 1);
    line([corner[0] - ux * r, corner[1] - uy * r]);
    const end: Point = [corner[0] + vx * r, corner[1] + vy * r];
    if (r > 0.01) {
      const sweep = ux * vy - uy * vx > 0 ? 1 : 0;
      pieces.push({
        length: (Math.PI / 2) * r,
        from: at,
        to: end,
        command: `A${r} ${r} 0 0 ${sweep} ${end[0]} ${end[1]}`,
      });
    }
    at = end;
  }
  return pieces;
}

/**
 * How far along the line the pen is, as a share of its length, for each depth down the piece.
 * The pen follows depth on the long runs. A crossing is drawn while the reader moves through a
 * window around it, from a little before to a little after, so it sweeps across instead of
 * appearing at once.
 */
function depthToShare(pieces: Piece[], height: number): Array<[number, number]> {
  const total = pieces.reduce((sum, piece) => sum + piece.length, 0) || 1;
  const knots: Array<[number, number]> = [];
  const windows: Array<[number, number]> = [];
  let along = 0;
  for (const piece of pieces) {
    if (knots.length === 0) knots.push([piece.from[1], 0]);
    along += piece.length;
    knots.push([piece.to[1], along / total]);
    const across = Math.abs(piece.to[0] - piece.from[0]);
    if (Math.abs(piece.to[1] - piece.from[1]) < 0.5 && across > 0.5) {
      const half = Math.min(160, Math.max(24, across * 0.15));
      windows.push([Math.max(0, piece.from[1] - half), Math.min(height, piece.from[1] + half)]);
    }
  }
  windows.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const window of windows) {
    const last = merged.at(-1);
    if (last && window[0] <= last[1]) last[1] = Math.max(last[1], window[1]);
    else merged.push([...window]);
  }
  // The share where the line first reaches a depth, and where it last is at it.
  const first = (depth: number) => {
    for (let index = 1; index < knots.length; index += 1) {
      const [y1, s1] = knots[index] as [number, number];
      const [y0, s0] = knots[index - 1] as [number, number];
      if (y1 >= depth) return y1 === y0 ? s0 : s0 + ((s1 - s0) * (depth - y0)) / (y1 - y0);
    }
    return 1;
  };
  const last = (depth: number) => {
    for (let index = knots.length - 1; index > 0; index -= 1) {
      const [y0, s0] = knots[index - 1] as [number, number];
      const [y1, s1] = knots[index] as [number, number];
      if (y0 <= depth)
        return y1 === y0 ? s1 : s0 + ((s1 - s0) * (Math.min(depth, y1) - y0)) / (y1 - y0);
    }
    return 0;
  };
  const inside = (depth: number) => merged.some(([a, b]) => depth > a && depth < b);
  const result: Array<[number, number]> = knots.filter(([depth]) => !inside(depth));
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  for (const [a, b] of merged) result.push([a, clamp(first(a))], [b, clamp(last(b))]);
  result.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  // Equal depths keep the larger share, so the curve has one value for each depth.
  return result.filter((knot, index) => (result[index + 1]?.[0] ?? Infinity) > knot[0]);
}

/**
 * The drawing's pace as a CSS `linear()` easing over the piece's view progress. The pen keeps a
 * little below the middle of the viewport, where the reader is, and in the last viewport it
 * catches up so the line is finished when the end of the piece comes into view.
 */
function paceEasing(
  knots: Array<[number, number]>,
  height: number,
  viewport: number,
): { pace: string; done: number } {
  const span = viewport + height;
  const late = height - viewport;
  const pen = (scrolled: number) =>
    scrolled - 0.4 * viewport + 0.4 * Math.min(viewport, Math.max(0, scrolled - late));
  const share = (depth: number) => {
    const [y0 = 0, s0 = 0] = knots[0] ?? [];
    if (depth <= y0) return depth < y0 ? 0 : s0;
    for (let index = 1; index < knots.length; index += 1) {
      const [y1, s1] = knots[index] as [number, number];
      const [ya, sa] = knots[index - 1] as [number, number];
      if (depth <= y1) return sa + ((s1 - sa) * (depth - ya)) / (y1 - ya);
    }
    return 1;
  };
  // The scroll at which the pen is at each depth, on each straight stretch of the pen's motion.
  const stops = new Set<number>([0, span, Math.max(0, late), height]);
  for (const [depth] of knots) {
    for (const scrolled of [depth + 0.4 * viewport, (depth + 0.4 * height) / 1.4, depth])
      if (Math.abs(pen(scrolled) - depth) < 0.01) stops.add(scrolled);
  }
  const points = [...stops]
    .filter((scrolled) => scrolled >= 0 && scrolled <= span)
    .sort((a, b) => a - b)
    .map((scrolled) => [scrolled / span, share(pen(scrolled))] as const);
  const done = points.find(([, value]) => value >= 1)?.[0] ?? 1;
  const pace = points
    .map(([at, value]) => `${value.toFixed(4)} ${(at * 100).toFixed(3)}%`)
    .join(', ');
  return { pace: `linear(${pace})`, done };
}

/**
 * The line is an SVG behind the content, drawn on by a CSS animation on the piece's view
 * timeline where the browser has one. The script measures the content, lays the line around
 * it, and writes the pace of the drawing into the stylesheet as an easing, so the native
 * timeline and the scripted fallback, which holds the same animation at the scroll progress,
 * draw the same picture.
 */
export function mount(
  element: HTMLElement,
  input: OptionsInput<ThroughLineOptions> = {},
): PieceInstance<ThroughLineOptions> {
  let options = withDefaults(defaults, input);
  const releaseRoot = claimRoot(element, 'sb-through-line');
  const art = document.createElementNS(NS, 'svg');
  art.setAttribute('class', 'sb-through-line__art');
  art.setAttribute('aria-hidden', 'true');
  art.setAttribute('focusable', 'false');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('class', 'sb-through-line__path');
  path.setAttribute('pathLength', '1');
  const start = document.createElementNS(NS, 'circle');
  start.setAttribute('class', 'sb-through-line__start');
  const finish = document.createElementNS(NS, 'path');
  finish.setAttribute('class', 'sb-through-line__end');
  art.append(path, start, finish);
  element.prepend(art);

  let scripted = false;
  let progress = 0;
  let stopFollowing: (() => void) | undefined;
  let stopFrame: (() => void) | undefined;
  let column: Element | undefined;

  const hold = (value: number) => {
    progress = Math.min(1, Math.max(0, value));
    holdAnimations(element, progress);
  };

  /** Reads every box first and writes after, so laying out the line costs one layout. */
  function layout(): void {
    stopFrame = undefined;
    // Sections are the piece's children, or the children of the one element wrapping them all,
    // which is then laid out as the column so the gaps between sections are the piece's.
    let host: Element = element;
    for (;;) {
      const only = [...host.children].filter((child) => child !== art);
      if (only.length !== 1 || (only[0] as Element).children.length === 0) break;
      host = only[0] as Element;
    }
    if (host !== column) {
      column?.removeAttribute('data-sb-through-line-column');
      column = host === element ? undefined : host;
      column?.setAttribute('data-sb-through-line-column', '');
    }
    const origin = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const width = element.clientWidth;
    const height = element.clientHeight;
    const viewport = document.documentElement.clientHeight;
    if (width === 0 || height === 0) return;
    const ratio = window.devicePixelRatio || 1;
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const weight = crispWidth(
      Number.parseFloat(style.getPropertyValue('--sb-through-line-weight')) || 2,
      ratio,
    );
    const radius = 1.5 * rem;
    const clear = rem;
    const step = 4 * rem;
    const lanes = [
      Number.parseFloat(style.paddingLeft) / 2,
      width - Number.parseFloat(style.paddingRight) / 2,
    ];
    const sections = [...host.children]
      .filter((child) => child !== art)
      .map((section) => readBlocks(section, origin))
      .filter((section) => section.first);

    // Sides alternate from the one the pen goes down on; `start` and `end` follow the direction.
    const rtl = style.direction === 'rtl';
    const first = (options.side === 'end') !== rtl ? 1 : 0;
    const corners: Point[] = [];
    let tick: Point | undefined;
    const x = (side: number, inset: number) =>
      crispCoord(side ? (lanes[1] as number) - inset : (lanes[0] as number) + inset, weight, ratio);
    const y = (value: number) => crispCoord(value, weight, ratio);
    const rooms = sections.map((_, index) => {
      const side = (first + index) % 2;
      const lane = lanes[side] as number;
      return (row: Box) =>
        Math.min(
          side ? lane - row.right - clear : row.left - clear - lane,
          (lanes[1] as number) - (lanes[0] as number) - 4 * rem,
        );
    });
    // A section's runs reach to the middle of the gaps around it, where the line crosses, so a
    // short heading at the top has room for the line to come in beside it.
    const gaps = sections.map(({ blocks }, index) => {
      const next = sections[index + 1]?.blocks[0];
      const last = blocks.at(-1) as Box;
      return next ? (last.bottom + next.top) / 2 : last.bottom;
    });
    const plans = sections.map(({ blocks }, index) =>
      planRuns(
        blocks,
        rooms[index] as (row: Box) => number,
        step,
        radius,
        2 * rem,
        2.5 * rem,
        index ? (gaps[index - 1] as number) : (blocks[0] as Box).top,
        gaps[index] as number,
      ),
    );
    // On each side, runs that sit about as far in as the side's outermost run are set on one
    // line with it, so the line keeps one edge down the page as a column of type does.
    for (const side of [0, 1]) {
      const own = plans.flatMap((runs, index) => ((first + index) % 2 === side ? runs : []));
      const edge = Math.min(...own.map((run) => run.inset));
      for (const run of own) if (run.inset - edge < step) run.inset = edge;
    }
    sections.forEach(({ blocks: rows, first: line }, index) => {
      const side = (first + index) % 2;
      const room = rooms[index] as (row: Box) => number;
      const runs = plans[index] as Run[];
      const top = rows[0] as Box;
      if (index === 0) {
        // The pen goes down on a dot just past the end of the first line, and a leader takes it
        // out to the run.
        const middle = y(((line as Box).top + (line as Box).bottom) / 2);
        const dot = Math.max(0, room(line as Box));
        (runs[0] as Run).top = middle;
        corners.push([x(side, Math.max(dot, (runs[0] as Run).inset)), middle]);
        corners.push([x(side, (runs[0] as Run).inset), middle]);
      } else {
        // A crossing in the middle of the gap above, from the other lane.
        const above = sections[index - 1]?.blocks.at(-1) as Box;
        const gap = y((above.bottom + top.top) / 2);
        const previous = corners.at(-1) as Point;
        corners.push([previous[0], gap], [x(side, (runs[0] as Run).inset), gap]);
      }
      runs.forEach((run, at) => {
        const next = runs[at + 1];
        if (!next) return;
        // The bend sits on the boundary, in the space between the two blocks.
        const level = y(run.bottom);
        corners.push([x(side, run.inset), level], [x(side, next.inset), level]);
      });
      if (index === sections.length - 1) {
        // The pen comes off with a short stroke in under the last line, ending on a bar.
        const last = runs.at(-1) as Run;
        const bottom = y(Math.min(height - weight, (rows.at(-1) as Box).bottom + clear + radius));
        const inward = Math.min(10 * rem, ((lanes[1] as number) - (lanes[0] as number)) * 0.3);
        const end = x(side, last.inset + inward);
        corners.push([x(side, last.inset), bottom], [end, bottom]);
        tick = [end, bottom];
      }
    });

    const pieces = corners.length > 1 ? roundCorners(corners, radius) : [];
    const begin = corners[0];
    const { pace, done } = paceEasing(depthToShare(pieces, height), height, viewport);

    // Writes only from here on.
    art.setAttribute('viewBox', `0 0 ${width} ${height}`);
    art.style.setProperty('--sb-through-line-stroke', `${weight}px`);
    path.setAttribute(
      'd',
      begin ? `M${begin[0]} ${begin[1]}${pieces.map((piece) => piece.command).join('')}` : '',
    );
    if (begin) {
      start.setAttribute('cx', String(begin[0]));
      start.setAttribute('cy', String(begin[1]));
      start.setAttribute('r', String(Math.max(2.5, weight * 1.6)));
    }
    finish.setAttribute(
      'd',
      tick ? `M${tick[0]} ${tick[1] - 3 * weight - 3}v${6 * weight + 6}` : '',
    );
    element.style.setProperty('--sb-through-line-pace', pace);
    element.style.setProperty(
      '--sb-through-line-finish',
      `linear(0, 0 ${(done * 100).toFixed(3)}%, 1 ${(done * 100).toFixed(3)}%, 1)`,
    );
    if (scripted) hold(options.progress ?? viewProgress(element));
  }

  const schedule = () => {
    stopFrame ??= nextFrame(layout);
  };

  function apply(): void {
    stopFollowing?.();
    stopFollowing = undefined;
    const fixed = options.progress;
    const wasScripted = scripted;
    scripted = fixed !== undefined || !supportsScrollTimeline();
    if (scripted) {
      element.setAttribute('data-sb-scroll', '');
      hold(fixed ?? viewProgress(element));
      // Under reduced motion the line is drawn whole, so there is nothing to follow.
      if (fixed === undefined && !prefersReducedMotion()) {
        stopFollowing = observeViewProgress(element, hold);
      }
    } else {
      element.removeAttribute('data-sb-scroll');
      if (wasScripted) {
        for (const animation of element.getAnimations({ subtree: true })) {
          if (animation.playState === 'paused') animation.play();
        }
      }
    }
    schedule();
  }

  const onStart = () => {
    if (scripted && pageAnimations(element).some((animation) => animation.playState !== 'paused'))
      hold(progress);
  };
  element.addEventListener('animationstart', onStart);
  // The line is laid out again when the piece changes size, its content changes, the window
  // changes height (which changes the pace), the zoom changes or a font arrives.
  const stopSize = observeSize(element, schedule);
  const stopRatio = onPixelRatioChange(schedule);
  const content = new MutationObserver(schedule);
  content.observe(element, { childList: true, subtree: true, characterData: true });
  window.addEventListener('resize', schedule, { passive: true });
  document.fonts?.addEventListener('loadingdone', schedule);
  const stopMotion = onReducedMotionChange(() => apply());
  apply();
  // The first layout is drawn at once, so the line is there in the first frame.
  stopFrame?.();
  layout();

  return {
    update(next) {
      const previous = options;
      options = withDefaults(defaults, next);
      if (options.side !== previous.side) schedule();
      apply();
    },
    destroy() {
      stopFollowing?.();
      stopFrame?.();
      stopFrame = undefined;
      stopMotion();
      stopSize();
      stopRatio();
      content.disconnect();
      window.removeEventListener('resize', schedule);
      document.fonts?.removeEventListener('loadingdone', schedule);
      element.removeEventListener('animationstart', onStart);
      element.removeAttribute('data-sb-scroll');
      column?.removeAttribute('data-sb-through-line-column');
      element.style.removeProperty('--sb-through-line-pace');
      element.style.removeProperty('--sb-through-line-finish');
      art.remove();
      releaseRoot();
    },
  };
}
