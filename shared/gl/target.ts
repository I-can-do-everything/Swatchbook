import type { GlSurface, GlTarget } from './surface';

export interface GlTargetOptions {
  /** Resolution relative to the surface, for example 0.5 for a cheap blur or simulation pass. */
  scale?: number;
  /** Half-float color, for simulations that need values outside 0 to 1. */
  float?: boolean;
  /** Two buffers that swap after each draw, so a pass can read its own previous output. */
  double?: boolean;
}

/**
 * An offscreen buffer on `surface`: draw into it with `surface.draw(program, target)` and sample
 * it with `program.texture(name, target)`. It follows the surface's size and comes back after a
 * lost context. It lives in its own module so pieces that never draw offscreen do not ship it.
 */
export function createGlTarget(surface: GlSurface, options: GlTargetOptions = {}): GlTarget {
  const { gl } = surface;
  const { scale = 1, float = false, double = false } = options;
  let textures: WebGLTexture[] = [];
  let framebuffers: WebGLFramebuffer[] = [];
  let read = 0;

  function allocate(): void {
    for (const texture of textures) gl.deleteTexture(texture);
    for (const framebuffer of framebuffers) gl.deleteFramebuffer(framebuffer);
    textures = [];
    framebuffers = [];
    // Asked for on every build, since a restored context has to enable the extension again.
    const useFloat = float && gl.getExtension('EXT_color_buffer_float') !== null;
    for (let index = 0; index < (double ? 2 : 1); index++) {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        useFloat ? gl.RGBA16F : gl.RGBA8,
        target.width,
        target.height,
        0,
        gl.RGBA,
        useFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
        null,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      textures.push(texture);
      framebuffers.push(framebuffer);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    read = 0;
  }

  const target = {
    width: 0,
    height: 0,
    get framebuffer() {
      return framebuffers[double ? 1 - read : 0] ?? null;
    },
    get texture() {
      return textures[read] ?? null;
    },
    drawn() {
      if (double) read = 1 - read;
    },
    fit(width: number, height: number, ready: boolean) {
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      if (target.width === w && target.height === h && textures.length > 0) return;
      target.width = w;
      target.height = h;
      if (ready) allocate();
    },
    reset(ready: boolean) {
      if (ready) {
        allocate();
      } else {
        // The lost context took the buffers with it; there is nothing left to delete.
        textures = [];
        framebuffers = [];
      }
    },
  };
  surface.attach(target);
  return target;
}
