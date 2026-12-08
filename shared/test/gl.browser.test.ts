import { afterEach, describe, expect, it, vi } from 'vitest';
import { paceGpu } from '../gl/pace.ts';
import { createGlSurface, type GlSurface } from '../gl/surface.ts';
import { createGlTarget } from '../gl/target.ts';

const surfaces: GlSurface[] = [];

afterEach(() => {
  for (const surface of surfaces.splice(0)) surface.destroy();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function container(style = 'position: relative; width: 100px; height: 50px;'): HTMLElement {
  const element = document.createElement('div');
  element.setAttribute('style', style);
  document.body.append(element);
  return element;
}

function make(element: HTMLElement, options: Parameters<typeof createGlSurface>[1] = {}) {
  const surface = createGlSurface(element, options);
  if (!surface) throw new Error('WebGL2 is not available in the test browser.');
  surfaces.push(surface);
  return surface;
}

function pixel(surface: GlSurface, x = 1, y = 1): number[] {
  const out = new Uint8Array(4);
  surface.gl.readPixels(x, y, 1, 1, surface.gl.RGBA, surface.gl.UNSIGNED_BYTE, out);
  return [...out];
}

function nextEvent(target: EventTarget, type: string): Promise<void> {
  return new Promise((resolve) => target.addEventListener(type, () => resolve(), { once: true }));
}

const SOLID = `
uniform vec3 uColor;
void main() { outColor = vec4(uColor, 1.0); }
`;

describe('createGlSurface', () => {
  it('fills the container with a hidden canvas sized by the capped pixel ratio', async () => {
    const element = container();
    const surface = make(element, { maxPixelRatio: 2 });
    const program = surface.program(SOLID).set('uColor', [1, 0, 0]);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    surface.draw(program);
    const ratio = Math.min(devicePixelRatio, 2);
    expect(surface.canvas.parentElement).toBe(element);
    expect(surface.canvas.getAttribute('aria-hidden')).toBe('true');
    expect(surface.width).toBe(Math.round(100 * ratio));
    expect(surface.height).toBe(Math.round(50 * ratio));
    expect(pixel(surface)).toEqual([255, 0, 0, 255]);
  });

  it('lowers the resolution when asked for less quality', async () => {
    const surface = make(container());
    const program = surface.program(SOLID);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    surface.draw(program);
    const full = surface.width;
    surface.setScale(0.5);
    surface.draw(program);
    expect(surface.width).toBe(Math.round(full / 2));
  });

  it('sets uResolution and float, vector and integer uniforms', async () => {
    const surface = make(container());
    const program = surface.program(`
      uniform float uMix;
      uniform int uFlag;
      uniform vec2 uPair[2];
      void main() {
        float wide = uResolution.x > uResolution.y ? 1.0 : 0.0;
        outColor = vec4(uMix, float(uFlag), uPair[1].y, wide);
      }
    `);
    program.set('uMix', 0.5).set('uFlag', true).set('uPair', [0, 0, 0, 1]);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    surface.draw(program);
    const [r, g, b, a] = pixel(surface);
    expect(Math.abs((r ?? 0) - 128)).toBeLessThanOrEqual(1);
    expect([g, b, a]).toEqual([255, 255, 255]);
  });

  it('draws triangles a vertex shader builds and adds them up when asked', async () => {
    const surface = make(container('position: relative; width: 8px; height: 8px;'), {
      maxPixelRatio: 1,
    });
    // Two full-surface triangles per copy, from gl_VertexID alone; each copy adds a quarter.
    const program = surface.program(
      `#version 300 es
precision highp float;
out vec4 outColor;
void main() { outColor = vec4(0.25); }
`,
      `#version 300 es
void main() {
int corner = gl_VertexID % 6;
vec2 c = vec2(corner == 1 || corner > 3 ? 1.0 : 0.0, corner == 2 || corner == 3 || corner == 5 ? 1.0 : 0.0);
gl_Position = vec4(c * 2.0 - 1.0, 0.0, 1.0);
}
`,
    );
    await new Promise((resolve) => requestAnimationFrame(resolve));
    surface.draw(program, undefined, 12, true);
    expect(pixel(surface, 4, 4)[0]).toBeGreaterThanOrEqual(127);
    expect(pixel(surface, 4, 4)[0]).toBeLessThanOrEqual(128);
    // Drawn again, the output starts from nothing, so it is the same, not twice as bright.
    surface.draw(program, undefined, 12, true);
    expect(pixel(surface, 4, 4)[0]).toBeLessThanOrEqual(128);
    expect(surface.gl.isEnabled(surface.gl.BLEND)).toBe(false);
  });

  it('ping-pongs a double target so a pass can read its own output', async () => {
    const surface = make(container());
    const target = createGlTarget(surface, { double: true });
    const accumulate = surface.program(`
      uniform sampler2D uPrevious;
      void main() { outColor = texture(uPrevious, vUv) + vec4(0.25); }
    `);
    const show = surface.program(`
      uniform sampler2D uSource;
      void main() { outColor = texture(uSource, vUv); }
    `);
    accumulate.texture('uPrevious', target);
    show.texture('uSource', target);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    surface.draw(accumulate, target);
    surface.draw(accumulate, target);
    surface.draw(show);
    const [r] = pixel(surface);
    expect(Math.abs((r ?? 0) - 128)).toBeLessThanOrEqual(1);
  });

  it('survives a lost context and restores programs, targets and uniforms', async () => {
    const onRestore = vi.fn();
    const surface = make(container(), { onRestore });
    const program = surface.program(SOLID).set('uColor', [0, 1, 0]);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const lose = surface.gl.getExtension('WEBGL_lose_context');
    lose?.loseContext();
    await nextEvent(surface.canvas, 'webglcontextlost');
    expect(surface.ready).toBe(false);
    expect(() => surface.draw(program)).not.toThrow();
    // Chrome accepts a restore only after the lost event has finished dispatching.
    await new Promise((resolve) => setTimeout(resolve, 0));
    lose?.restoreContext();
    await vi.waitFor(() => expect(onRestore).toHaveBeenCalledTimes(1), { timeout: 3000 });
    expect(surface.ready).toBe(true);
    surface.draw(program);
    expect(pixel(surface)).toEqual([0, 255, 0, 255]);
  });

  it('rebuilds a target after a lost context', async () => {
    const onRestore = vi.fn();
    const surface = make(container(), { onRestore });
    const target = createGlTarget(surface, { scale: 0.5 });
    const fill = surface.program(SOLID).set('uColor', [0, 0, 1]);
    const show = surface
      .program(`
        uniform sampler2D uSource;
        void main() { outColor = texture(uSource, vUv); }
      `)
      .texture('uSource', target);
    // The size observer first reports after the first frame. Drawing again after it means the
    // target is not refitted later, so only the restore can rebuild it.
    for (let frame = 0; frame < 2; frame++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      surface.draw(fill, target);
    }
    const lose = surface.gl.getExtension('WEBGL_lose_context');
    lose?.loseContext();
    await nextEvent(surface.canvas, 'webglcontextlost');
    await new Promise((resolve) => setTimeout(resolve, 0));
    lose?.restoreContext();
    await vi.waitFor(() => expect(onRestore).toHaveBeenCalledTimes(1), { timeout: 3000 });
    expect(target.width).toBe(Math.max(1, Math.round(surface.width * 0.5)));
    surface.draw(fill, target);
    surface.draw(show);
    expect(pixel(surface)).toEqual([0, 0, 255, 255]);
  });

  it('releases its context while off screen and takes it back when visible', async () => {
    const element = container('position: absolute; top: 300vh; width: 100px; height: 50px;');
    const onRestore = vi.fn();
    const surface = make(element, { onRestore });
    await vi.waitFor(() => expect(surface.gl.isContextLost()).toBe(true), { timeout: 3000 });
    element.style.top = '0';
    await vi.waitFor(() => expect(onRestore).toHaveBeenCalled(), { timeout: 3000 });
    expect(surface.ready).toBe(true);
  });

  it('frees the context and removes the canvas when destroyed', () => {
    const element = container();
    const surface = make(element);
    surface.destroy();
    expect(surface.gl.isContextLost()).toBe(true);
    expect(element.childElementCount).toBe(0);
    surface.destroy();
  });

  it('throws a readable error for a broken shader', () => {
    const surface = make(container());
    expect(() => surface.program('void main() { outColor = nope; }')).toThrow(/Shader failed/);
  });

  it('returns null and leaves nothing behind without WebGL2', () => {
    const element = container();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(createGlSurface(element)).toBeNull();
    expect(element.childElementCount).toBe(0);
  });
});

describe('paceGpu', () => {
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

  it('is busy from a drawn frame until the GPU has finished it, without waiting for it', async () => {
    const surface = make(container());
    const gpu = paceGpu(surface.gl);
    const program = surface.program(SOLID).set('uColor', [0, 1, 0]);
    expect(gpu.busy()).toBe(false);
    surface.draw(program);
    gpu.drawn();
    // WebGL never reports a fence as signaled before the page's task returns.
    expect(gpu.busy()).toBe(true);
    for (let count = 0; count < 600 && gpu.busy(); count++) await frame();
    expect(gpu.busy()).toBe(false);
  });

  it('is not busy after the context is lost and restored, so the piece draws again', async () => {
    const onRestore = vi.fn();
    const surface = make(container(), { onRestore });
    const gpu = paceGpu(surface.gl);
    surface.draw(surface.program(SOLID));
    gpu.drawn();
    const lose = surface.gl.getExtension('WEBGL_lose_context');
    lose?.loseContext();
    await nextEvent(surface.canvas, 'webglcontextlost');
    expect(gpu.busy()).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 0));
    lose?.restoreContext();
    await vi.waitFor(() => expect(onRestore).toHaveBeenCalledTimes(1), { timeout: 3000 });
    expect(gpu.busy()).toBe(false);
    expect(() => gpu.drawn()).not.toThrow();
  });
});
