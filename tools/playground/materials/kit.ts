import { createGlSurface, type GlProgram, type GlSurface } from '../../../shared/gl/surface';
import type { MaterialName, Token } from '../../../shared/materials/tokens';
import { readTokens } from '../../../shared/materials/tokens';
import type { Rgba } from '../../../shared/runtime/color';

export interface Stage {
  element: HTMLElement;
  width: number;
  height: number;
  ratio: number;
  /** A fixed time in seconds, or undefined to animate. */
  time: number | undefined;
  seed: number;
}

export interface Swatch {
  name: string;
  recipe: string;
  /** Draws into the stage. May return a function that stops an animation. */
  render(stage: Stage): (() => void) | undefined;
}

export interface MaterialDemo {
  name: MaterialName;
  title: string;
  lede: string;
  swatches: Swatch[];
}

export function canvas2d(stage: Stage): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(stage.width * stage.ratio);
  canvas.height = Math.round(stage.height * stage.ratio);
  canvas.setAttribute('aria-hidden', 'true');
  stage.element.append(canvas);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas.');
  context.setTransform(stage.ratio, 0, 0, stage.ratio, 0, 0);
  return context;
}

export function colors<Role extends string>(
  stage: Stage,
  material: MaterialName,
  palette: Readonly<Record<Role, Token>>,
  roles: readonly Role[],
): Record<Role, Rgba> {
  return readTokens(stage.element, material, palette, roles);
}

export const css = ([r, g, b, a]: Rgba, alpha = a) =>
  `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)} / ${alpha})`;

export const rgb3 = (color: Rgba) => color.slice(0, 3);

/** Runs a fragment shader over the stage once, or every frame when time is not fixed. */
export function shader(
  stage: Stage,
  fragment: string,
  setup: (program: GlProgram, time: number, surface: GlSurface) => void,
): () => void {
  const surface = createGlSurface(stage.element, { releaseWhenHidden: false });
  if (!surface) return () => {};
  const program = surface.program(fragment);
  let frame = 0;
  const start = performance.now();
  const draw = () => {
    const time = stage.time ?? (performance.now() - start) / 1000;
    program.set('uRatio', stage.ratio);
    setup(program, time, surface);
    surface.draw(program);
    if (stage.time === undefined) frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    surface.destroy();
  };
}

/** Calls draw(time) once for a fixed time, or every frame. */
export function animate(stage: Stage, draw: (time: number) => void): () => void {
  if (stage.time !== undefined) {
    draw(stage.time);
    return () => {};
  }
  let frame = 0;
  const start = performance.now();
  const tick = () => {
    draw((performance.now() - start) / 1000);
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
