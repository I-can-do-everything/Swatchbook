import { noiseSeed } from '../../../../shared/materials/noise';
import {
  drawPlate,
  misregister,
  printPlate,
  SCREEN_ANGLES,
  toneFromDrawing,
} from '../../../../shared/materials/print';
import { type Rgba, readColors } from '../../../../shared/runtime/color';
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

/** What the inked seal shows. The frameworks pass these from their props. */
export interface StampMarkOptions {
  /** Whether the seal has been stamped. */
  confirmed: boolean;
  /** The word set around the top of the seal. An empty string leaves only the check. */
  mark: string;
  /** Seed for the impression: its turn, its offset and how the ink took. */
  seed: number;
}

export const markDefaults: StampMarkOptions = { confirmed: false, mark: 'Approved', seed: 1 };

/** The confirmed state after a press. A disabled button keeps its state. */
export function nextConfirmed(confirmed: boolean, disabled: boolean): boolean {
  return disabled ? confirmed : true;
}

/**
 * What the status region announces: the seal's word once it is stamped, so a screen reader hears
 * the change the ink shows.
 */
export function statusText(confirmed: boolean, mark: string | undefined): string {
  if (!confirmed) return '';
  return (mark ?? markDefaults.mark).trim() || 'Confirmed';
}

/**
 * Draws the seal as a film positive: a heavy outer rim, a thin inner ring, the word set in
 * capitals along the top of the band between them, two stars below and a check in the middle.
 */
function drawSeal(
  context: CanvasRenderingContext2D,
  radius: number,
  word: string,
  family: string,
): void {
  context.strokeStyle = '#000';
  context.fillStyle = '#000';
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.lineWidth = radius * 0.11;
  context.beginPath();
  context.arc(0, 0, radius * 0.94, 0, Math.PI * 2);
  context.stroke();
  context.lineWidth = radius * 0.04;
  context.beginPath();
  context.arc(0, 0, radius * 0.62, 0, Math.PI * 2);
  context.stroke();
  const text = word.trim().toUpperCase();
  if (text) {
    const size = radius * 0.2;
    context.font = `700 ${size}px ${family}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const band = radius * 0.765;
    const letters = [...text].map((letter) => context.measureText(letter).width);
    const bare = letters.reduce((sum, width) => sum + width, 0);
    // A short word is spaced out to span the top of the seal, as seal makers set it.
    const spacing = Math.max(size * 0.18, (Math.PI * 0.5 * band - bare) / letters.length);
    const widths = letters.map((width) => width + spacing);
    const total = widths.reduce((sum, width) => sum + width, 0);
    // Letters follow the arc, scaled down if a long word would run past the top half.
    const fit = Math.min(1, (Math.PI * 0.95 * band) / total);
    let angle = -Math.PI / 2 - (total * fit) / band / 2;
    for (const [index, letter] of [...text].entries()) {
      const step = ((widths[index] ?? 0) * fit) / band;
      angle += step / 2;
      context.save();
      context.rotate(angle + Math.PI / 2);
      context.translate(0, -band);
      context.scale(fit, fit);
      context.fillText(letter, 0, 0);
      context.restore();
      angle += step / 2;
    }
    for (const side of [-1, 1]) {
      star(context, side * radius * 0.6, radius * 0.47, radius * 0.07);
    }
  }
  context.lineWidth = radius * 0.13;
  context.beginPath();
  context.moveTo(-radius * 0.3, radius * 0.02);
  context.lineTo(-radius * 0.08, radius * 0.24);
  context.lineTo(radius * 0.32, -radius * 0.22);
  context.stroke();
}

function star(context: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  context.beginPath();
  for (let point = 0; point < 10; point++) {
    const angle = -Math.PI / 2 + (point * Math.PI) / 5;
    const reach = point % 2 === 0 ? r : r * 0.45;
    context.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
  }
  context.fill();
}

const COLORS = ['var(--sb-stamp-ink)', 'var(--sb-stamp-surface)'];

export interface StampMark extends PieceInstance<StampMarkOptions> {
  /** Stamps a fresh impression with a little more weight, then shows it as confirmed. */
  press(): void;
}

/**
 * Inks the seal into the button's stub. Each impression comes from the seed and the number of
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
    // The seal's word is cut in the page's own typeface, as the label is.
    const family = getComputedStyle(stub).fontFamily;
    const key = shown
      ? `${options.mark}|${options.seed}|${presses}|${size.width}x${size.height}@${ratio}|${colors.join()}|${family}`
      : '';
    if (key === drawn || !context) return;
    drawn = key;
    canvas.width = Math.max(1, Math.round(size.width * ratio));
    canvas.height = Math.max(1, Math.round(size.height * ratio));
    if (!shown || size.width < 1) return;
    const [ink = [0.8, 0.3, 0.35, 1], surface = [1, 1, 1, 1]] = colors;
    const dark = 0.2126 * surface[0] + 0.7152 * surface[1] + 0.0722 * surface[2] < 0.3;
    // Transparent ink multiplies into a light ticket; on dark stock the pale ink covers.
    canvas.style.mixBlendMode = dark ? 'normal' : 'multiply';
    const random = createRandom(`${options.seed}:${presses}`);
    const { width, height } = size;
    const radius = Math.min(height * 0.5, width * 0.48);
    const turn = random.range(-0.24, 0.1);
    const cx = width / 2 + random.gaussian(0, radius * 0.07);
    const cy = height / 2 + random.gaussian(0, radius * 0.07);
    const tone = toneFromDrawing(width, height, ratio, (target) => {
      target.translate(cx, cy);
      target.rotate(turn);
      drawSeal(target, radius, options.mark, family);
    });
    // The hand rocks the stamp toward one side, so the other side takes less ink.
    const tilt = random.range(0, Math.PI * 2);
    const lean = random.range(0.35, 0.6);
    const pressure = (x: number, y: number) =>
      0.84 + (lean * ((x - cx) * Math.cos(tilt) + (y - cy) * Math.sin(tilt))) / radius;
    const plate = printPlate(width, height, {
      ratio,
      tone,
      color: ink,
      screen: { angle: SCREEN_ANGLES.k, cell: 3 },
      gain: 0.1,
      rough: 0.55,
      starve: 0.45,
      squeeze: 0.32,
      pressure,
      seed: noiseSeed(random),
    });
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const style = { mode: 'source-over' as GlobalCompositeOperation, opacity: dark ? 0.92 : 1 };
    // A faint second image where the rubber bounced as it lifted.
    drawPlate(context, plate, 0, 0, ratio, misregister(random, 1.3), { ...style, opacity: 0.16 });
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
    },
  };
}
