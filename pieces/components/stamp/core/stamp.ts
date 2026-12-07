import { noiseSeed } from '../../../../shared/materials/noise';
import {
  drawPlate,
  misregister,
  printPlate,
  SCREEN_ANGLES,
  toneFromDrawing,
} from '../../../../shared/materials/print';
import { isDarkGround, type Rgba, readColors } from '../../../../shared/runtime/color';
import { prefersReducedMotion } from '../../../../shared/runtime/media';
import {
  type OptionsInput,
  type PieceInstance,
  withDefaults,
} from '../../../../shared/runtime/options';
import { createRandom } from '../../../../shared/runtime/random';
import { observeSize, pixelRatio, type Size } from '../../../../shared/runtime/resize';
import { onThemeChange } from '../../../../shared/runtime/theme';

/** Class names shared by every framework version, so the stylesheet has one source. */
export const classes = {
  root: 'sb-stamp',
  button: 'sb-stamp__button',
  label: 'sb-stamp__label',
  stub: 'sb-stamp__stub',
  mark: 'sb-stamp__mark',
  status: 'sb-stamp__status',
} as const;

/** What the stamp prints. The frameworks pass these from their props. */
export interface StampMarkOptions {
  /** Whether the stub has been stamped. */
  confirmed: boolean;
  /** The word the stamp prints, in capitals. An empty string prints a check. */
  mark: string;
  /** Seed for the impression: its turn, its offset and how the ink took. */
  seed: number;
}

export const markDefaults: StampMarkOptions = { confirmed: false, mark: 'Approved', seed: 1 };

/**
 * The longest mark the stamp prints in full, in characters. A longer one is cut at a word, or at
 * this length, and ends in an ellipsis on the stub; screen readers still hear all of it.
 */
export const MARK_LIMIT = 20;

/** The confirmed state after a press. A disabled button keeps its state. */
export function nextConfirmed(confirmed: boolean, disabled: boolean): boolean {
  return disabled ? confirmed : true;
}

/**
 * What the status region announces: the stamp's word once it is stamped, so a screen reader
 * hears the change the ink shows.
 */
export function statusText(confirmed: boolean, mark: string | undefined): string {
  if (!confirmed) return '';
  return (mark ?? markDefaults.mark).trim() || 'Confirmed';
}

/**
 * The ways the stamp can set a mark: in capitals on one line, or on two lines broken at a space,
 * cut to `MARK_LIMIT` characters. An empty mark gives no lines, and the stamp prints a check.
 */
export function markLayouts(mark: string): string[][] {
  let text = mark.trim().replace(/\s+/g, ' ').toUpperCase();
  const letters = [...text];
  if (letters.length > MARK_LIMIT) {
    const cut = letters.slice(0, MARK_LIMIT - 1).join('');
    const space = cut.lastIndexOf(' ');
    text = `${(space > MARK_LIMIT / 2 ? cut.slice(0, space) : cut).trimEnd()}\u2026`;
  }
  if (!text) return [[]];
  const layouts = [[text]];
  for (let index = text.indexOf(' '); index > 0; index = text.indexOf(' ', index + 1)) {
    layouts.push([text.slice(0, index), text.slice(index + 1)]);
  }
  return layouts;
}

/** Space around the type inside the frame, and between the frame and the stub, in ems and px. */
const PAD_X = 0.62;
const PAD_Y = 0.5;
const LINE = 1.08;
const MARGIN = 5;
/** The largest the type gets, in CSS pixels: a short word fills the stub but no more. */
const LARGEST = 17;

interface StampLayout {
  size: number;
  lines: string[];
  /** The frame's width and height, and the box it fills once turned, in CSS pixels. */
  frame: [number, number];
  box: [number, number];
}

/**
 * Sets the mark at the largest size whose frame, turned by `turn`, still fits inside a `width`
 * by `height` stub with a margin all round, on one line or on two, whichever is larger. This is
 * how an office rubber stamp is cut: few letters, set large, so the word survives uneven ink.
 */
function layoutStamp(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  mark: string,
  family: string,
  turn: number,
): StampLayout {
  context.font = `700 100px ${family}`;
  const cos = Math.abs(Math.cos(turn));
  const sin = Math.abs(Math.sin(turn));
  let best: StampLayout = { size: 0, lines: [], frame: [0, 0], box: [0, 0] };
  for (const lines of markLayouts(mark)) {
    // The frame's width and height in ems; a check takes the room of a short word.
    const widest = Math.max(1.3, ...lines.map((line) => context.measureText(line).width / 100));
    const across = widest + PAD_X * 2;
    const down = Math.max(1, lines.length) * LINE + PAD_Y * 2;
    const size = Math.min(
      LARGEST,
      (width - MARGIN * 2) / (across * cos + down * sin),
      (height - MARGIN * 2) / (across * sin + down * cos),
    );
    if (size > best.size + 0.25) {
      const frame: [number, number] = [across * size, down * size];
      best = {
        size,
        lines,
        frame,
        box: [frame[0] * cos + frame[1] * sin, frame[0] * sin + frame[1] * cos],
      };
    }
  }
  return best;
}

/**
 * Draws one part of the stamp as a film positive, centered on the origin: the frame, a heavy
 * outer rule and a fine inner one, or the type, the mark in bold capitals or a check when there is
 * no mark.
 */
function drawStamp(
  context: CanvasRenderingContext2D,
  { size, lines, frame }: StampLayout,
  family: string,
  part: 'frame' | 'type',
): void {
  const [frameWidth, frameHeight] = frame;
  context.strokeStyle = '#000';
  context.fillStyle = '#000';
  context.lineJoin = 'round';
  context.lineCap = 'round';
  if (part === 'frame') {
    for (const [inset, weight] of [
      [size * 0.08, Math.max(1.5, size * 0.16)],
      [size * 0.31, Math.max(0.8, size * 0.065)],
    ] as const) {
      context.lineWidth = weight;
      context.beginPath();
      context.roundRect(
        -frameWidth / 2 + inset,
        -frameHeight / 2 + inset,
        frameWidth - inset * 2,
        frameHeight - inset * 2,
        size * 0.18,
      );
      context.stroke();
    }
  } else if (lines.length) {
    context.font = `700 ${size}px ${family}`;
    context.textAlign = 'center';
    const cap = context.measureText('H').actualBoundingBoxAscent || size * 0.7;
    for (const [index, line] of lines.entries()) {
      context.fillText(line, 0, (index - (lines.length - 1) / 2) * LINE * size + cap / 2);
    }
  } else {
    context.lineWidth = size * 0.2;
    context.beginPath();
    context.moveTo(-size * 0.42, 0);
    context.lineTo(-size * 0.12, size * 0.3);
    context.lineTo(size * 0.45, -size * 0.32);
    context.stroke();
  }
}

/*
 * How each part takes the ink. The type is cut deeper into the rubber than the frame and has less
 * face to cover, so it prints nearly solid and stays readable; the broad frame shows the starved
 * specks and the squeezed rim that make it read as a hand stamp.
 */
const INKING = {
  frame: { gain: 0.12, rough: 0.16, starve: 0.16, squeeze: 0.12 },
  type: { gain: 0.2, rough: 0.1, starve: 0.05, squeeze: 0.04 },
} as const;

const COLORS = ['var(--sb-stamp-ink)', 'var(--sb-stamp-surface)'];

export interface StampMark extends PieceInstance<StampMarkOptions> {
  /** Stamps a fresh impression with a little more weight, then shows it as confirmed. */
  press(): void;
}

/**
 * Inks the stamp into the button's stub. Each impression comes from the seed and the number of
 * presses, so it turns and lands a little differently every time and the same press always
 * looks the same. The work is per pixel, so it is done once per press, size or theme.
 */
export function mountMark(
  stub: HTMLElement,
  input: OptionsInput<StampMarkOptions> = {},
): StampMark {
  let options = withDefaults(markDefaults, input);
  const canvas = document.createElement('canvas');
  canvas.className = classes.mark;
  canvas.setAttribute('aria-hidden', 'true');
  stub.append(canvas);
  const context = canvas.getContext('2d');
  let size: Size = { width: stub.clientWidth, height: stub.clientHeight };
  let colors: Rgba[] = readColors(stub, COLORS);
  let presses = 0;
  let pressing = false;
  let drawn = '';
  let animation: Animation | undefined;
  let push: Animation | undefined;

  function draw(): void {
    const shown = options.confirmed || pressing;
    // A zoomed page or a CSS transform shows the stub larger than its layout size, so the
    // impression is inked at the size it is seen, up to four device pixels per CSS pixel.
    const seen = stub.getBoundingClientRect().width / Math.max(1, stub.clientWidth);
    const ratio = Math.min(4, pixelRatio(2) * Math.max(1, seen));
    // The mark is cut in the page's own typeface, as the label is.
    const family = getComputedStyle(stub).fontFamily;
    const key = shown
      ? `${options.mark}|${options.seed}|${presses}|${size.width}x${size.height}@${ratio}|${colors.join()}|${family}`
      : '';
    if (key === drawn || !context) return;
    drawn = key;
    stub.toggleAttribute('data-inked', shown);
    canvas.width = Math.max(1, Math.round(size.width * ratio));
    canvas.height = Math.max(1, Math.round(size.height * ratio));
    if (!shown || size.width < 1) return;
    const [ink = [0.8, 0.3, 0.35, 1], surface = [1, 1, 1, 1]] = colors;
    const dark = isDarkGround(surface);
    // Transparent ink multiplies into a light ticket; on dark stock the pale ink covers.
    canvas.style.mixBlendMode = dark ? 'normal' : 'multiply';
    const random = createRandom(`${options.seed}:${presses}`);
    const { width, height } = size;
    // A rubber stamp is seldom set square: each lands turned a few degrees and a little off
    // center, but only within the room the margin leaves, so it never meets the stub's edge.
    const turn = random.range(-0.17, -0.04);
    const nudge = [random.range(-0.7, 0.7), random.range(-0.7, 0.7)] as const;
    const layout = layoutStamp(context, width, height, options.mark, family, turn);
    const cx = width / 2 + nudge[0] * Math.max(0, (width - MARGIN * 2 - layout.box[0]) / 2);
    const cy = height / 2 + nudge[1] * Math.max(0, (height - MARGIN * 2 - layout.box[1]) / 2);
    const reach = Math.max(1, Math.hypot(...layout.frame) / 2);
    // The hand rocks the stamp toward one side, so the other side takes less ink; gently, so
    // the letters stay whole.
    const tilt = random.range(0, Math.PI * 2);
    const lean = random.range(0.18, 0.3);
    const pressure = (x: number, y: number) =>
      1 + (lean * ((x - cx) * Math.cos(tilt) + (y - cy) * Math.sin(tilt))) / reach;
    // Rubber prints solid, not screened: the fine screen only catches the antialiased edges.
    const plates = (['frame', 'type'] as const).map((part) =>
      printPlate(width, height, {
        ratio,
        tone: toneFromDrawing(width, height, ratio, (target) => {
          target.translate(cx, cy);
          target.rotate(turn);
          drawStamp(target, layout, family, part);
        }),
        color: ink,
        screen: { angle: SCREEN_ANGLES.k, cell: 1.4 },
        ...INKING[part],
        pressure,
        seed: noiseSeed(random),
      }),
    );
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const style = { mode: 'source-over' as GlobalCompositeOperation, opacity: 1 };
    // A faint second image where the rubber bounced as it lifted.
    const bounce = misregister(random, 0.9);
    for (const plate of plates) {
      drawPlate(context, plate, 0, 0, ratio, bounce, { ...style, opacity: 0.1 });
    }
    for (const plate of plates)
      drawPlate(context, plate, 0, 0, ratio, { x: 0, y: 0, turn: 0 }, style);
  }

  const stops = [
    observeSize(stub, () => {
      size = { width: stub.clientWidth, height: stub.clientHeight };
      draw();
    }),
    onThemeChange(() => {
      colors = readColors(stub, COLORS);
      draw();
    }),
  ];
  draw();

  return {
    update(next) {
      options = withDefaults(markDefaults, next);
      if (options.confirmed) pressing = false;
      draw();
    },
    press() {
      presses++;
      pressing = true;
      draw();
      if (prefersReducedMotion()) return;
      // The stamp comes down fast from just above the ticket, lands with a little give, and the
      // ticket dips under the weight.
      animation?.cancel();
      push?.cancel();
      animation = canvas.animate(
        [
          { transform: 'scale(1.35)', opacity: 0, easing: 'cubic-bezier(0.55, 0, 0.9, 0.4)' },
          { transform: 'scale(0.97)', opacity: 1, offset: 0.55, easing: 'ease-out' },
          { transform: 'scale(1)', opacity: 1 },
        ],
        { duration: 340 },
      );
      push = stub.parentElement?.animate(
        [
          { transform: 'none' },
          { transform: 'translateY(0)', offset: 0.5, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' },
          { transform: 'translateY(2px) scale(0.985)', offset: 0.6, easing: 'ease-out' },
          { transform: 'none' },
        ],
        { duration: 340 },
      );
    },
    destroy() {
      animation?.cancel();
      push?.cancel();
      for (const stop of stops) stop();
      canvas.remove();
      stub.removeAttribute('data-inked');
    },
  };
}
