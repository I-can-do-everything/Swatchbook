import { createGlSurface, type GlProgram } from '../../gl/surface';

/**
 * Runs a fragment shader over a `width` by `height` canvas at a pixel ratio of 1 and returns its
 * pixels, bottom row first, as WebGL reads them. Throws with the compiler's log if it fails.
 */
export async function renderFragment(
  fragment: string,
  width: number,
  height: number,
  setup: (program: GlProgram) => void = () => {},
): Promise<Uint8Array> {
  const element = document.createElement('div');
  element.setAttribute('style', `position: relative; width: ${width}px; height: ${height}px;`);
  document.body.append(element);
  const surface = createGlSurface(element, { maxPixelRatio: 1 });
  if (!surface) throw new Error('WebGL2 is not available in the test browser.');
  try {
    const program = surface.program(fragment);
    setup(program);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    surface.draw(program);
    const out = new Uint8Array(surface.width * surface.height * 4);
    surface.gl.readPixels(
      0,
      0,
      surface.width,
      surface.height,
      surface.gl.RGBA,
      surface.gl.UNSIGNED_BYTE,
      out,
    );
    return out;
  } finally {
    surface.destroy();
    element.remove();
  }
}

/** A 2D context of the given size at a ratio of 1, with pixels that can be read back. */
export function testContext(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('No 2D canvas.');
  return context;
}

/** The RGBA of one pixel. */
export function pixelAt(context: CanvasRenderingContext2D, x: number, y: number): number[] {
  return [...context.getImageData(x, y, 1, 1).data];
}
