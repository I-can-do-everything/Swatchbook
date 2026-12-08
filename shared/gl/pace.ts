export interface GpuPace {
  /** Call after the last draw of a frame: the GPU is busy until it has finished that frame. */
  drawn(): void;
  /** True while the GPU is still working on the last frame. Reading it never waits for the GPU. */
  busy(): boolean;
}

/**
 * Keeps a piece from drawing frames faster than the GPU finishes them. WebGL queues every draw
 * and returns at once, so on a slow GPU, such as the software one in CI, a piece that draws on
 * every animation frame builds a queue seconds long, and everything the page draws after it,
 * even after the piece stops, waits behind that queue. Pass `busy` to `createLoop`, which then
 * skips frames until the GPU catches up and charges the wait to the frame's cost, so the
 * quality monitor lowers the resolution. It lives in its own module so pieces that draw too
 * little to need it do not ship it.
 */
export function paceGpu(gl: WebGL2RenderingContext): GpuPace {
  let fence: WebGLSync | null = null;
  // A fence made before the context was lost belongs to no context and is never signaled.
  const live = () => fence !== null && gl.isSync(fence);
  return {
    drawn() {
      if (live()) gl.deleteSync(fence);
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    },
    busy() {
      return live() && gl.getSyncParameter(fence as WebGLSync, gl.SYNC_STATUS) !== gl.SIGNALED;
    },
  };
}
