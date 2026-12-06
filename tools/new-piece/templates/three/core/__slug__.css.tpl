@layer swatchbook {
  /* Defaults sit on :root so that setting them on the piece, a parent or :root all work. */
  :root {
    --sb-__slug__-ground: light-dark(#efe8dc, #1c1b19);
    --sb-__slug__-clay: light-dark(#c98f6b, #b9876a);
  }

  .sb-__slug__ {
    position: relative;
    display: block;
    inline-size: 100%;
    block-size: 100%;
    overflow: hidden;
    isolation: isolate;
    /* Shown before the first frame and wherever WebGL is not available. */
    background: var(--sb-__slug__-ground);
  }

  .sb-__slug____canvas {
    position: absolute;
    inset: 0;
    z-index: -1;
    display: block;
    inline-size: 100%;
    block-size: 100%;
  }
}
