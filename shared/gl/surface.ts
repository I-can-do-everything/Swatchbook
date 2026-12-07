import { observeSize, onPixelRatioChange, pixelRatio, type Size } from '../runtime/resize';
import { observeVisibility } from '../runtime/visibility';

export type UniformValue = number | boolean | readonly number[] | Float32Array;

export interface GlProgram {
  /** Sets a uniform. Values survive a lost context and are uploaded at the next draw. */
  set(name: string, value: UniformValue): GlProgram;
  /** Samples a target's latest output through a `sampler2D` uniform. */
  texture(name: string, target: GlTarget): GlProgram;
}

/**
 * Something that lives on the surface's context and follows its size, such as a render target
 * from `createGlTarget` in `gl/target`. The surface fits it to the drawing buffer before a draw
 * and rebuilds it after a lost context.
 */
export interface GlAttachment {
  /** Sizes it for a drawing buffer of `width` by `height`, building it now if `ready`. */
  fit(width: number, height: number, ready: boolean): void;
  /** The context was lost (`ready` false, every handle is gone) or has come back. */
  reset(ready: boolean): void;
}

/** An offscreen buffer made by `createGlTarget`. */
export interface GlTarget extends GlAttachment {
  readonly width: number;
  readonly height: number;
  /** The framebuffer the next draw into the target writes. */
  readonly framebuffer: WebGLFramebuffer | null;
  /** The texture that holds the target's latest output. */
  readonly texture: WebGLTexture | null;
  /** Called after each draw into the target, so a double target can swap. */
  drawn(): void;
}

export interface GlSurfaceOptions {
  /** Device pixel ratio cap. The contract sets 2. */
  maxPixelRatio?: number;
  /** Resolution scale from the frame-cost monitor. */
  scale?: number;
  /**
   * Give the context back while the surface is off screen for a second, so a page can hold more
   * pieces than the browser's context limit. It comes back when the surface is visible again.
   */
  releaseWhenHidden?: boolean;
  attributes?: WebGLContextAttributes;
  /** Called when the context comes back after a loss. Redraw from here. */
  onRestore?: () => void;
  /** Called when the container changes size, so a paused piece can draw again. */
  onResize?: (size: Size) => void;
}

export interface GlSurface {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  /** False while the context is lost or released. Draws are skipped until it returns. */
  readonly ready: boolean;
  /** Drawing buffer size in device pixels. */
  readonly width: number;
  readonly height: number;
  /** Builds a program from a fragment shader. See FRAGMENT_HEADER for what is predeclared. */
  program(fragment: string, vertex?: string): GlProgram;
  /** Fits `item` to the surface from now on. `createGlTarget` calls this. */
  attach(item: GlAttachment): void;
  /**
   * Runs `program` over the whole surface, or over `target` when one is given. A program whose
   * vertex shader builds its own triangles from `gl_VertexID` passes how many `vertices` to run;
   * with `add`, the output is cleared first and every triangle adds its color to what is there,
   * which is how light from many rays gathers into one picture.
   */
  draw(program: GlProgram, target?: GlTarget, vertices?: number, add?: boolean): void;
  setScale(scale: number): void;
  destroy(): void;
}

/**
 * Prepended to fragment shaders that do not start with `#version`. `vUv` runs from 0 to 1
 * across the surface and `uResolution` is set to the output size in pixels on every draw.
 */
export const FRAGMENT_HEADER = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec2 uResolution;
out vec4 outColor;
`;

// One oversized triangle covers the surface with no vertex buffer at all.
const VERTEX = `#version 300 es
out vec2 vUv;
void main() {
vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
vUv = p;
gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

interface UniformSlot {
  location: WebGLUniformLocation;
  type: number;
}

interface ProgramRecord extends GlProgram {
  source: [string, string];
  handle: WebGLProgram | null;
  slots: Map<string, UniformSlot>;
  values: Map<string, UniformValue>;
  dirty: Set<string>;
  samplers: Map<string, GlTarget>;
}

/**
 * Creates a full-surface WebGL2 canvas inside `container`. Returns null when WebGL2 is not
 * available, so the piece can show its CSS fallback instead.
 */
export function createGlSurface(
  container: HTMLElement,
  options: GlSurfaceOptions = {},
): GlSurface | null {
  const canvas = document.createElement('canvas');
  // A full-surface shader has no edges to antialias. Alpha, premultiplied alpha and the default
  // power preference are WebGL's defaults, so they are not repeated here.
  const context = canvas.getContext('webgl2', { antialias: false, ...options.attributes });
  if (!context) return null;
  const gl: WebGL2RenderingContext = context;

  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  container.appendChild(canvas);

  const lose = gl.getExtension('WEBGL_lose_context');
  const programs: ProgramRecord[] = [];
  const attached: GlAttachment[] = [];
  let ready = true;
  let released = false;
  let destroyed = false;
  let cssSize: Size = { width: container.clientWidth, height: container.clientHeight };
  let scale = options.scale ?? 1;
  let sizeDirty = true;
  let releaseTimer: ReturnType<typeof setTimeout> | undefined;

  function compile(record: ProgramRecord): void {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, record.source[0]],
      [gl.FRAGMENT_SHADER, record.source[1]],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) return;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      // A lost context also fails to link; only a real shader error is worth throwing.
      if (gl.isContextLost()) return;
      const log = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error(`Shader failed to build: ${log}`);
    }
    record.handle = program;
    record.slots.clear();
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let index = 0; index < count; index++) {
      const info = gl.getActiveUniform(program, index);
      if (!info) continue;
      const location = gl.getUniformLocation(program, info.name);
      if (location)
        record.slots.set(info.name.replace(/\[0\]$/, ''), { location, type: info.type });
    }
    for (const name of record.values.keys()) record.dirty.add(name);
  }

  function upload(record: ProgramRecord, name: string, value: UniformValue): void {
    const slot = record.slots.get(name);
    if (!slot) return;
    const { location, type } = slot;
    const list = typeof value === 'number' || typeof value === 'boolean' ? [Number(value)] : value;
    if (type === gl.FLOAT) gl.uniform1fv(location, list);
    else if (type === gl.FLOAT_VEC2) gl.uniform2fv(location, list);
    else if (type === gl.FLOAT_VEC3) gl.uniform3fv(location, list);
    else if (type === gl.FLOAT_VEC4) gl.uniform4fv(location, list);
    else if (type === gl.INT_VEC2) gl.uniform2iv(location, list);
    else if (type === gl.INT_VEC3) gl.uniform3iv(location, list);
    else if (type === gl.INT_VEC4) gl.uniform4iv(location, list);
    else if (type === gl.FLOAT_MAT2) gl.uniformMatrix2fv(location, false, list);
    else if (type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(location, false, list);
    else if (type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(location, false, list);
    // Integers, booleans and samplers.
    else gl.uniform1iv(location, list);
  }

  function applySize(): void {
    if (!sizeDirty) return;
    sizeDirty = false;
    const ratio = pixelRatio(options.maxPixelRatio ?? 2) * scale;
    const width = Math.max(1, Math.round(cssSize.width * ratio));
    const height = Math.max(1, Math.round(cssSize.height * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    for (const item of attached) item.fit(width, height, ready);
  }

  function onLost(event: Event): void {
    // Without preventDefault the browser never restores the context.
    event.preventDefault();
    ready = false;
    for (const record of programs) record.handle = null;
    for (const item of attached) item.reset(false);
  }

  function onRestored(): void {
    if (destroyed) return;
    ready = true;
    released = false;
    for (const record of programs) compile(record);
    for (const item of attached) item.reset(true);
    options.onRestore?.();
  }

  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  const stops = [
    observeSize(container, (size) => {
      cssSize = size;
      sizeDirty = true;
      options.onResize?.(size);
    }),
    onPixelRatioChange(() => {
      sizeDirty = true;
    }),
  ];
  if (options.releaseWhenHidden !== false && lose) {
    stops.push(
      observeVisibility(container, (visible) => {
        clearTimeout(releaseTimer);
        releaseTimer = undefined;
        if (visible && released) {
          lose.restoreContext();
        } else if (!visible && !released && ready) {
          releaseTimer = setTimeout(() => {
            releaseTimer = undefined;
            released = true;
            lose.loseContext();
          }, 1000);
        }
      }),
    );
  }

  return {
    canvas,
    gl,
    get ready() {
      return ready && !gl.isContextLost();
    },
    get width() {
      return canvas.width;
    },
    get height() {
      return canvas.height;
    },
    program(fragment, vertex = VERTEX) {
      const source: [string, string] = [
        vertex,
        fragment.trimStart().startsWith('#version') ? fragment : FRAGMENT_HEADER + fragment,
      ];
      const record: ProgramRecord = {
        source,
        handle: null,
        slots: new Map(),
        values: new Map(),
        dirty: new Set(),
        samplers: new Map(),
        set(name, value) {
          record.values.set(name, value);
          record.dirty.add(name);
          return record;
        },
        texture(name, target) {
          record.samplers.set(name, target);
          return record;
        },
      };
      programs.push(record);
      if (ready) compile(record);
      return record;
    },
    attach(item) {
      attached.push(item);
      sizeDirty = true;
    },
    draw(program, target, vertices = 3, add = false) {
      applySize();
      const record = program as ProgramRecord;
      if (!ready || gl.isContextLost() || !record.handle) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.framebuffer : null);
      const { width, height } = target ?? canvas;
      gl.viewport(0, 0, width, height);
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL's useProgram is not a React hook.
      gl.useProgram(record.handle);
      upload(record, 'uResolution', [width, height]);
      for (const name of record.dirty) {
        const value = record.values.get(name);
        if (value !== undefined) upload(record, name, value);
      }
      record.dirty.clear();
      let unit = 0;
      for (const [name, sampler] of record.samplers) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, sampler.texture);
        upload(record, name, unit);
        unit++;
      }
      if (add) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
      }
      gl.drawArrays(gl.TRIANGLES, 0, vertices);
      if (add) gl.disable(gl.BLEND);
      target?.drawn();
    },
    setScale(next) {
      if (next === scale) return;
      scale = next;
      sizeDirty = true;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearTimeout(releaseTimer);
      for (const stop of stops) stop();
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      // Losing the context frees it now; waiting for garbage collection can exhaust the
      // browser's limit when pieces mount and unmount quickly.
      if (!gl.isContextLost()) lose?.loseContext();
      canvas.remove();
    },
  };
}
