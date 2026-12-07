import { animateDrawOn, drawOn } from '../../../../shared/materials/draw-on';
import { holdAnimations } from '../../../../shared/runtime/animation';
import { onReducedMotionChange, prefersReducedMotion } from '../../../../shared/runtime/media';
import {
  claimRoot,
  type OptionsInput,
  type PieceInstance,
  withDefaults,
} from '../../../../shared/runtime/options';
import { createRandom } from '../../../../shared/runtime/random';
import { observeSize } from '../../../../shared/runtime/resize';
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
  /** The side the pen goes down on, beside the first section. */
  side: ThroughLineSide;
}

export const defaults: ThroughLineOptions = {
  progress: undefined,
  side: 'end',
};

type Point = readonly [number, number];

interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

interface Section {
  blocks: Box[];
  lines: Box[];
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** A point the line passes through; an anchor is where the pen should be as the reader is. */
interface Knot {
  at: Point;
  anchor?: boolean;
}

const NS = 'http://www.w3.org/2000/svg';
// Elements whose box is content even without text: pictures, rules and controls.
const SOLID = 'img,svg,video,canvas,iframe,picture,hr,input,button,select,textarea,[role="img"]';
// The pen moves this far, along the line, between the points the path is written with.
const STEP = 3;
let masks = 0;

/**
 * The blocks of a section, such as its heading, paragraphs and list items, as the boxes their
 * lines of type and their pictures cover, relative to `origin`, in order down the page. Blocks
 * side by side are taken as one. Also returns the lines of type and pictures one by one, so the
 * line can pass through the space at the end of a short line.
 */
function readBlocks(section: Element, origin: DOMRect): { blocks: Box[]; lines: Box[] } {
  const byBlock = new Map<Element, Box>();
  const blockOf = new Map<Element, Element>();
  const lines: Box[] = [];
  const add = (owner: Element, rect: DOMRect) => {
    if (rect.width < 1 || rect.height < 1) return;
    const box = {
      top: rect.top - origin.top,
      bottom: rect.bottom - origin.top,
      left: rect.left - origin.left,
      right: rect.right - origin.left,
    };
    // Fragments of one line of type, side by side, make one line.
    const line = lines.find(
      (other) =>
        Math.min(other.bottom, box.bottom) - Math.max(other.top, box.top) >
        0.5 * (box.bottom - box.top),
    );
    if (line) {
      line.left = Math.min(line.left, box.left);
      line.right = Math.max(line.right, box.right);
      line.top = Math.min(line.top, box.top);
      line.bottom = Math.max(line.bottom, box.bottom);
    } else lines.push({ ...box });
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
  return { blocks, lines: lines.sort((a, b) => a.top - b.top) };
}

/** One axis of a Catmull-Rom curve at `t`, by Barry and Goldman's pyramid of blends. */
function pyramid(
  c0: number,
  c1: number,
  c2: number,
  c3: number,
  t: number,
  t1: number,
  t2: number,
  t3: number,
): number {
  const a1 = c0 + ((c1 - c0) * t) / t1;
  const a2 = c1 + ((c2 - c1) * (t - t1)) / (t2 - t1);
  const a3 = c2 + ((c3 - c2) * (t - t2)) / (t3 - t2);
  const b1 = a1 + ((a2 - a1) * t) / t2;
  const b2 = a2 + ((a3 - a2) * (t - t1)) / (t3 - t1);
  return b1 + ((b2 - b1) * (t - t1)) / (t2 - t1);
}

/**
 * A centripetal Catmull-Rom curve through the knots, sampled every `STEP` pixels along its
 * length, as x and y pairs in one array. Centripetal spacing keeps the curve from looping or
 * overshooting where knots are unevenly spaced, as they are between a long run and a gesture.
 */
function sampleCurve(knots: Point[]): { points: Float64Array; at: number[] } {
  const count = knots.length;
  if (count === 0) return { points: new Float64Array(0), at: [] };
  // The curve, finely and unevenly sampled first.
  const fine: number[] = [(knots[0] as Point)[0], (knots[0] as Point)[1]];
  // Where each knot falls among the fine samples.
  const starts: number[] = [0];
  const knot = (index: number) => knots[Math.min(count - 1, Math.max(0, index))] as Point;
  for (let index = 0; index < count - 1; index += 1) {
    const p0 = knot(index - 1);
    const p1 = knot(index);
    const p2 = knot(index + 1);
    const p3 = knot(index + 2);
    const t1 = Math.max(1e-3, Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) ** 0.5);
    const t2 = t1 + Math.max(1e-3, Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) ** 0.5);
    const t3 = t2 + Math.max(1e-3, Math.hypot(p3[0] - p2[0], p3[1] - p2[1]) ** 0.5);
    const chord = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(2, Math.ceil(chord / STEP));
    for (let step = 1; step <= steps; step += 1) {
      const t = t1 + ((t2 - t1) * step) / steps;
      fine.push(pyramid(p0[0], p1[0], p2[0], p3[0], t, t1, t2, t3));
      fine.push(pyramid(p0[1], p1[1], p2[1], p3[1], t, t1, t2, t3));
    }
    starts.push(fine.length / 2 - 1);
  }
  // Then evenly spaced along the length, so widths and shares can be read per point.
  const even: number[] = [fine[0] as number, fine[1] as number];
  const lengths = new Float64Array(fine.length / 2);
  let carry = 0;
  for (let index = 2; index < fine.length; index += 2) {
    const ax = fine[index - 2] as number;
    const ay = fine[index - 1] as number;
    const dx = (fine[index] as number) - ax;
    const dy = (fine[index + 1] as number) - ay;
    const length = Math.hypot(dx, dy);
    lengths[index / 2] = (lengths[index / 2 - 1] as number) + length;
    let along = STEP - carry;
    for (; along <= length; along += STEP)
      even.push(ax + (dx * along) / length, ay + (dy * along) / length);
    carry = length - (along - STEP);
  }
  const lastX = fine[fine.length - 2] as number;
  const lastY = fine[fine.length - 1] as number;
  if (
    Math.hypot(
      lastX - (even[even.length - 2] as number),
      lastY - (even[even.length - 1] as number),
    ) > 0.1
  )
    even.push(lastX, lastY);
  const total = even.length / 2 - 1;
  return {
    points: Float64Array.from(even),
    at: starts.map((start) => Math.min(total, Math.round((lengths[start] as number) / STEP))),
  };
}

/**
 * Pushes any point that comes within `clear` beside or `lift` above or below a line of type out
 * to the nearest edge of that clearance, so the line never runs into the text whatever the
 * curve does.
 */
function keepClear(points: Float64Array, boxes: Box[], clear: number, lift: number): number {
  let moved = 0;
  // The boxes by bands of height, so each point is checked only against the lines near it.
  const band = 32;
  const bands = new Map<number, Box[]>();
  for (const box of boxes)
    for (
      let at = Math.floor((box.top - lift) / band);
      at <= Math.floor((box.bottom + lift) / band);
      at += 1
    ) {
      const list = bands.get(at);
      if (list) list.push(box);
      else bands.set(at, [box]);
    }
  for (let index = 0; index < points.length; index += 2) {
    let x = points[index] as number;
    let y = points[index + 1] as number;
    const near = bands.get(Math.floor(y / band));
    if (!near) continue;
    for (let at = 0; at < near.length; at += 1) {
      const box = near[at] as Box;
      const left = box.left - clear;
      const right = box.right + clear;
      const top = box.top - lift;
      const bottom = box.bottom + lift;
      if (x <= left || x >= right || y <= top || y >= bottom) continue;
      const toLeft = x - left;
      const toRight = right - x;
      const toTop = y - top;
      const toBottom = bottom - y;
      const least = Math.min(toLeft, toRight, toTop, toBottom);
      if (least === toLeft) x = left;
      else if (least === toRight) x = right;
      else if (least === toTop) y = top;
      else y = bottom;
      moved += 1;
    }
    points[index] = x;
    points[index + 1] = y;
  }
  return moved;
}

/** Evens out small bends, such as those `keepClear` makes, keeping the ends where they are. */
function smooth(points: Float64Array, passes: number): void {
  const copy = new Float64Array(points.length);
  for (let pass = 0; pass < passes; pass += 1) {
    copy.set(points);
    for (let index = 2; index < points.length - 2; index += 1)
      points[index] =
        ((copy[index - 2] as number) + 2 * (copy[index] as number) + (copy[index + 2] as number)) /
        4;
  }
}

/**
 * How far along the line the pen is, as a share of its length, for each depth down the piece.
 * At the anchors (indices of points) the pen is level with the reader. Between them the
 * reader's depth is shared out by the pen's effort: going down costs its distance, and going
 * across or around a gesture costs a part of it too, so a crossing or a loop is drawn over a
 * stretch of the scroll instead of all at once, and the pen slows in them as a hand does.
 */
function depthToShare(points: Float64Array, anchors: number[]): Array<[number, number]> {
  const count = points.length / 2;
  const effort = new Float64Array(count);
  for (let index = 1; index < count; index += 1) {
    const dx = (points[2 * index] as number) - (points[2 * index - 2] as number);
    const dy = (points[2 * index + 1] as number) - (points[2 * index - 1] as number);
    effort[index] =
      (effort[index - 1] as number) + Math.max(0, dy) + 0.4 * Math.abs(dx) + 0.3 * Math.max(0, -dy);
  }
  const last = count - 1;
  const marks = [...new Set([0, ...anchors, last])].sort((a, b) => a - b);
  const result: Array<[number, number]> = [];
  for (let m = 0; m < marks.length - 1; m += 1) {
    const i0 = marks[m] as number;
    const i1 = marks[m + 1] as number;
    const y0 = points[2 * i0 + 1] as number;
    const y1 = Math.max(y0, points[2 * i1 + 1] as number);
    const e0 = effort[i0] as number;
    const e1 = effort[i1] as number;
    for (let index = i0; index <= i1; index += 1) {
      const depth = y0 + ((y1 - y0) * ((effort[index] as number) - e0)) / (e1 - e0 || 1);
      const share = index / (last || 1);
      const previous = result.at(-1);
      // One share for each depth, rising, and a knot every 20 pixels or so is enough.
      if (previous && depth - previous[0] < 20 && index !== i1) continue;
      if (previous && depth <= previous[0]) previous[1] = Math.max(previous[1], share);
      else result.push([depth, Math.max(share, previous?.[1] ?? 0)]);
    }
  }
  return result;
}

/**
 * The outline of a pen stroke along `points` whose width swells on the way down and thins on
 * the way across and up, as a pointed nib does, with a little more ink where the pen goes down
 * and a taper where it lifts off.
 */
function nibOutline(points: Float64Array, thin: number, thick: number): string {
  const count = points.length / 2;
  const last = count - 1;
  const widths = new Float64Array(count);
  for (let index = 0; index < count; index += 1) {
    const a = 2 * Math.max(0, index - 2);
    const b = 2 * Math.min(last, index + 2);
    const dx = (points[b] as number) - (points[a] as number);
    const dy = (points[b + 1] as number) - (points[a + 1] as number);
    const down = Math.max(0, dy / (Math.sqrt(dx * dx + dy * dy) || 1));
    widths[index] = thin + (thick - thin) * down * down;
  }
  // Smoothed, so the width changes as a hand's pressure does, not at each turn.
  for (let pass = 0; pass < 3; pass += 1)
    for (let index = 1; index < last; index += 1)
      widths[index] =
        ((widths[index - 1] as number) +
          2 * (widths[index] as number) +
          (widths[index + 1] as number)) /
        4;
  const total = last * STEP;
  const left: string[] = [];
  const right: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const from = index * STEP;
    const start = Math.min(1, from / 10);
    const blot = 1 + 0.35 * Math.max(0, 1 - from / 8);
    const lift = Math.min(1, (total - from) / 28);
    const half =
      ((widths[index] as number) * blot * (0.25 + 0.75 * Math.sqrt(lift)) * (0.7 + 0.3 * start)) /
      2;
    const a = 2 * Math.max(0, index - 1);
    const b = 2 * Math.min(last, index + 1);
    const dx = (points[b] as number) - (points[a] as number);
    const dy = (points[b + 1] as number) - (points[a + 1] as number);
    const length = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = (-dy / length) * half;
    const ny = (dx / length) * half;
    const x = points[2 * index] as number;
    const y = points[2 * index + 1] as number;
    left.push(`${(x + nx).toFixed(1)} ${(y + ny).toFixed(1)}`);
    right.push(`${(x - nx).toFixed(1)} ${(y - ny).toFixed(1)}`);
  }
  return `M${left.join('L')}L${right.reverse().join('L')}Z`;
}

function polyline(points: Float64Array): string {
  const parts: string[] = [];
  for (let index = 0; index < points.length; index += 2)
    parts.push(
      `${(points[index] as number).toFixed(1)} ${(points[index + 1] as number).toFixed(1)}`,
    );
  return parts.length ? `M${parts.join('L')}` : '';
}

/**
 * The drawing's pace as a CSS `linear()` easing over the piece's view progress. The pen keeps a
 * little below the middle of the viewport, where the reader is, and in the last viewport it
 * catches up so the line is finished when the end of the piece comes into view.
 */
function paceEasing(knots: Array<[number, number]>, height: number, viewport: number): string {
  const span = viewport + height;
  const late = height - viewport;
  const pen = (scrolled: number) =>
    scrolled - 0.4 * viewport + 0.4 * Math.min(viewport, Math.max(0, scrolled - late));
  // The scroll at which the pen is at each depth, on each straight stretch of the pen's motion.
  const stops = [0, span, Math.max(0, late), height];
  for (const knot of knots) {
    const depth = knot[0];
    for (const scrolled of [depth + 0.4 * viewport, (depth + 0.4 * height) / 1.4, depth])
      if (Math.abs(pen(scrolled) - depth) < 0.01) stops.push(scrolled);
  }
  stops.sort((a, b) => a - b);
  // The pen only goes down as the page scrolls, so one walk along the knots finds every share.
  const parts: string[] = [];
  let at = 0;
  let previous = -1;
  for (const scrolled of stops) {
    if (scrolled < 0 || scrolled > span || scrolled === previous) continue;
    previous = scrolled;
    const depth = pen(scrolled);
    while (at < knots.length && (knots[at] as [number, number])[0] < depth) at += 1;
    let value = 1;
    if (at === 0) value = depth < (knots[0]?.[0] ?? 0) ? 0 : (knots[0]?.[1] ?? 0);
    else if (at < knots.length) {
      const [ya, sa] = knots[at - 1] as [number, number];
      const [yb, sb] = knots[at] as [number, number];
      value = sa + ((sb - sa) * (depth - ya)) / (yb - ya || 1);
    }
    parts.push(`${value.toFixed(4)} ${((scrolled / span) * 100).toFixed(3)}%`);
  }
  return `linear(${parts.join(', ')})`;
}

/**
 * The line is an SVG behind the content. The script measures the type, lays one pen line
 * around it in the margins and the gaps between sections, and draws it on with the shared
 * draw-on animation, on the piece's view timeline where the browser has one, or held at the
 * scroll progress by the script where it has not, with the same pace in both.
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
  // The stroke is a filled outline, so its width can change along it, uncovered by a mask whose
  // own stroke follows the middle of the line and is drawn on.
  masks += 1;
  const mask = document.createElementNS(NS, 'mask');
  mask.id = `sb-through-line-${masks}`;
  mask.setAttribute('maskUnits', 'userSpaceOnUse');
  const pen = document.createElementNS(NS, 'path');
  pen.setAttribute('class', 'sb-through-line__reveal');
  mask.append(pen);
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('class', 'sb-through-line__ink');
  path.setAttribute('mask', `url(#${mask.id})`);
  art.append(mask);
  art.append(path);
  element.prepend(art);

  let scripted = false;
  let progress = 0;
  let pace = 'linear';
  let animation: Animation | undefined;
  let stopFollowing: (() => void) | undefined;
  let stopFrame: (() => void) | undefined;

  const hold = (value: number) => {
    progress = Math.min(1, Math.max(0, value));
    holdAnimations(element, progress);
  };

  /** Reads every box first and writes after, so laying out the line costs one layout. */
  function layout(): void {
    stopFrame = undefined;
    // Sections are the piece's children, or the children of the one element wrapping them all.
    let host: Element = element;
    for (;;) {
      const only = [...host.children].filter((child) => child !== art);
      if (only.length !== 1 || (only[0] as Element).children.length === 0) break;
      host = only[0] as Element;
    }
    const origin = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const width = element.clientWidth;
    const height = element.clientHeight;
    const viewport = document.documentElement.clientHeight;
    if (width === 0 || height === 0) return;
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const weight = Number.parseFloat(style.getPropertyValue('--sb-through-line-weight')) || 2;
    const sections: Section[] = [];
    for (const child of host.children) {
      if (child === art) continue;
      const { blocks, lines } = readBlocks(child, origin);
      if (blocks.length === 0 || lines.length === 0) continue;
      sections.push({
        blocks,
        lines,
        top: (blocks[0] as Box).top,
        bottom: (blocks.at(-1) as Box).bottom,
        left: Math.min(...blocks.map((box) => box.left)),
        right: Math.max(...blocks.map((box) => box.right)),
      });
    }

    const rtl = style.direction === 'rtl';
    if (sections.length === 0) {
      path.setAttribute('d', '');
      pen.setAttribute('d', '');
      return;
    }
    // The clearance between the middle of the line and the nearest type.
    const clear = 0.75 * rem + weight;
    // Above and below a line of type less is needed: its box already holds some leading.
    const lift = 0.4 * rem + weight;
    const random = createRandom(7);
    // How far, as a share of the margin, the line wanders out from the type.
    const wander: [number, number] = [0.35, 1];
    // Side 1 is the right. A section's margin on a side is the room between its type and the edge.
    const margin = (section: Section, side: number) =>
      side ? width - section.right : section.left;
    const near = (section: Section, side: number) =>
      Math.max(clear, Math.min(margin(section, side) * 0.42, 2.5 * rem));
    const far = (section: Section, side: number) =>
      Math.max(
        near(section, side),
        Math.min(
          margin(section, side) - Math.max(0.5 * rem, margin(section, side) * 0.28),
          near(section, side) + 7 * rem,
        ),
      );
    // A point `share` of the way from the near edge of the margin to the far edge.
    const out = (section: Section, side: number, share: number) => {
      const distance = near(section, side) + (far(section, side) - near(section, side)) * share;
      return side ? section.right + distance : section.left - distance;
    };
    const usable = (section: Section, side: number) => margin(section, side) >= 2 * clear;

    // The line changes sides at most once a screenful, in the gap nearest the middle of what is
    // left, so it never crosses above and below one stretch of text and box it in. A gap must be
    // deep enough to pass through clear of the type.
    const first = (options.side === 'end') !== rtl ? 1 : 0;
    const crossAt = new Set<number>();
    const end = (sections.at(-1) as Section).bottom;
    for (
      let from = (sections[0] as Section | undefined)?.top ?? 0, gaps = 0;
      gaps < sections.length;
      gaps += 1
    ) {
      const target = Math.min(from + Math.max(0.9 * viewport, 0.4 * height), (from + end) / 2);
      let best = -1;
      sections.forEach((section, index) => {
        const above = sections[index - 1];
        if (!above || section.top - above.bottom < 2 * lift + 0.75 * rem) return;
        const y = (above.bottom + section.top) / 2;
        if (y - from < Math.min(0.9 * viewport, 0.3 * height) || end - y < 0.2 * height) return;
        const bestY =
          best < 0
            ? Infinity
            : ((sections[best - 1] as Section).bottom + (sections[best] as Section).top) / 2;
        if (Math.abs(y - target) < Math.abs(bestY - target)) best = index;
      });
      if (best < 0) break;
      crossAt.add(best);
      from = ((sections[best - 1] as Section).bottom + (sections[best] as Section).top) / 2;
    }
    const sides: number[] = [];
    sections.forEach((section, index) => {
      let side = index === 0 ? first : (sides[index - 1] as number);
      if (crossAt.has(index)) side = 1 - side;
      // A side with no room beside this section is left for the other.
      if (!usable(section, side) && usable(section, 1 - side)) side = 1 - side;
      sides.push(side);
    });

    const knots: Knot[] = [];
    const push = (x: number, y: number, anchor = false) => {
      knots.push(anchor ? { at: [x, y], anchor } : { at: [x, y] });
    };
    // A small, tall loop the pen throws outward beside a heading, as a hand does in passing.
    const loop = (section: Section, side: number, y: number) => {
      const room = far(section, side) - near(section, side);
      const a = Math.max(2.5, Math.min(room / 2.5, 0.625 * rem));
      const v = 1.75 * rem;
      const b = 1.375 * rem;
      const x0 = out(section, side, 0.05);
      const sign = side ? 1 : -1;
      for (let step = 0; step <= 20; step += 1) {
        const t = step / 20;
        push(
          x0 + sign * a * (1 - Math.cos(2 * Math.PI * t)) + sign * 0.15 * a * t,
          y - v / 2 + v * t + b * Math.sin(2 * Math.PI * t),
        );
      }
    };
    let loops = 0;
    sections.forEach((section, index) => {
      const side = sides[index] as number;
      const sign = side ? 1 : -1;
      const firstLine = section.lines[0] as Box;
      const head = (firstLine.top + firstLine.bottom) / 2;
      const span = section.bottom - section.top;
      const enteredAcross = index > 0 && sides[index - 1] !== side;
      if (index === 0) {
        // The pen goes down just past the end of the first line and sets off out to the margin.
        const x = side ? firstLine.right + clear : firstLine.left - clear;
        push(x, firstLine.bottom - 0.3 * (firstLine.bottom - firstLine.top), true);
        push(x + (out(section, side, 0.1) - x) * 0.55, head - 0.3 * rem);
        push(out(section, side, 0.1), head + 1.2 * rem);
      } else if (!enteredAcross && index < sections.length - 1) {
        // One gesture beside each heading the line passes on the same side: a loop, or a nudge
        // in toward the heading and away again.
        if (loops % 2 === 0 && far(section, side) - near(section, side) >= rem)
          loop(section, side, head);
        else {
          push(out(section, side, 0.35), head - 3 * rem);
          push(out(section, side, 0), head + 0.2 * rem);
          push(out(section, side, 0.4), head + 3 * rem);
        }
        loops += 1;
      }
      // Down the section, drifting out into the margin and back.
      const drifts = Math.max(1, Math.round(span / (16 * rem)));
      const next = sections[index + 1];
      for (let drift = 0; drift < drifts; drift += 1) {
        const y = section.top + (span * (drift + 0.6)) / (drifts + 0.4);
        const lowest = Math.max(...knots.map((knot) => knot.at[1]));
        if (y > head + 2 * rem && y > lowest + 2 * rem && y < section.bottom - (next ? 0 : 3 * rem))
          push(out(section, side, random.range(wander[0], wander[1])), y, true);
      }
      if (!next) {
        // The pen comes in close beside the last line and lifts off with a hook outward and up.
        const x = out(section, side, 0);
        const r = 0.6 * rem;
        push(out(section, side, wander[0] * 0.5), section.bottom - 2.5 * rem);
        push(x, section.bottom - 0.6 * rem, true);
        push(x + sign * 0.3 * r, section.bottom - 0.6 * rem + r * 0.9);
        push(x + sign * r * 1.2, section.bottom - 0.6 * rem + r * 1.1);
        push(x + sign * r * 2, section.bottom - 0.6 * rem + r * 0.2);
        return;
      }
      const nextSide = sides[index + 1] as number;
      if (nextSide === side) return;
      // Across the gap, from this margin into the other, by a curve whose shape and pace
      // differ from one crossing to the next.
      // It sets off from the end of the section's last line and comes in beside the start of
      // the next section's first, so where those lines are short or indented it runs through
      // the space they leave, on a slant, instead of along the gap like a rule.
      const last = section.lines.at(-1) as Box;
      const next1 = next.lines[0] as Box;
      const middle = (section.bottom + next.top) / 2;
      const band = Math.max(0, next.top - section.bottom - 2 * lift);
      const columnLeft = Math.min(section.left, next.left);
      const columnRight = Math.max(section.right, next.right);
      const leave = side ? last.right + clear : last.left - clear;
      const arrive = nextSide ? next1.right + clear : next1.left - clear;
      const from = side ? columnRight : columnLeft;
      const to = side ? columnLeft : columnRight;
      const pocket = 3 * clear;
      if (Math.abs(leave - from) > pocket) {
        push(out(section, side, wander[0]), (last.top + last.bottom) / 2 + 0.1 * rem);
        push(leave, last.bottom + lift + 0.15 * rem);
      } else {
        push(out(section, side, random.range(wander[0], wander[1])), last.top - 1.5 * rem);
        push(from + sign * clear * 0.5, section.bottom + lift + band * 0.2);
      }
      const set = Math.abs(leave - from) > pocket ? leave : from;
      push(set + (to - set) * random.range(0.35, 0.6), middle + band * random.range(0, 0.25), true);
      if (Math.abs(arrive - to) > pocket) push(arrive, next1.top - lift - 0.15 * rem);
      else push(to - sign * clear * 0.5, next.top - lift - band * 0.2);
      push(
        out(next, nextSide, random.range(wander[0], wander[1])),
        next.top + Math.min(next.bottom - next.top, 2.5 * rem),
      );
    });

    const { points, at } = sampleCurve(knots.map((knot) => knot.at));
    // The sampled points the anchors fell on.
    const anchors = knots.flatMap((knot, index) => (knot.anchor ? [at[index] as number] : []));
    // Cleared, smoothed where the clearing bent it, and cleared again.
    const lines = sections.flatMap((section) => section.lines);
    if (keepClear(points, lines, clear - weight, lift) > 0) {
      smooth(points, 6);
      keepClear(points, lines, clear - weight, lift);
    }
    const knotsByDepth = depthToShare(points, anchors);
    pace = paceEasing(knotsByDepth, height, viewport);

    // Writes only from here on.
    art.setAttribute('viewBox', `0 0 ${width} ${height}`);
    path.setAttribute(
      'd',
      points.length > 2 ? nibOutline(points, weight * 0.45, weight * 1.5) : '',
    );
    pen.setAttribute('d', polyline(points));
    pen.style.strokeWidth = `${weight * 2 + 4}px`;
    animation?.effect?.updateTiming({ easing: pace });
    if (scripted) hold(options.progress ?? viewProgress(element));
  }

  const schedule = () => {
    stopFrame ??= nextFrame(layout);
  };

  /** Starts the drawing on the right clock, or shows it whole under reduced motion. */
  function apply(): void {
    stopFollowing?.();
    stopFollowing = undefined;
    animation?.cancel();
    animation = undefined;
    const fixed = options.progress;
    scripted =
      fixed !== undefined || !supportsScrollTimeline() || typeof ViewTimeline !== 'function';
    if (prefersReducedMotion()) {
      drawOn(pen, 1);
      return;
    }
    if (scripted) {
      animation = animateDrawOn(pen, { easing: pace });
      hold(fixed ?? viewProgress(element));
      if (fixed === undefined) stopFollowing = observeViewProgress(element, hold);
    } else {
      animation = animateDrawOn(pen, {
        timeline: new ViewTimeline({ subject: element, axis: 'block' }),
        duration: 'auto',
        easing: pace,
      });
    }
  }

  // The line is laid out again when the piece changes size, its content changes, the window
  // changes height (which changes the pace) or a font arrives.
  const stopSize = observeSize(element, schedule);
  const content = new MutationObserver(schedule);
  content.observe(element, { childList: true, subtree: true, characterData: true });
  window.addEventListener('resize', schedule, { passive: true });
  document.fonts?.addEventListener('loadingdone', schedule);
  const stopMotion = onReducedMotionChange(() => apply());
  // The first layout is drawn at once, so the line is there in the first frame.
  layout();
  apply();

  return {
    update(next) {
      const previous = options;
      options = withDefaults(defaults, next);
      if (options.side !== previous.side) schedule();
      if (options.progress !== previous.progress) apply();
    },
    destroy() {
      stopFollowing?.();
      stopFrame?.();
      stopFrame = undefined;
      animation?.cancel();
      stopMotion();
      stopSize();
      content.disconnect();
      window.removeEventListener('resize', schedule);
      document.fonts?.removeEventListener('loadingdone', schedule);
      art.remove();
      releaseRoot();
    },
  };
}
